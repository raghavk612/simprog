// The assistant coach's advice at a timeout and a quarter break: what the game says to change, at most three items, the
// most urgent first, each with the reason and, where the coach has a control for it, the action one tap applies.
// Pure (no DOM), so tests build match states and read it.
//
// It reads the save's match as it stands, which is the game as drawn: the interface opens a timeout only once the
// possession being drawn has ended (ui/playback.js askTimeout waits for the whistle) and a quarter break only once its
// last possession has been drawn (maybeBreak), so no advice ever reads a possession the gym has not shown yet.
//
//   lateDown    down 3–12 in the final 2:00 of the 4th quarter or overtime: press
//   lateUp      up 1–8 in the final 2:00 at a fast tempo: slow it down
//   troubleOut  a Kangs player with four fouls (one more is a foul-out)
//   run         the visitors' scoring run (src/crowdTension.js scoringRun: 6–0 or more over the last 4 possessions),
//               at a timeout: show belief
//   bonus       the Kangs have 5 team fouls this period, so the visitors shoot two on every foul: no reaching
//               (a foul item eases off the press, except in the final two minutes down by what a press can answer)
//   troubleHalf / trouble   three fouls before the half, or in the 3rd quarter
//   tired       the rotation's energy under 55: a steady tempo, or at a timeout calm the team
//   then the quarter-break reads (engine.js quarterReport): counter, threes, boards, trailing, push (never in the
//   final 2:00 with the lead), and back to balanced when there is little else to say.
//
// The actions are the controls the coach already has: the system and the tempo (the sideline menu, which changes them
// back) and the timeout's two messages. No item repeats the system or tempo already in force, and no two items carry
// the same control: a later one keeps its words without the button, or is left out when the button was all it had.
import * as E from './engine.js';
import { scoringRun } from './crowdTension.js';
import { clockText, liveClock } from './gameClock.js';

export const ADVICE = {
  max: 3,
  late: 120, // seconds left in the 4th quarter or an overtime: the final two minutes
  press: [3, 12], // points down late that a press can still answer (closer plays it straight)
  hold: [1, 8], // points up late that a slower tempo protects
  tired: 55, // the rotation's average energy under this
};

// Every item and every reason the advice can give (advice.say.<key> and advice.why.<reason> in each locale).
export const ADVICE_KEYS = [
  'lateDown',
  'lateUp',
  'troubleOut',
  'run',
  'bonus',
  'troubleHalf',
  'trouble',
  'tired',
  'counter',
  'threes',
  'boards',
  'trailing',
  'push',
  'balanced',
];
export const ADVICE_REASONS = [
  'press',
  'hold',
  'pressFouls',
  'sits',
  'belief',
  'twoShots',
  'steady',
  'calm',
  'counter',
  'threes',
  'boards',
  'trailing',
  'push',
  'balanced',
];

/* Who gives the advice, as a locale key (callers translate it: t(who)): always the assistant coach, the voice of the
   lessons, so the first game's walkthrough and the advice are one person, and a hired specialist (a recovery coach)
   never calls the press. */
export const adviceWho = () => 'advice.who';

const kindOf = action => (action ? Object.keys(action)[0] : null);

/* { who, items: [{ key, params, action, reason }] }. at: 'timeout' or 'break'. key and reason name the locale strings
   advice.say.<key> and advice.why.<reason>; action is { tactic }, { pace }, { huddle } (a timeout only) or null. */
