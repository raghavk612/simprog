import './motionStore.js'; // (each play simulated once for this code: tests/motionStore.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { reactionsFor, reactionFrame, REACTIONS } from '../src/reactions.js';

const c = o => ({
  kind: 'pullup',
  team: 'home',
  lane: 1,
  contest: 'contested',
  outcome: 'made',
  points: 2,
  ...o,
});
test('reactions: who reacts to a play, and each reaction eases in and out within its time', () => {
  assert.deepEqual(
    reactionsFor(c({ kind: 'catch', points: 3, assisted: true })).map(r => r.kind),
    ['three', 'clap', 'hips'],
  );
  assert.equal(reactionsFor(c({ kind: 'dunk' }))[0].kind, 'flex');
  assert.deepEqual(reactionsFor(c({ outcome: 'miss', points: 0 })), [{ role: 'shooter', kind: 'shake' }]);
  assert.equal(reactionsFor(c({ outcome: 'block', points: 0, recovery: 'defense' }))[0].role, 'marker');
  for (const [kind, dur] of Object.entries(REACTIONS)) {
    const me = { x: 1, z: 2, yaw: 0.5, y: 0 };
    assert.equal(reactionFrame(kind, dur + 0.01, me), null);
    assert.ok(reactionFrame(kind, 0, me).weight < 0.01, `${kind} eases in`);
    const mid = reactionFrame(kind, dur / 2, me);
    assert.ok(mid.weight > 0.9, `${kind} at full weight mid-way`);
    for (const h of Object.values(mid.hands)) assert.ok(h.p.every(Number.isFinite));
  }
});

/* ---- motion version 4: team reactions that read at the Auto camera ---- */
import { SPACE } from '../src/motion.js';
import { reactionPlace, PAIR } from '../src/reactions.js';

// ten players drawn where the play resolves: the shooter (home slot 0) at the rim, teammates around him
const spots = (o = {}) => {
  const p = [
    { x: 8, z: 1 }, // the shooter
    { x: 6.5, z: 3.5 }, // 2.9 away
    { x: 4, z: -4 }, // 6.4 away
    { x: 9.5, z: -2 }, // 3.4 away
    { x: 2, z: 5 }, // far
    { x: 8.6, z: 1.3 },
    { x: 7, z: 3 },
    { x: 5, z: -3 },
    { x: 9, z: -1.5 },
    { x: 3, z: 4 },
  ];
  for (const [i, v] of Object.entries(o)) p[i] = v;
  return { pos: p, o: 0 };
};
const v4 = o => c({ v: 4, ...o });

test('version 4: after a make the nearest teammate within 4 units jogs over for a high five, the next one claps', () => {
  const r = reactionsFor(v4({}), spots());
  const five = r.filter(x => x.kind === 'five');
  assert.deepEqual(
    five.map(x => x.role),
    ['shooter', 'mate'],
    'the shooter and one teammate high-five',
  );
  const mate = five.find(x => x.role === 'mate');
  assert.equal(mate.slot, 1, 'the nearest teammate (2.9 away), not the defender nearer still');
  assert.equal(five[0].partner.slot, 1);
  assert.equal(mate.partner.role, 'shooter');
  assert.equal(five[0].delay, mate.delay, 'the two at the same moment');
  assert.ok(mate.delay >= REACTIONS.fist, 'after the shooter has had his own moment');
  // the second nearest within 4 units comes over and claps; one further than 4 does not come
  const clap = r.find(x => x.role === 'mate' && x.kind === 'clap');
  assert.equal(clap?.slot, 3);
  for (const x of r.filter(x => x.role === 'mate')) {
    const p = spots().pos[x.slot];
    assert.ok(Math.hypot(p.x - 8, p.z - 1) <= 4, `slot ${x.slot} is within 4 units`);
  }
  assert.ok(
    r.some(x => x.role === 'marker' && x.kind === 'hipsBig'),
    'the beaten defender: hands on hips, bigger',
  );
  // nobody within 4 units: the shooter celebrates alone
  const alone = reactionsFor(v4({}), spots({ 1: { x: 2, z: 6 }, 3: { x: 1, z: -5 } }));
  assert.ok(!alone.some(x => x.role === 'mate' || x.kind === 'five'));
  // a dunk: the flex, then a teammate's chest bump
  const dunk = reactionsFor(v4({ kind: 'dunk' }), spots());
  assert.equal(dunk[0].kind, 'flex');
  assert.deepEqual(
    dunk.filter(x => x.kind === 'bump').map(x => x.role),
    ['shooter', 'mate'],
  );
  assert.ok(dunk.find(x => x.kind === 'bump').delay >= REACTIONS.flex);
  // nobody within 4 units (the fast break's trailer 5.5 away): the dunk gets the flex alone, a basket no five
  const trail = spots({ 1: { x: 2.5, z: 1 }, 3: { x: 1, z: -5 } });
  assert.deepEqual(
    reactionsFor(v4({ kind: 'dunk' }), trail).map(x => x.kind),
    ['flex', 'hipsBig'],
  );
  assert.ok(!reactionsFor(v4({}), trail).some(x => x.role === 'mate'));
  // the visitors' scorer: his own teammates (slots 5-9)
  const away = reactionsFor(v4({ team: 'away' }), { ...spots(), o: 5 });
  assert.ok(away.filter(x => x.role === 'mate').every(x => x.slot > 5));
  // a miss: the shake, bigger; and older plays react exactly as they did
  assert.deepEqual(reactionsFor(v4({ outcome: 'miss', points: 0 }), spots()), [
    { role: 'shooter', kind: 'shakeBig' },
  ]);
  assert.deepEqual(
    reactionsFor(c({ kind: 'catch', points: 3, assisted: true }), spots()).map(r => r.kind),
    ['three', 'clap', 'hips'],
  );
});

