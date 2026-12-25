// The judge demo's plan (src/ui/demoPlan.js): its chapters follow the 7-minute talk in order, each on a screen that
// exists; the topic chapter names every part of the FBLA topic and where it lives; the talk clock warns at 6:00 and says
// "time" at 7:00; and the inbox event the topic chapter opens is a real one, on topic, the same every time.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { EVENTS, eventStale } from '../src/events.js';
import { ROUTES } from '../src/ui/nav.js';
import * as P from '../src/ui/demoPlan.js';
import * as F from '../src/ui/fastsim.js';
import { advice, applyAdvice } from '../src/advice.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');

test('the chapters follow the talk: in order, inside its 7 minutes, each on a screen that exists', () => {
  assert.ok(P.CHAPTERS.length >= 8);
  assert.equal(P.CHAPTERS[0].at, 0, 'the first chapter opens the talk');
  for (let i = 1; i < P.CHAPTERS.length; i++)
    assert.ok(
      P.CHAPTERS[i].at > P.CHAPTERS[i - 1].at,
      `${P.CHAPTERS[i].id} comes after ${P.CHAPTERS[i - 1].id}`,
    );
  assert.ok(P.CHAPTERS.at(-1).at < P.TALK.length, 'the last chapter starts inside the talk');
  for (const c of P.CHAPTERS) assert.ok(ROUTES.includes(c.view), `${c.id}: ${c.view} is a route`);
  assert.equal(new Set(P.CHAPTERS.map(c => c.id)).size, P.CHAPTERS.length, 'ids are unique');
  // the slots are the outline's: the close finish at 1:45, outcomes at 2:55, how it is built at 3:35, the close at 6:30
  const at = id => P.CHAPTERS.find(c => c.id === id).at;
  assert.equal(at('close'), 105);
  assert.equal(at('outcomes'), 175);
  assert.equal(at('built'), 215);
  assert.equal(at('closing'), 390);
  // the brief's lengths: the topic (its drill included) at most 50 s, the close finish 60 to 75 s, outcomes about 40 s
  const length = id => {
    const i = P.CHAPTERS.findIndex(c => c.id === id);
    return (P.CHAPTERS[i + 1]?.at ?? P.TALK.length) - P.CHAPTERS[i].at;
  };
  assert.ok(length('topic') <= 50, `the topic slot is ${length('topic')} s`);
  assert.ok(length('close') >= 60 && length('close') <= 75, `the close finish slot is ${length('close')} s`);
  assert.equal(length('outcomes'), 40);
});

test('every chapter has a title and a body in every language', () => {
  for (const lang of ['en', 'es', 'zh', 'fr', 'ja', 'it', 'hi']) {
    const src = read(`../src/i18n/locales/${lang}.js`),
      from = src.indexOf('\n    ch: {', src.indexOf('\n  demo: {')),
      ch = src.slice(from, src.indexOf('\n    },', from));
    assert.ok(from > 0, `${lang}: demo.ch exists`);
    for (const c of P.CHAPTERS) {
      const block = new RegExp(`\\n {6}${c.id}: \\{\\n {8}title: [^\\n]+\\n {8}body:`).test(ch);
      assert.ok(block, `${lang}: demo.ch.${c.id} has a title and a body`);
    }
  }
});

test('the topic chapter names every part of the FBLA topic, each one tap from where it lives', () => {
  const parts = P.TOPIC.map(p => p.id);
  for (const id of [
    'recruit',
    'develop',
    'practice',
    'resources',
    'morale',
    'challenge',
    'decisions',
    'title',
  ])
    assert.ok(parts.includes(id), id);
  for (const p of P.TOPIC) assert.ok(p.view ? ROUTES.includes(p.view) : p.action, `${p.id} opens something`);
});

test('the talk clock: m:ss, a quiet warning from 6:00, time from 7:00', () => {
  assert.deepEqual(P.talkClock(0), { text: '0:00', phase: 'ok' });
  assert.deepEqual(P.talkClock(65_400), { text: '1:05', phase: 'ok' });
  assert.deepEqual(P.talkClock(359_999), { text: '5:59', phase: 'ok' });
  assert.deepEqual(P.talkClock(360_000), { text: '6:00', phase: 'warn' });
  assert.deepEqual(P.talkClock(420_000), { text: '7:00', phase: 'over' });
  assert.deepEqual(
    P.talkClock(-5),
    { text: '0:00', phase: 'ok' },
    'a clock set ahead never shows a negative time',
  );
});

