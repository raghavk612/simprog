import test from 'node:test';
import assert from 'node:assert/strict';
import {
  titlePlates,
  matchupLine,
  titleWords,
  plateRows,
  nextPlate,
  nextStop,
  padHeld,
  padStep,
  PAD,
  PAD_REPEAT,
  cutFx,
  punchScale,
  zoomAt,
  heroFrameFor,
  thirdStep,
  moveKey,
  sweepPlays,
  PUNCH,
  THIRD,
  SWEEP_MAX,
  heroBox,
  thirdSpot,
} from '../src/ui/views/title.js';
import { MOVES } from '../src/moves/index.js';
import { MOTION_MS } from '../src/ui/uiMotion.js';

/* ---- The menu ---- */
test('with a save Continue leads, is focused and is the one purple plate; New season and the judge demo sit beside it', () => {
  // Act
  const menu = titlePlates({ hasSave: true, formOpen: false });
  // Assert
  assert.equal(menu.lead, 'continue');
  assert.equal(menu.focus, 'continue');
  assert.equal(menu.primary, 'continue');
  assert.deepEqual(menu.alt, ['new-season-form', 'demo-start']);
});
test('without a save New season leads and is purple, and the judge demo is still a plate', () => {
  const menu = titlePlates({ hasSave: false });
  assert.equal(menu.lead, 'new-season-form');
  assert.equal(menu.primary, 'new-season-form');
  assert.deepEqual(menu.alt, ['demo-start']);
});
test('once the start form is open its own button is the purple one, with or without a save', () => {
  assert.equal(titlePlates({ hasSave: true, formOpen: true }).primary, 'start');
  assert.equal(titlePlates({ hasSave: false, formOpen: true }).primary, 'start');
});
test('the quiet row keeps every other way off the title, the pause and Quit', () => {
  for (const hasSave of [true, false])
    assert.deepEqual(titlePlates({ hasSave }).quiet, [
      'rules',
      'credits',
      'import',
      'settings',
      'title-pause',
      'quit',
    ]);
});
test('no action is on the menu twice', () => {
  for (const hasSave of [true, false]) {
    const m = titlePlates({ hasSave }),
      all = [m.lead, ...m.alt, ...m.quiet];
    assert.equal(new Set(all).size, all.length);
  }
});
test('the lead tile names the game: its number, the opponent and the record', () => {
  const words = { game: 'Game 1 of 17', vs: 'vs Bothell' };
  assert.equal(
    matchupLine({ games: 17, opponent: 'Bothell', wins: 0, losses: 0 }, words),
    'Game 1 of 17 · vs Bothell · 0–0',
  );
  assert.equal(matchupLine({ games: 17, opponent: null, wins: 3, losses: 1 }, words), 'Game 1 of 17 · 3–1');
  assert.equal(
    matchupLine({ games: 1200, opponent: 'Bothell', wins: 1200, losses: 0 }, words),
    'Game 1 of 17 · vs Bothell · 1,200–0',
    'the record is in the language’s number format',
  );
  assert.equal(matchupLine({ games: 0 }, words), '', 'no schedule: no line');
  assert.equal(matchupLine(null, words), '');
});
test('the title slams in a word at a time: the first line’s words, then the second line whole, without its full stop', () => {
  assert.deepEqual(titleWords('Road to the', 'Championship.'), [['Road', 'to', 'the'], ['Championship']]);
  assert.deepEqual(titleWords('優勝への道', ''), [['優勝への道'], []], 'no spaces: one word');
  assert.deepEqual(titleWords('  ', null), [[], []]);
});
test('the slam’s last word lands within the reveal limit', () => {
  // title.css: each word plays for half of --t-reveal, starting 12% of it after the word before
  const [a, b] = titleWords('Road to the', 'Championship.'),
    last = a.length + b.length - 1;
  assert.ok(last * 0.12 * MOTION_MS.reveal + 0.5 * MOTION_MS.reveal <= MOTION_MS.reveal);
});

