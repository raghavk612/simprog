// Soccer's pictures on the shared coaching pages (src/sports/soccer/art.js, scenes.js): every panel, card and backdrop a
// soccer save shows has one, soccer's own where the shared drawing shows basketball. What the pages say is
// tests/soccerViews.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { DRAWING_KEYS, drawing } from '../src/ui/drawings/index.js';
import { artFor, sportArt } from '../src/ui/views/sportArt.js';
import { homeHtml } from '../src/ui/views/hub.js';
import { sectionHubHtml } from '../src/ui/views/sectionHub.js';
import { sportFieldHtml } from '../src/ui/views/sportField.js';
import { lazySaves } from './fixtures/lazySaves.mjs';

const root = new URL('..', import.meta.url).pathname,
  soccer = lazySaves('soccer'),
  football = lazySaves('football'),
  hoops = lazySaves('basketball'),
  entry = sportById('soccer');
/* The shared drawings with a basketball, a hoop, a court or a jersey in them: what a soccer save must never show. */
const BASKETBALL = {
  sections: ['week', 'team', 'shop'],
  pages: ['locker', 'gear', 'skills'],
  sessions: ['shooting', 'defense', 'study', 'fundraise', 'film'],
};

/* The panels of a page's markup without a drawing in them, by the route each opens. */
const blank = html =>
  [...html.matchAll(/<button class="gp-panel[^>]*data-view="(\w+)"[^>]*>(.*?)<\/button>/gs)]
    .filter(([, , inside]) => !/class="ka-art[^"]*" aria-hidden="true"><svg/.test(inside))
    .map(([, view]) => view);

test('every panel of Home and the hubs, and every Prep card, has a picture in a soccer save', () => {
  const s = soccer.mid;
  assert.equal(homeHtml(s).split('<button class="gp-panel').length - 1, 4);
  assert.deepEqual(blank(homeHtml(s)), [], 'Home');
  for (const group of ['team', 'season', 'shop'])
    assert.deepEqual(blank(sectionHubHtml(s, group)), [], group);
  assert.deepEqual(
    blank(sectionHubHtml(football.mid, 'team')),
    ['lockers'],
    'the check sees a panel without one (football’s Locker room has none)',
  );
  for (const key of entry.practice.sessions)
    assert.match(artFor(s, 'sessions', key), /<svg/, `${key} has no picture`);
});

test('a picture of basketball is replaced by soccer’s own, hidden from screen readers, and its ids are its own', () => {
  const s = soccer.mid,
    ids = [];
  for (const [kind, keys] of Object.entries(BASKETBALL))
    for (const key of keys) {
      assert.ok(DRAWING_KEYS[kind].includes(key), `${kind} ${key} is a drawing's key`);
      const html = sportArt(s, kind, key);
      assert.match(html, /^<span class="ka-art sa-art" aria-hidden="true"><svg [^>]*focusable="false"/, key);
      assert.doesNotMatch(html, /NaN|undefined/, key);
      const mine = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]),
        used = [...html.matchAll(/url\(#([^)]+)\)/g)].map(m => m[1]);
      for (const id of used) assert.ok(mine.includes(id), `${key} paints from #${id}, which it has not`);
      if (kind === 'sessions') assert.deepEqual(mine, [], `${key} can show twice on Prep, so it has no id`);
      ids.push(...mine);
    }
  assert.equal(new Set(ids).size, ids.length, 'no two pictures share an id');
  for (const key of ids) assert.ok(!drawing('sections', 'season').includes(`"${key}"`));
});

test('football’s and basketball’s pictures are as they were', () => {
  // football's This week is its own scene from its pieces (its entry's art.scenes: tests/sportViews.test.js)
  assert.match(sportArt(football.mid, 'sections', 'week'), /ka-key-sections-week-football/);
  // football's Gear panel has no drawing: a place for its 3D stage's scene (src/sports/football/stage)
  assert.match(
    sportArt(football.mid, 'pages', 'gear'),
    /^<span class="ka-art sa-art" aria-hidden="true"><span class="st3d-slot" data-st3d="gear"><\/span><\/span>$/,
  );
  assert.equal(sportArt(hoops.mid, 'sections', 'week'), null);
});

test('the ground behind the title and Overview: soccer’s is drawn, football keeps the field drawn for it', () => {
  const { field } = entry.art;
  assert.match(field, /^<svg class="fs" [^>]*aria-hidden="true" focusable="false">/);
  assert.doesNotMatch(
    field,
    /NaN|undefined|#[0-9a-f]{3,6}\b/i,
    'its colours are the theme’s (css/sport.css)',
  );
  assert.equal(sportById('football').art.field, undefined);
  const css = fs.readFileSync(`${root}src/ui/css/sport.css`, 'utf8'),
    classes = new Set([...field.matchAll(/class="(fs-[\w-]+)"/g)].map(m => m[1]));
  for (const cls of classes) assert.ok(css.includes(`.${cls}`), `${cls} has a colour`);
  // shell.js draws the page and needs one, so its guard is read, not run; views/sportField.js puts the ground in the
  // backdrop's box in place of the drawn field (tests/sportField.test.js)
  assert.match(
    fs.readFileSync(`${root}src/ui/shell.js`, 'utf8'),
    /return sportFieldHtml\(pageSport\(\), cls, sportById\(pageSport\(\)\)\.art\?\.field\);/,
  );
  assert.ok(sportFieldHtml('soccer', '', field).endsWith(`aria-hidden="true">${field}</div>`));
});

test('the token beside the tokens is a plain coin in soccer: its render is a basketball', () => {
  assert.equal(entry.art.coin, 'plain');
  for (const id of ['basketball', 'football']) assert.equal(sportById(id).art?.coin, undefined, id);
});
