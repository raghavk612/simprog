// The 2D field view (src/ui/field2d/view.js) on a stand-in page with a drawing context, driven by a stand-in renderer
// that records what it is asked: the drawing, the pixel ratio, the 'box' fit, a renderer that fails to draw, a hidden
// tab, reduced motion and the view's setters, and what destroy() takes back out of the page. tests/field2dView.test.js
// plays the real football renderer; this file checks the view's own bookkeeping around any renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFieldView, SPEEDS } from '../src/ui/field2d/view.js';

const FRAME_S = 0.05;
const PATH_S = 1; // a stand-in play's path: one second, decided half way

// ---- a stand-in page ----

function fakePage({ width = 600, height = 300, ratio = 2, context = true } = {}) {
  let frames = [],
    nextId = 1,
    now = 1000;
  const listeners = { doc: new Map(), win: new Map() },
    observers = [],
    drawn = [],
    transforms = [];
  const on = map => (type, fn) => map.set(type, [...(map.get(type) ?? []), fn]);
  const off = map => (type, fn) =>
    map.set(
      type,
      (map.get(type) ?? []).filter(f => f !== fn),
    );
  const doc = {
    hidden: false,
    addEventListener: on(listeners.doc),
    removeEventListener: off(listeners.doc),
  };
  const ctx2d = {
    setTransform: (...args) => transforms.push(args),
    clearRect() {},
  };
  const element = tag => {
    const classes = new Set();
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      ownerDocument: doc,
      parentNode: null,
      childNodes: [],
      dataset: {},
      attributes: {},
      hidden: false,
      width: 0,
      height: 0,
      get className() {
        return [...classes].join(' ');
      },
      set className(v) {
        classes.clear();
        for (const c of String(v).split(/\s+/).filter(Boolean)) classes.add(c);
      },
      classList: { contains: c => classes.has(c), add: c => classes.add(c) },
      style: {
        cssText: '',
        height: '',
        props: {},
        setProperty(name, value) {
          this.props[name] = value;
        },
      },
      get clientWidth() {
        return width;
      },
      get clientHeight() {
        return height;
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
      closest(selector) {
        const cls = selector.replace(/^\./, '');
        for (let at = el; at; at = at.parentNode) if (at.classList?.contains(cls)) return at;
        return null;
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
      getContext: () => (context ? ctx2d : null),
    };
    return el;
  };
  const observer = class {
    constructor(fn) {
      this.fn = fn;
      this.watching = 0;
      observers.push(this);
    }
    observe() {
      this.watching++;
    }
    disconnect() {
      this.watching = 0;
    }
  };
  doc.defaultView = {
    devicePixelRatio: ratio,
    requestAnimationFrame(fn) {
      frames.push({ id: nextId, fn });
      return nextId++;
    },
    cancelAnimationFrame(id) {
      frames = frames.filter(f => f.id !== id);
    },
    ResizeObserver: observer,
    MutationObserver: observer,
    matchMedia: () => ({ matches: false }),
    getComputedStyle: el => ({
      color: `rgb(${el.style.cssText.length}, 0, 0)`,
      fontFamily: el.className.includes('display') ? 'Display' : 'Body',
      width: el.className.includes('scale') ? '150px' : '100px',
    }),
    addEventListener: on(listeners.win),
    removeEventListener: off(listeners.win),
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
    drawn,
    transforms,
    observers,
    listeners,
    setSize(w, h) {
      width = w;
      height = h;
    },
    pending: () => frames.length,
    fire(where, type) {
      for (const fn of listeners[where].get(type) ?? []) fn();
    },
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

// ---- a stand-in renderer: records each frame it draws ----

function stubRenderer({ fails = false, id = 'stub' } = {}) {
  const frames = [];
  return {
    id,
    frames,
    heightFor: width => Math.round(width / 2),
    plan: event => ({ duration: event.duration ?? PATH_S, decidedAt: (event.duration ?? PATH_S) / 2 }),
    model: (history, start) => ({ plays: history.length, start }),
    draw(c2d, frame) {
      frames.push(frame);
      if (fails) throw Error('cannot draw');
    },
    cells: frame => [{ id: 'n', label: 'Plays', value: String(frame.model.plays) }],
    legend: env => [{ id: 'play', label: env.label('field2d.legend.play') }],
    summary: frame => (frame.event ? `Play ${frame.event.n}` : 'Waiting'),
    snapshot: frame => ({ event: frame.event?.n ?? null, pathTime: frame.pathTime }),
  };
}
const play = (n, extra = {}) => ({
  n,
  side: 'home',
  path: [
    { x: 20, y: 20, t: 0 },
    { x: 30, y: 25, t: PATH_S },
  ],
  score: { home: n, away: 0 },
  ...extra,
});

test('a renderer missing methods, or a host that is not an element, is refused by name before anything is added', () => {
  // Arrange
  const page = fakePage(),
    partial = { ...stubRenderer() };
  delete partial.legend;
  delete partial.snapshot;

  // Act / Assert
  assert.throws(() => createFieldView(page.host, partial), /the renderer lacks legend, snapshot/);
  assert.throws(() => createFieldView(null, stubRenderer()), /needs an element to draw in/);
  assert.throws(() => createFieldView({ nodeType: 3 }, stubRenderer()), TypeError);
  assert.equal(page.host.childNodes.length, 0);
});

test('the view draws at the screen’s pixel ratio, as tall as the renderer asks, with the page’s colours and type', () => {
  // Arrange
  const page = fakePage({ width: 600, ratio: 2 }),
    renderer = stubRenderer();

  // Act
  const view = createFieldView(page.host, renderer, { reduced: () => false });

  // Assert
  assert.equal(view.canvas.width, 1200, 'twice the stage’s 600 px');
  assert.equal(view.canvas.height, 600, 'the renderer’s 300 px, twice');
  assert.equal(view.canvas.style.height, '300px');
  assert.deepEqual(page.transforms.at(-1), [2, 0, 0, 2, 0, 0]);
  const frame = renderer.frames.at(-1);
  assert.equal(frame.width, 600);
  assert.equal(frame.height, 300);
  assert.equal(frame.event, null);
  assert.equal(frame.atRest, true);
  assert.equal(frame.display, 'Display');
  assert.equal(frame.body, 'Body');
  assert.equal(frame.scale, 1.5, 'the scale probe’s 150 px over 100');
  assert.equal(frame.highContrast, false);
  assert.match(frame.colors.turf, /^rgb\(/);
  assert.equal(view.failed, false);
  assert.equal(view.canvas.getAttribute('aria-label'), 'Waiting');
  view.destroy();
});

test('teams default to their side’s name, capitals and the plain renderer helpers when the page gives none', () => {
  // Arrange
  const page = fakePage(),
    renderer = stubRenderer();

  // Act
  const view = createFieldView(page.host, renderer, { teams: { away: { name: 'Juanita' } } }),
    { env } = renderer.frames.at(-1);

  // Assert
  assert.deepEqual(env.teams.home, { name: 'home', short: 'HOME' });
  assert.deepEqual(env.teams.away, { name: 'Juanita', short: 'AWAY' });
  assert.equal(env.up('ole'), 'OLE');
  assert.equal(env.playerOf(7), null);
  assert.equal(env.label('field2d.legend.play'), 'Run or pass', 'the English kept with the view');
  view.destroy();
});

test('in high contrast the palette says so, and fit "box" takes the host’s height instead of the renderer’s', () => {
  // Arrange
  const page = fakePage({ width: 500, height: 220, ratio: 1 }),
    renderer = stubRenderer();
  page.doc.body.className = 'a11y-high-contrast';

  // Act
  const view = createFieldView(page.host, renderer, { fit: 'box' });

  // Assert
  assert.match(view.el.className, /\bf2d-box\b/);
  assert.equal(view.canvas.height, 220, 'the stage’s own height');
  assert.equal(view.canvas.style.height, '', 'the page sizes a boxed canvas, not the view');
  assert.equal(renderer.frames.at(-1).highContrast, true);
  view.destroy();
});

test('a resize to the same size draws nothing again; a new width or a page zoom draws once more', () => {
  // Arrange
  const page = fakePage({ width: 400, ratio: 1 }),
    renderer = stubRenderer(),
    view = createFieldView(page.host, renderer);
  const drawsBefore = renderer.frames.length;

  // Act
  page.observers[0].fn();
  const afterSame = renderer.frames.length;
  page.setSize(800, 0);
  page.observers[0].fn();
  const afterWider = renderer.frames.length;
  page.doc.defaultView.devicePixelRatio = 3;
  page.fire('win', 'resize');

  // Assert
  assert.equal(afterSame, drawsBefore, 'nothing changed, nothing drawn');
  assert.equal(afterWider, drawsBefore + 1);
  assert.equal(view.canvas.width, 2400, 'the zoomed ratio');
  assert.equal(renderer.frames.length, drawsBefore + 2);
  view.destroy();
});

test('a renderer that fails to draw is reported once, and the play still resolves and ends', t => {
  // Arrange
  const errors = t.mock.method(console, 'error', () => {}),
    page = fakePage(),
    view = createFieldView(page.host, stubRenderer({ fails: true }), { reduced: () => false }),
    seen = [];
  view.onPresentation = p => seen.push(`${p.resolved}|${p.done}`);

  // Act
  view.play(play(1));
  page.run();

  // Assert
  assert.equal(errors.mock.callCount(), 1, 'said once, not every frame');
  assert.match(String(errors.mock.calls[0].arguments[0]), /could not be drawn/);
  assert.equal(view.failed, true);
  assert.deepEqual(seen, ['false|false', 'true|false', 'true|true']);
  assert.equal(view.isPlaying(), false);
  view.destroy();
});

test('a page without a 2D context is a failed view that still plays', () => {
  // Arrange
  const page = fakePage({ context: false }),
    renderer = stubRenderer(),
    view = createFieldView(page.host, renderer, { reduced: () => false });

  // Act
  view.play(play(1));
  page.run();

  // Assert
  assert.equal(view.failed, true);
  assert.equal(renderer.frames.length, 0, 'nothing was drawn');
  assert.equal(view.presentation().done, true);
  view.destroy();
});

test('while the tab is hidden time stands still; showing it again goes on from where it was', () => {
  // Arrange
  const page = fakePage(),
    view = createFieldView(page.host, stubRenderer(), { reduced: () => false });
  view.play(play(1));
  page.run(0.2);
  const before = view.snapshot().pathTime;

  // Act: hidden with a frame already asked for, then frames that would run
  page.doc.hidden = true;
  page.run(5);
  const whileHidden = { pathTime: view.snapshot().pathTime, frames: page.pending() };
  page.fire('doc', 'visibilitychange');
  const askedWhileHidden = page.pending();
  page.doc.hidden = false;
  page.fire('doc', 'visibilitychange');
  page.run();

  // Assert
  assert.equal(whileHidden.pathTime, before, 'no time passed');
  assert.equal(whileHidden.frames, 0, 'no frame is asked for in the background');
  assert.equal(askedWhileHidden, 0);
  assert.equal(view.isPlaying(), false, 'the play ran on once the tab came back');
  assert.equal(view.snapshot().pathTime, PATH_S);
  view.destroy();
});

test('a paused play holds where it is, and runs on when unpaused', () => {
  // Arrange
  const page = fakePage(),
    view = createFieldView(page.host, stubRenderer(), { reduced: () => false });
  view.play(play(1));
  page.run(0.6);

  // Act
  view.paused = 1; // any truthy value pauses
  const held = view.snapshot();
  page.run(3);
  const after = view.snapshot();
  view.paused = true; // pausing again changes nothing
  view.paused = false;
  page.run();

  // Assert
  assert.equal(held.paused, true);
  assert.equal(after.pathTime, held.pathTime);
  assert.equal(after.playing, true);
  assert.equal(view.paused, false);
  assert.equal(view.isPlaying(), false);
  view.destroy();
});

test('speed takes any positive number, anything else is 1; the three offered speeds are 1, 2 and 4', () => {
  // Arrange
  const page = fakePage(),
    view = createFieldView(page.host, stubRenderer());
  const seen = [];

  // Act
  for (const value of [2, 4, 64, 0, -1, NaN, Infinity, '2']) {
    view.speed = value;
    seen.push(view.speed);
  }

  // Assert
  assert.deepEqual(SPEEDS, [1, 2, 4]);
  assert.deepEqual(seen, [2, 4, 64, 1, 1, 1, 1, 1]);
  view.destroy();
});

test('reduced motion: motion = false or the game’s class shows the end of the play at once, already resolved', () => {
  // Arrange
  const page = fakePage(),
    renderer = stubRenderer(),
    view = createFieldView(page.host, renderer);
  const seen = [];
  view.onPresentation = p => seen.push(`${p.event.n}|${p.resolved}|${p.done}`);

  // Act: the game's motion setting off
  view.motion = 0;
  view.play(play(1));
  const first = { motion: view.motion, reduced: renderer.frames.length };
  page.run();
  // then on again, with the game's reduced-motion class on <html>
  view.motion = true;
  page.doc.documentElement.className = 'a11y-reduced-motion';
  view.play(play(2));
  const second = view.presentation();
  page.run();
  // and with neither
  page.doc.documentElement.className = '';
  view.play(play(3));
  const third = view.presentation();
  page.run();

  // Assert
  assert.equal(first.motion, false);
  assert.deepEqual(seen.slice(0, 2), ['1|true|false', '1|true|true'], 'resolved from its first frame');
  assert.equal(second.resolved, true);
  assert.equal(third.resolved, false, 'with motion a play starts unresolved');
  assert.equal(renderer.frames.at(-1).reduced, false);
  view.destroy();
});

test('a play asked for while one is drawn waits its turn; event is the one drawn', () => {
  // Arrange
  const page = fakePage(),
    view = createFieldView(page.host, stubRenderer(), { reduced: () => false });

  // Act
  view.play(play(1));
  view.play(play(2));
  const whileFirst = { event: view.event.n, playing: view.isPlaying() };
  page.run();

  // Assert
  assert.deepEqual(whileFirst, { event: 1, playing: true });
  assert.equal(view.event.n, 2);
  assert.equal(view.run, 2);
  assert.equal(view.presentation().home, 2, 'the score the last play carries');
  view.destroy();
});

test('reset: events must be a list; none at all leaves nothing shown, and the given score is where the match starts', () => {
  // Arrange
  const page = fakePage(),
    renderer = stubRenderer(),
    view = createFieldView(page.host, renderer, { reduced: () => false });
  view.play(play(1));
  page.run();

  // Act
  assert.throws(() => view.reset('events'), /needs an array of events/);
  view.reset();
  const empty = { presentation: view.presentation(), event: view.event };
  view.reset([], { home: 3, away: 1 });
  view.play({ ...play(1), score: undefined });
  const firstFrom = view.presentation();
  page.run(FRAME_S);

  // Assert
  assert.deepEqual(empty, { presentation: null, event: null });
  assert.deepEqual(
    [firstFrom.home, firstFrom.away],
    [3, 1],
    'an unresolved play shows the score it starts from',
  );
  assert.deepEqual(renderer.frames.at(-1).model.start, { home: 3, away: 1 });
  view.destroy();
});

test('describe defaults to the event’s own text; announce: false keeps the live region empty', () => {
  // Arrange
  const loud = fakePage(),
    quiet = fakePage(),
    said = createFieldView(loud.host, stubRenderer(), { reduced: () => true }),
    unsaid = createFieldView(quiet.host, stubRenderer(), { reduced: () => true, announce: false });

  // Act
  said.play(play(1, { text: 'Touchdown!' }));
  unsaid.play(play(1, { text: 'Touchdown!' }));
  loud.run();
  quiet.run();
  said.play(play(2, { text: 42 }));
  loud.run();

  // Assert
  assert.equal(unsaid.live.textContent, '');
  assert.match(unsaid.canvas.getAttribute('aria-label'), /Touchdown!/, 'the canvas still says it');
  assert.equal(said.live.textContent, '', 'an event whose text is not words says nothing');
  assert.equal(said.canvas.getAttribute('aria-label'), 'Play 2');
  said.destroy();
  unsaid.destroy();
});

test('a theme change on the page asks for a frame, so the canvas is drawn in the new colours', () => {
  // Arrange
  const page = fakePage(),
    renderer = stubRenderer(),
    view = createFieldView(page.host, renderer);
  const before = renderer.frames.length;

  // Act
  page.observers[1].fn();
  const asked = page.pending();
  page.run();

  // Assert
  assert.equal(asked, 1);
  assert.equal(renderer.frames.length, before + 1);
  view.destroy();
});

test('destroy takes everything back out of the page, cancels the frame asked for, and is safe to call twice', () => {
  // Arrange
  const page = fakePage(),
    renderer = stubRenderer(),
    view = createFieldView(page.host, renderer, { onPresentation: () => {} });
  view.play(play(1));
  view.play(play(2));
  const asked = page.pending();

  // Act
  view.destroy();
  view.destroy();
  view.play(play(3));
  const drawsAfter = renderer.frames.length;
  view.situation = { phase: 'scrimmage' };
  page.run();

  // Assert
  assert.equal(asked, 1);
  assert.equal(page.pending(), 0, 'the frame asked for is cancelled, and none is asked for again');
  assert.equal(page.host.childNodes.length, 0);
  assert.equal(view.onPresentation, null);
  assert.equal(view.isPlaying(), false, 'the waiting play is dropped, and a new one is not taken');
  assert.equal(renderer.frames.length, drawsAfter, 'nothing is drawn after destroy');
  assert.ok(
    page.observers.every(o => o.watching === 0),
    'every observer disconnected',
  );
  assert.equal(page.listeners.doc.get('visibilitychange').length, 0);
  assert.equal(page.listeners.win.get('resize').length, 0);
});
