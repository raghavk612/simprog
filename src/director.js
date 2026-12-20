// Broadcast camera director for the 3D athletes (presentation only). The angles come from the Spline rig
// (src/broadcastRig.js, RIG.cameras), authored for the home team attacking +x; the director mirrors them along the court
// for the visitors but keeps the sideline cameras on the near (broadcast) side, as a real TV truck would.
//   wide        -> the high wide angle at the start of a possession
//   track       -> the low sideline camera on a long lens, following the ball handler
//   baseline    -> the end-zone camera behind the play (visitors' finishes)
//   freeThrow   -> behind the shooter, looking at the rim (jump shots, and the free throws), everyone in focus
//   replayClose -> the low corner camera at the rim (replays), with depth of field
//   player      -> the existing first-person view (home drives and dunks)
// Cameras move on critically damped springs (frame-rate independent) with a little look-ahead, and cut (no glide)
// between angles that a director would cut between.
import * as THREE from 'three';
import { RIG, toGame } from './broadcastRig.js';
import { family, CLIP_SECONDS, shotTiming } from './basketball.js';

export const CAMERAS = Object.fromEntries(
  Object.entries(RIG.cameras).map(([k, v]) => [
    k,
    { position: toGame(v.position), target: toGame(v.target) },
  ]),
);
export const RIM_X = 12.15,
  RIM_Y = 3.05;
/* Field of view per angle (degrees, 16:9). The sideline cameras are long lenses, which flattens the court like TV. */
export const LENS = { wide: 30, track: 22, baseline: 22, freeThrow: 46, replayClose: 40, dunkClose: 36 };
/* Depth of field per angle: aperture scales the blur (0 = none). Only the replay close-up uses it: in live play a shot is
   watched sharp, both teams in focus (the blur made the defenders and the shooter's teammates look smudged). */
export const APERTURE = { freeThrow: 0, replayClose: 3, track: 0, wide: 0, baseline: 0, dunkClose: 0 };
const JUMPERS = new Set(['catch', 'pullup', 'stepback']);
export const CUTS = new Set(['baseline', 'freeThrow', 'replayClose', 'player', 'dunkClose']);

/* Which angle at a point in a possession (ct = 0..1 through the clip). */
export function pickShot(ct, { team = 'home', kind = 'pullup', replay = false, outcome = '', v = 0 } = {}) {
  // Dunks are already occasional, earned plays in the simulation. Give successful finishes a courtside shot from
  // the gather through the grip and landing, instead of hiding the dunker's body behind his first-person camera.
  // Reduced motion and manually chosen cameras bypass this director in arena/cameras.js.
  if (v >= 5 && family(kind) === 'dunk' && outcome === 'made' && !replay) {
    const release = shotTiming(kind).release;
    if (ct >= release - 0.6 / CLIP_SECONDS && ct < release + 0.94 / CLIP_SECONDS) return 'dunkClose';
    return ct < 0.26 ? 'wide' : 'track';
  }
  if (ct < 0.26) return 'wide';
  if (ct < 0.58) return 'track';
  if (ct < 0.86) {
    // a block is seen side-on: from behind the shooter (or through his eyes) the blocker is hidden behind him
    if (outcome === 'block' && !replay) return 'track';
    if (replay) return 'replayClose';
    if (JUMPERS.has(family(kind))) return 'freeThrow';
    return team === 'home' ? 'player' : 'baseline';
  }
  return 'track';
}

/* Camera position and target (arrays, game units) for an angle. dir = +1 home attacking +x, -1 visitors.
   focus = the ball handler's position {x,y,z}; lead = his smoothed velocity (look-ahead). */
