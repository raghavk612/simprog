// The shared 2D field view: a canvas that draws one match event at a time, with the 3D gym's contract, so the live
// game page can drive it the way it drives the gym (src/ui/playback.js step(), watchTick(); src/main.js
// arena.onPresentation). docs/multisport/field2d.md says how to mount it.
//
//   const view = createFieldView(host, football, { teams, t, describe, playerOf });
//   view.play(event)        draws the event's path over its duration. A play asked for while one is drawn waits its turn.
//                           side is 'home' or 'away'; an event with no place on the field (no path, no yardLine: the end
//                           of a quarter) may have none, and resolves without changing what is drawn
//   view.isPlaying()        a play is being drawn, or one is waiting
//   view.presentation()     { index, done, home, away, resolved, event } or null before the first play; home and away
//                           are the score as drawn, which moves when `resolved` turns true (the tackle, the catch)
//   view.paused             set true to hold the play where it is
//   view.speed              1, 2 or 4 (any positive number is taken)
//   view.motion             false: the game's reduced-motion setting (shell.js sets arena.motion the same way)
//   view.onPresentation     called with presentation() as a play starts, as it resolves and as it is done (when
//                           { run, resolved, done } changes, as the gym does); never by reset, clear or pausing
//   view.run                the number of plays begun: tells one play's presentation from the next's (the gym's run)
//   view.reset(events)      the match so far without drawing it (a loaded save, a simmed stretch); view.clear() cuts
//                           the play being drawn to its end and drops the ones waiting. Neither tells the page or the
//                           live region anything: the page knows what it did
//   view.situation          the real down, distance and spot at rest ({ phase, side, down, toGo, yardLine }), when the
//                           page knows better than the event; forgotten when the next play on the field starts (an
//                           event with no place on it, a timeout, keeps it)
//   view.relabel()          writes the words again now (after a change of language); each play writes them anyway
//   view.destroy()
//
// The view owns time, the DOM and accessibility; the renderer (football.js, soccer.js) owns the drawing. The canvas
// is role="img" with the situation in words as its label, and a visually hidden live region says each play as it
// resolves. Reduced motion (the system's, the game's class on <html>, or motion = false) jumps to the play's end
// state with a short fade. Nothing is drawn while the tab is hidden, and time stands still then.
import { reducedMotion } from '../uiMotion.js';
import { makeLabel } from './labels.js';
import { applyTeamTokens, checkTeamTokens, createPalette } from './palette.js';
import { onField } from './path.js';
import { frameAt, makeTimeline } from './timeline.js';

export const SPEEDS = Object.freeze([1, 2, 4]);
const SIDES = ['home', 'away'];
const NO_SCORE = Object.freeze({ home: 0, away: 0 });
const MAX_STEP_S = 0.1; // one frame never moves a play on by more than this (a tab that was held, a slow frame)
const RENDERER_METHODS = ['heightFor', 'plan', 'model', 'draw', 'cells', 'legend', 'summary', 'snapshot'];
const FUNCTION_OPTS = ['t', 'describe', 'playerOf', 'up', 'onPresentation', 'reduced'];
const FITS = ['width', 'box'];

const el = (doc, tag, className) => {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  return node;
};
const setText = (node, text) => {
  if (node.textContent !== text) node.textContent = text;
};
const teamOf = (teams, side) => ({ name: side, short: side.toUpperCase(), ...teams?.[side] });

// An event the view can play: a side of the two, or none at all for one with no place on the field.
function checkEvent(event) {
  if (!event || typeof event !== 'object') throw new TypeError('field2d: play(event) needs an event');
  if (SIDES.includes(event.side) || (event.side == null && !onField(event))) return;
  throw new TypeError(
    'field2d: play(event) needs side "home" or "away" (or none, for an event with no place on the field)',
  );
}

// Everything createFieldView is given is checked before it adds anything to the page, so a refusal leaves no trace.
function checkArguments(host, renderer, opts) {
  if (!host || host.nodeType !== 1)
    throw new TypeError('field2d: createFieldView needs an element to draw in');
  const missing = RENDERER_METHODS.filter(m => typeof renderer?.[m] !== 'function');
  if (missing.length) throw new TypeError(`field2d: the renderer lacks ${missing.join(', ')}`);
  const notFunctions = FUNCTION_OPTS.filter(k => opts[k] != null && typeof opts[k] !== 'function');
  if (notFunctions.length)
    throw new TypeError(`field2d: opts.${notFunctions.join(', opts.')} must be functions`);
  if (opts.fit != null && !FITS.includes(opts.fit))
    throw new TypeError(`field2d: opts.fit must be ${FITS.join(' or ')}`);
  checkTeamTokens(opts.teams);
}

