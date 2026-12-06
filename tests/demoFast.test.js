// The judge demo's faster ways through a game (src/ui/fastsim.js; playback.js runs them, only while the demo is on):
// sim to the next decision, key moments and sim to final give exactly the game that watching every possession gives;
// where "sim to the next decision" stops; the close fourth quarter the demo jumps to; and nothing new outside the demo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { DEFAULT_KEYS } from '../src/keys.js';
import * as F from '../src/ui/fastsim.js';
import { fastBarHtml } from '../src/ui/views/fastBar.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');

// Two saves at tip-off: the judge demo's and an ordinary seeded season's.
const demoBase = E.demoSeason(data);
function tipped(base) {
  const s = structuredClone(base);
  E.autoLineup(s);
  s.pendingEvent = null;
  if (s.press) s.press.done = true;
  E.startMatch(s);
  return s;
}
const SAVES = {
  demo: () => tipped(demoBase),
  ordinary: () => tipped(E.createGame(data, 'Fast', 'standard', 7)),
};
// The coach's decisions, made where every way stops: a suggested adjustment at the first quarter break, a timeout at
// half time, nothing at the third break.
function decide(s) {
  const m = s.match;
  if (!m) return;
  if (m.possession === 16) {
    const sg = E.quarterReport(s).suggestions[0];
    if (sg) E.applyAdjustment(s, sg.id);
  }
  if (m.possession === 32 && m.timeouts > 0) E.timeout(s, 'calm');
}
// Everything a game leaves behind: the result entry (score, box score, line, stats, events), the season and the
// engine's random state.
const outcome = s =>
  JSON.stringify({ result: s.results.at(-1), seed: s.seed, players: s.players, log: s.log });

const WAYS = {
  // Watching every possession: one at a time, with the decisions at the breaks.
  watched(s, withDecisions) {
    while (s.match) {
      if (withDecisions) decide(s);
      E.possession(s);
    }
  },
  // "Sim to next decision", pressed again at every stop.
  decision(s, withDecisions) {
    let stops = 0;
    while (s.match) {
      if (withDecisions) decide(s);
      const r = F.simToDecision(s);
      assert.ok(r.events.length >= 1, 'every press plays at least one possession');
      assert.ok(r.reason, 'it always says why it stopped');
      stops++;
    }
    assert.ok(stops >= 4, `it stops at the quarter breaks and the end (${stops} stops)`);
  },
  // "Key moments": one possession per tick, some drawn, the rest instant.
  keys(s, withDecisions) {
    let shown = 0,
      instant = 0;
    while (s.match) {
      if (withDecisions) decide(s);
      const r = F.keyStep(s);
      if (r.show) shown++;
      else instant++;
    }
    assert.ok(
      shown > 0 && instant > 0,
      `some possessions are drawn (${shown}) and some instant (${instant})`,
    );
  },
  // "Sim to final" from tip-off (a quarter break passed this way is "Keep going").
  final(s, withDecisions) {
    if (withDecisions) {
      // up to the first break by decisions, decide, then the rest at once
      while (s.match && s.match.possession < 16) F.simToDecision(s);
      decide(s);
      while (s.match && s.match.possession < 32) F.simToDecision(s);
      decide(s);
    }
    const r = F.simToFinal(s);
    assert.equal(r.reason, 'end');
    assert.equal(s.match, null);
  },
};

for (const [name, make] of Object.entries(SAVES))
  for (const withDecisions of [false, true])
    test(`${name} save${withDecisions ? ', with an adjustment and a timeout at the breaks' : ''}: every fast way ends in the watched game`, () => {
      const watched = make();
      WAYS.watched(watched, withDecisions);
      const want = outcome(watched);
      for (const way of ['decision', 'keys', 'final']) {
        const s = make();
        WAYS[way](s, withDecisions);
        assert.equal(outcome(s), want, `${way} gives the watched game`);
      }
    });

// A match as the stop rule reads it: possessions played, score, timeouts, and the visitors' latest scores.
function at(possession, home, away, { timeouts = 3, runAway = 0 } = {}) {
  const events = [{ points: 2, away: 0 }];
  for (let left = runAway; left > 0; left -= 2) events.push({ points: 0, away: Math.min(2, left) });
  return { players: [], match: { possession, home, away, timeouts, events } };
}
const before = (possession, home, away, o) => F.snap(at(possession, home, away, o));

