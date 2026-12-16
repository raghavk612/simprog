import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { startPress, skipPress } from '../src/press.js';
import {
  PREP,
  planEffects,
  prepBlock,
  fillPlan,
  lastWeekPlan,
  suggestedPlan,
  prepPrimary,
  prepOffersGame,
  placeCard,
  takeCard,
  fillSlots,
  reseat,
  slotsPlan,
} from '../src/prepPlan.js';
const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const game = () => {
  const s = E.createGame(data, 'Prep', 'standard', 11);
  E.autoLineup(s);
  return s;
};
const playWeek = (s, picks) => {
  for (const k of picks)
    if (k === 'film') E.scout(s);
    else if (k === 'fundraise') E.talk(s, 'fundraise');
    else E.train(s, k);
  while (s.actions > 0) E.train(s, 'recovery');
  E.autoLineup(s);
  E.startMatch(s);
  while (s.match) E.possession(s);
};
// The same save on a schedule of `games` games: by default the length its level is balanced on (GRADES.games), where a
// practice's figures are the plan's own. The real schedule's length changes with the data, and seasonScale scales
// what adds up to it.
const balanced = (s, games = E.GRADES.games[s.level]) => ({
  ...s,
  schedule: Array.from({ length: games }, (_, i) => s.schedule[i % s.schedule.length]),
});
const fx = (s, k) => Object.fromEntries(planEffects(s, k).map(c => [c.k, c.v]));

test('each Prep pick lists what it changes, with the staff bonuses that apply', () => {
  const real = game(),
    s = balanced(real);
  assert.equal(E.seasonScale(s), 1);
  assert.equal(
    fx(real, 'shooting').skill,
    Math.round(E.plans.shooting.skill * E.seasonScale(real) * 10) / 10,
    'on the real schedule the skill is scaled to its length',
  );
  // one game more than the balanced length: the skill to a tenth, as the engine keeps it on a player (3 × 17/18 is
  // 2.83, shown as 2.8), with the staff and the facility
  const longer = balanced(real, E.GRADES.games[real.level] + 1),
    tenth = n => Math.round(n * E.seasonScale(longer) * 10) / 10;
  assert.equal(E.GRADES.games[real.level], 17);
  assert.equal(fx(longer, 'shooting').skill, 2.8);
  assert.equal(fx({ ...longer, assistant: 'development' }, 'shooting').skill, tenth(4));
  assert.equal(fx({ ...longer, upgrades: ['facility'] }, 'defense').skill, tenth(2 * E.UPG.facility));
  for (const k of ['shooting', 'defense'])
    assert.equal(fx(longer, k).skill, +fx(longer, k).skill.toFixed(1), `${k}: no second decimal`);
  assert.deepEqual(fx(s, 'shooting'), { skill: 3, energy: -10, morale: 1, chem: 1, gpa: -0.03 });
  assert.deepEqual(fx(s, 'recovery'), { energy: 20, morale: 2 });
  assert.deepEqual(fx(s, 'fundraise'), { tokens: 180, fans: 40, energy: -5 });
  assert.deepEqual(fx(s, 'film'), { tokens: -50 });
  s.assistant = 'development';
  assert.equal(fx(s, 'shooting').skill, 4);
  s.assistant = 'recovery';
  assert.equal(fx(s, 'recovery').energy, 28);
  s.assistant = 'culture';
  assert.deepEqual(fx(s, 'bond'), { energy: 6, morale: 11, chem: 11 });
  s.upgrades = ['film', 'facility'];
  assert.deepEqual(fx(s, 'film'), {});
  assert.equal(fx(s, 'defense').skill, 2.2);
});

test('the clinic and the film cost match what the engine does', () => {
  const s = game(),
    t0 = s.tokens,
    f0 = s.fans;
  E.talk(s, 'fundraise');
  assert.equal(s.tokens - t0, fx(game(), 'fundraise').tokens);
  assert.equal(s.fans - f0, fx(game(), 'fundraise').fans);
  const t1 = s.tokens;
  E.scout(s);
  assert.equal(s.tokens - t1, fx(game(), 'film').tokens);
});

test('a pick is blocked once it is done this week, or when the film is unaffordable', () => {
  const s = game();
  for (const k of PREP) assert.equal(prepBlock(s, k), null, k);
  s.tokens = 20;
  assert.deepEqual(prepBlock(s, 'film'), { key: 'office.needTokens', n: 30 });
  s.tokens = 500;
  E.scout(s);
  assert.deepEqual(prepBlock(s, 'film'), { key: 'prep.filmDone' });
  E.talk(s, 'fundraise');
  assert.deepEqual(prepBlock(s, 'fundraise'), { key: 'office.checkDone' });
});

test('filling a plan only adds to empty slots and never replaces a pick', () => {
  const s = game();
  assert.deepEqual(fillPlan(s, ['bond'], ['shooting', 'bond', 'defense', 'study']), [
    'bond',
    'shooting',
    'defense',
  ]);
  assert.deepEqual(fillPlan(s, ['bond', 'study', 'recovery'], ['shooting']), ['bond', 'study', 'recovery']);
  s.actions = 2;
  assert.deepEqual(fillPlan(s, [], ['shooting', 'defense', 'study']), ['shooting', 'defense']);
  s.tokens = 0;
  assert.deepEqual(fillPlan(s, [], ['film', 'study']), ['study'], 'a blocked pick is skipped');
  assert.deepEqual(fillPlan(s, [], ['nope', 'study']), ['study'], 'an unknown key is skipped');
  const mine = ['bond'];
  fillPlan(s, mine, ['study']);
  assert.deepEqual(mine, ['bond'], 'the plan passed in is not changed');
});

