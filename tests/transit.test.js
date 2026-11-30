// Motion version 4: the run between plays (src/arena/playback.js startTransit) is a run a body can make. Seeded
// possessions are played one after another on the Arena's playback (tests/playbackHarness.js), so the run goes to both
// ends: to the visitors' play after the Kangs' one, and back to the next possession's Kangs play. Every body's drawn path
// is measured over 0.1 s windows of game time, from the end of one play through the run to 0.5 s into the next, against
// motion:qa's caps for the plays' own bodies (scripts/motion-lib.mjs CAPS), and nobody runs through anybody.
import './motionStore.js'; // (each play simulated once for this code: tests/motionStore.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../scripts/motion-lib.mjs';
import { runFits } from '../src/motion.js';
import { sampleClip } from '../src/basketball.js';
import { run, gym, onFirstSpots, M, CLIPS, possession } from './playbackHarness.js';

const PLAIN = CLIPS.filter(x => ['made', 'miss'].includes(x.clip.outcome)),
  HOME = PLAIN.filter(x => x.clip.team === 'home'),
  AWAY = PLAIN.filter(x => x.clip.team === 'away');

/* Chains of seeded possessions, each chain played on one gym at `speed`: the frames of the whole chain, and the events. */
function chains(speed, n = 6, length = 3, seed = 21) {
  const r = L.rng(seed),
    out = [];
  for (let c = 0; c < n; c++) {
    const events = Array.from({ length }, () => possession(r, HOME, AWAY)),
      g = onFirstSpots(gym(true, speed), events[0]),
      frames = [];
    for (const e of events)
      for (const f of run(e, true, speed, g, null, ['at', 'clip', 'transit', 'dt', 'lag', 'partners']))
        frames.push({ ...f, event: e });
    out.push(frames);
  }
  return out;
}
/* Every run between plays in a chain (and every start of a play without one), but the chain's first play: its first
   frame, the next play's first frame and the frame 0.5 s of game time into that play. */
function seams(frames) {
  const out = [];
  for (let k = 1; k < frames.length; k++) {
    const a = frames[k - 1],
      b = frames[k];
    if (b.event === frames[0].event && b.clip === 0) continue;
    if (b.clip === a.clip && b.event === a.event) continue;
    let p = k;
    while (p < frames.length && frames[p].transit) p++;
    let e = p,
      t = 0;
    while (e < frames.length - 1 && t < 0.5) t += frames[++e].dt;
    out.push({ start: k, play: p, end: e, clip: b.event.plays[b.clip], transit: p > k });
  }
  return out;
}
/* The fastest drawn speed (m/s) and acceleration (m/s^2) of any body over 0.1 s windows of game time, in the windows from
   frame `from` (the last frame of the play before: how he is moving as the run takes him over) to frame `to`. The play
   before is not measured (as it ends, keepApart and the possession's end, standing still on its last frame, are the
   play's own, as in every version). */
function pace(frames, from, to) {
  const w = Math.max(1, Math.round(0.1 / frames[from + 1].dt)),
    T = [0];
  for (let k = 1; k < frames.length; k++) T[k] = T[k - 1] + frames[k].dt;
  let speed = 0,
    accel = 0;
  const v = (i, k) => {
    const dT = T[k] - T[k - w];
    return dT > 0
      ? [
          (frames[k].at[i][0] - frames[k - w].at[i][0]) / dT,
          (frames[k].at[i][1] - frames[k - w].at[i][1]) / dT,
        ]
      : null;
  };
  for (let i = 0; i < 10; i++)
    for (let k = from + 2 * w; k <= to; k++) {
      const a = v(i, k),
        b = v(i, k - w);
      if (a) speed = Math.max(speed, Math.hypot(...a) * M);
      if (a && b)
        accel = Math.max(accel, (Math.hypot(a[0] - b[0], a[1] - b[1]) / ((T[k] - T[k - 2 * w]) / 2)) * M);
    }
  return { speed, accel };
}
/* The closest any two bodies come in the run between plays (units), but the two of a reaction (a high five) and the pairs
   the play lets come closer as it starts (its contacts at its start, the ball handler and his man). */
function apart(frames, from, to, clip) {
  const o = clip.team === 'home' ? 0 : 5,
    near = [...(sampleClip(clip, 0).contacts || []), [o, 5 - o]],
    allowed = (pairs, i, j) => pairs.some(([a, b]) => (a === i && b === j) || (a === j && b === i));
  let most = Infinity;
  for (let k = from; k < to; k++)
    for (let i = 0; i < 10; i++)
      for (let j = i + 1; j < 10; j++)
        if (!allowed(near, i, j) && !allowed(frames[k].partners, i, j))
          most = Math.min(
            most,
            Math.hypot(frames[k].at[i][0] - frames[k].at[j][0], frames[k].at[i][1] - frames[k].at[j][1]),
          );
  return most;
}
/* The change of drawn speed (m/s^2) of any body from the last frame of the play before to the first of the run (frame k):
   the run takes him over moving as he was. */
