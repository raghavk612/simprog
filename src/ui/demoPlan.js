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
  { id: 'close', view: 'game', at: 105, land: 'close' },
  { id: 'outcomes', view: 'bracket', at: 175, land: 'result' },
  { id: 'built', view: 'data', at: 215 },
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
// `livePick` the choice in the live game, which lasts while that game is on screen. `tall`: a page whose foot the
// talk shows, under a phone's bottom sheet (the Season journal's report card), where it starts compact as well.
export const guideMode = ({ live = false, pick = null, livePick = null, tall = false } = {}) =>
  live ? (livePick ?? 'compact') : (pick ?? (tall ? 'compact' : 'full'));
/** The picks after the size toggle is pressed (`live`: in the live game; `tall` as guideMode). */
export function guideToggled(picks, live, tall = false) {
  const next = guideMode({ live, tall, ...picks }) === 'compact' ? 'full' : 'compact';
  return live ? { ...picks, livePick: next } : { ...picks, pick: next };
}
/** The picks once the guide is drawn: off the live game, its own choice is forgotten (the next one starts compact). */
export const guideSeen = (picks, live) =>
  live || picks.livePick == null ? picks : { ...picks, livePick: null };
// What the compact guide shows under the title: the close finish's next action while its game is on screen ('next'),
// else the chapter's own buttons (Help, the close quarter, the jumps, the live toggles, and in the topic chapter away
// from Tryouts the way back to it: 'actions'), else nothing ('none'; on Tryouts the topic's plates are the guide).
// The outcomes chapter's one thing is its own next action ('outcome'), and the last chapter's is its Q&A list ('qa').
const COMPACT_ACTIONS = ['rules', 'close', 'access'];
export const compactBody = (id, closeOnScreen, place = null, qa = null) =>
  closeOnScreen
    ? 'next'
    : id === 'outcomes'
      ? 'outcome'
      : qa === 'home'
        ? 'qa'
        : COMPACT_ACTIONS.includes(id) || place === 'away' || qa === 'away'
          ? 'actions'
          : 'none';
/* The guide's one forward button (its own style, never the page's purple): Next ('next'), or the chapter's own way
   ('own': back to the topic or to the Q&A list, the outcomes chapter's next action, back from the other season), where
   Next is then an ordinary button. The last chapter on its own screen has nothing after it ('none'): it never leaves
   the demo, so its season stays on screen for questions, and Exit is in the guide's foot.
     step     the chapter's index                 place  topicPlace()         qa  qaPlace()
     outcome  the outcomes chapter's next action  other  the other seeded season is on screen */
export function guideWay({ step, place = null, qa = null, outcome = null, other = false }) {
  if (other || place === 'away' || qa === 'away' || (outcome && outcomePress(outcome))) return 'own';
  return step >= CHAPTERS.length - 1 ? 'none' : 'next';
}

// ---- The outcomes (chapter 5) ----
//
// In about 40 seconds: the close game's result with its shot chart, the season's end with the report card, the banner
// in the gym. The guide shows one next action, worked out from the save and the screen (outcomeStep), so the chapter
// goes on from wherever it starts: the close finish played out, a game still live, or chapter 4 skipped. Nothing here
// decides a result: the engine plays every game, and a season that ends without the title says so.
export const OUTCOME_STEPS = ['finish', 'play', 'result', 'season', 'banner', 'noBanner', 'done'];
/** Whether a step has a button of its own in the guide (the others leave Next as the way forward). */
export const outcomePress = id => !['noBanner', 'done'].includes(id) && OUTCOME_STEPS.includes(id);
/* The next action for the save `s` and what the screen shows:
     held    a finished game's last play is still on the court (the close finish holds its result)
     played  a game has been played since the demo's season began
     seen    the game's result has been shown in this chapter
     view    the screen
     banner  the gym is on screen with the camera on its banners
   finish  finish the game on the court: its result       season    play to the season's end, or open it: the journal
   play    play the close game to its end: its result     banner    the banner in the gym
   result  open the game's result                          noBanner  this season ended without the title: no banner
                                                           done      Next */
export function outcomeStep(
  s,
  { held = false, played = false, seen = false, view = '', banner = false } = {},
) {
  if (s.match || held) return 'finish';
  if (!s.finished) return !played ? 'play' : !seen ? 'result' : 'season';
  if (banner && s.champion) return 'done';
  if (view !== 'season') return 'season';
  return s.champion ? 'banner' : 'noBanner';
}
/** The result the chapter shows: the close game's (`closeIndex`, its place in the results) once it is played, else
 *  the latest game's; -1 with no game played. */
export const outcomeGame = (s, closeIndex) =>
  closeIndex != null && s.results[closeIndex] ? closeIndex : s.results.length - 1;