export function framing(shot, dir, focus, lead = { x: 0, z: 0 }) {
  const C = CAMERAS,
    fx = Math.max(-11, Math.min(11, focus.x + lead.x * 0.35)),
    fz = focus.z + lead.z * 0.2;
  if (shot === 'wide') {
    const c = C.wide;
    return {
      position: [fx * 0.45, c.position[1], c.position[2]],
      target: [fx * 0.55, c.target[1], c.target[2]],
    };
  }
  if (shot === 'track') {
    // the rig's low sideline camera, moved in over the front row (at the rig's spot the courtside fans fill the lower frame)
    // and aimed a little low, because the lower third of the stage is covered by the camera buttons and the play caption
    const c = C.broadcastLow;
    return {
      position: [fx - dir * 2, c.position[1] + 1.6, c.position[2] * 0.76],
      target: [fx + dir * 1.2, c.target[1] - 1.1, fz * 0.35],
    };
  }
  if (shot === 'baseline') {
    const c = C.baseline;
    return {
      position: [c.position[0] * dir, c.position[1], c.position[2]],
      target: [c.target[0] * dir, c.target[1], c.target[2]],
    };
  }
  if (shot === 'replayClose') {
    const c = C.replayClose,
      k = 0.45; // the rig aims at the rim; pull the aim toward the play so the shooter stays in frame
    return {
      position: [c.position[0] * dir, c.position[1], c.position[2]],
      target: [
        c.target[0] * dir + (focus.x - c.target[0] * dir) * k,
        c.target[1] - 0.5,
        c.target[2] + (focus.z - c.target[2]) * k,
      ],
    };
  }
  if (shot === 'dunkClose') {
    // On the near corner, in front of the attacker: his face, hands and the ring share the frame. A small push toward
    // the finish follows his approach, with the whole leap fitted into the UI's safe area below.
    const push = Math.max(0, Math.min(1, (focus.x * dir - 9) / 3));
    return {
      position: [(RIM_X + 3.9 - push * 0.6) * dir, 2.05 + push * 0.15, 6.4 - push * 0.45],
      target: [(RIM_X - 0.5) * dir, 2.1, focus.z * 0.15],
    };
  }
  if (shot === 'freeThrow') {
    // the rig's free-throw camera, carried to wherever the shooter is: same distance behind him, height and offset
    const c = C.freeThrow,
      rim = [RIM_X * dir, RIM_Y, 0],
      line = [RIM_X - 4.55, 0, 0],
      back = line[0] - c.position[0],
      side = c.position[2];
    let ux = rim[0] - focus.x,
      uz = rim[2] - focus.z;
    const d = Math.hypot(ux, uz) || 1;
    ux /= d;
    uz /= d;
    const sideSign = uz * dir <= 0 ? 1 : -1; // stay on the near (broadcast) side of the shooter
    // a little further back and higher than the rig, and aimed mostly at the shooter (rim at the top of frame), so he stays above the captions
    const b = back * 1.25,
      k = 0.8;
    return {
      position: [
        focus.x - ux * b - uz * side * sideSign,
        c.position[1] + 0.8,
        focus.z - uz * b + ux * side * sideSign,
      ],
      target: [
        rim[0] + (focus.x - rim[0]) * k,
        c.target[1] + (1.1 - c.target[1]) * k,
        rim[2] + (focus.z - rim[2]) * k,
      ],
    };
  }
  return null;
}

/* The part of the frame the interface leaves clear, in normalised screen units (-1..1): the score bar and the play
   panels sit along the top and down the top-right, the camera buttons and the play caption along the bottom. */
export const SAFE = { left: -0.88, right: 0.62, bottom: -0.62, top: 0.58 };
/* Turns the camera (target) and, if it must, widens the lens until every point is inside the safe area. The camera does
   not move, so a cut or a spring still lands where the angle put it. Returns {target, fov}. */
