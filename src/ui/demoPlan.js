// The judge demo's plan, with no DOM so tests import it (demo.js draws the guide from it).
//
// The chapters follow the 7-minute FBLA talk (docs/presentation-outline.md) in its order, each at its slot in seconds,
// so a presenter presses Next through the talk, or a chapter's number to jump to it. Each chapter opens a screen
// (`view`); `land` names what the guide does on arrival besides (demo.js): `close` lands in the demo season's close
// fourth quarter, `result` finishes a game still in progress so its result shows. Its title and words are
// demo.ch.<id> in the locales.
import * as E from '../engine.js';
import { EVENTS } from '../events.js';
import { advice } from '../advice.js';
import { inLate, lastNext } from './fastsim.js';

export const CHAPTERS = [
  { id: 'opening', view: 'hub', at: 0 },
  { id: 'topic', view: 'recruit', at: 20 },
  { id: 'rules', view: 'roster', at: 70 },
  { id: 'close', view: 'game', at: 110, land: 'close' },
  { id: 'outcomes', view: 'bracket', at: 170, land: 'result' },
  { id: 'built', view: 'data', at: 210 },
  { id: 'journey', view: 'hub', at: 315 },
  { id: 'access', view: 'home', at: 350 },
  { id: 'closing', view: 'season', at: 390 },
];
// The talk: 7 minutes, with the judges' one-minute warning at 6:00 (seconds).
export const TALK = { warn: 360, length: 420 };

// The topic's parts as FBLA words them ("recruit and develop athletes, manage practices and resources, maintain team
// morale, respond to unexpected challenges, make strategic decisions ... win the state championship"), each with the
// screen that holds it, or the guide's own action: `drill` opens the three-point drill itself (the skill drill that
// unlocks a practice session), `inbox` the coach's inbox with an unexpected challenge. `press` marks the two the talk
// opens; the others are pointed at. Words: demo.plate.<id> on the plate, demo.topic.<id> in the guide.
export const TOPIC = [
  { id: 'recruit', view: 'recruit' },
  { id: 'develop', view: 'skills' },
  { id: 'practice', action: 'drill', press: true },
  { id: 'resources', view: 'hubShop' },
  { id: 'morale', view: 'roster' },
  { id: 'challenge', action: 'inbox', press: true },
  { id: 'decisions', view: 'game' },
  { id: 'title', view: 'bracket' },
];
// The topic chapter's first screen is Tryouts: the eight parts stand beside it as plates, and "Back to the topic"
// lands there from any screen, dialog or drill the chapter opened (TOPIC_BACK: the chapter and its screen).
const TOPIC_STEP = CHAPTERS.findIndex(c => c.id === 'topic');
export const TOPIC_HOME = CHAPTERS[TOPIC_STEP].view;
export const TOPIC_BACK = { step: TOPIC_STEP, view: TOPIC_HOME };
/** How a part's plate shows: 'here' (the screen the chapter stands on), 'press' (the talk opens it) or 'point'. */
export const plateState = p => (p.view === TOPIC_HOME ? 'here' : p.press ? 'press' : 'point');
/** Where the topic chapter is: 'home' (Tryouts, with the plates), 'away' (any other screen: the guide shows the way
 *  back), or null in another chapter. */
export const topicPlace = (chapterId, view) =>
  chapterId !== 'topic' ? null : view === TOPIC_HOME ? 'home' : 'away';
/** The part whose screen `view` is, for the guide to name while it is open; null at home and on any other screen. */
export const topicPart = view => (view === TOPIC_HOME ? null : (TOPIC.find(p => p.view === view) ?? null));

const two = n => String(n).padStart(2, '0');
/** The talk clock for `ms` since it started: "m:ss", and its phase: ok, warn (from the 6:00 warning) or over (7:00). */
export function talkClock(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return {
    text: `${Math.floor(sec / 60)}:${two(sec % 60)}`,
    phase: sec >= TALK.length ? 'over' : sec >= TALK.warn ? 'warn' : 'ok',
  };
}
/** A chapter's slot as the clock shows it ("1:50"). */
export const slotText = i => talkClock(CHAPTERS[i].at * 1000).text;
/** The chapter whose slot holds second `sec` of the talk. */
export function chapterAt(sec) {
  let i = 0;
  while (i + 1 < CHAPTERS.length && CHAPTERS[i + 1].at <= sec) i++;
  return i;
}

