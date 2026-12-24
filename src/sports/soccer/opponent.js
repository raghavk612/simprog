// A generated opponent: a full squad for a team rating, the same for the same name, rating and seed.
import { random } from '../../engine.js';
import { RULES } from './rules.js';
import { ATTRS, ROLE_WEIGHTS, roleRating } from './players.js';
import { FIRST_NAMES, LAST_NAMES, REAL_NAMES } from './names.js';
import { scramble } from './seed.js';

/* The first 18 are an eleven that can line up in any of the five formations, a second keeper and cover for each
   line; a bigger school adds depth in this order. A squad is 18–24 players. */
const CORE = [
  ...['GK', 'CB', 'CB', 'FB', 'FB', 'DM', 'CM', 'CM', 'AM', 'W', 'W', 'ST', 'ST'],
  ...['GK', 'CB', 'CM', 'W', 'ST'],
];
const DEPTH = ['FB', 'DM', 'CB', 'AM', 'CM', 'ST'];
const STARTERS = { GK: 1, CB: 2, FB: 2, DM: 1, CM: 2, AM: 1, W: 2, ST: 2 };
/* Shirt numbers by custom, not by rule (NFHS 4-1 only asks for a number on the shirt): 1 for the keeper, low
   numbers at the back, 9, 10 and 11 up front; when those are taken, any number to 30. */
const NUMBERS = {
  GK: [1, 13, 18],
  CB: [4, 5, 15],
  FB: [2, 3, 12],
  DM: [6, 14],
  CM: [8, 16, 20],
  AM: [10, 17],
  W: [7, 11, 19],
  ST: [9, 21, 22],
};
const SPARE = [23, 30];
const GEN = {
  starter: 1.5,
  backup: -5,
  deeper: -2,
  noise: 3,
  offRole: [30, 58],
  untrained: [8, 30],
  weak: 49, // no player of a squad the season makes is rated under this (season.js LEVEL, the deepest backup)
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
  let number = NUMBERS[pos].find(n => !used.has(n));
  if (number === undefined) {
    const free = [];
    for (let n = SPARE[0]; n <= SPARE[1]; n++) if (!used.has(n)) free.push(n);
    number = free[Math.floor(random(s) * free.length)];
  }
  used.add(number);
  return number;
}
function nameFor(s, used) {
  for (;;) {
    const name = `${FIRST_NAMES[Math.floor(random(s) * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(random(s) * LAST_NAMES.length)]}`;
    if (used.has(name) || REAL_NAMES.includes(name)) continue; // never a real player's name
    used.add(name);
    return name;
  }
}
/* Attributes for a position at a target rating: the ones the position is played with sit near the target, the
   rest well below (stamina, which every outfield player needs, in between), then the important ones are shifted
   so the rating at the position is the target exactly. Under `GEN.weak` the rest shrink with the player: a weak
   player is still more at home in his own position than anywhere else (and a weak keeper still the one in goal). */
function attrsFor(s, pos, target) {
  const weights = ROLE_WEIGHTS[pos],
    scale = Math.min(1, target / GEN.weak),
    attrs = {};
  for (const key of ATTRS) {
    // a keeper has not trained shooting any more than the others have trained in goal (drawn in the same place of
    // the stream as before, so every other number of the squad is what it was)
    const untrained = pos === 'GK' && key === 'finishing',
      low = untrained
        ? GEN.untrained
        : key === 'stamina' && pos !== 'GK'
          ? [target - 14, target - 2]
          : GEN.offRole;
    attrs[key] = weights[key]
      ? target + between(s, -GEN.noise, GEN.noise)
      : between(s, ...low) * (low === GEN.offRole ? scale : 1);
  }
  if (pos !== 'GK') attrs.goalkeeping = between(s, ...GEN.untrained) * scale; // nobody but a keeper has trained in goal
  const shift = target - roleRating({ attrs }, pos);
  for (const key of ATTRS) attrs[key] = Math.round(clamp(attrs[key] + (weights[key] ? shift : 0), 1, 99));
  return attrs;
}

export function makeOpponent(name, rating, seed) {
  const s = { seed: scramble((seed >>> 0) ^ hash(name)) },
    tag = s.seed.toString(36),
    size = clamp(CORE.length + Math.floor(random(s) * (DEPTH.length + 1)), CORE.length, RULES.rosterMax),
    positions = [...CORE, ...DEPTH].slice(0, size),
    seen = {},
    numbers = new Set(),
    names = new Set();
  const players = positions.map((pos, i) => {
    const depth = (seen[pos] = (seen[pos] ?? 0) + 1) - STARTERS[pos],
      level = depth <= 0 ? GEN.starter : GEN.backup + GEN.deeper * (depth - 1),
      target = clamp(rating + level + between(s, -GEN.noise, GEN.noise), 5, 97),
      player = { id: `sc${tag}-${i + 1}`, name: nameFor(s, names), number: numberFor(s, pos, numbers), pos };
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