test('last week’s plan is what ran last week, in order', () => {
  const s = game();
  assert.deepEqual(lastWeekPlan(s), []);
  playWeek(s, ['film', 'shooting', 'fundraise']);
  assert.deepEqual(lastWeekPlan(s), ['film', 'shooting', 'fundraise']);
  playWeek(s, ['bond']);
  assert.deepEqual(lastWeekPlan(s), ['bond', 'recovery']);
});

test('the suggested plan answers the team’s needs first', () => {
  const s = game();
  const rot = s.players.filter(p => p.starter);
  assert.deepEqual(suggestedPlan(s).slice(0, 3), ['film', 'shooting', 'defense']);
  rot[0].energy = 30;
  assert.equal(suggestedPlan(s)[0], 'recovery');
  rot[0].energy = 90;
  rot[1].gpa = 2.1;
  assert.equal(suggestedPlan(s)[0], 'study');
  rot[1].gpa = 3;
  s.chemistry = 40;
  assert.ok(suggestedPlan(s).indexOf('bond') < suggestedPlan(s).indexOf('shooting'));
  assert.equal(new Set(suggestedPlan(s)).size, suggestedPlan(s).length, 'no key twice');
});

test('Prep’s purple button is Home’s next step: Run the week only when planning the week is that step', () => {
  const s = game();
  assert.equal(E.nextStep(s).id, 'break');
  assert.equal(prepPrimary(s), 'step', 'the preseason break comes first');
  s.deferPre = true;
  assert.equal(E.nextStep(s).id, 'practice');
  assert.equal(prepPrimary(s), 'run');
  playWeek(s, []);
  assert.equal(E.nextStep(s).id, 'press');
  assert.equal(prepPrimary(s), 'step', 'the press room is pending: Run the week is secondary');
  startPress(s);
  skipPress(s);
  assert.equal(E.nextStep(s).id, 'break');
  assert.equal(prepPrimary(s), 'step', 'the deferred preseason break comes next');
  E.endBreak(s);
  // The game can leave a starter hurt or worn out, whatever the schedule and its dice: fixing the lineup is then the
  // step (and the purple button), and with the best five picked planning the week is.
  if (E.lineupIssues(s).length) {
    assert.equal(E.nextStep(s).id, 'issues');
    assert.equal(prepPrimary(s), 'step', 'a starter who cannot play comes first');
    E.autoLineup(s);
  }
  assert.equal(E.nextStep(s).id, 'practice');
  assert.equal(prepPrimary(s), 'run');
  while (s.actions > 0) E.train(s, 'recovery');
  E.autoLineup(s);
  assert.equal(E.nextStep(s).id, 'tipoff');
  assert.equal(prepPrimary(s), 'game', 'no slot left: Go to the game');
});

test('Prep offers a secondary Go to the game only when its purple button leads somewhere else', () => {
  const s = game();
  assert.equal(prepPrimary(s), 'step', 'the break comes first');
  assert.equal(prepOffersGame(s), true, 'the break is purple, and the game waits as a secondary button');
  s.deferPre = true;
  assert.equal(prepPrimary(s), 'run');
  assert.equal(prepOffersGame(s), true, 'Run the week is purple, and the game waits');
  while (s.actions > 0) E.train(s, 'recovery');
  E.autoLineup(s);
  assert.equal(prepPrimary(s), 'game');
  assert.equal(prepOffersGame(s), false, 'Go to the game is the purple button itself');
  E.startMatch(s);
  assert.equal(E.nextStep(s).view, 'game');
  assert.equal(prepPrimary(s), 'step', 'the live game is the next step');
  assert.equal(prepOffersGame(s), false, 'the purple button already goes to the game: no second one');
});

const season = game;
test('a card goes to the first open day, or to the day it is dropped on; a full week refuses it', () => {
  assert.deepEqual(placeCard([null, null, null], 'shooting', 3), ['shooting', null, null]);
  assert.deepEqual(placeCard([null, null, null], 'shooting', 3, 2), [null, null, 'shooting']);
  assert.deepEqual(placeCard(['shooting', null, 'film'], 'bond', 3), ['shooting', 'bond', 'film']);
  assert.equal(placeCard(['a', 'b', 'c'], 'film', 3), null);
  assert.equal(placeCard([null, null, null], 'film', 0), null);
  assert.deepEqual(
    placeCard([null, null, null], 'film', 1),
    [null, null, 'film'],
    'days used this week come first',
  );
  const was = ['shooting', null, null],
    again = placeCard(was, 'shooting', 3);
  assert.deepEqual(again, was);
  assert.notEqual(again, was);
});
test('taking a card back leaves a gap, and the next card fills the first gap', () => {
  const gap = takeCard(['shooting', 'bond', 'film'], 'shooting');
  assert.deepEqual(gap, [null, 'bond', 'film']);
  assert.deepEqual(placeCard(gap, 'study', 3), ['study', 'bond', 'film']);
});
test('one-click weeks deal into the gaps only, by Prep\u2019s usual rules', () => {
  const s = season(),
    out = fillSlots(s, [null, 'bond', null], suggestedPlan(s));
  assert.equal(out[1], 'bond');
  assert.equal(new Set(out.filter(Boolean)).size, out.filter(Boolean).length);
  for (const k of out.filter(Boolean)) assert.equal(prepBlock(s, k), null);
});
test('after a run, cards still to play move into the days still open, and Run plays day order', () => {
  assert.deepEqual(reseat([null, 'bond', null], 1), [null, null, 'bond']);
  assert.deepEqual(slotsPlan([null, 'bond', 'film']), ['bond', 'film']);
});
