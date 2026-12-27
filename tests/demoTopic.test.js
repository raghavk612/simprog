// The judge demo's topic chapter (src/ui/demoPlan.js; drawn by src/ui/demoTopic.js): eight plates on Tryouts, two of
// them the ones the talk opens (the shooting drill and the coach's inbox); one press back to Tryouts from anywhere in
// the chapter; a fresh demo season with the press already talked to; an inbox event that is put back when it is closed
// unanswered; and a drill that never trains the demo season.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { resolveEvent } from '../src/events.js';
import { ROUTES } from '../src/ui/nav.js';
import * as P from '../src/ui/demoPlan.js';
import { demoCopy } from './fixtures/demoCopy.mjs';

const data = demoCopy(); // the demo's own copy of the data (public/data/demo-kangs.json), as the demo builds its season
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const text = s => JSON.stringify(s);

test('two plates are the ones to press, Tryouts is the one the talk stands on, and the other five are pointed at', () => {
  const by = state => P.TOPIC.filter(p => P.plateState(p) === state).map(p => p.id);
  assert.deepEqual(by('press'), ['practice', 'challenge'], 'the drill and the inbox');
  assert.deepEqual(by('here'), ['recruit'], 'Tryouts is the chapter’s own screen');
  assert.deepEqual(by('point'), ['develop', 'resources', 'morale', 'decisions', 'title']);
  assert.equal(P.TOPIC.length, 8);
});

test('Practices opens the drill itself and the challenge the inbox; every other plate opens a screen that exists', () => {
  const part = id => P.TOPIC.find(p => p.id === id);
  assert.equal(part('practice').action, 'drill');
  assert.equal(part('practice').view, undefined, 'not Prep: the drill is one press away');
  assert.equal(part('challenge').action, 'inbox');
  for (const p of P.TOPIC.filter(p => !p.action)) assert.ok(ROUTES.includes(p.view), p.id);
});

test('the topic chapter is at home on Tryouts and away on any other screen; Back to the topic lands on Tryouts', () => {
  const step = P.CHAPTERS.findIndex(c => c.id === 'topic');
  assert.equal(P.TOPIC_HOME, 'recruit');
  assert.equal(P.CHAPTERS[step].view, P.TOPIC_HOME, 'Tryouts is the chapter’s first screen');
  assert.deepEqual(P.TOPIC_BACK, { step, view: 'recruit' });
  assert.equal(P.topicPlace('topic', 'recruit'), 'home');
  for (const p of P.TOPIC.filter(p => p.view && p.view !== P.TOPIC_HOME)) {
    assert.equal(P.topicPlace('topic', p.view), 'away', p.id);
    assert.equal(P.topicPart(p.view).id, p.id, `the guide names ${p.id} on its screen`);
  }
  assert.equal(P.topicPlace('topic', 'practice'), 'away', 'a screen the presenter wandered to');
  assert.equal(P.topicPart('practice'), null);
  assert.equal(P.topicPart(P.TOPIC_HOME), null, 'at home the plates name the parts');
  for (const c of P.CHAPTERS.filter(c => c.id !== 'topic'))
    assert.equal(P.topicPlace(c.id, 'recruit'), null, `${c.id} is another chapter`);
});

test('away from Tryouts the compact guide shows the way back; at home the plates are the guide', () => {
  assert.equal(P.compactBody('topic', false, 'away'), 'actions');
  assert.equal(P.compactBody('topic', false, 'home'), 'none');
  assert.equal(P.compactBody('rules', false, null), 'actions', 'other chapters are as they were');
});

test('the fresh demo season has talked to the press: no press room waits, and the season plays on exactly as before', () => {
  const plain = E.demoSeason(data),
    settled = E.demoSeason(data);
  assert.ok(E.pressPending(plain), 'the demo season starts with a press room pending');
  assert.equal(E.nextStep(plain).id, 'press');
  assert.equal(P.settlePress(settled), true);
  assert.equal(E.pressPending(settled), false);
  assert.ok(!['press', 'inbox'].includes(E.nextStep(settled).id), E.nextStep(settled).id);
  assert.equal(settled.fans, plain.fans, 'it cost nothing');
  assert.deepEqual(settled.log, plain.log, 'and wrote nothing');
  assert.equal(P.settlePress(settled), false, 'nothing more to settle');
  // the J jump and "Play to the season's end" give the same season either way
  P.playToEnd(plain);
  P.playToEnd(settled);
  assert.equal(text(settled), text(plain));
});

