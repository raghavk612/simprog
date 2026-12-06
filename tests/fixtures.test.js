import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
import { SKILL_TREE } from '../src/skills.js';
import { buildSaves, firstSeed } from '../scripts/fixtures.mjs';

const root = new URL('..', import.meta.url).pathname;
const saves = buildSaves(root);

test('the browser checks get seven saves, and the game accepts every one as a season file', () => {
  assert.deepEqual(Object.keys(saves), ['pre', 'mid', 'live', 'finished', 'full', 'hurt', 'rich']);
  // as the page reads them: out of localStorage, through JSON
  for (const [name, s] of Object.entries(saves))
    assert.equal(E.validSave(JSON.parse(JSON.stringify(s))), true, `${name} is a valid save`);
});

test('the fixture seed search returns the first seed that qualifies, and throws when none does', () => {
  assert.equal(
    firstSeed('is even', seed => seed % 2 === 0 && seed, 7),
    8,
  );
  assert.throws(() => firstSeed('is never', () => false, 7, 5), /no seed from 7 to 11 is never/);
});

test('mid is a win, so the ticker and the table read 1–0', () => {
  assert.equal(saves.mid.wins, 1);
  assert.equal(saves.mid.losses, 0);
});

test('pre is the preseason with its break open, and mid is one game in', () => {
  const { pre, mid } = saves;
  assert.equal(pre.week, 0);
  assert.equal(E.breakDue(pre), 'pre');
  assert.equal(E.breakDue(mid), null);
  assert.equal(pre.players.filter(p => p.starter).length, 5);
  assert.equal(mid.week, 1);
  assert.equal(mid.results.length, 1);
  assert.equal(mid.match, null);
});

test('live is the second game, ten possessions in', () => {
  const { live, mid } = saves;
  assert.equal(live.week, mid.week);
  assert.equal(live.match.possession, 10);
  assert.equal(live.match.events.length, 10);
});

test('finished has played the whole schedule', () => {
  const { finished } = saves;
  assert.equal(finished.finished, true);
  assert.equal(finished.week, finished.schedule.length);
  assert.equal(finished.match, null);
});

test('full carries the most players a team may, with five starters still', () => {
  const { full, pre } = saves;
  assert.equal(full.players.length, E.ROSTER_MAX);
  assert.equal(new Set(full.players.map(p => p.id)).size, E.ROSTER_MAX);
  assert.equal(full.players.filter(p => p.starter).length, 5);
  assert.ok(pre.players.length < E.ROSTER_MAX, 'pre itself is not full');
});

test('hurt has one starter out for two games, so its lineup no longer stands', () => {
  const out = saves.hurt.players.filter(p => p.injury > 0);
  assert.equal(out.length, 1);
  assert.equal(out[0].injury, 2);
  assert.equal(out[0].starter, true);
  assert.throws(() => E.validateLineup(saves.hurt));
});

test('rich has 5,000 tokens and knows every move in the tree', () => {
  const { rich } = saves;
  assert.equal(rich.tokens, 5000);
  assert.deepEqual(
    [...rich.skills].sort(),
    Object.values(SKILL_TREE)
      .flat()
      .map(n => n.key)
      .sort(),
  );
});

test('each call builds its own saves, so a check that changes one changes no other', () => {
  const again = buildSaves(root);
  assert.notEqual(again.pre, saves.pre);
  assert.deepEqual(again, saves); // and the same seven, every time
  assert.notEqual(saves.hurt.players, saves.mid.players);
});