test('the chapter for a moment of the talk: the one whose slot holds it', () => {
  assert.equal(P.chapterAt(0), 0);
  assert.equal(P.chapterAt(19), 0);
  assert.equal(P.chapterAt(20), 1);
  assert.equal(
    P.chapterAt(105),
    P.CHAPTERS.findIndex(c => c.id === 'close'),
  );
  assert.equal(
    P.chapterAt(104),
    P.CHAPTERS.findIndex(c => c.id === 'rules'),
  );
  assert.equal(P.chapterAt(1000), P.CHAPTERS.length - 1);
});

test('the topic chapter’s unexpected challenge is a real inbox event, the same every time, and usable', () => {
  const s = E.demoSeason(data);
  assert.equal(s.pendingEvent, null, 'the demo season has nothing waiting');
  const a = P.demoEvent(s),
    b = P.demoEvent(E.demoSeason(data));
  assert.deepEqual(a, b, 'repeatable');
  assert.ok(EVENTS.some(e => e.id === a.id));
  s.pendingEvent = a;
  assert.equal(eventStale(s), false, 'the inbox will show it');
});

test('playing the demo season to its end gives an outcome to show: the title, with a report card', () => {
  const s = E.demoSeason(data);
  const out = P.playToEnd(s);
  assert.ok(s.finished);
  assert.equal(out, s.champion ? 'champion' : 'out');
  assert.equal(out, 'champion', 'the demo season is chosen to win the title');
  // refused while a game is in progress
  const live = E.demoSeason(data);
  E.demoPrep(live);
  E.startMatch(live);
  assert.equal(P.playToEnd(live), null);
  assert.ok(live.match, 'the game in progress is kept');
});

test('the talk clock waits at 0:00 until the presenter starts it (set-up is silent and timed apart)', () => {
  assert.deepEqual(P.clockState(null, 123_456), { text: '0:00', phase: 'idle' });
  assert.deepEqual(P.clockState(1_000, 66_000), { text: '1:05', phase: 'ok' });
  assert.deepEqual(P.clockState(0, 361_000), { text: '6:01', phase: 'warn' });
});

test('the accessibility chapter’s toggles go between the player’s own value and the demo’s, never losing theirs', () => {
  const own = (highContrast, textScale) => ({ highContrast, textScale });
  // high contrast: on, then back to the player's off; a player who keeps it on sees it go off and back on
  let before = own(false, 1);
  assert.deepEqual(P.a11yToggle('contrast', before, before), { highContrast: true });
  assert.deepEqual(P.a11yToggle('contrast', own(true, 1), before), { highContrast: false });
  before = own(true, 1);
  assert.deepEqual(P.a11yToggle('contrast', before, before), { highContrast: false });
  assert.deepEqual(P.a11yToggle('contrast', own(false, 1), before), { highContrast: true });
  // larger text: always larger than the player's own, and back to exactly theirs
  for (const ts of [0.8, 1, 1.2, 1.4, 1.5, 1.7]) {
    before = own(false, ts);
    const on = P.a11yToggle('text', before, before);
    assert.ok(on.textScale > ts, `${ts}: larger (${on.textScale})`);
    assert.ok(on.textScale <= 1.8, `${ts}: within the slider`);
    assert.deepEqual(
      P.a11yToggle('text', { ...before, ...on }, before),
      { textScale: ts },
      `${ts}: back to it`,
    );
    assert.equal(P.a11yPressed('text', before, before), false);
    assert.equal(P.a11yPressed('text', { ...before, ...on }, before), true);
  }
  // at the slider's end there is nothing larger: the toggle does nothing
  before = own(false, 1.8);
  assert.equal(P.a11yToggle('text', before, before), null);
});

