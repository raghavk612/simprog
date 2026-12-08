import test from 'node:test';
import assert from 'node:assert/strict';
import { calledTimeout, breakGate } from '../src/ui/timeoutCall.js';
// A timeout called while a possession is drawn (ui/playback.js askTimeout): when its huddle opens, waits or is dropped.
const at = o =>
  calledTimeout({
    called: true,
    timeouts: 3,
    view: 'game',
    modalOpen: false,
    playing: false,
    breakPending: false,
    breakOpen: false,
    ...o,
  });

test('nothing called, nothing to do', () => {
  assert.equal(calledTimeout({ called: false, timeouts: 3, view: 'game' }), 'none');
});
test('at the whistle: the huddle opens once nothing is drawn and no dialog is open', () => {
  assert.equal(at({ playing: true }), 'wait');
  assert.equal(at({ modalOpen: true }), 'wait');
  assert.equal(at({}), 'open');
});
test('the whistle that ends a quarter: the break comes first, and the timeout is honoured after it', () => {
  // the break is due but its card not open yet (the redraw before it opens runs this check too)
  assert.equal(at({ breakPending: true }), 'wait');
  // the break card is being put up or is up
  assert.equal(at({ breakOpen: true }), 'wait');
  assert.equal(at({ breakOpen: true, modalOpen: true }), 'wait');
  // Keep going (or an adjustment): the huddle opens
  assert.equal(at({}), 'open');
});
test('a timeout with none left, or with the coach gone from Game day, is dropped', () => {
  assert.equal(at({ timeouts: 0 }), 'drop');
  assert.equal(at({ view: 'roster' }), 'drop');
  assert.equal(at({ view: 'roster', playing: true }), 'drop');
});

test('the break gate: put up once, ended once by whichever way the card closes (Keep going, Escape, the ×)', () => {
  const g = breakGate();
  assert.equal(g.up, false);
  assert.equal(g.end(), false, 'no break up: nothing to end');
  g.start();
  assert.equal(g.up, true);
  // Keep going ends it, and the dialog's close event that follows ends nothing more
  assert.equal(g.end(), true);
  assert.equal(g.up, false);
  assert.equal(g.end(), false);
  // Escape: the close event alone ends it, so a timeout called later is never held by a break that is gone
  g.start();
  assert.equal(g.end(), true);
  assert.equal(
    calledTimeout({
      called: true,
      timeouts: 2,
      view: 'game',
      modalOpen: false,
      playing: false,
      breakPending: false,
      breakOpen: g.up,
    }),
    'open',
  );
});