// The unexpected challenge the topic chapter opens: a rival school's recruiter courting a starter (events.js
// `recruiter`), with the first starter, so it is the same every time and touches recruiting and morale at once.
const DEMO_EVENT = 'recruiter';
export function demoEvent(s) {
  const d = EVENTS.find(e => e.id === DEMO_EVENT);
  return { id: d.id, params: d.params(s, 0) };
}
/** Plays the demo season to its end with the demo's own preparation (as the J jump does), unless a game is in
 *  progress. Returns 'champion', 'out', or null when it did nothing. */
export function playToEnd(s) {
  if (s.match || s.finished) return null;
  E.playTo(s, s.schedule.length);
  return s.finished ? (s.champion ? 'champion' : 'out') : null;
}

/** The demo coach has talked to the press (as E.demoPrep settles it before each game the demo plays): no press room
 *  waits on Home or over the topic's pages. Returns whether there was one to settle. It costs and writes nothing. */
export function settlePress(s) {
  if (!E.pressPending(s)) return false;
  s.press = { week: s.week, questions: [], done: true };
  return true;
}
/* The topic chapter's unexpected challenge. Opening it puts the demo's event in the inbox, unless the game has one
   waiting there already (then that one shows, and is the game's own). Closing the inbox without an answer takes the
   demo's event back, so nothing stays pending: practice is not blocked and no page's way forward becomes "Open the
   inbox". An answer is the real game's (events.js resolveEvent): it clears the inbox itself and its effects stay.
   challengeOpened returns what challengeClosed needs; challengeClosed returns whether it took the event back. */
export function challengeOpened(s) {
  if (s.pendingEvent) return { mine: null, was: s.pendingEvent };
  const was = s.pendingEvent;
  s.pendingEvent = demoEvent(s);
  return { mine: s.pendingEvent, was };
}
export function challengeClosed(s, held) {
  if (!held?.mine || s.pendingEvent !== held.mine) return false;
  s.pendingEvent = held.was;
  return true;
}
/* The topic chapter's drill, finished: what its end screen says. The real rule is that a win unlocks the practice
   session and the team then trains (screens/prep.js); the demo's drill is not part of a week, so nothing is trained
   and the end says what a win does in a real week. `r` is the drill's own result ({ passed, made, total }). */
export const drillVerdict = r => ({
  tone: r.passed ? 'pass' : 'fail',
  badge: r.passed ? 'demo.drill.wonBadge' : 'demo.drill.missedBadge',
  words: r.passed ? 'demo.drill.won' : 'demo.drill.missed',
  params: { made: r.made, total: r.total },
});

/** The talk clock from the moment the presenter started it (`start`, ms), or 'idle' at 0:00 until then: the demo is
 *  loaded in the silent set-up, and the talk is timed from its first word. */
export const clockState = (start, now) =>
  start == null ? { text: '0:00', phase: 'idle' } : talkClock(now - start);

// The accessibility chapter's live toggles go between the player's own setting (`before`, read when the demo opened) and
// the demo's: high contrast the other way, text larger than theirs (Settings' slider ends at 1.8). Each returns the
// settings patch, or null when there is nothing to change.
const MAX_TEXT = 1.8,
  LARGE_TEXT = 1.3;
const largerText = ts => Math.min(MAX_TEXT, Math.max(LARGE_TEXT, Math.round((ts + 0.3) * 20) / 20));
export function a11yToggle(kind, now, before) {
  if (kind === 'contrast')
    return {
      highContrast: now.highContrast === before.highContrast ? !before.highContrast : before.highContrast,
    };
  if (now.textScale !== before.textScale) return { textScale: before.textScale };
  const big = largerText(before.textScale);
  return big > before.textScale ? { textScale: big } : null;
}
export const a11yPressed = (kind, now, before) =>
  kind === 'contrast' ? now.highContrast !== before.highContrast : now.textScale !== before.textScale;