test('leaving the demo puts back exactly what the player had stored, even after a reload in the middle', () => {
  const store = new Map(),
    storage = {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    };
  const raw = '{"graphics":"low","textScale":1.4}';
  store.set(P.A11Y_KEY, raw);
  P.noteA11y(storage); // the demo is about to change a setting: the player's own is kept aside
  store.set(P.A11Y_KEY, '{"graphics":"low","textScale":1.7,"highContrast":true}');
  P.noteA11y(storage); // a second change keeps the first copy
  assert.equal(P.restoreA11y(storage), raw, 'the player’s own text');
  assert.equal(store.get(P.A11Y_KEY), raw, 'byte for byte');
  assert.equal(storage.getItem(P.A11Y_ASIDE), null, 'nothing left aside');
  assert.equal(P.restoreA11y(storage), null, 'nothing to restore twice');
  // a player with no stored settings gets none back
  store.clear();
  P.noteA11y(storage);
  store.set(P.A11Y_KEY, '{"highContrast":true}');
  assert.equal(P.restoreA11y(storage), '');
  assert.equal(store.has(P.A11Y_KEY), false);
});

test('the set-aside settings are the ones Settings stores', () => {
  assert.match(read('../src/settings.js'), new RegExp(`a11y: '${P.A11Y_KEY}'`));
});

// ---- The close finish (chapter 4): the guide's one next action, what the decision changed, and the pinned moment ----

// A match as the step rule reads it (the clock gives the last two minutes; lastNext counts possessions).
const game = (possession, sec, o = {}) => ({
  players: [{ id: 1, name: 'A', number: 1, minutes: 32, energy: 80, morale: 80 }],
  difficulty: 'standard',
  match: {
    possession,
    home: 54,
    away: 59,
    timeouts: E.TIMEOUTS,
    tactic: 'balanced',
    pace: 'steady',
    events: [],
    clock: { period: 4, sec },
    ...o,
  },
});
const ids = (s, flags) => P.closeStep(s, flags).id;

test('the guide is compact in the live game and full elsewhere, until the presenter picks otherwise', () => {
  const none = { pick: null, livePick: null };
  assert.equal(
    P.guideMode({ live: true, ...none }),
    'compact',
    'the live game: compact, so its controls stay clear',
  );
  assert.equal(P.guideMode({ live: false, ...none }), 'full', 'every other page: the full guide');
  assert.equal(P.guideMode(), 'full', 'nothing known: the full guide');
  // one press goes to the other form, where the presenter is
  const shrunk = P.guideToggled(none, false);
  assert.deepEqual(shrunk, { pick: 'compact', livePick: null });
  assert.equal(P.guideMode({ live: false, ...shrunk }), 'compact');
  assert.equal(P.guideMode({ live: false, ...P.guideToggled(shrunk, false) }), 'full', 'and back');
  const grown = P.guideToggled(none, true);
  assert.deepEqual(grown, { pick: null, livePick: 'full' });
  assert.equal(P.guideMode({ live: true, ...grown }), 'full');
  assert.equal(P.guideMode({ live: true, ...P.guideToggled(grown, true) }), 'compact', 'and back');
  assert.deepEqual(
    none,
    { pick: null, livePick: null },
    'a toggle returns new picks and leaves the old ones alone',
  );
});

test('the presenter’s choice outside the live game is kept for the session; the live game starts compact each time', () => {
  // compact on the pages, then into the live game and out again: still compact on the pages
  let picks = P.guideToggled({ pick: null, livePick: null }, false);
  picks = P.guideSeen(picks, true);
  assert.equal(P.guideMode({ live: true, ...picks }), 'compact');
  picks = P.guideSeen(picks, false);
  assert.equal(
    P.guideMode({ live: false, ...picks }),
    'compact',
    'the choice outside the live game is remembered',
  );
  // full in the live game says nothing about the pages, and is forgotten once the game leaves the screen
  picks = P.guideToggled({ pick: null, livePick: null }, true);
  assert.equal(P.guideMode({ live: false, ...picks }), 'full');
  assert.deepEqual(P.guideSeen(picks, true), picks, 'kept while the live game is on screen');
  picks = P.guideSeen(picks, false);
  assert.equal(P.guideMode({ live: true, ...picks }), 'compact', 'the next live game is compact again');
  // a choice of the full guide on the pages never makes the live game's guide full
  picks = P.guideToggled(P.guideToggled({ pick: null, livePick: null }, false), false);
  assert.equal(picks.pick, 'full');
  assert.equal(P.guideMode({ live: true, ...picks }), 'compact');
});