test('version 4: the high five and the chest bump keep the two bodies apart, and their hands meet', () => {
  for (const kind of ['five', 'bump']) {
    const shooter = { x: 8, z: 1, yaw: 0 },
      from = { x: 6.5, z: 3.5 },
      delay = REACTIONS.fist;
    let closest = Infinity;
    for (let t = 0; t <= delay + REACTIONS[kind] + 1; t += 1 / 60) {
      const me = reactionPlace(kind, t, delay, from, shooter);
      const d = Math.hypot(me.x - shooter.x, me.z - shooter.z);
      assert.ok(d >= SPACE.contest - 1e-9, `${kind} at ${t.toFixed(2)} s: ${d.toFixed(3)} apart`);
      closest = Math.min(closest, d);
    }
    assert.ok(closest <= PAIR[kind].gap + 0.02, `${kind}: he comes all the way (${closest.toFixed(3)})`);
    // at the contact both are there and their hands (the five: the right hands; the bump: the chests) meet
    const tc = delay + PAIR[kind].contact,
      me = { ...reactionPlace(kind, tc, delay, from, shooter), yaw: 0, y: 0 },
      sh = { ...shooter, y: 0 },
      a = reactionFrame(kind, PAIR[kind].contact, me, sh),
      b = reactionFrame(kind, PAIR[kind].contact, sh, me);
    assert.ok(a.weight > 0.95 && b.weight > 0.95, `${kind} at full weight at the contact`);
    if (kind === 'five') {
      // one hand each (his right, the other's left: the same side), at one point up high
      assert.deepEqual([a.hand, b.hand].sort(), ['L', 'R']);
      const A = a.hands[a.hand].p,
        Bp = b.hands[b.hand].p,
        d = Math.hypot(...A.map((v, i) => v - Bp[i]));
      assert.ok(d < 0.02, `the hands meet (${d.toFixed(3)})`);
      assert.ok(A[1] > 1.9, 'up high');
      // within reach of each (from a shoulder at about 1.52, out 0.24, 0.05 forward: under 0.65 with the hand)
      for (const [p, q, h] of [
        [me, sh, a.hand],
        [sh, me, b.hand],
      ]) {
        const f = Math.atan2(q.x - p.x, q.z - p.z),
          out = h === 'L' ? 0.24 : -0.24,
          S = [
            p.x + Math.cos(f) * out + Math.sin(f) * 0.05,
            1.52,
            p.z - Math.sin(f) * out + Math.cos(f) * 0.05,
          ],
          r = Math.hypot(...A.map((v, i) => v - S[i]));
        assert.ok(r < 0.65, `within reach of his ${h} shoulder (${r.toFixed(3)})`);
      }
    } else assert.ok(a.lift > 0.1 && b.lift > 0.1 && a.body.lean > 0.2, 'both hop and lean in');
    // each faces the other
    const face = (p, q) => Math.atan2(q.x - p.x, q.z - p.z);
    assert.ok(Math.abs(a.face - face(me, sh)) < 1e-9 && Math.abs(b.face - face(sh, me)) < 1e-9);
  }
});