function entry(frames, k) {
  const v = (i, j) => [
    (frames[j].at[i][0] - frames[j - 1].at[i][0]) / frames[j].dt,
    (frames[j].at[i][1] - frames[j - 1].at[i][1]) / frames[j].dt,
  ];
  let most = 0;
  for (let i = 0; i < 10; i++) {
    const a = v(i, k),
      b = v(i, k - 1);
    most = Math.max(most, (Math.hypot(a[0] - b[0], a[1] - b[1]) / frames[k].dt) * M);
  }
  return most;
}

test('version 4: the run between plays is a run a body can make: at most 9.5 m/s and 12 m/s^2, everyone on his spot', () => {
  const S = {
    seams: 0,
    runs: 0,
    made: 0,
    miss: 0,
    ends: new Set(),
    speed: 0,
    accel: 0,
    entry: 0,
    gap: 0,
    apart: Infinity,
    worst: '',
  };
  for (const speed of [1, 4])
    for (const frames of chains(speed)) {
      for (const s of seams(frames)) {
        S.seams++;
        S.runs += s.transit;
        S[s.clip.outcome] = (S[s.clip.outcome] || 0) + 1;
        S.ends.add(s.clip.team);
        const p = pace(frames, s.start - 1, s.end);
        if (p.speed > S.speed || p.accel > S.accel)
          S.worst = `${speed}x ${s.clip.kind}/${s.clip.outcome} ${p.speed.toFixed(2)} m/s ${p.accel.toFixed(1)} m/s^2`;
        S.speed = Math.max(S.speed, p.speed);
        S.accel = Math.max(S.accel, p.accel);
        S.entry = Math.max(S.entry, entry(frames, s.start));
        // when the next play begins (the run's last frame), everyone is drawn where the run puts him (lag: behind it)
        if (s.transit) S.gap = Math.max(S.gap, ...frames[s.play - 1].lag);
        S.apart = Math.min(S.apart, apart(frames, s.start, s.play, s.clip));
      }
    }
  if (process.env.SHOW) console.log(JSON.stringify({ ...S, ends: [...S.ends] }));
  assert.ok(S.runs >= 40 && S.made >= 10 && S.miss >= 10, JSON.stringify(S));
  assert.deepEqual([...S.ends].sort(), ['away', 'home'], 'runs to both ends');
  assert.ok(S.speed <= L.CAPS.speed, `drawn speed ${S.speed.toFixed(2)} m/s (${S.worst})`);
  assert.ok(S.accel <= L.CAPS.accel, `drawn acceleration ${S.accel.toFixed(2)} m/s^2 (${S.worst})`);
  assert.ok(S.entry <= L.CAPS.accel, `taken over at ${S.entry.toFixed(1)} m/s^2 as the run starts`);
  // nobody runs through anybody: the trips step round each other at a body's pace (motion.js runApart), keepApart
  // following on top; at the closest in these plays 0.45 at 1x and 0.30 at 4x (the old run kept 0.91, by pushing bodies
  // aside within a frame; without runApart the paced run let them through each other, 0.01)
  assert.ok(S.apart >= 0.25, `two bodies ${S.apart.toFixed(3)} apart in the run`);
  assert.ok(S.gap < 0.02, `short of his spot by ${S.gap.toFixed(3)} when the next play begins`);
});

test('version 4: a run that starts faster than the plan speed takes about as long as one that starts at it', () => {
  // (a replay restarted in the middle of a play, or an in-play push on its last frame, can leave a body drawn moving at up
  // to the drawn body's cap, 9.3 m/s, faster than a trip is planned at, 8.3 m/s: he brakes into his trip)
  const trip = ms => ({ a: { x: 0, z: 0 }, b: { x: 30, z: 0 }, v0: [ms / L.M, 0], v1: [0, 0] }),
    at = ms => runFits([trip(ms)], 4.4),
    base = at(8.3);
  for (const ms of [8.6, 9.0, 9.3])
    assert.ok(
      Math.abs(at(ms) - base) < 0.3,
      `from ${ms} m/s: ${at(ms).toFixed(2)} s against ${base.toFixed(2)} s at 8.3`,
    );
});
