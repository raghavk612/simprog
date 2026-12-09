import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { setLanguage } from '../src/i18n/index.js';
import { KEYS_MAX, keysHtml, keysRows } from '../src/ui/views/keys.js';

// "Keys to the game" (views/keys.js): the head-to-head rows from both teams' totals, their bars and their markup.
const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const side = (o = {}) => ({
  fgm: 13,
  fga: 30,
  tpm: 4,
  tpa: 6,
  reb: 19,
  ast: 4,
  stl: 1,
  blk: 2,
  tov: 4,
  ...o,
});
const TOTALS = {
  home: side(),
  away: side({ fgm: 14, fga: 31, tpm: 3, tpa: 7, reb: 15, ast: 2, stl: 4, blk: 2, tov: 1 }),
};
const NAMES = { us: 'Kangs', them: 'Redmond' };
const row = (rows, key) => rows.find(r => r.key === key);

test(`the rows are FG%, threes, rebounds, assists, turnovers and steals: ${KEYS_MAX} of them, with their numbers`, async () => {
  // Arrange
  await setLanguage('en');
  // Act
  const rows = keysRows(TOTALS);
  // Assert
  assert.deepEqual(
    rows.map(r => r.key),
    ['fg', 'tp', 'reb', 'ast', 'tov', 'stl'],
  );
  assert.equal(rows.length, KEYS_MAX);
  assert.deepEqual(
    [row(rows, 'fg').home.text, row(rows, 'fg').home.sub, row(rows, 'fg').away.text],
    ['43%', '13/30', '45%'],
  );
  assert.deepEqual([row(rows, 'tp').home.text, row(rows, 'tp').away.text], ['4/6', '3/7']);
  assert.deepEqual([row(rows, 'reb').home.text, row(rows, 'reb').away.text], ['19', '15']);
});
test('the two bars of a row are scaled against each other: the larger number is the full bar', () => {
  const rows = keysRows(TOTALS);
  assert.deepEqual(row(rows, 'reb').bars, [1, 15 / 19]);
  assert.deepEqual(row(rows, 'ast').bars, [1, 0.5]);
  assert.deepEqual(row(rows, 'tp').bars, [1, 0.75], 'threes are scaled by makes');
  assert.equal(row(rows, 'fg').bars[1], 1, 'shooting by its percentage');
  assert.ok(Math.abs(row(rows, 'fg').bars[0] - 13 / 30 / (14 / 31)) < 1e-9);
});
test('turnovers are lower-is-better: the bars flip, so the team with fewer has the longer bar and the lead', () => {
  // Arrange and act
  const tov = row(keysRows(TOTALS), 'tov');
  // Assert: the Kangs lost it 4 times, the visitors once
  assert.equal(tov.lower, true);
  assert.deepEqual([tov.home.text, tov.away.text], ['4', '1'], 'the numbers stay each team’s own');
  assert.deepEqual(tov.bars, [0.25, 1]);
  assert.equal(tov.lead, 'away');
});
test('the lead is the better side, and nobody’s when level', () => {
  const rows = keysRows(TOTALS);
  assert.equal(row(rows, 'reb').lead, 'home');
  assert.equal(row(rows, 'stl').lead, 'away');
  assert.equal(row(rows, 'fg').lead, 'away');
  assert.equal(row(keysRows({ home: side(), away: side() }), 'reb').lead, null);
});
test('nothing to compare draws no bar and divides by nothing', () => {
  // Arrange: no assists, no shots at all
  const zero = side({ fgm: 0, fga: 0, tpm: 0, tpa: 0, ast: 0, tov: 0 });
  // Act
  const rows = keysRows({ home: zero, away: zero });
  // Assert
  assert.deepEqual(row(rows, 'ast').bars, [0, 0]);
  assert.deepEqual(row(rows, 'fg').bars, [0, 0]);
  assert.equal(row(rows, 'fg').home.text, '0%');
  assert.deepEqual(row(rows, 'tov').bars, [0, 0]);
  assert.ok(rows.every(r => r.bars.every(Number.isFinite)));
});
test('a result with no visitors’ shots (an older save) drops the shooting rows and still has five', () => {
  // Arrange
  const { fgm, fga, tpm, tpa, ...rest } = TOTALS.away;
  // Act
  const rows = keysRows({ home: TOTALS.home, away: rest });
  // Assert
  assert.deepEqual(
    rows.map(r => r.key),
    ['reb', 'ast', 'tov', 'stl', 'blk'],
  );
});
test('no totals, no panel', () => {
  assert.deepEqual(keysRows(null), []);
  assert.equal(keysHtml(null, NAMES), '');
});
test('the panel is a table for a screen reader: a heading, both teams as column headers, each stat a row header with two cells', async () => {
  // Arrange
  await setLanguage('en');
  // Act
  const out = keysHtml(TOTALS, NAMES);
  // Assert
  assert.match(out, /<h3 id="keys-h">Keys to the game<\/h3>/);
  assert.match(out, /role="table" aria-labelledby="keys-h"/);
  assert.equal(out.match(/role="columnheader"/g).length, 3);
  assert.equal(out.match(/role="rowheader"/g).length, KEYS_MAX);
  assert.equal(out.match(/role="cell"/g).length, KEYS_MAX * 2);
  assert.equal(
    out.match(/class="keys-bar[^"]*" aria-hidden="true"/g).length,
    KEYS_MAX * 2,
    'bars are decoration',
  );
  assert.match(out, /Turnovers<small>Fewer is better<\/small>/, 'the flipped row says why');
  assert.match(out, />Kangs</);
  assert.match(out, />Redmond</);
});
test('each row carries its place for the stagger and its bars’ lengths, and marks the side that leads', () => {
  const out = keysHtml(TOTALS, NAMES);
  assert.match(out, /class="keys-row keys-lead-home" role="row" style="--i:2"/, 'rebounds: the third row');
  assert.match(out, /style="--v:0\.789"/, '15 of 19 rebounds');
  assert.match(out, /class="keys-row keys-lead-away" role="row" style="--i:4"/, 'turnovers');
});
test('a team name from the save is escaped', () => {
  const out = keysHtml(TOTALS, { us: 'Kangs', them: '<img src=x onerror=alert(1)>' });
  assert.doesNotMatch(out, /<img/);
});
test('a real game’s halftime and final totals both make a full panel', () => {
  // Arrange
  const s = E.createGame(data, 'Keys', 'standard', 7);
  E.autoLineup(s);
  E.endBreak(s);
  E.startMatch(s);
  while (s.match.possession < 32) E.possession(s);
  // Act
  const half = keysRows(E.teamTotals(s.match));
  while (s.match) E.possession(s);
  const final = keysRows(E.teamTotals(s.results.at(-1)));
  // Assert
  assert.equal(half.length, KEYS_MAX);
  assert.equal(final.length, KEYS_MAX);
  assert.ok(final.every(r => r.bars.every(b => b >= 0 && b <= 1)));
  assert.ok(final.some(r => r.bars.includes(1)));
});
test('a bar with nothing to show is not drawn at all, so high contrast has no hollow sliver for a 0', () => {
  // Arrange: the Kangs have no turnovers (so the visitors' flipped bar is empty), and nobody has an assist
  const totals = { home: side({ tov: 0, ast: 0 }), away: side({ tov: 5, ast: 0 }) };
  // Act
  const out = keysHtml(totals, NAMES),
    bars = [
      ...out.matchAll(
        /<span class="keys-bar keys-bar-(home|away)" aria-hidden="true"><i style="--v:([\d.]+)"( hidden)?><\/i>/g,
      ),
    ];
  // Assert
  assert.equal(bars.length, KEYS_MAX * 2);
  for (const [, , length, hidden] of bars)
    assert.equal(
      !!hidden,
      Number(length) === 0,
      `a bar of length ${length} is ${hidden ? '' : 'not '}hidden`,
    );
  assert.equal(bars.filter(b => b[3]).length, 3, 'both assist bars and the visitors’ turnover bar');
});

