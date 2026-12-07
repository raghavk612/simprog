// The live score bug's rules fields as a model, and the play call's foul count: no DOM, so node's tests build them.
// screens/game.js draws the bug from bugModel, playback.js updates it while a possession is drawn and adds foulNote to
// the play call. Everything comes from the save: the match clock (engine.js m.clock), each possession's stored clock and
// team fouls (event.clock, event.tf), and the plays' fouls; a match from before the rules gets an even share of the clock,
// no fouls and a dash for the shot clock.
import * as E from '../../engine.js';
import { t } from '../../i18n/index.js';
import { clockText, drawnState, restState } from '../../gameClock.js';
import { gameStakes, bugThemes } from '../../stakes.js';

// "1st" to "4th", then "OT", "2OT"...
export const periodName = p =>
  p <= 4 ? t(`bug.period.${Math.max(1, p)}`) : p === 5 ? t('bug.ot') : t('bug.otN', { n: p - 4 });

const own = c => c?.source ?? c; // the play itself, not the gym's copy (basketball.js presentClip)
const slotOf = n => Math.min(4, E.periodOf(Math.max(0, n - 1))); // overtime shares the 4th quarter's team fouls

/* The bug's fields: period, clock, shot clock, team fouls this period and who is in the bonus. `shown` is the
   possession being drawn ({ event, index, resolved }), which the bug follows without running ahead of it
   (gameClock.js drawnState); without one, the match as it stands. */
export function bugModel(m, shown = {}) {
  const e = shown.event,
    st = e ? drawnState(m, e, shown.index ?? 0, !!shown.resolved) : restState(m),
    fouls = { home: st.fouls[0], away: st.fouls[1] };
  return {
    period: periodName(st.clock.period),
    clock: clockText(st.clock.sec),
    shot: st.shot === null ? '–' : String(st.shot),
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
  // the 5th foul's bonus, unless the play's own commentary already said it (a foul in the bonus: "two shots")
  return team === E.RULES.bonus && f.kind !== 'bonus'
    ? `${line} ${t(f.team === 'home' ? 'bug.call.bonusHome' : 'bug.call.bonusAway')}`
    : line;
}

/* The night on the bug (src/stakes.js): the game it shows, its stakes and the bug's theme classes (' bug-night-run…').
   While a finished game's last play is still drawn (`closing`), that game is the last result, not the save's next one,
   so the bug never changes to the next night before the result is shown. */
export function bugNight(s, closing) {
  const index = closing ? (s.results?.length ?? 0) - 1 : s.week,
    stakes = gameStakes(s, index);
  return {
    index,
    stakes,
    cls: bugThemes(stakes)
      .map(x => ` bug-night-${x}`)
      .join(''),
  };
}

/* The Kangs' record on the live bug. While a finished game's last play is still drawn (`closing`), the save already
   counts its result, so it is taken off again: the record never gives the result away before the play is shown. */
export function bugRecord(s, closing) {
  const wins = s?.wins ?? 0,
    losses = s?.losses ?? 0,
    last = closing ? s?.results?.at?.(-1) : null;
  if (!last) return { wins, losses };
  return { wins: Math.max(0, wins - (last.won ? 1 : 0)), losses: Math.max(0, losses - (last.won ? 0 : 1)) };
}