test('version 4: the beaten defender and the missed shot hold their reaction about 0.8 s, bigger than before', () => {
  const me = { x: 0, z: 0, yaw: 0, y: 0 },
    held = kind => {
      let n = 0;
      for (let t = 0; t <= REACTIONS[kind]; t += 1 / 60) if (reactionFrame(kind, t, me).weight > 0.97) n++;
      return n / 60;
    };
  for (const [big, old] of [
    ['hipsBig', 'hips'],
    ['shakeBig', 'shake'],
  ]) {
    assert.ok(Math.abs(held(big) - 0.8) <= 0.1, `${big} held ${held(big).toFixed(2)} s`);
    const B = reactionFrame(big, 0.5, me),
      O = reactionFrame(old, 0.5, me);
    assert.ok(B.body.lean > O.body.lean + 0.05, `${big} slumps more`);
    assert.ok(B.look[1] < O.look[1], `${big} drops the head further`);
  }
  // the shake turns the head further each way
  const swing = kind => {
    let lo = Infinity,
      hi = -Infinity;
    for (let t = 0; t <= REACTIONS[kind]; t += 1 / 60) {
      const x = reactionFrame(kind, t, me).look[0];
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    return hi - lo;
  };
  assert.ok(swing('shakeBig') > swing('shake') * 1.4);
});

test('version 4: a teammate jogs over and back: at most 5 m/s, accelerating and braking at most 6 m/s^2 (seeded made plays)', async () => {
  const B = await import('../src/basketball.js'),
    L = await import('../scripts/motion-lib.mjs'),
    M = L.M, // metres per game unit
    dt = 1 / 60,
    made = L.clipSet().filter(x => x.clip.outcome === 'made'),
    seen = {};
  let top = 0,
    acc = 0;
  for (const { id, clip } of made) {
    const c4 = { ...clip, v: 4 },
      o = c4.team === 'home' ? 0 : 5,
      end = B.sampleClip(c4, B.CLIP_SECONDS).actors;
    for (const r of reactionsFor(c4, { pos: end, o }).filter(x => x.role === 'mate')) {
      seen[r.kind] = (seen[r.kind] || 0) + 1;
      const me = end[r.slot],
        sh = end[o],
        P = t => reactionPlace(r.kind, t, r.delay, me, sh, r.reach);
      assert.deepEqual(P(0), { x: me.x, z: me.z }, `${id}: he starts from his spot`);
      let prev = P(0),
        v0 = 0;
      for (let t = dt; t <= r.delay + REACTIONS[r.kind] + 3; t += dt) {
        const p = P(t),
          v = Math.hypot(p.x - prev.x, p.z - prev.z) / dt;
        top = Math.max(top, v);
        acc = Math.max(acc, Math.abs(v - v0) / dt);
        prev = p;
        v0 = v;
      }
      // there at the contact (his reaction's distance from the scorer), and back on his spot at the end
      const at = P(r.delay + (PAIR[r.kind]?.contact ?? 0.3)),
        gap = Math.hypot(at.x - sh.x, at.z - sh.z),
        want = Math.min(PAIR[r.kind]?.gap ?? 1.4, Math.hypot(me.x - sh.x, me.z - sh.z));
      assert.ok(
        Math.abs(gap - want) < 1e-6,
        `${id} ${r.kind}: ${gap.toFixed(3)} from the scorer at the contact`,
      );
      assert.ok(Math.hypot(prev.x - me.x, prev.z - me.z) < 1e-9, `${id}: back on his spot`);
    }
  }
  assert.ok(seen.five > 20, `fives: ${JSON.stringify(seen)}`);
  assert.ok(top * M <= 5 + 1e-9, `top speed ${(top * M).toFixed(2)} m/s`);
  assert.ok(acc * M <= 6 + 1e-6, `acceleration ${(acc * M).toFixed(2)} m/s^2`);
});
