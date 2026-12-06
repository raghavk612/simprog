// The live score bug's rules fields as a model, and the play call's foul count: no DOM, so node's tests build them.
// screens/game.js draws the bug from bugModel, playback.js updates it while a possession is drawn and adds foulNote to
// the play call. Everything comes from the save: the match clock (engine.js m.clock), each possession's stored clock and
// team fouls (event.clock, event.tf), and the plays' fouls; a match from before the rules gets an even share of the clock,
// no fouls and a dash for the shot clock.
import * as E from '../../engine.js';
import { t } from '../../i18n/index.js';
import { clockText, liveClock, eventClock } from '../../gameClock.js';

// "1st" to "4th", then "OT", "2OT"...
export const periodName = p =>
  p <= 4 ? t(`bug.period.${Math.max(1, p)}`) : p === 5 ? t('bug.ot') : t('bug.otN', { n: p - 4 });

// The team-foul slot of the possession numbered n (overtime shares the 4th quarter's, as engine.js foulSlot).
const slotOf = n => Math.min(4, E.periodOf(Math.max(0, n - 1)));
const own = c => c?.source ?? c; // the play itself, not the gym's copy (basketball.js presentClip)

// Team fouls in the period of possession n, counted from the plays up to it (a possession stored before event.tf).
function countedFouls(m, n) {
  const f = { home: 0, away: 0 };
  for (const e of m?.events || [])
    if (e?.number <= n && slotOf(e.number) === slotOf(n))
      for (const p of e.plays || []) if (own(p)?.foul?.team in f) f[own(p).foul.team]++;
  return f;
}

/* The bug's fields: period, clock, shot clock, team fouls this period and who is in the bonus. `shown` is the
   possession being drawn ({ event, index }: its clip index), which the bug follows instead of the save. */
export function bugModel(m, shown = {}) {
  const e = shown.event;
  const clock = e ? eventClock(m, e.number) : liveClock(m);
  const fouls = e
    ? e.tf
      ? { home: e.tf[0], away: e.tf[1] }
      : countedFouls(m, e.number)
    : { home: E.teamFouls(m, 'home'), away: E.teamFouls(m, 'away') };
  const play = own(e ? e.plays?.[shown.index ?? 0] : m?.events?.at(-1)?.plays?.[1]),
    shot = Number.isFinite(play?.sec)
      ? String(Math.max(0, E.RULES.shotClock - play.sec))
      : !play && m?.clock
        ? String(E.RULES.shotClock)
        : '–';
  return {
    period: periodName(clock.period),
    clock: clockText(clock.sec),
    shot,
    fouls,
    bonus: { home: fouls.away >= E.RULES.bonus, away: fouls.home >= E.RULES.bonus },
  };
}

/* What a foul on this play means, said after the play call: the fouler's count, and the team's 5th foul of the period
   (the other side shoots two from now on). '' for a play with no foul. */
export function foulNote(m, event, index) {
  const f = own(event?.plays?.[index])?.foul;
  if (!f) return '';
  let pf = 0,
    team = 0;
  for (const e of m?.events || []) {
    if (!(e?.number <= event.number)) continue;
    const plays = e.number === event.number ? (e.plays || []).slice(0, index + 1) : e.plays || [];
    for (const p of plays) {
      const g = own(p)?.foul;
      if (g?.team !== f.team) continue;
      if (g.name === f.name) pf++;
      if (slotOf(e.number) === slotOf(event.number)) team++;
    }
  }
  const line = t(pf === 1 ? 'bug.call.pf1' : 'bug.call.pf', { name: f.name, n: pf });
  return team === E.RULES.bonus
    ? `${line} ${t(f.team === 'home' ? 'bug.call.bonusHome' : 'bug.call.bonusAway')}`
    : line;
}
