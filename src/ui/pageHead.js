// What a page's header shows besides its own title and sub-line, and when it slides in. No DOM here, so tests import it;
// markup.js header() draws it and shell.js render() decides the entrance.
import * as E from '../engine.js';
import { navGroup } from './nav.js';
import { otherSport, opponentRating } from '../sports/screens.js';

// The groups with a header render (public/images/ui/hero-<group>.avif/.webp, 480 × 270 and @2x).
export const HERO_GROUPS = ['week', 'team', 'season', 'shop'];
// Pages without the shared header: Home and the title screen keep the gym. The live game and its replays draw one, which
// body.live-match hides (theme.css), so the page keeps its h1.
const NO_HEAD = ['home', 'landing'];

// Up to three numbers of the page's own, never one the bar or Home shows (record, tokens, the game count), nor one
// the page itself shows. Each has a translation key for its label. Prep: the next opponent's strength as the game
// model counts it (E.modelSnapshot), so it matches Game day. The rotation's energy is on Prep's board, before and
// after the planned days (views/prepBoard.js), so the header does not say it again.
export function headChips(v, s) {
  if (v !== 'practice' || s.finished) return [];
  // another sport's opponent is rated by its season layer: the number its game is played at
  if (otherSport(s)) return [{ id: 'opp', label: 'head.opp', value: opponentRating(s) }];
  return [{ id: 'opp', label: 'head.opp', value: Math.round(E.modelSnapshot(s).rating) }];
}
// The rotation's energy and morale for the next game as the game model counts them (E.modelSnapshot: buffs and pending
// next-game modifiers in, such as a press-room answer; the bench out). Prep's energy meter and Game day's readiness
// rows both show these, so the same label never carries two numbers.
export function readyFigures(s) {
  const M = E.modelSnapshot(s);
  return { energy: Math.round(M.energy), morale: Math.round(M.morale) };
}

// The one page of each group that shows the group's render at its header's end: the page the picture says something
// about (the clipboard on Prep, the trophy on Standings), never the same picture on every page of a section. The Locker
// room and Staff have a room behind them instead, and the hubs draw their own panels.
export const HERO_PAGES = { practice: 'week', roster: 'team', standings: 'season', recruit: 'shop' };

// The header's model: the group's render (only on the group's HERO_PAGES page, '' elsewhere) and the chips. null where
// the page has no header.
export function headModel(v, s) {
  if (NO_HEAD.includes(v)) return null;
  // the renders are basketball's (a ball rack, a jersey): another sport's header has none
  const group = otherSport(s) ? null : HERO_PAGES[v];
  return { hero: group && group === navGroup(v) ? `hero-${group}` : '', chips: headChips(v, s) };
}

// The entrance (the title slides in) plays once, when render() draws a different page than last time:
// never on a re-render of the same page, never on the way to play (the purple way forward, Continue from the title, or
// Game day, where Tip off is), never on the first paint, and never under reduced motion.
export function headEnters({ from, to, way = false, reduced = false }) {
  if (!from || from === to || from === 'landing') return false;
  if (way || reduced) return false;
  return !NO_HEAD.includes(to) && to !== 'game';
}
