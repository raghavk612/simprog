// The game clock as the screens show it: the score bug, the 3D board, the ticker and the demo read it here, so they
// never disagree. The engine runs the real clock (engine.js runClock: m.clock now, event.clock where each possession
// ended); a match from before the clock gets an even share of each period from the possessions played.
import * as E from './engine.js';

const REGULATION = E.RULES.regulation,
  OT_LENGTH = E.RULES.perOvertime;

// The clock as a scoreboard shows it: "1:23", "0:07".
export const clockText = sec => {
  const s = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
// The clock now, between possessions: the match's own (engine.js m.clock: after the 16th possession the 2nd quarter
// starts full). A match from before the clock, or a clock that disagrees with the possessions played, gets an even share.
export const liveClock = m => {
  const n = m?.possession || 0,
    c = m?.clock;
  return c && c.period === E.periodOf(n) && Number.isFinite(c.sec) ? c : E.clockFor(n);
};
// Where the clock stood when possession n ended (its own period: the 16th ends at 0:00 of the 1st): the stored one
// (engine.js event.clock), else an even share of the period.
export const eventClock = (m, n) => {
  const e = (m?.events || []).findLast(x => x?.number === n);
  if (e?.clock) return e.clock;
  if (!n) return { period: 1, sec: E.RULES.quarter };
  const start = E.clockFor(n - 1),
    reg = n - 1 < REGULATION,
    share = reg ? E.RULES.quarter / E.RULES.perQuarter : E.RULES.overtime / OT_LENGTH;
  return { period: start.period, sec: Math.max(0, Math.round(start.sec - share)) };
};
