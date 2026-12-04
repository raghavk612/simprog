import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { setLanguage } from '../src/i18n/index.js';
import { TEAM_COLORS } from '../src/teamColors.js';
import {
  STRIPE_CONTRAST_MIN,
  contrastRatio,
  dayWord,
  daysToGame,
  nextGameModel,
  nextGameStripHtml,
  nextGameTileHtml,
  stripeColor,
} from '../src/ui/views/nextGame.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const season = () => {
  const s = E.createGame(data, 'Matchup', 'standard', 7);
  E.autoLineup(s);
  return s;
};
const playOne = s => {
  E.endBreak(s);
  E.startMatch(s);
  while (s.match) E.possession(s);
  return s;
};
const WHITE = '#ffffff';

// A week of its own: the preseason break is over, so the week's prep days are what is left before the game.
const week = () => {
  const s = season();
  E.endBreak(s);
  return s;
};

test('the count is the prep days the week has left before the game', () => {
  // Arrange
  const s = week();
  // Act and assert
  assert.equal(daysToGame({ ...s, actions: 3 }), 3);
  assert.equal(daysToGame({ ...s, actions: 1 }), 1);
  assert.equal(daysToGame({ ...s, actions: 0 }), 0, 'the week is planned: it is game day');
  assert.equal(daysToGame({ ...s, actions: 9 }), 3, 'a week never has more than its three days');
});
test('a game being played is game day', () => {
  const s = week();
  E.startMatch(s);
  assert.equal(daysToGame(s), 0);
});
test('there is nothing to count during a break or once the season is over', () => {
  const s = season();
  assert.ok(E.breakDue(s), 'a new season opens on the preseason break');
  assert.equal(daysToGame(s), null, 'the break stands before the week: its prep days have not begun');
  assert.equal(daysToGame({ ...week(), finished: true }), null);
  assert.equal(daysToGame(null), null);
});
test('the day word counts prep days, so it is never read as a calendar countdown', () => {
  assert.equal(dayWord(3), '3 prep days');
  assert.equal(dayWord(2), '2 prep days');
  assert.equal(dayWord(1), '1 prep day', 'in its singular form');
  assert.equal(dayWord(0), 'Game day');
  assert.equal(dayWord(null), '', 'nothing to count: no word');
  for (const days of [0, 1, 2, 3]) assert.doesNotMatch(dayWord(days), /today|tomorrow|^in \d/i);
});
test('the day word has its plural forms in every language', async t => {
  t.after(() => setLanguage('en', { persist: false }));
  for (const code of ['en', 'es', 'fr', 'it', 'hi', 'ja', 'zh']) {
    await setLanguage(code, { persist: false });
    for (const days of [1, 2, 3]) {
      const word = dayWord(days);
      assert.ok(word.includes(String(days)) && !/\{\{|nextgame\./.test(word), `${code} ${days}: ${word}`);
    }
    assert.ok(dayWord(0) && !/\d/.test(dayWord(0)), `${code}: ${dayWord(0)}`);
  }
});
test('contrast is WCAG’s ratio, the same either way round', () => {
  assert.equal(contrastRatio('#000000', WHITE), 21);
  assert.equal(contrastRatio(WHITE, '#000000'), 21);
  assert.equal(contrastRatio(WHITE, WHITE), 1);
  assert.equal(contrastRatio('nope', WHITE), 0, 'not a colour: no contrast to count on');
});
test('a school’s colour is its stripe only where it shows on the crest’s white disc', () => {
  assert.equal(stripeColor('Bothell'), TEAM_COLORS.bothell.primary);
  assert.equal(stripeColor('Mt. Si'), TEAM_COLORS['mount-si'].primary, 'by the logo’s own name');
  assert.equal(stripeColor('Hazen'), null, 'yellow and white both vanish on white');
  assert.equal(stripeColor('Liberty (Renton)'), null, 'a school with no colours on file');
  assert.equal(stripeColor(undefined), null);
});
test('every stripe that is drawn has the contrast a mark needs', () => {
  for (const slug of Object.keys(TEAM_COLORS)) {
    const stripe = stripeColor(slug);
    if (stripe) assert.ok(contrastRatio(stripe, WHITE) >= STRIPE_CONTRAST_MIN, `${slug} ${stripe}`);
  }
});
test('the model reads the next game from the save', () => {
  // Arrange
  const s = playOne(season()),
    g = s.schedule[s.week];
  // Act
  const m = nextGameModel(s);
  // Assert
  assert.equal(m.name, g.opponent);
  assert.equal(m.home, !!g.home);
  assert.equal(m.days, 3, 'a new week has its three prep days');
  assert.equal(m.when, '3 prep days');
  assert.match(m.date, /2026|2027/, 'the date in full');
  assert.ok(m.date.startsWith(m.day), `the short date opens the full one (${m.day} / ${m.date})`);
});
test('the model’s key changes when a game has been played, and only then', () => {
  const s = season(),
    before = nextGameModel(s).key;
  assert.equal(nextGameModel({ ...s, tokens: s.tokens + 50, actions: 1 }).key, before, 'the same game');
  assert.notEqual(nextGameModel(playOne(s)).key, before, 'the next one');
});
test('a finished season has no next game to show', () => {
  assert.equal(nextGameModel({ ...season(), finished: true }), null);
  assert.equal(nextGameModel(null), null);
});
test('the bar’s tile is one button that opens Game day and says so', () => {
  // Arrange
  const s = playOne(season()),
    m = nextGameModel(s);
  // Act
  const h = nextGameTileHtml(m);
  // Assert
  assert.match(h, /^<button class="gb-tile gb-next" data-view="game"/);
  assert.equal((h.match(/<button/g) || []).length, 1);
  const label = /aria-label="([^"]*)"/.exec(h)[1];
  assert.ok(label.includes(m.name), label);
  assert.ok(label.includes(m.date), label);
  assert.ok(label.includes(m.when), label);
  assert.match(label, /^Next game: (vs|at) /);
  assert.match(label, /Open Game day$/);
  assert.doesNotMatch(h, /class="[^"]*\bprimary\b/, 'never a second purple button');
});
test('the tile shows the crest, the plate and the day word', () => {
  const s = week(),
    home = nextGameTileHtml({ ...nextGameModel(s), home: true, name: 'Bothell' }),
    away = nextGameTileHtml({ ...nextGameModel(s), home: false, name: 'Bothell' });
  assert.match(home, /class="gb-nx-where"[^>]*>VS</);
  assert.match(away, /class="gb-nx-where"[^>]*>@</);
  assert.match(home, /<img[^>]+opponents\/bothell\.png/);
  assert.match(home, /class="gb-nx-day">3 prep days</);
  assert.match(home, /class="gb-nx-k-day">3 prep days</, 'and in the label’s place, for a narrower window');
});
test('the stripe is the school’s colour, and is left out where it would not show', () => {
  const m = nextGameModel(week());
  assert.match(
    nextGameTileHtml({ ...m, stripe: '#1733a1' }),
    /style="--opp:#1733a1"/,
    'as a custom property the stylesheet draws',
  );
  assert.doesNotMatch(nextGameTileHtml({ ...m, stripe: null }), /--opp/);
});
test('an opponent with no logo gets its letters, and its name is escaped', () => {
  const m = { ...nextGameModel(season()), name: 'A&B <i>Prep</i>', logo: null, letters: 'AB', stripe: null },
    h = nextGameTileHtml(m);
  assert.doesNotMatch(h, /<i>Prep/);
  assert.match(h, /A&amp;B &lt;i&gt;Prep/);
  assert.match(h, /class="gb-nx-letters">AB</);
  assert.doesNotMatch(h, /<img/);
});
test('Home’s strip on a phone carries the same matchup as one button', () => {
  const m = nextGameModel(playOne(season())),
    h = nextGameStripHtml(m);
  assert.match(h, /^<button class="hm-next" data-view="game"/);
  assert.ok(h.includes(m.name) && h.includes(m.when) && h.includes(m.day));
  assert.match(/aria-label="([^"]*)"/.exec(h)[1], /Open Game day$/);
});
test('during a break the tile says no day word: the label stands in its place, and the name leaves it out', () => {
  // Arrange: a new season, with the preseason break still open
  const m = nextGameModel(season());
  // Act
  const tile = nextGameTileHtml(m),
    strip = nextGameStripHtml(m);
  // Assert
  assert.equal(m.days, null);
  assert.equal(m.when, '');
  assert.doesNotMatch(tile, /gb-nx-day/, 'no day word over the date');
  assert.match(tile, /class="gb-nx-k-day">Next game</, 'a narrower window keeps the label');
  assert.match(tile, /class="gb-nx-date">/);
  assert.doesNotMatch(strip, /hm-nx-day/);
  for (const h of [tile, strip]) {
    const label = /aria-label="([^"]*)"/.exec(h)[1];
    assert.match(label, /^Next game: (vs|at) [^.]+, [^.]+\. Open Game day$/, label);
  }
});
test('on game day the tile says so, in words and in its name', () => {
  const m = nextGameModel({ ...week(), actions: 0 }),
    h = nextGameTileHtml(m);
  assert.equal(m.when, 'Game day');
  assert.match(h, /class="gb-nx-day">Game day</);
  assert.match(/aria-label="([^"]*)"/.exec(h)[1], /\. Game day\. Open Game day$/);
});
