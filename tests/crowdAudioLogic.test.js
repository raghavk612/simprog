// The crowd's decisions (src/crowdAudioLogic.js): how loud the gym is, which reaction a play gets, what each playback
// speed lets through, and the variety rules that keep two reactions in a row from sounding the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BED_LEVELS,
  crowdTarget,
  nextLevel,
  smoothIntensity,
  updateRun,
  decaySpike,
  crowdReaction,
  allowedAtSpeed,
  bedAtSpeed,
  reactionGainDb,
  ReactionPicker,
  layerPlan,
  rngFrom,
} from '../src/crowdAudioLogic.js';

const late = { played: 62, total: 64 };
const early = { played: 2, total: 64 };

test('the home crowd sits higher than an away crowd at tip-off', () => {
  const home = crowdTarget({ venueHome: true, margin: 0, ...early }),
    away = crowdTarget({ venueHome: false, margin: 0, ...early });
  assert.ok(home > away, `${home} > ${away}`);
  assert.ok(home > 0.2 && home < 0.5, `tip-off ${home}`);
});

test('late and close is the loudest situation; a blowout is quiet', () => {
  const lateClose = crowdTarget({ margin: 1, ...late }),
    earlyClose = crowdTarget({ margin: 1, ...early }),
    lateBlowout = crowdTarget({ margin: 25, ...late });
  assert.ok(lateClose > earlyClose + 0.2, `${lateClose} vs ${earlyClose}`);
  assert.ok(lateBlowout < earlyClose, `${lateBlowout} vs ${earlyClose}`);
  assert.ok(nextLevel(lateClose, 0) >= 3 && nextLevel(lateBlowout, 0) <= 1);
});

test('pressure grows with time and with closeness', () => {
  let prev = -1;
  for (let played = 0; played <= 64; played += 8) {
    const v = crowdTarget({ margin: 2, played, total: 64 });
    assert.ok(v >= prev, `played ${played}: ${v} after ${prev}`);
    prev = v;
  }
  assert.ok(crowdTarget({ margin: 2, ...late }) > crowdTarget({ margin: 9, ...late }));
});

test('a run by the crowd’s team lifts it, and the fans’ side follows the venue', () => {
  const base = crowdTarget({ margin: 0, played: 30 }),
    homeRun = crowdTarget({ margin: 0, played: 30, run: 10 }),
    awayRun = crowdTarget({ margin: 0, played: 30, run: -10 });
  assert.ok(homeRun > base + 0.1 && awayRun < base);
  // in an away gym the crowd is the other team's: the visitors' run is what lifts it
  const awayGym = crowdTarget({ venueHome: false, margin: 0, played: 30, run: -10 });
  assert.ok(awayGym > crowdTarget({ venueHome: false, margin: 0, played: 30 }) + 0.1);
});

test('a big-play spike adds to the target; reduced dynamics narrows the range and ignores spikes', () => {
  const calm = crowdTarget({ margin: 0, played: 30 }),
    spiked = crowdTarget({ margin: 0, played: 30, spike: 1 });
  assert.ok(spiked > calm + 0.2);
  const lo = crowdTarget({ margin: 30, played: 63, reduced: true }),
    hi = crowdTarget({ margin: 0, played: 64, run: 12, spike: 1, reduced: true });
  const fullLo = crowdTarget({ margin: 30, played: 63 }),
    fullHi = crowdTarget({ margin: 0, played: 64, run: 12, spike: 1 });
  assert.ok(hi - lo < (fullHi - fullLo) * 0.6, `${hi - lo} vs ${fullHi - fullLo}`);
  assert.equal(hi, crowdTarget({ margin: 0, played: 64, run: 12, spike: 0, reduced: true }));
});

test('the target always stays within 0..1', () => {
  for (const margin of [-40, -5, 0, 5, 40])
    for (const played of [0, 32, 64, 80])
      for (const run of [-30, 0, 30])
        for (const spike of [0, 1]) {
          const v = crowdTarget({ margin, played, run, spike, venueHome: margin > 0 });
          assert.ok(v >= 0 && v <= 1, `${v}`);
        }
});

