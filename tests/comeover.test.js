// Motion version 4: a teammate who comes over to the scorer (src/reactions.js), as the Arena draws him through the end of
// the play, the run to the next play's spots (playback.js startTransit / blend) and into the next play. The Arena's
// playback methods run here on ten plain bodies (no drawing, no skeleton): his drawn path with the reactions on, less his
// drawn path with them off, is the come-over alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLIP_SECONDS, sampleClip } from '../src/basketball.js';
import { SPACE } from '../src/motion.js';
import * as L from '../scripts/motion-lib.mjs';
import { gym, run, onFirstSpots, possession as play, CLIPS, dt, M } from './playbackHarness.js';

/* A made Kangs play and the visitors' next one, seeded. */
const MADE = CLIPS.filter(x => x.clip.outcome === 'made' && x.clip.team === 'home'),
  NEXT = CLIPS.filter(x => x.clip.team === 'away');
const possession = (r, made = MADE, next = NEXT) => play(r, made, next);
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
const toNext = g => g.clipIndex === 1, // (a run stopped there has all kept needs)
  KEEP = ['clip', 'comes'], // (what kept reads of a run's frames, and pairUp and the drawn paths)
  PATH = ['at', 'clip', 'transit', 'time'];
/* The file's seeded possessions, in the order the first test draws them: the first n. And which come-overs each has still
   on at the next play at 1x, worked out once for the tests that share them. */
const POOL = [],
  poolRng = L.rng(11),
  pool = n => {
    while (POOL.length < n) POOL.push(possession(poolRng));
    return POOL.slice(0, n);
  },
  KEPT = new Map(),
  keptAt1 = e => {
    if (!KEPT.has(e)) KEPT.set(e, kept(run(e, true, 1, null, toNext, KEEP)));
    return KEPT.get(e);
  };

test('version 4: a teammate comes over and back at a jog through the end of the play and the run to the next one', () => {
  // seeded made Kangs plays with a teammate coming over (on PLAYS=160 every bound holds but the last, leftDrawn: in 2 of
  // the 160 the teammate is still 0.47 and 0.84 behind his run as the next play starts, his come-over and his run's
  // detour round the others more than a sprint together, and catches up with it in the play at a body's pace: see
  // .superpowers/sdd/2026-11-26-players-look/followup-2-report.md)
  const want = +(process.env.PLAYS || 24),
    S = { plays: 0, jump: 0, drawn: [], speed: 0, accel: 0, left: 0, leftDrawn: 0 };
  for (const event of pool(want * 4)) {
    if (S.plays >= want) break;
    const on = run(event, true, 1, null, null, [...PATH, 'comes', 'come']);
    KEPT.set(event, kept(on));
    const mates = new Set(on.flatMap(f => f.comes));
    if (!mates.size) continue;
    S.plays++;
    const pairs = pairUp(on, run(event, false, 1, null, null, PATH));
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
  const seen = { 1: 0, 2: 0, 4: 0 },
    diff = [];
  for (const [n, e] of pool(24).entries()) {
    const at = {
      1: keptAt1(e),
      2: kept(run(e, true, 2, null, toNext, KEEP)),
      4: kept(run(e, true, 4, null, toNext, KEEP)),
    };
    for (const s of [1, 2, 4]) seen[s] += at[s].length;
    for (const s of [2, 4])
      if (String(at[s]) !== String(at[1])) diff.push(`${n} x${s}: ${at[s]} vs ${at[1]}`);
  }
  if (process.env.SHOW) console.log(JSON.stringify(seen));
  assert.ok(seen[1] >= 5, `come-overs still on at the next play at 1x: ${seen[1]}`);
  assert.deepEqual(diff, [], JSON.stringify(seen));
});

test('version 4: in slow motion the run between plays and the come-overs keep one game clock', () => {
  // the gym's slow motion (Arena.slowMo, a block's) held at a quarter for the whole possession: the run between plays, the
  // come-overs and the play clock all slow down together, so the run lasts as many game seconds and the same teammates are
  // back on their runs as the next play starts
  const slow = e => onFirstSpots(Object.assign(gym(true), { slowMo: () => 0.25 }), e),
    toPlay = g => g.clipIndex === 1 && !g.transit,
    game = frames => frames.filter(f => f.clip === 1 && f.transit).reduce((t, f) => t + f.dt, 0),
    bad = [];
  let checked = 0;
  for (const [n, e] of pool(24).entries()) {
    if (checked >= 6 || !keptAt1(e).length) continue;
    checked++;
    const at = run(e, true, 1, null, toPlay, [...KEEP, 'transit', 'dt']),
      sl = run(e, true, 1, slow(e), toPlay, [...KEEP, 'transit', 'dt', 'come']);
    if (String(kept(sl)) !== String(kept(at))) bad.push(`${n}: come-overs ${kept(sl)} against ${kept(at)}`);
    // (to a tenth of a second: how fast everyone was drawn moving as the run starts, what it is planned from, is measured
    // over a game frame four times shorter in slow motion)
    if (Math.abs(game(sl) - game(at)) > 0.1)
      bad.push(`${n}: the run lasts ${game(sl).toFixed(2)} game s against ${game(at).toFixed(2)}`);
    for (const i of kept(at))
      if (Math.hypot(...sl.at(-1).come[i]) > 0.02)
        bad.push(
          `${n}: ${Math.hypot(...sl.at(-1).come[i]).toFixed(3)} of ${i}'s come-over left at the next play`,
        );
  }
  assert.ok(checked >= 4, `possessions with a come-over still on at the next play: ${checked}`);
  assert.deepEqual(bad, []);
});

test('version 4: nothing of a come-over is left once the possession is over (a later play is drawn as it would be alone)', () => {
  const all = CLIPS,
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
      a = run(first, true, 1, null, null, []);
    if (!a.gym.people.some(p => p.userData.come)) continue;
    checked++;
    // the same bodies, drawn where they stand, with nothing else carried over
    const fresh = gym(true);
    fresh.people.forEach((p, i) => {
      p.position.copy(a.gym.people[i].position);
      p.rotation.copy(a.gym.people[i].rotation);
    });
    a.gym.clear();
    const x = run(later, true, 1, a.gym, null, ['at']),
      y = run(later, true, 1, fresh, null, ['at']);
    for (let k = 0; k < x.length; k++)
      for (let i = 0; i < 10; i++)
        worst = Math.max(worst, Math.hypot(x[k].at[i][0] - y[k].at[i][0], x[k].at[i][1] - y[k].at[i][1]));
  }
  assert.ok(checked >= 5, `possessions ending with a teammate still coming over: ${checked}`);
  assert.equal(worst, 0, `the later play is drawn off its path by ${worst.toFixed(3)}`);
});

