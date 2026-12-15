// What tip-off skips, as a model and markup (src/ui/views/tipoff.js): the steps before tip-off, whether Tip off asks
// first, the plate with its gold tab, and what a system or a tempo changes (the Ready plate's preview).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { t } from '../src/i18n/index.js';
import { parsePreview } from '../src/ui/preview.js';
import {
  tipoffModel,
  skipWords,
  tipHeroHtml,
  beforeHtml,
  planEffect,
  planPreview,
  planSlots,
} from '../src/ui/views/tipoff.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
// The first week of a season, the break ended: unscouted, three prep days left, no game played yet.
const week = () => {
  const s = E.createGame(data, 'Tipoff', 'standard', 7);
  E.autoLineup(s);
  E.endBreak(s);
  return s;
};
// The same week with a game behind it, so the press room is waiting.
const played = () => {
  const s = week();
  s.results.push({ opponent: 'Bothell', home: 50, away: 40 });
  return s;
};
const step = (m, id) => m.steps.find(x => x.id === id);
const words = h =>
  h
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

test('three prep days left: Tip off can be pressed, asks first, and the steps say prep is 0 of 3', () => {
  const m = tipoffModel(week());
  assert.equal(m.blocked, null);
  assert.deepEqual(m.skips, [{ id: 'slots', n: E.PREP_SLOTS }]);
  assert.equal(m.ask, true);
  assert.equal(m.ready, false);
  assert.deepEqual(
    m.steps.map(x => [x.id, x.done]),
    [
      ['lineup', true],
      ['plan', true],
      ['prep', false],
    ],
  );
  assert.deepEqual([step(m, 'prep').n, step(m, 'prep').total], [0, E.PREP_SLOTS]);
  assert.equal(step(m, 'prep').view, 'practice');
  assert.equal(step(m, 'lineup').view, 'roster');
});
test('the press room waiting is a step and a skip with its cost; answered, it is done and skipped by nothing', () => {
  const s = played(),
    m = tipoffModel(s);
  assert.deepEqual(
    m.skips.map(x => x.id),
    ['slots', 'press'],
  );
  assert.deepEqual([step(m, 'press').done, step(m, 'press').action], [false, 'press-open']);
  assert.ok(skipWords(m.skips).includes(t('game.skip.press', { n: E.PRESS_SKIP_FANS })));
  s.press = { week: s.week, done: true };
  s.actions = 0;
  const after = tipoffModel(s);
  assert.equal(step(after, 'press').done, true);
  assert.equal(step(after, 'press').action, null, 'nothing left to open');
  assert.deepEqual(after.skips, []);
  assert.deepEqual([after.ask, after.ready], [false, true]);
});
test('nothing left to do: Tip off is ready and does not ask', () => {
  const s = week();
  s.actions = 0;
  const m = tipoffModel(s);
  assert.deepEqual([m.blocked, m.ask, m.ready], [null, false, true]);
  assert.equal(step(m, 'prep').done, true);
  assert.equal(step(m, 'prep').n, E.PREP_SLOTS);
});
test('a break due and the inbox are steps too; the inbox blocks tip-off, so nothing asks', () => {
  const s = E.createGame(data, 'Tipoff', 'standard', 7);
  E.autoLineup(s);
  const pre = tipoffModel(s);
  assert.equal(step(pre, 'break').break, 'pre');
  assert.equal(step(pre, 'break').view, 'recruit');
  assert.ok(pre.skips.some(x => x.id === 'break'));
  const w = week();
  w.pendingEvent = { id: 'x' };
  const m = tipoffModel(w);
  assert.equal(m.blocked, 'inbox');
  assert.deepEqual([m.ask, m.ready], [false, false]);
  assert.deepEqual([step(m, 'inbox').done, step(m, 'inbox').action], [false, 'inbox-open']);
});
test('a lineup problem or a short roster: the lineup step is not done and tip-off is blocked', () => {
  const s = week();
  s.players.find(p => p.starter).injury = 2;
  const m = tipoffModel(s);
  assert.equal(m.blocked, 'issues');
  assert.equal(step(m, 'lineup').done, false);
  assert.deepEqual([m.ask, m.ready], [false, false]);
});

