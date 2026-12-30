// Help in a football season: the handbook's topics are football's own (src/sports/football/help.js, drawn by
// src/ui/views/sportHelp.js) with the rules' and the season's numbers and the pages' own words, where it once showed
// basketball's handbook (its rotation, its court rules and its gym's keys) under a note that it was basketball's.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { DEFAULT_KEYS, keyLabel } from '../src/keys.js';
import { t, setLanguage, LANGUAGES } from '../src/i18n/index.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { RULES } from '../src/sports/football/rules.js';
import { SPEC } from '../src/sports/football/season.js';
import { SPEEDS } from '../src/sports/football/ui/views/live.js';
import { chapterHtml } from '../src/ui/views/sportHelp.js';

const entry = sportById('football'),
  { help } = entry;
const facts = { plan: { n: 10, cut: 9, need: 5 }, run: 'Title run', games: 50 };
const ctx = {
  keys: DEFAULT_KEYS,
  kbd: k => `<kbd>${k}</kbd>`,
  row: (caps, words) => `<div>${caps}<span>${words}</span></div>`,
  chips: list => list.map(([a, b]) => `<p><strong>${a}</strong><span>${b}</span></p>`).join(''),
};
const draw = (id, more = {}) => chapterHtml(help.chapter(id, { ...facts, ...more }), ctx);
const OWN = help.tabs.filter(id => id !== 'difficulty');

test('football’s Help has its own topics, and none of them speaks of basketball', () => {
  assert.deepEqual(help.tabs, ['goal', 'week', 'chart', 'skills', 'game', 'difficulty', 'controls', 'data']);
  assert.equal(help.chapter('difficulty', facts), null, 'the levels are the handbook’s own page');
  for (const id of help.tabs) {
    assert.ok(t(help.tabName(id)) !== help.tabName(id), `${id} has a name`);
    if (id === 'difficulty') continue;
    for (const plan of [facts.plan, null]) {
      const html = draw(id, { plan });
      assert.doesNotMatch(html, /NaN|undefined|\{\{|football\.|hb\.|settings\./, id);
      assert.doesNotMatch(
        html,
        /basketball|tip-off|court|gym|possession|three-pointer|rebound|skill drill|rotation|huddle/i,
        `${id} speaks of basketball`,
      );
    }
  }
  assert.equal(t(help.tabName('chart')), 'Depth chart');
});

test('Help’s numbers are the rules’ and the season’s', () => {
  const chart = draw('chart'),
    game = draw('game'),
    week = draw('week');
  assert.match(chart, new RegExp(`${RULES.onField} start on each side of the ball`));
  assert.match(chart, new RegExp(`fewer than ${SPEC.minPlayers} players`));
  assert.match(chart, new RegExp(`recorded 0–${SPEC.forfeitScore.them}`));
  assert.match(chart, new RegExp(`<strong>${E.GPA_LINE.toFixed(1)}\\+</strong>`));
  assert.ok(E.eligible({ gpa: E.GPA_LINE, injury: 0, energy: 15 }), 'who may play: the chips’ lines');
  assert.ok(!E.eligible({ gpa: E.GPA_LINE, injury: 0, energy: 14 }));
  assert.match(game, new RegExp(`<strong>${RULES.periods} × ${RULES.periodSec / 60}</strong>`));
  assert.match(game, new RegExp(`<strong>${RULES.timeouts}</strong><span>timeouts a half`));
  assert.match(
    game,
    new RegExp(`<strong>${SPEEDS.map(n => `${n}×`).join(' ')}</strong>`),
    'Game day’s speeds',
  );
  // overtime: the first two series from the 25, every later one from the 10 (rules.js overtime.lines)
  const [first, second, later] = RULES.overtime.lines;
  assert.equal(RULES.overtime.lines.length, 3, 'Help says “from the third”: the rules have three lines');
  assert.equal(second, first);
  assert.match(game, new RegExp(`opponent’s ${first}-yard line`));
  assert.match(game, new RegExp(`From the third, each series starts at the ${later}\\.`));
  assert.match(week, new RegExp(`<strong>${E.PREP_SLOTS}</strong><span>prep slots`));
  assert.match(week, new RegExp(`<strong>\\+${E.ECON.base}<`));
  assert.match(week, new RegExp(`<strong>${SPEC.rosterMax}<`));
  assert.match(week, new RegExp(`${E.ECON.upkeep} for assistant upkeep and ${E.ECON.travel} `));
  assert.match(draw('goal'), /<strong>5 of 9<\/strong>/);
  assert.match(draw('data'), /<strong>50<\/strong>/);
});

test('Help names what the pages name: the positions, the chart’s button, Game day’s panels and its tag', () => {
  const chart = draw('chart'),
    game = draw('game');
  for (const pos of entry.positions)
    assert.ok(chart.includes(`<dt>${pos}</dt><dd>${t(`football.pos.${pos}`)}</dd>`), pos);
  assert.ok(chart.includes(`“${t('football.chart.best')}”`), 'the button’s own words');
  for (const key of ['football.ui.decision.rec', 'football.ui.pre.plan', 'football.ui.calls.title'])
    assert.ok(game.includes(`“${t(key)}”`), key);
});

test('the keys are Game day’s own: every one football reads, and the page’s fixed letters', () => {
  const keys = draw('controls');
  for (const action of entry.keys)
    assert.ok(keys.includes(`<kbd>${keyLabel(DEFAULT_KEYS[action])}</kbd>`), action);
  for (const gone of ['skipQuarter', 'camWide', 'camAuto'])
    assert.ok(!keys.includes(`<kbd>${keyLabel(DEFAULT_KEYS[gone])}</kbd>`), `${gone} is basketball’s`);
  assert.match(
    chapterHtml(help.chapter('controls', facts), { ...ctx, keys: { ...DEFAULT_KEYS, nextPlay: 'KeyX' } }),
    /<kbd>X<\/kbd><kbd>→<\/kbd>/,
    'a key the coach has changed shows as he set it',
  );
  // the page's own keys (src/sports/football/ui/shortcuts.js) are the ones named here
  const page = fs.readFileSync(new URL('../src/sports/football/ui/shortcuts.js', import.meta.url), 'utf8');
  for (const code of ['KeyD', 'KeyK', 'KeyF', 'ArrowRight']) assert.ok(page.includes(`'${code}'`), code);
  for (const letter of ['D', 'K', 'F', '1–5']) assert.ok(keys.includes(`<kbd>${letter}</kbd>`), letter);
});

test('every topic is written in every language', async () => {
  const english = Object.fromEntries(OWN.map(id => [id, draw(id)]));
  try {
    for (const { code } of LANGUAGES.filter(l => l.code !== 'en')) {
      await setLanguage(code, { persist: false });
      for (const id of OWN) {
        const html = draw(id);
        assert.doesNotMatch(html, /football\.|hb\.|\{\{|undefined/, `${code} ${id}`);
        assert.notEqual(html, english[id], `${code} ${id} is in English`);
      }
      assert.notEqual(t(help.tabName('chart')), 'Depth chart', code);
    }
  } finally {
    await setLanguage('en', { persist: false });
  }
});

test('basketball’s Help is the handbook’s own, with no topics of football’s', () => {
  assert.equal(sportById('basketball').help, undefined);
  assert.notEqual(sportById('soccer').help, help);
});