/* How a finished season ended, from the save: `kind` is 'champion', 'final' (the last game lost), 'run' (out earlier
   in the final run) or 'cut' (the regular season missed the cut); with the record, and the game that ended a run. */
export function seasonEnd(s) {
  const last = s.results.at(-1),
    kind = s.champion
      ? 'champion'
      : s.results.length <= E.seasonPlan(s).cut
        ? 'cut'
        : s.results.length === s.schedule.length
          ? 'final'
          : 'run';
  return {
    kind,
    w: s.wins,
    l: s.losses,
    opp: last?.opponent ?? '',
    home: last?.home ?? 0,
    away: last?.away ?? 0,
  };
}

/* A season that ends without the title, to show beside the demo's own: the same team, coach and preparation on
   another seed (seededSeason is what E.demoSeason builds for each seed it tries; tests/demoOutcomes.test.js checks
   they are the same), played to its end by E.playTo as the demo season is. WHICH seed is chosen (OTHER_SEED: the same
   5–2 midpoint as the demo season, into the final run, and the final lost); what happens in it is the engine's.
   It is built from the demo's own frozen copy of the data (demoData.js), as the demo season is, so the daily refresh
   never moves it. Should a re-pinned copy give that seed the title, the next seed that ends without it is used
   instead. */
export const OTHER_SEED = 37;
export function seededSeason(data, seed) {
  const g = E.createGame(data, 'Judge', E.DEMO.difficulty, seed);
  g.skills = ['euro', 'dunk'];
  return E.playTo(g, E.DEMO.week);
}
/** { seed, state }: the season played to its end; null when no seed within reach ends without the title. */
export function otherSeason(data, pin = OTHER_SEED) {
  for (let i = 0; i < E.DEMO.seeds; i++) {
    const seed = pin + i,
      state = E.playTo(seededSeason(data, seed), Infinity);
    if (state.finished && !state.champion) return { seed, state };
  }
  return null;
}

/* Where the gym's camera stands to show the banners on its end wall, from the demo's side (demoOutcome.js sets the
   gym's own camera and orbit target to it):
     box      the hung banners' bounds, { min: [x, y, z], max: [x, y, z] }: a wall across z that faces +x
     aspect   the view's width over its height        fov  its vertical field of view, in degrees
     covered  the share of the view's width, from its left, that the guide stands over
   The banners fill BANNER_VIEW.tall of the view's height, or less where its free width is the limit (wide), centred
   in the free part. The camera looks down a little (pitch), as the gym's orbit allows, and its target is at least
   `reach` away, the orbit's nearest. Returns { position, target }, or null with no banners. */
export const BANNER_VIEW = { tall: 0.62, wide: 0.88, pitch: 8, reach: 8 };
export function bannerShot(box, { aspect, fov, covered = 0 }) {
  if (!box) return null;
  const [x, y0, z0] = box.min,
    [, y1, z1] = box.max,
    half = Math.tan((fov * Math.PI) / 360),
    pitch = (BANNER_VIEW.pitch * Math.PI) / 180,
    free = 1 - covered,
    // the distance that fits the banners' height, and the one that fits their width into the free part
    d = Math.max(
      (y1 - y0) / (BANNER_VIEW.tall * 2 * half),
      (z1 - z0) / (BANNER_VIEW.wide * free * 2 * half * aspect),
    ),
    // looking toward -x the view's right is -z: the aim moves toward +z by half of what the guide covers
    aim = [x, (y0 + y1) / 2, (z0 + z1) / 2 + (covered / 2) * 2 * half * aspect * d],
    dir = [-Math.cos(pitch), -Math.sin(pitch), 0],
    position = aim.map((v, i) => v - dir[i] * d),
    reach = Math.max(d, BANNER_VIEW.reach);
  return { position, target: position.map((v, i) => v + dir[i] * reach) };
}

// ---- The Q&A list (the last chapter) ----
//
// Four things the judges ask to see, each one press from the last chapter's guide and one press back: the one-on-one
// drill (mounted by the demo as the topic's drill is, so it works on a finished season and trains nothing), the close
// game's box score, the skill tree and Gear. 1v1 is here only, never in the timed talk. Words: demo.qa.<id>.
export const QA = [
  { id: 'duel', drill: 'duel' },
  { id: 'box' },
  { id: 'skills', view: 'skills' },
  { id: 'gear', view: 'gear' },
];
const QA_STEP = CHAPTERS.length - 1;
export const QA_BACK = { step: QA_STEP, view: CHAPTERS[QA_STEP].view };
/** Where the last chapter is: 'home' (its own screen, with the list), 'away' (a screen the list opened: the guide
 *  shows the way back), or null in another chapter. */
export const qaPlace = (chapterId, view) =>
  chapterId !== CHAPTERS[QA_STEP].id ? null : view === QA_BACK.view ? 'home' : 'away';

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
