// The lessons runtime and its wiring: what can be checked without a browser (npm run check:ui and the hand checks in
// the report cover the rest).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createSettingsDialog } from '../src/settingsDialog.js';
import {
  escapeAnswers,
  holdsKeys,
  outOfView,
  headRoom,
  liftsDocked,
  docksCard,
  DOCK_MAX_WIDTH,
} from '../src/ui/lessons.js';

const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');

// A stand-in for the <dialog>: it records the listeners the Settings dialog adds and the content shown in it.
function fakeModal() {
  const on = {};
  return {
    on,
    open: true,
    addEventListener: (type, fn) => (on[type] = fn),
    querySelector: () => null,
    contains: () => true,
  };
}
const key = (k, target) => ({
  key: k,
  target,
  prevented: false,
  preventDefault() {
    this.prevented = true;
  },
});
test('arrow keys on Help’s tabs are left to Help: the Settings dialog only answers its own tabs', () => {
  const modal = fakeModal();
  globalThis.CSS ??= { escape: String }; // the dialog finds its focused control again by CSS.escape
  let shown = 0;
  createSettingsDialog({ modal, show: () => shown++, notify() {}, onKeysChange() {} });
  // Help's tab: role="tab" and data-tab, but no data-s-tab
  const helpTab = {
    dataset: { tab: '2' },
    closest: sel => (/role="tab"|data-tab\]/.test(sel) ? helpTab : null),
  };
  const e = key('ArrowRight', helpTab);
  modal.on.keydown(e);
  assert.equal(shown, 0, 'Settings did not open over Help');
  assert.equal(e.prevented, false, 'the key goes on to Help (keyboard.js)');
  // Settings' own tab still moves
  const own = { dataset: { sTab: 'sound' }, closest: () => own };
  const e2 = key('ArrowRight', own);
  modal.on.keydown(e2);
  assert.equal(shown, 1);
  assert.equal(e2.prevented, true);
});
test('no click lock: nothing on the page is blocked while a lesson is up', () => {
  for (const f of ['../src/main.js', '../src/ui/tutorial.js', '../src/ui/keyboard.js'])
    assert.doesNotMatch(read(f), /blockOutsideSpotlight|stopImmediatePropagation/, f);
});
test('the 100 ms loop runs the lessons through guardTick, and Watch live after them whatever happens', () => {
  const main = read('../src/main.js');
  assert.match(main, /const lessonTick = guardTick\(coachTick, lessonFailed\);/);
  const loop = main.slice(main.indexOf('setInterval(() => {'), main.indexOf('}, 100);'));
  assert.match(loop, /lessonTick\(\);\s*watchTick\(\);/);
});
test('the old tour is gone: no beats, no skip dialog, no old flag, no checkbox', () => {
  const src = [
    '../src/ui/tutorial.js',
    '../src/ui/screens/landing.js',
    '../src/ui/actions.js',
    '../src/ui/demo.js',
  ]
    .map(read)
    .join('\n');
  for (const old of [
    'BEATS',
    'breakBeat',
    'askSkipTour',
    'tourHoldsKeys',
    'kangs-three-tutorial',
    'walkDefault',
    'name="walk"',
  ])
    assert.ok(!src.includes(old), old);
  const css = ['../src/style.css', '../src/theme.css', '../src/a11y.css'].map(read).join('\n');
  for (const old of ['.tutorial.aimed', '.coach-skip', '.walk-check']) assert.ok(!css.includes(old), old);
});
test('the start form asks whether the coach has coached a season before', () => {
  const landing = read('../src/ui/screens/landing.js');
  // a row of choice plates named `tips`: "No, show me as I go" (lessons) and "Yes, just tips" (tips)
  const row = /choices\(\s*'tips',\s*t\('landing\.ask'\),([\s\S]*?)\bask,\s*\)/.exec(landing)?.[1] ?? '';
  assert.match(row, /\['lessons', t\('landing\.askNo'\)\]/);
  assert.match(row, /\['tips', t\('landing\.askYes'\)\]/);
  assert.match(
    landing,
    /<input type="radio" name="\$\{name\}" value="\$\{value\}"/,
    'each choice is a real radio button',
  );
});
test('Help has a Lessons tab, and Settings has the tips level in its Game section', () => {
  assert.match(read('../src/ui/handbook.js'), /RULE_TABS = \[[^\]]*'lessons'/);
  assert.match(read('../src/settingsDialog.js'), /'prefs\.tips'/);
});
test('Escape answers a card only when no dialog has it; shortcut keys wait only behind a card that holds the game', () => {
  assert.equal(escapeAnswers({ open: true, inline: false, dialog: false }), true);
  assert.equal(
    escapeAnswers({ open: true, inline: false, dialog: true }),
    false,
    'a dialog’s Escape is its own',
  );
  assert.equal(escapeAnswers({ open: true, inline: true, dialog: true }), false, 'a line inside a dialog');
  assert.equal(escapeAnswers({ open: false, inline: false, dialog: false }), false);
  assert.equal(holdsKeys({ open: true, held: true, dialog: false }), true);
  assert.equal(holdsKeys({ open: true, held: false, dialog: false }), false, 'cards outside a paused game');
  assert.equal(holdsKeys({ open: true, held: true, dialog: true }), false);
  assert.equal(holdsKeys({ open: false, held: true, dialog: false }), false);
});
test('Show me appears only when what the card points at is wholly out of view', () => {
  const r = (top, bottom) => ({ top, bottom });
  assert.equal(outOfView(r(100, 200), 800), false);
  assert.equal(outOfView(r(-50, 20), 800), false, 'partly in view');
  assert.equal(outOfView(r(-200, -10), 800), true, 'above');
  assert.equal(outOfView(r(810, 900), 800), true, 'below');
  assert.equal(outOfView(r(700, 760), 800, 690), true, 'under the docked phone card');
  assert.equal(outOfView(r(650, 760), 800, 690), false, 'partly above it');
  assert.equal(outOfView(null, 800), false, 'nothing to point at');
});
// A desktop page header at 1440 x 900: the band from 120 to 296, its text column (title and sub-line) to 696.
const box = (left, top, right, bottom) => ({
  left,
  top,
  right,
  bottom,
  width: right - left,
  height: bottom - top,
});
const head = box(0, 120, 1440, 296),
  text = box(28, 120, 696, 296),
  card = { w: 380, h: 140 },
  screen = { w: 1440, h: 900 };
