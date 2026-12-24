// Kicks from the penalty mark: five each in turn, then one each until one scores and the other does not
// (rules.js). Each kick is a spot kick like any penalty (shot.js), with its chance.
import { random } from '../../engine.js';
import { RULES, other } from './rules.js';
import { levels } from './players.js';
import { spotKick, finish } from './shot.js';
import { point } from './cast.js';

const SPOT_X = 100 - (RULES.pitch.spot / RULES.pitch.length) * 100;

/* The order a team kicks in: its best from the mark first, from everyone who has not been sent off (kickers need
   not have been on the pitch at the end). */
function orderOf(m, side) {
  const { players } = m.teams[side],
    off = m.lineup[side].off;
  return players
    .map((p, i) => [levels(p, p.pos, 'penalty')[3], i])
    .filter(([, i]) => !off.includes(i))
    .sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .map(([, i]) => i);
}
export function startShootout(m) {
  const first = random(m) < 0.5 ? 'home' : 'away'; // the toss
  m.shootout = {
    first,
    goals: { home: 0, away: 0 },
    taken: { home: 0, away: 0 },
    order: { home: orderOf(m, 'home'), away: orderOf(m, 'away') },
    done: false,
  };
}
/* Decided: in the first five, one team cannot be caught with the kicks the other has left; beyond them (sudden
   death), only after equal kicks, with one team ahead. */
function decided({ goals, taken }) {
  const n = RULES.shootout.kicks;
  if (taken.home <= n && taken.away <= n)
    for (const side of ['home', 'away']) {
      const rival = other(side);
      if (goals[side] > goals[rival] + (n - taken[rival])) return true;
    }
  return taken.home === taken.away && taken.home >= n && goals.home !== goals.away;
}

/** The next kick: returns the outcome for the event. */
export function shootoutKick(m, teams) {
  const s = m.shootout,
    side = s.taken[s.first] <= s.taken[other(s.first)] ? s.first : other(s.first),
    c = { att: teams[side], def: teams[other(side)] },
    index = s.order[side][s.taken[side] % s.order[side].length],
    shooter = m.teams[side].players[index],
    { chance, how } = spotKick(m, c, m.lineup[side].slots.indexOf(index), shooter),
    keeper = m.teams[other(side)].players[m.lineup[other(side)].slots[0]];
  s.taken[side]++;
  if (how === 'goal') s.goals[side]++;
  s.done = decided(s);
  return {
    kind: 'pk',
    side,
    from: 'shootout',
    stem: `pk.${how}`,
    params: { name: shooter.name, ...(keeper && { keeper: keeper.name }) },
    players: [shooter.id, ...(keeper ? [keeper.id] : [])],
    chance,
    xg: chance.base,
    path: [point(SPOT_X, 50, 0, 'shot'), finish(m, how, SPOT_X, 50, 0.6)],
    shootout: { home: s.goals.home, away: s.goals.away },
  };
}
