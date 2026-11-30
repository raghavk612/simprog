// Motion version 4: the run between plays (src/arena/playback.js startTransit) is a run a body can make. Seeded
// possessions are played one after another on the Arena's playback (tests/playbackHarness.js), so the run goes to both
// ends: to the visitors' play after the Kangs' one, and back to the next possession's Kangs play. Every body's drawn path
// is measured over 0.1 s windows of game time, from the end of one play through the run to 0.5 s into the next, against
// motion:qa's caps for the plays' own bodies (scripts/motion-lib.mjs CAPS), and nobody runs through anybody: neither as
// drawn nor in the run's plan (motion.js runPlan: the trips, the come-overs on top of them and the ways round each other,
// planned together), which keepApart only backs up, and which is the same plan at any playback speed.
import './motionStore.js'; // (each play simulated once for this code: tests/motionStore.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../scripts/motion-lib.mjs';
import { SPACE, runFits } from '../src/motion.js';
import { run, gym, onFirstSpots, M, CLIPS, possession } from './playbackHarness.js';
import { sampleClip, CLIP_SECONDS } from '../src/basketball.js';
import { reactionsFor } from '../src/reactions.js';

const BODY = 0.5; // (units: a body's width, below)
const PLAIN = CLIPS.filter(x => ['made', 'miss'].includes(x.clip.outcome)),
  HOME = PLAIN.filter(x => x.clip.team === 'home'),
  AWAY = PLAIN.filter(x => x.clip.team === 'away');

/* Chains of seeded possessions, each chain played on one gym at `speed`: the frames of the whole chain, and the events
   (each frame's `event`, and `n`: its place in the chain). Worked out once per speed for the file's tests. */
