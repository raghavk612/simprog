// The judge demo's plan (src/ui/demoPlan.js): its chapters follow the 7-minute talk in order, each on a screen that
// exists; the topic chapter names every part of the FBLA topic and where it lives; the talk clock warns at 6:00 and says
// "time" at 7:00; and the inbox event the topic chapter opens is a real one, on topic, the same every time.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { EVENTS, eventStale } from '../src/events.js';
import { ROUTES } from '../src/ui/nav.js';
import * as P from '../src/ui/demoPlan.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');

test('the chapters follow the talk: in order, inside its 7 minutes, each on a screen that exists', () => {
  assert.ok(P.CHAPTERS.length >= 8);
  assert.equal(P.CHAPTERS[0].at, 0, 'the first chapter opens the talk');
  for (let i = 1; i < P.CHAPTERS.length; i++)
    assert.ok(
      P.CHAPTERS[i].at > P.CHAPTERS[i - 1].at,
      `${P.CHAPTERS[i].id} comes after ${P.CHAPTERS[i - 1].id}`,
    );
  assert.ok(P.CHAPTERS.at(-1).at < P.TALK.length, 'the last chapter starts inside the talk');
  for (const c of P.CHAPTERS) assert.ok(ROUTES.includes(c.view), `${c.id}: ${c.view} is a route`);
  assert.equal(new Set(P.CHAPTERS.map(c => c.id)).size, P.CHAPTERS.length, 'ids are unique');
  // the slots are the outline's: the close finish at 1:50, outcomes at 2:50, the close at 6:30
  const at = id => P.CHAPTERS.find(c => c.id === id).at;
  assert.equal(at('close'), 110);
  assert.equal(at('outcomes'), 170);
  assert.equal(at('closing'), 390);
});

test('every chapter has a title and a body in every language', () => {
  for (const lang of ['en', 'es', 'zh', 'fr', 'ja', 'it', 'hi']) {
    const src = read(`../src/i18n/locales/${lang}.js`),
      from = src.indexOf('\n    ch: {', src.indexOf('\n  demo: {')),
      ch = src.slice(from, src.indexOf('\n    },', from));
    assert.ok(from > 0, `${lang}: demo.ch exists`);
    for (const c of P.CHAPTERS) {
      const block = new RegExp(`\\n {6}${c.id}: \\{\\n {8}title: [^\\n]+\\n {8}body:`).test(ch);
      assert.ok(block, `${lang}: demo.ch.${c.id} has a title and a body`);
    }
  }
});

test('the topic chapter names every part of the FBLA topic, each one tap from where it lives', () => {
  const parts = P.TOPIC.map(p => p.id);
  for (const id of [
    'recruit',
    'develop',
    'practice',
    'resources',
    'morale',
    'challenge',
    'decisions',
    'title',
  ])
    assert.ok(parts.includes(id), id);
  for (const p of P.TOPIC) assert.ok(p.view ? ROUTES.includes(p.view) : p.action, `${p.id} opens something`);
});

test('the talk clock: m:ss, a quiet warning from 6:00, time from 7:00', () => {
  assert.deepEqual(P.talkClock(0), { text: '0:00', phase: 'ok' });
  assert.deepEqual(P.talkClock(65_400), { text: '1:05', phase: 'ok' });
  assert.deepEqual(P.talkClock(359_999), { text: '5:59', phase: 'ok' });
  assert.deepEqual(P.talkClock(360_000), { text: '6:00', phase: 'warn' });
  assert.deepEqual(P.talkClock(420_000), { text: '7:00', phase: 'over' });
  assert.deepEqual(
    P.talkClock(-5),
    { text: '0:00', phase: 'ok' },
    'a clock set ahead never shows a negative time',
  );
});

test('the chapter for a moment of the talk: the one whose slot holds it', () => {
  assert.equal(P.chapterAt(0), 0);
  assert.equal(P.chapterAt(19), 0);
  assert.equal(P.chapterAt(20), 1);
  assert.equal(
    P.chapterAt(110),
    P.CHAPTERS.findIndex(c => c.id === 'close'),
  );
  assert.equal(P.chapterAt(1000), P.CHAPTERS.length - 1);
});

test('the topic chapter’s unexpected challenge is a real inbox event, the same every time, and usable', () => {
  const s = E.demoSeason(data);
  assert.equal(s.pendingEvent, null, 'the demo season has nothing waiting');
  const a = P.demoEvent(s),
    b = P.demoEvent(E.demoSeason(data));
  assert.deepEqual(a, b, 'repeatable');
  assert.ok(EVENTS.some(e => e.id === a.id));
  s.pendingEvent = a;
  assert.equal(eventStale(s), false, 'the inbox will show it');
});

test('playing the demo season to its end gives an outcome to show: the title, with a report card', () => {
  const s = E.demoSeason(data);
  const out = P.playToEnd(s);
  assert.ok(s.finished);
  assert.equal(out, s.champion ? 'champion' : 'out');
  assert.equal(out, 'champion', 'the demo season is chosen to win the title');
  // refused while a game is in progress
  const live = E.demoSeason(data);
  E.demoPrep(live);
  E.startMatch(live);
  assert.equal(P.playToEnd(live), null);
  assert.ok(live.match, 'the game in progress is kept');
});
