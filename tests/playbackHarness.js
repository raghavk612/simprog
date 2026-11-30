// The Arena's playback (src/arena/playback.js) on ten plain bodies, without drawing or skeletons: posePlayer puts each body
// where the frame wants him, and each frame's game clock (frameDt) is worked out as Arena.frame does. Shared by
// tests/comeover.test.js and tests/transit.test.js, with the seeded possessions they play.
import * as THREE from 'three';
import { playbackMethods } from '../src/arena/playback.js';
import { poseMethods } from '../src/arena/pose.js';
import { CLIP_SECONDS, sampleClip } from '../src/basketball.js';
import { SPACE, runAt } from '../src/motion.js';
import { PAIR } from '../src/reactions.js';
import * as L from '../scripts/motion-lib.mjs';

export const dt = 1 / 60,
  M = L.M; // metres per game unit

/* The Arena's playback on ten bodies. reactions: false drops every reaction as the play resolves (the same play without
   them, to compare). */
export function gym(reactions = true, speed = 1) {
  const g = Object.assign(Object.create({ ...playbackMethods, ...poseMethods }), {
    people: Array.from({ length: 10 }, () => {
      const p = new THREE.Group();
      p.userData = {};
      return p;
    }),
    ball: new THREE.Group(),
    trail: [],
    nets: [],
    focusRing: { visible: false, position: new THREE.Vector3() },
    motion: true,
    posed: true,
    // (the Arena's own frame clock, a THREE.Clock: playback keeps its game time elsewhere, gameClock)
    clock: {
      getDelta() {
        return 1 / 60;
      },
    },
    speed,
    frameDt: dt * speed,
    gait: 0,
    run: 0,
    state: null,
    cast() {},
    castVisitors() {},
    score() {},
    spinBall() {},
    endFly() {},
    placePlayBall({ pose }) {
      this.ball.position.set(pose.ball.x, pose.ball.y, pose.ball.z);
    },
    blendBall: b => b,
    posePlayer(p, q) {
      p.position.set(q.x, q.y, q.z);
      p.rotation.set(0, q.yaw, 0);
    },
  });
  if (!reactions) {
    const resolve = g.resolvePlay;
    g.resolvePlay = function (clip, o) {
      resolve.call(this, clip, o);
      this.reactions = [];
    };
  }
  return g;
}
/* One frame, as Arena.frame runs it: the game seconds it covers (the reactions', keepApart's and the run between plays'
   clock: the playback speed, slowed around a block's contact), then the play's frame. */
export function step(g) {
  g.frameDt = g.paused ? 0 : dt * (g.speed || 1) * g.slowMo();
  g.playFrame(dt);
  // (as Arena.frame reads it every frame: playback must leave it a clock)
  g.clock.getDelta();
}
/* The bodies of a gym put on the first spots of a possession's first play (where a gym that has played before has them,
   instead of all on one spot: a run from there is no run between plays). */
export function onFirstSpots(g, event) {
  const at = sampleClip(event.plays[0], 0).actors;
  g.people.forEach((p, i) => p.position.set(at[i].x, 0, at[i].z));
  return g;
}
/* Version 4's run between plays as it is planned (playback.js startTransit; motion.js runAt, runPlan; the come-overs'
   comePlan): every body's planned spot `rate` times a game second, from where the play before ended to the next play's
   start: {dur, at: [[[x, z] by body] by moment]}; null when no such run is on. */