const CHAINS = new Map();
function chains(speed, n = 6, length = 3, seed = 21) {
  if (CHAINS.has(speed)) return CHAINS.get(speed);
  const r = L.rng(seed),
    out = [];
  for (let c = 0; c < n; c++) {
    const events = Array.from({ length }, () => possession(r, HOME, AWAY)),
      g = onFirstSpots(gym(true, speed), events[0]),
      frames = [];
    for (const [k, e] of events.entries())
      for (const f of run(e, true, speed, g, null, [
        'at',
        'clip',
        'transit',
        'dt',
        'lag',
        'partners',
        'plan',
        'off',
        'kept',
        'hand',
      ]))
        frames.push({ ...f, event: e, n: k });
    out.push(frames);
  }
  CHAINS.set(speed, out);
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
/* How long (game seconds in a row, the frames' frameDt) any two bodies stay closer than `body` units, and below their own
   allowance less 0.02 (SPACE.min, or a reaction's PAIR gap for its two), in the frames from..to of a run: {body, space},
   the longest of each, and where. */
function closeness(frames, from, to, only = null) {
  return apart(
    frames.slice(from, to).map(f => ({ at: f.at, dt: f.dt })),
    frames[from].partners,
    only,
    from,
  );
}
/* The same over moments [{at: [[x, z] by body], dt}] (a run's frames, or its plan), with the reactions' pairs (partners);
   only: [i, j], that pair alone. */
function apart(moments, partners, only = null, first = 0) {
  const out = { body: 0, space: 0, closest: Infinity, at: {} },
    under = { body: new Map(), space: new Map() };
  moments.forEach((f, k) => {
    for (let i = 0; i < 10; i++)
      for (let j = i + 1; j < 10; j++) {
        if (only && !(only[0] === i && only[1] === j)) continue;
        const d = Math.hypot(f.at[i][0] - f.at[j][0], f.at[i][1] - f.at[j][1]),
          pair = partners.find(([a, b]) => (a === i && b === j) || (a === j && b === i)),
          allow = pair ? pair[2] : SPACE.min,
          key = i * 10 + j;
        out.closest = Math.min(out.closest, d);
        for (const [what, below] of [
          ['body', d < BODY],
          ['space', d < allow - 0.02],
        ]) {
          const t = below ? (under[what].get(key) || 0) + f.dt : 0;
          under[what].set(key, t);
          if (t > out[what]) [out[what], out.at[what]] = [t, `${i}-${j} f${first + k}`];
        }
      }
  });
  return out;
}
/* The plan recorded on a run's first frame (tests/playbackHarness.js planned), as moments for apart: all of it, to the
   next play's start. */
const planMoments = plan => plan.at.map(at => ({ at, dt: plan.dur / (plan.at.length - 1) }));
/* The fastest speed (m/s) and acceleration (m/s^2) of any body's planned path (the plan recorded on a run's first frame,
   its moments: first and second differences), and where. */
function planCaps(plan) {
  const h = plan.dur / (plan.at.length - 1),
    out = { speed: 0, accel: 0, at: {} };
  for (let i = 0; i < 10; i++)
    for (let k = 1; k < plan.at.length; k++) {
      const [a, b] = [plan.at[k - 1][i], plan.at[k][i]],
        v = (Math.hypot(b[0] - a[0], b[1] - a[1]) / h) * M;
      if (v > out.speed) [out.speed, out.at.speed] = [v, `${i} k${k}`];
      if (k < 2) continue;
      const z = plan.at[k - 2][i],
        acc = (Math.hypot(b[0] - 2 * a[0] + z[0], b[1] - 2 * a[1] + z[1]) / (h * h)) * M;
      if (acc > out.accel) [out.accel, out.at.accel] = [acc, `${i} k${k}`];
    }
  return out;
}
/* The made Kangs possessions of the wider sample (seeded, rng 11), the visitors' play after each made or missed (plain:
   pick = all outcomes for the pool comeover.test.js draws from): the first n. */
const SAMPLES = new Map();
function sample(n, plain = true) {
  const key = `${n}${plain}`;
  if (!SAMPLES.has(key)) {
    const MADE = CLIPS.filter(x => x.clip.outcome === 'made' && x.clip.team === 'home'),
      NEXT = CLIPS.filter(
        x => x.clip.team === 'away' && (!plain || ['made', 'miss'].includes(x.clip.outcome)),
      ),
      r = L.rng(11);
    SAMPLES.set(
      key,
      Array.from({ length: n }, () => possession(r, MADE, NEXT)),
    );
  }
  return SAMPLES.get(key);
}
/* Whether a possession's Kangs play sends a teammate over to the scorer (src/reactions.js reactionsFor, as resolvePlay
   asks it): only those can have a come-over in the run that follows. */
const sendsOver = e =>
  reactionsFor(e.plays[0], { pos: sampleClip(e.plays[0], CLIP_SECONDS).actors, o: 0 }).some(
    x => x.role === 'mate',
  );
/* keepApart in a run, the plan's safety net: how many body-frames it pushes (its offset over 0.01), and the frames where
   it pushes one into a third (nearer him than the plan has them, by 0.02, and inside SPACE.min less 0.02, the third not
   pushed himself). */
function pushes(frames, from, to) {
  const out = { pushed: 0, bodyFrames: 0, third: [] };
  for (let k = from; k < to; k++) {
    const { off, kept } = frames[k];
    if (!kept) continue;
    for (let i = 0; i < 10; i++) {
      out.bodyFrames++;
      if (Math.hypot(...off[i]) <= 0.01) continue;
      out.pushed++;
      for (let j = 0; j < 10; j++) {
        if (j === i || Math.hypot(...off[j]) > 0.01) continue;
        const now = Math.hypot(kept[i][0] - kept[j][0], kept[i][1] - kept[j][1]),
          plan = Math.hypot(kept[i][0] - off[i][0] - kept[j][0], kept[i][1] - off[i][1] - kept[j][1]);
        if (now < plan - 0.02 && now < SPACE.min - 0.02) out.third.push(`${i}->${j} f${k} ${now.toFixed(3)}`);
      }
    }
  }
  return out;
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

test('version 4: the run between plays is a run a body can make: at most 9.5 m/s and 12 m/s^2, everyone on his spot', async t => {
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
    body: { 1: 0, 4: 0 }, // (by playback speed)
    space: { 1: 0, 4: 0 },
    plan: { body: 0, space: 0, closest: Infinity, speed: 0, accel: 0 },
    where: { body: {}, space: {}, plan: {} },
    pushed: { 1: 0, 4: 0 },
    bodyFrames: { 1: 0, 4: 0 },
    third: [],
    lag: { between: 0, first: 0 }, // (how far drawn behind his plan: in a run between a possession's plays, a first run)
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
        // when the next play begins (the run's last frame), everyone is drawn where the run puts him (lag: behind his
        // plan; hand: his plan off his trip, the next play's way in)
        if (s.transit)
          S.gap = Math.max(S.gap, ...frames[s.play - 1].lag.map((l, i) => l + frames[s.play - 1].hand[i]));
        if (!s.transit) continue;
        const c = closeness(frames, s.start, s.play),
          name = `${speed}x ${s.clip.kind}/${s.clip.outcome}`;
        for (const what of ['body', 'space'])
          if (c[what] > S[what][speed])
            [S[what][speed], S.where[what][speed]] = [c[what], `${name} ${c.at[what]}`];
        // the plan itself (recorded on the run's first frame)
        const q = apart(planMoments(frames[s.start].plan), frames[s.start].partners);
        for (const what of ['body', 'space', 'closest'])
          if (what === 'closest' ? q[what] < S.plan[what] : q[what] > S.plan[what])
            [S.plan[what], S.where.plan[what]] = [q[what], `${name} ${q.at[what] || ''}`];
        const qc = planCaps(frames[s.start].plan);
        for (const what of ['speed', 'accel'])
          if (qc[what] > S.plan[what])
            [S.plan[what], S.where.plan[what]] = [qc[what], `${name} ${qc.at[what]}`];
        const which = frames[s.start].clip ? 'between' : 'first';
        for (let k = s.start; k < s.play; k++) S.lag[which] = Math.max(S.lag[which], ...frames[k].lag);
        const k = pushes(frames, s.start, s.play);
        S.pushed[speed] += k.pushed;
        S.bodyFrames[speed] += k.bodyFrames;
        S.third.push(...k.third.map(x => `${name} ${x}`));
      }
    }
  if (process.env.SHOW) console.log(JSON.stringify({ ...S, ends: [...S.ends] }));
  assert.ok(S.runs >= 40 && S.made >= 10 && S.miss >= 10, JSON.stringify(S));
  assert.deepEqual([...S.ends].sort(), ['away', 'home'], 'runs to both ends');
  assert.ok(S.speed <= L.CAPS.speed, `drawn speed ${S.speed.toFixed(2)} m/s (${S.worst})`);
  assert.ok(S.accel <= L.CAPS.accel, `drawn acceleration ${S.accel.toFixed(2)} m/s^2 (${S.worst})`);
  assert.ok(S.entry <= L.CAPS.accel, `taken over at ${S.entry.toFixed(1)} m/s^2 as the run starts`);
  // nobody runs through anybody, every pair (a teammate coming over too), in game time:
  // - closer than a body's width (BODY: twice the shoulder joint's half-width, motion.js SELF.half, 0.233-0.284 for the
  //   three builds) for at most 0.1 s in a row: a brush, never through each other;
  // - inside his personal space (below the allowance less 0.02, as motion:qa: SPACE.min, or a reaction's PAIR gap) for at
  //   most 1.0 s in a row: two jogging bodies passing at 2 units/s cross each other's 1.9 units (twice SPACE.min) in that.
  // The plan itself (every body's trip, his come-over and his way round the others, as a body can follow them from how
  // he was drawn: motion.js followPath) keeps every pair above body width at all times and inside personal space no
  // longer than the drawn bodies may; it asks no more of a body than he can do; the drawn bodies follow it (never more
  // than 0.3 units behind it, a possession's first run too); and keepApart, which backs it up, seldom has anything to do
  // (at most 2% of the bodies' frames in the run) and never pushes anyone into a third.
  const body = speed =>
      `closer than a body's width for ${S.body[speed].toFixed(3)} s (${S.where.body[speed]})`,
    space = speed => `inside personal space for ${S.space[speed].toFixed(3)} s (${S.where.space[speed]})`;
  for (const speed of [1, 4]) {
    assert.ok(S.body[speed] <= 0.1, body(speed));
    assert.ok(S.space[speed] <= 1.0, space(speed));
    const share = S.pushed[speed] / S.bodyFrames[speed];
    assert.ok(
      share <= 0.02,
      `${speed}x: keepApart pushes in ${(share * 100).toFixed(2)}% of the bodies' frames`,
    );
  }
  assert.ok(
    S.plan.closest >= BODY,
    `planned ${S.plan.closest.toFixed(3)} apart (${S.where.plan.closest}), closer than a body's width`,
  );
  // (a possession's first run, back to back with the one before as these chains play them and as the game can: its
  // plan takes him over as he was drawn on the last frame, which stopped short at the end, motion.js followPath)
  assert.ok(S.lag.between <= 0.3, `drawn ${S.lag.between.toFixed(3)} behind his plan in a run`);
  assert.ok(
    S.lag.first <= 0.3,
    `drawn ${S.lag.first.toFixed(3)} behind his plan in a possession's first run`,
  );
  // the plan is one the drawn body can follow: at most TRANSIT.limit and brake (9.3 m/s, 11.5 m/s^2)
  assert.ok(S.plan.speed <= 9.3, `planned at ${S.plan.speed.toFixed(2)} m/s (${S.where.plan.speed})`);
  assert.ok(S.plan.accel <= 11.5, `planned at ${S.plan.accel.toFixed(2)} m/s^2 (${S.where.plan.accel})`);
  assert.ok(
    S.plan.space <= 1.0,
    `planned inside personal space for ${S.plan.space.toFixed(3)} s (${S.where.plan.space})`,
  );
  assert.deepEqual(
    S.third.slice(0, 5),
    [],
    `keepApart pushes a body into a third (${S.third.length} frames)`,
  );
  assert.ok(S.gap < 0.02, `short of his spot by ${S.gap.toFixed(3)} when the next play begins`);
});

