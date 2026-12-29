// What the window does to an open dropdown's panel (src/ui/pickerHold.js; picker.js wires it to the window's events,
// scripts/e2e/picker.mjs "with little room under it the Jerseys list stays inside the window" watches it in a browser).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { held, resized, scrolled } from '../src/ui/pickerHold.js';
import { SETTLE_MS } from '../src/ui/turnScroll.js';

const WIDE = 1100;

test('a scroll of the page closes the open panel, as a native list closes', () => {
  assert.equal(scrolled(held(WIDE), { now: 5000 }), 'close');
});

test('a new width closes it: the page is laid out again', () => {
  const r = resized(held(WIDE), { width: WIDE - 120, now: 1000 });
  assert.equal(r.act, 'close');
});

test('a new height alone keeps it, placed again', () => {
  const r = resized(held(WIDE), { width: WIDE, now: 1000 });
  assert.equal(r.act, 'place');
});

test('right after a new height, the scrolls the browser makes by itself place it again', () => {
  // a taller window clamps a page scrolled near its foot, and scroll anchoring holds what was in view while the layout
  // changes: both come as scroll events in the frames after the resize
  const { hold } = resized(held(WIDE), { width: WIDE, now: 1000 });
  assert.equal(scrolled(hold, { now: 1000 }), 'place', 'in the same frame');
  assert.equal(scrolled(hold, { now: 1016 }), 'place', 'in the next one');
  assert.equal(scrolled(hold, { now: 1000 + SETTLE_MS - 1 }), 'place');
});

test('once the page has settled a scroll is the coach’s own again, and closes it', () => {
  const { hold } = resized(held(WIDE), { width: WIDE, now: 1000 });
  assert.equal(scrolled(hold, { now: 1000 + SETTLE_MS }), 'close');
  assert.equal(scrolled(hold, { now: 9000 }), 'close');
});

test('every height change starts the wait again; a new width holds no scroll', () => {
  let { hold } = resized(held(WIDE), { width: WIDE, now: 1000 });
  ({ hold } = resized(hold, { width: WIDE, now: 1200 }));
  assert.equal(scrolled(hold, { now: 1200 + SETTLE_MS - 1 }), 'place', 'counted from the last resize');
  const narrower = resized(held(WIDE), { width: WIDE - 120, now: 1000 });
  assert.equal(scrolled(narrower.hold, { now: 1016 }), 'close');
});

test('the hold is new each time: the one before is left as it was', () => {
  const start = held(WIDE),
    copy = structuredClone(start),
    { hold } = resized(start, { width: WIDE, now: 1000 });
  assert.notEqual(hold, start);
  assert.deepEqual(start, copy);
});

test('the picker asks the hold on every scroll and resize while a panel is open', () => {
  const picker = fs.readFileSync(new URL('../src/ui/picker.js', import.meta.url), 'utf8');
  assert.match(picker, /from '\.\/pickerHold\.js'/);
  assert.match(picker, /hold = held\(window\.innerWidth\)/, 'from the width the panel opened at');
  assert.match(picker, /scrolled\(hold, \{ now: performance\.now\(\) \}\) === 'place'/);
  assert.match(picker, /resized\(hold, \{ width: window\.innerWidth, now: performance\.now\(\) \}\)/);
});
