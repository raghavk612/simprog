// The title's sport group and the sport dialog's markup (src/ui/views/sportPicker.js): on the title three plates that
// are real buttons in one labelled group, the sport being played pressed; in the dialog three cards, the one being
// played marked, a sport not ready yet off with its reason beside it. The group stands outside the title's menu.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { allSports } from '../src/sports/index.js';
import { LANGUAGES, setLanguage, t } from '../src/i18n/index.js';
import { sportTabsHtml, sportPickerHtml, sportReloadHtml, SPORT_ICONS } from '../src/ui/views/sportPicker.js';
import { PAD, padHeld, padStep } from '../src/ui/views/title.js';

const cards = markup => [...markup.matchAll(/<button[^>]*class="sp-card[^"]*"[^>]*>/g)].map(m => m[0]);
const attr = (tag, name) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? null;

test('the dialog has one card per sport, in order, each a real button with an icon and its name', () => {
  const m = sportPickerHtml({ current: 'basketball', sports: allSports() });
  const tags = cards(m);
  assert.equal(tags.length, 3);
  assert.deepEqual(
    tags.map(t => attr(t, 'data-sport')),
    ['basketball', 'football', 'soccer'],
  );
  for (const tag of tags) {
    assert.equal(attr(tag, 'type'), 'button');
    assert.equal(attr(tag, 'data-action'), 'sport-pick');
    assert.doesNotMatch(tag, /\b(primary|secondary)\b/, 'a card is not the screen’s way forward');
  }
  for (const id of ['basketball', 'football', 'soccer']) assert.ok(SPORT_ICONS[id], `${id} has an icon`);
  assert.equal((m.match(/<svg/g) || []).length, 3, 'an icon on each card');
  assert.match(m, /<h1[^>]*>Choose a sport<\/h1>/);
  assert.match(m, />Basketball</);
  assert.match(m, />Football</);
  assert.match(m, />Soccer</);
  assert.doesNotMatch(m, /<select/);
});

test('the sport being played is marked; a sport not ready is off with the reason beside it, and stays focusable', () => {
  const m = sportPickerHtml({ current: 'basketball', sports: allSports() });
  const [b, f, s] = cards(m);
  assert.equal(attr(b, 'aria-current'), 'true');
  assert.equal(attr(b, 'aria-disabled'), null);
  for (const tag of [f, s]) {
    assert.equal(attr(tag, 'aria-disabled'), 'true');
    assert.doesNotMatch(
      tag,
      /\sdisabled[\s>]/,
      'aria-disabled, so the arrow keys still reach it and it can say why',
    );
    const why = attr(tag, 'aria-describedby');
    assert.ok(why, 'described by its reason');
    assert.match(m, new RegExp(`id="${why}"[^>]*>Coming in this build<`));
  }
  assert.match(m, /Playing now/);
  assert.match(m, /role="status"/, 'a line that says why when a card that is off is pressed');
});

test('a ready sport other than the current one can be picked', () => {
  const sports = allSports().map(s => (s.id === 'soccer' ? { ...s, ready: true } : s));
  const [, , s] = cards(sportPickerHtml({ current: 'basketball', sports }));
  assert.equal(attr(s, 'aria-disabled'), null);
  assert.equal(attr(s, 'aria-current'), null);
});

// A sport whose code could not be downloaded (ui/sport.js pickSport): the dialog offers to reload into it, under the
// status line. A card action, not the screen's way forward.
test('a failed pick offers a reload into the sport, under the status line', () => {
  const m = sportPickerHtml({ current: 'basketball', sports: allSports() });
  assert.match(
    m,
    /class="sp-note"[^>]*><\/p>\s*<div class="sp-retry"><\/div>/,
    'an empty place for it, after the line',
  );
  const b = sportReloadHtml('football');
  assert.match(b, /^<button/);
  assert.equal(attr(b, 'type'), 'button');
  assert.equal(attr(b, 'data-action'), 'sport-reload');
  assert.equal(attr(b, 'data-sport'), 'football');
  assert.match(b, /\bsecondary\b/);
  assert.doesNotMatch(b, /\bprimary\b/);
  assert.match(b, />Reload and open Football</);
  assert.equal(sportReloadHtml(null), '', 'nothing to offer: empty');
});

// The title's own sport choice (sportTabsHtml): what the coach sees first, between the headline and the lead plate.
const tabs = markup =>
  [...markup.matchAll(/<button[^>]*class="tt-plate tt-sportopt[^"]*"[^>]*>/g)].map(m => m[0]);
const group = markup => markup.match(/<div class="tt-sports"[^>]*>/)?.[0] ?? '';
// every sport ready, as in the game once each sport's season layer has registered (here only basketball's has)
const READY = allSports().map(s => ({ ...s, ready: true }));

test('the title’s sport group is one labelled group of three real buttons, each a plate with its icon and name', () => {
  const m = sportTabsHtml({ current: 'basketball', sports: READY });
  assert.equal(attr(group(m), 'role'), 'group');
  assert.equal(attr(group(m), 'aria-label'), 'Sport');
  assert.equal(attr(group(m), 'aria-busy'), null, 'nothing is loading');
  const tags = tabs(m);
  assert.deepEqual(
    tags.map(t => attr(t, 'data-sport')),
    ['basketball', 'football', 'soccer'],
  );
  for (const tag of tags) {
    assert.equal(attr(tag, 'type'), 'button');
    assert.equal(attr(tag, 'data-action'), 'sport-pick', 'pressed through the code the dialog’s cards use');
    assert.doesNotMatch(tag, /\b(primary|secondary)\b/, 'New season stays the title’s one purple plate');
    assert.equal(attr(tag, 'aria-disabled'), null);
    assert.equal(attr(tag, 'aria-busy'), null);
  }
  assert.equal((m.match(/<svg/g) || []).length, 3, 'an icon on each');
  for (const name of ['Basketball', 'Football', 'Soccer'])
    assert.match(m, new RegExp(`<span class="tt-sportopt-name">${name}</span>`));
  assert.match(
    m,
    /<span class="tt-sports-cap" aria-hidden="true">Choose a sport<\/span>/,
    'the caption says what the row is for; the group’s label names it for a screen reader',
  );
  assert.doesNotMatch(m, /<select|<input/);
});

test('the sport being played is the pressed one, and only it', () => {
  for (const current of ['basketball', 'football', 'soccer']) {
    const tags = tabs(sportTabsHtml({ current, sports: allSports() }));
    assert.deepEqual(
      tags.map(t => [attr(t, 'data-sport'), attr(t, 'aria-pressed')]),
      ['basketball', 'football', 'soccer'].map(id => [id, String(id === current)]),
    );
  }
});

test('while a sport loads, the group and its plate say so; a sport not ready stays focusable and off', () => {
  const loading = sportTabsHtml({ current: 'basketball', sports: READY, loading: 'soccer' });
  assert.equal(attr(group(loading), 'aria-busy'), 'true');
  assert.deepEqual(
    tabs(loading).map(t => attr(t, 'aria-busy')),
    [null, null, 'true'],
  );
  const sports = READY.map(s => (s.id === 'football' ? { ...s, ready: false } : s));
  const [, f, sc] = tabs(sportTabsHtml({ current: 'basketball', sports }));
  assert.equal(attr(sc, 'aria-disabled'), null);
  assert.equal(attr(f, 'aria-disabled'), 'true');
  assert.doesNotMatch(f, /\sdisabled[\s>]/, 'aria-disabled: it still takes focus and says why when pressed');
});

test('the group is labelled and its sports named in all 7 languages', async () => {
  assert.equal(LANGUAGES.length, 7);
  try {
    for (const { code } of LANGUAGES) {
      await setLanguage(code, { persist: false });
      const m = sportTabsHtml({ current: 'football', sports: allSports() });
      assert.equal(attr(group(m), 'aria-label'), t('sport.title'), code);
      assert.ok(t('sport.title') && t('sport.pick'), code);
      const names = [...m.matchAll(/<span class="tt-sportopt-name">([^<]+)<\/span>/g)].map(x => x[1]);
      assert.deepEqual(
        names,
        ['basketball', 'football', 'soccer'].map(id => t(`sport.name.${id}`)),
        code,
      );
      assert.equal(new Set(names).size, 3, `${code}: three different names`);
      if (code !== 'en')
        assert.notDeepEqual(
          [t('sport.pick'), ...names],
          ['Choose a sport', 'Basketball', 'Football', 'Soccer'],
          `${code} has its own words`,
        );
    }
  } finally {
    await setLanguage('en', { persist: false });
  }
});

test('the title stands the group between its headline and its menu, and its footer holds no sport tag', () => {
  const landing = fs.readFileSync(new URL('../src/ui/screens/landing.js', import.meta.url), 'utf8');
  const [h1, at, nav] = ['</h1>', '${sportTabsHtml(', '<nav class="tt-menu"'].map(x => landing.indexOf(x));
  assert.ok(h1 > 0 && h1 < at && at < nav, 'after the headline, before the menu (so outside .tt-menu)');
  assert.doesNotMatch(landing, /sportSwitchHtml/);
  assert.match(landing, /<footer class="tt-foot"><span>/, 'the footer is the disclaimer alone');
  assert.match(landing, /class="tt-sport"><span>\$\{tu\(sportById\(pageSport\(\)\)\.labelKey\)\}/);
});

// A controller reaches the group with its d-pad, up from the lead plate, and View (the standard mapping's button 8,
// Select or Back on older pads) opens the sport dialog (scripts/e2e/title.mjs and sportTabs.mjs pin both).
const pad = (pressed = []) => ({
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) })),
});
test('a controller’s View button is read from the standard mapping and presses once per press', () => {
  assert.equal(PAD.view, 8);
  assert.deepEqual(padHeld(pad([8])), ['view']);
  assert.deepEqual(padHeld(pad([PAD.down, 8])), ['down', 'view']);
  const first = padStep({}, ['view'], 0);
  assert.deepEqual(first.fired, ['view']);
  assert.deepEqual(padStep(first.state, ['view'], 5000).fired, [], 'held, it does not repeat');
});