test('version 4: the runs that brought two bodies together before the joint planner keep them apart (named cases)', () => {
  // the transit chains' runs where a come-over crossed a trip (chain 3, the run into the visitors' made dunk, 1-6) and
  // where a plan from the play's own start went wrong (chain 5: the euro, 2-9; the hook, 3-5; the floater, 0-8): that
  // pair as drawn and as planned, at 1x and 4x, against the bounds above
  const CASES = [
      ['chain 3 dunk', 3, 2, 1, [1, 6], 'dunk/made'],
      ['chain 5 euro', 5, 2, 0, [2, 9], 'euro/made'],
      ['chain 5 hook', 5, 2, 1, [3, 5], 'hook/miss'],
      ['chain 5 floater', 5, 1, 0, [0, 8], 'floater/miss'],
    ],
    bad = [],
    seen = [];
  for (const speed of [1, 4])
    for (const [name, c, n, clip, pair, play] of CASES) {
      const frames = chains(speed)[c],
        start = frames.findIndex(f => f.n === n && f.clip === clip),
        end = frames.findIndex((f, k) => k > start && !f.transit),
        { kind, outcome } = frames[start].event.plays[clip];
      // (still the run it was named for)
      assert.equal(`${kind}/${outcome}`, play, name);
      const drawn = closeness(frames, start, end, pair),
        plan = apart(planMoments(frames[start].plan), frames[start].partners, pair);
      seen.push(
        `${speed}x ${name} (${kind}) ${pair.join('-')}: drawn ${drawn.closest.toFixed(3)}, planned ${plan.closest.toFixed(3)}`,
      );
      for (const [what, q] of [
        ['drawn', drawn],
        ['planned', plan],
      ]) {
        if (q.body > 0.1 || (what === 'planned' && q.closest < BODY))
          bad.push(
            `${speed}x ${name}: ${what} ${q.closest.toFixed(3)} apart, ${q.body.toFixed(3)} s below body width`,
          );
        if (q.space > 1.0)
          bad.push(`${speed}x ${name}: ${what} inside personal space for ${q.space.toFixed(3)} s`);
      }
    }
  if (process.env.SHOW) console.log(seen.join('\n'));
  assert.deepEqual(bad, []);
});

