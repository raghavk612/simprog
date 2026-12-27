// The judge demo's faster ways through a game, and the close fourth quarter it can jump to. playback.js runs them, and
// only while the demo is on (demo.js); outside it the live game is the same as ever. No DOM here, so tests import it.
//
// Every way plays the same possessions through E.possession, one after another, so the score, the box score, the
// result and the engine's random state are exactly those of watching every possession (the gym only draws a possession
// already decided, and draws nothing from the engine's random numbers). Only what is drawn differs:
//   sim to next decision  instant possessions until the coach has something to decide (stopAfter)
//   key moments           watching on, but only the plays the crowd reacts to and a close finish are drawn (keyStep)
//   sim to final          the rest of the game instant, then the result (a quarter break passed is "Keep going")
import * as E from '../engine.js';
import { isDunk } from '../basketball.js';
import { timeoutSymptom } from './lessons.js';
import { ADVICE } from '../advice.js';
import { liveClock } from '../gameClock.js';

// A close game: within five, inside quarterReport's six-point line (down six asks for pressure, up six is safe).
export const CLOSE_MARGIN = 5;
// The last two minutes, on the game clock the assistant's advice reads (advice.js ADVICE.late, gameClock.js liveClock):
// 2:00 or less left in the fourth quarter or an overtime. Read off the same clock, a stop "in the last two minutes" is
// one where the advice is the late game's too (sixty possessions played can still leave 2:11).
export const LATE_SEC = ADVICE.late;
export const inLate = m => {
  const c = liveClock(m);
  return c.period >= 4 && c.sec <= LATE_SEC;
};
const REGULATION = E.RULES.regulation,
  OT_LENGTH = E.RULES.perOvertime; // engine.js possession(): the game ends after 64, or after each further 5, once the score is not tied

// The game clock (gameClock.js), for the demo, the ticker and the score bug.
export { clockText, liveClock, eventClock } from '../gameClock.js';

// The plays the crowd reacts to (playback.js crowdReaction): a made three or dunk by either team, the Kangs' steals,
// and every block.
export const bigShot = c => c?.outcome === 'made' && (c.three || isDunk(c.kind));
export const bigPlay = c =>
  bigShot(c) || (c?.team === 'home' && c.outcome === 'steal') || c?.outcome === 'block';

// The sounds a play makes (playback.js reportPlay plays each, through audio.js, so mute and the sound toggles hold): made
// baskets swish, misses hit the rim, blocks and steals their own cue; a foul adds the referee's whistle, and a turnover
// that is not a steal (a travel, a bad pass out of bounds, a charge, the shot clock) is the whistle alone.
export const cuesOf = c => {
  if (c?.outcome === 'turnover') return ['whistle'];
  const shot =
    c?.outcome === 'made' ? (c.three ? 'three' : 'swish') : c?.outcome === 'miss' ? 'rim' : c?.outcome;
  return c?.foul ? [shot, 'whistle'] : [shot];
};
export const closeLate = m => !!m && inLate(m) && Math.abs(m.home - m.away) <= CLOSE_MARGIN;
// The next possession can end the game: the last of regulation or of an overtime period.
export const lastNext = m =>
  !!m && m.possession + 1 >= REGULATION && (m.possession + 1 - REGULATION) % OT_LENGTH === 0;
// The visitors are on a run that the game would answer with a timeout (lessons.js timeoutSymptom: it needs a timeout left).
const onRun = s => timeoutSymptom(s.match, s.players)?.kind === 'run';

// What the stop rule needs from the game before a possession.
export const snap = s => ({
  possession: s.match.possession,
  home: s.match.home,
  away: s.match.away,
  clock: s.match.clock && { ...s.match.clock },
  run: onRun(s),
});
/* Why "sim to next decision" stops after a possession, or null to go on. `before` is snap() from before it.
   end        the game is over (the result opens)
   quarter    a quarter break (its dialog opens, as in a watched game)
   overtime   tied after regulation or an overtime period
   final      a close game's last possession is next: call the play
   close      the game has just become close in the last two minutes
   run        the visitors' run has just reached the point where the game suggests a timeout */
