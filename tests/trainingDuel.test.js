import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { PREP, fillPlan, lastWeekPlan, planEffects } from '../src/prepPlan.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const week = () => {
  const s = E.createGame(data, '1v1 training', 'standard', 19);
  E.endBreak(s);
  for (const p of s.players) Object.assign(p, { skill: 50, energy: 80, morale: 60, gpa: 3.4 });
  return s;
};

test('1v1 can be planned once, and a completed session applies the advertised training effects', () => {
  const s = week(),
    before = structuredClone(s),
    preview = Object.fromEntries(planEffects(s, 'duel').map(effect => [effect.k, effect.v]));
  assert.equal(PREP.at(-1), 'duel', 'existing number-key assignments stay in place');
  assert.deepEqual(fillPlan(s, [], ['duel', 'duel', 'recovery']), ['duel', 'recovery']);
  E.train(s, 'duel');
  assert.equal(s.actions, before.actions - 1, 'one completed session uses one day');
  assert.equal(s.tokens, before.tokens, 'skill training costs no tokens');
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[i],
      old = before.players[i];
    assert.ok(Math.abs(p.skill - old.skill - preview.skill) < 0.051);
    assert.equal(p.energy - old.energy, preview.energy);
    assert.equal(p.morale - old.morale, preview.morale);
    assert.ok(Math.abs(p.gpa - old.gpa - preview.gpa) < 0.0051, 'GPA preview rounds to two decimals');
  }
  assert.equal(s.chemistry, before.chemistry, '1v1 does not award an unlisted chemistry gain');
  assert.equal(s.log[0].k, 'train');
  assert.equal(s.log[0].p.plan, 'duel');
  const restored = JSON.parse(JSON.stringify(s));
  assert.ok(E.validSave(restored), 'a save containing the new session remains loadable');
  restored.week++;
  assert.deepEqual(lastWeekPlan(restored), ['duel'], 'Repeat last week retains the session after a reload');
});

test('a perfect 1v1 session receives the normal perfect-drill bonus without extra days or tokens', () => {
  const regular = week(),
    perfect = structuredClone(regular);
  E.train(regular, 'duel');
  E.train(perfect, 'duel', 'all', { perfect: true });
  assert.equal(perfect.actions, regular.actions);
  assert.equal(perfect.tokens, regular.tokens);
  assert.equal(perfect.log[0].p.perfect, true);
  for (let i = 0; i < regular.players.length; i++) {
    assert.ok(perfect.players[i].skill > regular.players[i].skill);
    assert.ok(perfect.players[i].morale > regular.players[i].morale);
    assert.equal(perfect.players[i].energy, regular.players[i].energy);
  }
});
