// The 2D field view's own logic (src/ui/field2d/view.js) on a stand-in page: which events it takes, when it tells the
// page about a play (onPresentation), what it keeps between plays and what it leaves in the page. The drawing itself
// is not checked here (the canvas has no 2D context in node, so the view draws nothing); scripts/e2e/field2d.mjs
// plays the view in Chrome.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createFieldView } from '../src/ui/field2d/view.js';
import { football } from '../src/ui/field2d/football.js';

const fixture = JSON.parse(
  fs.readFileSync(new URL('./fixtures/footballEvents.json', import.meta.url), 'utf8'),
);
const { events } = fixture;
const FRAME_S = 0.05;

// Just enough of a page for the view: elements that hold children, text and attributes, a stage with a width, and
// frames that run when the test says (page.run).
function fakePage({ width = 900 } = {}) {
  let frames = [],
    nextId = 1,
    now = 1000;
  const doc = { hidden: false, addEventListener() {}, removeEventListener() {} };
  const element = tag => {
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      ownerDocument: doc,
      parentNode: null,
      childNodes: [],
      className: '',
      dataset: {},
      attributes: {},
      hidden: false,
      width: 0,
      height: 0,
      style: {
        cssText: '',
        props: {},
        setProperty(name, value) {
          this.props[name] = value;
        },
      },
      get clientWidth() {
        return width;
      },
      get clientHeight() {
        return 0;
      },
      get children() {
        return el.childNodes.filter(n => n.nodeType === 1);
      },
      get firstChild() {
        return el.childNodes[0] ?? null;
      },
      get lastChild() {
        return el.childNodes.at(-1) ?? null;
      },
      append(...nodes) {
        for (const n of nodes) {
          n.parentNode?.removeChild(n);
          n.parentNode = el;
          el.childNodes.push(n);
        }
      },
      removeChild(n) {
        el.childNodes = el.childNodes.filter(c => c !== n);
        n.parentNode = null;
      },
      remove() {
        el.parentNode?.removeChild(el);
      },
      replaceChildren(...nodes) {
        for (const c of el.childNodes) c.parentNode = null;
        el.childNodes = [];
        el.append(...nodes);
      },
      setAttribute(name, value) {
        el.attributes[name] = String(value);
      },
      getAttribute: name => el.attributes[name] ?? null,
      get textContent() {
        return el.childNodes.map(n => n.textContent).join('');
      },
      set textContent(text) {
        el.replaceChildren(doc.createTextNode(String(text)));
      },
      getContext: () => null,
    };
    return el;
  };
  const observer = class {
    observe() {}
    disconnect() {}
  };
  doc.defaultView = {
    devicePixelRatio: 1,
    requestAnimationFrame(fn) {
      frames.push({ id: nextId, fn });
      return nextId++;
    },
    cancelAnimationFrame(id) {
      frames = frames.filter(f => f.id !== id);
    },
    ResizeObserver: observer,
    MutationObserver: observer,
    getComputedStyle: () => ({ color: 'rgb(1, 2, 3)', fontFamily: 'serif', width: '100px' }),
    addEventListener() {},
    removeEventListener() {},
  };
  doc.createElement = element;
  doc.createTextNode = text => ({ nodeType: 3, textContent: String(text), parentNode: null });
  doc.documentElement = element('html');
  doc.body = element('body');
  const host = element('section');
  doc.body.append(host);
  return {
    doc,
    host,
    /** Runs the frames asked for, FRAME_S apart, for up to `seconds` (or until none is asked for). */
    run(seconds = 60) {
      for (let spent = 0; spent < seconds && frames.length; spent += FRAME_S) {
        const due = frames;
        frames = [];
        for (const f of due) f.fn(now);
        now += FRAME_S * 1000;
      }
    },
  };
}

const makeView = (page, opts = {}) =>
  createFieldView(page.host, football, {
    teams: fixture.teams,
    describe: event => `play ${event.n}`,
    reduced: () => false,
    ...opts,
  });
const whistle = (n, score) => ({ n, side: null, kind: 'period', clock: { period: 1, sec: 0 }, score });

test('an event with no place on the field may have no side (the end of a quarter), and plays like any other', () => {
  const page = fakePage(),
    view = makeView(page);
  view.reset(events.slice(0, 3));
  assert.doesNotThrow(() => view.play(whistle(3, events[2].score)));
  assert.equal(view.isPlaying(), true);
  page.run();
  assert.equal(view.isPlaying(), false);
  assert.deepEqual(
    [view.presentation().event.n, view.presentation().resolved, view.presentation().done],
    [3, true, true],
  );
  assert.equal(view.presentation().home, events[2].score.home);
  // the next play goes on from the score before the whistle, even when the whistle carries none
  view.play({ ...whistle(4), side: undefined });
  page.run();
  view.play({ ...events[3], n: 5 });
  assert.deepEqual([view.presentation().home, view.presentation().away], [0, 0]);
  page.run();
  // an event on the field still needs its side, and a side must be one of the two
  assert.throws(() => view.play({ ...events[3], side: null }), TypeError);
  assert.throws(() => view.play({ ...whistle(6), side: 'visitors' }), TypeError);
  assert.throws(() => view.play(null), TypeError);
  view.destroy();
});