test('the unexpected challenge closed without an answer leaves the save byte for byte as it was', () => {
  const save = E.demoSeason(data);
  P.settlePress(save);
  const before = text(save);
  const held = P.challengeOpened(save);
  assert.equal(save.pendingEvent.id, P.demoEvent(save).id, 'the inbox holds the demo’s event');
  assert.equal(E.nextStep(save).id, 'inbox', 'while it is open it is pending, as in the real game');
  assert.equal(P.challengeClosed(save, held), true, 'closed unanswered: taken back');
  assert.equal(text(save), before);
  assert.notEqual(E.nextStep(save).id, 'inbox', 'practice is not blocked');
});

test('answering the unexpected challenge works as in the real game: its effects stay and the inbox is empty', () => {
  const save = E.demoSeason(data);
  P.settlePress(save);
  const before = text(save);
  const held = P.challengeOpened(save);
  const r = resolveEvent(save, 0);
  assert.ok(r, 'the event resolved');
  assert.equal(P.challengeClosed(save, held), false, 'nothing to take back');
  assert.equal(save.pendingEvent, null);
  assert.notEqual(text(save), before, 'the choice changed the season');
  assert.deepEqual(
    save.eventLog.at(-1),
    { week: save.week, id: r.id, choice: r.choice },
    'and it is on record',
  );
});

test('an event the game itself put in the inbox is never taken back by the demo', () => {
  const save = E.demoSeason(data);
  const real = { id: 'recruiter', params: P.demoEvent(save).params };
  save.pendingEvent = real;
  const held = P.challengeOpened(save);
  assert.equal(save.pendingEvent, real, 'the event that was waiting is the one shown');
  assert.equal(P.challengeClosed(save, held), false);
  assert.equal(save.pendingEvent, real, 'still waiting');
});

test('the drill’s end says what a win does in a real week, and nothing in the topic chapter trains the demo season', () => {
  assert.deepEqual(P.drillVerdict({ passed: true, perfect: false, made: 2, total: 4 }), {
    tone: 'pass',
    badge: 'demo.drill.wonBadge',
    words: 'demo.drill.won',
    params: { made: 2, total: 4 },
  });
  assert.deepEqual(
    P.drillVerdict({ passed: true, perfect: true, made: 4, total: 4 }).words,
    'demo.drill.won',
  );
  assert.deepEqual(P.drillVerdict({ passed: false, perfect: false, made: 1, total: 4 }), {
    tone: 'fail',
    badge: 'demo.drill.missedBadge',
    words: 'demo.drill.missed',
    params: { made: 1, total: 4 },
  });
  // the file that mounts the drill and shows its end never reaches the engine: there is no way for it to train
  const src = read('../src/ui/demoTopic.js').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  assert.ok(!/engine\.js/.test(src), 'demoTopic.js does not import the engine');
  assert.ok(!/\btrain\(|practice-next|startPractice|nextDrill/.test(src), 'nor the practice run');
  assert.match(src, /mountDrill\(/, 'it mounts the drill by its own export');
});

test('the plates’ and the drill’s words exist in every language, with the drill’s button named the same way', async () => {
  const { LANGUAGES } = await import('../src/i18n/index.js');
  for (const { code } of LANGUAGES) {
    const d = (await import(`../src/i18n/locales/${code}.js`)).default.demo;
    for (const p of P.TOPIC) assert.ok(d.plate[p.id]?.length > 1, `${code}: demo.plate.${p.id}`);
    for (const k of ['line', 'how', 'won', 'missed', 'wonBadge', 'missedBadge'])
      assert.ok(d.drill[k]?.length > 1, `${code}: demo.drill.${k}`);
    assert.match(d.drill.how, /\{\{shoot\}\}/, `${code}: the line names the drill’s own button`);
    assert.ok(d.topicBack && d.plateOpen && d.plateHere && d.plates, `${code}: the plates’ labels`);
  }
});