// The view's elements: the canvas on its stage, the cells under it, the legend and the live region.
function buildDom(host, renderer, fit) {
  const doc = host.ownerDocument,
    root = el(doc, 'div', `f2d f2d-${renderer.id}${fit === 'box' ? ' f2d-box' : ''}`),
    stage = el(doc, 'div', 'f2d-stage'),
    canvas = el(doc, 'canvas', 'f2d-canvas'),
    info = el(doc, 'dl', 'f2d-info'),
    legend = el(doc, 'ul', 'f2d-legend'),
    live = el(doc, 'p', 'f2d-live');
  canvas.setAttribute('role', 'img');
  live.setAttribute('role', 'status');
  live.setAttribute('aria-live', 'polite');
  stage.append(canvas);
  root.append(stage, info, legend, live);
  host.append(root);
  return { doc, root, stage, canvas, info, legend, live };
}

// One { id, label, value } per cell: the cells are made once and their words changed, so a screen reader's place holds.
function writeCells(doc, info, cells) {
  const have = new Map([...info.children].map(c => [c.dataset.cell, c]));
  for (const cell of cells) {
    let node = have.get(cell.id);
    if (!node) {
      node = el(doc, 'div', 'f2d-cell');
      node.dataset.cell = cell.id;
      node.append(el(doc, 'dt'), el(doc, 'dd'));
      info.append(node);
    }
    have.delete(cell.id);
    setText(node.firstChild, cell.label);
    setText(node.lastChild, cell.value);
  }
  for (const stale of have.values()) stale.remove();
}
// The legend's keys, rewritten only when their words change (a change of language).
function writeLegend(doc, legend, items) {
  const words = items.map(item => `${item.id}:${item.label}`).join('|');
  if (legend.dataset.words === words) return;
  legend.dataset.words = words;
  legend.replaceChildren(
    ...items.map(item => {
      const li = el(doc, 'li', `f2d-key f2d-key-${item.id}`),
        swatch = el(doc, 'i', 'f2d-swatch');
      swatch.setAttribute('aria-hidden', 'true');
      li.append(swatch, doc.createTextNode(item.label));
      return li;
    }),
  );
  legend.hidden = !items.length;
}

/**
 * @param {Element} host      the element the view is added to; the view takes its width (and, with fit: 'box', its height)
 * @param {object} renderer   football (football.js) or soccer (soccer.js)
 * @param {object} [opts]
 * @param {{home: object, away: object}} [opts.teams]  each { name, short, color?, ink? }; color and ink are theme token names
 * @param {(key: string, params?: object) => string} [opts.t]  the game's translator; labels.js has English for the rest
 * @param {(event: object) => string} [opts.describe]  an event in words (its translated play-by-play line)
 * @param {(id: any) => ({number?: number, name?: string}|null)} [opts.playerOf]  a player by id, for the dots
 * @param {(text: string) => string} [opts.up]  capitals by the language's rules (the game's `up`)
 * @param {'width'|'box'} [opts.fit]  'width': as tall as the field needs; 'box': fitted inside the host's height
 * @param {boolean} [opts.announce]  false: the page announces plays itself, so the live region stays empty
 * @param {() => boolean} [opts.reduced]  replaces the reduced-motion check (tests)
 * @throws {TypeError} for a host, a renderer or an option it cannot use, having added nothing to the page
 */
