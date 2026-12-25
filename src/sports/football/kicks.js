// The kicking game: kickoffs, punts, field goals and the kicked extra point.
import { random } from '../../engine.js';
import { RULES, fgBase, fgDistance, other } from './rules.js';
import { unit, rated } from './players.js';
import { factors } from './chance.js';
import { credit, creditTeam } from './stats.js';
import { point } from './plays.js';

/* An average school kicker (kicking 70) sends a kickoff 42 yards and a punt 33 (KICK.*.dist); each kicking point
   adds 0.7 of a yard to a kickoff and 0.4 to a punt (perPoint). Returns are short, and a kick that reaches the end
   zone is dead there (NFHS 8-5-3: a touchback, also for a field goal that misses). */
export const KICK = {
  par: 70,
  kickoff: { dist: 42, perPoint: 0.7, spread: 9, min: 22, max: 65, retMin: 4, ret: 9 },
  onside: { recover: 0.15, travel: [10, 14] },
  punt: {
    dist: 33,
    perPoint: 0.4,
    spread: 7,
    min: 12,
    max: 58,
    returned: 0.45,
    ret: 6,
    pin: 0.6,
    pinAt: [90, 98],
  },
  fg: { perPoint: 0.005, lo: 0.01, hi: 0.97 },
  returner: 0.004, // the share of extra return yards per point the returner is better than the kicking team
  broken: { chance: 0.025, min: 20, mean: 25 }, // now and then a returner breaks clear
};
const MIDDLE = RULES.fieldWidth / 2;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const expo = (m, mean) => -mean * Math.log(1 - random(m));
const whole = (m, lo, hi) => lo + Math.floor(random(m) * (hi - lo + 1));
const player = (m, side, slot) => m.teams[side].players[m.lineup[side][slot]];
const PAR = [KICK.par, KICK.par, KICK.par, KICK.par];

const leg = (kicker, role) => unit([[kicker, role]])[3];
function kickYards(m, kicker, role, k) {
  const yards = k.dist + (leg(kicker, role) - KICK.par) * k.perPoint + (random(m) * 2 - 1) * k.spread;
  return clamp(Math.round(yards), k.min, k.max);
}
function returnYards(m, returner, kicking, mean) {
  const edge = rated(returner, 'RB') - m.strength[kicking];
  const yards = Math.floor(expo(m, mean * clamp(1 + KICK.returner * edge, 0.6, 1.5)));
  if (random(m) >= KICK.broken.chance) return yards;
  return yards + KICK.broken.min + Math.floor(expo(m, KICK.broken.mean));
}

/** The chance (not yet rolled) that `side` makes a field goal snapped at `yardLine`. */
export function fgChance(m, side, yardLine) {
  const f = factors();
  f.match('kicker', KICK.fg.perPoint, unit([[player(m, side, 'k'), 'K']]), PAR, true);
  return f.chance(fgBase(fgDistance(yardLine)), KICK.fg.lo, KICK.fg.hi);
}

export function kickoff(m, side, onside) {
  const kicker = player(m, side, 'k'),
    receiving = other(side),
    returner = player(m, receiving, 'kr'),
    from = m.kick.from,
    o = {
      kind: 'kickoff',
      players: [kicker.id, returner.id],
      sec: 0,
      path: [point(from, MIDDLE, 0, 'kick')],
    };
  if (onside) {
    const spot = from + whole(m, ...KICK.onside.travel),
      kept = random(m) < KICK.onside.recover;
    o.path.push(point(spot, whole(m, 8, 45), 2, kept ? 'recover' : 'catch'));
    o.text = [
      kept ? 'kickoff.recovered' : 'kickoff.onside',
      { name: kicker.name, team: m.teams[kept ? side : receiving].short },
    ];
    return Object.assign(o, {
      onside: true,
      gain: spot - from,
      endLine: spot,
      sec: 3,
      ball: kept ? side : receiving,
      players: [kicker.id],
    });
  }
  const land = from + kickYards(m, kicker, 'K', KICK.kickoff),
    y = whole(m, 10, 43);
  if (land >= 100) {
    o.path.push(point(100, y, 4, 'touchback'));
    o.text = ['kickoff.touchback', { name: kicker.name }];
    return Object.assign(o, { gain: 100 - from, endLine: 100, touchback: true, ball: receiving });
  }
  const ret = KICK.kickoff.retMin + returnYards(m, returner, side, KICK.kickoff.ret),
    spot = land - ret;
  o.path.push(point(land, y, 4, 'catch'));
  o.sec = 5 + Math.floor(ret / 6);
  if (spot <= 0) {
    o.path.push(point(0, y, o.sec, 'td'));
    o.text = ['kickoff.td', { name: returner.name, yards: land }];
    credit(m, receiving, returner, { retTd: 1 });
    return Object.assign(o, { gain: -from, endLine: 0, td: receiving });
  }
  o.path.push(point(spot, y + (random(m) - 0.5) * 12, o.sec, 'tackle'));
  o.text = ['kickoff.return', { name: returner.name, yards: ret, kicker: kicker.name }];
  return Object.assign(o, { gain: spot - from, endLine: spot, ball: receiving });
}

