// What the live soccer page shows, read from the match and the one event record: the score bug, the play-by-play
// lines, "Why that shot?", the momentum of every minute, the eleven and the bench with their legs, and the kicks of a
// shootout. Pure: the views (views/*.js) turn these into words and markup.
//
//   bugModel({ m, side, shown, told, odds, homeShare })   the score bug, as far as the pitch has drawn the match
//   figuresOf(m)                   the engine's running figures now (the box score's stats, the momentum series)
//   possessionShares(homeShare)    the two shares of possession in whole percent, summing to 100
//   oddsShares(odds)               the three chances in whole percent, summing to 100
//   oddsOf(m, side)                the chances of a win, a draw and a defeat from here, as the coach's side sees them
//   feedLines(events, count)       the latest events, newest first, each with its minute and its tone
//   whyModel(event)                the chance a shot was decided by: the base and the named factors that sum to it
//   momentumModel(m, side, { told, series })   one pair of bars a minute, and the goals
//   squadModel(m, side, outId)     the eleven on the pitch and the bench, with energy; for a player picked to come
//                                  off, how each substitute would play his slot now
//   kicksModel(events)             the kicks from the mark so far, in order, with the running count
import { RULES, outcome, momentum, result } from '../engine.js';
import { TACTICS } from '../tactics.js';
import { FATIGUE, ratedNow } from '../players.js';
import { onBench } from '../subs.js';
import { isShot } from '../report.js';

const OVERTIME_FROM = RULES.periods + 1;
const KICKS_PERIOD = RULES.periods + RULES.overtime.periods + 1;
const REGULATION_MIN = (RULES.periods * RULES.periodSec) / 60;
const OVERTIME_MIN = (RULES.overtime.periods * RULES.overtime.periodSec) / 60;
const HALF_MIN = RULES.periodSec / 60;
const other = side => (side === 'home' ? 'away' : 'home');
const round = (value, places) => Math.round(value * 10 ** places) / 10 ** places;

/** A period's name as a key: the two halves, the two overtime periods, the kicks from the mark. */
export function periodName(period) {
  if (period >= KICKS_PERIOD) return 'soccer.ui.period.kicks';
  if (period >= OVERTIME_FROM) return `soccer.ui.period.ot${period - RULES.periods}`;
  return `soccer.ui.period.h${Math.max(1, period)}`;
}

/** The three chances from here as `side` sees them: { win, draw, loss }, summing to 1 (a playoff has no draw). */
export function oddsOf(m, side) {
  const o = outcome(m);
  return { win: o[side], draw: o.draw, loss: o[other(side)] };
}

const noLine = () => ({ shots: 0, onTarget: 0, xg: 0, yellow: 0, red: 0 });
/** What the events told so far add up to, a side: shots, shots on target, expected goals, cautions and players sent
    off. Read from the events, not from the match's running stats, so the bug never runs ahead of the pitch. */
export function tallyOf(events) {
  const tally = { home: noLine(), away: noLine() };
  for (const e of events) {
    if (isShot(e)) {
      const line = tally[e.side];
      line.shots += 1;
      line.onTarget += e.kind === 'goal' || e.kind === 'save' ? 1 : 0;
      line.xg = round(line.xg + e.xg, 3);
    } else if (e.kind === 'card') tally[e.side][e.card === 'yellow' ? 'yellow' : 'red'] += 1;
  }
  return tally;
}
/**
 * The engine's running figures as they stand: `stats` (result(m).stats: the box score's team and player lines, the
 * possession shares) and `series` (momentum(m): a 0–1 a minute, each side). The engine plays an event before the pitch
 * draws it, so the live page takes these before each step and shows them until the event is told: nothing they feed
 * (the Stats panel, the bug's possession, the momentum chart) runs ahead of the pitch.
 */
export const figuresOf = m => ({ stats: result(m).stats, series: momentum(m) });
/** The home share of possession (percent, to one decimal, as result(m) gives it) rounded once, and the away share
    the rest: { home, away } in whole percent, so the two never add up to 101. */
export function possessionShares(homeShare) {
  const home = Math.round(homeShare);
  return { home, away: 100 - home };
}

const ODDS = ['win', 'draw', 'loss'];
/** The three chances ({ win, draw, loss }, 0–1) in whole percent rounded together, so they add up to 100: each
    floored, and the points left over to the largest fractions (level fractions in the order win, draw, loss). */
export function oddsShares(odds) {
  const raw = ODDS.map(key => Math.round(odds[key] * 100 * 1000) / 1000), // no 35.4999… for a 35.5
    whole = raw.map(Math.floor),
    left = 100 - whole.reduce((sum, n) => sum + n, 0),
    order = ODDS.map((_, i) => i).sort((a, b) => raw[b] - whole[b] - (raw[a] - whole[a]) || a - b);
  for (const i of order.slice(0, Math.max(0, left))) whole[i]++;
  return Object.fromEntries(ODDS.map((key, i) => [key, whole[i]]));
}

