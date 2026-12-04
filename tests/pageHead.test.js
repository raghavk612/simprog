import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { NAV } from '../src/ui/nav.js';
import {
  headModel,
  headChips,
  headEnters,
  ghostFit,
  ghostHides,
  ghostSplit,
  GHOST_SHRINK,
  GHOST_FLOOR,
  HERO_GROUPS,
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

test("the ghost word is the page's own name, and the render is its group's", () => {
  const s = season();
  for (const [g, pages] of Object.entries(NAV))
    for (const v of pages.filter(p => p !== 'home')) {
      const m = headModel(v, s);
      assert.equal(m.ghost, `nav.${v}`, v);
      assert.equal(m.hero, `hero-${g}`, v);
    }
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

const room = { w: 355, h: 176 };
test('the ghost word is sized to show whole in the free span, shrinking below its usual size when it must', () => {
  // At its CSS size (173 px at 1440) JOURNAL is 780 px wide; the span before the render is 355 px.
  const fit = ghostFit({ one: 780, room, size: 173 });
  assert.equal(fit.lines, 1);
  assert.ok(fit.size < 173 && fit.size >= GHOST_FLOOR, `${fit.size}`);
  assert.ok((780 * fit.size) / 173 <= 355, 'the whole word fits');
  assert.equal(fit.squeezed, false);
  assert.deepEqual(
    ghostFit({ one: 300, room, size: 173 }),
    { size: 173, lines: 1, squeezed: false },
    'a short word keeps its size',
  );
  assert.deepEqual(
    ghostFit({ one: 780, room: { w: 0, h: 0 }, size: 173 }),
    { size: 173, lines: 1, squeezed: false },
    'hidden (a phone)',
  );
});
test('a name of several words too long for one line at the floor goes on two lines before it is ever cut', () => {
  // REAL KANGS DATA: 1300 px on one line at 173 px (47 px at 355), REAL KANGS / DATA widest 870 px.
  const two = ghostFit({ one: 1300, two: 870, room, size: 173 });
  assert.equal(two.lines, 2);
  assert.equal(two.squeezed, false);
  assert.ok(two.size >= GHOST_FLOOR && (870 * two.size) / 173 <= 355, `${two.size}`);
  assert.ok(two.size * 0.8 * 2 <= room.h, 'both lines fit the band');
  // One line at the floor is preferred over two when it fits there.
  assert.equal(ghostFit({ one: 900, two: 470, room, size: 173 }).lines, 1);
});
test('a name that fits neither way cannot show whole: it stays at the floor on one line, marked to be left out', () => {
  assert.deepEqual(ghostFit({ one: 2400, two: 1300, room, size: 173 }), {
    size: GHOST_FLOOR,
    lines: 1,
    squeezed: true,
  });
  assert.deepEqual(
    ghostFit({ one: 2400, room, size: 173 }),
    { size: GHOST_FLOOR, lines: 1, squeezed: true },
    'one long word',
  );
  // At the floor exactly it fits: not cut, whatever the rounding.
  assert.equal(ghostFit({ one: 355 * (173 / GHOST_FLOOR), room, size: 173 }).squeezed, false);
});
test('a slim band, whose own size is near the floor, lets the word shrink to three quarters of that size', () => {
  // SKILL TREE at 1280 × 800: 320 px wide at the slim band's 76.8 px, in the 250 px before the docked way forward.
  const slim = { w: 250, h: 72 },
    fit = ghostFit({ one: 320, two: 190, room: slim, size: 76.8 });
  assert.equal(fit.squeezed, false);
  assert.equal(fit.lines, 1);
  assert.ok(fit.size < GHOST_FLOOR && fit.size >= 76.8 * GHOST_SHRINK, `${fit.size}`);
  assert.ok((320 * fit.size) / 76.8 <= slim.w, 'the whole name fits');
  // Past three quarters it does not shrink further: the name cannot show whole.
  assert.deepEqual(ghostFit({ one: 520, room: slim, size: 76.8 }), {
    size: 76.8 * GHOST_SHRINK,
    lines: 1,
    squeezed: true,
  });
  // A full band's size is far above the floor, so its floor is unchanged.
  assert.equal(ghostFit({ one: 2400, room, size: 173 }).size, GHOST_FLOOR);
});
test('only a slim band shrinks the word under the floor: a full band at a small text size keeps two lines', () => {
  // Text size 0.7: the full band's ghost size is 67.2 px, three quarters of which is under the floor. The band is still
  // tall enough for two lines, so a name that fits on two at the floor goes on two, as it did, never on one smaller line.
  const full = { w: 200, h: 152 },
    two = ghostFit({ one: 250, two: 150, room: full, size: 67.2 });
  assert.equal(two.lines, 2);
  assert.ok(two.size >= GHOST_FLOOR, `${two.size}`);
  // A single word there that needs less than the floor is left out, not shrunk.
  assert.deepEqual(ghostFit({ one: 250, room: full, size: 67.2 }), {
    size: GHOST_FLOOR,
    lines: 1,
    squeezed: true,
  });
  // The same name in a band too short for two lines at the floor (a slim band) does shrink, on one line.
  const slim = ghostFit({ one: 250, two: 150, room: { w: 200, h: 72 }, size: 67.2 });
  assert.equal(slim.lines, 1);
  assert.equal(slim.squeezed, false);
  assert.ok(slim.size < GHOST_FLOOR && slim.size >= 67.2 * GHOST_SHRINK, `${slim.size}`);
});
test('a name is whole or left out, never cut: one that cannot show whole is hidden however wide its span', () => {
  // Beside the docked way forward at 1280 the span is about 108 px: JOURNAL at the floor is 218 px.
  const narrow = { w: 108, h: 152 };
  assert.equal(ghostHides(ghostFit({ one: 780, room: narrow, size: 173 })), true);
  // A wide span changes nothing: a long name in half a tablet's header would still lose its end.
  const wide = { w: 480, h: 152 };
  assert.equal(ghostHides(ghostFit({ one: 2400, room: wide, size: 173 })), true);
  // A name that fits whole shows however short the span, shrunk or on two lines if it must be.
  assert.equal(ghostHides(ghostFit({ one: 300, room: { w: 120, h: 152 }, size: 173 })), false);
  assert.equal(ghostHides(ghostFit({ one: 780, room, size: 173 })), false);
  assert.equal(ghostHides(ghostFit({ one: 1300, two: 870, room, size: 173 })), false);
});
test('the header keeps the ghost word out from behind the docked way forward, and a long title whole', () => {
  const css = fs.readFileSync(new URL('../src/theme.css', import.meta.url), 'utf8'),
    shell = fs.readFileSync(new URL('../src/ui/css/shell.css', import.meta.url), 'utf8'),
    rule = (text, selector) =>
      new RegExp(`(?:^|})\\s*${selector.replace(/[.*+?^$()[\]{}|\\]/g, '\\$&')}\\s*{([^}]*)}`, 'm').exec(
        text,
      )?.[1] ?? '';
  // beside the plate the word has the column between the text and the plate, with no bleed of its own
  const beside = rule(css, '.page-head:has(> .g-way) .ph-ghost');
  assert.match(beside, /grid-column:\s*2;/);
  assert.match(beside, /margin-inline:\s*0;/);
  assert.match(beside, /padding-inline:\s*0;/);
  assert.match(rule(css, '.page-head .ph-ghost.unfit'), /visibility:\s*hidden/);
  // the title: capped by the window but never under its ordinary size, its words whole, under the back control
  // before it is squeezed beside it
  const h1 = rule(css, '.page-head h1');
  assert.match(
    h1,
    /min\(calc\(48px \* var\(--ts, 1\) \* var\(--ls, 1\)\), max\(calc\(48px \* var\(--ls, 1\)\), 6vw\)\)/,
  );
  assert.match(h1, /overflow-wrap:\s*break-word/);
  assert.match(rule(shell, '.ph-title'), /flex-wrap:\s*wrap/);
  assert.match(rule(shell, '.ph-title > h1'), /width:\s*min-content/);
});
test('the two-line split keeps the wider line as short as it can', () => {
  // Word widths 300, 400, 200 with 40 px spaces: [REAL] [KANGS DATA] is 640 wide, [REAL KANGS] [DATA] is 740.
  const words = [300, 400, 200],
    width = (a, b) => words.slice(a, b).reduce((t, x) => t + x, 0) + 40 * (b - a - 1);
  assert.deepEqual(ghostSplit(3, width), { at: 1, widest: 640 });
  assert.equal(ghostSplit(1, width), null, 'one word cannot split');
});
test('two lines are two block lines in a column, not a <br> among flex items (which engines lay out differently)', () => {
  const shell = fs.readFileSync(new URL('../src/ui/shell.js', import.meta.url), 'utf8'),
    css = fs.readFileSync(new URL('../src/theme.css', import.meta.url), 'utf8'),
    fit = /export function fitGhost[\s\S]*?\n}\n/.exec(shell)[0];
  assert.doesNotMatch(fit, /createElement\('br'\)/);
  assert.match(fit, /classList\.(toggle|add)\('two'/);
  const rule = /\.ph-ghost\.two\s*\{([^}]*)\}/.exec(css);
  assert.ok(rule, '.ph-ghost.two');
  assert.match(rule[1], /flex-direction:\s*column/);
  assert.match(css, /\.ph-ghost\.two > span\s*\{[^}]*display:\s*block/);
});
