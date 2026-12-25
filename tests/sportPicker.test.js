// The title's sport switch and the sport dialog's markup (src/ui/views/sportPicker.js): three cards that are real
// buttons, the one being played marked, a sport not ready yet off with its reason beside it, and the switch outside
// the title menu (so the menu's plates, titlePad and the title tests are as they were).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { allSports } from '../src/sports/index.js';
import {
  sportSwitchHtml,
  sportPickerHtml,
  sportReloadHtml,
  SPORT_ICONS,
} from '../src/ui/views/sportPicker.js';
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

test('the switch names the sport, opens the dialog, and is not one of the menu’s plates', () => {
  const m = sportSwitchHtml('basketball');
  assert.match(m, /^<button/);
  assert.equal(attr(m, 'id'), 'sport-switch');
  assert.equal(attr(m, 'data-action'), 'sport-picker');
  assert.equal(attr(m, 'aria-haspopup'), 'dialog');
  assert.match(m, /Sport/);
  assert.match(m, /Basketball/);
  assert.doesNotMatch(m, /\b(primary|secondary|tt-plate)\b/);
});

test('the title hooks the switch into its footer, outside the menu, and its tag names the sport', () => {
  const landing = fs.readFileSync(new URL('../src/ui/screens/landing.js', import.meta.url), 'utf8');
  const menu = landing.slice(landing.indexOf('<nav class="tt-menu"'), landing.indexOf('</nav>'));
  assert.doesNotMatch(menu, /sportSwitchHtml/, 'not inside .tt-menu');
  assert.match(landing, /<footer class="tt-foot">\$\{sportSwitchHtml\(/);
  assert.match(landing, /class="tt-sport"><span>\$\{tu\(sportById\(currentSport\(\)\)\.labelKey\)\}/);
});

// A controller reaches the switch by View (the standard mapping's button 8, Select or Back on older pads): its d-pad
// keeps to the menu's plates, as the arrow keys do (scripts/e2e/title.mjs pins both).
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

test('View opens the sport dialog from the title with nothing over it; the d-pad and arrows keep to the menu', () => {
  const src = fs.readFileSync(new URL('../src/ui/titlePad.js', import.meta.url), 'utf8');
  const press = src.slice(src.indexOf('function press('), src.indexOf('\nfunction poll('));
  assert.match(
    press,
    /if \(key === 'view'\) \{\s*if \(!box\) page\.querySelector\('#sport-switch'\)\?\.click\(\);\s*return;\s*\}/,
    'View presses the switch when no dialog or start form is open',
  );
  assert.match(
    src,
    /querySelectorAll\('\.tt-menu button'\)/,
    'the plates the d-pad walks are the menu’s only',
  );
});

test('the switch shows the View button’s mark for a controller, hidden from screen readers', () => {
  const m = sportSwitchHtml('basketball');
  const mark = m.match(/<span class="tt-sportsw-pad"[^>]*>/)?.[0];
  assert.ok(mark, 'the mark is there');
  assert.equal(attr(mark, 'aria-hidden'), 'true');
  assert.match(m, /<span class="tt-sportsw-pad"[^>]*><svg/, 'drawn, no words to translate');
});
