// Cameras (Arena methods, mixed into Arena.prototype by src/arena.js: `this` is the Arena). Modes (setView): broadcast,
// court (the user orbits), follow, auto, player (first person, the head hidden: firstPerson, restoreHead) and title (the
// sweep and the highlight reel's shots cut on the dribbler's moves: aimTitle, titleShot; flyIn on leaving it). cameraFrame points the camera each frame: with the athletes' broadcast look, Auto and
// Follow hand it to the broadcast director (src/director.js); otherwise the classic follow camera and the classic auto
// director (autoDirector: wide, track, Player view, baseline). A user dragging the view switches to court
// (the 'cameramode' event tells the UI). In Player view another player's body right at the lens fades out (nearFade,
// src/nearFade.js); every other view draws everyone in full (restoreHead).
import * as THREE from 'three';
import { CLIP_SECONDS } from '../basketball.js';
import { flyIn, titleFov, reelStep, reelCamera, heroFrame, warnNaN, STILL } from '../title.js';
import {
  fadeFor,
  easeFade,
  nearestPart,
  addNearFade,
  BODY_CAPSULES,
  clampLook,
  clearHoop,
  hoopClear,
  ballFade,
  PITCH,
} from '../nearFade.js';

const CLEARS = {}, // each hoop size's room (hoopClear), worked out once
  BALL_RADIUS = 0.28, // the gym's ball as built (src/arena/gym.js), before styleBall scales it
  JOINTS = [...new Set(BODY_CAPSULES.flatMap(([a, b]) => [a, b]))],
  _joints = Object.fromEntries(JOINTS.map(n => [n, new THREE.Vector3()])),
  _found = {},
  _part = new THREE.Vector3(),
  _local = new THREE.Matrix4(),
  _world = new THREE.Matrix4();
/* An object's world matrix this frame (in _world), worked out from its and its parents' transforms without writing any of
   their matrices (the frame's own matrix update stays where it was: the pose code reads them). */
function worldMatrix(o) {
  _world.identity();
  for (let x = o; x; x = x.parent)
    _world.premultiply(x.matrixAutoUpdate ? _local.compose(x.position, x.quaternion, x.scale) : x.matrix);
  return _world;
}

