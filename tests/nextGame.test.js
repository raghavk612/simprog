import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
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

test('the game is as many days off as the week has prep days left', () => {
  // Arrange
  const s = season();
  // Act and assert
  assert.equal(daysToGame({ ...s, actions: 3 }), 3);
  assert.equal(daysToGame({ ...s, actions: 1 }), 1);
  assert.equal(daysToGame({ ...s, actions: 0 }), 0, 'the week is planned: the game is today');
  assert.equal(daysToGame({ ...s, actions: 9 }), 3, 'a week never has more than its three days');
});
test('a season that is over, or a game being played, has no days to count', () => {
  const s = season();
  assert.equal(daysToGame({ ...s, finished: true }), null);
  assert.equal(daysToGame(null), null);
});
test('the day word says today, tomorrow, or in how many days', () => {
  assert.equal(dayWord(0), 'Today');
  assert.equal(dayWord(1), 'Tomorrow');
  assert.equal(dayWord(3), 'In 3 days');
  assert.equal(dayWord(null), '', 'nothing to count: no word');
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
  assert.equal(m.when, 'In 3 days');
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
  const s = season(),
    home = nextGameTileHtml({ ...nextGameModel(s), home: true, name: 'Bothell' }),
    away = nextGameTileHtml({ ...nextGameModel(s), home: false, name: 'Bothell' });
  assert.match(home, /class="gb-nx-where"[^>]*>VS</);
  assert.match(away, /class="gb-nx-where"[^>]*>@</);
  assert.match(home, /<img[^>]+opponents\/bothell\.png/);
  assert.match(home, /class="gb-nx-day">In 3 days</);
});
test('the stripe is the school’s colour, and is left out where it would not show', () => {
  const m = nextGameModel(season());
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