export function fitFrame(position, target, fov, aspect, points, safe = SAFE, maxFov = fov * 1.45) {
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.1, 300),
    P = new THREE.Vector3(...position),
    T = new THREE.Vector3(...target),
    v = new THREE.Vector3();
  cam.position.copy(P);
  let f = fov;
  for (let it = 0; it < 12; it++) {
    cam.fov = f;
    cam.lookAt(T);
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    let x0 = Infinity,
      x1 = -Infinity,
      y0 = Infinity,
      y1 = -Infinity;
    for (const p of points) {
      v.set(...p).project(cam);
      if (v.z > 1) continue; // behind the camera: leave it out
      x0 = Math.min(x0, v.x);
      x1 = Math.max(x1, v.x);
      y0 = Math.min(y0, v.y);
      y1 = Math.max(y1, v.y);
    }
    if (!Number.isFinite(x0)) break;
    const w = (safe.right - safe.left) / 2,
      h = (safe.top - safe.bottom) / 2,
      // how far the points' box sticks out of the safe area on each axis (0 when inside)
      dx = x0 < safe.left ? x0 - safe.left : x1 > safe.right ? x1 - safe.right : 0,
      dy = y0 < safe.bottom ? y0 - safe.bottom : y1 > safe.top ? y1 - safe.top : 0,
      tooBig = Math.max((x1 - x0) / (2 * w), (y1 - y0) / (2 * h));
    if (!dx && !dy && tooBig <= 1) return { target: T.toArray(), fov: f, ok: true };
    if (tooBig > 1 && f < maxFov) {
      f = Math.min(maxFov, f * Math.min(1.25, tooBig * 1.04));
      continue;
    }
    // turn the aim by the overshoot: dy (or dx) screen units is about atan(d * tan(fov / 2)) radians
    const tanV = Math.tan(THREE.MathUtils.degToRad(f / 2)),
      dist = P.distanceTo(T),
      up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion),
      right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    T.addScaledVector(up, dy * 1.05 * tanV * dist).addScaledVector(right, dx * 1.05 * tanV * aspect * dist);
  }
  return { target: T.toArray(), fov: f, ok: false };
}
/* An angle's camera with everything that matters in the clear (fitFrame). An angle that cannot hold it all (the rim-corner
   replay camera with a shooter out at the arc) falls back to the sideline tracking camera. Returns {shot, position,
   target, fov}. */
export function frameShot(shot, dir, focus, lead, aspect, points, lens) {
  const fr = framing(shot, dir, focus, lead),
    fit = fitFrame(
      fr.position,
      fr.target,
      lens(shot),
      aspect,
      points,
      SAFE,
      shot === 'dunkClose' ? Math.min(80, lens(shot) * 1.8) : undefined,
    );
  if (fit.ok || shot === 'track') return { shot, position: fr.position, target: fit.target, fov: fit.fov };
  return frameShot('track', dir, focus, lead, aspect, points, lens);
}

/* Unity-style SmoothDamp: a critically damped spring that reaches the target in about smoothTime, frame-rate independent. */
export function smoothDamp(cur, target, vel, smoothTime, dt) {
  const o = 2 / Math.max(1e-4, smoothTime),
    x = o * dt,
    e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x),
    change = cur - target,
    temp = (vel + o * change) * dt;
  let v = (vel - o * temp) * e,
    out = target + (change + temp) * e;
  if (target - cur > 0 === out > target) {
    out = target;
    v = dt > 0 ? (out - target) / dt : 0;
  }
  return [out, v];
}