test('version 4: the next play keeps its own allowances (a contest, a screen) whatever a come-over did before it', () => {
  const bad = [];
  let checked = 0;
  for (const [n, e] of pool(50).entries()) {
    // the teammate who came over is the visitors' ball handler's man in the next play (the Arena re-orders the bodies
    // so that he is slot 0, as cast does for the play's defender)
    const mate = keptAt1(e)[0];
    if (mate == null) continue;
    const swap = g => {
        onFirstSpots(g, e);
        g.cast = function () {
          if (this.clipIndex === 1) [this.people[0], this.people[mate]] = [this.people[mate], this.people[0]];
        };
        return g;
      },
      on = run(e, true, 1, swap(gym(true)), null, PATH),
      off = run(e, false, 1, swap(gym(false)), null, PATH);
    // (each frame of the next play with the same moment of it without the reactions: pairUp)
    for (const [k, [a, b]] of pairUp(on, off).entries()) {
      if (a.clip !== 1 || a.transit || !b || b.clip !== 1) continue;
      // the pairs the play lets come closer than SPACE.min now: where it has them closer, so does the gym
      // (and the ball handler and his man: SPACE.contest, the visitors' play: slots 5 and 0)
      const allowed = [
        ...(sampleClip(e.plays[1], a.time - CLIP_SECONDS).contacts || []),
        [5, 0, SPACE.contest],
      ];
      for (const [i, j, g] of allowed) {
        const d = f => Math.hypot(f.at[i][0] - f.at[j][0], f.at[i][1] - f.at[j][1]);
        if (d(b) > SPACE.min - 0.02) continue;
        checked++;
        if (d(a) > d(b) + 0.01)
          bad.push(
            `${n} f${k} ${i}-${j}: ${d(a).toFixed(3)} against ${d(b).toFixed(3)} (allowed ${g.toFixed(2)})`,
          );
      }
    }
  }
  assert.ok(checked > 30, `close pairs checked: ${checked}`);
  assert.deepEqual(bad.slice(0, 6), [], `${bad.length} frames`);
});