/* ---- Focus ---- */
// The laptop's menu, as each plate's left edge: the lead tile, two plates beside each other, five small ones.
const ROWS = [[56], [56, 325], [56, 180, 340, 470, 560]];
test('down and up move between the rows, to the plate that starts nearest', () => {
  assert.deepEqual(nextPlate(ROWS, [0, 0], 'down'), [1, 0], 'the lead leads to New season');
  assert.deepEqual(nextPlate(ROWS, [1, 0], 'down'), [2, 0], 'a row’s first plate to the next row’s first');
  assert.deepEqual(nextPlate(ROWS, [1, 1], 'down'), [2, 2]);
  assert.deepEqual(nextPlate(ROWS, [2, 4], 'up'), [1, 1]);
  assert.deepEqual(nextPlate(ROWS, [1, 0], 'up'), [0, 0]);
});
test('the plates fall into the rows a person sees: a row that wraps is two, each from the left', () => {
  const box = (left, top, height = 44) => ({ left, top, height });
  // a phone: the lead tile, two plates, then five small ones wrapped two and three; given out of order
  const boxes = [
    box(200, 150),
    box(12, 60, 72),
    box(12, 150),
    box(12, 262),
    box(150, 206),
    box(12, 206),
    box(130, 262),
    box(250, 262),
  ];
  assert.deepEqual(plateRows(boxes), [[1], [2, 0], [5, 4], [3, 6, 7]]);
  assert.deepEqual(plateRows([]), []);
  // plates of different heights on one line still share a row
  assert.deepEqual(plateRows([box(12, 100, 60), box(200, 108, 44)]), [[0, 1]]);
});
test('left and right move along a row and stop at its ends', () => {
  assert.deepEqual(nextPlate(ROWS, [2, 1], 'right'), [2, 2]);
  assert.deepEqual(nextPlate(ROWS, [2, 4], 'right'), [2, 4]);
  assert.deepEqual(nextPlate(ROWS, [1, 0], 'left'), [1, 0]);
  assert.deepEqual(nextPlate(ROWS, [0, 0], 'right'), [0, 0], 'one plate in the row');
});
test('focus stops at the top and the bottom, skips an empty row, and starts on the first plate', () => {
  assert.deepEqual(nextPlate(ROWS, [0, 0], 'up'), [0, 0]);
  assert.deepEqual(nextPlate(ROWS, [2, 2], 'down'), [2, 2]);
  assert.deepEqual(nextPlate([[270], [], [60, 300]], [0, 0], 'down'), [2, 1], 'an empty row is passed over');
  assert.deepEqual(nextPlate(ROWS, null, 'down'), [0, 0]);
  assert.equal(nextPlate([[], []], null, 'down'), null);
  assert.equal(nextPlate(ROWS, [0, 0], 'sideways'), null);
});
test('a controller walks a form’s controls in order and stops at the ends', () => {
  assert.equal(nextStop(5, -1, false), 0);
  assert.equal(nextStop(5, -1, true), 4);
  assert.equal(nextStop(5, 2, false), 3);
  assert.equal(nextStop(5, 4, false), 4);
  assert.equal(nextStop(5, 0, true), 0);
  assert.equal(nextStop(0, 0, false), -1);
});

/* ---- The controller ---- */
const pad = (pressed = [], axes = [0, 0]) => ({
  buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })),
  axes,
});
test('the d-pad, A and B are read from the standard mapping, and the left stick counts as a direction', () => {
  assert.deepEqual(padHeld(pad([PAD.down, PAD.a])), ['a', 'down']);
  assert.deepEqual(padHeld(pad([PAD.b])), ['b']);
  assert.deepEqual(padHeld(pad([], [0.9, 0])), ['right']);
  assert.deepEqual(padHeld(pad([], [0, -0.8])), ['up']);
  assert.deepEqual(padHeld(pad([], [0.3, 0.2])), [], 'a stick at rest drifts a little');
  assert.deepEqual(padHeld(null), []);
});
test('a press fires once on its edge, and never again while A stays held', () => {
  const first = padStep({}, ['a'], 1000);
  assert.deepEqual(first.fired, ['a']);
  const later = padStep(first.state, ['a'], 9000);
  assert.deepEqual(later.fired, []);
  assert.deepEqual(padStep(later.state, [], 9016).state, {}, 'let go');
  assert.deepEqual(padStep({}, ['a'], 9032).fired, ['a'], 'and pressed again');
});
test('a held direction repeats after the delay, then at the repeat rate', () => {
  let { state, fired } = padStep(undefined, ['down'], 0);
  assert.deepEqual(fired, ['down']);
  const fires = [];
  for (let t = 16; t <= PAD_REPEAT.delay + 2 * PAD_REPEAT.every + 64; t += 16) {
    ({ state, fired } = padStep(state, ['down'], t));
    if (fired.length) fires.push(t);
  }
  assert.equal(fires.length, 3);
  assert.ok(fires[0] >= PAD_REPEAT.delay && fires[0] < PAD_REPEAT.delay + 16);
  assert.ok(fires[1] - fires[0] >= PAD_REPEAT.every && fires[1] - fires[0] < PAD_REPEAT.every + 32);
});

