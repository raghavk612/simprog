// Help and Settings in a soccer season: the handbook's topics are soccer's own (src/sports/soccer/help.js, drawn by
// src/ui/views/sportHelp.js), with the engine's and the season's numbers and the pages' own words, and Settings lists
// the keys a soccer match answers. Basketball's Help is the handbook's as it was; football's is its own
// (tests/football.screens.help.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { ACTIONS, DEFAULT_KEYS } from '../src/keys.js';
import { t, setLanguage } from '../src/i18n/index.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { RULES } from '../src/sports/soccer/rules.js';
import { SPEC } from '../src/sports/soccer/season.js';
import { chapterHtml } from '../src/ui/views/sportHelp.js';
import { statColumns } from '../src/ui/views/sportStats.js';

const entry = sportById('soccer'),
  { help } = entry;
const facts = {
  plan: { n: 20, cut: 16, need: 8 },
  run: 'Title run',
  games: 50,
  columns: statColumns(entry),
  tiers: ['hb.r.tiers', { list: 'Bronze <65', mid: '65', high: '75' }],
};
const ctx = {
  keys: DEFAULT_KEYS,
  kbd: k => `<kbd>${k}</kbd>`,
  row: (caps, words) => `<div>${caps}<span>${words}</span></div>`,
  chips: list => list.map(([a, b]) => `<p><strong>${a}</strong><span>${b}</span></p>`).join(''),
};
const draw = (id, more = {}) => chapterHtml(help.chapter(id, { ...facts, ...more }), ctx);

test('soccer’s Help has its own topics, and none of them speaks of basketball', () => {
  assert.deepEqual(help.tabs, [
    'goal',
    'week',
    'squad',
    'skills',
    'match',
    'figures',
    'difficulty',
    'controls',
    'data',
  ]);
  assert.equal(help.chapter('difficulty', facts), null, 'the levels are the handbook’s own page');
  for (const id of help.tabs) {
    assert.ok(t(help.tabName(id)) !== help.tabName(id), `${id} has a name`);
    if (id === 'difficulty') continue;
    for (const plan of [facts.plan, null]) {
      const html = draw(id, { plan });
      assert.doesNotMatch(html, /NaN|undefined|\{\{|soccer\.|hb\./, id);
      assert.doesNotMatch(
        html,
        /basketball|quarter|timeout|tip-off|court|gym|possession|three-pointer|rebound|skill drill/i,
        `${id} speaks of basketball`,
      );
    }
  }
});

test('Help’s numbers are the engine’s and the season’s', () => {
  const squad = draw('squad'),
    match = draw('match'),
    week = draw('week');
  assert.match(squad, new RegExp(`<strong>${RULES.onField}</strong><span>starters`));
  assert.match(squad, new RegExp(`fewer than ${RULES.minPlayers} players`));
  assert.match(squad, new RegExp(`recorded 0–${SPEC.forfeitScore.them}`));
  assert.match(match, new RegExp(`${RULES.periods} × ${RULES.periodSec / 60}<`));
  assert.match(match, new RegExp(`${RULES.overtime.periods} × ${RULES.overtime.periodSec / 60}<`));
  assert.match(week, new RegExp(`<strong>\\+${E.ECON.base}<`));
  assert.match(week, new RegExp(`<strong>${SPEC.rosterMax}<`));
  assert.match(week, new RegExp(`${E.ECON.upkeep} for assistant upkeep and ${E.ECON.travel} `));
  assert.match(draw('goal'), /<strong>8 of 16<\/strong>/);
  assert.match(draw('data'), /<strong>50<\/strong>/);
});

test('every short name the pages use is spelled out: the positions and Full stats’ columns, in the pages’ own words', async () => {
  for (const pos of entry.positions)
    assert.ok(draw('squad').includes(`<dt>${pos}</dt><dd>${t(`soccer.pos.${pos}`)}</dd>`), pos);
  const figures = draw('figures');
  for (const col of statColumns(entry))
    assert.ok(
      figures.includes(`<dt>${t(`soccer.col.${col}`)}</dt><dd>${t(`soccer.statFull.${col}`)}</dd>`),
      col,
    );
  assert.match(figures, /one time in four adds 0\.25/);
  try {
    await setLanguage('es', { persist: false });
    assert.match(draw('figures'), /0,25/, 'a number in the reader’s format');
  } finally {
    await setLanguage('en', { persist: false });
  }
});

test('the keys Help and Settings show are the ones a soccer match answers', () => {
  assert.deepEqual(
    entry.keys.filter(a => !ACTIONS.includes(a)),
    [],
  );
  for (const gone of ['timeout', 'skipQuarter', 'camWide', 'camAuto'])
    assert.ok(!entry.keys.includes(gone), gone);
  const keys = { ...DEFAULT_KEYS, nextPlay: 'KeyX' };
  assert.match(
    chapterHtml(help.chapter('controls', facts), { ...ctx, keys }),
    /<kbd>X<\/kbd><kbd>→<\/kbd>/,
    'a key the coach has changed shows as he set it',
  );
  // the page's own keys (src/sports/soccer/ui/live.js) are the ones named here
  const live = fs.readFileSync(new URL('../src/sports/soccer/ui/live.js', import.meta.url), 'utf8');
  for (const code of ['KeyC', 'KeyK', 'KeyF', 'ArrowRight']) assert.ok(live.includes(`'${code}'`), code);
});

test('basketball’s Help is the handbook’s and football’s its own; basketball’s Settings list every key, football’s its own', () => {
  assert.equal(sportById('basketball').help, undefined);
  assert.notEqual(sportById('football').help, help, 'football’s topics are not soccer’s');
  assert.equal(sportById('basketball').keys, undefined);
  assert.ok(sportById('football').keys.length < ACTIONS.length);
});