test('the bed level has hysteresis: it does not flutter around a threshold', () => {
  assert.equal(BED_LEVELS, 6);
  const edge = 3 / BED_LEVELS; // the line between levels 2 and 3
  assert.equal(nextLevel(edge + 0.01, 2), 2, 'just over the line does not climb');
  assert.equal(nextLevel(edge + 0.06, 2), 3, 'clearly over the line climbs');
  assert.equal(nextLevel(edge - 0.01, 3), 3, 'just under the line does not drop');
  assert.equal(nextLevel(edge - 0.06, 3), 2, 'clearly under drops');
  let level = 2,
    changes = 0;
  for (let i = 0; i < 100; i++) {
    const next = nextLevel(edge + (i % 2 ? 0.02 : -0.02), level);
    if (next !== level) changes++;
    level = next;
  }
  assert.equal(changes, 0);
  assert.equal(nextLevel(1, 0), 5, 'a jump climbs as far as needed');
  assert.equal(nextLevel(0, 5), 0);
});

test('smoothing: fast attack, slow release', () => {
  let up = 0.2,
    down = 0.8;
  for (let i = 0; i < 10; i++) {
    up = smoothIntensity(up, 0.8, 0.1);
    down = smoothIntensity(down, 0.2, 0.1);
  }
  // one second later the rise is mostly done, the fall has barely started
  assert.ok(up > 0.6, `up ${up}`);
  assert.ok(down > 0.65, `down ${down}`);
  assert.equal(smoothIntensity(0.4, 0.4, 0.1), 0.4);
});

test('a run counts unanswered points and resets when the other side scores', () => {
  let run = 0;
  run = updateRun(run, 'home', 2);
  run = updateRun(run, 'home', 3);
  assert.ok(run > 4 && run <= 5);
  run = updateRun(run, 'away', 2);
  assert.equal(run, -2);
  const idle = updateRun(5, 'home', 0);
  assert.ok(idle < 5 && idle > 3, 'empty possessions let it fade');
  assert.ok(decaySpike(1, 4) < 0.45 && decaySpike(1, 4) > 0.2);
});

const play = (team, outcome, extra = {}) => ({ type: 'play', team, outcome, ...extra });
const keys = r => (r?.layers || []).map(l => l.key);
const ctx = { venueHome: true, margin: 4, played: 20, total: 64 };

test('home crowd: Kangs scores are cheered, big ones roar with applause', () => {
  assert.deepEqual(keys(crowdReaction(play('home', 'made', { points: 2 }), ctx)), ['cheer']);
  for (const big of [
    { three: true, points: 3 },
    { dunk: true, points: 2 },
    { andOne: true, points: 2 },
  ]) {
    const r = crowdReaction(play('home', 'made', big), ctx);
    assert.deepEqual(keys(r), ['roar', 'applause']);
    assert.equal(r.size, 'big');
    assert.ok(r.spike > 0);
  }
});

test('home crowd: visitors’ twos are near silent, their big shots get a groan', () => {
  assert.equal(crowdReaction(play('away', 'made', { points: 2 }), ctx), null);
  assert.deepEqual(keys(crowdReaction(play('away', 'made', { three: true, points: 3 }), ctx)), ['groan']);
  const lateClose = { ...ctx, ...late, margin: 1 };
  assert.deepEqual(keys(crowdReaction(play('away', 'made', { points: 2 }), lateClose)), ['groan']);
});

test('steals, blocks and turnovers: each side’s good defence is cheered, the Kangs’ mistakes sigh', () => {
  // the clip's team is the offence: an away clip that ends in a steal is a Kangs steal
  const steal = crowdReaction(play('away', 'steal'), ctx);
  assert.deepEqual(keys(steal), ['cheer']);
  assert.equal(steal.size, 'medium');
  assert.deepEqual(keys(crowdReaction(play('home', 'steal'), ctx)), ['aww']);
  assert.deepEqual(keys(crowdReaction(play('away', 'block'), ctx)), ['cheer', 'applause']);
  assert.deepEqual(keys(crowdReaction(play('home', 'block'), ctx)), ['oooh']);
  assert.deepEqual(keys(crowdReaction(play('home', 'block', { putback: 'made', points: 2 }), ctx)), [
    'cheer',
  ]);
  assert.deepEqual(keys(crowdReaction(play('home', 'miss', { three: true }), ctx)), ['oooh']);
});