test('View opens the sport dialog from the title with nothing over it; the d-pad and arrows walk the group too', () => {
  const src = fs.readFileSync(new URL('../src/ui/titlePad.js', import.meta.url), 'utf8');
  const press = src.slice(src.indexOf('function press('), src.indexOf('\nfunction poll('));
  assert.match(
    press,
    /if \(key === 'view'\) \{\s*if \(!box\) openSports\(\);\s*return;\s*\}/,
    'View opens the dialog when no dialog or start form is open',
  );
  assert.match(src, /export function startPad\(\{ close, onQuit, onView \}\)/);
  assert.match(
    src,
    /const PLATES = '\.tt-sports button, \.tt-menu button';/,
    'the plates the arrows and the d-pad walk: the sport group’s and the menu’s',
  );
  const landing = fs.readFileSync(new URL('../src/ui/screens/landing.js', import.meta.url), 'utf8');
  assert.match(
    landing,
    /startPad\(\{ close: closeStartForm, onQuit: quitTitle, onView: openSportPicker \}\)/,
  );
});

// A sport's name is one word in most languages: it cannot take a second line, so at a larger text size it would run out
// of its plate and over the next. The group's type therefore grows only as far as its row holds the three names.
test('the group’s type grows with the text size only as far as its measured row holds the names', async () => {
  const { SIZED } = await import('../src/ui/containerSize.js');
  const css = name => fs.readFileSync(new URL(`../src/ui/css/${name}`, import.meta.url), 'utf8');
  const shared = css('sport.css'),
    rule = sel =>
      shared.match(new RegExp(`(?:^|\\n)${sel.replace(/[.[\]]/g, '\\$&')} \\{([^}]*)\\}`))?.[1] ?? '';
  assert.deepEqual(
    SIZED.filter(s => s.sel === '.tt-sports'),
    [{ sel: '.tt-sports', w: '--sp-cw' }],
    'the group’s width is measured in px (Safari’s page zoom: tests/zoomSafe.test.js)',
  );
  assert.match(rule('.tt-sports'), /container: tt-sports \/ inline-size;/);
  assert.match(rule('.tt-sports'), /--sp-fit: calc\(\(var\(--sp-cw, 100cqw\) - \d+px\) \/ var\(--sp-k\)\);/);
  // the game's floor (12px at the text size: tests/theme.test.js), the row's measure, the size at the usual text size
  assert.match(
    rule('.tt-sportopt').replace(/\s+/g, ' '),
    /font-size: clamp\( calc\(12px \* var\(--ts, 1\) \* var\(--ls, 1\)\), var\(--sp-fit\), calc\(var\(--sp-px\) \* 1px \* var\(--ts, 1\) \* var\(--ls, 1\)\) \);/,
  );
  // past the floor the row gives: no plate narrower than its longest word, so the shrinking goes to a name of two words
  assert.match(rule('.tt-sportopt'), /min-width: min-content;/);
  // no layout sets the plates' type past the row again
  for (const file of ['sport.css', 'sport.full.css', 'sport.compact.css'])
    assert.equal(
      [...css(file).matchAll(/\.tt-sportopt[^{}]*\{[^}]*font(-size)?:/g)].length,
      file === 'sport.css' ? 1 : 0,
      `${file}: the plates' type is set once, under the row's cap`,
    );
});
