// The shell's motions, each played once per change and never looped (docs/superpowers/reports/
// 2026-11-26-game-nav-design.md, "Tab change" and "Value change"; the game screens' design, "Motion"). No DOM here, so
// tests import it; shell.js plays them and css/shell.css draws them.
import { parentOf } from './nav.js';
import { recordOf } from '../sports/screens.js';

// The buttons whose click morphs the open tab: the bar's section tabs and This week's three big tabs.
export const NAV_BUTTONS = '.gbar .gb-tab, .wk-tabs .wk-tab';

// The open tab's plate morphs into its new place (a View Transition, 180 ms) only when a nav button is clicked: never
// on the way to play (Continue from the title, the purple way forward), never on the tab already open or the first
// paint (Game day's tab morphs like every other), never under reduced motion, and only where the browser has View Transitions.
export function tabMorphs({ nav = false, from, to, supported = false, reduced = false }) {
  if (!nav || !supported || reduced) return false;
  return !!from && from !== 'landing' && from !== to;
}

// Whether a screen change by the coach's hand (a tab, a panel, the Home button, a back control, the browser's back)
// moves, and which way: 'back' when it goes up towards Home (a page to its hub, a hub or a week page to Home),
// 'forward' otherwise, '' for no motion. Never on the way into play: Continue from the title, the purple way forward
// (`way`: the docked button, or Home's panel that holds the next step) and Tip off, which redraws Game day. A tab or a
// panel that opens Game day moves like any other. Never on the first paint, on the way to the title screen, under
// reduced motion, or where the browser has no View Transitions.
export function screenMoves({ from, to, way = false, supported = false, reduced = false }) {
  if (!supported || reduced || way) return '';
  if (!from || from === 'landing' || to === 'landing' || from === to) return '';
  for (let up = parentOf(from); up; up = parentOf(up)) if (up === to) return 'back';
  return 'forward';
}

// What the flash compares: the record and the tokens, the two numbers that change by the coach's doing. The bar's
// Tokens tile (and Home's strip on a phone) flashes; the record is on Home's Season line, which does not.
export const scoreValues = s => (s ? { rec: recordOf(s).join('-'), tokens: s.tokens } : null);

// Which of the values changed on this render ('rec', 'tokens'), and the values to remember for the next one (`memo`;
// shell.js keeps it, since render() rebuilds the page). `s` is null on the title screen, which forgets them, so a new
// season never flashes. While the tokens are not on screen (`shown` false: the live game, a phone away from Home) the
// last values seen are kept, so a change made there flashes when they show again. Never on the first paint; under
// reduced motion or Fewer flashes nothing flashes, but the values are still remembered.
export function scoreFlash(prev, s, { shown = true, reduced = false, noFlash = false } = {}) {
  const now = scoreValues(s);
  if (!now) return { memo: null, keys: [] };
  if (!shown) return { memo: prev, keys: [] };
  const keys = prev && !reduced && !noFlash ? ['rec', 'tokens'].filter(k => prev[k] !== now[k]) : [];
  return { memo: now, keys };
}

// The next game's gold band (css/shell.css .gb-glint): the matchup glints once when it arrives on screen (the first
// paint after the title screen) and again when the next game changes (a game has been played). `key` is views/
// nextGame.js nextGameModel's key; none (the title screen, a finished season) forgets the last one, so a season opened
// again glints on arrival. While the matchup is not on screen (`shown` false: the live game, a phone away from Home)
// the last key seen is kept, so the change glints when it shows again. Reduced motion and Fewer flashes are playOnce's
// to refuse: the class is a glint.
export function nextGlints(prev, key, { shown = true } = {}) {
  if (!key) return { memo: null, glint: false };
  if (!shown) return { memo: prev ?? null, glint: false };
  return { memo: key, glint: prev !== key };
}
