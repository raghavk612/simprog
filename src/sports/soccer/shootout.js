// Kicks from the penalty mark: five each in turn, then one each until one scores and the other does not
// (rules.js). Each kick is a spot kick like any penalty (shot.js), with its chance; kicks.js says when they are
// decided and what each team's chance is from where they stand.
import { random } from '../../engine.js';
import { RULES, other } from './rules.js';
import { TACTICS } from './tactics.js';
import { levels } from './players.js';
import { spotKick, kickChance, kickRole, finish } from './shot.js';
import { point } from './cast.js';
import { decided, kicker } from './kicks.js';
import { penaltyMove, flairLine } from './flair.js';

const SPOT_X = 100 - (RULES.pitch.spot / RULES.pitch.length) * 100;

/* The order a team kicks in: only the players on the pitch when overtime ends (rules.js), its best outfield player
   from the mark first (in the slot he plays, as for a penalty in the match), and the keeper last, as a coach sends
   them. A team with more players than the other leaves out its weakest kickers, never its keeper, until both have
   `most`. */
function orderOf(m, side, most) {
  const { players } = m.teams[side],
    shape = TACTICS.formation[m.tactics[side].formation].slots,
    { slots } = m.lineup[side],
    outfield = slots
      .flatMap((i, s) =>
        i === null || s === 0
          ? []
          : [{ i, skill: levels(players[i], kickRole(shape, s, players[i]), 'penalty')[3] }],
      )
      .sort((a, b) => b.skill - a.skill || a.i - b.i)
      .map(k => k.i),
    keeper = slots[0] === null ? [] : [slots[0]];
  return [...outfield.slice(0, most - keeper.length), ...keeper];
}
const onPitch = (m, side) => m.lineup[side].slots.filter(i => i !== null).length;
/* The chance of each kicker in a team's order against the other team's keeper, as the kick itself will have it. */
const chancesOf = (m, teams, side, order) =>
  order.map(index =>
    kickChance(
      { att: teams[side], def: teams[other(side)] },
      m.lineup[side].slots.indexOf(index),
      m.teams[side].players[index],
    ),
  );
/** The toss, the two orders, and each kicker's chance (win probability reads them: kicks.js kicksOdds). */
export function startShootout(m, teams) {
  const first = random(m) < 0.5 ? 'home' : 'away', // the toss
    most = Math.min(onPitch(m, 'home'), onPitch(m, 'away')),
    order = { home: orderOf(m, 'home', most), away: orderOf(m, 'away', most) };
  m.shootout = {
    first,
    goals: { home: 0, away: 0 },
    taken: { home: 0, away: 0 },
    order,
    chance: { home: chancesOf(m, teams, 'home', order.home), away: chancesOf(m, teams, 'away', order.away) },
    done: false,
  };
}
/** The next kick: returns the outcome for the event. */
export function shootoutKick(m, teams) {
  const s = m.shootout,
    side = kicker(s),
    c = { att: teams[side], def: teams[other(side)] },
    index = s.order[side][s.taken[side] % s.order[side].length],
    shooter = m.teams[side].players[index],
    { chance, how } = spotKick(m, c, m.lineup[side].slots.indexOf(index), shooter),
    keeper = m.teams[other(side)].players[m.lineup[other(side)].slots[0]];
  s.taken[side]++;
  if (how === 'goal') s.goals[side]++;
  s.done = decided(s);
  return {
    ...(how === 'goal' && penaltyMove(c.att, shooter) && { flair: flairLine('panenka', shooter) }),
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