// The player's stored settings are set aside, as stored, before the demo first changes one (noteA11y), and written
// back exactly when the demo is left, or on the next start if the page was closed or reloaded in the demo (restoreA11y).
export const A11Y_KEY = 'kangs_accessibility',
  A11Y_ASIDE = 'kangs-demo-a11y-aside';
export function noteA11y(storage) {
  if (storage.getItem(A11Y_ASIDE) === null)
    storage.setItem(A11Y_ASIDE, JSON.stringify({ raw: storage.getItem(A11Y_KEY) }));
}
/** Writes the set-aside settings back. Returns what was restored ('' for none stored), or null with nothing aside. */
export function restoreA11y(storage) {
  const aside = storage.getItem(A11Y_ASIDE);
  if (aside === null) return null;
  let raw = null;
  try {
    raw = JSON.parse(aside).raw ?? null;
  } catch {}
  if (raw === null) storage.removeItem(A11Y_KEY);
  else storage.setItem(A11Y_KEY, raw);
  storage.removeItem(A11Y_ASIDE);
  return raw ?? '';
}

// ---- The guide's size ----
//
// The guide has two forms: full (the chapter's words, its links and buttons, the chapter numbers, Restart, Hide and
// Exit) and compact (the chapter's title, one thing to do, Back and Next, the talk clock). In the live game it is
// compact, so the score, the court and the sideline's controls stay clear; everywhere else it is full. One press
// changes it where the presenter is (`picks`): `pick` is the choice on the pages, kept for the demo session;
// `livePick` the choice in the live game, which lasts while that game is on screen.
export const guideMode = ({ live = false, pick = null, livePick = null } = {}) =>
  live ? (livePick ?? 'compact') : (pick ?? 'full');
/** The picks after the size toggle is pressed (`live`: in the live game). */
export function guideToggled(picks, live) {
  const next = guideMode({ live, ...picks }) === 'compact' ? 'full' : 'compact';
  return live ? { ...picks, livePick: next } : { ...picks, pick: next };
}
/** The picks once the guide is drawn: off the live game, its own choice is forgotten (the next one starts compact). */
export const guideSeen = (picks, live) =>
  live || picks.livePick == null ? picks : { ...picks, livePick: null };
// What the compact guide shows under the title: the close finish's next action while its game is on screen ('next'),
// else the chapter's own buttons (Help, the close quarter, the jumps, the live toggles, and in the topic chapter away
// from Tryouts the way back to it: 'actions'), else nothing ('none'; on Tryouts the topic's plates are the guide).
const COMPACT_ACTIONS = ['rules', 'close', 'outcomes', 'access'];
export const compactBody = (id, closeOnScreen, place = null) =>
  closeOnScreen ? 'next' : COMPACT_ACTIONS.includes(id) || place === 'away' ? 'actions' : 'none';

// ---- The close finish (chapter 4) ----
//
// The guide shows one next action at a time, worked out from the game as it stands (closeStep), so a presenter who does
// what it says goes: the last two minutes, a timeout, one piece of the assistant's advice, a message, the last
// possession, "Why that shot?", Next. Nothing here plays or changes the game: every result is the engine's.
export const CLOSE_STEPS = ['toLate', 'timeout', 'advice', 'message', 'toLast', 'watch', 'why', 'done'];
// The message picked when the advice marks none: the first card of the huddle.
const MESSAGES = ['calm', 'belief'];
/* The next action for the save `s` and what the screen shows:
     huddle   the timeout's dialog is open
     advised  one piece of advice has been taken since the demo landed here
     held     the game is over and its last play is still on the court (the result waits for Next)
     why      "Why that shot?" is open
   Returns { id } from CLOSE_STEPS, with the advice's { key, action } to tap, or the { message, advised, n } to pick
   (advised: the assistant marks it; n: its number key).
     toLate   sim to the last two minutes (D)        toLast  sim to the last possession (D)
     timeout  call a timeout                         watch   play the last possession
     advice   tap the advice's button                why     open "Why that shot?"
     message  pick the message                       done    Next: the result */