test('a late go-ahead basket is the biggest roar', () => {
  const r = crowdReaction(play('home', 'made', { points: 2 }), { ...ctx, ...late, margin: 1 }),
    normal = crowdReaction(play('home', 'made', { three: true, points: 3 }), ctx);
  assert.deepEqual(keys(r), ['roar', 'applause']);
  assert.ok(r.spike >= normal.spike);
  const tied = crowdReaction(play('home', 'made', { points: 2 }), { ...ctx, ...late, margin: 0 });
  assert.equal(tied.size, 'big', 'a tying basket late is big as well');
});

test('in an away gym the crowd cheers the other team and groans at the Kangs', () => {
  const away = { ...ctx, venueHome: false };
  assert.ok(keys(crowdReaction(play('away', 'made', { three: true, points: 3 }), away)).includes('roar'));
  const kangsThree = keys(crowdReaction(play('home', 'made', { three: true, points: 3 }), away));
  assert.equal(kangsThree[0], 'groan');
  assert.ok(kangsThree.includes('cheer'), 'a few travelling fans cheer');
});

test('fouls, free throws, timeouts and buzzers', () => {
  assert.deepEqual(keys(crowdReaction({ type: 'foul', team: 'home' }, ctx)), ['aww']);
  assert.deepEqual(keys(crowdReaction({ type: 'foul', team: 'away' }, ctx)), ['cheer']);
  const hush = crowdReaction({ type: 'freeThrowStart', team: 'home' }, ctx);
  assert.ok(hush.bed.duckDb < 0 && hush.bed.seconds > 0 && !hush.layers?.length);
  assert.equal(crowdReaction({ type: 'freeThrowStart', team: 'away' }, ctx), null);
  assert.deepEqual(keys(crowdReaction({ type: 'freeThrow', team: 'home', made: true }, ctx)), ['cheer']);
  assert.deepEqual(keys(crowdReaction({ type: 'freeThrow', team: 'away', made: false }, ctx)), ['cheer']);
  assert.ok(crowdReaction({ type: 'timeout' }, ctx).bed.duckDb < 0);
  const q = crowdReaction({ type: 'quarterEnd' }, ctx);
  assert.deepEqual(keys(q), ['applause']);
  assert.ok(q.buzzer);
  assert.deepEqual(keys(crowdReaction({ type: 'quarterEnd' }, { ...ctx, margin: -6 })), ['groan']);
  const won = crowdReaction({ type: 'final' }, { ...ctx, margin: 3 }),
    lost = crowdReaction({ type: 'final' }, { ...ctx, margin: -3 });
  assert.deepEqual(keys(won), ['roar', 'applause']);
  assert.equal(keys(lost)[0], 'groan');
  assert.ok(won.buzzer && lost.buzzer);
});

test('the student section chants only when the home gym is loud', () => {
  const quiet = crowdReaction({ type: 'defense' }, { ...ctx, level: 2 }),
    loud = crowdReaction({ type: 'defense' }, { ...ctx, level: 4 }),
    awayGym = crowdReaction({ type: 'defense' }, { ...ctx, venueHome: false, level: 5 });
  assert.equal(quiet, null);
  assert.deepEqual(keys(loud), ['chant']);
  assert.equal(loud.size, 'chant');
  assert.equal(awayGym, null);
});

test('every reaction in the table has a known key, a size and a gain at or under a full roar', () => {
  const known = ['cheer', 'roar', 'groan', 'oooh', 'aww', 'applause', 'chant'];
  const events = [
    ...['made', 'miss', 'block', 'steal'].flatMap(o =>
      ['home', 'away'].flatMap(team => [
        play(team, o, { points: o === 'made' ? 2 : 0 }),
        play(team, o, { three: true, points: o === 'made' ? 3 : 0 }),
        play(team, o, { putback: 'made', points: 2 }),
      ]),
    ),
    { type: 'quarterEnd' },
    { type: 'final' },
    { type: 'defense' },
  ];
  for (const venueHome of [true, false])
    for (const c of [ctx, { ...ctx, ...late, margin: 0 }, { ...ctx, margin: -8 }])
      for (const e of events) {
        const r = crowdReaction(e, { ...c, venueHome, level: 5 });
        if (!r) continue;
        assert.ok(['small', 'medium', 'big', 'chant'].includes(r.size), JSON.stringify(e));
        for (const l of r.layers || []) {
          assert.ok(known.includes(l.key), l.key);
          assert.ok(l.gainDb <= 0, `${l.key} ${l.gainDb}`);
        }
      }
});

