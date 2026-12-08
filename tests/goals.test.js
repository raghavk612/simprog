// The athletic director's season goals (src/goals.js): the pick (by level, seeded, stable for a save), each goal's
// progress and status, the tokens a break pays, saves from before the goals, and the markup (views/goals.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import {
  GOAL_IDS,
  GOAL_POOL,
  GOAL_TOKENS,
  pickGoals,
  seasonGoals,
  goalBudget,
  goalStanding,
  ensureGoals,
  validGoals,
} from '../src/goals.js';
import { gameStakes, RIVAL } from '../src/stakes.js';
import { logText } from '../src/narrative.js';
import { goalsCardHtml, breakGoalsHtml, goalsListHtml, goalsCount } from '../src/ui/views/goals.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const LEVELS = { c: 'rookie', jv: 'standard', varsity: 'elite' };
const season = (level, seed = 7) => E.createGame(data, 'Goals', LEVELS[level], seed);
// A save with these three goals, whatever its seed picked.
const withGoals = (s, ids) => {
  s.goals = ids.map(id => ({ id, target: goalStanding(s, id).target }));
  return s;
};
const goal = (s, id) => seasonGoals(s).find(g => g.id === id);
const rivalWeeks = s => s.schedule.flatMap((_, i) => (gameStakes(s, i).tags.includes('rivalry') ? [i] : []));
// The first n results, won as `won(i)` says, each at its own week.
const play = (s, n, won = () => true) => {
  s.results = Array.from({ length: n }, (_, i) => ({
    week: i,
    won: won(i),
    opponent: s.schedule[i].opponent,
  }));
  s.week = n;
  s.wins = s.results.filter(r => r.won).length;
  s.losses = n - s.wins;
  return s;
};

for (const level of Object.keys(LEVELS)) {
  test(`${level}: three different goals from the level's pool, the same for a save every time`, () => {
    const seen = new Set();
    for (let seed = 1; seed <= 40; seed++) {
      const s = season(level, seed),
        pool = GOAL_POOL[level],
        ids = s.goals.map(g => g.id);
      assert.equal(ids.length, 3);
      assert.equal(new Set(ids).size, 3);
      assert.ok(validGoals(s.goals));
      assert.ok(E.validSave(s));
      if (pool.base.length) assert.ok(pool.base.includes(ids[0]), 'the first goal is the level’s base goal');
      assert.ok(ids.slice(pool.base.length ? 1 : 0).every(id => pool.stretch.includes(id)));
      // seeded: the same seed again, and the same save after its seed has moved on
      assert.deepEqual(season(level, seed).goals, s.goals);
      s.seed = 12345;
      E.train(s, 'shooting');
      assert.deepEqual(pickGoals(s), s.goals);
      seen.add(ids.join());
    }
    assert.ok(seen.size >= 3, `seeds pick different goals (${seen.size} sets)`);
  });

  test(`${level}: each goal's target`, () => {
    const s = season(level),
      P = E.seasonPlan(s),
      pool = GOAL_POOL[level];
    assert.equal(goalStanding(s, 'run').target, P.need);
    assert.equal(goalStanding(s, 'wins').target, pool.wins);
    assert.ok(
      pool.wins > P.need && pool.wins <= P.cut,
      'more wins than the gate, no more than the regular season',
    );
    assert.equal(goalStanding(s, 'rival').target, pool.rival);
    assert.ok(rivalWeeks(s).length >= pool.rival);
    assert.equal(goalStanding(s, 'gpa').target, 3);
    assert.equal(goalStanding(s, 'develop').target, 8);
    assert.equal(goalStanding(s, 'chem').target, 70);
  });
}

test('the pool: every goal is one the brief names, and run and chem only as the C Team’s base goal', () => {
  for (const pool of Object.values(GOAL_POOL))
    assert.ok([...pool.base, ...pool.stretch].every(id => GOAL_IDS.includes(id)));
  assert.deepEqual(GOAL_POOL.c.base, ['run', 'chem']);
  assert.deepEqual(GOAL_POOL.jv.base, []);
  assert.deepEqual(GOAL_POOL.varsity.base, []);
});

test('wins and the run: regular-season wins only; met for good; missed once out of reach', () => {
  const s = withGoals(season('jv'), ['wins', 'run', 'gpa']),
    P = E.seasonPlan(s);
  assert.equal(goal(s, 'wins').status, 'open');
  play(s, 10, i => i < 10);
  assert.equal(goal(s, 'wins').progress, 10);
  assert.equal(goal(s, 'wins').status, 'met');
  assert.equal(goal(s, 'run').status, 'met');
  // run games never count toward the regular season's wins
  const r = withGoals(season('jv'), ['wins', 'run', 'gpa']);
  play(r, P.cut + 2, i => i >= 5);
  assert.equal(goal(r, 'wins').progress, P.cut - 5);
  // out of reach before the season ends: 3 wins, 3 games left, 10 needed
  const m = withGoals(season('jv'), ['wins', 'run', 'gpa']);
  play(m, P.cut - 3, i => i < 3);
  assert.equal(goal(m, 'wins').status, 'missed');
  assert.equal(goal(m, 'run').status, 'open', '3 wins and 3 to play still reaches 6');
});