export function closeStep(s, { huddle = false, advised = false, held = false, why = false } = {}) {
  const m = s?.match;
  if (!m) return { id: held && !why ? 'why' : 'done' };
  if (huddle) {
    // one piece of advice: the most urgent item that has an action. A button is tapped, then a message picked; when
    // it is a message itself, picking it is the advice taken
    const items = advice(s, { at: 'timeout' }).items,
      first = items.find(x => x.action),
      tap = !advised && first && !first.action.huddle ? first : null;
    if (tap) return { id: 'advice', key: tap.key, action: tap.action };
    const marked = items.find(x => x.action?.huddle)?.action.huddle,
      message = marked ?? MESSAGES[0];
    return { id: 'message', message, advised: !!marked, n: MESSAGES.indexOf(message) + 1 };
  }
  const decided = m.timeouts < E.TIMEOUTS || !(m.timeouts > 0); // the timeout is spent, or there is none to call
  if (!decided) return { id: inLate(m) || lastNext(m) ? 'timeout' : 'toLate' };
  return { id: lastNext(m) ? 'watch' : 'toLast' };
}

/* What a timeout decision changed, in the engine's own numbers, and only what moved:
     before, after  the match's { tactic, pace } before the advice and now
     message        the huddle's message, once picked; preview: E.huddlePreview(s) read just before it
     style          the opponent's style (E.COUNTER names the system that counters it)
   Rows: { id: 'steal', tactic, from, to }     the visitors' chance of a steal against them, each possession (%)
         { id: 'counter', tactic, pp, on }     the counter system: points off each of the visitors' shots, on or lost
         { id: 'tactic', tactic }              a system that moves neither (nothing is claimed for it)
         { id: 'drain', pace, from, to }       the energy a player on the floor loses each possession
         { id: 'energy' | 'morale', message, from, to }   the rotation's average the message moved
         { id: 'boost', pp, n }                the huddle's lift on every Kangs shot, and for how many possessions */
const pct = x => Math.round(x * 1000) / 10;
export function decisionFacts({ before, after, message = null, preview = null, style = null }) {
  const rows = [];
  if (before.tactic !== after.tactic) {
    const press = t => t === 'pressure',
      counters = t => !!style && E.COUNTER[style] === t,
      steal = t => pct(press(t) ? E.PLAN_FX.pressSteal : E.PLAN_FX.steal),
      from = rows.length;
    if (press(before.tactic) !== press(after.tactic))
      rows.push({ id: 'steal', tactic: after.tactic, from: steal(before.tactic), to: steal(after.tactic) });
    if (counters(before.tactic) !== counters(after.tactic))
      rows.push({
        id: 'counter',
        tactic: after.tactic,
        pp: pct(E.PLAN_FX.counter),
        on: counters(after.tactic),
      });
    if (rows.length === from) rows.push({ id: 'tactic', tactic: after.tactic });
  }
  const drain = pace => E.PLAN_FX.drain[pace === 'fast' ? 'fast' : 'steady']; // as engine.js possession()
  if (drain(before.pace) !== drain(after.pace))
    rows.push({ id: 'drain', pace: after.pace, from: drain(before.pace), to: drain(after.pace) });
  if (message) {
    const side = preview?.[message];
    if (side && side.after !== side.now)
      rows.push({ id: side.stat, message, from: side.now, to: side.after });
    rows.push({ id: 'boost', pp: pct(E.MODEL.boost), n: E.HUDDLE.boost });
  }
  return rows;
}

/* What "Why that shot?" marks on the play `clip` after the timeout `decision` ({ message }, or null for none):
     stat   the factor row the message feeds (calm: energy, belief: morale) on a Kangs shot
     boost  the huddle's lift in percentage points when this shot's chance carries it, else 0. Read off the play
            itself: its stored chance is the model's with the lift and not without (a chance at the model's limits is
            the same either way, so nothing is claimed there). */
export function whyMarks(clip, decision, difficulty) {
  if (!decision?.message || clip?.team !== 'home' || !clip.impacts) return { boost: 0, stat: null };
  const chance = boost =>
      Math.round(E.modelChance(clip.impacts, { three: !!clip.three, boost, difficulty }) * 100),
    lifted = chance(true) === clip.shotChance && chance(false) !== clip.shotChance;
  return { boost: lifted ? pct(E.MODEL.boost) : 0, stat: E.HUDDLE[decision.message]?.stat ?? null };
}
