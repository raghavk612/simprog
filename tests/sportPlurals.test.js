// A count that another sport's pages can show as 1 takes its language's plural form (src/i18n counted: the strings'
// `.one` and `.other`): the fast sim's line, the win-probability graph's scores, the report card's award figures and
// practice sessions, and a short roster's warning. Each is said with 1 and with 2 in English, through the code that
// says it, and every language has both forms of each, with English's placeholders.
import test from 'node:test';
import assert from 'node:assert/strict';
import en from '../src/i18n/locales/en.js';
import { LANGUAGES, t } from '../src/i18n/index.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import * as F from '../src/sports/football/engine.js';
import { awardValueText, practiceText } from '../src/sports/screens.js';
import { shortWarning } from '../src/ui/sportGameDay.js';
import { counted as footballCounted } from '../src/sports/football/ui/views/words.js';
import { counted as soccerCounted } from '../src/sports/soccer/ui/views/words.js';
import { resultsReport, wpGraphHtml } from '../src/sports/football/ui/views/results.js';

const PLURALS = [
  'football.ui.say.simmed',
  'soccer.ui.say.simmed',
  'football.ui.res.wpAria',
  'football.awardValue.defense',
  'football.awardValue.pog',
  'soccer.awardValue.boot',
  'soccer.awardValue.glove',
  'soccer.awardValue.pog',
  'sportScreens.reportPractice',
  'sportSeason.game.short',
];
// The single strings the forms took the place of.
const GONE = ['football.ui.say.simmedOne', 'soccer.ui.say.simmedOne'];
const at = (pack, key) => key.split('.').reduce((o, k) => o?.[k], pack);
const holes = text => [...String(text).matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]).sort();
// A live page's context as the pages build it, with no plural rules of its host's (English's are taken then).
const page = { t, up: s => String(s).toUpperCase(), n: (v, d = 0) => Number(v).toFixed(d) };
const football = sportById('football'),
  soccer = sportById('soccer');

test('every language has both plural forms of each count, with English’s placeholders, and no single string left', async () => {
  for (const { code } of LANGUAGES) {
    // Arrange
    const pack = (await import(`../src/i18n/locales/${code}.js`)).default;
    for (const key of PLURALS)
      for (const form of ['one', 'other']) {
        // Act
        const text = at(pack, `${key}.${form}`);
        // Assert
        assert.equal(typeof text, 'string', `${code} ${key}.${form}`);
        assert.deepEqual(holes(text), holes(at(en, `${key}.${form}`)), `${code} ${key}.${form}`);
      }
    for (const key of GONE) assert.equal(at(pack, key), undefined, `${code} ${key}`);
  }
});

test('the fast sim says one play or event passed, or several', () => {
  assert.equal(footballCounted(page, 'say.simmed', 1), 'Simmed 1 play.');
  assert.equal(footballCounted(page, 'say.simmed', 2), 'Simmed 2 plays.');
  assert.equal(soccerCounted(page, 'say.simmed', 1), '1 event passed.');
  assert.equal(soccerCounted(page, 'say.simmed', 2), '2 events passed.');
});

test('the win-probability graph counts the scores it marks: one score, or two', () => {
  // Arrange: a played game's report, with one of its scores marked, then two
  const m = F.createMatch({
    home: F.makeOpponent('Lake Washington', 72, 3),
    away: F.makeOpponent('Bothell', 70, 4),
    seed: 2,
  });
  F.simToEnd(m);
  const report = resultsReport(m, 'home'),
    marked = n => ({ ...report, wp: { ...report.wp, marks: Array(n).fill(report.wp.marks[0]) } }),
    c = { ...page, side: report.side, teams: report.teams };
  // Act
  const label = n => /<svg class="fbr-graph"[^>]* aria-label="([^"]*)"/.exec(wpGraphHtml(c, marked(n)))[1];
  // Assert
  assert.ok(report.wp.marks.length > 0, 'the game had a score to mark');
  assert.match(label(1), /, with 1 score marked\.$/);
  assert.match(label(2), /, with 2 scores marked\.$/);
});

test('the report card counts an award’s figure in the singular and the plural, and leaves a rating as it was', () => {
  assert.equal(awardValueText(football, 'defense', 1), '1 tackle');
  assert.equal(awardValueText(football, 'defense', 2), '2 tackles');
  assert.equal(awardValueText(football, 'pog', 1), '1 game');
  assert.equal(awardValueText(football, 'pog', 2), '2 games');
  assert.equal(awardValueText(soccer, 'boot', 1), '1 goal');
  assert.equal(awardValueText(soccer, 'boot', 2), '2 goals');
  assert.equal(awardValueText(soccer, 'glove', 1), '1 clean sheet');
  assert.equal(awardValueText(soccer, 'glove', 2), '2 clean sheets');
  assert.equal(awardValueText(soccer, 'pog', 1), '1 match');
  assert.equal(awardValueText(soccer, 'pog', 2), '2 matches');
  assert.equal(awardValueText(football, 'mvp', 8.14), '8.1 impact per game');
  assert.equal(awardValueText(soccer, 'improved', 12), '+12 skill since day one');
});

test('the report card counts its practice sessions, and a short roster’s warning its players, one or two', () => {
  assert.equal(practiceText(1), '1 practice session run');
  assert.equal(practiceText(2), '2 practice sessions run');
  assert.equal(
    shortWarning({ eligible: 1, need: 11 }),
    'Only 1 player may play and a team needs 11: playing now forfeits the game.',
  );
  assert.equal(
    shortWarning({ eligible: 2, need: 11 }),
    'Only 2 players may play and a team needs 11: playing now forfeits the game.',
  );
});
