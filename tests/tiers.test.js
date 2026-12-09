import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { TIERS, RATING_BANDS, GLOW_PLAYS, tierOf, ratingBand, weekTrend, glowStep } from '../src/tiers.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const season = () => {
  const s = E.createGame(data, 'Tiers', 'standard', 7);
  E.autoLineup(s);
  E.endBreak(s);
  return s;
};
// The skill that gives `p` the overall `ovr` (ratings rise with skill, a point or so at a time).
const withOvr = (p, ovr) => {
  const q = { ...p };
  for (let k = 0; k < 200 && E.ratings(q).ovr !== ovr; k++) q.skill += E.ratings(q).ovr < ovr ? 0.5 : -0.5;
  assert.equal(E.ratings(q).ovr, ovr);
  return q;
};
const playWeek = s => {
  E.startMatch(s);
  while (s.match) E.possession(s);
};

test('the tiers are one table: Bronze under 65, Silver 65–71, Gold 72–77, Elite 78–83, Legend from 84', () => {
  assert.deepEqual(
    TIERS.map(t => [t.key, t.min]),
    [
      ['legend', 84],
      ['elite', 78],
      ['gold', 72],
      ['silver', 65],
      ['bronze', 0],
    ],
  );
  const at = { 35: 'bronze', 64: 'bronze', 65: 'silver', 71: 'silver', 72: 'gold', 77: 'gold' };
  Object.assign(at, { 78: 'elite', 83: 'elite', 84: 'legend', 99: 'legend' });
  for (const [ovr, key] of Object.entries(at)) assert.equal(tierOf(+ovr), key, ovr);
});
test('every overall from 0 to 100 has exactly one tier, and the tiers never go down as it rises', () => {
  const rank = key => TIERS.length - TIERS.findIndex(t => t.key === key);
  let last = 0;
  for (let ovr = 0; ovr <= 100; ovr++) {
    const r = rank(tierOf(ovr));
    assert.ok(r >= last, String(ovr));
    last = r;
  }
  assert.equal(last, TIERS.length);
});
test('a value that is no number is the lowest tier and the lowest band, never a throw', () => {
  for (const v of [undefined, null, NaN, 'x', -5]) {
    assert.equal(tierOf(v), 'bronze');
    assert.equal(ratingBand(v), 'low');
  }
});
test('a single rating is red under 60, amber from 60 to 74 and green from 75', () => {
  assert.deepEqual(
    RATING_BANDS.map(b => [b.key, b.min]),
    [
      ['high', 75],
      ['mid', 60],
      ['low', 0],
    ],
  );
  assert.deepEqual([0, 59, 60, 74, 75, 99].map(ratingBand), ['low', 'low', 'mid', 'mid', 'high', 'high']);
});

test('the weekly trend is nothing until a game is on record', () => {
  const s = season(),
    p = s.players[0];
  assert.equal(weekTrend(p), null, 'a new season');
  assert.equal(weekTrend({ ...p, hist: undefined, skill0: undefined }), null, 'an old save with no history');
  assert.equal(weekTrend({ ...p, hist: 'x', form: 3 }), null, 'a history that is no list');
  assert.equal(
    weekTrend({ ...p, hist: [p.skill], skill0: undefined }),
    null,
    'one game and no start to compare with',
  );
});
test('the weekly trend is the overall now less the overall last week started on, from the save’s own history', () => {
  const s = season(),
    ovrs = () => new Map(s.players.map(p => [p.id, E.ratings(p).ovr])),
    start1 = ovrs();
  const trends = (from, when) => {
    for (const p of s.players)
      assert.equal(weekTrend(p), E.ratings(p).ovr - from.get(p.id), `${p.name} ${when}`);
  };
  E.train(s, 'shooting');
  E.train(s, 'shooting');
  assert.ok(
    s.players.every(p => weekTrend(p) === null),
    'nothing before the first game',
  );
  playWeek(s); // week 1 is on record: its gain shows as week 2 opens
  trends(start1, 'as week 2 opens');
  assert.ok(
    s.players.some(p => weekTrend(p) > 0),
    'two shooting sessions lift someone’s overall',
  );
  const start2 = ovrs();
  s.pendingEvent = null;
  E.train(s, 'shooting'); // this week's work so far adds to last week's
  trends(start1, 'during week 2');
  playWeek(s);
  trends(start2, 'as week 3 opens');
  s.pendingEvent = null;
  playWeek(s); // a whole week with no practice
  for (const p of s.players) assert.equal(weekTrend(p), 0, `${p.name} after a flat week`);
});
test('the weekly trend falls when the overall does, and reads the last two entries only', () => {
  const s = season(),
    p = withOvr(s.players[0], 80),
    was = withOvr(p, 83).skill;
  assert.equal(weekTrend({ ...p, hist: [10, 99, was, p.skill] }), -3);
  assert.equal(weekTrend({ ...p, hist: [was, NaN, p.skill] }), -3, 'an entry that is no number is skipped');
});

test('a Legend’s glow plays as his card appears, and at most GLOW_PLAYS times a visit', () => {
  assert.equal(GLOW_PLAYS, 3);
  let step = glowStep(null, 'roster', [4, 9]);
  assert.deepEqual(step.ids, [4, 9], 'the arrival');
  step = glowStep(step.memo, 'roster', [4, 9]);
  assert.deepEqual(step.ids, [], 'a redraw of the same cards is no appearance');
  step = glowStep(step.memo, 'roster', [9]);
  assert.deepEqual(step.ids, []);
  step = glowStep(step.memo, 'roster', [4, 9]);
  assert.deepEqual(step.ids, [4], 'a card that went and came back appears again');
  for (let i = 0; i < 5; i++) {
    step = glowStep(step.memo, 'roster', []);
    step = glowStep(step.memo, 'roster', [4]);
  }
  assert.equal(step.memo.plays.get(4), GLOW_PLAYS, 'never more than the cap');
  assert.deepEqual(step.ids, []);
  step = glowStep(step.memo, 'lockers', [4]);
  assert.deepEqual(step.ids, [4], 'another page is another visit');
  assert.equal(step.memo.plays.get(4), 1);
});
test('glowStep changes nothing it was given', () => {
  const first = glowStep(null, 'roster', [1]),
    plays = new Map(first.memo.plays),
    shown = new Set(first.memo.shown);
  glowStep(first.memo, 'roster', []);
  glowStep(first.memo, 'roster', [1, 2]);
  assert.deepEqual(first.memo.plays, plays);
  assert.deepEqual(first.memo.shown, shown);
});
