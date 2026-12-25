// What the shared coaching screens ask of the sport being played (src/sports/screens.js), sport by sport: the guard,
// the record and the table as each sport counts them, the practice sessions in the sport's own words, the next
// opponent's rating, "Set my best depth chart" and an award's figure in the reader's number format.
// tests/sportScreens.test.js covers football's chart and figures; this file covers each function's other branches.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { setLanguage } from '../src/i18n/index.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import {
  awardFigure,
  awardsOf,
  hasLessons,
  hiddenPages,
  levelWords,
  nameKey,
  opponentRating,
  otherSport,
  pickBestChart,
  pointsTable,
  practiceOf,
  recordOf,
  rowRecord,
  sessionWords,
  shownPages,
  sportEntry,
  tableKey,
} from '../src/sports/screens.js';
import { matchRating } from '../src/sports/season.js';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const kangs = read('../public/data/kangs.json'),
  footballData = read('./fixtures/football.json'),
  soccerData = read('./fixtures/soccer.json');
const SEED = 7;
const basketball = () => E.createGame(kangs, 'Screens test', 'standard', SEED),
  football = () => sportById('football').createGame(footballData, 'Screens test', 'standard', SEED),
  soccer = () => sportById('soccer').createGame(soccerData, 'Screens test', 'standard', SEED);

test('a save of an unknown sport is read as basketball’s, and is no other sport', () => {
  // Arrange
  const unknown = { sport: 'cricket' };

  // Act
  const entry = sportEntry(unknown);

  // Assert
  assert.equal(entry.id, 'basketball');
  assert.equal(otherSport(unknown), null);
  assert.equal(otherSport(null), null, 'no save at all is basketball’s too');
  assert.equal(otherSport(football()).id, 'football');
});

test('nameKey writes a key in the sport’s own locale block', () => {
  // Arrange
  const entry = sportById('soccer');

  // Act / Assert
  assert.equal(nameKey(entry, 'pos', 'GK'), 'soccer.pos.GK');
  assert.equal(nameKey(sportById('football'), 'chart', 'string.0'), 'football.chart.string.0');
});

test('the pages a sport hides are left out of a section; basketball hides none and keeps its lessons', () => {
  // Arrange
  const pages = ['roster', 'skills', 'locker', 'staff'];

  // Act
  const hoops = { hidden: hiddenPages(basketball()), shown: shownPages(basketball(), pages) },
    soccerSave = soccer();

  // Assert
  assert.deepEqual(hoops.hidden, {});
  assert.deepEqual(hoops.shown, pages);
  assert.deepEqual(shownPages(soccerSave, pages), ['roster', 'staff']);
  assert.deepEqual(hiddenPages(soccerSave), { skills: 'noSkills', locker: 'noJerseys' });
  assert.equal(hasLessons(basketball()), true);
  assert.equal(hasLessons(soccerSave), false);
  assert.equal(hasLessons({ sport: 'cricket' }), true, 'an unknown sport is basketball’s');
});

test('practice: basketball’s sessions are earned in drills, the new sports’ are planned', () => {
  // Arrange / Act
  const hoops = practiceOf(basketball()),
    foot = practiceOf(football());

  // Assert
  assert.equal(hoops.drills, true);
  assert.equal(foot.drills, false);
  assert.ok(foot.sessions.length > 0);
});

test('sessionWords: a session the sport names in its own words gets its keys; any other, and basketball’s, none', () => {
  // Arrange
  const foot = football(),
    socc = soccer();

  // Act / Assert
  assert.deepEqual(sessionWords(foot, 'shooting'), {
    name: 'football.prep.shooting.name',
    desc: 'football.prep.shooting.desc',
  });
  assert.deepEqual(sessionWords(socc, 'defense'), {
    name: 'soccer.prep.defense.name',
    desc: 'soccer.prep.defense.desc',
  });
  assert.equal(sessionWords(foot, 'conditioning'), null, 'a shared session keeps the shared words');
  assert.equal(sessionWords(basketball(), 'shooting'), null);
});

test('opponentRating: another sport’s next opponent, rounded as a page shows it; none for basketball or after the season', () => {
  // Arrange
  const foot = football(),
    over = { ...football(), finished: true },
    past = football();
  past.week = past.schedule.length;

  // Act
  const rating = opponentRating(foot);

  // Assert
  assert.equal(rating, Math.round(matchRating(foot)));
  assert.ok(Number.isInteger(rating));
  assert.equal(opponentRating(basketball()), null);
  assert.equal(opponentRating(over), null);
  assert.equal(opponentRating(past), null, 'no game left on the schedule');
});

