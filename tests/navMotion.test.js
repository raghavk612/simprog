import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import {
  tabMorphs,
  screenMoves,
  scoreValues,
  scoreFlash,
  nextGlints,
  NAV_BUTTONS,
} from '../src/ui/navMotion.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const season = () => {
  const s = E.createGame(data, 'Flash', 'standard', 7);
  E.autoLineup(s);
  return s;
};

// A nav click from Journal to Bracket, in a browser with View Transitions and motion on.
const click = { nav: true, from: 'season', to: 'bracket', supported: true, reduced: false };

test('the open tab morphs only when a nav button is clicked', () => {
  assert.equal(tabMorphs(click), true);
  assert.equal(tabMorphs({ ...click, from: 'bracket', to: 'recruit' }), true, 'to another group');
  assert.equal(
    tabMorphs({ ...click, nav: false }),
    false,
    'any other button that opens a page (rail links, the break foot)',
  );
  assert.equal(tabMorphs({ ...click, to: 'season' }), false, 'the tab that is already open: nothing moves');
});

test('Game day morphs like every other tab, going to it and from it', () => {
  assert.equal(tabMorphs({ ...click, to: 'game' }), true, 'the tab, from Journal');
  assert.equal(tabMorphs({ ...click, from: 'home', to: 'game' }), true, 'from its own group');
  assert.equal(tabMorphs({ ...click, from: 'game', to: 'home' }), true, 'away from it');
  assert.equal(tabMorphs({ ...click, to: 'game', reduced: true }), false, 'reduced motion still skips it');
  assert.equal(
    tabMorphs({ ...click, to: 'game', nav: false }),
    false,
    'the purple way forward still does not morph',
  );
});

test('no morph on the way to play: Continue from the title, the purple way forward, Tip off', () => {
  assert.equal(tabMorphs({ ...click, from: 'landing', to: 'home' }), false, 'Continue');
  assert.equal(tabMorphs({ ...click, from: null, to: 'home' }), false, 'the first paint');
  assert.equal(
    tabMorphs({ ...click, nav: false, from: 'game', to: 'game' }),
    false,
    'Tip off redraws Game day',
  );
});

test('no morph under reduced motion or where the browser has no View Transitions', () => {
  assert.equal(tabMorphs({ ...click, reduced: true }), false);
  assert.equal(tabMorphs({ ...click, supported: false }), false);
});

test('the nav buttons are the bar’s tabs and This week’s three big tabs', () => {
  assert.deepEqual(
    NAV_BUTTONS.split(',').map(x => x.trim()),
    ['.gbar .gb-tab', '.wk-tabs .wk-tab'],
  );
});

// A screen change by the coach's hand, in a browser with View Transitions and motion on.
const move = { from: 'hubShop', to: 'skills', supported: true, reduced: false };

test('a screen change moves forward, and back when it goes up a level', () => {
  assert.equal(screenMoves(move), 'forward', 'a hub to its page');
  assert.equal(screenMoves({ ...move, from: 'hub', to: 'hubTeam' }), 'forward', 'Home to a hub');
  assert.equal(screenMoves({ ...move, from: 'season', to: 'bracket' }), 'forward', 'a page to its neighbour');
  assert.equal(screenMoves({ ...move, from: 'skills', to: 'roster' }), 'forward', 'across sections');
  assert.equal(screenMoves({ ...move, from: 'skills', to: 'hubShop' }), 'back', 'a page to its hub');
  assert.equal(screenMoves({ ...move, from: 'hubShop', to: 'hub' }), 'back', 'a hub to Home');
  assert.equal(screenMoves({ ...move, from: 'skills', to: 'hub' }), 'back', 'a page straight to Home');
  assert.equal(screenMoves({ ...move, from: 'practice', to: 'hub' }), 'back', 'a week page to Home');
});

test('Game day moves like any other screen when a tab or a panel opens it', () => {
  assert.equal(screenMoves({ ...move, from: 'home', to: 'game' }), 'forward');
  assert.equal(screenMoves({ ...move, from: 'hub', to: 'game' }), 'forward');
  assert.equal(screenMoves({ ...move, from: 'game', to: 'hub' }), 'back');
});