export const cameraMethods = {
  setView(mode) {
    if (this.failed) return;
    if (mode !== 'title') this.endFly();
    const wasTitle = this.mode === 'title';
    this.mode = mode;
    if (wasTitle !== (mode === 'title') && this.playersChoice) this.applyPlayers();
    this.userMoved = false;
    this.controls.enabled = mode !== 'player' && mode !== 'title';
    if (mode === 'player') {
      this.fpLook = null;
      return;
    }
    if (mode === 'title') {
      this.titleReel = null; // the reel starts over on the jib each time the title opens (he walks up again)
      this.titleClock ||= 0; // a number before the first frame is drawn (arena.js frame() advances it), for whoever reads it
      this.aimTitle();
      return;
    }
    const w = this.host.clientWidth,
      h = this.host.clientHeight,
      a = w > 1 && h > 1 ? w / h : 16 / 9,
      tall = a < 0.8,
      fixed = {
        locker: [
          [-9, 5.5, -6],
          [-15.5, 1.4, -15],
        ],
        office: [
          [18.6, 4.4, -6],
          [15.6, 1, -13.2],
        ],
        follow: [
          [7, tall ? 11 : 9, tall ? 17 : 16],
          [7, 1, 0],
        ],
      };
    if (fixed[mode]) {
      const [p, t] = fixed[mode];
      this.camera.position.set(...p);
      this.controls.target.set(...t);
    } else {
      /* broadcast/courtside keep a fixed viewing angle and solve the distance so the court fills the frame at this aspect (zoom>1 lets the corners run off-frame; the tighter vertical bound leaves room for the score bug and controls) */ const [
          az,
          el,
          ty,
          zx,
          zy,
        ] =
          mode === 'court'
            ? [tall ? 62 : 47, tall ? 21 : 19, 1, tall ? 1.75 : 1.3, tall ? 1.75 : 1.3]
            : [tall ? 70 : 10, tall ? 36 : 19, 1.2, tall ? 1.12 : 0.96, tall ? 0.9 : 0.8],
        r = Math.PI / 180,
        cam = (this.fitCam ||= new THREE.PerspectiveCamera()),
        dir = new THREE.Vector3(
          Math.sin(az * r) * Math.cos(el * r),
          Math.sin(el * r),
          Math.cos(az * r) * Math.cos(el * r),
        ),
        t = new THREE.Vector3(0, ty, 0),
        v = new THREE.Vector3(),
        pts = [
          [-14.2, 0, -8.6],
          [14.2, 0, -8.6],
          [-14.2, 0, 8.6],
          [14.2, 0, 8.6],
          [-12.75, 4.5, 0],
          [12.75, 4.5, 0],
        ].map(p => new THREE.Vector3(...p));
      cam.fov = tall ? 65 : 43;
      cam.aspect = a;
      cam.updateProjectionMatrix();
      const fits = d => {
        cam.position.copy(dir).multiplyScalar(d).add(t);
        cam.lookAt(t);
        cam.updateMatrixWorld();
        return pts.every(p => {
          v.copy(p).project(cam);
          return v.z < 1 && Math.abs(v.x) <= zx && Math.abs(v.y) <= zy;
        });
      };
      let lo = 4,
        hi = 120;
      for (let i = 0; i < 26; i++) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) hi = mid;
        else lo = mid;
      }
      this.camera.position.copy(dir).multiplyScalar(hi).add(t);
      this.controls.target.copy(t);
    }
    this.controls.update();
  },
  /* Points the camera for this frame (frame): the broadcast director (with the athletes' look, in Auto and Follow), the
     classic follow camera, Player view, the title sweep or the user's orbit, and the field of view and depth of field. */
  cameraFrame(dt, titled) {
    // With the 3D athletes' broadcast look, Auto and Follow use the broadcast director (Spline camera angles, springs, cuts, depth of field).
    const directed =
      this.look?.active && this.motion && this.event && (this.mode === 'auto' || this.mode === 'follow')
        ? this.director.update(this, dt * (this.paused ? 0 : 1), { follow: this.mode === 'follow' })
        : null;
    if (!directed && this.mode === 'follow' && this.event) {
      const side = this.clipIndex === 1 ? -1 : 1;
      const focus = this.people[side === 1 ? 0 : 5].position;
      const x = THREE.MathUtils.clamp(focus.x, -10, 10);
      this.camera.position.lerp(new THREE.Vector3(x, 8.5, 14), 0.045);
      this.controls.target.lerp(new THREE.Vector3(x, 1.2, 0), 0.08);
    }
    const fp =
      this.mode === 'player' ||
      (directed ? directed === 'player' : this.mode === 'auto' && this.autoDirector());
    this.fpActive = !!fp;
    if (fp) {
      this.firstPerson();
    } else {
      this.restoreHead();
      if (titled) this.aimTitle(dt);
      else if (!directed) this.controls.update();
    }
    const fov = fp
      ? 62
      : directed
        ? this.director.fov
        : titled
          ? titleFov(this.w / this.h, this.titleU, this.titleLens)
          : this.w / this.h < 0.8
            ? 65
            : 43;
    // the title shot holds the dribbler in gentle focus (chest height) with the broadcast look on
    const heroFocus =
      titled && this.look?.active
        ? (this.heroPoint ||= new THREE.Vector3()).copy(this.people[2].position).setY(1.2)
        : null;
    this.look?.setDof(
      heroFocus || (directed && directed !== 'player' ? this.director.focusPoint : null),
      // The title is an arena composition too: keep the scoreboard and upper bowl crisp.
      heroFocus ? 0 : this.director.dof,
      dt,
    );
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  },
  /* Title screen (mode 'title', shots in src/title.js): the highlight reel on its own clock (titleShot: the jib sweep and
    the shots round the dribbler, cut on his moves; the one still shot while paused or with reduced motion), or the fly-in
    to the broadcast shot, which holds there once it lands. The fly-in starts from whichever shot is on, runs on wall time
    and resolves when it lands, when the view changes or the arena is cleared or remounted, or at the latest shortly after
    it should have landed (a hidden tab draws no frames). dt: this frame's seconds (none when the view is set). */
  aimTitle(dt) {
    if (this.fly && !this.motion) this.endFly();
    /* reduced motion switched on mid-flight: no fly-in, straight to the fixed shot */ const f = this.fly,
      u = f ? (performance.now() - f.t0) / f.ms : 0,
      s = f ? flyIn(u, f.from) : this.titleShot(dt);
    this.titleU = f ? u : 0; // fly-in progress, for the lens (titleFov)
    this.titleLens = f ? f.from.fov : s.fov; // the lens the fly-in leaves, or this shot's
    this.camera.position.set(...s.position);
    this.controls.target.set(...s.target);
    this.camera.lookAt(this.controls.target);
    if (f && u >= 1) f.done();
  },
  /* The reel's shot for this frame ({ position, target, fov }). The reel (this.titleReel: { shot, n, t0, move }, which
     the interface reads to lay its wipe and the move's name over each cut) steps on the title's clock, so the pause
     holds it; paused or with reduced motion the shot is the still. The shot's camera is fixed to the hero's spot and
     only its aim follows him, eased, so a hop or a step-back never shakes the frame; a cut starts on him at once.
     Where he sits in the frame (setTitleFrame, or title.js heroFrame) is eased the same way, so a menu that opens or
     a window that is resized glides the aim instead of snapping it; the still takes it at once. A frame or an aim that
     is not a number (no place for him this frame) never enters either eased state: each keeps its last good value. */
  titleShot(dt) {
    const aspect = this.w > 1 && this.h > 1 ? this.w / this.h : 16 / 9,
      live = this.motion && !this.titlePaused,
      asked = this.titleFrame || heroFrame(aspect),
      framed = asked.every(Number.isFinite),
      want = framed ? asked : this.reelFrame || heroFrame(aspect),
      ease = live && dt > 0 && this.reelFrame ? 1 - Math.exp(-dt * 5) : 1,
      frame = (this.reelFrame = ease < 1 ? this.reelFrame.map((v, i) => v + (want[i] - v) * ease) : want);
    if (!framed) warnNaN('titleShot: where he sits in the frame', asked);
    if (!live) return reelCamera('wide', 0, { aspect, frame, clock: STILL });
    const clock = this.titleClock || 0,
      was = this.titleReel,
      reel = (this.titleReel = reelStep(was, { clock, move: this.titleMove() })),
      p = this.people[2]?.position,
      seen = p ? [p.x, p.y * 0.5, p.z] : undefined,
      placed = !seen || seen.every(Number.isFinite),
      at = placed ? seen : this.reelHero,
      k = dt > 0 && was && reel.n === was.n && this.reelHero ? 1 - Math.exp(-dt * 6) : 1;
    if (!placed) warnNaN('titleShot: where he stands', seen);
    this.reelHero = at && (k < 1 ? this.reelHero.map((v, i) => v + (at[i] - v) * k) : at);
    return reelCamera(reel.shot, clock - reel.t0, { hero: this.reelHero || undefined, aspect, frame, clock });
  },
  /* The move the title's dribbler is in now (a src/moves id: 'crossover', 'spinMove', 'walkUp', 'dribble'...), or null
     when he is not performing. Read only: his Routine (idle.js titleShow) is not touched. */
  titleMove() {
    const show = this.mode === 'title' ? this.heroShow : null,
      t = this.heroClock || 0;
    return show?.items.find(i => t >= i.t0 && t < i.t1)?.id ?? null;
  },
  /* Where the dribbler sits in the title's frame, from the interface (it knows where its menu is): [nx, ny], -1..1 from
     the centre, x to the right and y up; null for the default (title.js heroFrame). */
  setTitleFrame(frame) {
    const ok = Array.isArray(frame) && frame.length === 2 && frame.every(Number.isFinite);
    this.titleFrame = ok ? frame.map(v => Math.min(0.7, Math.max(-0.7, v))) : null;
  },
  setTitlePaused(paused) {
    this.titlePaused = !!paused;
  },
  flyIn(ms = 900) {
    this.endFly();
    if (this.failed || !this.motion || this.mode !== 'title' || this.host.hidden) return Promise.resolve();
    return new Promise(resolve => {
      const f = (this.fly = {
          t0: performance.now(),
          ms: Math.max(1, ms),
          from: {
            position: this.camera.position.toArray(),
            target: this.controls.target.toArray(),
            fov: this.camera.fov,
          },
        }),
        timer = setTimeout(() => f.done(), f.ms + 500);
      f.done = () => {
        if (f.over) return;
        f.over = true;
        clearTimeout(timer);
        resolve();
      };
    });
  } /* done is a no-op after the first call (aimTitle reports the landing every frame while the shot holds) */,
  endFly() {
    const f = this.fly;
    this.fly = null;
    f?.done();
  },
  firstPerson() {
    const clip = this.event ? this.presentation()?.clip : null;
    const team = clip?.team || 'home';
    const actor = this.people[clip ? (team === 'home' ? 0 : 5) : 2];
    if (!actor) {
      this.fpSubject = null;
      this.restoreHead();
      return;
    }
    const who = actor.userData.person;
    this.fpSubject = who
      ? {
          number: who.number,
          name: team === 'away' && clip && clip.player ? clip.player : who.name,
          position: who.position,
          id: who.id,
          home: team === 'home',
        }
      : null;
    // Through his eyes: the camera sits at his eyes (his head, so it rises with a jump and dips with the crouch), looks at
    // the rim with a glance toward the ball, never cranes more than 20 degrees up (src/nearFade.js PITCH: on a lay-up the
    // view would otherwise point up the net), keeps clear of everyone's body and out of the ring, net and glass. His own
    // body is hidden (it would fill the lens). Smoothing is time-based.
    const dir = team === 'home' ? 1 : -1;
    const rim = new THREE.Vector3(dir * 12.15, 3.28, 0);
    const a = actor.position;
    const flat = new THREE.Vector3(rim.x - a.x, 0, rim.z - a.z);
    if (flat.lengthSq() < 0.01) flat.set(dir, 0, 0);
    flat.normalize();
    const headBone = actor.userData.body?.bones?.head;
    const eye = headBone
      ? headBone.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.07, 0))
      : new THREE.Vector3(a.x, a.y + 1.8, a.z);
    eye.addScaledVector(flat, 0.12);
    const look = rim.clone().lerp(this.ball.position, 0.2);
    for (const o of this.people) {
      if (o === actor) continue;
      const dx = eye.x - o.position.x,
        dz = eye.z - o.position.z,
        d = Math.hypot(dx, dz);
      if (d < 0.75) {
        eye.x = o.position.x + (d > 0.001 ? dx / d : -flat.x) * 0.75;
        eye.z = o.position.z + (d > 0.001 ? dz / d : -flat.z) * 0.75;
      }
    }
    this.clearOfHoops(eye);
    // how steeply he may look (PITCH): the point he looks at moves within it, so the view eases there and never snaps
    clampLook(eye, look, flat, PITCH, look);
    if (this.fpHidden !== actor) {
      this.restoreHead();
      this.fpHidden = actor;
      // his whole body: from inside his head his own shoulder and arm would fill half the lens
      actor.visible = false;
    }
    if (this.camera.near !== 0.15) {
      this.camera.near = 0.15;
      this.camera.updateProjectionMatrix();
    }
    const dt = this.frameDt || 1 / 60,
      kp = 1 - Math.exp(-dt * 20),
      kl = 1 - Math.exp(-dt * 9);
    if (!this.fpLook) {
      this.camera.position.copy(eye);
      this.fpLook = look.clone();
    }
    this.camera.position.lerp(eye, kp);
    // (the eased eye too: catching up with a jump at the ring, it would cut through the net)
    this.clearOfHoops(this.camera.position);
    this.fpLook.lerp(look, kl);
    // (and the eased view too: from where the camera has got to, the eased point can still be steeper than either end)
    clampLook(this.camera.position, this.fpLook, flat, PITCH, this.fpLook);
    this.camera.lookAt(this.fpLook);
    this.nearFade();
  },
  /* Moves a point (the eye) out of both hoops' ring, net and glass, sized by the hoops drawn (the classic toy ball's are 1.94
     times as wide: src/arena/ball.js styleBall). */
  clearOfHoops(p) {
    for (let side = -1; side <= 1; side += 2) {
      const h = this.hoops?.find(o => Math.sign(o.position.x) === side)?.scale;
      const c = !h || (h.x === 1 && h.y === 1) ? undefined : (CLEARS[`${h.x},${h.y}`] ??= hoopClear(h));
      clearHoop(p, side, c, p);
    }
    return p;
  },
  restoreHead() {
    if (this.camera.near !== 0.1) {
      this.camera.near = 0.1; // the first-person near-clip (see firstPerson) is only for that view
      this.camera.updateProjectionMatrix();
    }
    if (this.nearFaded) {
      this.nearFaded = false;
      for (const p of this.people) this.setNearFade(p, 1);
      this.setBallFade(1);
      // drawn whole now: the next Player view frame (back in it, or on another followed player) takes every fade at once
      this.nearFrame = (this.nearFrame || 0) + 2;
    }
    const o = this.fpHidden;
    if (!o) return;
    this.fpHidden = null;
    o.visible = true;
  },
  /* Player view, each frame: every other player's body fades by how near its nearest part is to the eye (src/nearFade.js),
     eased frame to frame on the game clock; a body that was not faded last frame (the view just started or came back,
     the followed player changed, or he was the followed player until now) takes its fade at once. The followed player is hidden, never faded. */
  nearFade() {
    const eye = this.camera.position,
      dt = this.frameDt ?? 1 / 60,
      frame = (this.nearFrame = (this.nearFrame || 0) + 1);
    this.nearFaded = true;
    for (const p of this.people) {
      const u = p.userData;
      if (p === this.fpHidden) {
        this.setNearFade(p, 1);
        continue;
      }
      // (most of the floor is metres away: no need to look at his joints)
      const away = Math.hypot(p.position.x - eye.x, p.position.z - eye.z) > 2.5,
        want = away ? 1 : fadeFor(this.bodyNear(p, eye) ?? Infinity),
        fresh = u.nearFadeAt !== frame - 1;
      u.nearFadeAt = frame;
      this.setNearFade(p, fresh ? want : easeFade(u.nearFade ?? 1, want, dt));
    }
    // the ball held at his face (before a shot, a pass caught at the chin) fades too, straight from its distance (it moves
    // smoothly: no easing, so it is back the moment a shot leaves the hands); in flight it is drawn in full
    // (by its surface: the gym's ball is 0.28 m round, scaled down to the real one's 0.13 with the athletes, styleBall)
    if (this.ball)
      this.setBallFade(ballFade(eye.distanceTo(this.ball.position), BALL_RADIUS * this.ball.scale.x));
  },
  /* The ball's near fade, on each of its materials (prepareBallFade). */
  setBallFade(f) {
    if (this.ballNearFade === f) return;
    this.ballNearFade = f;
    for (const k of this.ballUniforms || []) k.value = f;
  },
  /* Gives the ball's materials the near fade: at gym build, before the first frame (the classic ball and its seams), and in
     styleBall as it puts the real ball on. */
  prepareBallFade() {
    const uniforms = new Set(this.ballUniforms || []);
    this.ball?.traverse(o => {
      if (o.isMesh && o.material && !Array.isArray(o.material)) uniforms.add(addNearFade(o.material));
    });
    this.ballUniforms = [...uniforms];
    for (const k of this.ballUniforms) k.value = this.ballNearFade ?? 1;
  },
  /* How near (metres) the nearest part of a player's body is to the eye: an athlete's limbs and trunk as capsules between
     his joints, a classic figure's parts as their bounding spheres. */
  bodyNear(p, eye) {
    const body = p.userData.body;
    if (!body) return null;
    if (body.bones) {
      for (const n of JOINTS) {
        const b = body.bones[n];
        _found[n] = b ? _joints[n].setFromMatrixPosition(worldMatrix(b)) : null;
      }
      return nearestPart(eye, _found);
    }
    let d = Infinity;
    body.root.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const g = o.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const w = worldMatrix(o);
      d = Math.min(
        d,
        _part.copy(g.boundingSphere.center).applyMatrix4(w).distanceTo(eye) -
          g.boundingSphere.radius * w.getMaxScaleOnAxis(),
      );
    });
    return Number.isFinite(d) ? Math.max(0, d) : null;
  },
  /* One player's near fade: on the player (the contact shadow, the AO pass and the classic batch read it there), on his
     body and on each of its materials' uniform. */
  setNearFade(p, f) {
    const u = p.userData,
      body = u.body;
    if (u.nearFade === f && (!body || body.nearFade === f)) return;
    u.nearFade = f;
    if (!body) return;
    body.nearFade = f;
    for (const k of body.nearUniforms || []) k.value = f;
  },
  /* Gives a body's materials the near fade (once, as the body is put on, so nothing compiles later in Player view). The
     captain badge's material is the Arena's one for every player (capMat): each body's badge gets its own copy, sharing
     its texture, so it can carry his fade (a uniform is sent to the GPU per material, not per drawn object). */
  prepareNearFade(body) {
    if (!body?.root) return;
    const uniforms = new Set();
    body.root.traverse(o => {
      if (!o.isMesh || Array.isArray(o.material) || !o.material) return;
      if (this.capMat && o.material === this.capMat) {
        o.material = this.capMat.clone();
        (body.nearOwn ??= []).push(o.material);
      }
      uniforms.add(addNearFade(o.material));
    });
    body.nearUniforms = [...uniforms];
    body.nearFade = 1;
  },
  /* What disposeBody must leave alone when a body is put away (the shared captain badge and its texture), after freeing the
     body's own copies of it. */
  releaseNearFade(body) {
    const keep = new Set(this.capMat ? [this.capMat] : []);
    for (const m of body?.nearOwn || []) {
      m.dispose();
      keep.add(m);
    }
    return keep;
  },
  /* TV director for Auto camera: wide for the setup, tracking for the drive, then a first-person look at the rim (Kangs) or a baseline angle (visitors) on the shot, and a cut to behind the free-throw shooter for his free throws. Returns true when the first-person shot is active. */
  autoDirector() {
    if (!this.event || !this.motion) {
      this.autoShot = null;
      return false;
    }
    const pr = this.presentation();
    if (!pr) return false;
    const ct = Math.min(1, (this.playTime - pr.index * CLIP_SECONDS) / CLIP_SECONDS),
      team = pr.clip.team,
      dir = team === 'home' ? 1 : -1,
      a = this.people[team === 'home' ? 0 : 5].position;
    // free throws (src/freeThrows.js): a cut to behind the shooter at the line, as the broadcast director does
    const fts = this.stop?.i === pr.index && this.stop.sc.kind === 'ft';
    const shot = fts
      ? 'freeThrow'
      : ct < 0.26
        ? 'wide'
        : ct < 0.58
          ? 'track'
          : ct < 0.84
            ? team === 'home'
              ? 'player'
              : 'baseline'
            : 'track';
    if (shot !== this.autoShot) {
      if (this.autoShot === 'player' && this.fpLook) this.controls.target.copy(this.fpLook);
      if (shot === 'player') this.fpLook = null;
      this.autoShot = shot;
    }
    if (shot === 'player') return true;
    const x = THREE.MathUtils.clamp(a.x, -11, 11),
      V = (px, py, pz) => new THREE.Vector3(px, py, pz);
    if (shot === 'freeThrow') {
      const cut = this.autoShotCut !== this.stop;
      this.autoShotCut = this.stop;
      const pos = V(dir * 1.2, 4.4, 2.6),
        tgt = V(dir * 12.15, 2.2, 0);
      if (cut) {
        this.camera.position.copy(pos);
        this.controls.target.copy(tgt);
      } else {
        this.camera.position.lerp(pos, 0.05);
        this.controls.target.lerp(tgt, 0.09);
      }
      return false;
    }
    const [pos, tgt] =
      shot === 'wide'
        ? [V(x * 0.45, 15, 21), V(x * 0.55, 0, 0)]
        : shot === 'track'
          ? [V(x - dir * 4, 6.2, 12.5), V(x + dir * 1.5, 1.3, a.z * 0.4)]
          : [V(dir * 17.5, 4.2, dir * 4.5), V(dir * 9, 2, 0)];
    this.camera.position.lerp(pos, shot === 'baseline' ? 0.07 : 0.05);
    this.controls.target.lerp(tgt, 0.09);
    return false;
  },
};
