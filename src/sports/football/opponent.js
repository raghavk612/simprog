// A generated opponent: a full roster for a team rating, the same for the same name, rating and seed.
import { random } from '../../engine.js';
import { RULES } from './rules.js';
import { ATTRS, ROLE_WEIGHTS, roleRating } from './players.js';
import { FIRST_NAMES, LAST_NAMES } from './names.js';
import { scramble } from './seed.js';

/* The first 24 are the two starting elevens, a kicker and a second running back; a bigger school adds depth in
   this order. A roster is 24–38 players (RULES.rosterMin–rosterMax allows 22–40). */
const CORE = [
  ...['QB', 'RB', 'WR', 'WR', 'WR', 'TE', 'OL', 'OL', 'OL', 'OL', 'OL'],
  ...['DL', 'DL', 'DL', 'DL', 'LB', 'LB', 'LB', 'CB', 'CB', 'S', 'S'],
  ...['K', 'RB'],
];
const DEPTH = ['P', 'QB', 'OL', 'DL', 'LB', 'WR', 'CB', 'OL', 'S', 'DL', 'TE', 'RB', 'LB', 'WR'];
const STARTERS = { QB: 1, RB: 1, WR: 3, TE: 1, OL: 5, DL: 4, LB: 3, CB: 2, S: 2, K: 1, P: 1 };
/* Jersey numbers by position. NFHS 7-2-5 requires 50–79 on the five interior linemen; the rest is custom. */
const NUMBERS = {
  QB: [1, 19],
  K: [1, 19],
  P: [1, 19],
  WR: [1, 19, 80, 89],
  RB: [20, 49],
  CB: [20, 49],
  S: [20, 49],
  TE: [80, 89],
  OL: [50, 79],
  DL: [50, 79, 90, 99],
  LB: [40, 59],
};
const GEN = {
  starter: 1.5,
  backup: -5,
  deeper: -2,
  noise: 3,
  offRole: [30, 58],
  energy: [92, 100],
  morale: [55, 75],
};

const between = (s, lo, hi) => lo + random(s) * (hi - lo);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function numberFor(s, pos, used) {
  const ranges = NUMBERS[pos],
    free = [];
  for (let r = 0; r < ranges.length; r += 2)
    for (let n = ranges[r]; n <= ranges[r + 1]; n++) if (!used.has(n)) free.push(n);
  for (let n = 1; !free.length && n <= 99; n++) if (!used.has(n)) free.push(n);
  const number = free[Math.floor(random(s) * free.length)];
  used.add(number);
  return number;
}
function nameFor(s, used) {
  for (;;) {
    const name = `${FIRST_NAMES[Math.floor(random(s) * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(random(s) * LAST_NAMES.length)]}`;
    if (used.has(name)) continue;
    used.add(name);
    return name;
  }
}
/* Attributes for a position at a target rating: the ones the position is played with sit near the target, the
   rest well below, then the important ones are shifted so the rating at the position is the target exactly. */
function attrsFor(s, pos, target) {
  const weights = ROLE_WEIGHTS[pos],
    attrs = {};
  for (const key of ATTRS)
    attrs[key] = weights[key] ? target + between(s, -GEN.noise, GEN.noise) : between(s, ...GEN.offRole);
  const shift = target - roleRating({ attrs }, pos);
  for (const key of ATTRS) attrs[key] = Math.round(clamp(attrs[key] + (weights[key] ? shift : 0), 1, 99));
  return attrs;
}

export function makeOpponent(name, rating, seed) {
  const s = { seed: scramble((seed >>> 0) ^ hash(name)) },
    tag = s.seed.toString(36),
    size = clamp(CORE.length + Math.floor(random(s) * (DEPTH.length + 1)), RULES.rosterMin, RULES.rosterMax),
    positions = [...CORE, ...DEPTH].slice(0, size),
    seen = {},
    numbers = new Set(),
    names = new Set();
  const players = positions.map((pos, i) => {
    const depth = (seen[pos] = (seen[pos] ?? 0) + 1) - STARTERS[pos],
      level = depth <= 0 ? GEN.starter : GEN.backup + GEN.deeper * (depth - 1),
      target = clamp(rating + level + between(s, -GEN.noise, GEN.noise), 5, 97),
      player = { id: `fb${tag}-${i + 1}`, name: nameFor(s, names), number: numberFor(s, pos, numbers), pos };
    player.attrs = attrsFor(s, pos, target);
    player.ovr = Math.round(roleRating(player, pos));
    player.energy = Math.round(between(s, ...GEN.energy));
    player.morale = Math.round(between(s, ...GEN.morale));
    return player;
  });
  const words = name.trim().split(/\s+/),
    short = (words.length > 1 ? words.map(w => w[0]).join('') : name.slice(0, 3)).toUpperCase().slice(0, 4);
  return { name, short, side: 'away', rating, players };
}
