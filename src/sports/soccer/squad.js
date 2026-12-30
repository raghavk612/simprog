// What a soccer squad picture (Game day's eleven, the Roster's board) reads besides who stands where: how ready each
// starter is, the links between neighbours in the shape, the team's rating and chemistry, the last results, where a
// card stands on Game day's pitch, and a formation's small diagram. Pure functions of the save: no DOM, no words, and
// outside ui/: the shared formation board reads it through the registry (screens.js `roster.squad`), and the season
// layer stays without the page (tests/sportChunks.test.js). Game day's own squad, with its names, is ui/squad.js.
//
// Nothing here is a new rule of the game. A player's three marks are the three things the engine already takes off
// his rating (players.js: out of his position, tired, low in spirits), read as the engine reads them: the tank he
// kicks off with and the morale he takes into the match, which carries the team's chemistry (season.js kickoffOf),
// not the week's own figures on the save. So a team in high chemistry has links to show for it, and a week's hard
// practice costs a mark only once it reaches the match. The team's chemistry is the save's own `chemistry`; the
// rating is the Roster's (screens.js chartRating).
import { TACTICS } from './tactics.js';
import { RULES } from './rules.js';
import { planOf, kickoffOf } from './season.js';

/** From these a starter is fresh enough, and in good enough spirits, for his mark: the tank he kicks off with (70 is
    a week that has left him 25 of his 100, season.js matchFitness) and the morale he takes into the match. */
export const READY = Object.freeze({ energy: 70, morale: 50 });
export const READY_MOST = 3;
/** How many results the form guide shows. */
export const FORM_GAMES = 5;
const LEVELS = ['weak', 'weak', 'fair', 'strong']; // a link is as good as the less ready of its two players

/** The save's players as they kick off, by id: each with the energy and the morale he takes into the match in place
    of his week's (season.js kickoffOf). What readyOf and squadLinks read. */
export const kickoffSquad = s => new Map(s.players.map(p => [p.id, { ...p, ...kickoffOf(s, p) }]));

/** A starter's marks in a role: { fit, fresh, spirits, points } (points 0 to READY_MOST). `player` is as he kicks
    off (kickoffSquad). */
export function readyOf(player, role) {
  const fit = player.pos === role,
    fresh = (player.energy ?? 0) >= READY.energy,
    spirits = (player.morale ?? 0) >= READY.morale;
  return { fit, fresh, spirits, points: fit + fresh + spirits };
}

/* The pitch in metres, so "near" is measured on the grass and not in the formation's 0 to 100. */
const metres = ({ x, y }) => [(x * RULES.pitch.length) / 100, (y * RULES.pitch.width) / 100];
const dist2 = ([ax, ay], [bx, by]) => (ax - bx) ** 2 + (ay - by) ** 2;
const linkCache = new Map();
/**
 * The pairs of slots that are neighbours in a formation, as indexes into its slots: [[i, j], ...] with i < j. Two
 * slots are neighbours when no third stands between them (inside the circle they span: a Gabriel graph), which links
 * a centre-back to his partner, his full-back and the midfielder in front of him, and never across a team-mate.
 */
export function linksOf(formation) {
  if (linkCache.has(formation)) return linkCache.get(formation);
  const shape = TACTICS.formation[formation];
  if (!shape) throw new Error(`soccer: unknown formation "${formation}"`);
  const at = shape.slots.map(metres),
    pairs = [];
  for (let i = 0; i < at.length; i++)
    for (let j = i + 1; j < at.length; j++) {
      const span = dist2(at[i], at[j]),
        between = at.some((p, k) => k !== i && k !== j && dist2(p, at[i]) + dist2(p, at[j]) < span);
      if (!between) pairs.push(Object.freeze([i, j]));
    }
  const frozen = Object.freeze(pairs);
  linkCache.set(formation, frozen);
  return frozen;
}

/**
 * The links of an eleven as it stands: `slots` are the players' ids in the formation's slot order (null: nobody),
 * `byId` the players as they kick off (kickoffSquad).
 * [{ a, b, from: { x, y }, to: { x, y }, level }], `a` and `b` the two ids, `from` and `to` their slots' places in
 * the formation's frame, `level` 'strong' | 'fair' | 'weak'. A link to an empty place is left out.
 */