test('the plate: Tip off is the purple button, never disabled when a game can be played, its tab in its description', () => {
  const m = tipoffModel(played()),
    h = tipHeroHtml(m);
  const button = /<button[^>]*data-action="start-match"[^>]*>/.exec(h)[0];
  assert.match(button, /class="primary[^"]*"/);
  assert.doesNotMatch(button, /disabled/);
  const id = /aria-describedby="([\w-]+)"/.exec(button)[1],
    tab = new RegExp(`<[a-z]+ class="gd-tip-tab" id="${id}">([\\s\\S]*?)</`).exec(h)[1];
  assert.equal(words(tab), t('game.skipTab', { list: skipWords(m.skips) }));
  assert.ok(words(tab).includes(t('game.skip.slots', { n: 3 })), 'the tab lists the prep days');
  assert.ok(words(tab).includes(t('game.skip.press', { n: E.PRESS_SKIP_FANS })), 'and the press room');
  assert.ok(h.startsWith('<div class="page-action'), 'it is the page’s one way forward');
  assert.equal(h.match(/class="primary/g).length, 1, 'one purple button');
  assert.doesNotMatch(h, /gd-tip-edge/, 'no gold edge while steps remain');
});
test('the plate with nothing left: no tab, and a gold edge that is decoration', () => {
  const s = week();
  s.actions = 0;
  const m = tipoffModel(s),
    h = tipHeroHtml(m);
  assert.doesNotMatch(h, /gd-tip-tab|aria-describedby/);
  assert.match(h, /<span class="gd-tip-edge" aria-hidden="true"><\/span><\/button>/);
  assert.equal(
    tipHeroHtml({ ...m, blocked: 'inbox' }),
    '',
    'a blocked tip-off has no plate: the screen says why',
  );
});
test('the chip line: every step is a small secondary that goes to its step, done or to do in words', () => {
  const m = tipoffModel(played()),
    h = beforeHtml(m);
  assert.ok(words(h).startsWith(t('gameday.before')));
  const chips = [...h.matchAll(/<button class="secondary small gd-step"[^>]*>[\s\S]*?<\/button>/g)].map(
    x => x[0],
  );
  assert.equal(chips.length, 4);
  assert.match(chips[0], /data-view="roster"/);
  assert.match(chips[1], /data-action="gd-plan"/);
  assert.match(chips[2], /data-view="practice"/);
  assert.match(chips[3], /data-action="press-open"/);
  assert.equal(words(chips[0]), `${t('gameday.step.lineup')} ✓ ${t('gameday.step.done')}`);
  assert.equal(
    words(chips[2]),
    `${t('gameday.step.prep', { n: 0, total: E.PREP_SLOTS })} ${t('gameday.step.todo')}`,
  );
  assert.doesNotMatch(h, /class="primary/);
  // a step with nowhere left to go is a tag, not a button
  const s = played();
  s.press = { week: s.week, done: true };
  assert.match(beforeHtml(tipoffModel(s)), /<span class="gd-step-tag"[^>]*>/);
});

test('a tempo’s effect is the energy a full game on the floor costs, from the engine’s own rates', () => {
  const s = week();
  const steady = planEffect(s, 'pace', 'steady'),
    fast = planEffect(s, 'pace', 'fast');
  assert.equal(steady.drain, Math.round(E.RULES.regulation * E.PLAN_FX.drain.steady));
  assert.equal(fast.drain, Math.round(E.RULES.regulation * E.PLAN_FX.drain.fast));
  assert.ok(fast.drain > steady.drain);
});
test('a system’s effect: the counter only once scouted, pressure’s steals, the zone’s clock', () => {
  const s = week(),
    counter = E.COUNTER[E.opponent(s).style];
  assert.equal(
    planEffect(s, 'tactic', counter).notes.some(n => n.id === 'counter'),
    false,
    'unscouted',
  );
  s.scouted = true;
  assert.deepEqual(
    planEffect(s, 'tactic', counter).notes.find(n => n.id === 'counter'),
    {
      id: 'counter',
      n: -E.PLAN_FX.counter * 100,
    },
  );
  const steals = planEffect(s, 'tactic', 'pressure').notes.find(n => n.id === 'steals');
  assert.equal(steals.n, Math.round((E.PLAN_FX.pressSteal - E.PLAN_FX.steal) * E.RULES.regulation));
  assert.ok(planEffect(s, 'tactic', 'zone').notes.some(n => n.id === 'clock' && n.n === E.TUNING.packed));
  assert.deepEqual(planEffect(s, 'tactic', 'nope'), { drain: null, notes: [], unknown: false });
});
test('a card’s preview names the Ready plate’s slots: the drain and its ghost for a tempo, a line for a system', () => {
  const s = week(),
    fast = parsePreview(planPreview(s, 'pace', 'fast')),
    press = parsePreview(planPreview(s, 'tactic', 'pressure'));
  assert.deepEqual(Object.keys(fast).sort(), ['drain', 'drainBar']);
  assert.ok(fast.drain.startsWith('−'), fast.drain);
  assert.match(fast.drainBar, /^inset\(0 [\d.]+% 0 [\d.]+%\)$/);
  assert.deepEqual(Object.keys(press), ['plan']);
  assert.ok(press.plan.length > 0);
});

// ---- Fix round 1 ----

// The visitors' shot factor the engine itself records for a system, on a game it plays: the first visitors' play of the
// first possession. Read from the play, so the test holds the preview to the engine's rule, whatever its formula.
const visitorsTactics = (s, tactic) => {
  const g = structuredClone(s);
  E.startMatch(g);
  g.match.tactic = tactic;
  const play = E.possession(g).plays.find(p => p.team === 'away');
  return play.impacts.tactics;
};
test('an unscouted counter: the engine applies it, so the preview never says the plan leaves the odds alone', () => {
  const s = week(),
    counter = E.COUNTER[E.opponent(s).style],
    other = ['balanced', 'zone', 'pressure', 'perimeter'].find(k => k !== counter);
  assert.equal(s.scouted, false);
  const applied = visitorsTactics(s, counter);
  assert.ok(applied < 0, `the engine takes the counter off their shots unscouted (${applied})`);
  assert.equal(visitorsTactics(s, other), 0, 'and nothing for another system');
  // every system the engine can name as a counter (Perimeter is none: its own test is below)
  for (const key of Object.values(E.COUNTER)) {
    const line = planSlots(s, 'tactic', key).plan;
    assert.ok(
      line.includes(t('gameday.fx.unscouted')),
      `${key}: says scouting shows what it counters (“${line}”)`,
    );
    assert.ok(!/odds/i.test(line), `${key}: denies nothing (“${line}”)`);
  }
  // nothing gives away which system is the counter before scouting
  assert.equal(
    planEffect(s, 'tactic', counter).notes.some(n => n.id === 'counter'),
    false,
  );
  assert.equal(planEffect(s, 'tactic', counter).unknown, true);
  // scouted, the counter's line carries the engine's own figure, and no other system's does
  s.scouted = true;
  const note = planEffect(s, 'tactic', counter).notes.find(n => n.id === 'counter');
  assert.equal(note.n, applied, 'the figure is the one the engine recorded');
  assert.ok(!planSlots(s, 'tactic', counter).plan.includes(t('gameday.fx.unscouted')));
  assert.equal(
    planEffect(s, 'tactic', other).notes.some(n => n.id === 'counter'),
    false,
  );
  assert.equal(planEffect(s, 'tactic', other).unknown, false);
});
test('no plan line says the plan changes nothing: the plain line only says the moves change', () => {
  assert.ok(!/odds|nothing|no change/i.test(t('gameday.fx.plain')), t('gameday.fx.plain'));
});
test('the lineup chip is not done while the inbox hides a lineup problem', () => {
  const s = week();
  s.players.find(p => p.starter).injury = 2;
  s.pendingEvent = { id: 'x' };
  const m = tipoffModel(s);
  assert.equal(m.blocked, 'inbox', 'the inbox is what blocks tip-off');
  assert.equal(step(m, 'lineup').done, false, 'and the lineup still has its problem');
  const fine = week();
  fine.pendingEvent = { id: 'x' };
  assert.equal(step(tipoffModel(fine), 'lineup').done, true);
});
test('only a system the engine can name as a counter may be the unscouted one: Perimeter never is', () => {
  const s = week();
  assert.equal(s.scouted, false);
  const counters = Object.values(E.COUNTER);
  assert.ok(!counters.includes('perimeter'), 'the engine never names Perimeter as a counter');
  for (const key of counters) assert.equal(planEffect(s, 'tactic', key).unknown, true, key);
  assert.equal(planEffect(s, 'tactic', 'perimeter').unknown, false);
  assert.ok(
    !(planSlots(s, 'tactic', 'perimeter').plan ?? '').includes(t('gameday.fx.unscouted')),
    'so its line never says to scout them to see what it counters',
  );
  assert.ok(planSlots(s, 'tactic', 'zone').plan.includes(t('gameday.fx.unscouted')));
  s.scouted = true;
  for (const key of [...counters, 'perimeter'])
    assert.equal(planEffect(s, 'tactic', key).unknown, false, key);
});