test('the table and the record: soccer counts points and reads W–D–L, football W–L–T, basketball W–L', () => {
  // Arrange
  const socc = { ...soccer(), wins: 5, ties: 2, losses: 3 },
    foot = { ...football(), wins: 4, ties: 1, losses: 2 },
    hoops = { ...basketball(), wins: 6, losses: 1 },
    row = { w: 3, l: 2 };

  // Act / Assert
  assert.deepEqual(pointsTable(socc), { points: { win: 3, draw: 1 } });
  assert.equal(pointsTable(foot), null);
  assert.equal(pointsTable(hoops), null);
  assert.deepEqual(recordOf(socc), [5, 2, 3]);
  assert.deepEqual(recordOf(foot), [4, 2, 1]);
  assert.deepEqual(recordOf(hoops), [6, 1]);
  assert.deepEqual(rowRecord(socc, row), [3, 0, 2], 'a row with no draws column has none');
  assert.deepEqual(rowRecord(socc, { ...row, t: 4 }), [3, 4, 2]);
  assert.deepEqual(rowRecord(foot, row), [3, 2, 0]);
  assert.deepEqual(rowRecord(foot, { ...row, t: 1 }), [3, 2, 1]);
  assert.deepEqual(rowRecord(hoops, row), [3, 2]);
});

test('a basketball record with ties (an older save) shows them; a missing ties count is no ties', () => {
  // Arrange
  const tied = { ...basketball(), wins: 2, losses: 1, ties: 1 },
    socc = { ...soccer(), wins: 1, losses: 0 };
  delete socc.ties;
  const foot = { ...football(), wins: 1, losses: 1 };
  delete foot.ties;

  // Act / Assert
  assert.deepEqual(recordOf(tied), [2, 1, 1]);
  assert.deepEqual(recordOf(socc), [1, 0, 0]);
  assert.deepEqual(recordOf(foot), [1, 1, 0]);
});

test('levelWords: a points table says draw, every other sport says tie', () => {
  // Arrange
  const soccerEntry = sportById('soccer'),
    footballEntry = sportById('football');

  // Act / Assert
  assert.deepEqual(levelWords(soccerEntry), { letter: 'soccer.table.col.d', word: 'soccer.table.draw' });
  assert.deepEqual(levelWords(footballEntry), { letter: 'sportScreens.col.t', word: 'sportScreens.tie' });
  assert.deepEqual(levelWords(null), { letter: 'sportScreens.col.t', word: 'sportScreens.tie' });
  assert.equal(tableKey(soccerEntry, 'pts', 'shared.pts'), 'soccer.table.pts');
  assert.equal(tableKey(undefined, 'pts', 'shared.pts'), 'shared.pts');
});

test('“Set my best depth chart”: set when it changed, stands when it was already the best', () => {
  // Arrange
  const s = football();
  s.depth = null; // a chart that no longer stands

  // Act
  const first = pickBestChart(s),
    again = pickBestChart(s);

  // Assert
  assert.deepEqual(first, { outcome: 'set', changed: true });
  assert.deepEqual(again, { outcome: 'stands', changed: false });
});

test('“Set my best depth chart” with fewer than eleven able to play says the roster is short', () => {
  // Arrange: all but nine are hurt
  const s = football();
  for (const p of s.players.slice(9)) p.injury = 3;

  // Act
  const picked = pickBestChart(s),
    again = pickBestChart(s);

  // Assert
  assert.deepEqual(picked, { outcome: 'short', changed: true }, 'the chart from before is cleared');
  assert.equal(s.depth, null);
  assert.deepEqual(again, { outcome: 'short', changed: false }, 'nothing left to clear');
  assert.ok(E.shortRoster(s), 'the engine agrees the roster is short');
});

test('awardsOf: each sport names its own awards, basketball’s are the engine’s', () => {
  // Arrange: a football season whose one game named a player of the game
  const hoops = basketball(),
    foot = football(),
    star = foot.players[2];
  foot.results = [{ pog: { id: star.id } }];

  // Act
  const hoopsAwards = awardsOf(hoops),
    footAwards = awardsOf(foot);

  // Assert
  assert.deepEqual(hoopsAwards, E.awards(hoops));
  assert.deepEqual(
    footAwards.find(a => a.key === 'pog'),
    { key: 'pog', id: star.id, value: 1 },
    'football counts its players of the game',
  );
});

test('awardFigure: a whole number as a count, a fraction to one decimal, in the reader’s number format', async () => {
  // Arrange
  await setLanguage('en', { persist: false });

  // Act
  const english = [awardFigure(12), awardFigure(1200), awardFigure(8.14), awardFigure(8)];
  await setLanguage('fr', { persist: false });
  const french = [awardFigure(8.14), awardFigure(7.96)];
  await setLanguage('en', { persist: false });

  // Assert
  assert.deepEqual(english, ['12', '1,200', '8.1', '8']);
  assert.deepEqual(french, ['8,1', '8,0']);
});
