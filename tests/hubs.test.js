import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import en from '../src/i18n/locales/en.js';
import * as E from '../src/engine.js';
import { setLanguage } from '../src/i18n/index.js';
import { NAV, HUBS, ROUTES } from '../src/ui/nav.js';
import { DRAWING_KEYS } from '../src/ui/drawings/index.js';
import { hubPages, sectionHubHtml, pageArt, ordinalKey } from '../src/ui/views/sectionHub.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const season = () => {
  const s = E.createGame(data, 'Hubs', 'standard', 7);
  E.autoLineup(s);
  return s;
};
const week = () => {
  const s = season();
  E.endBreak(s);
  return s;
};
const lines = (s, g, opts) => Object.fromEntries(hubPages(s, g, opts).map(p => [p.view, p.line]));
const buttons = h => h.match(/<button\b[^>]*>/g) || [];

test('each hub lists its section’s pages in order', () => {
  const s = week();
  for (const g of Object.keys(HUBS)) {
    const pages = hubPages(s, g);
    assert.deepEqual(
      pages.map(p => p.view),
      NAV[g],
      g,
    );
    for (const p of pages) {
      assert.ok(p.line && !/^(hub|nav|skills|journal)\./.test(p.line), `${p.view}: a real line (${p.line})`);
      assert.equal(p.next, false, `${p.view}: no badge outside a break`);
    }
  }
  assert.deepEqual(hubPages(s, 'week'), [], 'This week has no hub');
  assert.deepEqual(hubPages(s, 'nowhere'), []);
});
test('the Skill tree’s line is the moves known out of 13', () => {
  const s = week();
  assert.equal(lines(s, 'shop').skills, '5 / 13 moves known');
  s.skills = ['stepback', 'nope'];
  assert.equal(lines(s, 'shop').skills, '6 / 13 moves known', 'only real moves count');
});
test('the Roster’s line is the players out of 15, and Standings’ the place in the League table', () => {
  const s = week();
  assert.equal(lines(s, 'team').roster, '12/15 players');
  assert.equal(lines(s, 'team').lockers, en.hub.line.lockers);
  assert.equal(lines(s, 'season').standings, '1st in the League table');
  const kangs = s.standings['Lake Washington'],
    others = Object.values(s.standings).filter(x => x !== kangs);
  Object.assign(kangs, { w: 0, l: 0 });
  const place = n => {
    others.forEach((x, i) => Object.assign(x, i < n - 1 ? { w: 9, l: 0 } : { w: 0, l: 9 }));
    return lines(s, 'season').standings;
  };
  assert.deepEqual(
    [2, 3, 4, 11, 12, 13].map(place),
    ['2nd', '3rd', '4th', '11th', '12th', '13th'].map(x => `${x} in the League table`),
  );
  delete s.standings;
  assert.equal(
    lines(s, 'season').standings,
    en.journal.table,
    'an old save with no table gets the plain label',
  );
});
test('the place is an ordinal in every language', async () => {
  const forms = ['one', 'two', 'few', 'many', 'other'];
  assert.deepEqual(Object.keys(en.hub.line.place), forms);
  const s = week(),
    kangs = s.standings['Lake Washington'],
    others = Object.values(s.standings).filter(x => x !== kangs);
  Object.assign(kangs, { w: 0, l: 0 });
  try {
    for (const code of ['es', 'zh', 'fr', 'ja', 'it', 'hi']) {
      const pack = (await import(`../src/i18n/locales/${code}.js`)).default;
      await setLanguage(code, { persist: false });
      for (let n = 1; n <= 13; n++) {
        others.forEach((x, i) => Object.assign(x, i < n - 1 ? { w: 9, l: 0 } : { w: 0, l: 9 }));
        const form = ordinalKey(n);
        assert.ok(forms.includes(form), `${code}: ${n}`);
        assert.equal(
          lines(s, 'season').standings,
          pack.hub.line.place[form].replace('{{n}}', n).replace('{{table}}', pack.journal.table),
          `${code}: ${n}`,
        );
      }
    }
    await setLanguage('fr', { persist: false });
    assert.deepEqual([1, 2].map(ordinalKey), ['one', 'other']);
    await setLanguage('hi', { persist: false });
    assert.deepEqual([1, 2, 3, 4, 5, 6].map(ordinalKey), ['one', 'two', 'two', 'few', 'other', 'many']);
  } finally {
    await setLanguage('en', { persist: false });
  }
  assert.deepEqual([1, 2, 3, 4, 11, 21, 22, 23].map(ordinalKey), [
    'one',
    'two',
    'few',
    'other',
    'other',
    'one',
    'two',
    'few',
  ]);
});
test('the other pages get a plain description', () => {
  const s = week();
  assert.deepEqual(lines(s, 'season'), {
    season: en.hub.line.season,
    bracket: en.hub.line.bracket,
    standings: '1st in the League table',
    data: en.hub.line.data,
  });
  const shop = lines(s, 'shop');
  for (const v of ['recruit', 'staff', 'gear', 'locker']) assert.equal(shop[v], en.hub.line[v], v);
  for (const text of Object.values(en.hub.line).filter(x => typeof x === 'string'))
    assert.doesNotMatch(text, /[.!]$/, `a label, not a sentence: ${text}`);
});
test('during a break the first Shop page not yet visited carries the badge', () => {
  const s = season();
  assert.equal(E.breakDue(s), 'pre');
  const next = visited =>
    hubPages(s, 'shop', { visited })
      .filter(p => p.next)
      .map(p => p.view);
  assert.deepEqual(next(undefined), ['recruit']);
  assert.deepEqual(next(['recruit']), ['staff']);
  assert.deepEqual(
    next(['recruit', 'staff', 'gear']),
    ['skills'],
    'the break’s order, whatever was opened first',
  );
  assert.deepEqual(next(['skills']), ['recruit']);
  assert.deepEqual(next([...NAV.shop]), [], 'all visited: only ending the break is left');
  for (const g of ['team', 'season'])
    assert.ok(
      hubPages(s, g).every(p => !p.next),
      `${g}: the break is the Shop’s`,
    );
  E.endBreak(s);
  assert.deepEqual(next([]), [], 'no badge once the break is over');
  // The badge shows on the panel, with no purple plate: the hub's way forward is docked in its header.
  const pre = season(),
    h = sectionHubHtml(pre, 'shop', { visited: ['recruit'] }),
    staff = buttons(h).find(b => /data-view="staff"/.test(b));
  assert.equal((h.match(/class="gp-badge"/g) || []).length, 1);
  assert.match(staff, /aria-label="Staff\. Coaches and upgrades\. Next step"/);
  assert.doesNotMatch(h, /gp-way|gp-has-way/);
});
test('every route has its drawing, and the seven renamed ones map as the design says', () => {
  const renamed = {
    home: 'overview',
    practice: 'prep',
    game: 'gameday',
    season: 'journal',
    recruit: 'tryouts',
    locker: 'jerseys',
    lockers: 'locker',
  };
  const pages = Object.values(NAV).flat();
  for (const v of pages) {
    assert.equal(pageArt(v), renamed[v] ?? v, v);
    assert.ok(DRAWING_KEYS.pages.includes(pageArt(v)), `${v}: pages.${pageArt(v)} is drawn`);
  }
  assert.deepEqual(
    pages.map(pageArt).sort(),
    [...DRAWING_KEYS.pages].sort(),
    'every page drawing is used once',
  );
  assert.deepEqual(DRAWING_KEYS.sections, Object.keys(NAV));
  assert.ok(ROUTES.includes('lockers'));
});
test('a hub: the Home button, the title, the docked way, then one button per page', () => {
  const s = week(),
    way =
      '<div class="page-action"><button class="primary" data-view="practice">Plan practice</button></div>';
  for (const g of Object.keys(HUBS)) {
    const h = sectionHubHtml(s, g, { way, icons: { [g]: '<svg id="disc"/>', home: '<svg id="house"/>' } }),
      head = /<header class="sh-head">[\s\S]*?<\/header>/.exec(h)[0],
      panels = buttons(h).filter(b => /class="gp-panel/.test(b));
    assert.match(h, new RegExp(`^<div class="sh sh-${g}" data-group="${g}">`));
    assert.match(
      head,
      /<button class="g-back sh-home" data-view="hub"><svg id="house"\/><span>Home<\/span><\/button>/,
    );
    assert.match(head, new RegExp(`<h1 class="sh-title" tabindex="-1">${en.nav[HUBS[g]]}</h1>`));
    // R66: the Home button and the title are in .sh-own, which the phone layout hides; the way forward is outside it.
    const own = /<div class="sh-own">[\s\S]*?<\/div>/.exec(head)[0];
    assert.ok(own.includes('sh-home') && own.includes('sh-title') && !own.includes('page-action'));
    assert.ok(head.endsWith(`</div>${way}</header>`));
    assert.ok(
      head.indexOf('sh-home') < head.indexOf('sh-title') && head.indexOf('sh-title') < head.indexOf(way),
    );
    assert.ok(h.indexOf('</header>') < h.indexOf('gp-panel'), 'the header, then the panels');
    assert.deepEqual(
      panels.map(b => /data-view="(\w+)"/.exec(b)[1]),
      NAV[g],
    );
    for (const b of panels) {
      assert.equal((b.match(/data-(view|action)=/g) || []).length, 1, 'one hit area');
      assert.match(b, new RegExp(`class="gp-panel gp-${g}"`), 'the section’s colour');
    }
    assert.equal(
      (h.match(/class="ka-art ka-art-pages"/g) || []).length,
      NAV[g].length,
      'each page’s drawing',
    );
    assert.equal((h.match(/<svg id="disc"\/>/g) || []).length, NAV[g].length);
    assert.match(h, new RegExp(`class="sh-pages" style="--sh-n:${NAV[g].length}"`));
    assert.doesNotMatch(h, /<button\b(?:(?!<\/button>)[\s\S])*<button\b/, 'no control inside a panel');
    assert.doesNotMatch(h, /gp-way|gp-badge/);
  }
  const team = sectionHubHtml(s, 'team', {});
  assert.match(team, /aria-label="Roster\. 12\/15 players"/);
  assert.match(team, /aria-label="Locker room\. Morale and chemistry"/);
  assert.doesNotMatch(team, /page-action/, 'no way forward unless the screen docks one');
  assert.equal(sectionHubHtml(s, 'week', {}), '', 'This week has no hub');
  assert.equal(sectionHubHtml(s, 'nowhere'), '');
});