export function advice(s, { at = 'timeout' } = {}) {
  const who = adviceWho(s),
    m = s?.match;
  if (!m) return { who, items: [] };
  const timeout = at === 'timeout',
    clock = liveClock(m),
    margin = (m.home || 0) - (m.away || 0),
    late = clock.period >= 4 && clock.sec <= ADVICE.late,
    pressing = m.tactic === 'pressure',
    // the final two minutes, down by what a press can answer: the press is the plan, and fouls do not call it off
    latePress = late && -margin >= ADVICE.press[0] && -margin <= ADVICE.press[1],
    left = clockText(clock.sec);
  // candidates in order of urgency: an action (or null), the reason with it, and `info`, the reason when the item has
  // to stand without its action (none: the action was all it had to say)
  const cands = [],
    add = (key, params, action, reason, info) => cands.push({ key, params, action, reason, info });

  if (latePress && !pressing) add('lateDown', { n: -margin, clock: left }, { tactic: 'pressure' }, 'press');
  if (late && margin >= ADVICE.hold[0] && margin <= ADVICE.hold[1] && m.pace === 'fast')
    add('lateUp', { n: margin, clock: left }, { pace: 'steady' }, 'hold');

  // the Kangs player in the worst foul trouble (engine.js inTrouble: four, or three before the 4th quarter)
  const out = m.out || [],
    worst = (s.players || [])
      .map(p => ({ p, pf: m.pf?.[p.id] || 0 }))
      .filter(x => x.pf < E.RULES.foulOut && !out.includes(x.p.id) && E.inTrouble(x.pf, m))
      .sort((a, b) => b.pf - a.pf || (b.p.minutes || 0) - (a.p.minutes || 0))[0];
  const trouble = worst && {
    key: worst.pf >= E.RULES.foulOut - 1 ? 'troubleOut' : clock.period <= 2 ? 'troubleHalf' : 'trouble',
    params: { name: worst.p.name, num: worst.p.number, pf: worst.pf },
  };
  // a foul item: ease off the press, which draws fouls, unless the late game needs it (lateDown would only ask for
  // it back at the next timeout)
  const easeOff = (key, params, info) => {
    const ease = pressing && !latePress;
    add(key, params, ease ? { tactic: 'balanced' } : null, ease ? 'pressFouls' : info, info);
  };
  if (trouble?.key === 'troubleOut') easeOff(trouble.key, trouble.params, 'sits');

  const run = timeout ? scoringRun(m) : null;
  if (run?.team === 'away') add('run', { n: run.points }, { huddle: 'belief' }, 'belief');

  const fouls = E.teamFouls(m, 'home');
  if (fouls >= E.RULES.bonus) easeOff('bonus', { n: fouls }, 'twoShots');
  if (trouble && trouble.key !== 'troubleOut') easeOff(trouble.key, trouble.params, 'sits');

  const active = (s.players || []).filter(p => p.minutes > 0 && !out.includes(p.id)),
    energy = Math.round(E.mean(active.length ? active : s.players || [], 'energy'));
  if (energy < ADVICE.tired) {
    if (m.pace === 'fast') add('tired', { energy }, { pace: 'steady' }, 'steady');
    else if (timeout) add('tired', { energy }, { huddle: 'calm' }, 'calm');
  }

  // the quarter-break reads (their own rule for tired players is the one above; balanced comes last, below). No push
  // in the final two minutes with the lead: that is the time to protect it (lateUp would only ask for steady back)
  for (const x of E.quarterReport(s)?.suggestions || []) {
    if (x.id === 'tired' || x.id === 'balanced') continue;
    if (x.id === 'push' && late && margin > 0) continue;
    const action = x.tactic ? { tactic: x.tactic } : { pace: x.pace };
    add(x.id, x.p, action, x.id);
  }

  const items = [],
    taken = new Set(),
    keys = new Set();
  for (const c of cands) {
    if (items.length >= ADVICE.max) break;
    if (keys.has(c.key)) continue;
    const kind = kindOf(c.action);
    if (kind && taken.has(kind)) {
      if (!c.info) continue;
      items.push({ key: c.key, params: c.params, action: null, reason: c.info });
    } else {
      if (kind) taken.add(kind);
      items.push({ key: c.key, params: c.params, action: c.action, reason: c.reason });
    }
    keys.add(c.key);
  }
  // little to say and a system other than the plain one: back to balanced (not in the final two minutes, where the
  // system is the late game's own)
  if (items.length < 2 && !late && m.tactic !== 'balanced' && !taken.has('tactic'))
    items.push({ key: 'balanced', params: {}, action: { tactic: 'balanced' }, reason: 'balanced' });
  return { who, items };
}

/* Applies the action of the advice item `key` as it stands now (a stale or forged key does nothing but throw) and
   writes the decision-trail line. A message is the timeout itself (engine.js timeout). Returns the log entry, or null
   for a message (the timeout writes its own feed line). */
export function applyAdvice(s, key, { at = 'timeout' } = {}) {
  const item = advice(s, { at }).items.find(x => x.key === key && x.action);
  if (!item) throw Error('That adjustment is no longer available.');
  const m = s.match,
    a = item.action;
  if (a.huddle) {
    if (at !== 'timeout') throw Error('That adjustment is no longer available.');
    E.timeout(s, a.huddle);
    return null;
  }
  if (a.tactic) m.tactic = a.tactic;
  if (a.pace) m.pace = a.pace;
  if (at === 'break') {
    const q = Math.max(1, Math.min(4, Math.ceil(m.possession / E.RULES.perQuarter)));
    return a.tactic
      ? E.log(s, `Quarter ${q} adjustment: switched to ${a.tactic}.`, 'adjustTactic', { q, tactic: a.tactic })
      : E.log(s, `Quarter ${q} adjustment: pace set to ${a.pace}.`, 'adjustPace', { q, pace: a.pace });
  }
  return a.tactic
    ? E.log(s, `Timeout adjustment: switched to ${a.tactic}.`, 'adviceTactic', { tactic: a.tactic })
    : E.log(s, `Timeout adjustment: pace set to ${a.pace}.`, 'advicePace', { pace: a.pace });
}
