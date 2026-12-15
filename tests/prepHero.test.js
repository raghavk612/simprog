// Prep's one hero plate (src/prepPlan.js prepHero): Run the week when it can, otherwise the week's actual next step.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { prepHero } from '../src/prepPlan.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const week = () => {
  const s = E.createGame(data, 'Hero', 'standard', 7);
  E.autoLineup(s);
  E.endBreak(s);
  return s;
};

test('planning is the next step and nothing is placed: Run the week, off, with Go to the game beside it', () => {
  assert.deepEqual(prepHero(week(), 0), { kind: 'run', disabled: true, more: ['game'] });
});
test('a session is placed: Run the week can be pressed', () => {
  assert.deepEqual(prepHero(week(), 2), { kind: 'run', disabled: false, more: ['game'] });
});
test('another step comes first and nothing is placed: that step is the hero', () => {
  const s = week();
  s.results.push({ opponent: 'Bothell', home: 50, away: 40 }); // the press room waits
  assert.equal(E.nextStep(s).id, 'press');
  assert.deepEqual(prepHero(s, 0), { kind: 'step', disabled: false, more: ['game'] });
});
test('another step comes first but a session is placed: Run the week leads, and the step waits beside it', () => {
  const s = week();
  s.results.push({ opponent: 'Bothell', home: 50, away: 40 });
  assert.deepEqual(prepHero(s, 1), { kind: 'run', disabled: false, more: ['step', 'game'] });
});
test('no prep day left: Go to the game is the hero, once', () => {
  const s = week();
  s.actions = 0;
  assert.deepEqual(prepHero(s, 0), { kind: 'game', disabled: false, more: [] });
  assert.deepEqual(
    prepHero(s, 2),
    { kind: 'game', disabled: false, more: [] },
    'cards cannot run with no day',
  );
});
test('a live game or a finished season: the next step leads and nothing runs', () => {
  const s = week();
  s.match = { possession: 3 };
  assert.deepEqual(prepHero(s, 2), { kind: 'step', disabled: false, more: [] });
  const done = week();
  done.finished = true;
  assert.equal(prepHero(done, 1).kind, 'step');
});