test('playback speed: 1x everything, 2x medium and big, 4x big only, 64x nothing but buzzers', () => {
  const sizes = ['small', 'medium', 'big', 'chant'];
  const at = s => sizes.filter(z => allowedAtSpeed(z, s));
  assert.deepEqual(at(1), sizes);
  assert.deepEqual(at(0.5), sizes);
  assert.deepEqual(at(2), ['medium', 'big']);
  assert.deepEqual(at(4), ['big']);
  assert.deepEqual(at(64), []);
  assert.equal(allowedAtSpeed('medium', 64, true), true, 'a buzzer plays at any speed');
  assert.deepEqual(bedAtSpeed(1), { follow: true, level: null, gainDb: 0 });
  assert.deepEqual(bedAtSpeed(4), { follow: true, level: null, gainDb: 0 });
  const fast = bedAtSpeed(64);
  assert.equal(fast.follow, false);
  assert.equal(fast.level, 1);
  assert.ok(fast.gainDb <= -10);
});

test('reaction gain follows intensity, never above a full roar, and reduced caps it', () => {
  assert.ok(reactionGainDb(-6, 0.9) > reactionGainDb(-6, 0.2));
  assert.ok(reactionGainDb(0, 1) <= 0);
  assert.ok(reactionGainDb(0, 1, true) <= -6);
  assert.ok(reactionGainDb(-8, 0.5, true) <= -8);
});

test('picker: a cooldown per kind, and no variant again within the no-repeat window', () => {
  const p = new ReactionPicker({ rng: rngFrom(7), pool: 6, noRepeat: 3, cooldowns: { cheer: 1, roar: 2.5 } });
  assert.equal(p.ready('cheer', 0), true);
  const first = p.take('cheer', 0, 2);
  assert.equal(first.length, 2);
  assert.notEqual(first[0], first[1]);
  assert.equal(p.ready('cheer', 0.5), false, 'cooling down');
  assert.equal(p.ready('roar', 0.5), true, 'other kinds are not held up');
  assert.equal(p.ready('cheer', 1.01), true);
  // over many draws, no variant comes back while it is among the last three used
  const recent = [...first];
  let t = 2;
  for (let i = 0; i < 200; i++, t += 2) {
    const got = p.take('cheer', t, 1 + (i % 2));
    for (const v of got) {
      assert.ok(!recent.slice(-3).includes(v), `variant ${v} repeated within ${recent.slice(-3)}`);
      recent.push(v);
    }
  }
  // all of the pool gets used
  assert.equal(new Set(recent).size, 6);
});

test('picker: asking for more than the pool allows still gives distinct variants', () => {
  const p = new ReactionPicker({ rng: rngFrom(1), pool: 4, noRepeat: 3 });
  const got = p.take('groan', 0, 6);
  assert.equal(new Set(got).size, got.length);
  assert.ok(got.length <= 4);
});

test('layer plans: onsets staggered within 250 ms, voice count and length vary, deterministic per seed', () => {
  const plans = Array.from({ length: 40 }, (_, i) => layerPlan('cheer', 'big', rngFrom(i)));
  for (const plan of plans) {
    assert.ok(plan.length >= 1 && plan.length <= 3);
    for (const l of plan) {
      assert.ok(l.delay >= 0 && l.delay <= 0.25, `delay ${l.delay}`);
      assert.ok(l.gainDb <= 0 && l.gainDb >= -6);
      assert.ok(l.length > 0.3);
    }
  }
  assert.ok(new Set(plans.map(p => p.length)).size > 1, 'voice counts vary');
  assert.ok(new Set(plans.map(p => p[0].length.toFixed(2))).size > 10, 'lengths vary');
  assert.deepEqual(layerPlan('cheer', 'big', rngFrom(3)), layerPlan('cheer', 'big', rngFrom(3)));
  assert.ok(layerPlan('cheer', 'small', rngFrom(3)).length <= 2);
});
