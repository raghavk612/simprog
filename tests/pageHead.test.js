import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { NAV } from '../src/ui/nav.js';
import {
  headModel,
  headChips,
  headEnters,
  HERO_GROUPS,
  HERO_PAGES,
  readyFigures,
} from '../src/ui/pageHead.js';
import * as P from '../src/press.js';
import { boardModel } from '../src/ui/views/prepBoard.js';
import { tapeRows } from '../src/ui/views/gameday.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const season = () => {
  const s = E.createGame(data, 'Head', 'standard', 7);
  E.autoLineup(s);
  return s;
};
const routes = Object.values(NAV).flat();

test('every page but Home has the shared header', () => {
  const s = season();
  for (const v of routes) {
    const m = headModel(v, s);
    if (v === 'home') assert.equal(m, null, 'Home keeps the gym');
    else assert.ok(m, v);
  }
  assert.equal(headModel('landing', s), null);
  assert.ok(
    headModel('game', s),
    'Game day before tip-off (the live game and replays hide it, body.live-match)',
  );
});

test("a group's render stands on one page of the group, never on every page of a section", () => {
  const s = season();
  const shown = Object.entries(NAV).map(([g, pages]) => {
    const withHero = pages.filter(v => v !== 'home' && headModel(v, s).hero);
    assert.equal(withHero.length, 1, `${g}: ${withHero}`);
    assert.equal(headModel(withHero[0], s).hero, `hero-${g}`);
    assert.equal(HERO_PAGES[withHero[0]], g, 'the page is the one HERO_PAGES names for its group');
    return withHero[0];
  });
  assert.deepEqual(shown.sort(), Object.keys(HERO_PAGES).sort());
  // the Bracket's pedestal and the Journal's trophy are gone; the rooms (Locker room, Staff) have their own scene
  for (const v of ['season', 'bracket', 'data', 'lockers', 'staff', 'gear', 'game'])
    assert.equal(headModel(v, s).hero, '', v);
  assert.equal(
    'ghost' in headModel('season', s),
    false,
    'no ghost word: the title is the page\u2019s name, once',
  );
  assert.deepEqual(HERO_GROUPS, ['week', 'team', 'season', 'shop']);
  for (const g of HERO_GROUPS)
    for (const f of [`${g}.avif`, `${g}.webp`, `${g}@2x.avif`, `${g}@2x.webp`])
      assert.ok(fs.existsSync(new URL(`../public/images/ui/hero-${f}`, import.meta.url)), f);
});

test("Prep's chip is the opponent's strength the game model uses: never a scorebug number, nor the energy its board's meter shows", () => {
  const s = season();
  const chips = headChips('practice', s),
    M = E.modelSnapshot(s);
  assert.deepEqual(
    chips.map(c => [c.id, c.label]),
    [['opp', 'head.opp']],
    'the board says the rotation’s energy (before and after), so the header does not say it again',
  );
  assert.equal(chips[0].value, Math.round(M.rating));
  assert.ok(chips.length <= 3);
  for (const v of routes)
    for (const c of headChips(v, s))
      assert.ok(!['record', 'wins', 'losses', 'tokens', 'slots', 'game'].includes(c.id), `${v}: ${c.id}`);
  assert.deepEqual(headChips('roster', s), [], 'other pages have none for now');
  s.finished = true;
  assert.deepEqual(headChips('practice', s), [], 'no opponent once the season is over');
});

test("the rotation's energy is the game model's: the bench does not count, and it is read live", () => {
  const s = season(),
    before = readyFigures(s).energy;
  assert.equal(
    before,
    Math.round(E.modelSnapshot(s).energy),
    "the figure Game day's rotation energy comes from",
  );
  // tiring a player outside the rotation leaves it alone
  const bench = s.players.find(p => !(p.minutes > 0));
  bench.energy = 0;
  assert.equal(readyFigures(s).energy, before, 'bench energy is not in it');
  const five = s.players.find(p => p.minutes > 0);
  five.energy -= 40;
  assert.equal(readyFigures(s).energy, Math.round(E.modelSnapshot(s).energy), 'read live');
  assert.ok(readyFigures(s).energy < before);
});

test("after a press-room answer that changes the next game's energy, Prep's meter and Game day's row say the same", () => {
  const s = season();
  E.endBreak(s);
  E.startMatch(s);
  while (s.match) E.possession(s);
  s.pendingEvent = null;
  P.startPress(s);
  s.press.questions = [{ id: 'tired', answer: null }];
  P.answerPress(s, 0, 'rest'); // energy +4 for the next game
  assert.equal(s.nextMods.energy, 4, 'a next-game energy modifier is pending');
  const meter = boardModel(s, [null, null, null]).energy.now,
    row = readyFigures(s);
  assert.equal(row.energy, meter, "Game day's Rotation energy row is the energy Prep's board starts from");
  assert.equal(row.energy, Math.round(E.modelSnapshot(s).energy));
  assert.equal(row.morale, Math.round(E.modelSnapshot(s).morale), 'morale from the same model');
  assert.notEqual(
    row.energy,
    E.tipoffPreview(s).energy,
    'the preview leaves the modifier out; the row does not',
  );
  // Game day's tape (views/gameday.js tapeRows) draws its rows from the same figures, not from the preview
  const tape = Object.fromEntries(tapeRows(s).map(r => [r.id, r.value]));
  assert.equal(tape.energy, meter);
  assert.equal(tape.morale, row.morale);
});

test('the header enters only when the view changes, never on the way to play or under reduced motion', () => {
  const tab = { from: 'roster', to: 'standings' };
  assert.equal(headEnters(tab), true, 'a tab click to another page');
  assert.equal(headEnters({ from: 'standings', to: 'standings' }), false, 're-render of the same page');
  assert.equal(headEnters({ ...tab, reduced: true }), false, 'reduced motion');
  assert.equal(headEnters({ ...tab, way: true }), false, 'the purple way forward (Continue, the next step)');
  assert.equal(headEnters({ from: 'practice', to: 'game' }), false, 'Game day: Tip off is on it');
  assert.equal(headEnters({ from: 'landing', to: 'practice' }), false, 'Continue from the title');
  assert.equal(headEnters({ from: null, to: 'practice' }), false, 'first paint');
  assert.equal(headEnters({ from: 'roster', to: 'home' }), false, 'Home has no header');
  assert.equal(headEnters({ from: 'home', to: 'practice' }), true);
});