test('no screen motion on the way into play: Continue, the purple way forward, Tip off', () => {
  assert.equal(screenMoves({ ...move, from: 'landing', to: 'hub' }), '', 'Continue');
  assert.equal(screenMoves({ ...move, from: null, to: 'hub' }), '', 'the first paint');
  assert.equal(screenMoves({ ...move, way: true }), '', 'the purple way forward');
  assert.equal(screenMoves({ ...move, from: 'hub', to: 'game', way: true }), '', 'the next step’s panel');
  assert.equal(screenMoves({ ...move, from: 'game', to: 'game' }), '', 'Tip off redraws Game day');
  assert.equal(screenMoves({ ...move, to: 'landing' }), '', 'leaving for the title screen');
});

test('no screen motion under reduced motion or where the browser has no View Transitions', () => {
  assert.equal(screenMoves({ ...move, reduced: true }), '');
  assert.equal(screenMoves({ ...move, supported: false }), '');
});

test('the flash compares the record and the tokens', () => {
  const s = season();
  assert.deepEqual(scoreValues(s), { rec: `${s.wins}-${s.losses}`, tokens: s.tokens });
  assert.equal(scoreValues(null), null);
});

test('a value flashes once, on the render where it changed', () => {
  const s = season(),
    first = scoreFlash(null, s);
  assert.deepEqual(first.keys, [], 'never on the first paint');
  assert.deepEqual(scoreFlash(first.memo, s).keys, [], 'a redraw with the same numbers');
  s.tokens -= 150;
  const bought = scoreFlash(first.memo, s);
  assert.deepEqual(bought.keys, ['tokens']);
  assert.deepEqual(scoreFlash(bought.memo, s).keys, [], 'the next redraw does not flash again');
  s.wins += 1;
  s.tokens += 200;
  assert.deepEqual(scoreFlash(bought.memo, s).keys, ['rec', 'tokens'], 'a win with its reward');
});

test('a change made while the scorebug is hidden flashes when it shows again', () => {
  const s = season(),
    seen = scoreFlash(null, s).memo;
  s.wins += 1;
  const live = scoreFlash(seen, s, { shown: false });
  assert.deepEqual(live.keys, [], 'the live game hides the band');
  assert.equal(live.memo, seen, 'the last value seen is kept');
  assert.deepEqual(scoreFlash(live.memo, s).keys, ['rec'], 'back on a page with the scorebug');
});

test('the title screen forgets the numbers: a new season does not flash', () => {
  const s = season(),
    seen = scoreFlash(null, s).memo;
  const title = scoreFlash(seen, null, { shown: false });
  assert.equal(title.memo, null);
  const fresh = season();
  fresh.tokens += 1;
  assert.deepEqual(scoreFlash(title.memo, fresh).keys, []);
});

test('no flash under reduced motion or Fewer flashes, and the value is still remembered', () => {
  const s = season(),
    seen = scoreFlash(null, s).memo;
  s.tokens -= 60;
  for (const opt of [{ reduced: true }, { noFlash: true }]) {
    const r = scoreFlash(seen, s, opt);
    assert.deepEqual(r.keys, [], JSON.stringify(opt));
    assert.deepEqual(r.memo, scoreValues(s));
  }
});

test('the next game glints once on arrival and again when the next game changes', () => {
  // Arrange: the season is opened from the title screen, which remembers nothing
  const arrived = nextGlints(null, '1:Redmond');
  // Assert
  assert.deepEqual(arrived, { memo: '1:Redmond', glint: true }, 'the first paint of the season');
  assert.equal(nextGlints(arrived.memo, '1:Redmond').glint, false, 'a redraw with the same game');
  assert.deepEqual(nextGlints(arrived.memo, '2:Juanita'), { memo: '2:Juanita', glint: true }, 'a game later');
});
test('a next game changed while it was off screen glints when it shows again', () => {
  const live = nextGlints('1:Redmond', '2:Juanita', { shown: false });
  assert.deepEqual(live, { memo: '1:Redmond', glint: false }, 'the live game: nothing to glint');
  assert.equal(nextGlints(live.memo, '2:Juanita').glint, true, 'back on the bar');
});
test('no next game forgets the last one: the title screen, a finished season', () => {
  assert.deepEqual(nextGlints('1:Redmond', null), { memo: null, glint: false });
  assert.deepEqual(nextGlints(null, undefined, { shown: false }), { memo: null, glint: false });
  assert.equal(nextGlints(null, '1:Redmond').glint, true, 'so opening the season again glints');
});
