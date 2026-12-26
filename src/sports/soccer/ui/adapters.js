// What the soccer game-day page reads from a soccer save before the kick-off, by the shapes of
// docs/multisport/season-api.md: the next match on the schedule, the coach's standing plan and the eleven it picks.
// Pure: game.js (the app) and soccer-preview.html (the dev page) both hand these to the page as its host.
import { TACTICS } from '../tactics.js';
import { planOf, depthChart, shortName, knockout } from '../season.js';
import { boardNames, boardLabel } from '../../../ui/views/boardName.js';

/** The plan's groups a coach sets before a match, in the page's order, each with the engine's own choices. */
export const PLAN_GROUPS = Object.freeze({
  formation: Object.keys(TACTICS.formation),
  pressing: ['low', 'mid', 'high'],
  line: ['low', 'mid', 'high'],
  tempo: ['slow', 'normal', 'fast'],
  width: ['narrow', 'balanced', 'wide'],
});
/* A record as every soccer page writes one: wins, draws, losses (src/sports/screens.js recordOf, the league table). */
const record = (w, l, t) => `${w}–${t}–${l}`;

/**
 * The next match for the page before kick-off, or null when none is left. `kangs` is the coach's team ({ name,
 * short }, from the season layer's match.team(s)); `words` turns the schedule's date, match type and playoff round
 * into the language's ({ date(text), type(text), round(id) }).
 */
export function nextGameOf(s, kangs, words = {}) {
  const g = s?.finished ? null : s?.schedule?.[s.week];
  if (!g?.opponent) return null;
  const say = (fn, text) => (text && fn ? fn(text) : (text ?? '')),
    row = s.standings?.[g.opponent];
  return {
    kangs: {
      name: kangs.name,
      short: kangs.short ?? shortName(kangs.name),
      record: record(s.wins ?? 0, s.losses ?? 0, s.ties ?? 0),
    },
    opp: {
      name: g.opponent,
      short: shortName(g.opponent),
      record: row ? record(row.w, row.l, row.t ?? 0) : '',
    },
    home: g.home !== false,
    when: [say(words.date, g.date), g.time].filter(Boolean).join(', '),
    venue: g.venue ?? '',
    type: g.round ? say(words.round, g.round) : say(words.type, g.type),
    playoff: knockout(g),
  };
}

export { planOf };
/** Sets one choice of the plan in the save (a new `tactics` object); a group or a key the engine lacks is refused. */
export function setPlanOf(s, group, key) {
  if (!Object.hasOwn(PLAN_GROUPS, group) || !PLAN_GROUPS[group].includes(key))
    throw new Error(`soccer: unknown plan choice "${group}.${key}"`);
  s.tactics = { ...planOf(s), [group]: key };
}

/**
 * The eleven the standing plan would start now, for the page's picture of it: { formation, players: [{ id, name,
 * label, number, pos, role, x, y, fit }] } in the formation's own frame (x: 0 the own goal line; y: 0 the left
 * touchline), `label` the name printed under him (his surname, with his initial where the squad has it twice:
 * ui/views/boardName.js), `fit` false for a player out of his position; or null when fewer than seven may play.
 */
export function elevenOf(s) {
  const depth = depthChart(s);
  if (!depth) return null;
  const shape = TACTICS.formation[depth.formation].slots,
    labelOf = boardNames(s.players.map(p => p.name));
  return {
    formation: depth.formation,
    players: depth.slots.flatMap((id, slot) => {
      const p = s.players.find(x => x.id === id);
      if (!p) return [];
      const { role, x, y } = shape[slot];
      return [
        {
          id,
          name: p.name,
          label: boardLabel(labelOf(p.name)),
          number: p.number,
          pos: p.pos,
          role,
          x,
          y,
          fit: p.pos === role,
        },
      ];
    }),
    bench: depth.bench.length,
  };
}