export function planned(g, rate = 30) {
  const tr = g.transit;
  if (!tr?.human) return null;
  const start = sampleClip(g.clips[g.clipIndex], 0).actors,
    n = Math.ceil(tr.dur * rate),
    at = [];
  for (let k = 0; k <= n; k++) {
    const tau = (k * tr.dur) / n;
    at.push(
      g.people.map((p, i) => {
        const f = p.userData.from,
          q = runAt(f, start[i], f.v0, f.v1, tr.dur, tau, f.detour),
          c = tr.come?.get(p)?.at(tau) || [0, 0],
          h = f.hand?.(tau) || [0, 0]; // (his hand-off: the path he can follow, startTransit)
        return [q.x + c[0] + h[0], q.z + c[1] + h[1]];
      }),
    );
  }
  return { dur: tr.dur, at };
}
/* What run records of each frame, by name: each body's drawn spot, the clip, whether the run between plays is on, the
   come-overs (and the pairs a reaction brings together), the play clock and the frame's game seconds, keepApart's push and
   how far a body is drawn behind his run. */
const RECORD = {
  at: g => g.people.map(p => [p.position.x, p.position.z]),
  clip: g => g.clipIndex,
  transit: g => !!g.transit,
  comes: g => (g.reactions || []).filter(r => r.comes).map(r => g.people.indexOf(r.player)),
  come: g => g.people.map(p => (p.userData.come ? [p.userData.come.x, p.userData.come.z] : [0, 0])),
  // the two of each reaction that brings them together (a high five, a chest bump), by slot, and how close it lets them
  partners: g =>
    (g.reactions || [])
      .filter(r => r.partner)
      .map(r => [g.people.indexOf(r.player), g.people.indexOf(r.partner), PAIR[r.kind]?.gap ?? SPACE.min]),
  time: g => g.playTime,
  dt: g => g.frameDt,
  dur: g => g.transit?.dur ?? null, // (how long the run between plays is planned to last, game seconds)
  // (the run's plan, on its first frame only: planned)
  plan: g => (g.transit?.human && !g.transit.recorded ? ((g.transit.recorded = true), planned(g)) : null),
  // keepApart's push this frame (spacing.off): drawn less this is where the play (with the come-over) wants him
  off: g =>
    g.people.map((p, i) => {
      const o = g.spacing?.off?.[i];
      return [o?.x || 0, o?.z || 0];
    }),
  // where keepApart puts him this frame (spacing.drawn): less its push, where the play (or the run's plan) wants him
  kept: g => g.spacing?.drawn?.map(q => [q.x, q.z]) ?? null,
  // how far his plan in the run between plays is off his trip, come-over and detour (his hand-off, startTransit)
  hand: g =>
    g.people.map(p => {
      const h = g.transit?.human && p.userData.from?.hand?.(g.transit.t);
      return h ? Math.hypot(...h) : 0;
    }),
  // how far he is drawn behind where the run between plays (or the start of the play after it) puts him (paced)
  lag: g =>
    g.people.map(p => {
      const s = p.userData.pace;
      return s ? Math.hypot(s.tx - s.x, s.tz - s.z) : 0;
    }),
};
/* Every frame of a possession, as RECORD (or only the names in `fields`). g: the gym to play it on (by default a new one,
   its bodies on their first spots). until(g): stop after the first frame it holds for. */
export function run(
  event,
  reactions = true,
  speed = 1,
  g = null,
  until = null,
  fields = Object.keys(RECORD),
) {
  const out = [],
    take = fields.map(k => [k, RECORD[k]]);
  g ??= onFirstSpots(gym(reactions, speed), event);
  g.play(event);
  for (let f = 0; f < 60 * 120 && g.playTime < 2 * CLIP_SECONDS; f++) {
    step(g);
    const rec = {};
    for (const [k, get] of take) rec[k] = get(g);
    out.push(rec);
    if (until?.(g)) break;
  }
  out.gym = g;
  return out;
}

/* Seeded possessions: a Kangs play then the visitors' (each picked from `home` and `away`, clips of the motion-lib set),
   at motion version v. */
export const CLIPS = L.clipSet();
export function possession(r, home, away, v = 4) {
  const { clip } = home[Math.floor(r() * home.length)];
  return {
    home: 10,
    visitor: 10,
    points: clip.points,
    away: 0,
    lineup: [],
    plays: [
      { ...clip, v },
      { ...away[Math.floor(r() * away.length)].clip, v },
    ],
  };
}