test('on a phone over the Season journal the guide starts compact, so the report card stays readable; a pick still wins', () => {
  const none = { pick: null, livePick: null };
  assert.equal(
    P.guideMode({ live: false, tall: true, ...none }),
    'compact',
    'the journal on a phone: compact',
  );
  assert.equal(P.guideMode({ live: false, tall: false, ...none }), 'full', 'any other page: full');
  // one press is the full guide there, and that pick is the presenter's from then on
  const grown = P.guideToggled(none, false, true);
  assert.deepEqual(grown, { pick: 'full', livePick: null });
  assert.equal(P.guideMode({ live: false, tall: true, ...grown }), 'full');
  assert.equal(P.guideMode({ live: false, tall: true, ...P.guideToggled(grown, false, true) }), 'compact');
  // a pick of the compact guide on the pages is compact there too
  assert.equal(P.guideMode({ live: false, tall: true, pick: 'compact', livePick: null }), 'compact');
});

test('the compact guide shows one thing under the title: the next action, the chapter’s own buttons, or nothing', () => {
  assert.equal(P.compactBody('close', true), 'next', 'the close finish on screen: its one next action');
  assert.equal(P.compactBody('close', false), 'actions', 'before it lands: the button that lands it');
  for (const id of ['rules', 'access']) assert.equal(P.compactBody(id, false), 'actions', id);
  assert.equal(P.compactBody('outcomes', false), 'outcome', 'the outcomes chapter: its own next action');
  for (const id of ['opening', 'built', 'journey']) assert.equal(P.compactBody(id, false), 'none', id);
  assert.equal(P.compactBody('topic', false), 'none', 'the topic’s eight links are the full guide’s');
  for (const c of P.CHAPTERS)
    assert.ok(
      ['next', 'actions', 'outcome', 'qa', 'none'].includes(
        P.compactBody(c.id, false, P.topicPlace(c.id, c.view), P.qaPlace(c.id, c.view)),
      ),
      `${c.id} has an answer`,
    );
});

test('the close finish has one next action at every moment, in the talk’s order', () => {
  assert.deepEqual(P.CLOSE_STEPS, [
    'toLate',
    'timeout',
    'advice',
    'message',
    'toLast',
    'watch',
    'why',
    'done',
  ]);
  // before the last two minutes: sim there
  assert.equal(ids(game(57, 210)), 'toLate');
  assert.equal(ids(game(60, 131)), 'toLate', '2:11 is not the last two minutes, whatever the count');
  // in them, with a timeout still to call: call it
  assert.equal(ids(game(60, 114)), 'timeout');
  // the huddle is open: the advice's own button first (down five late, the assistant asks for the press) ...
  const tap = P.closeStep(game(60, 114), { huddle: true });
  assert.equal(tap.id, 'advice');
  assert.equal(tap.key, 'lateDown');
  assert.deepEqual(tap.action, { tactic: 'pressure' });
  // ... then one message: the calm one unless the advice marks the other
  const pressing = game(60, 114, { tactic: 'pressure' });
  assert.deepEqual(P.closeStep(pressing, { huddle: true, advised: true }), {
    id: 'message',
    message: 'calm',
    advised: false,
    n: 1,
  });
  // one piece of advice only: a second button on offer is not the next action
  assert.ok(advice(game(60, 114), { at: 'timeout' }).items.some(x => x.action && !x.action.huddle));
  assert.equal(ids(game(60, 114), { huddle: true, advised: true }), 'message');
  // the huddle closed without a message: the timeout is still to call
  assert.equal(ids(pressing, { advised: true }), 'timeout');
  // the timeout spent: on to the last possession, then watch it
  const spent = { tactic: 'pressure', timeouts: E.TIMEOUTS - 1 };
  assert.equal(ids(game(60, 114, spent)), 'toLast');
  assert.equal(ids(game(63, 24, spent)), 'watch');
  assert.equal(ids(game(68, 20, { ...spent, clock: { period: 5, sec: 20 } })), 'watch', 'an overtime’s last');
  assert.equal(ids(game(64, 240, { ...spent, clock: { period: 5, sec: 240 } })), 'toLast', 'tied: play on');
  // the game is over and its last play is still on the court: open the reason, then Next
  const over = { ...game(64, 0), match: null };
  assert.equal(ids(over, { held: true }), 'why');
  assert.equal(ids(over, { held: true, why: true }), 'done');
  assert.equal(ids(over), 'done', 'nothing left on the court: only the result');
});

