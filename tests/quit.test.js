// Quit on the title screen: the plate, the confirm, the save, closing the window or the end screen, and Escape.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { titlePlates, quitGame, escapeQuits } from '../src/ui/views/title.js';
import en from '../src/i18n/locales/en.js';

test('the title has a Quit plate in its quiet row, never the purple one', () => {
  for (const hasSave of [true, false])
    for (const formOpen of [true, false]) {
      const m = titlePlates({ hasSave, formOpen });
      assert.ok(m.quiet.includes('quit'), 'Quit is on the menu');
      assert.notEqual(m.primary, 'quit');
      assert.notEqual(m.lead, 'quit');
      assert.ok(!m.alt.includes('quit'));
    }
});

// A stand-in for the browser: records what the quit did, in order.
function browser({ yes = true, closes = false } = {}) {
  const did = [];
  let closed = false;
  return {
    did,
    confirm: async () => (did.push('confirm'), yes),
    save: () => did.push('save'),
    close: () => {
      did.push('close');
      closed = closes;
    },
    wait: async () => did.push('wait'),
    isClosed: () => closed,
    showEnd: () => did.push('end'),
  };
}

test('Quit asks first: Cancel leaves everything as it was, the save untouched', async () => {
  const b = browser({ yes: false });
  assert.equal(await quitGame(b), 'stayed');
  assert.deepEqual(b.did, ['confirm']);
});
test('Quit saves before it closes the window, and nothing more when the window closes', async () => {
  const b = browser({ closes: true });
  assert.equal(await quitGame(b), 'closed');
  assert.deepEqual(b.did, ['confirm', 'save', 'close', 'wait']);
});
test('where the browser keeps the window open, Quit shows the end screen (the season already saved)', async () => {
  const b = browser({ closes: false });
  assert.equal(await quitGame(b), 'ended');
  assert.deepEqual(b.did, ['confirm', 'save', 'close', 'wait', 'end']);
});
test('a browser that throws on close still gets the end screen, after the save', async () => {
  const b = browser();
  b.close = () => {
    b.did.push('close');
    throw new Error('blocked');
  };
  assert.equal(await quitGame(b), 'ended');
  assert.deepEqual(b.did, ['confirm', 'save', 'close', 'wait', 'end']);
});

const ESC = { key: 'Escape', title: true, sheet: false, dialog: false };
test('Escape on the title with nothing open asks to quit', () => {
  assert.equal(escapeQuits(ESC), true);
});
test('Escape closes what is on top first: the start form, a dialog, or a card that took it', () => {
  assert.equal(escapeQuits({ ...ESC, sheet: true }), false, 'the start form closes instead');
  assert.equal(escapeQuits({ ...ESC, dialog: true }), false, 'the dialog on top closes instead');
  assert.equal(escapeQuits({ ...ESC, prevented: true }), false, 'a coach card or a picker answered it');
  assert.equal(escapeQuits({ ...ESC, repeat: true }), false, 'a held key never opens it again and again');
});
test('Escape inside the game never quits: it keeps closing the dialog on top', () => {
  assert.equal(escapeQuits({ ...ESC, title: false }), false);
  assert.equal(escapeQuits({ ...ESC, title: false, dialog: true }), false);
  assert.equal(escapeQuits({ ...ESC, key: 'Enter' }), false);
});

test('the Handbook’s controls list names Escape, and says it quits from the title', () => {
  const src = fs.readFileSync(new URL('../src/ui/handbook.js', import.meta.url), 'utf8');
  assert.match(src, /row\(kbd\('ESC'\), t\('hb\.c\.esc'\)\)/);
  assert.match(en.hb.c.esc, /quit/i);
});