/**
 * The score bug. `shown` is the field view's presentation() while an event is being drawn ({ event, resolved, done,
 * home, away }), or null at rest; `told` is the index of the last event the page has told of; `odds` is
 * { before, now } (oddsOf before and after the event being drawn); `homeShare` is the home side's possession as the
 * page holds it (figuresOf(...).stats.team.home.possession; the match's own by default). Until that event is done the
 * bug stays with it: its minute, and the score and the chances from before it until it resolves. `scored` is the
 * side whose goal has just been told ('home' | 'away' | null): its number is marked until the next event is. `odds`
 * are the chances as fractions (the bar), `percents` the same in whole percent (oddsShares: the numbers).
 */
export function bugModel({
  m,
  side,
  shown = null,
  told = m.events.length - 1,
  odds,
  homeShare = result(m).stats.team.home.possession,
}) {
  const drawing = shown && !shown.done ? shown : null,
    events = m.events.slice(0, told + 1),
    at = drawing?.event ?? events.at(-1) ?? null,
    period = at?.clock.period ?? m.clock.period,
    kicks = events.findLast(e => e.kind === 'pk')?.shootout ?? null,
    chances = drawing && !drawing.resolved ? odds.before : odds.now;
  return {
    period,
    periodName: periodName(period),
    minute: period >= KICKS_PERIOD ? null : (at?.minute ?? 1),
    score: drawing ? { home: drawing.home, away: drawing.away } : { ...m.score },
    tally: tallyOf(events),
    possession: possessionShares(homeShare),
    odds: chances,
    percents: oddsShares(chances), // the numbers the bug writes: the three always add up to 100
    playoff: m.playoff,
    golden: period >= OVERTIME_FROM && period < KICKS_PERIOD,
    kicks: period >= KICKS_PERIOD || kicks ? (kicks ?? { home: 0, away: 0 }) : null,
    over: m.over && !drawing,
    // the side whose goal is the last thing told: from the moment it counts until play goes on
    scored: at?.kind === 'goal' && (!drawing || drawing.resolved) ? at.side : null,
  };
}

const INFO_KINDS = ['period', 'tactic', 'sub', 'kickoff'];
function toneOf(event) {
  if (event.kind === 'goal' || (event.kind === 'pk' && event.chance?.made)) return 'score';
  if (event.kind === 'card') return event.card === 'yellow' ? 'caution' : 'turnover';
  if (event.penalty) return 'turnover';
  return INFO_KINDS.includes(event.kind) ? 'info' : 'play';
}
// The team an event belongs to: that of the player it names first, the one the pitch rings (soccerPlay.js castOf).
// An event's own `side` is the team with the ball, so for the kinds a defender is named first in it is the other one.
const WON_BY_DEFENCE = ['tackle', 'intercept', 'clear', 'claim'];
function actingSide(event) {
  if (event.side !== 'home' && event.side !== 'away') return event.side;
  if (event.kind === 'foul') return event.foulBy ?? other(event.side);
  return WON_BY_DEFENCE.includes(event.kind) ? other(event.side) : event.side;
}
/** The latest `count` events, newest first: [{ n, side, period, minute, text, tone, why }] (why: it has a chance;
    side: the team the line belongs to, that of the player it is about). */
export function feedLines(events, count = events.length) {
  return events
    .slice(-count)
    .reverse()
    .map(event => ({
      n: event.n,
      side: actingSide(event),
      period: event.clock.period,
      minute: event.clock.period >= KICKS_PERIOD ? null : event.minute,
      text: event.text,
      tone: toneOf(event),
      why: !!event.chance,
    }));
}

// What the chance of a shot was the chance of.
function aboutOf(event) {
  if (event.kind === 'pk' || event.from === 'penalty') return 'penalty';
  if (event.header) return 'header';
  return /\.freekick\.\d+$/.test(event.text.key) ? 'freekick' : 'shot';
}
/**
 * "Why that shot?": { n, about, made, p, base, factors: [{ key, pp }], sum, distance } or null for an event with no
 * chance. `about` says what the chance was of: 'shot', 'header', 'freekick' (struck at goal) or 'penalty'. base and
 * p are 0–1 (base is the xG of the place alone); each factor is in percentage points, and base x 100 plus the
 * factors is p x 100 (`sum` is that total, for the page's last row). `distance` is in metres, when the engine gave it.
 */
export function whyModel(event) {
  const c = event?.chance;
  if (!c) return null;
  const factors = c.factors.map(f => ({ key: f.key, pp: f.pp }));
  return {
    n: event.n,
    about: aboutOf(event),
    made: c.made,
    p: c.p,
    base: c.base,
    factors,
    sum: factors.reduce((total, f) => total + f.pp, c.base * 100),
    distance: event.kind === 'pk' ? null : (event.distance ?? null),
  };
}