export function squadLinks(formation, slots, byId) {
  const shape = TACTICS.formation[formation].slots,
    points = slots.map((id, i) => (byId.has(id) ? readyOf(byId.get(id), shape[i].role).points : null));
  return linksOf(formation).flatMap(([i, j]) =>
    points[i] === null || points[j] === null
      ? []
      : [
          {
            a: slots[i],
            b: slots[j],
            from: { x: shape[i].x, y: shape[i].y },
            to: { x: shape[j].x, y: shape[j].y },
            level: LEVELS[Math.min(points[i], points[j])],
          },
        ],
  );
}
/** How many of an eleven's links are strong. */
export const strongOf = links => links.filter(link => link.level === 'strong').length;

/** The last results, the oldest first: 'W' | 'D' | 'L' each (a forfeit is a loss). */
export const formOf = s => (s.results ?? []).slice(-FORM_GAMES).map(r => (r.tied ? 'D' : r.won ? 'W' : 'L'));

/* The formation's furthest places, by which a card's place on Game day's pitch is measured: the keeper's line to the
   most advanced striker along it, the widest wing-back to the other across it. */
const SPAN = (() => {
  const all = Object.values(TACTICS.formation).flatMap(f => f.slots),
    of = key => [Math.min(...all.map(p => p[key])), Math.max(...all.map(p => p[key]))];
  return { x: of('x'), y: of('y') };
})();
/**
 * Game day's pitch, lying on its side (a laptop) and standing up (a phone), each in hundredths of the pitch's own
 * width: how tall the pitch is, a card's width and height, and the grass kept clear around the cards. css/squad.css
 * draws the pitch and the cards to these (its .scp-pitch and .sq-card say the same numbers); the sizes are chosen so
 * that in every formation no card stands over another (tests/soccerSquad.test.js measures all five).
 */
export const PITCH = Object.freeze({
  lying: Object.freeze({ height: 70, card: Object.freeze([10.5, 13]), margin: 1.2 }),
  standing: Object.freeze({ height: 154, card: Object.freeze([17, 21]), margin: 1.5 }),
});
const share = (v, [lo, hi]) => (hi > lo ? (v - lo) / (hi - lo) : 0.5);
const round2 = n => Math.round(n * 100) / 100;
/**
 * Where a slot's card is centred on Game day's pitch, as percentages of the pitch's box: `lying` { x, y } with the
 * own goal on the left, `standing` { x, y } with it at the foot. The cards reach the box's margins and no further.
 */
export function spotAt({ x, y }) {
  const along = share(x, SPAN.x),
    across = share(y, SPAN.y),
    place = (t, size, box, margin) => ((size / 2 + margin + t * (box - size - 2 * margin)) / box) * 100,
    { lying: l, standing: s } = PITCH;
  return {
    lying: {
      x: round2(place(along, l.card[0], 100, l.margin)),
      y: round2(place(across, l.card[1], l.height, l.margin)),
    },
    standing: {
      x: round2(place(across, s.card[0], 100, s.margin)),
      y: round2(place(1 - along, s.card[1], s.height, s.margin)),
    },
  };
}

/** A formation as a few dots, attacking upward: [{ x, y }] in a 0 to 100 box (x across, y from the top). */
export const glyphOf = formation =>
  TACTICS.formation[formation].slots.map(({ x, y }) => ({
    x: round2(8 + share(y, SPAN.y) * 84),
    y: round2(92 - share(x, SPAN.x) * 84),
  }));

/** The formations a coach may choose, in the plan's order: [{ key, label, on, dots }]. */
export const formationsOf = s => {
  const now = planOf(s).formation;
  return Object.keys(TACTICS.formation).map(key => ({
    key,
    label: TACTICS.formation[key].label,
    on: key === now,
    dots: glyphOf(key),
  }));
};

/**
 * The Roster board's squad, of the eleven the save holds (s.depth: the one the board draws): the formations to
 * choose from, the links between its starters, how ready each is, and the team's chemistry.
 * { formations, links, strong, ready: Map(id → readyOf), chemistry, locked }.
 */
export function boardSquad(s) {
  const depth = s.depth ?? null,
    byId = kickoffSquad(s),
    shape = depth ? TACTICS.formation[depth.formation].slots : [],
    links = depth ? squadLinks(depth.formation, depth.slots, byId) : [],
    ready = new Map(
      (depth?.slots ?? []).flatMap((id, i) =>
        byId.has(id) ? [[id, readyOf(byId.get(id), shape[i].role)]] : [],
      ),
    );
  return {
    formations: formationsOf(s),
    links,
    strong: strongOf(links),
    ready,
    chemistry: Math.round(s.chemistry ?? 0),
    locked: !!(s.match || s.finished),
  };
}
