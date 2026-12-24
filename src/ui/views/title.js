// The title screen's model and maths, with no DOM: which plates the menu holds and which one leads, how focus moves
// between them (arrow keys, a controller's d-pad), a controller's presses read as edges with a repeat, what each cut of
// the highlight reel plays over the gym, how far the gym may be punched in without the dribbler leaving the frame,
// where he should stand in it, and what the lower third names. screens/landing.js draws the menu, titleReel.js plays
// the reel's overlays and titlePad.js reads the controller; node's tests import this file.
import { titleMenu, FEATURE } from '../../title.js';
import { formatNumber } from '../../i18n/index.js';

/* ---- The menu ---- */

// The quiet row: every way off the title that is not the season itself, the gym's pause (hidden, not left out, while
// reduced motion has already stilled the gym: Settings can turn that off without a redraw), and Quit, last.
const QUIET = ['rules', 'credits', 'import', 'settings', 'title-pause', 'quit'];

/** The title's plates, row by row: `lead` (the big tile: Continue with a save, New season without one), `alt` (the
 *  secondary plates beside it) and `quiet` (the small row). `primary` is the screen's one purple plate: the lead, until
 *  the start form opens and its own button takes over (titleMenu). `focus` is the action focused when the title opens. */
export function titlePlates({ hasSave = false, formOpen = false } = {}) {
  const menu = titleMenu(hasSave, formOpen),
    lead = hasSave ? 'continue' : 'new-season-form',
    alt = hasSave ? ['new-season-form', 'demo-start'] : ['demo-start'];
  return {
    lead,
    alt,
    quiet: [...QUIET],
    primary: formOpen ? 'start' : menu.continue === 'primary' || !hasSave ? lead : null,
    focus: lead,
  };
}

/** Quit, with the browser's part handed in (screens/landing.js quitTitle): `confirm` asks (resolves true on Quit),
 *  then the season is saved before anything else, then `close` tries to close the window (a browser closes only a
 *  window a script opened, or an installed app's), `wait` gives it a moment, and where the window is still open
 *  `showEnd` draws the end screen. Resolves 'stayed', 'closed' or 'ended'. */
export async function quitGame({ confirm, save, close, wait, isClosed, showEnd }) {
  if (!(await confirm())) return 'stayed';
  save();
  try {
    close();
  } catch {}
  await wait();
  if (isClosed()) return 'closed';
  showEnd();
  return 'ended';
}
/** Whether a key asks to quit: Escape on the title (`title`) with nothing over it to close first: not the start form
 *  (`sheet`), not a dialog, and not a key something else has already answered (`prevented`: a coach card, a picker,
 *  a hold) or one held down (`repeat`). Everywhere else Escape keeps closing the dialog on top. */
export const escapeQuits = ({ key, title, sheet, dialog, prevented = false, repeat = false }) =>
  key === 'Escape' && !!title && !sheet && !dialog && !prevented && !repeat;

/** The lead tile's context line: "Game 1 of 17 · vs Bothell · 0–0" from titleMatchup() and the screen's own words
 *  (`words.game` and `words.vs` are already translated; the record is the two counts in the language's digits). */
export function matchupLine(m, words) {
  if (!m?.games) return '';
  const record = `${formatNumber(m.wins)}–${formatNumber(m.losses)}`;
  return [words.game, m.opponent ? words.vs : '', record].filter(Boolean).join(' · ');
}

/** A title in words for the slam-in, a line at a time: the first line's words, then the second line whole (it is the
 *  word the title lands on). A language without spaces gives one word a line. */
export function titleWords(lineA, lineB) {
  const clean = s =>
    String(s ?? '')
      .trim()
      .replace(/[.。．।]+$/u, '');
  return [clean(lineA).split(/\s+/).filter(Boolean), [clean(lineB)].filter(Boolean)];
}

/* ---- Focus between the plates ---- */

const STEP = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };

/** The plates in the rows a person sees: `boxes` are their { left, top, height } in any order; plates whose middles
 *  are within half a plate's height of each other share a row (a row that wraps is two). Returns rows of indexes into
 *  `boxes`, top row first, each from the left. */
export function plateRows(boxes) {
  const order = boxes.map((b, i) => ({ i, left: b.left, mid: b.top + b.height / 2, h: b.height })),
    rows = [];
  for (const p of [...order].sort((a, b) => a.mid - b.mid || a.left - b.left)) {
    const row = rows.at(-1);
    if (row && Math.abs(row.mid - p.mid) <= Math.min(row.h, p.h) / 2) row.items.push(p);
    else rows.push({ mid: p.mid, h: p.h, items: [p] });
  }
  return rows.map(r => r.items.sort((a, b) => a.left - b.left).map(p => p.i));
}

