// The judge demo's plan, with no DOM so tests import it (demo.js draws the guide from it).
//
// The chapters follow the 7-minute FBLA talk (docs/presentation-outline.md) in its order, each at its slot in seconds,
// so a presenter presses Next through the talk, or a chapter's number to jump to it. Each chapter opens a screen
// (`view`); `land` names what the guide does on arrival besides (demo.js): `close` lands in the demo season's close
// fourth quarter, `result` finishes a game still in progress so its result shows. Its title and words are
// demo.ch.<id> in the locales.
import * as E from '../engine.js';
import { EVENTS } from '../events.js';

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
// screen that holds it, or the guide's own action (the coach's inbox). Words: demo.topic.<id>.
export const TOPIC = [
  { id: 'recruit', view: 'recruit' },
  { id: 'develop', view: 'skills' },
  { id: 'practice', view: 'practice' },
  { id: 'resources', view: 'hubShop' },
  { id: 'morale', view: 'roster' },
  { id: 'challenge', action: 'inbox' },
  { id: 'decisions', view: 'game' },
  { id: 'title', view: 'bracket' },
];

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
