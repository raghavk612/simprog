import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fresh, scrolledTo, turnedTo, watchTurnScroll, SETTLE_MS } from '../src/ui/turnScroll.js';

const UP = 'compact upright 390',
  SIDE = 'compact sideways 844';

test('turning there and back returns the page to where it was', () => {
  let memo = scrolledTo(fresh('game', UP, 0), { view: 'game', y: 650, now: 1000 });
  const there = turnedTo(memo, { view: 'game', key: SIDE, y: 190, now: 2000 });
  assert.equal(there.restore, null, 'nothing is remembered for the new way up: the browser places the page');
  memo = scrolledTo(there.memo, { view: 'game', y: 190, now: 2016 }); // the browser's own clamp, right after the turn
  const back = turnedTo(memo, { view: 'game', key: UP, y: 1049, now: 5000 });
  assert.equal(back.restore, 650);
  assert.equal(back.memo.y, 650);
});

test('a scroll by hand while turned is kept: the page is not pulled back', () => {
  let memo = scrolledTo(fresh('game', UP, 0), { view: 'game', y: 650, now: 1000 });
  memo = turnedTo(memo, { view: 'game', key: SIDE, y: 190, now: 2000 }).memo;
  memo = scrolledTo(memo, { view: 'game', y: 190, now: 2016 });
  memo = scrolledTo(memo, { view: 'game', y: 60, now: 2000 + SETTLE_MS + 500 }); // the coach scrolls up
  const back = turnedTo(memo, { view: 'game', key: UP, y: 300, now: 6000 });
  assert.equal(back.restore, null);
  // ... and that new place is the one a turn there and back now returns to
  const again = turnedTo(scrolledTo(back.memo, { view: 'game', y: 300, now: 6016 }), {
    view: 'game',
    key: SIDE,
    y: 80,
    now: 9000,
  });
  assert.equal(again.restore, 60);
});

test('a resize that keeps the layout is not a turn', () => {
  const memo = scrolledTo(fresh('game', UP, 0), { view: 'game', y: 650, now: 1000 }),
    same = turnedTo(memo, { view: 'game', key: UP, y: 640, now: 2000 });
  assert.equal(same.restore, null);
  assert.equal(same.memo, memo);
});

test('a turn through a size in between still returns', () => {
  let memo = scrolledTo(fresh('data', UP, 0), { view: 'data', y: 700, now: 1000 });
  memo = turnedTo(memo, { view: 'data', key: 'compact sideways 600', y: 300, now: 2000 }).memo;
  memo = turnedTo(memo, { view: 'data', key: SIDE, y: 300, now: 2010 }).memo;
  assert.equal(turnedTo(memo, { view: 'data', key: UP, y: 480, now: 4000 }).restore, 700);
});

test('another page forgets the places: nothing is restored on it', () => {
  let memo = scrolledTo(fresh('game', UP, 0), { view: 'game', y: 650, now: 1000 });
  memo = turnedTo(memo, { view: 'game', key: SIDE, y: 190, now: 2000 }).memo;
  // the coach opens the Roster while sideways (no scroll event: both pages are at their top), then turns back
  assert.equal(turnedTo(memo, { view: 'roster', key: UP, y: 0, now: 4000 }).restore, null);
  // ... or scrolls on the new page first
  memo = scrolledTo(memo, { view: 'roster', y: 40, now: 3000 });
  assert.deepEqual(memo.places, {});
  assert.equal(turnedTo(memo, { view: 'roster', key: UP, y: 40, now: 4000 }).restore, null);
});

// A window that keeps its listeners, its scroll and its frames by hand.
function fakeWindow() {
  const on = {},
    frames = [],
    win = {
      innerWidth: 390,
      scrollY: 0,
      performance: { now: () => win.clock },
      clock: 0,
      addEventListener: (type, f) => (on[type] = f),
      removeEventListener: type => delete on[type],
      requestAnimationFrame: f => frames.push(f),
      scrollTo: ({ top }) => {
        win.scrollY = top;
        win.moved.push(top);
      },
      moved: [],
    },
    doc = { documentElement: { dataset: { mode: 'compact', facing: 'upright' } }, body: { dataset: {} } };
  const turn = (facing, width, y) => {
    Object.assign(doc.documentElement.dataset, { facing });
    Object.assign(win, { innerWidth: width, scrollY: y });
    on.resize();
    for (const f of frames.splice(0)) f();
  };
  return { win, doc, on, turn };
}

test('watching scrolls the window back when it is turned back, and stops when asked', () => {
  const { win, doc, on, turn } = fakeWindow();
  doc.body.dataset.view = 'staff';
  const stop = watchTurnScroll(win, doc);
  Object.assign(win, { scrollY: 752, clock: 1000 });
  on.scroll();
  win.clock = 2000;
  turn('sideways', 844, 304);
  assert.deepEqual(win.moved, [], 'the turn there is left to the browser');
  win.clock = 2016;
  on.scroll();
  win.clock = 5000;
  turn('upright', 390, 491);
  assert.equal(win.scrollY, 752);
  assert.deepEqual(win.moved, [752], 'one scroll: the frame after finds the page already there');
  stop();
  assert.deepEqual(Object.keys(on), []);
});

test('the frame after a turn back puts the page there again if the layout moved it', () => {
  const { win, doc, on } = fakeWindow();
  doc.body.dataset.view = 'staff';
  const frames = [];
  win.requestAnimationFrame = f => frames.push(f);
  watchTurnScroll(win, doc);
  Object.assign(win, { scrollY: 752, clock: 1000 });
  on.scroll();
  doc.documentElement.dataset.facing = 'sideways';
  Object.assign(win, { innerWidth: 844, scrollY: 304, clock: 2000 });
  on.resize();
  frames.splice(0);
  doc.documentElement.dataset.facing = 'upright';
  Object.assign(win, { innerWidth: 390, scrollY: 491, clock: 5000 });
  on.resize();
  win.scrollY = 700; // the page was still short when the turn was heard, so the browser clamped it
  for (const f of frames.splice(0)) f();
  assert.equal(win.scrollY, 752);
});
