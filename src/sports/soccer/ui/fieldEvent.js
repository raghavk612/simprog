// The soccer engine's field adapter: an engine event as the 2D field view draws it (docs/multisport/field2d.md). The
// engine's paths and kinds are already the soccer renderer's (src/ui/field2d/soccer.js), so the record is handed over
// as it is, with one thing beside it: `shape`, where each player of both elevens stands as the match is now, from
// the formation's own slots (tactics.js). Nothing is invented and the engine's event is never changed. Pure.
//
//   shapeOf(m)             { home, away }: [{ id, x, y, keeper }] in pitch units, or null once the kicks have begun
//   toFieldEvent(m, event) the event for view.play(), with the shape as it stands
//   toFieldEvents(m)       the match so far for view.reset(): the last event carries the shape; before the first,
//                          the two elevens lined up
//   rosterOf(m)            id -> { number, name, side, pos }, for the dots and the names
import { TACTICS } from '../tactics.js';
import { SIDES } from '../rules.js';

const KEEPER_SLOT = 0;
/** The kind of the record that stands for a match not yet kicked off (toFieldEvents): it is no event of the engine's. */
export const LINED_UP = 'lineup';

/** Where both elevens stand: each slot of the formation that has a player, turned to the pitch (home attacks left to
    right, so away's own frame is turned round). Null during kicks from the mark: only the kicker and the keeper are
    on the pitch's picture then. */
export function shapeOf(m) {
  if (m.shootout) return null;
  const shape = {};
  for (const side of SIDES) {
    const slots = TACTICS.formation[m.tactics[side].formation].slots,
      { players } = m.teams[side];
    shape[side] = m.lineup[side].slots.flatMap((index, slot) => {
      if (index === null) return [];
      const { x, y } = slots[slot];
      return [
        {
          id: players[index].id,
          x: side === 'home' ? x : 100 - x,
          y: side === 'home' ? y : 100 - y,
          keeper: slot === KEEPER_SLOT,
        },
      ];
    });
  }
  return shape;
}

/** An engine event for the view: with the shape as the match stands (call it straight after step(m)). */
export function toFieldEvent(m, event) {
  const shape = event && event.kind !== 'pk' ? shapeOf(m) : null;
  return shape ? { ...event, shape } : event;
}

/** The match so far, for view.reset(): the events as they are, the last one with the shape. Before the first event
    it is one record with no place on the pitch and no words, only the shape: the two elevens lined up to kick off. */
export function toFieldEvents(m) {
  if (!m.events.length) return [{ kind: LINED_UP, side: null, players: [], shape: shapeOf(m) }];
  const last = m.events.length - 1;
  return m.events.map((event, i) => (i === last ? toFieldEvent(m, event) : event));
}

/** Every player of the match by id: { number, name, side, pos }. */
export function rosterOf(m) {
  const roster = new Map();
  for (const side of SIDES)
    for (const p of m.teams[side].players)
      roster.set(p.id, { number: p.number, name: p.name, side, pos: p.pos });
  return roster;
}
