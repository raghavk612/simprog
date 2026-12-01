// The court model: where the starting five stand, the bench, the flip order and the starting-five rating.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { courtOrder, flipOrder, lineupRating, swapStarter } from '../src/ui/views/court.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const season = () => {
  const s = E.createGame(data, 'Court', 'standard', 7);
  E.autoLineup(s);
  return s;
};
const fullRoster = () => {
  const s = season();
  for (let i = s.players.length; i < 15; i++) E.addWalkOn(s, `Walk On ${i}`, 50 + i);
  return s;
};

test('forwards stand at the ends of the arc and the best of the rest in the middle', () => {
  const { starters } = courtOrder(season());
  const pos = p => E.bio(p).position;
  if (starters.filter(p => pos(p) === 'Forward').length >= 2)
    assert.deepEqual([pos(starters[0]), pos(starters[4])], ['Forward', 'Forward']);
  const rest = starters.filter((p, i) => ![0, 4].includes(i));
  assert.ok(E.ratings(starters[2]).ovr >= Math.max(...rest.map(p => E.ratings(p).ovr)));
});
test('the bench is everyone else, best first, ten at most', () => {
  const { bench } = courtOrder(fullRoster());
  assert.equal(bench.length, 10);
  assert.deepEqual(
    bench.map(p => E.ratings(p).ovr),
    [...bench.map(p => E.ratings(p).ovr)].sort((a, b) => b - a),
  );
});
test('profiles flip through the court, then the bench', () => {
  const s = season(),
    { starters, bench } = courtOrder(s);
  assert.deepEqual(
    flipOrder(s),
    [...starters, ...bench].map(p => p.id),
  );
});
test('the starting-five rating says Best for the best five, else how far below', () => {
  const s = season();
  assert.equal(lineupRating(s).best, true);
  const top = s.players.filter(p => p.starter).sort((a, b) => E.ratings(b).ovr - E.ratings(a).ovr)[0];
  const sub = s.players
    .filter(p => !p.starter && E.eligible(p))
    .sort((a, b) => E.ratings(a).ovr - E.ratings(b).ovr)[0];
  swapStarter(s, top.id, sub.id);
  const r = lineupRating(s);
  assert.equal(r.best, false);
  assert.ok(r.gap > 0);
});
test('a swap keeps 160 minutes, and none happens during a live game', () => {
  const s = season();
  E.endBreak(s);
  const out = s.players.find(p => p.starter),
    inn = s.players.find(p => !p.starter && p.minutes === 0 && E.eligible(p));
  swapStarter(s, out.id, inn.id);
  assert.equal(E.validateLineup(s), true);
  E.startMatch(s);
  assert.throws(() => swapStarter(s, inn.id, out.id), /Finish the current game first/);
});
