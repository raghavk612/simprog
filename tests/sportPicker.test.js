// The title's sport switch and the sport dialog's markup (src/ui/views/sportPicker.js): three cards that are real
// buttons, the one being played marked, a sport not ready yet off with its reason beside it, and the switch outside
// the title menu (so the menu's plates, titlePad and the title tests are as they were).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { allSports } from '../src/sports/index.js';
import { sportSwitchHtml, sportPickerHtml, SPORT_ICONS } from '../src/ui/views/sportPicker.js';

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
