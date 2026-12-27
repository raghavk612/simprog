// Football's pictures on the pages a football save shares with basketball's, where the shared one shows basketball
// (src/sports/football/art.js): the Staff page's room and cards, the Journal before the first game, and the ball on an
// achievement's and an inbox event's icon. Its panels and Prep cards are tests/sportViews.test.js; soccer's are
// tests/soccer.screens.art.test.js and tests/soccer.screens.shop.test.js, which also holds basketball's Staff cards to
// the shared drawings.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { staffHtml } from '../src/ui/views/staff.js';
import { lazySaves } from './fixtures/lazySaves.mjs';

const football = lazySaves('football'),
  entry = sportById('football');
const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8');
// The class of each picture on the Staff cards, in the cards' order.
const pictures = s => (staffHtml(s).match(/class="ka-art[^"]*"/g) ?? []).map(c => c.slice(7, -1));

test('the Staff page in a football save: no coaches’ office over a basketball court, and no hoop or court on a card', () => {
  // Arrange
  const page = staffHtml(football.mid);

  // Act
  const own = pictures(football.mid).filter(c => c === 'ka-art sa-art');

  // Assert
  assert.equal(entry.art.office, false, 'breaks.js staffView draws the plain page');
  assert.equal(entry.art.staff, true, 'the cards draw football’s sessions');
  assert.doesNotMatch(
    page,
    /ka-key-sessions-(shooting|defense|film|study)/,
    'no shared drawing of basketball',
  );
  // the Development Specialist's and the Facility's are football's chalkboards; Recovery and Culture keep the
  // shared stretch and team dinner; Film and the Tutor have no picture, as on Prep
  assert.equal(own.length, 2, pictures(football.mid).join(' | '));
  assert.match(page, /ka-key-sessions-recovery/);
  assert.match(page, /ka-key-sessions-bond/);
});

test('the Journal before football’s first game shows the bench with football’s ball, not the shared basketball', () => {
  // Arrange
  const { emptyJournal } = entry.art;

  // Assert
  assert.match(
    emptyJournal,
    /^<span class="empty-art journal-art" aria-hidden="true"><svg viewBox="0 0 400 300" focusable="false">/,
  );
  assert.match(emptyJournal, /<\/svg><\/span>$/);
  assert.doesNotMatch(emptyJournal, /NaN|undefined/);
  assert.match(emptyJournal, /fill="#8b4a24"/, 'football’s leather ball (art.js ball)');
  assert.match(
    read('../src/ui/screens/season.js'),
    /otherSport\(state\)\?\.art\?\.emptyJournal \?\? emptyPicture\(/,
    'the Journal draws the sport’s own picture in place of the shared one',
  );
});

test('an achievement’s and an inbox event’s ball is football’s in a football save, and basketball’s is as it was', () => {
  // Arrange: markup.js needs a page, so it is read, not run
  const markup = read('../src/ui/markup.js'),
    basketball = markup.match(/^  ball: '([^']+)',$/m)?.[1],
    { ball } = entry.art;

  // Assert
  assert.match(
    markup,
    /export const toastIcon = name => \(name === 'ball' && sportById\(pageSport\(\)\)\.art\?\.ball\) \|\| TOAST_ICONS\[name\];/,
    'the page’s sport’s ball, or the shared one',
  );
  assert.ok(basketball, 'TOAST_ICONS.ball is there');
  assert.equal(typeof ball, 'string');
  assert.notEqual(ball, basketball, 'not the basketball’s seams');
  // a line drawing in the icons' 24 x 24, stroked in the toast's colour (css/choices.css .toast-icon svg)
  assert.match(ball, /^(<(path|ellipse|circle) [^<>]*\/>)+$/);
  assert.doesNotMatch(ball, /fill=|stroke=|NaN|undefined/);
  for (const [n] of ball.matchAll(/-?\d+(?:\.\d+)?/g)) assert.ok(+n >= -24 && +n <= 24, n);
});
