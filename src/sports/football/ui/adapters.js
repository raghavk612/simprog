// What the football game-day page reads from a football save before the kickoff, by the shapes of
// docs/multisport/season-api.md: the next game on the schedule and the coach's standing game plan. Pure: game.js
// (the app) and football-preview.html (the dev page) both hand these to the page as its host.
import { TACTICS, DEFAULT_TACTICS } from '../tactics.js';
import { PLAN_GROUPS } from './views/pregame.js';

const SHORT_MAX = 4;
/** A team's short name as the engine makes one (opponent.js): initials, or the first three letters. */
export function shortName(name) {
  const words = String(name).trim().split(/\s+/);
  return (words.length > 1 ? words.map(w => w[0]).join('') : words[0].slice(0, 3))
    .toUpperCase()
    .slice(0, SHORT_MAX);
}
const record = line => (line ? `${line.w}–${line.l}` : '');

/**
 * The next game for the page before kickoff, or null when none is left. `kangs` is the coach's team ({ name, short },
 * from the season layer's match.team(s)); `words` turns the schedule's date and game type into the language's
 * ({ date(text), type(text) }).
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
    type: say(words.type, g.type),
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