/* ---- The reel's overlays ---- */
test('a cut plays the punch and the wipe once; nothing on the first frame, while the gym is still, or twice for one cut', () => {
  assert.deepEqual(cutFx({ n: 3, last: 2, still: false, noFlash: false }), { punch: true, wipe: true });
  assert.deepEqual(cutFx({ n: 3, last: 3, still: false, noFlash: false }), { punch: false, wipe: false });
  assert.deepEqual(cutFx({ n: 0, last: 5, still: false, noFlash: false }), { punch: false, wipe: false });
  assert.deepEqual(cutFx({ n: 3, last: 2, still: true, noFlash: false }), { punch: false, wipe: false });
  assert.deepEqual(cutFx({ n: undefined, last: 0, still: false }), { punch: false, wipe: false });
});
test('the light sweep is bounded: only on a lead tile that is the purple way forward, a few times a visit, never while the gym is still or under the Simplified interface', () => {
  const idle = { played: 0, lead: true, still: false, simple: false };
  assert.equal(sweepPlays(idle), true);
  assert.equal(sweepPlays({ ...idle, played: SWEEP_MAX - 1 }), true);
  assert.equal(sweepPlays({ ...idle, played: SWEEP_MAX }), false, 'it stops: the interface never loops');
  assert.equal(
    sweepPlays({ ...idle, lead: false }),
    false,
    'the start form has the purple, or covers the tile',
  );
  assert.equal(sweepPlays({ ...idle, still: true }), false, 'the pause and reduced motion stop it');
  assert.equal(sweepPlays({ ...idle, simple: true }), false);
  assert.ok(SWEEP_MAX >= 1 && SWEEP_MAX <= 6);
});
test('Fewer flashes keeps the cut plain: the punch, but no wipe', () => {
  assert.deepEqual(cutFx({ n: 3, last: 2, still: false, noFlash: true }), { punch: true, wipe: false });
});
const FRAME = { w: 1440, h: 900 };
// The gym after a punch of `scale` round (x, y): where a point of it lands.
const after = (hero, scale, [px, py]) => [hero.x + (px - hero.x) * scale, hero.y + (py - hero.y) * scale];
test('the punch is the scale asked for when he has the room', () => {
  const hero = { x: 960, y: 450, top: 330, bottom: 620, half: 80 };
  assert.equal(punchScale({ want: 1.06, hero, frame: FRAME }), 1.06);
  assert.equal(punchScale({ hero, frame: FRAME }), PUNCH.scale);
});
test('the punch is clamped so that no edge of him leaves the frame, whatever is asked', () => {
  for (const hero of [
    { x: 1300, y: 450, top: 330, bottom: 620, half: 50 }, // near the right edge
    { x: 720, y: 700, top: 500, bottom: 840, half: 90 }, // feet near the foot of the frame
    { x: 160, y: 200, top: 80, bottom: 420, half: 70 }, // top left
  ])
    for (const want of [1.06, 1.3, 1.4, 3]) {
      const s = punchScale({ want, hero, frame: FRAME }),
        [left, top] = after(hero, s, [hero.x - hero.half, hero.top]),
        [right, bottom] = after(hero, s, [hero.x + hero.half, hero.bottom]);
      assert.ok(s >= 1 && s <= want, `${s}`);
      assert.ok(left >= -1e-6 && top >= -1e-6 && right <= FRAME.w + 1e-6 && bottom <= FRAME.h + 1e-6);
    }
  // a big punch on someone near an edge is cut well short of what was asked
  assert.ok(
    punchScale({ want: 1.4, hero: { x: 1300, y: 450, top: 330, bottom: 620, half: 50 }, frame: FRAME }) < 1.4,
  );
});
test('an edge a tight shot has already cut off sets no limit; the edges still in the frame do', () => {
  // a close-up: his feet are below the frame, his head is in it with room to spare
  const close = { x: 960, y: 520, top: 180, bottom: 1300, half: 150 };
  assert.equal(punchScale({ want: 1.06, hero: close, frame: FRAME }), 1.06);
  // the same with his head near the top: the head must stay in
  const s = punchScale({ want: 1.4, hero: { ...close, top: 60 }, frame: FRAME }),
    [, top] = after(close, s, [close.x, 60]);
  assert.ok(s > 1 && s < 1.4 && top >= -1e-6, `${s}`);
});
test('no punch when the point it grows from is not in the frame, or nothing is known', () => {
  assert.equal(punchScale({ hero: { x: 1500, y: 450, top: 300, bottom: 700, half: 80 }, frame: FRAME }), 1);
  assert.equal(punchScale({ hero: { x: 700, y: 950, top: 700, bottom: 1100, half: 80 }, frame: FRAME }), 1);
  assert.equal(
    punchScale({ hero: { x: 700, y: 20, top: -100, bottom: 300, half: 80 }, frame: FRAME }),
    1,
    'in the margin',
  );
  assert.equal(punchScale({ hero: null, frame: FRAME }), 1);
  assert.equal(punchScale({ hero: { x: 1, y: 1, top: 0, bottom: 2, half: 1 }, frame: { w: 0, h: 0 } }), 1);
});
test('a zoom round a point leaves that point where it is', () => {
  assert.equal(zoomAt({ x: 900, y: 400 }, 1), 'translate(0px, 0px) scale(1)');
  assert.equal(zoomAt({ x: 900, y: 400 }, 1.25), 'translate(-225px, -100px) scale(1.25)');
});
test('he stands in the band between the title and a menu across the foot (a phone upright)', () => {
  const [nx, ny] = heroFrameFor({
    w: 390,
    h: 844,
    title: { left: 12, top: 60, right: 378, bottom: 150 },
    menu: { left: 12, top: 580, right: 378, bottom: 810 },
  });
  assert.equal(nx, 0);
  assert.ok(Math.abs(ny - (1 - (2 * 365) / 844)) < 1e-9, `${ny}`);
});
test('he stands in the middle of what a menu down the left leaves (a laptop, a phone on its side), never off the frame', () => {
  const [nx, ny] = heroFrameFor({ w: 1440, h: 900, menu: { left: 56, top: 560, right: 596, bottom: 840 } });
  assert.ok(Math.abs(nx - ((596 + 1440) / 1440 - 1)) < 1e-9, `${nx}`);
  assert.ok(ny < 0);
  const [wide] = heroFrameFor({ w: 1440, h: 900, menu: { left: 620, top: 300, right: 1300, bottom: 840 } });
  assert.ok(wide <= 0.62, 'a sheet that reaches far across does not push him out');
  assert.equal(heroFrameFor({ w: 0, h: 0, menu: null }), null);
});