test("version 4: a teammate coming over keeps out of everyone on the run, the next play's ball handler too (wider sample)", () => {
  // the first 30 made Kangs possessions of the wider sample (a plain visitors' play after each) whose run to the visitors'
  // play has a teammate still coming over as it starts, at 1x and 4x: drawn and planned, as the transit chains above.
  // Named: 6, 12 and 29, where he jogs straight at the visitors' ball handler, held to his line, as the run starts
  const toPlay = g => g.clipIndex === 1 && !g.transit,
    bad = [],
    seen = new Set();
  for (const [n, e] of sample(30).entries()) {
    if (!sendsOver(e)) continue;
    for (const speed of [1, 4]) {
      const frames = run(e, true, speed, null, toPlay, [
          'at',
          'clip',
          'transit',
          'dt',
          'partners',
          'plan',
          'come',
        ]),
        start = frames.findIndex(f => f.clip === 1 && f.transit),
        end = frames.length - 1;
      if (start < 0 || !frames[start].come.some(c => Math.hypot(...c) > 0.01)) continue;
      seen.add(n);
      const drawn = closeness(frames, start + 1, end),
        plan = apart(planMoments(frames[start].plan), frames[start].partners);
      if (drawn.body > 0.1)
        bad.push(`${n} ${speed}x: drawn below body width ${drawn.body.toFixed(3)} s (${drawn.at.body})`);
      if (drawn.space > 1.0)
        bad.push(`${n} ${speed}x: drawn inside personal space ${drawn.space.toFixed(3)} s`);
      if (plan.closest < BODY)
        bad.push(`${n} ${speed}x: planned ${plan.closest.toFixed(3)} apart (${plan.at.body || ''})`);
    }
  }
  for (const n of [6, 12, 29]) assert.ok(seen.has(n), `possession ${n} has a come-over in its run`);
  assert.ok(seen.size >= 12, `runs with a come-over: ${seen.size}`);
  assert.deepEqual(bad, []);
});