test("the card's place in the page header is beside its text, never on it", () => {
  assert.deepEqual(headRoom({ head, text, card, screen }), { left: 720, top: 138 });
  assert.equal(
    headRoom({ head: box(0, -60, 1440, 116), text, card, screen }),
    null,
    'header scrolled partly away',
  );
  assert.deepEqual(
    headRoom({ head: box(0, 120, 1440, 220), text, card, screen }),
    { left: 720, top: 128 },
    'a band shorter than the card (high contrast has no render): from its top, hanging below it beside the text',
  );
  assert.equal(
    headRoom({ head: box(0, 120, 1440, 220), text, card: { w: 380, h: 800 }, screen }),
    null,
    'a card that would run off the screen',
  );
  assert.equal(
    headRoom({ head: box(0, 0, 0, 0), text: box(0, 0, 0, 0), card, screen }),
    null,
    'the live game hides the header',
  );
  assert.equal(
    headRoom({ head, text: box(28, 120, 1100, 296), card, screen }),
    null,
    'no room beside the text',
  );
  assert.equal(headRoom({ head: null, text, card, screen }), null, 'a page without a header');
});
test("the card's place in the page header clears the page's stat chips too (Prep)", () => {
  // Prep at 1440: the chips follow the text column, 716 to 1075; the card goes after them or not into the header at all
  const chips = box(716, 178, 1075, 238);
  assert.equal(headRoom({ head, text, chips, card, screen }), null, 'no room after the chips at 1440');
  assert.deepEqual(
    headRoom({
      head: box(188, 120, 1732, 296),
      text: box(188, 120, 936, 296),
      chips: box(1036, 178, 1395, 238),
      card,
      screen: { w: 1920, h: 1080 },
    }),
    { left: 1419, top: 138 },
    'beside the chips on a wide screen',
  );
  assert.deepEqual(
    headRoom({ head, text, chips: box(0, 0, 0, 0), card, screen }),
    { left: 720, top: 138 },
    'chips hidden (narrower screens, high contrast keeps them): only the text counts',
  );
  assert.deepEqual(
    headRoom({ head, text, chips: null, card, screen }),
    { left: 720, top: 138 },
    'a page without chips',
  );
});
test("a phone's docked card rises above its target only when the page cannot scroll the target clear", () => {
  const vh = 844,
    dockTop = 560,
    h = 140;
  // The live game's control bar: on screen under the docked card, and the page cannot scroll.
  assert.equal(liftsDocked({ aim: box(10, 600, 380, 650), dockTop, h, vh, room: 0 }), true);
  // Fixed in place (the bar above the tab bar): scrolling never moves it.
  assert.equal(liftsDocked({ aim: box(10, 600, 380, 650), dockTop, h, vh, room: 2000, fixed: true }), true);
  // The Skills tree: the page scrolls it clear, so the card stays docked and covers nothing above it.
  assert.equal(liftsDocked({ aim: box(10, 470, 380, 1400), dockTop, h, vh, room: 1200 }), false);
  assert.equal(liftsDocked({ aim: box(10, 600, 380, 650), dockTop, h, vh, room: 300 }), false);
  // Nothing under the card, or no room above the target.
  assert.equal(liftsDocked({ aim: box(10, 300, 380, 400), dockTop, h, vh, room: 0 }), false);
  assert.equal(liftsDocked({ aim: box(10, 100, 380, 650), dockTop, h, vh, room: 0 }), false);
  assert.equal(liftsDocked({ aim: null, dockTop, h, vh, room: 0 }), false);
});

test('a card docks at the foot of a phone; on its side, never on Home and always on a hub', () => {
  // upright, or a narrow window: docked on every page (Home's rows end above the card there)
  assert.equal(docksCard({ width: 390, height: 844, screen: 'home' }), true);
  assert.equal(docksCard({ width: 390, height: 844, screen: 'hub' }), true);
  assert.equal(docksCard({ width: 375, height: 667 }), true);
  // a small phone on its side is still narrow enough to dock on a page that scrolls
  assert.equal(docksCard({ width: 667, height: 375 }), true);
  // Home's columns say their words along the foot, where the card would lie: never docked there
  assert.equal(docksCard({ width: 667, height: 375, screen: 'home' }), false);
  assert.equal(docksCard({ width: 844, height: 390, screen: 'home' }), false);
  // a hub's columns leave nowhere clear, so the card docks there at any width and the page scrolls
  assert.equal(docksCard({ width: 667, height: 375, screen: 'hub' }), true);
  assert.equal(docksCard({ width: 844, height: 390, screen: 'hub' }), true);
  // an ordinary page on a wider phone on its side, and anything wider than a phone: not docked
  assert.equal(docksCard({ width: 844, height: 390 }), false);
  assert.equal(docksCard({ width: DOCK_MAX_WIDTH + 1, height: 800, screen: 'hub' }), false);
  assert.equal(docksCard({ width: 1280, height: 800, screen: 'home' }), false);
  // a narrow window that is not a phone on its side (taller than the compact limit) docks as before
  assert.equal(docksCard({ width: 700, height: 600, screen: 'home' }), true);
});