test('the close finish’s steps cover the moments off the script too', () => {
  // the visitors on a run: the most urgent advice is a message, so picking it is the advice taken (no button first)
  const run = game(61, 100, {
    home: 56,
    away: 56,
    events: [59, 60, 61].map(number => ({
      number,
      plays: [
        { team: 'home', points: 0 },
        { team: 'away', points: 2 },
      ],
    })),
  });
  const m = P.closeStep(run, { huddle: true });
  assert.equal(advice(run, { at: 'timeout' }).items[0]?.key, 'run');
  assert.deepEqual([m.id, m.message, m.advised, m.n], ['message', 'belief', true, 2]);
  // no timeout left: straight on
  assert.equal(ids(game(60, 114, { timeouts: 0 })), 'toLast');
  assert.equal(ids(game(63, 24, { timeouts: 0 })), 'watch');
  // the last possession is next and a timeout is still there: it can still be called
  assert.equal(ids(game(63, 24)), 'timeout');
  // every step it can return is one of the listed ones
  for (const [s, f] of [
    [game(50, 400), {}],
    [game(60, 114), { huddle: true }],
    [{ players: [], match: null }, { held: true }],
  ])
    assert.ok(P.CLOSE_STEPS.includes(ids(s, f)));
});

test('what the timeout changed is told in the engine’s own numbers, and only what moved', () => {
  const preview = {
    calm: { stat: 'energy', gain: 4, now: 81, after: 85 },
    belief: { stat: 'morale', gain: 3, now: 100, after: 100 },
  };
  const plan = (tactic, pace) => ({ tactic, pace }),
    pct = x => Math.round(x * 1000) / 10; // a share as a percentage, to one decimal
  const STEAL = { from: pct(E.PLAN_FX.steal), to: pct(E.PLAN_FX.pressSteal) },
    LIFT = { id: 'boost', pp: pct(E.MODEL.boost), n: E.HUDDLE.boost },
    COUNTER = pct(E.PLAN_FX.counter);
  assert.deepEqual(
    [STEAL.from, STEAL.to, LIFT.pp, LIFT.n, COUNTER],
    [3.5, 10, 4, 8, 3.5],
    'the engine’s numbers today',
  );
  // the script's decision: the press, then the calm message
  assert.deepEqual(
    P.decisionFacts({
      before: plan('balanced', 'steady'),
      after: plan('pressure', 'steady'),
      message: 'calm',
      preview,
      style: 'perimeter',
    }),
    [
      { id: 'steal', tactic: 'pressure', ...STEAL },
      { id: 'energy', message: 'calm', from: 81, to: 85 },
      LIFT,
    ],
  );
  // a message that moves nothing (morale already at 100) is not claimed; the huddle's lift is
  assert.deepEqual(
    P.decisionFacts({
      before: plan('balanced', 'steady'),
      after: plan('balanced', 'steady'),
      message: 'belief',
      preview,
      style: 'perimeter',
    }),
    [LIFT],
  );
  // the tempo: what a possession costs in energy
  assert.deepEqual(
    P.decisionFacts({ before: plan('balanced', 'fast'), after: plan('balanced', 'steady'), style: 'paint' }),
    [{ id: 'drain', pace: 'steady', from: E.PLAN_FX.drain.fast, to: E.PLAN_FX.drain.steady }],
  );
  // the counter system: on, and lost
  const zone = E.COUNTER.perimeter;
  assert.deepEqual(
    P.decisionFacts({ before: plan('balanced', 'steady'), after: plan(zone, 'steady'), style: 'perimeter' }),
    [{ id: 'counter', tactic: zone, pp: COUNTER, on: true }],
  );
  assert.deepEqual(
    P.decisionFacts({ before: plan(zone, 'steady'), after: plan('pressure', 'steady'), style: 'perimeter' }),
    [
      { id: 'steal', tactic: 'pressure', ...STEAL },
      { id: 'counter', tactic: 'pressure', pp: COUNTER, on: false },
    ],
  );
  // a system that changes none of these numbers is named, with no number invented for it
  assert.deepEqual(
    P.decisionFacts({
      before: plan('balanced', 'steady'),
      after: plan('perimeter', 'steady'),
      style: 'paint',
    }),
    [{ id: 'tactic', tactic: 'perimeter' }],
  );
  assert.deepEqual(P.decisionFacts({ before: plan('zone', 'fast'), after: plan('zone', 'fast') }), []);
});