export function punt(m, c) {
  const punter = player(m, c.off, 'p'),
    returner = player(m, c.def, 'kr'),
    yards = kickYards(m, punter, 'P', KICK.punt),
    y = whole(m, 6, 47),
    o = { kind: 'punt', players: [punter.id], sec: 8 + whole(m, 0, 3), stop: true, ball: c.def };
  o.path = [point(c.yl, c.y, 0, 'snap'), point(c.yl - 12, c.y, 1.5, 'kick')];
  creditTeam(m, c.off, { punts: 1 });
  // a punt headed for the end zone is often angled out of bounds or downed by the kicking team inside the 10: the
  // ball is dead where it went out or was downed, so it cannot be returned. It is pinned past the line of
  // scrimmage; from closer than that to the goal there is no room to pin it, and it is a touchback
  const [pinLo, pinHi] = KICK.punt.pinAt,
    pinFrom = Math.max(pinLo, c.yl + 1),
    pinned = c.yl + yards >= 100 && pinFrom <= pinHi && random(m) < KICK.punt.pin,
    land = pinned ? whole(m, pinFrom, pinHi) : c.yl + yards;
  credit(m, c.off, punter, { punts: 1, puntYds: Math.min(land, 100) - c.yl });
  if (land >= 100) {
    o.path.push(point(100, y, 5, 'touchback'));
    o.text = ['punt.touchback', { name: punter.name }];
    return Object.assign(o, { gain: 100 - c.yl, endLine: 100, touchback: true });
  }
  if (pinned) {
    o.path.push(point(land, y, 5, 'downed'));
    o.text = ['punt.downed', { name: punter.name, yards: land - c.yl }];
    return Object.assign(o, { gain: land - c.yl, endLine: land });
  }
  o.path.push(point(land, y, 5, 'land'));
  const ret = random(m) < KICK.punt.returned ? returnYards(m, returner, c.off, KICK.punt.ret) : 0,
    spot = land - ret;
  if (!ret) {
    o.text = ['punt.away', { name: punter.name, yards: land - c.yl }];
    return Object.assign(o, { gain: land - c.yl, endLine: land });
  }
  o.players.push(returner.id);
  if (spot <= 0) {
    o.path.push(point(0, y, o.sec, 'td'));
    o.text = ['punt.td', { name: returner.name, yards: land }];
    credit(m, c.def, returner, { retTd: 1 });
    return Object.assign(o, { gain: -c.yl, endLine: 0, td: c.def });
  }
  o.path.push(point(spot, y + (random(m) - 0.5) * 10, o.sec, 'tackle'));
  o.text = ['punt.return', { name: punter.name, yards: land - c.yl, returner: returner.name, ret }];
  return Object.assign(o, { gain: spot - c.yl, endLine: spot });
}

/* A field goal, or the kicked extra point (`isTry`): the snap goes 7 yards back to the holder. */
export function placeKick(m, c, isTry) {
  const kicker = player(m, c.off, 'k'),
    chance = fgChance(m, c.off, c.yl),
    yards = fgDistance(c.yl),
    kind = isTry ? 'pat' : 'fg';
  chance.made = random(m) < chance.p;
  const o = {
    kind,
    gain: 0,
    endLine: 100,
    players: [kicker.id],
    chance,
    sec: isTry ? 0 : 5,
    stop: true,
    good: chance.made,
  };
  o.path = [
    point(c.yl, c.y, 0, 'snap'),
    point(c.yl - RULES.fgSnapDepth, c.y, 1.2, 'kick'),
    point(100, chance.made ? MIDDLE : MIDDLE + (random(m) < 0.5 ? -7 : 7), 3, chance.made ? 'good' : 'miss'),
  ];
  o.text = [`${kind}.${chance.made ? 'good' : 'miss'}`, { name: kicker.name, yards }];
  if (isTry) {
    o.tried = chance.made ? 1 : 0;
    credit(m, c.off, kicker, { pata: 1, patm: o.tried });
  } else {
    credit(m, c.off, kicker, { fga: 1, fgm: chance.made ? 1 : 0 });
    creditTeam(m, c.off, { fga: 1, fgm: chance.made ? 1 : 0 });
  }
  return o;
}