test('the rival: wins against Juanita in the rivalry games; a sweep needs both', () => {
  const s = withGoals(season('varsity'), ['rival', 'wins', 'gpa']),
    [first, second] = rivalWeeks(s);
  assert.equal(s.schedule[first].opponent, RIVAL);
  assert.equal(goal(s, 'rival').key, 'goals.g.sweep');
  play(s, first + 1, i => i === first);
  assert.equal(goal(s, 'rival').progress, 1);
  assert.equal(goal(s, 'rival').status, 'open');
  play(s, second + 1, i => i === first || i === second);
  assert.equal(goal(s, 'rival').status, 'met');
  // lost the first, the season ended before the second
  const l = withGoals(season('varsity'), ['rival', 'wins', 'gpa']);
  play(l, first + 1, () => false);
  assert.equal(goal(l, 'rival').status, 'missed', 'a sweep is out of reach after a loss');
  const c = withGoals(season('c'), ['chem', 'rival', 'gpa']);
  assert.equal(goal(c, 'rival').key, 'goals.g.rival');
  play(c, rivalWeeks(c)[0] + 1, () => false);
  assert.equal(goal(c, 'rival').status, 'open', 'one more game against Juanita');
  c.finished = true;
  assert.equal(goal(c, 'rival').status, 'missed');
});

test('GPA, chemistry and development hold while met and are settled when the season ends', () => {
  const s = withGoals(season('c'), ['chem', 'gpa', 'develop']);
  for (const p of s.players) p.gpa = 3;
  assert.equal(goal(s, 'gpa').status, 'holding');
  for (const p of s.players) p.gpa = 2.999;
  assert.equal(goal(s, 'gpa').progress, 2.99, 'shown as it stands, never rounded up to the target');
  assert.equal(goal(s, 'gpa').status, 'open');
  s.chemistry = 70;
  assert.equal(goal(s, 'chem').status, 'holding');
  s.chemistry = 69.6;
  assert.equal(goal(s, 'chem').progress, 69);
  assert.equal(goal(s, 'chem').done, false);
  // develop: one player's gain over the team's average gain
  for (const p of s.players) p.skill = p.skill0 + 5;
  assert.equal(goal(s, 'develop').progress, 0, 'the whole team gaining the same is no standout');
  const star = s.players[3];
  star.skill = star.skill0 + 5 + 8 * (s.players.length / (s.players.length - 1));
  assert.equal(goal(s, 'develop').who, star.name);
  assert.equal(goal(s, 'develop').progress, 8);
  assert.equal(goal(s, 'develop').status, 'holding');
  s.finished = true;
  assert.equal(goal(s, 'develop').status, 'met');
  assert.equal(goal(s, 'gpa').status, 'missed');
  assert.equal(goal(s, 'chem').status, 'missed');
});

test('the budget: 40 tokens per goal met, paid once as each break ends, at the Done button or at tip-off', () => {
  const s = withGoals(season('jv'), ['gpa', 'wins', 'develop']);
  for (const p of s.players) p.gpa = 3.2;
  assert.equal(goalBudget(s), GOAL_TOKENS);
  assert.equal(E.breakDue(s), 'pre');
  const before = s.tokens;
  assert.equal(E.endBreak(s), 'pre');
  assert.equal(s.tokens, before + 40);
  assert.equal(s.log[0].k, 'goalPay');
  assert.deepEqual(s.log[0].p, { n: 1, total: 3, tokens: 40 });
  assert.equal(logText(s.log[0]), 'Athletic director: +40 tokens, 1 of 3 season goals met.');
  assert.equal(E.endBreak(s), null, 'the break is over');
  assert.equal(s.tokens, before + 40, 'and paid only once');

  // midseason: three goals met, and the break left by tipping off
  const m = withGoals(season('jv'), ['gpa', 'wins', 'develop']);
  m.breaksDone = ['pre'];
  play(m, E.breakWeeks(m).mid);
  for (const p of m.players) p.gpa = 3.2;
  m.players[0].skill = m.players[0].skill0 + 20;
  m.goals.find(g => g.id === 'wins').target = 3;
  assert.equal(E.breakDue(m), 'mid');
  assert.equal(goalBudget(m), 120);
  const t0 = m.tokens;
  E.autoLineup(m);
  E.startMatch(m);
  assert.equal(m.tokens, t0 + 120);
  assert.ok(m.breaksDone.includes('mid'));

  // nothing met: nothing paid, no line in the trail
  const z = withGoals(season('jv'), ['wins', 'rival', 'develop']),
    lines = z.log.length,
    tz = z.tokens;
  E.endBreak(z);
  assert.equal(z.tokens, tz);
  assert.equal(z.log.length, lines);
});

