import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmDialog } from '../src/ui/confirm.js';

// Just enough of a page for confirmDialog: a body, focus, and <dialog>s. A rough stand-in for Chrome's: close() shuts
// the dialog and, when focus was inside, gives it back to what had it at showModal() if that is still in the page (a
// simplification of Chrome's focus return); its close event is only queued, and the test fires it (lateClose) when it
// chooses, as Chrome does a while later.
function fakePage() {
  const page = { dialogs: [] };
  const element = (owner = null) => ({
    owner,
    get isConnected() {
      return !owner || owner.isConnected;
    },
    focus() {
      if (this.isConnected) page.doc.activeElement = this;
    },
  });
  const body = { isConnected: true, focus() {} };
  page.doc = {
    body,
    activeElement: body,
    createElement: () => {
      const listeners = {},
        queued = [];
      const d = {
        open: false,
        isConnected: false,
        attrs: {},
        className: '',
        innerHTML: '',
        setAttribute: (k, v) => (d.attrs[k] = v),
        addEventListener: (type, fn) => (listeners[type] ??= []).push(fn),
        dispatch: (type, e = {}) =>
          (listeners[type] ?? []).forEach(fn => fn({ type, preventDefault() {}, ...e })),
        showModal() {
          d.open = true;
          d.opener = page.doc.activeElement;
        },
        close() {
          if (!d.open) return;
          d.open = false;
          if (d.contains(page.doc.activeElement) && d.opener?.isConnected) d.opener.focus();
          queued.push('close');
        },
        lateClose: () => queued.splice(0).forEach(type => d.dispatch(type)),
        remove() {
          d.isConnected = false;
          page.dialogs = page.dialogs.filter(x => x !== d);
          if (d.contains(page.doc.activeElement)) page.doc.activeElement = body;
        },
        contains: el => el === d || el?.owner === d,
        closest: () => null, // a press on the backdrop lands on the dialog, which is in no [data-yes]
        querySelector: sel => d.buttons[sel],
      };
      d.buttons = { '[data-no]': element(d), '[data-yes]': element(d) };
      return d;
    },
  };
  body.append = d => {
    d.isConnected = true;
    page.dialogs.push(d);
  };
  page.element = element;
  return page;
}
// A press on one of the dialog's buttons, or on its backdrop (the dialog itself).
const press = (d, what) =>
  d.dispatch('click', {
    target: what === 'backdrop' ? d : { closest: sel => (sel === `[data-${what}]` ? d.buttons[sel] : null) },
  });

async function withPage(fn) {
  const before = globalThis.document,
    page = fakePage();
  globalThis.document = page.doc;
  try {
    await fn(page);
  } finally {
    globalThis.document = before;
  }
}
// Opens a confirm from `opener` (focused first) and returns the promise and its dialog.
function ask(page, opener) {
  opener.focus();
  const answer = confirmDialog('Release him?');
  return { answer, d: page.dialogs.at(-1) };
}

test('the safe button has focus when a confirm opens', () =>
  withPage(async page => {
    const { d } = ask(page, page.element());
    assert.equal(page.doc.activeElement, d.buttons['[data-no]']);
    assert.equal(d.attrs.role, 'alertdialog');
  }));

for (const [how, expected] of [
  ['yes', true],
  ['no', false],
  ['backdrop', false],
  ['Escape', false],
]) {
  test(`answered by ${how}, a confirm resolves ${expected}, leaves the page and gives focus back before its close event`, () =>
    withPage(async page => {
      const opener = page.element(),
        { answer, d } = ask(page, opener);
      if (how === 'Escape') d.dispatch('cancel');
      else press(d, how);
      assert.equal(d.isConnected, false, 'gone from the page at once');
      assert.equal(d.open, false);
      assert.equal(page.doc.activeElement, opener, 'focus is back on what opened it');
      assert.equal(await answer, expected);
      d.lateClose();
      assert.equal(page.doc.activeElement, opener);
    }));
}

test('a late close event does not take focus back from where the caller moved it', () =>
  withPage(async page => {
    const opener = page.element(),
      elsewhere = page.element(),
      { answer, d } = ask(page, opener);
    press(d, 'yes');
    await answer;
    elsewhere.focus(); // a page the answer opened puts focus on its own button
    d.lateClose();
    assert.equal(page.doc.activeElement, elsewhere);
  }));

test('a second confirm opened right after the first is answered is the only one on the page, and keeps focus', () =>
  withPage(async page => {
    const opener = page.element(),
      first = ask(page, opener);
    press(first.d, 'no');
    await first.answer;
    const second = confirmDialog('Quit the game?'),
      d2 = page.dialogs.at(-1);
    assert.deepEqual(page.dialogs, [d2], 'the first one has already left');
    first.d.lateClose();
    assert.equal(page.doc.activeElement, d2.buttons['[data-no]'], 'the second keeps its focus');
    press(d2, 'yes');
    assert.equal(await second, true);
    assert.equal(page.doc.activeElement, opener);
  }));

test('answered twice (a double press), a confirm resolves once with the first answer', () =>
  withPage(async page => {
    const { answer, d } = ask(page, page.element());
    press(d, 'yes');
    press(d, 'no');
    d.dispatch('cancel');
    d.lateClose();
    assert.equal(await answer, true);
  }));

test('shut by something else, a confirm still resolves false, leaves the page and gives focus back', () =>
  withPage(async page => {
    const opener = page.element(),
      { answer, d } = ask(page, opener);
    d.close(); // e.g. the browser's own close request
    d.lateClose();
    assert.equal(await answer, false);
    assert.equal(d.isConnected, false);
    assert.equal(page.doc.activeElement, opener);
  }));

test('focus is not sent to an opener that has left the page, nor taken when the dialog no longer held it', () =>
  withPage(async page => {
    // An opener that takes focus even out of the page, so only confirmDialog's own check keeps focus off it.
    let connected = true;
    const stale = {
      get isConnected() {
        return connected;
      },
      focus() {
        page.doc.activeElement = this;
      },
    };
    const a = ask(page, stale);
    connected = false; // a render() replaced the page under the dialog
    press(a.d, 'yes');
    assert.notEqual(page.doc.activeElement, stale, 'an opener a render replaced gets nothing');
    await a.answer;

    const opener = page.element(),
      other = page.element(),
      b = ask(page, opener);
    other.focus(); // focus left the dialog before it was answered (a script moved it)
    press(b.d, 'no');
    await b.answer;
    assert.equal(page.doc.activeElement, other);
  }));

// With `detail` a caller hears how it was answered; without it every caller gets the boolean it always has.
for (const [how, expected] of [
  ['yes', 'yes'],
  ['no', 'no'],
  ['backdrop', 'dismiss'],
  ['Escape', 'dismiss'],
]) {
  test(`with detail, a confirm answered by ${how} resolves '${expected}'`, () =>
    withPage(async page => {
      page.element().focus();
      const answer = confirmDialog('Tip off?', { detail: true }),
        d = page.dialogs.at(-1);
      if (how === 'Escape') d.dispatch('cancel');
      else press(d, how);
      assert.equal(await answer, expected);
    }));
}
test('with detail, a confirm shut by anything else resolves dismiss', () =>
  withPage(async page => {
    page.element().focus();
    const answer = confirmDialog('Tip off?', { detail: true }),
      d = page.dialogs.at(-1);
    d.dispatch('close');
    assert.equal(await answer, 'dismiss');
  }));