test('onPresentation is called as a play starts, resolves and is done, as the gym does: not every frame, nor by reset, clear or pause', () => {
  const page = fakePage(),
    seen = [],
    view = makeView(page, { onPresentation: p => seen.push(`${p.event.n}|${p.resolved}|${p.done}`) }),
    take = () => seen.splice(0);
  view.reset(events.slice(0, 1));
  view.paused = true;
  view.paused = false;
  assert.deepEqual(take(), [], 'reset and pause tell the page nothing');
  view.play(events[1]);
  page.run();
  assert.deepEqual(take(), ['1|false|false', '1|true|false', '1|true|true']);
  // two asked for at once: the first is not done while the second waits
  view.play(events[2]);
  view.play(events[3]);
  page.run();
  assert.deepEqual(take(), ['2|false|false', '2|true|false', '3|false|false', '3|true|false', '3|true|true']);
  assert.equal(view.run, 3, 'run counts the plays begun, so the page can tell one from the next');
  // at the dev 64x a play can resolve and end within one frame: the page still hears both
  view.speed = 64;
  view.play(events[4]);
  page.run();
  assert.deepEqual(take(), ['4|false|false', '4|true|false', '4|true|true']);
  view.speed = 1;
  // clear() cuts a play to its end without a word, to the page or in the live region; pausing says nothing either
  view.play(events[5]);
  page.run(0.2);
  assert.deepEqual(take(), ['5|false|false']);
  view.paused = true;
  view.clear();
  view.paused = false;
  assert.deepEqual(take(), []);
  assert.equal(view.live.textContent, '', 'the cut play is not announced');
  assert.equal(view.isPlaying(), false);
  view.reset(events.slice(0, 9));
  assert.deepEqual(take(), []);
  assert.equal(view.live.textContent, '', 'nor is the last play of a simmed stretch');
  view.destroy();
});

test('the situation the page set is kept through an event with no place on the field, and dropped by the next play', () => {
  const page = fakePage(),
    view = makeView(page),
    told = { phase: 'scrimmage', side: 'home', down: 1, toGo: 20, yardLine: 41, goal: false },
    cells = () => view.el.childNodes[1].children.map(c => c.lastChild.textContent);
  view.reset(events.slice(0, 3));
  view.situation = told;
  const before = { lines: view.snapshot().lines, cells: cells() };
  assert.deepEqual(before.lines, { scrimmage: 41, gain: 61 });
  view.play({ ...whistle(3, events[2].score), kind: 'timeout', side: 'home' });
  assert.deepEqual(view.snapshot().lines, before.lines, 'while the timeout is played');
  assert.deepEqual(cells(), before.cells);
  page.run();
  assert.deepEqual(view.snapshot().lines, before.lines, 'and after it');
  assert.deepEqual(cells(), before.cells);
  assert.deepEqual(view.situation, told);
  view.play({ ...events[3], n: 4 });
  assert.equal(view.situation, null, 'a play on the field starts from its own snap');
  view.destroy();
});

test('a change of language reaches the legend with the cells: on the next play, or at once with relabel()', () => {
  let lang = 'en';
  const t = key => (lang === 'fr' && key.startsWith('field2d.') ? `fr:${key}` : key),
    page = fakePage(),
    view = makeView(page, { t }),
    legend = () => view.el.childNodes[2].children.map(li => li.textContent),
    cellLabels = () => view.el.childNodes[1].children.map(c => c.firstChild.textContent);
  view.reset(events.slice(0, 2));
  assert.equal(legend()[0], 'Run or pass');
  lang = 'fr';
  view.relabel();
  assert.equal(legend()[0], 'fr:field2d.legend.play');
  assert.equal(cellLabels()[0], 'FR:FIELD2D.CELL.DOWN');
  assert.equal(view.live.textContent, '', 'and nothing is announced again');
  lang = 'en';
  view.play(events[2]);
  assert.equal(legend()[0], 'Run or pass', 'the next play writes it too');
  view.destroy();
});

test('options that are refused leave nothing in the host, so a second try adds one view', () => {
  const page = fakePage();
  for (const opts of [
    { teams: { home: { name: 'LW', short: 'LW', color: '#ff0000' } } },
    { teams: { away: { name: 'JUA', short: 'JUA', ink: 'var(--ink)' } } },
    { fit: 'tall' },
    { describe: 'play' },
    { t: {} },
  ]) {
    assert.throws(() => makeView(page, opts), TypeError, JSON.stringify(opts));
    assert.equal(page.host.childNodes.length, 0, `${JSON.stringify(opts)}: the host is left as it was`);
  }
  const view = makeView(page, { teams: { home: { name: 'LW', short: 'LW', color: '--sec-shop' } } });
  assert.equal(page.host.childNodes.length, 1);
  assert.equal(view.el.style.props['--f2d-home'], 'var(--sec-shop)');
  view.destroy();
  assert.equal(page.host.childNodes.length, 0);
});