/* The run to the visitors' play of each of the first n made Kangs possessions of comeover.test.js's pool (any outcome:
   blocks and steals too), played alone at `speed` from its first spots through the run: the frames from the run's first
   to the next play's first ({frames, play}: the possession, its visitors' play). Worked out once per speed. */
const POOL = new Map();
function poolRuns(speed, n = 41) {
  const key = `${speed}/${n}`;
  if (POOL.has(key)) return POOL.get(key);
  const toPlay = g => g.clipIndex === 1 && !g.transit,
    out = [];
  for (const [k, e] of sample(n, false).entries()) {
    const frames = run(e, true, speed, null, toPlay, [
        'at',
        'clip',
        'transit',
        'dt',
        'partners',
        'plan',
        'come',
        'lag',
      ]),
      start = frames.findIndex(f => f.clip === 1 && f.transit);
    if (start >= 0) out.push({ n: k, e, frames: frames.slice(start), play: e.plays[1] });
  }
  POOL.set(key, out);
  return out;
}

test('version 4: every body follows his plan through the run, a block or a steal next too (the any-outcome pool)', () => {
  // every run to the visitors' play of the first 41 made Kangs possessions of the any-outcome pool, at 1x and 4x. Named:
  // 40 (a corner three stolen), 32 (a fadeaway stolen) and 6 (a euro blocked), where the teammate coming over (body 3)
  // was planned faster and harder than a body can follow and fell more than a unit behind it. The plan keeps to the
  // drawn body's caps (9.3 m/s, 11.5 m/s^2), he is drawn at most 0.3 units behind it (keepApart's push on top), and
  // nobody is drawn through anybody (as the transit chains above)
  const bad = [],
    seen = new Set(),
    S = { lag: 0, speed: 0, accel: 0, body: 0, runs: 0 };
  for (const speed of [1, 4])
    for (const { n, frames, play } of poolRuns(speed)) {
      S.runs++;
      const name = `${n} ${speed}x ${play.kind}/${play.outcome}`,
        end = frames.length - 1,
        P = frames[0].plan;
      if (frames[0].come.some(c => Math.hypot(...c) > 0.01)) seen.add(n);
      let lag = 0,
        who = '';
      for (let k = 0; k < end; k++)
        frames[k].lag.forEach((x, i) => x > lag && ([lag, who] = [x, `${i} f${k}`]));
      S.lag = Math.max(S.lag, lag);
      if (lag > 0.3) bad.push(`${name}: drawn ${lag.toFixed(3)} behind his plan (${who})`);
      const c = planCaps(P);
      [S.speed, S.accel] = [Math.max(S.speed, c.speed), Math.max(S.accel, c.accel)];
      if (c.speed > 9.3) bad.push(`${name}: planned at ${c.speed.toFixed(2)} m/s (${c.at.speed})`);
      if (c.accel > 11.5) bad.push(`${name}: planned at ${c.accel.toFixed(2)} m/s^2 (${c.at.accel})`);
      const drawn = closeness(frames, 1, end),
        plan = apart(planMoments(P), frames[0].partners);
      S.body = Math.max(S.body, drawn.body);
      if (drawn.body > 0.1)
        bad.push(`${name}: drawn below body width ${drawn.body.toFixed(3)} s (${drawn.at.body})`);
      if (drawn.space > 1.0) bad.push(`${name}: drawn inside personal space ${drawn.space.toFixed(3)} s`);
      if (plan.closest < BODY) bad.push(`${name}: planned ${plan.closest.toFixed(3)} apart`);
    }
  if (process.env.SHOW) console.log(JSON.stringify(S));
  for (const n of [40, 32, 6]) assert.ok(seen.has(n), `possession ${n} has a come-over in its run`);
  assert.ok(S.runs >= 70, `runs: ${S.runs}`);
  assert.deepEqual(bad, []);
});

