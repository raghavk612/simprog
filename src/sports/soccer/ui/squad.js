// Game day's squad (views/pregame.js): the eleven the standing plan starts now as cards, with what joins them. Pure:
// the shapes, the marks and the links are ../squad.js's; this adds each player's figures and the name his card prints.
import * as E from '../../../engine.js';
import { tierOf } from '../../../tiers.js';
import { TACTICS } from '../tactics.js';
import { depthChart } from '../season.js';
import { boardNames, boardLabel } from '../../../ui/views/boardName.js';
import { kickoffSquad, readyOf, squadLinks, strongOf, formOf, spotAt } from '../squad.js';

/**
 * Game day's squad: the eleven the standing plan starts now, as cards, with what joins them.
 *
 *   formation   the plan's formation
 *   players     [{ id, slot, name, label, number, pos, role, x, y, fit, ovr, tier, energy, ready, captain, spot,
 *               player }]: `ready` is readyOf, `spot` spotAt, `player` the save's own player (for his portrait)
 *   links       squadLinks of that eleven
 *   strong      how many of them are strong
 *   bench       the substitutes' count
 *   chemistry   the team's chemistry, a whole number from 0 to 100
 *   form        formOf
 *
 * Null when fewer than seven may play (nothing can be picked).
 */
export function squadOf(s) {
  const depth = depthChart(s);
  if (!depth) return null;
  const shape = TACTICS.formation[depth.formation].slots,
    byId = new Map(s.players.map(p => [p.id, p])),
    atKickoff = kickoffSquad(s),
    labelOf = boardNames(s.players.map(p => p.name)),
    players = depth.slots.flatMap((id, slot) => {
      const p = byId.get(id);
      if (!p) return [];
      const { role, x, y } = shape[slot],
        ovr = E.ratings(p).ovr;
      return [
        {
          id,
          slot,
          name: p.name,
          label: boardLabel(labelOf(p.name)),
          number: p.number,
          pos: p.pos,
          role,
          x,
          y,
          fit: p.pos === role,
          ovr,
          tier: tierOf(ovr),
          energy: p.energy,
          ready: readyOf(atKickoff.get(id), role),
          captain: s.captain === id,
          spot: spotAt({ x, y }),
          player: p,
        },
      ];
    }),
    links = squadLinks(depth.formation, depth.slots, atKickoff);
  return {
    formation: depth.formation,
    players,
    links,
    strong: strongOf(links),
    bench: depth.bench.length,
    chemistry: Math.round(s.chemistry ?? 0),
    form: formOf(s),
  };
}