test('a save from before the goals loads, gets its three, and nothing else changes', () => {
  const s = season('varsity', 99);
  E.autoLineup(s);
  E.endBreak(s);
  E.train(s, 'shooting');
  const old = structuredClone(s);
  delete old.goals;
  assert.ok(E.validSave(old), 'an old save is still valid');
  assert.deepEqual(
    seasonGoals(old).map(g => g.id),
    s.goals.map(g => g.id),
    'read without changing it',
  );
  assert.equal(old.goals, undefined);
  const json = JSON.stringify(old),
    loaded = ensureGoals(JSON.parse(json));
  assert.deepEqual(loaded.goals, s.goals, 'the goals its seed gives');
  delete loaded.goals;
  assert.equal(JSON.stringify(loaded), json, 'nothing else changed');
  // no first seed either: still the same three every time it loads
  const older = structuredClone(old);
  delete older.seed0;
  assert.ok(E.validSave(older));
  assert.deepEqual(ensureGoals(structuredClone(older)).goals, ensureGoals(structuredClone(older)).goals);
  assert.ok(validGoals(ensureGoals(older).goals));
  // a save with goals keeps them
  const kept = structuredClone(s);
  kept.goals = [
    { id: 'gpa', target: 3 },
    { id: 'rival', target: 1 },
    { id: 'chem', target: 70 },
  ];
  assert.deepEqual(
    ensureGoals(kept).goals.map(g => g.id),
    ['gpa', 'rival', 'chem'],
  );
  // the page's two ways in (store.js) both give an old save its goals
  const store = fs.readFileSync(new URL('../src/ui/store.js', import.meta.url), 'utf8');
  assert.match(store, /state = ensureGoals\(s\)/);
  assert.match(store, /export function setState\(value\) \{\s*state = ensureGoals\(value\);/);
});

test('hostile goals are refused', () => {
  const s = season('jv');
  const bad = [
    [],
    [{ id: 'gpa', target: 3 }],
    [...s.goals, { id: 'chem', target: 70 }],
    [s.goals[0], s.goals[0], s.goals[1]],
    [{ id: 'grades', target: 3 }, s.goals[1], s.goals[2]],
    [{ id: 'gpa', target: '3' }, s.goals[1], s.goals[2]],
    [{ id: 'gpa', target: 1e9 }, s.goals[1], s.goals[2]],
    [{ id: 'gpa', target: 3, html: '<b>' }, s.goals[1], s.goals[2]],
    [null, s.goals[1], s.goals[2]],
    'gpa',
    null,
  ];
  for (const goals of bad) {
    const h = structuredClone(s);
    h.goals = goals;
    assert.equal(E.validSave(h), false, JSON.stringify(goals));
  }
});

test('the markup: the Season page card, a break’s foot and the report card’s list', () => {
  const s = withGoals(season('jv'), ['wins', 'gpa', 'develop']);
  for (const p of s.players) p.gpa = 3.1;
  const card = goalsCardHtml(s);
  assert.match(card, /<h2 id="goals-h">Season goals<\/h2>/);
  assert.match(card, /Win 10 regular-season games/);
  assert.match(card, /Team GPA of 3\.0 or higher/);
  assert.match(card, /GPA 3\.10/);
  assert.match(card, /On track/);
  assert.match(card, /No one ahead yet/);
  assert.equal((card.match(/<li class="goal /g) || []).length, 3);
  const foot = breakGoalsHtml(s);
  assert.match(foot, /1 of 3 met: \+40 tokens when this break ends\./);
  for (const p of s.players) p.gpa = 2.5;
  assert.match(breakGoalsHtml(s), /0 of 3 met\. Each goal met pays 40 tokens when a break ends\./);
  // a name from the save is escaped
  s.players[0].name = '<img src=x>';
  s.players[0].skill = s.players[0].skill0 + 12;
  assert.match(goalsCardHtml(s), /&lt;img src=x&gt; leads, \+/);
  assert.doesNotMatch(goalsCardHtml(s), /<img/);
  // the report card: a finished season says Met or Missed for each
  s.finished = true;
  const list = goalsListHtml(seasonGoals(s));
  assert.doesNotMatch(list, /On track|Not yet/);
  assert.match(list, /Missed/);
  assert.match(list, /Met/);
  assert.equal(goalsCount(s), 'Season goals met: 1 of 3');
});