test('the stop rule: a quarter break, overtime, the end', () => {
  for (const q of E.BREAKS) assert.equal(F.stopAfter(before(q - 1, 20, 10), at(q, 22, 10)), 'quarter');
  assert.equal(F.stopAfter(before(17, 20, 10), at(18, 22, 10)), null, 'an ordinary possession goes on');
  assert.equal(F.stopAfter(before(63, 60, 62), at(64, 62, 62)), 'overtime', 'tied after regulation');
  assert.equal(F.stopAfter(before(68, 70, 68), at(69, 70, 70)), 'overtime', 'tied after an overtime period');
  assert.equal(F.stopAfter(before(63, 60, 50), { players: [], match: null }), 'end');
});
test('the stop rule: entering the last two minutes of a close game, and the last possession', () => {
  assert.equal(F.LATE_FROM, 60, 'two possessions a minute: 2:00 left in the fourth after 60');
  assert.equal(F.clockText(F.eventClock({ events: [] }, 60).sec), '2:00');
  assert.equal(F.clockText(F.eventClock({ events: [] }, 59).sec), '2:30');
  assert.equal(F.stopAfter(before(59, 50, 47), at(60, 52, 48)), 'close', 'within the margin at 2:00');
  assert.equal(F.stopAfter(before(59, 50, 40), at(60, 52, 40)), null, 'a 12-point game is not close');
  assert.equal(F.stopAfter(before(60, 52, 48), at(61, 52, 50)), null, 'already close: no second stop');
  assert.equal(F.stopAfter(before(60, 52, 44), at(61, 52, 47)), 'close', 'a lead cut to the margin');
  const m = F.CLOSE_MARGIN;
  assert.equal(F.stopAfter(before(59, 50, 50), at(60, 50 + m, 50)), 'close', `${m} is close`);
  assert.equal(F.stopAfter(before(59, 50, 50), at(60, 51 + m, 50)), null, `${m + 1} is not`);
  assert.equal(
    F.stopAfter(before(62, 60, 58), at(63, 60, 58)),
    'final',
    'the last possession of regulation is next',
  );
  assert.equal(F.stopAfter(before(62, 70, 58), at(63, 70, 58)), null, 'not when the game is decided');
  assert.equal(
    F.stopAfter(before(67, 70, 70), at(68, 72, 70)),
    'final',
    'the last possession of an overtime',
  );
  assert.ok(
    F.lastNext({ possession: 63 }) && F.lastNext({ possession: 68 }) && !F.lastNext({ possession: 64 }),
  );
});
test('the stop rule: the visitors start a run that would prompt a timeout', () => {
  assert.equal(F.stopAfter(before(20, 30, 26, { runAway: 4 }), at(21, 30, 28, { runAway: 6 })), 'run');
  assert.equal(
    F.stopAfter(before(21, 30, 28, { runAway: 6 }), at(22, 30, 30, { runAway: 8 })),
    null,
    'the same run does not stop twice',
  );
  assert.equal(
    F.stopAfter(before(20, 30, 26, { runAway: 4, timeouts: 0 }), at(21, 30, 28, { runAway: 6, timeouts: 0 })),
    null,
    'no timeouts left, no prompt',
  );
});
test('key moments: the plays the crowd reacts to, and every possession of a close finish', () => {
  const c = o => ({ team: 'home', outcome: 'miss', kind: 'catch', three: false, ...o });
  assert.ok(F.bigPlay(c({ outcome: 'made', three: true })));
  assert.ok(F.bigPlay(c({ team: 'away', outcome: 'made', kind: 'dunk' })));
  assert.ok(F.bigPlay(c({ outcome: 'steal' })));
  assert.ok(F.bigPlay(c({ team: 'away', outcome: 'block' })));
  assert.ok(
    !F.bigPlay(c({ team: 'away', outcome: 'steal' })),
    'the crowd does not react to a visitors steal',
  );
  assert.ok(!F.bigPlay(c({ outcome: 'made' })), 'nor to a plain two');
  const plain = { plays: [c(), c({ team: 'away' })] };
  assert.equal(F.keyMoment(F.snap(at(30, 40, 38)), plain), false);
  assert.equal(F.keyMoment(F.snap(at(60, 60, 58)), plain), true, 'the closing stretch of a close game');
  assert.equal(F.keyMoment(F.snap(at(60, 70, 50)), plain), false, 'but not of a blowout');
});

test('the close fourth quarter: the same every time, in the fourth, within the close margin', () => {
  const a = F.demoClose(data),
    b = F.demoClose(data);
  assert.equal(JSON.stringify(a), JSON.stringify(b), 'deterministic');
  const m = a.match;
  assert.ok(m, 'a live game');
  assert.equal(Math.ceil(m.possession / 16), 4, `fourth quarter (possession ${m.possession})`);
  assert.ok(m.possession > 48 && m.possession <= F.CLOSE_LAND_BY, 'with time left to coach');
  assert.ok(Math.abs(m.home - m.away) <= F.CLOSE_MARGIN, `close: ${m.home}–${m.away}`);
  assert.equal(m.timeouts, E.TIMEOUTS, 'every timeout still to call');
  assert.ok(E.validSave(a), 'a valid save');
  assert.ok(a.week >= E.DEMO.week, 'later in the demo season');
  // it is the demo season played on with the demo's own preparation: the games before are the J jump's games
  const played = E.playTo(structuredClone(demoBase), a.week);
  assert.deepEqual(
    a.results.map(r => [r.home, r.away]),
    played.results.map(r => [r.home, r.away]),
  );
});

test('outside the demo: no new controls, and the new keys do nothing', () => {
  assert.equal(fastBarHtml({ demo: false }), '', 'the live game draws nothing new');
  const on = fastBarHtml({ demo: true, keyMoments: false, closing: false });
  for (const a of ['fast-decision', 'fast-keys', 'fast-final'])
    assert.match(on, new RegExp(`data-action="${a}"`));
  assert.doesNotMatch(on, /\bprimary\b/, 'the screen keeps its one purple button');
  for (const code of Object.keys(F.DEMO_KEYS)) {
    assert.equal(F.demoKey(code, false), null, `${code} does nothing outside the demo`);
    assert.ok(F.demoKey(code, true), `${code} works in the demo`);
    assert.ok(!Object.values(DEFAULT_KEYS).includes(code), `${code} is no default shortcut`);
    assert.notEqual(code, 'KeyJ');
  }
  // the live game reaches the new controls only through the demo
  const game = read('../src/ui/screens/game.js');
  assert.match(game, /fastBarHtml\(\{\s*demo: !!demo/);
});