/* ---- The lower third ---- */
test('every move of the hero’s show has a name key, and the walk-up and the plain dribble have none', () => {
  for (const m of MOVES) assert.equal(moveKey(m.id), `landing.move.${m.id}`);
  assert.equal(moveKey('walkUp'), null);
  assert.equal(moveKey('dribble'), null);
  assert.equal(moveKey(null), null);
});
test('the lower third names a move at once from nothing, and holds a name for a moment before the next', () => {
  let s = thirdStep(null, { move: 'walkUp', clock: 0 });
  assert.equal(s.move, null);
  s = thirdStep(s, { move: 'crossover', clock: 3 });
  assert.deepEqual(s, { move: 'crossover', since: 3 });
  const same = thirdStep(s, { move: 'behindBack', clock: 3 + THIRD.min - 0.1 });
  assert.equal(same, s, 'too soon: the crossover stays up');
  assert.deepEqual(thirdStep(s, { move: 'behindBack', clock: 3.5 + THIRD.min }), {
    move: 'behindBack',
    since: 3.5 + THIRD.min,
  });
});
test('a showpiece move takes the lower third at once', () => {
  const s = { move: 'crossover', since: 3 };
  assert.deepEqual(thirdStep(s, { move: 'fingerSpin', clock: 3.2 }), { move: 'fingerSpin', since: 3.2 });
});
test('the lower third leaves a little after his last named move', () => {
  const s = { move: 'spinMove', since: 10 };
  assert.equal(thirdStep(s, { move: 'dribble', clock: 10 + THIRD.hold - 0.1 }), s);
  assert.deepEqual(thirdStep(s, { move: 'dribble', clock: 10.5 + THIRD.hold }), {
    move: null,
    since: 10.5 + THIRD.hold,
  });
});