export function stopAfter(before, s) {
  const m = s.match;
  if (!m) return 'end';
  if (E.BREAKS.includes(m.possession)) return 'quarter';
  if (m.possession >= REGULATION && (m.possession - REGULATION) % OT_LENGTH === 0) return 'overtime';
  if (closeLate(m) && lastNext(m)) return 'final';
  if (closeLate(m) && !closeLate(before)) return 'close';
  if (onRun(s) && !before.run) return 'run';
  return null;
}
const GUARD = 500; // as playTo: a game never comes near it
/* Instant possessions until the next decision (at least one). Returns { events, reason }. */
export function simToDecision(s) {
  const events = [];
  let reason = null;
  while (s.match && !reason && events.length < GUARD) {
    const before = snap(s);
    events.push(E.possession(s));
    reason = stopAfter(before, s);
  }
  return { events, reason };
}
/* The rest of the game, instant. Returns { events, reason: 'end' }. */
export function simToFinal(s) {
  const events = [];
  while (s.match && events.length < GUARD) events.push(E.possession(s));
  return { events, reason: 'end' };
}
// A possession worth drawing in "key moments": one the crowd reacts to, or any in the closing stretch of a close game.
export const keyMoment = (before, event) => event.plays.some(bigPlay) || closeLate(before);
/* One possession of "key moments": { event, show (draw it), reason (stopAfter's) }. */
export function keyStep(s) {
  const before = snap(s),
    event = E.possession(s);
  return { event, show: keyMoment(before, event), reason: stopAfter(before, s) };
}

// The demo's keys: D sims to the next decision, K turns key moments on or off, F sims to the final, C jumps to the close
// fourth quarter, G changes the guide's size (J, the final run, stays in keyboard.js). None is a default shortcut
// (keys.js); outside the demo none does anything.
export const DEMO_KEYS = {
  KeyD: 'fast-decision',
  KeyK: 'fast-keys',
  KeyF: 'fast-final',
  KeyC: 'demo-close',
  KeyG: 'demo-size',
};
export const demoKey = (code, inDemo) => (inDemo && DEMO_KEYS[code]) || null;

/* The judge demo's close fourth quarter. It is a real moment of the demo season: that season played on, week by week,
   with the demo's own preparation (E.playTo and E.demoPrep, as the J jump plays it), the game tipped off with the
   default plan and played possession by possession up to the moment. It lands there, every timeout still to call.
   Everything is seeded, so it is the same every time.

   WHICH moment is chosen (CLOSE_PIN); what happens in it and after it is computed by the engine, never set. Every
   fourth-quarter moment of the season was played with the guide's script (the last two minutes, a timeout, the
   advice, a message, the last possession) and this one picked: game 10 against Issaquah, Kangs 52–57 with 3:30 left,
   where the advice in the last two minutes is the late game's (down five: the press), the game is tied going into
   the last possession, and the Kangs' shot there decides it. The demo plays on its own frozen copy of the data
   (demoData.js), which the daily refresh never rewrites, so the moment holds until that copy is re-pinned.
   tests/demoPlan.test.js plays that script and fails when a re-pin (or a change to the engine) moves what it gives,
   saying to choose again.

   The chosen moment is used only while it is a close fourth quarter before the last two minutes. Should a re-pinned
   copy no longer hold it, the rule lands instead: the first game within CLOSE_MARGIN in the fourth quarter with at
   least 4:00 left (possession 49 to CLOSE_LAND_BY), or the closest such fourth quarter; a score is never made up.
   beforeTip(s) runs on each game's save just before tip-off (the result's "What changed" notes the week there). */
export const CLOSE_PIN = { week: 9, possession: 57 };
export const CLOSE_LAND_BY = 56;
const fourth = m => !!m && m.possession > E.BREAKS.at(-1);
// The demo season at tip-off of week `w`, or null when it never gets there.
function tipped(base, w, beforeTip) {
  const s = E.playTo(structuredClone(base), w);
  if (s.finished || s.week !== w) return null;
  E.demoPrep(s);
  beforeTip(s);
  E.startMatch(s);
  return s;
}
function pinnedClose(base, pin, beforeTip) {
  if (!pin || pin.week < base.week || pin.week >= base.schedule.length) return null;
  const s = tipped(base, pin.week, beforeTip);
  while (s?.match && s.match.possession < pin.possession) E.possession(s);
  const m = s?.match;
  const holds =
    fourth(m) && m.possession === pin.possession && Math.abs(m.home - m.away) <= CLOSE_MARGIN && !inLate(m);
  return holds ? s : null;
}
export function demoClose(data, beforeTip = () => {}, pin = CLOSE_PIN) {
  const base = E.demoSeason(data);
  const chosen = pinnedClose(base, pin, beforeTip);
  if (chosen) return chosen;
  let best = null;
  for (let w = base.week; w < base.schedule.length; w++) {
    const s = tipped(base, w, beforeTip);
    if (!s) break;
    while (s.match && s.match.possession < CLOSE_LAND_BY) {
      E.possession(s);
      const m = s.match;
      if (!fourth(m)) continue;
      const gap = Math.abs(m.home - m.away);
      if (gap <= CLOSE_MARGIN) return s;
      if (!best || gap < best.gap) best = { gap, s: structuredClone(s) };
    }
  }
  return best?.s ?? null;
}