/** Where focus goes from plate [row, col] on an arrow: `rows` is each row's plates as their left edges (px), top row
 *  first. Up and down change row, to the plate that starts nearest the one left (so the first plate of a row leads to
 *  the first of the next); left and right move along the row. It stops at the ends (no wrapping), and from no plate
 *  at all it goes to the first. */
export function nextPlate(rows, at, dir) {
  const step = STEP[dir],
    filled = rows.map((r, i) => (r.length ? i : -1)).filter(i => i >= 0);
  if (!step || !filled.length) return null;
  if (!at || !rows[at[0]]?.length) return [filled[0], 0];
  const [row, col] = [at[0], Math.min(Math.max(at[1], 0), rows[at[0]].length - 1)];
  if (step[1]) return [row, Math.min(Math.max(col + step[1], 0), rows[row].length - 1)];
  const to = filled[filled.indexOf(row) + step[0]];
  if (to === undefined) return [row, col];
  const x = rows[row][col],
    near = rows[to].reduce(
      (best, left, i) => (Math.abs(left - x) < Math.abs(rows[to][best] - x) ? i : best),
      0,
    );
  return [to, near];
}

/** The next stop in a list of `count` controls from index `at` (-1: none), one way or the other, stopping at the ends:
 *  how a controller walks a form or a dialog. */
export function nextStop(count, at, back) {
  if (!(count > 0)) return -1;
  if (at < 0 || at >= count) return back ? count - 1 : 0;
  return Math.min(count - 1, Math.max(0, at + (back ? -1 : 1)));
}

/* ---- A controller (the Gamepad API's standard mapping) ---- */

// Multi-sport hook: View (Select, Back) opens the sport dialog (titlePad.js), as the d-pad keeps to the menu's plates.
export const PAD = { a: 0, b: 1, up: 12, down: 13, left: 14, right: 15, view: 8 };
export const PAD_REPEAT = { delay: 420, every: 150 }; // ms: a held direction repeats after the delay
const STICK = 0.55; // how far the left stick leans before it counts as a direction
const DIRS = ['up', 'down', 'left', 'right'];

/** What a controller holds now, as names: its buttons, and its left stick as a direction. */
export function padHeld(pad) {
  if (!pad) return [];
  const down = i => !!pad.buttons?.[i]?.pressed,
    [x = 0, y = 0] = pad.axes ?? [];
  return Object.keys(PAD).filter(
    k =>
      down(PAD[k]) ||
      (k === 'left' && x < -STICK) ||
      (k === 'right' && x > STICK) ||
      (k === 'up' && y < -STICK) ||
      (k === 'down' && y > STICK),
  );
}

/** One poll of the controller: `prev` is the state from the poll before ({ name: the time its next repeat is due }),
 *  `held` the names held now, `now` the time in ms. Returns the new state and what fires: a press fires once on its
 *  edge; a held direction fires again after PAD_REPEAT.delay and then every PAD_REPEAT.every; A and B never repeat. */
export function padStep(prev, held, now) {
  const state = {},
    fired = [];
  for (const k of held) {
    const due = prev?.[k];
    if (due === undefined) {
      fired.push(k);
      state[k] = DIRS.includes(k) ? now + PAD_REPEAT.delay : Infinity;
    } else if (now >= due) {
      fired.push(k);
      state[k] = now + PAD_REPEAT.every;
    } else state[k] = due;
  }
  return { state, fired };
}

/* ---- The highlight reel's overlays ---- */

/** The light punch laid over a cut: the gym grows to `scale` round the dribbler in `in` ms and eases back over `out`. */
export const PUNCH = { scale: 1.06, in: 140, out: 420, margin: 0.05 };
/** A gold light sweep runs along the lead plate this often (ms), never back to back, and at most SWEEP_MAX times each
 *  time the title opens: the interface's motion plays and ends, it never loops. */
export const SWEEP_EVERY = 6500;
export const SWEEP_MAX = 4;

/** Whether the light sweep plays now: `played` so far this visit, `lead` whether the lead tile is on show as the
 *  screen's purple way forward (not while the start form has taken the purple, or covers it), `still` the gym held
 *  still (reduced motion, the pause), `simple` the Simplified interface. Fewer flashes is playOnce's own (uiMotion.js). */
export const sweepPlays = ({ played, lead, still, simple }) =>
  !!lead && !still && !simple && played >= 0 && played < SWEEP_MAX;

/** What plays over the gym when the reel cuts (its nth cut, `last` the one the interface saw before): the punch and
 *  the wipe with its flash. Nothing while the gym is still (reduced motion, the pause) or on the reel's first frame;
 *  Fewer flashes keeps the cut plain: no wipe and no flash. */
export function cutFx({ n, last, still, noFlash }) {
  const cut = Number.isFinite(n) && n > 0 && n !== last && !still;
  return { punch: cut, wipe: cut && !noFlash };
}