test('“Why that shot?” marks only the rows a timeout moved, and the huddle’s lift only on a shot that carries it', () => {
  const impacts = { skill: 6, energy: 1, morale: 3, chemistry: 4, shotType: 2, space: 0, tactics: 0 },
    chance = boost => Math.round(E.modelChance(impacts, { boost, difficulty: 'standard' }) * 100),
    shot = (boost, o = {}) => ({ team: 'home', three: false, impacts, shotChance: chance(boost), ...o });
  const lift = E.MODEL.boost * 100;
  // no timeout taken: nothing is marked
  assert.deepEqual(P.whyMarks(shot(true), null, 'standard'), { boost: 0, stat: null });
  // the calm message feeds the energy row; the lift shows on a shot inside the huddle's possessions
  assert.deepEqual(P.whyMarks(shot(true), { message: 'calm' }, 'standard'), { boost: lift, stat: 'energy' });
  assert.deepEqual(P.whyMarks(shot(true), { message: 'belief' }, 'standard'), {
    boost: lift,
    stat: 'morale',
  });
  // a shot after the lift ran out keeps the message's row, without the lift
  assert.deepEqual(P.whyMarks(shot(false), { message: 'calm' }, 'standard'), { boost: 0, stat: 'energy' });
  // the visitors' shots carry neither
  assert.deepEqual(P.whyMarks(shot(true, { team: 'away' }), { message: 'calm' }, 'standard'), {
    boost: 0,
    stat: null,
  });
  // a chance at the model's ceiling is the same with or without the lift: not claimed
  const sure = { ...impacts, skill: 60 };
  assert.deepEqual(
    P.whyMarks(
      { team: 'home', three: false, impacts: sure, shotChance: Math.round(E.MODEL.max * 100) },
      { message: 'calm' },
      'standard',
    ),
    { boost: 0, stat: 'energy' },
  );
});

// The moment the demo lands in and what the guide's own steps then give, on the committed snapshot. Choosing the
// moment is allowed; the result is whatever the engine computes, so this fails when a data refresh moves it.
const CLOSE_FINISH = {
  opponent: 'Issaquah',
  land: { home: 52, away: 57, clock: '3:30' },
  late: { home: 54, away: 59, clock: '1:54' },
  advice: { key: 'lateDown', action: { tactic: 'pressure' } },
  message: 'calm',
  last: {
    before: [62, 62],
    shooter: 'Mitchell Balser',
    kind: 'catch',
    chance: 33,
    outcome: 'made',
    points: 3,
  },
  visitors: 'miss',
  final: [65, 62],
  season: { wins: 15, losses: 3, champion: true },
};
const NEW_LANDING =
  'The pinned close finish no longer plays as documented (was the data refreshed?). Pick a new landing: play every ' +
  'candidate with the guide’s script, set CLOSE_PIN in src/ui/fastsim.js, and update CLOSE_FINISH in this test.';