test('version 4: the run between plays is planned the same at 1x, 2x, 4x and in slow motion (to a frame of game time)', () => {
  // a sample: every run of the transit chains (a possession's first run, from the last one's end, and the run between
  // its two plays) at 2x and 4x, and the runs with a teammate coming over in the first 40 made Kangs possessions of
  // comeover.test.js's pool at 4x and (half of them) in slow motion. The run's planned length (game seconds) within a
  // frame of game time at that speed (2/60, 4/60 s) of 1x, and in slow motion (a quarter, held for the whole possession)
  // within a 1x frame (1/60 s)
  const durs = speed => chains(speed).flatMap(frames => frames.filter(f => f.plan).map(f => f.plan.dur)),
    bad = [],
    at1 = durs(1);
  for (const speed of [2, 4])
    durs(speed).forEach((d, k) => {
      if (Math.abs(d - at1[k]) > speed / 60)
        bad.push(`chain run ${k} ${speed}x: ${d.toFixed(3)} s against ${at1[k].toFixed(3)} s`);
    });
  const toRun = g => g.clipIndex === 1 && !!g.transit,
    // (1x and 4x: the pool's runs above, poolRuns; slow motion played here)
    runs = speed => new Map(poolRuns(speed).map(r => [r.n, r.frames[0]])),
    [pool1, pool4] = [runs(1), runs(4)],
    planned = (e, speed, slow = false) => {
      const g = onFirstSpots(gym(true, speed), e);
      if (slow) g.slowMo = () => 0.25;
      const f = run(e, true, speed, g, toRun, ['plan', 'come']).at(-1);
      return { dur: f.plan?.dur, come: f.come };
    },
    coming = f => f.come.some(c => Math.hypot(...c) > 0.01);
  let checked = 0;
  for (const [n, e] of sample(40, false).entries()) {
    const f1 = pool1.get(n);
    if (!f1 || !coming(f1)) continue;
    const one = { dur: f1.plan.dur };
    checked++;
    for (const [what, q, frame] of [
      ['4x', { dur: pool4.get(n).plan.dur }, 4 / 60],
      // (slow motion draws four times the frames: half of them)
      ...(checked % 2 ? [['slow motion', planned(e, 1, true), 1 / 60]] : []),
    ])
      if (Math.abs(q.dur - one.dur) > frame)
        bad.push(`${n} ${what}: ${q.dur.toFixed(3)} s against ${one.dur.toFixed(3)} s at 1x`);
  }
  assert.ok(checked >= 18, `runs with a come-over: ${checked}`);
  assert.deepEqual(bad, []);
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
