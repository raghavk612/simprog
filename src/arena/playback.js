// A possession in the gym (Arena methods, mixed into Arena.prototype by src/arena.js: `this` is the Arena).
// play(event) takes a possession from the engine: two plays (event.plays, home then away; an old save's event without
// them gets two plain plays, so old saves still replay). The play clock (playTime, 0 to 2 x CLIP_SECONDS) runs at the
// playback speed, slowed around a block's contact (slowMo); between the plays, if anyone is far from his spot, the clock
// waits while everyone runs there (startTransit; from motion version 4 a run a body can make, motion.js TRANSIT). snapshot
// and blend ease everyone from where they are drawn into the next pose instead of jumping. presentation() is what the UI
// is told: which play, its phase, the score shown, resolved.
// playFrame is the per-frame body of a play (called by Arena.frame).
import * as THREE from 'three';
import {
  CLIP_SECONDS,
  SHOTS,
  sampleClip,
  isDunk,
  shotTiming,
  dribbleAt,
  DRIBBLE,
  blockHit,
  blockPlan,
  flightPath,
  motionOf,
} from '../basketball.js';
import {
  keepApart,
  SPACE,
  clearBall,
  mixAngle,
  follow,
  TRANSIT,
  runAt,
  runFits,
  runApart,
} from '../motion.js';
import { finishFrame, putbackFrame } from '../finishes.js';
import { actionFrames } from '../actions.js';
import {
  reactionsFor,
  reactionFrame,
  reactionPlace,
  PAIR,
  REACTIONS,
  comeStep,
  comeTime,
  comeReach,
  COME,
} from '../reactions.js';
import { changePerform } from '../moves/stage.js';

/* Where the play has put a player, without a version 4 come-over's offset (reactionPlaces): what the run between plays and
   the ease into the next play start from, so the offset is never counted twice. */
const ownSpot = p => {
  const c = p.userData.come;
  return c ? { x: p.position.x - c.x, z: p.position.z - c.z } : p.position;
};

const smooth01 = x => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x));
/* How fast a player was drawn moving last frame ([vx, vz], units a game second; Arena drawn, kept by playFrame), at most a
   sprint (a body put down somewhere new has no speed to carry). */
const drawnSpeed = u => {
  const d = u.drawn,
    v = d ? Math.hypot(d.vx, d.vz) : 0,
    k = v > TRANSIT.limit ? TRANSIT.limit / v : 1;
  return d ? [d.vx * k, d.vz * k] : [0, 0];
};

