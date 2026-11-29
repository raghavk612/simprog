// Motion version 4: a teammate who comes over to the scorer (src/reactions.js), as the Arena draws him through the end of
// the play, the run to the next play's spots (playback.js startTransit / blend) and into the next play. The Arena's
// playback methods run here on ten plain bodies (no drawing, no skeleton): his drawn path with the reactions on, less his
// drawn path with them off, is the come-over alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { playbackMethods } from '../src/arena/playback.js';
import { poseMethods } from '../src/arena/pose.js';
import { CLIP_SECONDS, sampleClip } from '../src/basketball.js';
import { SPACE } from '../src/motion.js';
import * as L from '../scripts/motion-lib.mjs';

const dt = 1 / 60,
  M = L.M; // metres per game unit

/* The Arena's playback on ten bodies: posePlayer puts each where the frame wants him. */
function gym(reactions = true, speed = 1) {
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
    speed,
    frameDt: dt * speed, // as the Arena's: game seconds a frame (the reactions' clock and the run between plays run on it)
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
/* Every frame of a possession: each body's drawn spot, the clip, whether the run between plays is on, the come-overs. */
function run(event, reactions, speed = 1, g = gym(reactions, speed)) {
  const out = [];
  g.play(event);
  for (let f = 0; f < 60 * (2 * CLIP_SECONDS + 6) && g.playTime < 2 * CLIP_SECONDS; f++) {
    g.playFrame(dt);
    out.push({
      at: g.people.map(p => [p.position.x, p.position.z]),
      clip: g.clipIndex,
      transit: !!g.transit,
      comes: (g.reactions || []).filter(r => r.comes).map(r => g.people.indexOf(r.player)),
      come: g.people.map(p => (p.userData.come ? [p.userData.come.x, p.userData.come.z] : [0, 0])),
      time: g.playTime,
      // where the play (with the come-over) wants him: drawn less keepApart's push this frame (spacing.off)
      want: g.people.map((p, i) => {
        const o = g.spacing?.off?.[i];
        return [p.position.x - (o?.x || 0), p.position.z - (o?.z || 0)];
      }),
    });
  }
  out.gym = g;
  return out;
}
/* A made Kangs play and the visitors' next one, seeded. */
const MADE = L.clipSet().filter(x => x.clip.outcome === 'made' && x.clip.team === 'home'),
  NEXT = L.clipSet().filter(x => x.clip.team === 'away');
const possession = (r, made = MADE, next = NEXT) => {
  const { clip } = made[Math.floor(r() * made.length)];
  return {
    home: 10,
    visitor: 10,
    points: clip.points,
    away: 0,
    lineup: [],
    plays: [
      { ...clip, v: 4 },
      { ...next[Math.floor(r() * next.length)].clip, v: 4 },
    ],
  };
};
/* Each frame of `on` with the frame of `off` at the same moment: in a play by the play clock, in the run between plays by
   the frames since it started (null where the other has none). */
const pairUp = (on, off) => {
  const key = (f, k, frames) =>
      f.transit
        ? `t${f.clip}:${k - frames.findIndex(g => g.transit && g.clip === f.clip)}`
        : `p${f.clip}:${Math.round(f.time * 6000)}`,
    at = new Map(off.map((f, k) => [key(f, k, off), f]));
  return on.map((f, k) => [f, at.get(key(f, k, on)) || null]);
};
/* Which come-overs are still on when the next play's run starts (each by the slot that comes over). */
const kept = frames => {
  const k = frames.findIndex(f => f.clip === 1);
  return k < 0 ? [] : [...new Set(frames[k].comes)].sort();
};

test('version 4: a teammate comes over and back at a jog through the end of the play and the run to the next one', () => {
  // seeded made Kangs plays with a teammate coming over (the bounds hold on PLAYS=160 too: see the report)
  const want = +(process.env.PLAYS || 24),
    r = L.rng(11),
    S = { plays: 0, jump: 0, drawn: [], speed: 0, accel: 0, left: 0, leftDrawn: 0 };
  for (let n = 0; n < want * 4 && S.plays < want; n++) {
    const event = possession(r),
      on = run(event, true);
    const mates = new Set(on.flatMap(f => f.comes));
    if (!mates.size) continue;
    S.plays++;
    const pairs = pairUp(on, run(event, false));
    for (const i of mates) {
      // his drawn path with the come-over less his drawn path without it: the come-over on top of his own run, and
      // keepApart's pushes off the players he comes up against (instant, a frame at a time, as for anyone)
      const d = pairs.map(([a, b]) => (b ? [a.at[i][0] - b.at[i][0], a.at[i][1] - b.at[i][1]] : null));
      for (let k = 1; k < pairs.length; k++) {
        if (!d[k] || !d[k - 1]) continue;
        const j = Math.hypot(d[k][0] - d[k - 1][0], d[k][1] - d[k - 1][1]);
        S.jump = Math.max(S.jump, j);
        S.drawn.push((j / dt) * M);
      }
      // the come-over itself (the offset the gym adds to where the play wants him, userData.come): a jog
      let v0 = null;
      for (let k = 1; k < on.length; k++) {
        const a = on[k - 1].come[i],
          b = on[k].come[i],
          v = [(b[0] - a[0]) / dt, (b[1] - a[1]) / dt];
        S.speed = Math.max(S.speed, Math.hypot(...v) * M);
        if (v0) S.accel = Math.max(S.accel, (Math.hypot(v[0] - v0[0], v[1] - v0[1]) / dt) * M);
        v0 = v;
      }
      // when the next play starts (its first frame after the run between plays): the come-over over, and he is drawn
      // within keepApart's give of where he is drawn without it
      const start = on.findIndex(f => f.clip === 1 && !f.transit);
      if (start >= 0) {
        S.left = Math.max(S.left, Math.hypot(...on[start].come[i]));
        if (d[start]) S.leftDrawn = Math.max(S.leftDrawn, Math.hypot(...d[start]));
      }
    }
  }
  const p99 = [...S.drawn].sort((x, y) => x - y)[Math.floor(S.drawn.length * 0.99)];
  if (process.env.SHOW) console.log(JSON.stringify({ ...S, drawn: p99 }));
  assert.ok(S.plays >= Math.min(want, 20), `plays with a teammate coming over: ${S.plays}`);
  // drawn: no pop (the pops were 0.24-0.88 in a frame; the jog moves him at most 0.08 a frame and a keepApart push off
  // a player he comes up against up to about as much again: 0.17 at most in 160 plays), and in 99% of frames no more
  // than a jog on top of his own run
  assert.ok(S.jump < 0.2, `no jump: at most ${S.jump.toFixed(3)} in a frame`);
  assert.ok(p99 <= 5, `99% of frames at most 5 m/s on top of his run (${p99.toFixed(2)})`);
  // the come-over itself: a jog (COME: 4.8 m/s, 5.8 m/s^2 at most)
  assert.ok(S.speed <= 5, `the come-over at most 5 m/s (${S.speed.toFixed(2)})`);
  assert.ok(S.accel <= 6, `and 6 m/s^2 (${S.accel.toFixed(2)})`);
  assert.ok(S.left < 0.02, `over when the next play starts (${S.left.toFixed(3)} left)`);
  assert.ok(
    S.leftDrawn < 0.3,
    `drawn within ${S.leftDrawn.toFixed(3)} of his path without it (keepApart's give)`,
  );
});

test('version 4: the same teammates come over at 2x and 4x playback as at 1x (the clocks are all game time)', () => {
  const r = L.rng(5),
    seen = { 1: 0, 2: 0, 4: 0 },
    diff = [];
  for (let n = 0; n < 24; n++) {
    const e = possession(r),
      at = { 1: kept(run(e, true, 1)), 2: kept(run(e, true, 2)), 4: kept(run(e, true, 4)) };
    for (const s of [1, 2, 4]) seen[s] += at[s].length;
    for (const s of [2, 4])
      if (String(at[s]) !== String(at[1])) diff.push(`${n} x${s}: ${at[s]} vs ${at[1]}`);
  }
  assert.ok(seen[1] >= 5, `come-overs still on at the next play at 1x: ${seen[1]}`);
  assert.deepEqual(diff, [], JSON.stringify(seen));
});

test('version 4: nothing of a come-over is left once the possession is over (a later play is drawn as it would be alone)', () => {
  const all = L.clipSet(),
    awayMade = all.filter(x => x.clip.outcome === 'made' && x.clip.team === 'away'),
    home = all.filter(x => x.clip.team === 'home'),
    old = all.filter(x => x.clip.team === 'home'),
    r = L.rng(9);
  let checked = 0,
    worst = 0;
  for (let n = 0; n < 24; n++) {
    // a possession that ends with a visitors' basket (a teammate may still be coming over as it ends), then a v3 one
    const first = possession(r, home, awayMade),
      later = {
        home: 10,
        visitor: 10,
        points: 0,
        away: 0,
        lineup: [],
        plays: [
          { ...old[Math.floor(r() * old.length)].clip, v: 3 },
          { ...NEXT[Math.floor(r() * NEXT.length)].clip, v: 3 },
        ],
      },
      a = run(first, true);
    if (!a.gym.people.some(p => p.userData.come)) continue;
    checked++;
    // the same bodies, drawn where they stand, with nothing else carried over
    const fresh = gym(true);
    fresh.people.forEach((p, i) => {
      p.position.copy(a.gym.people[i].position);
      p.rotation.copy(a.gym.people[i].rotation);
    });
    a.gym.clear();
    const x = run(later, true, 1, a.gym),
      y = run(later, true, 1, fresh);
    for (let k = 0; k < x.length; k++)
      for (let i = 0; i < 10; i++)
        worst = Math.max(worst, Math.hypot(x[k].at[i][0] - y[k].at[i][0], x[k].at[i][1] - y[k].at[i][1]));
  }
  assert.ok(checked >= 5, `possessions ending with a teammate still coming over: ${checked}`);
  assert.equal(worst, 0, `the later play is drawn off its path by ${worst.toFixed(3)}`);
});

test('version 4: the next play keeps its own allowances (a contest, a screen) whatever a come-over did before it', () => {
  const r = L.rng(13),
    bad = [];
  let checked = 0;
  for (let n = 0; n < 50; n++) {
    // the teammate who came over is the visitors' ball handler's man in the next play (the Arena re-orders the bodies
    // so that he is slot 0, as cast does for the play's defender)
    const e = possession(r),
      first = run(e, true),
      mate = kept(first)[0];
    if (mate == null) continue;
    const swap = g => {
        g.cast = function () {
          if (this.clipIndex === 1) [this.people[0], this.people[mate]] = [this.people[mate], this.people[0]];
        };
        return g;
      },
      on = run(e, true, 1, swap(gym(true))),
      off = run(e, false, 1, swap(gym(false)));
    for (let k = 0; k < on.length; k++) {
      if (on[k].clip !== 1 || on[k].transit || off[k].clip !== 1 || off[k].transit) continue;
      // the pairs the play lets come closer than SPACE.min now: where it has them closer, so does the gym
      // (and the ball handler and his man: SPACE.contest, the visitors' play: slots 5 and 0)
      const allowed = [
        ...(sampleClip(e.plays[1], on[k].time - CLIP_SECONDS).contacts || []),
        [5, 0, SPACE.contest],
      ];
      for (const [i, j, g] of allowed) {
        const d = f => Math.hypot(f.at[i][0] - f.at[j][0], f.at[i][1] - f.at[j][1]);
        if (d(off[k]) > SPACE.min - 0.02) continue;
        checked++;
        if (d(on[k]) > d(off[k]) + 0.01)
          bad.push(
            `${n} f${k} ${i}-${j}: ${d(on[k]).toFixed(3)} against ${d(off[k]).toFixed(3)} (allowed ${g.toFixed(2)})`,
          );
      }
    }
  }
  assert.ok(checked > 30, `close pairs checked: ${checked}`);
  assert.deepEqual(bad.slice(0, 6), [], `${bad.length} frames`);
});