/**
 * The momentum of the match for its chart: { bars: [{ minute, mine, theirs }], goals: [{ minute, mine }], minutes,
 * half, regulation }. One pair of bars a minute played (0–1 each: engine.js momentum, the most dangerous thing each
 * team did in the minute and the three before it), as far as the events told: `told` is the index of the last event
 * the page has told of, and `series` the momentum as it stood then (figuresOf; the match's own by default), so the
 * chart never runs ahead of the pitch. `minutes` is the chart's whole width: 80, or 90 once the match is in overtime.
 */
export function momentumModel(m, side, { told = m.events.length - 1, series = momentum(m) } = {}) {
  const events = m.events.slice(0, told + 1),
    last = events.at(-1),
    them = other(side),
    played = Math.min(series[side].length, last?.minute ?? 0),
    overtime = (last?.clock.period ?? m.clock.period) >= OVERTIME_FROM;
  return {
    bars: Array.from({ length: played }, (_, i) => ({
      minute: i + 1,
      mine: series[side][i] ?? 0,
      theirs: series[them][i] ?? 0,
    })),
    goals: events.filter(e => e.kind === 'goal').map(e => ({ minute: e.minute, mine: e.side === side })),
    // (the last minute told, in a match saved when overtime was longer)
    minutes: Math.max(REGULATION_MIN + (overtime ? OVERTIME_MIN : 0), overtime ? played : 0),
    half: HALF_MIN,
    regulation: REGULATION_MIN,
  };
}

const person = p => ({
  id: p.id,
  name: p.name,
  number: p.number,
  pos: p.pos,
  energy: Math.round(p.energy),
  tired: p.energy < FATIGUE.tired,
});
/**
 * The coach's squad in the match: { formation, on, bench, pending, mode, locked }.
 *   on       the players on the pitch in the formation's slot order: { id, name, number, pos, role (the slot's), slot,
 *            energy, tired (under the engine's FATIGUE.tired), booked, leaving (a change for him waits for a stoppage), fit (he plays his own position) }
 *   bench    everyone else: { ..., state: 'ready' | 'coming' (his change waits) | 'waits' (cautioned at this
 *            stoppage: he may come back at the next) | 'off' (sent off), booked, rating }
 *   pending  the coach's changes waiting for a stoppage: [{ out, into }] by id
 *   mode     'auto' (the staff also change tired legs) or 'manual'
 *   locked   kicks from the mark are being taken: no change can be made (the engine makes none in a shootout), so
 *            nobody is picked and a change queued before it is not shown as coming
 * With `outId` (a player on the pitch picked to come off) each substitute who may come on carries `rating`: how he
 * would play that slot now, legs and spirits included (players.js ratedNow), and `now` is the same for the player
 * picked; the bench is then sorted best first.
 */
export function squadModel(m, side, outId = null) {
  const { players } = m.teams[side],
    lineup = m.lineup[side],
    { formation, subs } = m.tactics[side],
    shape = TACTICS.formation[formation].slots,
    locked = m.phase === 'shootout',
    waiting = locked ? [] : m.pending[side],
    booked = i => m.yellow[side].includes(i),
    on = lineup.slots.flatMap((i, slot) =>
      i === null
        ? []
        : [
            {
              ...person(players[i]),
              role: shape[slot].role,
              slot,
              booked: booked(i),
              leaving: waiting.some(([out]) => out === i),
              fit: players[i].pos === shape[slot].role,
            },
          ],
    ),
    picked = outId == null || locked ? null : (on.find(p => p.id === outId) ?? null),
    rate = p => (picked ? Math.round(ratedNow(p, picked.role)) : null),
    bench = players
      .flatMap((p, i) => {
        if (lineup.slots.includes(i)) return [];
        const state = lineup.off.includes(i)
          ? 'off'
          : waiting.some(([, into]) => into === i)
            ? 'coming'
            : onBench(m, side, i)
              ? 'ready'
              : 'waits';
        return [{ ...person(p), state, booked: booked(i), rating: state === 'off' ? null : rate(p) }];
      })
      .sort((a, b) => (picked ? (b.rating ?? -1) - (a.rating ?? -1) : 0));
  return {
    formation,
    on,
    bench,
    pending: waiting.map(([out, into]) => ({ out: players[out].id, into: players[into].id })),
    mode: subs,
    locked,
    picked: picked && { ...picked, now: rate(players.find(p => p.id === picked.id)) },
  };
}

const howOf = event => (event.chance.made ? 'goal' : event.path?.at(-1)?.a === 'save' ? 'save' : 'miss');
/** The kicks from the mark so far: { kicks: [{ n, side, id, how, made, home, away }], home, away }, `home` and
    `away` the count after each kick and at the end. */
export function kicksModel(events) {
  const kicks = events
    .filter(e => e.kind === 'pk')
    .map(e => ({
      n: e.n,
      side: e.side,
      id: e.players[0],
      how: howOf(e),
      made: !!e.chance.made,
      home: e.shootout.home,
      away: e.shootout.away,
    }));
  return { kicks, home: kicks.at(-1)?.home ?? 0, away: kicks.at(-1)?.away ?? 0 };
}