export function createFieldView(host, renderer, opts = {}) {
  checkArguments(host, renderer, opts);
  const dom = buildDom(host, renderer, opts.fit),
    { doc, root, stage, canvas } = dom,
    win = doc.defaultView,
    c2d = canvas.getContext('2d'),
    palette = createPalette(root),
    env = Object.freeze({
      teams: Object.freeze({ home: teamOf(opts.teams, 'home'), away: teamOf(opts.teams, 'away') }),
      label: makeLabel(opts.t),
      up: opts.up ?? (text => String(text).toUpperCase()),
      playerOf: opts.playerOf ?? (() => null),
    }),
    describe = opts.describe ?? (event => (typeof event.text === 'string' ? event.text : ''));
  for (const side of SIDES) applyTeamTokens(root, side, opts.teams?.[side]);

  let history = [],
    startScore = NO_SCORE,
    model = renderer.model(history, startScore),
    queue = [],
    current = null, // the play being drawn: { event, tl, elapsed, resolved, before }
    shown = null, // the last play drawn to its end: { event, before }
    run = 0, // plays begun
    presented = '', // the last { run, resolved, done } the page was told of
    situation = null,
    paused = false,
    speed = 1,
    motion = true,
    size = { width: 0, height: 0, ratio: 1 },
    raf = 0,
    lastTick = 0,
    drawFailed = false,
    destroyed = false;

  const isReduced = () => (opts.reduced ? !!opts.reduced() : !motion || reducedMotion(doc));
  const isPlaying = () => !!current || queue.length > 0;
  // the score before the last event: the latest one an earlier event carries (a timeout may carry none)
  const scoreBefore = () => history.slice(0, -1).findLast(e => e.score)?.score ?? startScore;

  function presentation() {
    const play = current ?? shown;
    if (!play) return null;
    const resolved = current ? current.resolved : true,
      score = (resolved ? play.event.score : play.before) ?? play.before;
    return { index: 0, done: !isPlaying(), home: score.home, away: score.away, resolved, event: play.event };
  }
  // The page hears of a play as it starts, as it resolves and as it is done, as the gym tells it: once per change.
  function emit() {
    const p = presentation(),
      key = p ? `${run}|${p.resolved}|${p.done}` : '';
    if (key === presented) return;
    presented = key;
    view.onPresentation?.(p);
  }

  // What the renderer reads: the play and its moment, and the words' context (paint adds the page's colours and type).
  function frame() {
    const play = current ?? shown,
      at = current ? frameAt(current.tl, current.elapsed) : null,
      duration = play ? renderer.plan(play.event).duration : 0;
    return {
      width: size.width,
      height: size.height,
      model,
      env,
      event: play?.event ?? null,
      pathTime: at ? at.pathTime : duration,
      resolved: at ? at.resolved : !!play,
      atRest: !current,
      fade: at ? at.fade : 1,
      sinceResolved: current ? Math.max(0, current.elapsed - current.tl.resolveAt) : Infinity,
      reduced: current ? current.tl.reduced : isReduced(),
      // a play on the field shows its own snap; at rest, or during a timeout, the situation the page knows
      situation: current && onField(current.event) ? null : situation,
    };
  }

  function paint() {
    if (destroyed || !c2d || !size.width || !size.height) return;
    try {
      c2d.setTransform(size.ratio, 0, 0, size.ratio, 0, 0);
      c2d.clearRect(0, 0, size.width, size.height);
      renderer.draw(c2d, { ...frame(), ...palette.read() });
    } catch (error) {
      // a drawing fault must not stall the game: time still runs and the play still resolves; say so once
      if (!drawFailed) console.error('field2d: the field could not be drawn', error);
      drawFailed = true;
    }
  }
  // announce: false leaves the live region as it is (a play cut short, a simmed stretch: the page says those itself)
  function writeWords(announce = true) {
    const f = frame(),
      said = f.event && f.resolved ? describe(f.event) : '';
    writeCells(doc, dom.info, renderer.cells(f));
    writeLegend(doc, dom.legend, renderer.legend(env));
    canvas.setAttribute('aria-label', [renderer.summary(f), said].filter(Boolean).join(' '));
    if (announce && opts.announce !== false) setText(dom.live, said);
  }

  function resize() {
    const width = Math.floor(stage.clientWidth),
      height = opts.fit === 'box' ? Math.floor(stage.clientHeight) : renderer.heightFor(width),
      ratio = Math.max(1, win.devicePixelRatio || 1);
    if (width === size.width && height === size.height && ratio === size.ratio) return;
    size = { width, height, ratio };
    if (opts.fit !== 'box') canvas.style.height = `${height}px`;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    paint();
  }

  const mayRun = () => !destroyed && !doc.hidden;
  function schedule() {
    if (raf || !mayRun()) return;
    raf = win.requestAnimationFrame(tick);
  }
  function tick(now) {
    raf = 0;
    if (!mayRun()) {
      lastTick = 0; // the tab went to the background with a frame already asked for: time stands still
      return;
    }
    const dt = lastTick ? Math.min(MAX_STEP_S, Math.max(0, (now - lastTick) / 1000)) : 0;
    lastTick = current && !paused ? now : 0;
    if (current && !paused) settle(dt * speed);
    paint();
    if (current && !paused) schedule();
  }

  // The play's state after `seconds` more: resolved once its outcome is decided, then done, then the next one waiting.
  // Each change is told to the page as it happens, so none is missed when one frame covers two (the dev 64x);
  // loud: false (clear) tells nobody.
  function settle(seconds, loud = true) {
    current = { ...current, elapsed: current.elapsed + seconds };
    const at = frameAt(current.tl, current.elapsed);
    if (at.resolved && !current.resolved) {
      current = { ...current, resolved: true };
      writeWords(loud);
      if (loud) emit();
    }
    if (!at.done) return;
    shown = { event: current.event, before: current.before };
    current = null;
    writeWords(loud);
    if (loud) emit();
    if (queue.length) begin();
  }
  function begin() {
    const [event, ...rest] = queue;
    queue = rest;
    history = [...history, event];
    model = renderer.model(history, startScore);
    if (onField(event)) situation = null;
    const plan = renderer.plan(event);
    current = {
      event,
      tl: makeTimeline({ ...plan, reduced: isReduced() }),
      elapsed: 0,
      resolved: false,
      before: scoreBefore(),
    };
    run += 1;
    lastTick = 0;
    writeWords();
    settle(0); // reduced motion is resolved from its first frame
    emit();
  }

  const onVisibility = () => {
    lastTick = 0;
    schedule();
  };
  const repaintSoon = () => schedule();
  const resizer = new win.ResizeObserver(resize),
    themeWatch = new win.MutationObserver(repaintSoon);
  resizer.observe(stage);
  themeWatch.observe(doc.documentElement, { attributes: true });
  if (doc.body) themeWatch.observe(doc.body, { attributes: true });
  doc.addEventListener('visibilitychange', onVisibility);
  win.addEventListener('resize', resize); // a page zoom changes the pixel ratio without changing the stage's width

  const view = {
    el: root,
    canvas,
    live: dom.live,
    onPresentation: opts.onPresentation ?? null,
    play(event) {
      checkEvent(event);
      if (destroyed) return;
      queue = [...queue, event];
      if (!current) begin();
      schedule();
    },
    isPlaying,
    presentation,
    get run() {
      return run;
    },
    get event() {
      return (current ?? shown)?.event ?? null;
    },
    get paused() {
      return paused;
    },
    set paused(value) {
      if (paused === !!value) return;
      paused = !!value;
      lastTick = 0;
      schedule();
    },
    get speed() {
      return speed;
    },
    set speed(value) {
      speed = Number.isFinite(value) && value > 0 ? value : 1;
    },
    get motion() {
      return motion;
    },
    set motion(value) {
      motion = !!value;
    },
    get situation() {
      return situation;
    },
    set situation(value) {
      situation = value ?? null;
      writeWords();
      schedule();
    },
    get failed() {
      return drawFailed || !c2d;
    },
    reset(events = [], score = NO_SCORE) {
      if (!Array.isArray(events)) throw new TypeError('field2d: reset(events) needs an array of events');
      history = [...events];
      startScore = score;
      model = renderer.model(history, startScore);
      queue = [];
      current = null;
      situation = null;
      shown = history.length ? { event: history.at(-1), before: scoreBefore() } : null;
      writeWords(false);
      schedule();
    },
    clear() {
      queue = [];
      if (current) settle(current.tl.total, false);
      schedule();
    },
    /** What is drawn now, in field units (for tests and for checking a play by hand). */
    snapshot() {
      return {
        ...renderer.snapshot(frame()),
        playing: isPlaying(),
        paused,
        width: size.width,
        height: size.height,
      };
    },
    resize,
    relabel() {
      writeWords(false);
      schedule();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (raf) win.cancelAnimationFrame(raf);
      resizer.disconnect();
      themeWatch.disconnect();
      doc.removeEventListener('visibilitychange', onVisibility);
      win.removeEventListener('resize', resize);
      palette.remove();
      root.remove();
      view.onPresentation = null;
      queue = [];
      current = null;
    },
  };
  writeWords();
  resize();
  return view;
}
