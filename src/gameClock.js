// The game clock, the shot clock and the period's team fouls as the screens show them: the score bug, the 3D board, the
// ticker and the demo read them here, so they never disagree, and a possession being drawn never shows what it has not
// drawn yet (drawnState). The engine runs the real clock (engine.js runClock: m.clock now, event.clock where each
// possession ended, event.tf the team fouls then); a match from before the clock gets an even share of each period
// from the possessions played.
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

// ---- A possession while it is drawn: nothing it has not shown yet ----

const own = c => c?.source ?? c; // the play itself, not the gym's copy (basketball.js presentClip)
// The team-foul slot of the possession numbered n (overtime shares the 4th quarter's, as engine.js foulSlot).
const slotOf = n => Math.min(4, E.periodOf(Math.max(0, n - 1)));

/* Team fouls [home, away] in the period of possession n, counted from the plays up to it (a possession stored before
   event.tf; a result keeps only its last 12, so an old result's count can be short). */
export function countFouls(events, n) {
  const f = [0, 0];
  for (const e of events || [])
    if (e?.number <= n && slotOf(e.number) === slotOf(n))
      for (const p of e.plays || []) {
        const team = own(p)?.foul?.team;
        if (team) f[team === 'home' ? 0 : 1]++;
      }
  return f;
}

/* What the screens may show while possession `e` of game `m` is drawn: clip `index` (0 the Kangs' play, 1 the
   visitors'), `resolved` once that play's outcome has been shown. Nothing runs ahead of the play:
     clock   where the possession started until the Kangs' play resolves, then where that play ended (the possession's
             seconds shared by the plays' own lengths), then where the possession ended once the visitors' play resolves
     fouls   the period's team fouls [home, away] less the fouls on plays not resolved yet
     shot    the shot clock: full while a play is being run, where its shot went up once it resolves (null: a play from
             before the shot clock) */
export function drawnState(m, e, index = 0, resolved = false) {
  const done = Math.min(2, Math.max(0, index) + (resolved ? 1 : 0)), // plays resolved so far
    end = eventClock(m, e.number),
    before = e.number > 1 ? eventClock(m, e.number - 1) : null,
    full = end.period > 4 ? E.RULES.overtime : E.RULES.quarter,
    start = before && before.period === end.period && before.sec > 0 ? before.sec : full,
    plays = (e.plays || []).map(own),
    [h, a] = plays.map(p => p?.sec);
  const spent = Math.max(0, start - end.sec),
    home = Number.isFinite(h) && Number.isFinite(a) && h + a > 0 ? (spent * h) / (h + a) : spent / 2;
  const sec = done === 0 ? start : done === 1 ? Math.round(start - home) : end.sec;
  const fouls = e.tf ? [...e.tf] : countFouls(m?.events, e.number);
  plays.forEach((p, i) => {
    const team = p?.foul?.team;
    if (team && i >= done) fouls[team === 'home' ? 0 : 1]--;
  });
  const play = plays[Math.min(1, Math.max(0, index))],
    shot = !Number.isFinite(play?.sec)
      ? null
      : resolved
        ? Math.max(0, E.RULES.shotClock - play.sec)
        : E.RULES.shotClock;
  return { clock: { period: end.period, sec }, fouls: fouls.map(n => Math.max(0, n)), shot };
}

/* The same between possessions: the match clock, the period's team fouls now, and the shot clock where the last play's
   shot went up (full before the first and at the start of every period, as after a quarter break, a skip or a reload
   there; null for a match from before the shot clock). */
export function restState(m) {
  const last = own(m?.events?.at(-1)?.plays?.[1]),
    n = m?.possession || 0,
    periodStart = n > 0 && E.periodEnd(n - 1) === n;
  return {
    clock: liveClock(m),
    fouls: [E.teamFouls(m, 'home'), E.teamFouls(m, 'away')],
    shot: Number.isFinite(last?.sec)
      ? periodStart
        ? E.RULES.shotClock
        : Math.max(0, E.RULES.shotClock - last.sec)
      : !last && m?.clock
        ? E.RULES.shotClock
        : null,
  };
}
