// The game plan picked before tip-off: a validated tactic and pace that become the match's starting ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { COUNTER } from '../src/engine.js';
import { startingPlan, planCards, DEFAULT_PLAN } from '../src/ui/views/gameday.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const week = () => {
  const s = E.createGame(data, 'Plan', 'standard', 7);
  E.autoLineup(s);
  E.endBreak(s);
  return s;
};

test('Balanced and Steady by default; anything unknown falls back to them', () => {
  assert.deepEqual(startingPlan({}), { tactic: 'balanced', pace: 'steady' });
  assert.deepEqual(startingPlan({ tactic: 'zone', pace: 'fast' }), { tactic: 'zone', pace: 'fast' });
  assert.deepEqual(startingPlan({ tactic: 'x', pace: 7 }), { tactic: 'balanced', pace: 'steady' });
});
test('only the counter to a scouted style carries the badge', () => {
  const s = week(),
    style = E.opponent(s).style;
  s.scouted = false;
  assert.ok(planCards(s, DEFAULT_PLAN).tactics.every(c => !c.counter));
  s.scouted = true;
  assert.deepEqual(
    planCards(s, DEFAULT_PLAN)
      .tactics.filter(c => c.counter)
      .map(c => c.key),
    [COUNTER[style]],
  );
});
test('the picked plan is the match’s starting tactic and pace, the fields the sideline sets', () => {
  const s = week();
  E.startMatch(s);
  Object.assign(s.match, startingPlan({ tactic: 'pressure', pace: 'fast' }));
  E.possession(s);
  assert.deepEqual([s.match.tactic, s.match.pace], ['pressure', 'fast']);
});