// the snapshot in the repository, read past the redirect of `KANGS_SNAPSHOT` and `npm run test:long` (they replace
// reads of the path; this reads an open file)
function committedData() {
  const fd = fs.openSync(new URL('../public/data/kangs.json', import.meta.url), 'r');
  try {
    return JSON.parse(fs.readFileSync(fd, 'utf8'));
  } finally {
    fs.closeSync(fd);
  }
}
// Plays chapter 4 as a presenter who does exactly what the guide says, with the real engine.
function followGuide(s) {
  const flags = { huddle: false, advised: false, why: false, held: false },
    seen = { trail: [], steps: {}, last: null },
    act = {
      toLate: () => F.simToDecision(s),
      timeout: () => (flags.huddle = true),
      advice: st => {
        applyAdvice(s, st.key, { at: 'timeout' });
        flags.advised = true;
      },
      message: st => {
        E.timeout(s, st.message);
        flags.huddle = false;
      },
      toLast: () => F.simToDecision(s),
      watch: () => {
        seen.before = [s.match.home, s.match.away];
        seen.last = E.possession(s);
        flags.held = !s.match;
      },
      why: () => (flags.why = true),
    };
  for (let guard = 0; guard < 40; guard++) {
    const step = P.closeStep(s, flags);
    seen.trail.push(step.id);
    seen.steps[step.id] ??= {
      ...step,
      home: s.match?.home,
      away: s.match?.away,
      clock: s.match && F.clockText(F.liveClock(s.match).sec),
    };
    if (step.id === 'done') return seen;
    act[step.id](step);
  }
  throw Error(`the guide never reached the end: ${seen.trail.join(' → ')}`);
}

test('the guide’s steps play the close finish to its end on any snapshot: one action at a time, never stuck', () => {
  const s = F.demoClose(data);
  assert.ok(s?.match, 'a live game to land in');
  const seen = followGuide(s);
  assert.equal(seen.trail.at(-1), 'done');
  assert.equal(s.match, null, 'the game is over');
  assert.ok(seen.trail.includes('watch') || seen.trail.includes('toLast'), seen.trail.join(' → '));
});

test('the pinned close finish, played by the guide’s own steps, ends as documented', t => {
  if (JSON.stringify(data) !== JSON.stringify(committedData()))
    return t.skip('another snapshot or season length: the pin is for the committed data');
  const s = F.demoClose(data),
    W = CLOSE_FINISH;
  assert.deepEqual([s.week, s.match.possession], [F.CLOSE_PIN.week, F.CLOSE_PIN.possession], NEW_LANDING);
  assert.equal(E.opponent(s).opponent, W.opponent, NEW_LANDING);
  const seen = followGuide(s),
    at = id => [seen.steps[id].home, seen.steps[id].away, seen.steps[id].clock];
  assert.deepEqual(
    seen.trail,
    ['toLate', 'timeout', 'advice', 'message', 'toLast', 'watch', 'why', 'done'],
    `one press per step. ${NEW_LANDING}`,
  );
  assert.deepEqual(at('toLate'), [W.land.home, W.land.away, W.land.clock], NEW_LANDING);
  assert.deepEqual(at('timeout'), [W.late.home, W.late.away, W.late.clock], NEW_LANDING);
  assert.deepEqual(
    [seen.steps.advice.key, seen.steps.advice.action],
    [W.advice.key, W.advice.action],
    NEW_LANDING,
  );
  assert.equal(seen.steps.message.message, W.message, NEW_LANDING);
  const [kangs, visitors] = seen.last.plays;
  assert.deepEqual(seen.before, W.last.before, NEW_LANDING);
  assert.deepEqual(
    [kangs.player, kangs.kind, kangs.shotChance, kangs.outcome, kangs.points],
    [W.last.shooter, W.last.kind, W.last.chance, W.last.outcome, W.last.points],
    NEW_LANDING,
  );
  assert.equal(visitors.outcome, W.visitors, NEW_LANDING);
  // the Kangs' last shot decides it: without that basket it is not a win
  const r = s.results.at(-1);
  assert.deepEqual([r.home, r.away, r.won], [...W.final, true], NEW_LANDING);
  assert.ok(r.home - r.away <= kangs.points, 'the last Kangs shot is the difference');
  // "Why that shot?" on it shows the timeout: the huddle's lift is in its chance
  assert.deepEqual(P.whyMarks(kangs, { message: W.message }, s.difficulty), {
    boost: E.MODEL.boost * 100,
    stat: 'energy',
  });
  // and the season, played on as the outcomes chapter plays it, ends with the title
  assert.equal(P.playToEnd(s), 'champion', NEW_LANDING);
  assert.deepEqual(
    [s.wins, s.losses, s.champion],
    [W.season.wins, W.season.losses, W.season.champion],
    NEW_LANDING,
  );
});