/* ---- Where the lower third stands ---- */
// The boxes the reel measured when the plate covered him on the wide shot at 1440 x 900 (screens-e2e, seed unset).
const corner = { left: 1002.25, top: 765.5, right: 1391.05, bottom: 878.41 },
  side = { left: 49, top: 106, right: 438, bottom: 174 },
  column = [
    { left: 49, top: 31, right: 398, bottom: 87 }, // the brand
    { left: 49, top: 482, right: 731, bottom: 615 }, // the title
    { left: 49, top: 634, right: 731, bottom: 843 }, // the menu
  ],
  spotsAt = boxes => spot => boxes[spot] ?? null;

test('his box on the gym runs half his width either side of his point, from his head to his feet', () => {
  assert.deepEqual(heroBox({ x: 900, y: 650, top: 580, bottom: 800, half: 66 }), {
    left: 834,
    right: 966,
    top: 580,
    bottom: 800,
  });
});
test('the lower third keeps its broadcast corner while that stands clear of him', () => {
  const him = heroBox({ x: 880, top: 540, bottom: 700, half: 50 });
  assert.equal(thirdSpot(['end', 'side'], spotsAt({ end: corner, side }), [him, ...column]), 'end');
});
test('covering him by a pixel moves the lower third to the side, clear of him and of the brand, title and menu', () => {
  // the failing frame: his right edge at 1003.2, the plate from 1002.25
  const him = heroBox({ x: 937.31, top: 581.96, bottom: 801.74, half: 65.93 });
  assert.equal(thirdSpot(['end', 'side'], spotsAt({ end: corner, side }), [him, ...column]), 'side');
});
test('a plate within the gap of him counts as covering him', () => {
  const him = heroBox({ x: 1002.25 - THIRD.gap + 1 - 50, top: 700, bottom: 800, half: 50 });
  assert.equal(thirdSpot(['end'], spotsAt({ end: corner }), [him]), null);
  const clear = heroBox({ x: 1002.25 - THIRD.gap - 1 - 50, top: 700, bottom: 800, half: 50 });
  assert.equal(thirdSpot(['end'], spotsAt({ end: corner }), [clear]), 'end');
});
test('with no spot clear of him (a close shot on a phone) the lower third has none and hides', () => {
  const big = heroBox({ x: 220, top: 90, bottom: 600, half: 160 });
  assert.equal(
    thirdSpot(['end'], spotsAt({ end: { left: 12, top: 522, right: 252, bottom: 580 } }), [big]),
    null,
  );
});
test('the side spot is no spot when the title or the menu stands in it (large text)', () => {
  const him = heroBox({ x: 1100, top: 100, bottom: 900, half: 250 }),
    crowded = { ...side, bottom: 500 };
  assert.equal(thirdSpot(['end', 'side'], spotsAt({ end: corner, side: crowded }), [him, ...column]), null);
});
test('a spot that cannot be measured (not laid out) is skipped', () => {
  assert.equal(thirdSpot(['end', 'side'], spotsAt({ side }), column), 'side');
});