export const playbackMethods = {
  play(event, { replay = false } = {}) {
    this.event = event;
    this.reactions = null;
    this.dropComeOvers();
    this.replaying = replay;
    this.director?.reset();
    this.run++;
    this.playTime = 0;
    this.paused = false;
    this.clipIndex = -1;
    this.presentKey = '';
    this.transit = null;
    this.settling = false;
    for (const p of this.people || []) p.userData.pace = null;
    // Previous saves still replay; old events have no detailed action record.
    this.clips =
      event.plays?.length === 2
        ? event.plays
        : [
            {
              team: 'home',
              kind: event.three ? 'catch' : 'pullup',
              player: event.player,
              id: event.id,
              jersey: event.jersey || 11,
              lane: 1,
              contest: 'contested',
              outcome: event.points ? 'made' : 'miss',
              points: event.points,
              commentary: event.explanation,
            },
            {
              team: 'away',
              kind: 'pullup',
              player: 'Visitors',
              jersey: 12,
              lane: -1,
              contest: 'contested',
              outcome: event.away ? 'made' : 'miss',
              points: event.away || 0,
              commentary: 'Visitors complete their possession.',
            },
          ];
    // after a steal the stealer already has the ball: the next play starts with him, not with a pass in to him
    // (otherwise he dribbles up the floor and then the ball goes back to the passer)
    if (this.clips[0]?.outcome === 'steal') this.clips[1] = { ...this.clips[1], afterSteal: true };
    // motion version 3 works each play out once (basketball.js motionOf, a few milliseconds): the first now, as the
    // possession starts, the second while the first plays, so neither lands in the middle of a frame
    const clips = this.clips;
    if ((clips[0]?.v ?? 1) >= 3) {
      motionOf(clips[0]);
      const later = () => this.clips === clips && motionOf(clips[1]);
      if (typeof requestIdleCallback === 'function') requestIdleCallback(later, { timeout: 1500 });
      else setTimeout(later, 200);
    }
  },
  clear() {
    this.endFly();
    this.reactions = null;
    this.dropComeOvers();
    this.transit = null;
    this.settling = false;
    for (const p of this.people || []) [p.userData.pace, p.userData.drawn] = [null, null];
    this.event = null;
    this.replaying = false;
    this.director?.reset();
    this.clips = null;
    this.playTime = 0;
    this.paused = false;
    this.clipIndex = -1;
    this.ballFrom = null;
    this.focusRing && (this.focusRing.visible = false);
    if (this.people.length === 10) this.cast(this.state?.players.filter(p => p.starter) || []);
  },
  isPlaying() {
    return !!this.event && this.playTime < CLIP_SECONDS * 2;
  },
  presentation() {
    if (!this.event) return null;
    const index = Math.min(1, Math.floor(this.playTime / CLIP_SECONDS)),
      clip = this.clips[index],
      time = Math.min(CLIP_SECONDS, this.playTime - index * CLIP_SECONDS),
      pose = sampleClip(clip, time),
      e = this.event;
    this.presented = { clip, time, pose }; // (playFrame draws this moment too: sampled once)
    return {
      index,
      clip,
      phase: pose.phase,
      done: !this.isPlaying(),
      home: e.home - e.points + (index > 0 || pose.resolved ? e.points : 0),
      away: e.visitor - e.away + (index === 1 && pose.resolved ? e.away : 0),
      resolved: pose.resolved,
    };
  },
  /* Broadcast slow motion around a block's contact (so the swat can be seen at any playback speed): the play slows to a
     quarter of the playback speed (and never faster than real time) for about half a second either side, easing in and
     out. 1 otherwise, and with reduced motion. */
  slowMo() {
    if (!this.motion || !this.clips) return 1;
    const i = Math.min(1, Math.floor(this.playTime / CLIP_SECONDS)),
      c = this.clips[i];
    if (c?.outcome !== 'block') return 1;
    const u = (this.playTime - i * CLIP_SECONDS) / CLIP_SECONDS,
      d = Math.abs(u - blockHit(c.kind)) * CLIP_SECONDS, // seconds of play from the contact
      k = Math.max(0, Math.min(1, (d - 0.12) / 0.4)),
      slow = Math.min(0.25, 1 / Math.max(1, this.speed || 1));
    return slow + (1 - slow) * k * k * (3 - 2 * k);
  },
  /* Before a play, if anyone is far from his starting spot (the other end after a basket or a rebound), the play clock waits
    while everyone runs there at a game pace: about 5.5 units a second on average (a run, quicker in the middle of the trip),
    each player at his own distance, the new ball handler dribbling it up. Presentation only: the play itself is unchanged.
    From motion version 4 (of the play the run leads into) it is a run a body can make (motion.js TRANSIT), on the game
    clock (frameDt, as the reactions and keepApart): it lasts as long as the longest trip needs at a body's pace, and
    every trip goes on from the way he was moving (drawn) and comes onto his spot as the play starts, moving as the play
    starts him (each body starts its play on the move); he is drawn following his trip at no more than a sprint (paced). */
  startTransit(clip, index) {
    if (!this.motion || !this.posed) return false;
    const start = sampleClip(clip, 0).actors,
      RUN = 5.5,
      MAX = 4.2,
      human = (clip.v ?? 1) >= 4,
      STEP = 0.02, // (seconds of the play: how it starts him moving)
      next = human ? sampleClip(clip, STEP).actors : null;
    let longest = 0;
    this.people.forEach((p, i) => {
      const q = ownSpot(p);
      if (start[i]) longest = Math.max(longest, Math.hypot(start[i].x - q.x, start[i].z - q.z));
    });
    if (longest < 1.5) return false; // close enough: the usual quick ease
    let dur = Math.min(MAX, longest / RUN) + 0.2;
    this.people.forEach((p, i) => {
      const a = start[i],
        q = ownSpot(p),
        d = a ? Math.hypot(a.x - q.x, a.z - q.z) : 0,
        u = p.userData;
      u.from = {
        x: q.x,
        y: p.position.y,
        z: q.z,
        yaw: p.rotation.y,
        t0: 0,
        dur: Math.min(dur - 0.2, Math.max(0.35, d / RUN)),
      };
      u.pace = null;
      if (!human || !a) return;
      // (his own way of moving, as ownSpot: without a come-over's, which goes on on top of his run)
      const c = u.come,
        v = drawnSpeed(u);
      Object.assign(u.from, {
        human,
        v0: [v[0] - (c?.vx || 0), v[1] - (c?.vz || 0)],
        v1: [(next[i].x - a.x) / STEP, (next[i].z - a.z) / STEP],
      });
    });
    // version 4: every trip ends as the play starts, and the run lasts as long as the longest needs at a body's pace
    // and the trips keep out of each other's way (motion.js runApart: as keepApart would keep them, less the reactions)
    if (human) {
      const o = clip.team === 'home' ? 0 : 5,
        contacts = sampleClip(clip, 0).contacts || [],
        trips = this.people
          .map(({ userData: { from: f } }, i) => {
            if (!f.human) return null;
            return { a: f, b: start[i], v0: f.v0, v1: f.v1, slot: i, pinned: i === o, from: f };
          })
          .filter(Boolean);
      // a teammate still coming over to the scorer: his come-over, as the run will draw it on top of his trip (towards
      // the scorer on his own trip, at a jog, back on his run before the way in: reactionPlaces), is budgeted into it
      for (const r of trips) {
        const p = this.people[r.slot],
          re = this.reactions?.find(x => x.comes && x.partner && x.player === p),
          c = p.userData.come,
          mate = re && trips.find(q => this.people[q.slot] === re.partner);
        if (mate) r.offset = (T, n) => this.comeOverPath(re, c, r, mate, T, n);
      }
      dur = runFits(trips, dur);
      const need = (i, j) =>
        (i === o && j === 5 - o) || (i === 5 - o && j === o)
          ? clip.outcome === 'block'
            ? SPACE.block
            : SPACE.contest
          : (contacts.find(([a, b]) => (a === i && b === j) || (a === j && b === i))?.[2] ?? SPACE.min);
      runApart(trips, dur, need);
      for (const r of trips) r.from.detour = r.detour;
      for (const p of this.people) if (p.userData.from.human) p.userData.from.dur = dur;
    }
    const b = this.ball.position;
    this.ballFrom = { x: b.x, y: b.y, z: b.z, t0: 0 };
    this.transit = human ? { t: 0, dur, human } : { t: 0, dur };
    return true;
  },
  /* Version 4's run between plays and the start of the play after it: where player p is drawn, following where the frame
     puts him (at: keepApart's spot for him) at no more than TRANSIT's sprint, from the way he was drawn moving as the run
     began. */
  paced(p, at) {
    const u = p.userData,
      v = u.pace ? null : drawnSpeed(u),
      s = (u.pace ??= { x: p.position.x, z: p.position.z, vx: v[0], vz: v[1] });
    follow(s, at.x, at.z, this.frameDt || 0, TRANSIT, false, true);
    return { x: s.x, z: s.z };
  },
  /* A come-over's offset at n + 1 even moments of a run T seconds long (version 4, [[x, z]]), worked out as reactionPlaces
     draws it: toward his partner on the partner's trip, followed at the jog (comeStep), never further off his trip than
     he can jog back from before the way in. re: the reaction; c: his come-over as it is now (or none); me, mate: the two
     trips. */
  comeOverPath(re, c, me, mate, T, n) {
    const s = { x: c?.x || 0, z: c?.z || 0, vx: c?.vx || 0, vz: c?.vz || 0 },
      h = T / n,
      out = [[s.x, s.z]];
    for (let k = 1; k <= n; k++) {
      const tau = k * h,
        a = runAt(me.a, me.b, me.v0, me.v1, T, tau, me.detour),
        b = runAt(mate.a, mate.b, mate.v0, mate.v1, T, tau, mate.detour),
        at = reactionPlace(re.kind, re.t + tau, re.delay, a, b, re.reach),
        most = comeReach(T - tau - TRANSIT.lead - Math.hypot(s.vx, s.vz) / COME.brake);
      let tx = at.x - a.x,
        tz = at.z - a.z;
      const l = Math.hypot(tx, tz);
      if (l > most) [tx, tz] = [(tx / l) * most, (tz / l) * most];
      comeStep(s, tx, tz, h);
      out.push([s.x, s.z]);
    }
    return out;
  },
  /* Everyone drawn by paced is on the spot the frame puts him, moving as it moves him. */
  caughtUp() {
    return this.people.every(p => {
      const s = p.userData.pace;
      return (
        !s || (Math.hypot(s.tx - s.x, s.tz - s.z) < 0.005 && Math.hypot(s.tvx - s.vx, s.tvz - s.vz) < 0.05)
      );
    });
  },
  // Remember where everything is drawn right now; the next poses ease out of it instead of jumping.
  snapshot(t0) {
    if (!this.posed) return;
    this.people.forEach(p => {
      const q = ownSpot(p);
      p.userData.from = { x: q.x, y: p.position.y, z: q.z, yaw: p.rotation.y, t0 };
    });
    const b = this.ball.position;
    this.ballFrom = { x: b.x, y: b.y, z: b.z, t0 };
  },
  blend(from, pose, t) {
    if (!from || !this.motion) return pose;
    const dx = pose.x - from.x,
      dz = pose.z - from.z,
      d = Math.hypot(dx, dz, pose.y - from.y);
    from.dur ??= Math.min(1.35, Math.max(0.3, d / 8));
    const w = Math.max(0, (t - from.t0) / from.dur);
    if (w >= 1 || d < 1e-4) return pose;
    // (version 4's run between plays: a body's trip, motion.js runAt)
    const s = w * w * (3 - 2 * w),
      turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k,
      trip = Math.min(1, d / 2) * Math.sin(w * Math.PI),
      at = from.human ? runAt(from, pose, from.v0, from.v1, from.dur, t - from.t0, from.detour) : null;
    return {
      ...pose,
      x: at ? at.x : from.x + dx * s,
      y: from.y + (pose.y - from.y) * s,
      z: at ? at.z : from.z + dz * s,
      yaw: turn(turn(from.yaw, pose.yaw, s), Math.atan2(dx, dz), trip * 0.9),
      run: Math.max(pose.run, trip),
    };
  },
  /* The moment a play resolves (once per play): who reacts to it (src/reactions.js), kept by player, not by slot, since
     bodies are re-ordered for the next play; the home crowd's cheer; the camera's impact shake. o: the offence's first slot. */
  resolvePlay(clip, o) {
    const roles = {
      shooter: this.people[o],
      helper: this.people[o + 1],
      marker: this.people[5 - o],
      winner:
        clip.outcome === 'block' && clip.recovery === 'offense'
          ? this.people[blockPlan(clip, this.releasePoint(clip)).win.i]
          : null,
    };
    // version 4 sends teammates over to the scorer and pairs them up: the ones near him where the play ends (by slot;
    // the five comes after the end), from wherever they are then
    const who = r => (!r ? null : r.role === 'mate' ? this.people[r.slot] : roles[r.role]),
      end = (clip.v ?? 1) >= 4 ? sampleClip(clip, CLIP_SECONDS).actors : null;
    this.reactions = reactionsFor(clip, end && { pos: end, o })
      .map(r => ({
        player: who(r),
        kind: r.kind,
        t: 0,
        delay: r.delay || 0,
        partner: who(r.partner),
        comes: r.role === 'mate', // he goes over to his partner (reactionPlace), this far
        reach: r.reach ?? null,
      }))
      .filter(r => r.player && (!r.partner || r.partner !== r.player));
    // the home crowd jumps up for a Kangs basket (longest for a three or a dunk) and for a stop on defence
    const big = SHOTS[clip.kind]?.three || isDunk(clip.kind);
    if (clip.points && clip.team === 'home') this.cheer = big ? 1.6 : 1;
    else if (clip.team === 'away' && (clip.outcome === 'block' || clip.outcome === 'steal')) this.cheer = 1;
    if (isDunk(clip.kind) && clip.points) this.shake = 0.24;
    else if (clip.outcome === 'block') this.shake = 0.18;
  },
  /* Version 4 reactions that bring a teammate over to the scorer (src/reactions.js reactionPlace): his wanted spot (changed
     in place) taken toward his partner's. Returns the pairs [i, j, gap] that keepApart lets come as close as the
     reaction stands them (a chest bump: SPACE.contest). */
  reactionPlaces(wanted) {
    const pairs = [],
      dt = this.frameDt || 0;
    this.people.forEach((p, i) => {
      const r = this.reactions?.find(x => x.comes && x.partner && x.player === p),
        j = r ? this.people.indexOf(r.partner) : -1,
        c = p.userData.come;
      if (!r && !c) return;
      // the offset the come-over wants now (none once it is over or called off), followed at a jog (comeStep): kept
      // apart from where the play puts him, so the run between plays starts from his own spot (startTransit, snapshot)
      const at = j >= 0 ? reactionPlace(r.kind, r.t, r.delay, wanted[i], wanted[j], r.reach) : wanted[i],
        s = (p.userData.come ??= { x: 0, z: 0, vx: 0, vz: 0, clip: this.clipIndex }), // (the play it started in)
        fresh = s.on !== !!r && s.tx != null;
      s.on = !!r;
      // in the run between plays, never further off his own run than he can jog back from before the next play starts
      let tx = at.x - wanted[i].x,
        tz = at.z - wanted[i].z;
      if (this.transit) {
        // (less the time to stop and turn round if he is moving: his offset's own speed over the jog's braking; version 4's
        // run between plays ends on the next play's own way in: he is back on his run before that, TRANSIT.lead)
        const tr = this.transit,
          most = comeReach(
            tr.dur - tr.t - (tr.human ? TRANSIT.lead : 0.5) - Math.hypot(s.vx, s.vz) / COME.brake,
          ),
          l = Math.hypot(tx, tz);
        if (l > most) [tx, tz] = [(tx / l) * most, (tz / l) * most];
      }
      comeStep(s, tx, tz, dt, fresh);
      wanted[i] = { ...wanted[i], x: wanted[i].x + s.x, z: wanted[i].z + s.z };
      // a pair that stands closer than SPACE.min (the chest bump) keeps that allowance until he is back on his spot
      if (r) [s.partner, s.gap] = [r.partner, PAIR[r.kind]?.gap ?? SPACE.min];
      const k = s.partner ? this.people.indexOf(s.partner) : -1;
      if (k >= 0 && s.gap < SPACE.min) pairs.push([i, k, s.gap]);
      // back on his spot and still: done
      if (!r && Math.hypot(s.x, s.z) < 1e-4 && Math.hypot(s.vx, s.vz) < 1e-3) p.userData.come = null;
    });
    return pairs;
  },
  /* A possession over (play, clear): a come-over still under way stays where it is drawn, and nothing of it is carried
     into the next possession (its start, and the idle gym, take everyone from where they are drawn). */
  dropComeOvers() {
    for (const p of this.people || []) if (p.userData.come) p.userData.come = null;
  },
  /* At the start of the next play: a come-over (and the scorer's half of it) that cannot be over and back before that play
     begins (`avail` seconds of the run between them, 0 without one) is called off; he jogs back to his own run at once. */
  trimReactions(avail) {
    const late = new Set();
    for (const r of this.reactions || [])
      if (
        r.comes &&
        r.t < r.delay + (REACTIONS[r.kind] || 0) + comeTime(r.reach ?? 0) &&
        r.delay + (REACTIONS[r.kind] || 0) - r.t + comeTime(r.reach ?? 0) > avail - 0.4
      )
        late.add(r.player);
    if (late.size) this.reactions = this.reactions.filter(r => !late.has(r.player) && !late.has(r.partner));
  },
  /* Where the ball is drawn in a play (playFrame): the play's ball, but held by the handler (or the stealer) while he is
     still easing into his spot, carried up the floor in the run between plays, on a finish's own path, and scaled with a
     player drawn taller or shorter than his model; passed along an arc when it changes hands (blendBall). o: the
     offence's first slot; fin: the shooter's finish frame (src/finishes.js) or null; tr: the run between plays or null. */
  placePlayBall({ pose, clip, o, clipTime, fin, tr }) {
    // motion version 3: the ball is where its own physics puts it (src/ballsim.js), from where it was as the play began
    if (pose.ballModel === 'physical' && !tr) {
      const b = this.blendBall(pose.ball, clipTime);
      this.ball.position.set(b.x, b.y, b.z);
      // version 4: the dribbled ball drawn clear of the dribbler's legs as he is posed this frame (motion.js clearBall),
      // its offset from the play's ball changing no faster than SELF.ballStep a frame (this.ballClear keeps it)
      clearBall(this.holder, this.ball.position, pose.ballRadius || 0.13, {
        version: this.bodyVersion,
        state: (this.ballClear ??= {}),
        dribbling: !!pose.dribble && !!this.holder,
      });
      return;
    }
    this.ballClear = null; // the version 4 dribble offset (above) starts afresh with the next physical ball
    const u = clipTime / CLIP_SECONDS;
    // While a player is still easing into place the ball stays in his hands (the handler, or the defender after a steal).
    const sm = x => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x)),
      off = j => [this.people[j].position.x - pose.actors[j].x, this.people[j].position.z - pose.actors[j].z],
      a = off(o),
      b = off(5 - o),
      st = clip.outcome === 'steal' ? sm((u - 0.27) / 0.09) : 0,
      hold = 1 - sm((u - shotTiming(clip.kind).release + 0.06) / 0.06);
    // in transition the new ball handler dribbles it up the floor (after a short pass to him if it is elsewhere)
    const h = this.people[o],
      hy = h.rotation.y,
      carried = {
        x: h.position.x - Math.cos(hy) * 0.38 + Math.sin(hy) * 0.3,
        y: dribbleAt(this.gait / DRIBBLE.period).ball,
        z: h.position.z + Math.sin(hy) * 0.38 + Math.cos(hy) * 0.3,
      };
    // a ball in the hands of a player drawn taller or shorter than his model is drawn scaled about his feet with him
    // (presentation only: the play's ball is untouched, and the flight starts where it always did)
    const held = {
        x: pose.ball.x + (a[0] + (b[0] - a[0]) * st) * hold,
        y: pose.ball.y,
        z: pose.ball.z + (a[1] + (b[1] - a[1]) * st) * hold,
      },
      k = fin?.ball ? 0 : (h.scale.x - 1) * hold * (1 - st); // a finish scales its own path
    if (k) {
      held.x += (held.x - h.position.x) * k;
      held.y += (held.y - pose.actors[o].y) * k;
      held.z += (held.z - h.position.z) * k;
    }
    if (fin?.ball) {
      held.x = fin.ball[0];
      held.y = fin.ball[1];
      held.z = fin.ball[2];
    }
    const ball = this.blendBall(tr ? carried : held, tr ? tr.t : clipTime);
    this.ball.position.set(ball.x, ball.y, ball.z);
  },
  /* One frame of a play (frame): the play clock and the run between plays (transit), the cast re-ordered for each play,
     every player's pose (the play's spot kept apart, a finish, an action, a reaction), the ball, its trail and the nets,
     the score, the reactions and the crowd when the play resolves, and onPresentation for the UI. */
  playFrame(dt) {
    // Between clips the play clock waits while everyone runs to the next play at a game pace (see startTransit).
    if (!this.paused) {
      const tr = this.transit;
      if (tr) {
        // (version 4: on the game clock, frameDt, the reactions' and keepApart's: in slow motion too)
        tr.t += tr.human ? this.frameDt || 0 : dt * this.speed;
        if (tr.t >= tr.dur) {
          this.transit = null;
          this.people.forEach(p => (p.userData.from = null));
          const b = this.ball.position;
          this.ballFrom = { x: b.x, y: b.y, z: b.z, t0: 0 };
          // version 4: the play starts where the run leaves off (its clock takes the part of this frame after the run), and
          // anyone not quite on its path yet catches up with it at the run's pace (paced, until caughtUp)
          if (tr.human) [this.playTime, this.settling] = [this.playTime + tr.t - tr.dur, true];
        }
      } else this.playTime = Math.min(CLIP_SECONDS * 2, this.playTime + dt * this.speed * this.slowMo());
    }
    let presentation = this.presentation(),
      clip = presentation.clip,
      index = presentation.index,
      clipTime = Math.min(CLIP_SECONDS, this.playTime - index * CLIP_SECONDS);
    // New clip: re-order bodies (never re-dress them) so the clip's defender is people[0], then ease everyone from where they stand.
    if (index !== this.clipIndex) {
      this.spacing = {}; // bodies are re-ordered for the new play; it starts from where everyone is drawn
      this.clipIndex = index;
      this.settling = false;
      const lineup = this.event.lineup || this.state?.players.filter(p => p.starter) || [];
      let home = [...lineup];
      if (index === 1 && clip.defenderId !== undefined)
        home.sort((a, b) => (a.id === clip.defenderId ? -1 : b.id === clip.defenderId ? 1 : 0));
      this.cast(home, true);
      this.castVisitors();
      this.trail.forEach(d => (d.visible = false));
      if (this.startTransit(clip, index)) {
        this.playTime = index * CLIP_SECONDS;
        clipTime = 0;
        presentation = this.presentation();
      } else this.snapshot(clipTime);
      // version 4: a teammate coming over is back on his own spot before the next play starts
      // (game seconds, as the reactions' clock; version 4's run ends on the next play's way in, which he is back before)
      const tr = this.transit;
      this.trimReactions(tr ? tr.dur - (tr.human ? TRANSIT.lead - 0.5 : 0) : 0);
    } else if (this.motion !== this.blendMotion) this.snapshot(clipTime);
    this.blendMotion = this.motion;
    // (as a rule the moment presentation() sampled this frame: basketball.js sampleClip is pure, so once is enough)
    const when = this.motion ? clipTime : presentation.resolved ? CLIP_SECONDS : 0,
      seen = this.presented,
      pose = seen?.clip === clip && seen.time === when ? seen.pose : sampleClip(clip, when);
    // the play's motion version for the bodies (motion.js: from version 4 they keep out of themselves); older plays none
    this.bodyVersion = pose.bodyVersion || 0;
    if (!this.transit) {
      // in a play the hand keeps the play's beat; motion version 3 dribbles a real bounce (src/ballsim.js) and says
      // where the hand is
      this.dribble = pose.dribble ?? dribbleAt(pose.bounce);
      this.dribbleHand = this.dribble.hand;
      // and who has the ball (version 3 knows; the old plays leave Arena.frame's guess, the nearest player)
      if (pose.holder !== undefined) this.holder = pose.holder >= 0 ? this.people[pose.holder] : null;
    }
    this.ballPhysical = !this.transit && pose.ballModel === 'physical';
    const o = clip.team === 'home' ? 0 : 5,
      ease = !this.motion ? 1 : this.paused ? 0 : 1 - Math.exp(-dt * this.speed * 22);
    const tr = this.transit;
    // where the play wants everyone, then personal space (motion.js keepApart): about 3 ft apart, going round each other
    // instead of through; the ball handler is never pushed, and the defender contesting him may come a little closer
    const wanted = pose.actors.map((p, i) =>
        this.blend(
          this.people[i].userData.from,
          tr ? { ...p, arms: i === o ? 'dribble' : 'run' } : p,
          tr ? tr.t : clipTime,
        ),
      ),
      pairs = this.reactionPlaces(wanted),
      // a teammate coming over keeps SPACE.min from everyone through the play he started in and the run after it, until
      // he is back on his own run (offset and its speed next to nothing: the end of the run is the next play's own way in);
      // once the next play starts, its own allowances (a contest, a screen) hold again
      coming = p => {
        const c = p.userData.come;
        return (
          !!c &&
          (Math.hypot(c.x, c.z) > 0.01 || Math.hypot(c.vx, c.vz) > 0.05) &&
          (!!this.transit || c.clip === this.clipIndex)
        );
      },
      mk = 5 - o,
      spaced = keepApart((this.spacing ??= {}), wanted, {
        pinned: new Set([o]),
        dt: this.motion ? this.frameDt : 0,
        // (version 4's run between plays: over a few frames, and none by its end, on the next play's own way in)
        pace: tr?.human ? TRANSIT.keep : null,
        fade: tr?.human ? smooth01((tr.t - tr.dur + TRANSIT.lead) / TRANSIT.lead) : 0,
        // motion version 3 keeps players apart itself and says which pairs may come closer (pose.contacts: a contest,
        // a block, a steal's reach, a screen); this frame-by-frame push only covers the ease from the last play's spots
        // (a teammate coming over to the scorer is not in the play's contacts: he keeps his distance from everyone, so no
        // allowance runs out under him when the next play starts)
        gap: (i, j) =>
          pairs.find(([a, b]) => (a === i && b === j) || (a === j && b === i))?.[2] ??
          (coming(this.people[i]) || coming(this.people[j])
            ? SPACE.min
            : pose.contacts?.find(([a, b]) => (a === i && b === j) || (a === j && b === i))?.[2]) ??
          ((i === o && j === mk) || (i === mk && j === o)
            ? clip.outcome === 'block'
              ? SPACE.block
              : SPACE.contest
            : SPACE.min),
      }),
      // version 4's run between plays and the start of the play after it: everyone drawn where a body can be (paced)
      kept = tr?.human || this.settling ? spaced.map((k, i) => this.paced(this.people[i], k)) : spaced;
    if (this.settling && (this.caughtUp() || clipTime > 1)) {
      this.settling = false;
      for (const p of this.people) p.userData.pace = null;
    }
    // a jump shooter's arms take the shot's form (basketball.js shotHands: the title jumper's), his legs their own jump
    const feet = (this.shooterFeet ??= new THREE.Vector3()).set(kept[o].x, pose.actors[o].y, kept[o].z),
      shooterArms =
        pose.shotHands && !tr ? this.shotPerform(pose.shotHands, feet, this.people[o].scale.x) : null,
      blockerArm = pose.blockHands && !tr ? this.shotPerform(pose.blockHands, null, 1, 0.9) : null; // spread hands swat
    // a finish at the rim (src/finishes.js): the shooter's hands, body, legs in the air, turn, the euro's side step, the
    // dunk's elevation and rim hang, and the ball on the finish's path; the putback's dip and two-hand rise
    const rel = !tr ? this.releasePoint(clip) : null,
      sh = this.people[o],
      fin = rel
        ? finishFrame(
            clip,
            clipTime,
            { x: kept[o].x, z: kept[o].z, yaw: pose.actors[o].yaw, y: pose.actors[o].y, scale: sh.scale.x },
            pose.ball,
            rel,
          )
        : null,
      pb = rel ? putbackFrame(clip, clipTime, rel) : null,
      // passes, catches, steals, rebounds and contests (src/actions.js), one per player at most
      acts = new Map();
    if (!tr) for (const a of actionFrames(clip, clipTime, pose)) if (!acts.has(a.actor)) acts.set(a.actor, a);
    this.finish = fin;
    wanted.forEach((w, i) => {
      const f = i === o ? fin : null,
        q = {
          ...w,
          x: kept[i].x + (f?.shift?.[0] || 0),
          y: w.y + (f?.lift || 0),
          z: kept[i].z + (f?.shift?.[2] || 0),
          ...(i === o && shooterArms ? { perform: shooterArms } : {}),
          ...(i === mk && blockerArm ? { perform: blockerArm } : {}),
        };
      const act = acts.get(i);
      if (act && !f && !(i === mk && blockerArm) && !(pb && i === pb.actor)) {
        q.perform = this.finishPerform(act);
        q.y += act.lift || 0;
        if (act.legs) q.airLegs = act.legs;
        if (act.arms) q.arms = act.arms;
      }
      // version 4: the ball handler's body performs the change of hands the play's ball makes (src/moves/stage.js)
      if (!q.perform && !tr && pose.changes) {
        const P = this.people[i],
          cp = changePerform(
            pose.changes,
            i,
            clipTime,
            { x: q.x, z: q.z, yaw: P.rotation.y },
            P.scale.x,
            this.ball.position,
          );
        if (cp) q.perform = cp;
      }
      // a reaction to the last play (src/reactions.js), when nothing else is moving his arms: it plays over his jog
      // (version 4: a player can have two, one after the other: the scorer's own moment, then the five with a teammate)
      if (!q.perform)
        for (const re of this.reactions || []) {
          if (re.player !== this.people[i]) continue;
          const P = this.people[i],
            pp = re.partner?.position,
            rf = reactionFrame(
              re.kind,
              re.t - re.delay,
              { x: q.x, z: q.z, y: q.y, yaw: P.rotation.y, scale: P.scale.x },
              pp ? { x: pp.x, z: pp.z, y: pp.y, scale: re.partner.scale.x } : null,
            );
          if (!rf) continue;
          q.perform = this.finishPerform(rf);
          if (rf.face != null) q.yaw = mixAngle(q.yaw, rf.face, rf.weight); // the two turn to each other
          q.y += rf.lift || 0;
          break;
        }
      if (f)
        Object.assign(q, {
          perform: this.finishPerform(f),
          yawAdd: f.yaw,
          airLegs: f.legs,
          airLead: f.legSide,
        });
      if (pb && i === pb.actor)
        Object.assign(q, {
          perform: this.finishPerform({ body: pb.body }),
          airLegs: pb.legs,
          airLead: 'R',
        });
      this.posePlayer(this.people[i], q, this.gait, ease);
    });
    this.placePlayBall({ pose, clip, o, clipTime, fin, tr });
    this.spinBall(pose.flying);
    this.focusRing.visible = true;
    this.focusRing.position.x = this.people[o].position.x;
    this.focusRing.position.z = this.people[o].position.z;
    this.nets.forEach(n => (n.mesh.rotation.y = n.side === (clip.team === 'home' ? 1 : -1) ? pose.net : 0));
    const flight = pose.flying ? flightPath(clip) : null; // the shot's parabola (no re-sampling of the play)
    this.trail.forEach((d, i) => {
      d.visible = this.motion && !!flight;
      if (d.visible) {
        const previous = flight(Math.max(0, clipTime - i * 0.025));
        d.position.set(previous.x, previous.y, previous.z);
      }
    });
    this.score(presentation.home, presentation.away);
    // how fast everyone is drawn moving (units a game second): what version 4's run between plays starts from
    const k = this.frameDt || 0;
    for (const p of this.people) {
      const d = (p.userData.drawn ??= { x: p.position.x, z: p.position.z, vx: 0, vz: 0 });
      if (k > 0) [d.vx, d.vz] = [(p.position.x - d.x) / k, (p.position.z - d.z) / k];
      [d.x, d.z] = [p.position.x, p.position.z];
    }
    const impact = `${this.run}|${index}`;
    for (const r of this.reactions || []) r.t += this.frameDt || 0;
    if (presentation.resolved && this.impactKey !== impact) {
      this.impactKey = impact;
      this.resolvePlay(clip, o);
    }
    const key = `${index}|${pose.phase}|${presentation.resolved}|${presentation.done}`;
    if (key !== this.presentKey) {
      this.presentKey = key;
      this.onPresentation?.(presentation);
    }
  },
};
