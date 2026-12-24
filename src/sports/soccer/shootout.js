// Kicks from the penalty mark: five each in turn, then one each until one scores and the other does not
// (rules.js). Each kick is a spot kick like any penalty (shot.js), with its chance.
import { random } from '../../engine.js';
import { RULES, other } from './rules.js';
import { TACTICS } from './tactics.js';
import { levels } from './players.js';
import { spotKick, finish } from './shot.js';
import { point } from './cast.js';

const SPOT_X = 100 - (RULES.pitch.spot / RULES.pitch.length) * 100;

/* The order a team kicks in: only the players on the pitch when overtime ends (rules.js), its best from the mark
   first (in the slot he plays, as for a penalty in the match). A team with more of them than the other leaves out
   its weakest kickers, never its keeper, until both have `most`. */
function orderOf(m, side, most) {
  const { players } = m.teams[side],
    shape = TACTICS.formation[m.tactics[side].formation].slots,
    ranked = m.lineup[side].slots
      .flatMap((i, s) =>
        i === null ? [] : [{ i, keeper: s === 0, skill: levels(players[i], shape[s].role, 'penalty')[3] }],
      )
      .sort((a, b) => b.skill - a.skill || a.i - b.i),
    outfield = ranked.filter(k => !k.keeper),
    left = new Set(outfield.slice(outfield.length - Math.max(0, ranked.length - most)));
  return ranked.filter(k => !left.has(k)).map(k => k.i);
}
const onPitch = (m, side) => m.lineup[side].slots.filter(i => i !== null).length;
export function startShootout(m) {
  const first = random(m) < 0.5 ? 'home' : 'away', // the toss
    most = Math.min(onPitch(m, 'home'), onPitch(m, 'away'));
  m.shootout = {
    first,
    goals: { home: 0, away: 0 },
    taken: { home: 0, away: 0 },
    order: { home: orderOf(m, 'home', most), away: orderOf(m, 'away', most) },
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