/** The largest punch that keeps the dribbler in the frame: `want` is the scale asked for, `hero` his box on the gym
 *  ({ x, y } the point the punch grows from, `top` and `bottom` of him, `half` his half width, in px), `frame` the
 *  gym's size. The gym grows round (x, y), so he stays put and only his edges move out: each edge of him that is in
 *  the frame (less a margin) must stay in it. An edge a tight shot has already cut off sets no limit. Never under 1,
 *  and 1 when the point itself is not in the frame. */
export function punchScale({ want = PUNCH.scale, hero, frame, margin = PUNCH.margin }) {
  if (!hero || !(frame?.w > 0) || !(frame?.h > 0)) return 1;
  const mx = frame.w * margin,
    my = frame.h * margin,
    // [the room from the point to the frame's edge, how far he reaches that way]
    sides = [
      [hero.x - mx, hero.half],
      [frame.w - mx - hero.x, hero.half],
      [hero.y - my, hero.y - hero.top],
      [frame.h - my - hero.y, hero.bottom - hero.y],
    ];
  if (sides.some(([room, reach]) => !(room >= 0) || !(reach >= 0))) return 1;
  const limit = Math.min(
    ...sides.map(([room, reach]) => (reach > 0 && reach <= room ? room / reach : Infinity)),
  );
  return Math.max(1, Math.min(want, limit));
}

/** The transform that grows a box by `scale` round the point (x, y) of it, for an element whose transform-origin is
 *  its top left: one function list, so two of them tween without a jump whatever their points. */
export function zoomAt({ x, y }, scale) {
  const r = v => Math.round(v * 100) / 100;
  return `translate(${r(x * (1 - scale))}px, ${r(y * (1 - scale))}px) scale(${r(scale)})`;
}

/** Where the dribbler should stand in the gym's frame ([nx, ny], -1..1 from the centre, y up; arena.setTitleFrame),
 *  from where the interface is: `menu` and `title` are their boxes ({ left, top, right, bottom }) in a window of
 *  w × h. A menu across the foot of the window (a phone upright) leaves him the band between the title and the menu;
 *  a menu down one side leaves him the middle of what is beside it. */
export function heroFrameFor({ w, h, menu, title }) {
  if (!(w > 0) || !(h > 0) || !menu) return null;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
    across = menu.right - menu.left > w * 0.7 && menu.top > h * 0.35;
  if (across) {
    const top = title ? title.bottom : 0,
      mid = (top + menu.top) / 2;
    return [0, clamp(1 - (2 * mid) / h, -0.1, 0.45)];
  }
  const mid = (Math.min(menu.right, w * 0.72) + w) / 2;
  return [clamp((2 * mid) / w - 1, 0.2, 0.62), -0.04];
}

/* ---- The lower third ---- */

/** Seconds: a move's name stays up at least `min` before the next replaces it, and `hold` after his last named move;
 *  `gap`, px: how near the plate may come to him or to the menu column before it counts as covering them (thirdSpot). */
export const THIRD = { min: 1.1, hold: 2.4, gap: 12 };
const UNNAMED = ['walkUp', 'dribble'];

/** The locale key of a move's name for the lower third, or null for the walk-up and the plain dribble. */
export const moveKey = move => (move && !UNNAMED.includes(move) ? `landing.move.${move}` : null);

/** One frame of the lower third: `prev` is { move, since } (the move named now, null for none, and the clock when it
 *  went up), `move` the hero's move now, `clock` seconds. A showpiece move (the reel's FEATURE) takes the plate at
 *  once; another named move waits for THIRD.min; with no named move the plate leaves after THIRD.hold. Returns `prev`
 *  itself when nothing changes. */
export function thirdStep(prev, { move, clock }) {
  const was = prev ?? { move: null, since: clock },
    named = moveKey(move) ? move : null,
    age = clock - was.since;
  if (named && named !== was.move && (!was.move || FEATURE[named] || age >= THIRD.min))
    return { move: named, since: clock };
  if (!named && was.move && age >= THIRD.hold) return { move: null, since: clock };
  return prev ?? was;
}

/** His box on the gym, in px, from the reel's projection (titleReel.js heroOnGym's hero: his point, head, feet and
 *  half width): { left, top, right, bottom }. */
export const heroBox = ({ x, half, top, bottom }) => ({ left: x - half, right: x + half, top, bottom });

const near = (a, b, gap) =>
  a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
/** Where the lower third stands: the first of `spots` (names, in order of preference) whose box, `measure(spot)`
 *  ({ left, top, right, bottom }, or null when it cannot be laid out there), stands at least `gap` px clear of every
 *  box in `clear` (his, and the brand, title and menu it must not cover either); null when none does, and it hides. */
export function thirdSpot(spots, measure, clear, gap = THIRD.gap) {
  return (
    spots.find(spot => {
      const box = measure(spot);
      return !!box && !clear.some(c => near(box, c, gap));
    }) ?? null
  );
}