export class Director {
  constructor() {
    this.shot = null;
    this.pos = new THREE.Vector3();
    this.tgt = new THREE.Vector3();
    this.pv = [0, 0, 0];
    this.tv = [0, 0, 0];
    this.fov = 43;
    this.fv = 0;
    this.lead = { x: 0, z: 0 };
    this.last = null;
    this.dof = 0;
  }
  reset() {
    this.shot = null;
    this.last = null;
    this.lead = { x: 0, z: 0 };
  }
  /* Moves the arena camera for this frame. Returns the angle name ('player' means the arena should run its first-person view). */
  update(a, dt, { follow = false } = {}) {
    const pr = a.presentation();
    if (!pr) return null;
    const clip = pr.clip,
      ct = Math.min(1, (a.playTime - pr.index * CLIP_SECONDS) / CLIP_SECONDS),
      dir = clip.team === 'home' ? 1 : -1;
    const actor = a.people[clip.team === 'home' ? 0 : 5];
    if (!actor) return null;
    const f = actor.position;
    // smoothed velocity of the handler for look-ahead
    if (this.last && dt > 0) {
      const vx = (f.x - this.last.x) / dt,
        vz = (f.z - this.last.z) / dt,
        k = 1 - Math.exp(-dt * 4);
      if (Math.abs(vx) < 20 && Math.abs(vz) < 20) {
        this.lead.x += (vx - this.lead.x) * k;
        this.lead.z += (vz - this.lead.z) * k;
      }
    }
    this.last = { x: f.x, z: f.z };
    // free throws (src/freeThrows.js, drawn by the Arena after the play that earned them) are watched from behind the
    // shooter at the line: the free-throw angle, as its name says
    const fts = a.stop?.i === pr.index && a.stop.sc.kind === 'ft';
    const shot = follow ? 'track' : fts ? 'freeThrow' : pickShot(ct, { ...clip, replay: a.replaying });
    const cut = shot !== this.shot && (this.shot === null || CUTS.has(shot) || CUTS.has(this.shot));
    if (shot !== this.shot) {
      if (this.shot === 'player' && a.fpLook) a.controls.target.copy(a.fpLook);
      if (shot === 'player') a.fpLook = null;
      this.shot = shot;
    }
    if (shot === 'player') {
      this.dof = 0;
      return shot;
    }
    const tall = a.w / a.h < 0.8,
      lens = s => Math.min(80, LENS[s] * (tall ? 1.5 : 1));
    let fr = framing(shot, dir, f, this.lead),
      fov = lens(shot);
    // keep what matters out from under the interface: the ball handler head to toe, the hoop he attacks, and from the
    // gather on the ball in the air (shot by shot, so a cut lands on a good frame)
    if (shot !== 'wide') {
      const pts = [
        [f.x, shot === 'dunkClose' ? Math.max(0, f.y) : 0, f.z],
        [f.x, 2.3 + (f.y || 0), f.z],
      ];
      // the hoop: the ring and the top corners of the backboard behind it; on a block, the blocker instead (the duel
      // fills the frame, the hoop can wait)
      const bx = (RIM_X + 0.41) * dir,
        blocker =
          clip.outcome === 'block' && ct > 0.4 ? a.people[clip.team === 'home' ? 5 : 0]?.position : null;
      if (blocker) pts.push([blocker.x, 0, blocker.z], [blocker.x, 3.4 + blocker.y, blocker.z]);
      else pts.push([RIM_X * dir, 3.28, 0], [bx, 4.28, 0.99], [bx, 4.28, -0.99]);
      const b = a.ball?.position;
      if (b && ct > 0.4) pts.push([b.x, b.y, b.z]);
      fr = frameShot(shot, dir, f, this.lead, a.w / Math.max(1, a.h), pts, lens);
      fov = Math.min(80, fr.fov);
    }
    if (cut) {
      this.pos.fromArray(fr.position);
      this.tgt.fromArray(fr.target);
      this.pv = [0, 0, 0];
      this.tv = [0, 0, 0];
      // Start a little wider on the cut and settle into the fitted close framing: a short broadcast push-in.
      this.fov = shot === 'dunkClose' ? Math.min(80, fov + 7) : fov;
      this.fv = 0;
    } else {
      const st = shot === 'wide' ? 0.9 : 0.55,
        P = fr.position,
        T = fr.target;
      for (let i = 0; i < 3; i++) {
        const c = ['x', 'y', 'z'][i];
        [this.pos[c], this.pv[i]] = smoothDamp(this.pos[c], P[i], this.pv[i], st, dt);
        [this.tgt[c], this.tv[i]] = smoothDamp(this.tgt[c], T[i], this.tv[i], st * 0.6, dt);
      }
      [this.fov, this.fv] = smoothDamp(this.fov, fov, this.fv, shot === 'dunkClose' ? 0.22 : 0.6, dt);
    }
    a.camera.position.copy(this.pos);
    a.camera.lookAt(this.tgt);
    a.controls.target.copy(this.tgt);
    // depth of field: focus on the shooter (or the ball once it is in the air), on the close angles and in replays
    // replays also get a gentle blur on the far stands and the front row from the sideline camera
    const ap = APERTURE[shot] || (a.replaying && shot === 'track' ? 0.6 : 0);
    this.dof = ap;
    this.focusPoint = ap ? (shot === 'replayClose' && a.ball.position.y > 2.4 ? a.ball.position : f) : null; // the shooter; the ball in flight on the rim camera
    return shot;
  }
}
