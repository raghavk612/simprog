// What the football game-day page reads from a football save before the kickoff, by the shapes of
// docs/multisport/season-api.md: the next game on the schedule and the coach's standing game plan. Pure: game.js
// (the app) and football-preview.html (the dev page) both hand these to the page as its host.
import { ROUND_IDS } from '../../season.js';
import { TACTICS, DEFAULT_TACTICS } from '../tactics.js';
import { PLAN_GROUPS } from './views/pregame.js';
import { resultsReport } from './views/results.js';

const SHORT_MAX = 4;
/** A team's short name as the engine makes one (opponent.js): initials, or the first three letters. */
export function shortName(name) {
  const words = String(name).trim().split(/\s+/);
  return (words.length > 1 ? words.map(w => w[0]).join('') : words[0].slice(0, 3))
    .toUpperCase()
    .slice(0, SHORT_MAX);
}
const record = line => (line ? `${line.w}–${line.l}` : '');
/** The locale key of a playoff round's name (../../season.js ROUND_IDS) as the Bracket names it, bracket.round.0 to .3
 *  from Round 1 to the Final (src/ui/views/climb.js), so Game day and the Bracket call one game by one name. */
export const roundKey = id => `bracket.round.${ROUND_IDS.indexOf(id)}`; // a save's round is one of them (validSave)

/**
 * The next game for the page before kickoff, or null when none is left. `kangs` is the coach's team ({ name, short },
 * from the season layer's match.team(s)); `words` turns the schedule's date, game type and playoff round into the
 * language's ({ date(text), type(text), round(id) }). A playoff row's round (../../season.js ROUND_IDS) is named in
 * place of its type, the schedule's generic 'Postseason'.
 */
export function nextGameOf(s, kangs, words = {}) {
  const g = s?.finished ? null : s?.schedule?.[s.week];
  if (!g?.opponent) return null;
  const say = (fn, text) => (text && fn ? fn(text) : (text ?? ''));
  return {
    kangs: {
      name: kangs.name,
      short: kangs.short ?? shortName(kangs.name),
      record: `${s.wins ?? 0}–${s.losses ?? 0}`,
    },
    opp: { name: g.opponent, short: shortName(g.opponent), record: record(s.standings?.[g.opponent]) },
    home: g.home !== false,
    when: [say(words.date, g.date), g.time].filter(Boolean).join(', '),
    venue: g.venue ?? '',
    type: g.round && words.round ? words.round(g.round) : say(words.type, g.type),
  };
}

/** The standing game plan: the save's `tactics`, with the engine's defaults for whatever it leaves out. */
export function planOf(s) {
  const plan = {};
  for (const group of Object.keys(PLAN_GROUPS)) {
    const set = s?.tactics?.[group];
    plan[group] = Object.hasOwn(TACTICS[group], set ?? '') ? set : DEFAULT_TACTICS[group];
  }
  return plan;
}
/** Sets one choice of the plan in the save (a new `tactics` object); a group or a key the engine lacks is refused. */
export function setPlanOf(s, group, key) {
  if (!Object.hasOwn(PLAN_GROUPS, group) || !PLAN_GROUPS[group].includes(key))
    throw new Error(`football: unknown plan choice "${group}.${key}"`);
  s.tactics = { ...s.tactics, [group]: key };
}

/**
 * Settles the finished game through the season layer's `finish(s)` and keeps the results dialog's report on
 * s.lastGame, read from the match before `finish` clears it, so the dialog can be opened again later (game day before
 * the next kickoff). Returns s.lastGame. With no game on, `finish` refuses in its own words.
 */
export function finishWithReport(s, finish) {
  const report = s?.match?.m ? resultsReport(s.match.m, s.match.kangs) : null,
    last = finish(s);
  s.lastGame = report ? { ...last, report } : last;
  return s.lastGame;
}
