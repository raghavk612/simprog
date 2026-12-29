// What the live football page shows, read from the match and the one event record: the score bug, the play-by-play
// lines and "Why that play?". Pure: the views (views/*.js) turn these into words and markup.
//
//   bugModel({ m, side, shown })   the score bug: period, clock, score, down and distance, ball on, possession,
//                                  timeouts left and the win probability, as far as the field has drawn the game
//   feedLines(events, count)       the latest plays, newest first, each with its clock and its tone
//   whyModel(event)                the chance a play was decided by: the base and the named factors that sum to it
import { RULES, TACTICS, winProb, kickoffWinProb } from '../engine.js';
import { forSide } from './decisions.js';
import { situationOf } from './fieldEvent.js';

const KICK_KINDS = ['fg', 'pat'];

export const clockText = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
/** A period's name as a key and params: the four quarters, then overtime (numbered from the second). */
export function periodName(period) {
  if (period <= RULES.periods) return { key: `football.ui.period.q${period}`, params: {} };
  const n = period - RULES.periods;
  return n === 1
    ? { key: 'football.ui.period.ot', params: {} }
    : { key: 'football.ui.period.otN', params: { n } };
}

/** The situation a play was snapped in, in situationOf's shape. */
export function snapOf(event) {
  if (event.kind === 'kickoff')
    return { phase: 'kickoff', side: event.side, down: 0, toGo: 0, yardLine: event.yardLine, goal: false };
  if (!(event.down > 0))
    return { phase: 'try', side: event.side, down: 0, toGo: 0, yardLine: event.yardLine, goal: false };
  const { side, down, toGo, yardLine } = event;
  return { phase: 'scrimmage', side, down, toGo, yardLine, goal: toGo >= 100 - yardLine };
}

/**
 * The score bug. `shown` is the field view's presentation() while a play is being drawn ({ event, resolved, done,
 * home, away }), or null at rest. Until that play is done the bug stays with it: its snap's clock, down and spot,
 * and the score and win probability from before it until it resolves. At rest it is the match as it stands.
 */
export function bugModel({ m, side, shown = null }) {
  const drawing = shown && !shown.done && shown.event?.path ? shown : null,
    event = drawing?.event,
    before = event ? m.events[event.n - 1] : null,
    wpHome = !drawing ? winProb(m) : drawing.resolved ? event.wp : (before?.wp ?? kickoffWinProb(m)),
    situation = drawing ? snapOf(event) : situationOf(m),
    clock = drawing ? event.clock : m.clock;
  return {
    period: clock.period,
    periodName: periodName(clock.period),
    clock: clock.period > RULES.periods ? '' : clockText(clock.sec),
    score: drawing ? { home: drawing.home, away: drawing.away } : { ...m.score },
    situation,
    possession: situation?.phase === 'kickoff' ? null : (situation?.side ?? null),
    timeouts: { ...m.timeouts },
    timeoutsMax: m.ot ? RULES.overtime.timeouts : RULES.timeouts,
    wp: forSide(wpHome, side),
    over: m.over && !drawing,
  };
}

const toneOf = event =>
  event.kind === 'period' || event.kind === 'timeout'
    ? 'info'
    : event.scored
      ? 'score'
      : event.turnover
        ? 'turnover'
        : 'play';
/** The latest `count` events, newest first: [{ n, side, period, clock, text, tone, why }] (why: it has a chance). */
export function feedLines(events, count = events.length) {
  return events
    .slice(-count)
    .reverse()
    .map(event => ({
      n: event.n,
      side: event.side,
      period: event.clock.period,
      clock: event.clock.period > RULES.periods ? '' : clockText(event.clock.sec),
      text: event.text,
      flair: event.flair ?? null, // a signature move made in it (flair.js): its line, told first
      tone: toneOf(event),
      why: !!event.chance,
    }));
}

// What the chance of a play was the chance of.
function chanceOf(event) {
  if (KICK_KINDS.includes(event.kind)) return 'kick';
  if (event.kind === 'two') return 'two';
  if (event.kind === 'sack' || event.via === 'sack') return 'protect';
  return TACTICS.plays[event.call?.off]?.type === 'run' ? 'run' : 'pass';
}
/**
 * "Why that play?": { n, about, made, p, base, factors: [{ key, pp }], sum } or null for a play with no chance (a
 * punt, a kickoff, a kneel-down). `about` says what the chance was of: 'run' (the run broke the line), 'pass' (the
 * pass was caught), 'protect' (the line held; a sack is the miss), 'kick' or 'two'. base and p are 0–1; each factor
 * is in percentage points, and base x 100 plus the factors is p x 100 (`sum` is that total, for the page's last row).
 */
export function whyModel(event) {
  const c = event?.chance;
  if (!c) return null;
  const factors = c.factors.map(f => ({ key: f.key, pp: f.pp }));
  return {
    n: event.n,
    about: chanceOf(event),
    made: c.made,
    p: c.p,
    base: c.base,
    factors,
    sum: factors.reduce((total, f) => total + f.pp, c.base * 100),
  };
}