// ---- Under the foul rules: free throws are a row, and a turnover count nobody stored is left out ----
test('with free throws in the totals they are the third row, made of attempted and compared by makes, and steals make room', async () => {
  // Arrange
  await setLanguage('en');
  const totals = {
    home: { ...TOTALS.home, ftm: 8, fta: 11 },
    away: { ...TOTALS.away, ftm: 4, fta: 5 },
  };
  // Act
  const rows = keysRows(totals),
    ft = row(rows, 'ft');
  // Assert
  assert.deepEqual(
    rows.map(r => r.key),
    ['fg', 'tp', 'ft', 'reb', 'ast', 'tov'],
  );
  assert.equal(ft.label, 'FT');
  assert.deepEqual([ft.home.text, ft.away.text], ['8/11', '4/5']);
  assert.deepEqual(ft.bars, [1, 0.5], 'eight makes to four, though four of five is the better rate');
  assert.equal(ft.lead, 'home');
});
test('a turnover count one team never had stored drops the row rather than show a guess', () => {
  // Arrange: a result under the rules that lost its stored totals: the visitors' turnovers are unknown
  const { tov, ...away } = TOTALS.away;
  // Act
  const rows = keysRows({ home: TOTALS.home, away });
  // Assert
  assert.equal(row(rows, 'tov'), undefined);
  assert.deepEqual(
    rows.map(r => r.key),
    ['fg', 'tp', 'reb', 'ast', 'stl', 'blk'],
  );
});
