// The live football page's controller (src/sports/football/ui/live.js) on a stand-in page in node: kick off, play one
// snap, watch, key moments, the coach's decisions, the calls, a timeout, the panels, the shortcut keys, the final
// whistle and the results dialog. The page is a recording stub (parts repainted by id are kept as markup), the field
// is the real 2D view on a stand-in document whose animation frames run when the test says, and the game's ticking
// clock is node's mocked setInterval: no real timers, no network, the same game every run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_KEYS } from '../src/keys.js';
import fs from 'node:fs';
import en from '../src/i18n/locales/en.js';
import * as FB from '../src/sports/football/engine.js';
import * as F from '../src/sports/football/season.js';
import '../src/sports/register.js';
import { createFootballGame } from '../src/sports/football/ui/live.js';
import { nextGameOf, planOf, setPlanOf, finishWithReport } from '../src/sports/football/ui/adapters.js';
import { decisionAt } from '../src/sports/football/ui/decisions.js';
import { resultsReport } from '../src/sports/football/ui/views/results.js';

const data = JSON.parse(fs.readFileSync(new URL('./fixtures/football.json', import.meta.url), 'utf8'));
const TICK_MS = 100;
const BETWEEN_MS = 350;
const ASSIST_MS = 2500;
const FRAME_S = 0.05;

function flatten(value, prefix = '', out = {}) {
  if (typeof value === 'string') out[prefix] = value;
  else for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}
const words = flatten(en);
const t = (key, params = {}) =>
  (words[key] ?? key).replace(/\{\{(\w+)\}\}/g, (all, name) => String(params[name] ?? all));
const up = s => String(s).toUpperCase();
const number = (v, d = 0) => Number(v).toFixed(d);
const flush = () => new Promise(resolve => setImmediate(resolve));

/* ---- the stand-in document the field view draws into (as tests/field2dView.test.js builds it) ---- */

function fieldDocument() {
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
      classList: { contains: () => false },
      style: { cssText: '', setProperty() {} },
      get parentElement() {
        return el.parentNode;
      },
      get clientWidth() {
        return 900;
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
  return {
    doc,
    /** Runs the frames asked for, FRAME_S apart, for up to `seconds` (or until none is asked for). */
    run(seconds = 120) {
      for (let spent = 0; spent < seconds && frames.length; spent += FRAME_S) {
        const due = frames;
        frames = [];
        for (const f of due) f.fn(now);
        now += FRAME_S * 1000;
      }
    },
  };
}

/* ---- the page: the app's document, #app, the dialog and the host the controller is given ---- */

/**
 * A live page on save `s`. `options`: { settings, confirm (answers), confirmKickoff, start (replaces match.start),
 * finish (replaces match.finish), extra (more host fields) }. Returns the controller and everything it was seen to do.
 */
function livePage(tc, s, options = {}) {
  tc.mock.timers.enable({ apis: ['setInterval'] });
  const field = fieldDocument(),
    listeners = new Map(),
    observers = [],
    seen = { saves: 0, renders: 0, said: [], notes: [], focused: [], shown: [], asked: [], closed: [] };
  const dialogListeners = [];
  const dialogEl = {
    open: false,
    addEventListener: (type, fn) => dialogListeners.push(fn),
    contains: node => node?.inDialog === true,
  };
  const doc = {
    activeElement: null,
    addEventListener: (type, fn) => listeners.set(type, [...(listeners.get(type) ?? []), fn]),
    removeEventListener: (type, fn) =>
      listeners.set(
        type,
        (listeners.get(type) ?? []).filter(f => f !== fn),
      ),
    querySelector: selector => (selector === 'dialog[open]' && dialogEl.open ? dialogEl : null),
  };
  const saved = { document: globalThis.document, MutationObserver: globalThis.MutationObserver };
  globalThis.document = doc;
  globalThis.MutationObserver = class {
    constructor(fn) {
      this.fn = fn;
      this.on = true;
      observers.push(this);
    }
    observe() {}
    disconnect() {
      this.on = false;
    }
  };
  tc.after(() => {
    globalThis.document = saved.document;
    globalThis.MutationObserver = saved.MutationObserver;
  });

  // #app: the markup last drawn into it, the parts repainted by id since, and a fresh field slot per page drawn
  let markup = '',
    slot = null,
    parts = new Map();
  const focusable = selector => ({
    selector,
    focus() {
      doc.activeElement = this;
      seen.focused.push(selector);
    },
  });
  const part = id => {
    if (!parts.has(id)) {
      const el = {
        id,
        html: null,
        innerHTML: '',
        scrollTop: 0,
        textContent: `the ${id} part`,
        get outerHTML() {
          return el.html;
        },
        set outerHTML(value) {
          el.html = value;
        },
        contains: node => node === el || node?.within === id,
        previousElementSibling: id === 'fbg-calls' || id === 'fbg-transport' ? {} : null,
        parentElement: { prepend: () => seen.focused.push(`prepend ${id}`) },
        focus() {
          doc.activeElement = el;
          seen.focused.push(`#${id}`);
        },
      };
      parts.set(id, el);
    }
    return parts.get(id);
  };
  const root = {
    draw(html) {
      markup = html;
      parts = new Map();
      slot = html.includes('id="fbg-field"') ? field.doc.createElement('div') : null;
    },
    querySelector(selector) {
      if (selector === '#fbg-field') return slot;
      if (selector === '[data-fbg="live"]') return markup.includes('data-fbg="live"') ? {} : null;
      const id = /^#([\w-]+)$/.exec(selector)?.[1],
        drawn = html => !!html?.includes(`id="${id}"`);
      if (id) return drawn(markup) || [...parts.values()].some(p => drawn(p.html)) ? part(id) : null;
      return focusable(selector);
    },
    querySelectorAll(selector) {
      if (selector !== '.fbg-opt') return [];
      const decision = parts.get('fbg-calls')?.html ?? markup;
      return [...decision.matchAll(/data-fb="choose" data-id="(\w+)"/g)].map(([, id]) => ({
        click: () => click('choose', { id }),
      }));
    },
    contains: node => node?.inRoot !== false,
  };

  let game = null;
  const host = {
    state: () => s,
    save: () => seen.saves++,
    render() {
      seen.renders++;
      root.draw(game.page());
      for (const o of observers) if (o.on) o.fn();
    },
    root: () => root,
    match: {
      start: options.start ?? (x => F.match.start(x)),
      finish: options.finish ?? (x => F.match.finish(x)),
    },
    t,
    up,
    number,
    dialog: {
      el: dialogEl,
      show(html) {
        dialogEl.open = true;
        seen.shown.push(html);
      },
      close() {
        dialogEl.open = false;
        for (const fn of dialogListeners.splice(0)) fn();
      },
    },
    confirm: async (question, opts) => {
      seen.asked.push(question, opts);
      return options.confirm ?? true;
    },
    announce: text => seen.said.push(text),
    notify: text => seen.notes.push(text),
    settings: () => options.settings ?? { reducedMotion: false, timingAssist: false, playbackSpeed: 1 },
    keys: () => ({ playPause: 'KeyP', nextPlay: 'KeyX', timeout: 'KeyT', speed: 'KeyS' }),
    game: x => nextGameOf(x, F.match.team(x)),
    plan: planOf,
    setPlan: setPlanOf,
    ...options.extra,
  };
  game = createFootballGame(host);
  tc.after(() => game.dispose());

  const fire = (type, event) => {
    for (const fn of listeners.get(type) ?? []) fn(event);
  };
  function click(fb, dataset = {}, extra = {}) {
    const button = { dataset: { fb, ...dataset }, disabled: false, ...extra };
    button.closest = () => button;
    fire('click', { target: button });
  }
  function key(code, extra = {}) {
    let prevented = false;
    fire('keydown', {
      code,
      target: { tagName: 'BODY', closest: () => null },
      preventDefault: () => (prevented = true),
      ...extra,
    });
    return prevented;
  }
  return {
    game,
    host,
    seen,
    field,
    doc,
    dialogEl,
    listeners,
    observers,
    click,
    key,
    /** The page drawn again, as the shell's render does. */
    render: () => host.render(),
    /** The markup of a part as it was last repainted, or the whole page's when it has not been. */
    html: id => parts.get(id)?.html ?? markup,
    get markup() {
      return markup;
    },
    /** The mocked clock moves on by `ms`, one tick of the page at a time. */
    tick(ms) {
      for (let i = 0; i < ms / TICK_MS; i++) tc.mock.timers.tick(TICK_MS);
    },
  };
}

const season = (seed = 7) => F.createGame(data, 'Coach', 'standard', seed);
// A season with its game kicked off and the page drawn on it.
function kickedOff(tc, seed = 7, options) {
  const s = season(seed);
  F.match.start(s);
  const page = livePage(tc, s, options);
  page.render();
  return { s, page, m: s.match.m };
}
// Steps the match until `stop(m)` holds, a decision for the Kangs coming first being answered by the staff.
function stepUntil(m, stop, limit = 400) {
  for (let i = 0; i < limit && !m.over && !stop(m); i++) FB.step(m);
  return stop(m);
}

/* ---- before the kickoff ---- */

test('before kickoff the page is the matchup and the plan; a plan chip sets the plan, saves and redraws', t => {
  // Arrange
  const s = season(),
    page = livePage(t, s);
  // Act
  page.render();
  page.click('plan', { group: 'defense', key: 'blitz' });
  // Assert
  assert.match(page.markup, /data-fbg="pregame"/);
  assert.match(page.markup, /data-fb="kickoff"/);
  assert.equal(page.game.live, null, 'no match is on the page');
  assert.equal(s.tactics.defense, 'blitz', 'the plan is the save’s');
  assert.equal(page.seen.saves, 1);
  assert.equal(page.seen.renders, 2);
  assert.ok(page.seen.focused.includes('[data-fb="plan"][data-group="defense"][data-key="blitz"]'));
});

test('a live-only button before kickoff does nothing, and a press outside the page and the dialog is ignored', t => {
  // Arrange
  const s = season(),
    page = livePage(t, s);
  page.render();
  // Act
  page.click('next');
  page.click('watch');
  page.click('nosuchaction');
  page.click('kickoff', {}, { disabled: true });
  page.click('plan', { group: 'offense', key: 'air' }, { inRoot: false });
  page.listeners.get('click')[0]({ target: {} }); // a press on nothing with data-fb
  // Assert
  assert.equal(s.match, null);
  assert.equal(page.seen.saves, 0, 'nothing was saved');
  assert.notEqual(s.tactics?.offense, 'air');
});

test('Kick off starts the game, draws the live page, says the matchup and puts the focus on Watch', async t => {
  // Arrange
  const s = season(),
    page = livePage(t, s);
  page.render();
  // Act
  page.click('kickoff');
  await flush();
  // Assert
  assert.ok(s.match?.m, 'the season layer kicked off');
  assert.match(page.markup, /data-fbg="live"/);
  assert.ok(page.game.live.view, 'the field view is in its slot');
  const { home, away } = s.match.m.teams;
  assert.ok(page.seen.said.at(-1).includes(home.name) && page.seen.said.at(-1).includes(away.name));
  assert.ok(page.seen.focused.includes('[data-fb="watch"]'));
});

test('Kick off waits for its question: a second press meanwhile is ignored, and told no the game stays unplayed', async t => {
  // Arrange
  let answer;
  const asked = new Promise(resolve => (answer = resolve)),
    s = season(),
    page = livePage(t, s, { extra: { confirmKickoff: () => asked } });
  page.render();
  // Act: a second press while the first is asking is ignored; then the coach says no
  page.click('kickoff');
  page.click('kickoff');
  answer(false);
  await flush();
  // Assert
  assert.equal(s.match, null, 'told no: no game');
  assert.equal(page.seen.saves, 0);
});

test('Kick off answered yes after the save was swapped (another season opened meanwhile) kicks nothing off', async t => {
  // Arrange
  let answer;
  const asked = new Promise(resolve => (answer = resolve)),
    s = season(),
    other = season(9);
  let open = s;
  const page = livePage(t, s, { extra: { state: () => open, confirmKickoff: () => asked } });
  page.render();
  // Act
  page.click('kickoff');
  open = other;
  answer(true);
  await flush();
  // Assert
  assert.equal(s.match, null);
  assert.equal(other.match, null);
  assert.equal(page.seen.saves, 0);
});

test('a kickoff the season layer refuses is told to the coach and nothing is saved', async t => {
  // Arrange
  const s = season(),
    page = livePage(t, s, {
      start: () => {
        throw new Error('Read your inbox first.');
      },
    });
  page.render();
  // Act
  page.click('kickoff');
  await flush();
  // Assert
  assert.deepEqual(page.seen.notes, ['Read your inbox first.']);
  assert.equal(page.seen.saves, 0);
});

test('a kickoff settled as a forfeit (no match made) hands the save to forfeited()', async t => {
  // Arrange
  const forfeits = [],
    s = season(),
    page = livePage(t, s, { start: () => {}, extra: { forfeited: x => forfeits.push(x) } });
  page.render();
  // Act
  page.click('kickoff');
  await flush();
  // Assert
  assert.deepEqual(forfeits, [s]);
  assert.equal(page.seen.saves, 1);
  assert.equal(page.game.live, null);
});

test('the last game’s results open again from its kept report, and only before the next kickoff', t => {
  // Arrange: a finished game settled with its report kept on s.lastGame
  const s = season(5);
  F.match.start(s);
  FB.simToEnd(s.match.m);
  const report = resultsReport(s.match.m, s.match.kangs);
  F.match.finish(s);
  const page = livePage(t, s);
  page.render();
  // Act + Assert: no report kept, nothing opens
  page.click('results-open');
  assert.equal(page.seen.shown.length, 0);
  s.lastGame = { ...s.lastGame, report };
  page.click('results-open');
  assert.equal(page.seen.shown.length, 1);
  assert.match(page.seen.shown[0], /class="fbr-graph"/);
});

test('the dialog’s Open results does nothing while a game is on the page', t => {
  // Arrange
  const { page, s } = kickedOff(t, 5);
  s.lastGame = { report: { side: 'home' } };
  // Act
  page.click('results-open');
  // Assert
  assert.equal(page.seen.shown.length, 0);
});

/* ---- one snap at a time ---- */

test('Next play steps the engine one event, saves, and the field draws it; the line under it is told when it resolves', t => {
  // Arrange
  const { page, m } = kickedOff(t);
  const events = m.events.length;
  // Act
  page.click('next');
  // Assert: while drawn the page is a play behind the engine
  assert.equal(m.events.length, events + 1);
  assert.equal(page.seen.saves, 1);
  assert.ok(page.game.live.view.isPlaying(), 'the kickoff is being drawn');
  assert.match(page.html('fbg-transport'), /fbg-transport/);
  page.field.run();
  assert.equal(page.game.live.said, m.events.length - 1, 'the page has told of the play');
  assert.ok(page.seen.said.length >= 1, 'the play was announced');
  assert.match(page.html('fbg-last'), /fbg-last/);
});

test('a second Next play mid-play cuts the first to its end and tells it at once', t => {
  // Arrange
  const { page, m } = kickedOff(t);
  page.click('next');
  // Act
  page.click('next');
  // Assert
  assert.equal(m.events.length, 2);
  assert.equal(page.game.live.said, 0, 'the cut kickoff was told; the next play is being drawn');
  page.field.run();
  assert.equal(page.game.live.said, 1);
});

test('a scoring play is announced with the score', t => {
  // Arrange
  const { page, m } = kickedOff(t, 11);
  // Act: play snaps until one scores
  let scored = null;
  for (let i = 0; i < 300 && !scored && !m.over; i++) {
    if (page.game.live.decision) page.click('choose', { id: 'staff' });
    else page.click('next');
    page.field.run();
    scored = m.events.at(-1).scored ? m.events.at(-1) : null;
  }
  // Assert
  assert.ok(scored, 'a score came');
  assert.ok(
    page.seen.said.some(line => /\d+/.test(line) && line.includes(m.teams.home.name)),
    'the score line names the teams',
  );
});

/* ---- watching ---- */

test('Watch plays on by itself between plays; Pause holds the play where it is; Resume plays on', t => {
  // Arrange
  const { page, m } = kickedOff(t);
  // Act: watch from rest starts a play at once
  page.click('watch');
  const first = m.events.length;
  assert.equal(first, 1);
  assert.equal(page.game.live.watching, true);
  page.field.run();
  page.tick(BETWEEN_MS + TICK_MS);
  // Assert: after the pause between plays, the next one
  assert.equal(m.events.length, 2);
  // Pause while drawn: the view is held
  page.click('watch');
  assert.equal(page.game.live.view.paused, true);
  assert.equal(page.game.live.watching, false);
  page.tick(ASSIST_MS);
  assert.equal(m.events.length, 2, 'nothing plays on while paused');
  assert.ok(page.html('fbg-transport').includes(words['football.ui.resume']));
  // Resume
  page.click('watch');
  assert.equal(page.game.live.view.paused, false);
  page.field.run();
  page.tick(BETWEEN_MS + TICK_MS);
  assert.equal(m.events.length, 3);
});

test('with timing assist on, the page waits longer between watched plays', t => {
  // Arrange
  const { page, m } = kickedOff(t, 7, {
    settings: { reducedMotion: true, timingAssist: true, playbackSpeed: 1 },
  });
  page.click('watch');
  page.field.run();
  // Act + Assert
  page.tick(BETWEEN_MS + TICK_MS);
  assert.equal(m.events.length, 1, 'the short pause is not enough with timing assist');
  page.tick(ASSIST_MS);
  assert.equal(m.events.length, 2);
});

test('at 4x the page waits a quarter as long between watched plays', t => {
  // Arrange
  const { page, m } = kickedOff(t);
  page.click('speed', { speed: '4' });
  page.click('watch');
  page.field.run();
  // Act
  page.tick(TICK_MS);
  // Assert
  assert.equal(m.events.length, 2, 'one tick of the clock is past 350 ms / 4');
});

test('the watched game does not play on while a dialog is open or the coach is on another page', t => {
  // Arrange
  const { page, m } = kickedOff(t);
  page.click('watch');
  page.field.run();
  // Act: a dialog over the page
  page.dialogEl.open = true;
  page.tick(ASSIST_MS);
  // Assert
  assert.equal(m.events.length, 1);
  page.dialogEl.open = false;
  // the coach goes to another page: mount finds no field slot and stops watching
  const { host, game } = page;
  host.root().draw('<section data-fbg="pregame"></section>');
  game.mount();
  assert.equal(page.game.live.watching, false);
  page.tick(ASSIST_MS);
  assert.equal(m.events.length, 1);
});

test('key moments: the quiet plays are passed over and the next one worth seeing is drawn', t => {
  // Arrange: past the kickoff, with no decision waiting
  const { page, m } = kickedOff(t, 9);
  page.click('next');
  page.field.run();
  for (let i = 0; i < 20 && page.game.live.decision; i++) page.click('choose', { id: 'staff' });
  const before = m.events.length;
  // Act
  page.click('key');
  page.click('watch');
  // Assert: a highlight is being drawn, the quiet plays before it already told
  assert.equal(page.game.live.keyMoments, true);
  assert.match(page.html('fbg-transport'), /data-fb="key" aria-pressed="true"/);
  assert.ok(m.events.length > before, 'the game moved on');
  const drawn = page.game.live.view.event;
  assert.equal(drawn.n, m.events.at(-1).n, 'the play drawn is the last one played');
  assert.equal(page.game.live.said, drawn.n - 1, 'everything before it is told');
  page.field.run();
  assert.equal(page.game.live.said, drawn.n);
});

test('key moments watched on by the page’s clock stop for the coach’s next decision', t => {
  // Arrange: a decision due for the Kangs before any highlight can come
  const { page, m } = kickedOff(t, 9);
  page.click('next');
  page.field.run();
  // Act: K by key, then watch
  page.key('KeyK');
  page.click('watch');
  for (let i = 0; i < 80 && !page.game.live.decision && !m.over; i++) {
    page.field.run();
    page.tick(BETWEEN_MS + TICK_MS);
  }
  // Assert
  assert.equal(m.over, false, 'the game is still on');
  assert.ok(page.game.live.decision, 'it stopped for the coach');
  assert.equal(page.game.live.watching, false, 'and stopped watching');
});

/* ---- the coach's decisions ---- */

// Plays the page to the next decision for the Kangs (the D key), returning it.
function toDecision(page, kind, limit = 60) {
  for (let i = 0; i < limit; i++) {
    const d = page.game.live.decision;
    if (d && (!kind || d.kind === kind)) return d;
    if (d) page.click('choose', { id: 'staff' });
    else page.click('decision');
    page.field.run();
    if (page.game.live.m.over) return null;
  }
  return null;
}

test('Next decision sims to the coach’s next call and asks it: the question takes the focus and is said', async t => {
  // Arrange
  const { page } = kickedOff(t, 3);
  // Act
  page.click('decision');
  await flush();
  // Assert
  const d = page.game.live.decision;
  assert.ok(d, 'a decision is asked');
  assert.match(page.html('fbg-calls'), new RegExp(`data-kind="${d.kind}"`));
  assert.ok(page.seen.focused.includes('#fbg-dq'));
  assert.ok(
    page.seen.said.some(line => line.endsWith('the fbg-dq part')),
    'the question is said',
  );
  // while it is asked nothing plays on
  const n = page.game.live.m.events.length;
  page.click('next');
  page.click('watch');
  page.click('timeout');
  page.click('decision');
  assert.equal(page.game.live.m.events.length, n);
});

test('a defensive call is made for the drive and stands: the game does not snap until the coach plays on', t => {
  // Arrange
  const { page, m, s } = kickedOff(t, 3);
  const d = toDecision(page, 'defense');
  assert.ok(d, 'the opponent’s drive asks for a defensive call');
  const n = m.events.length;
  // Act
  page.click('choose', { id: 'blitz' });
  // Assert
  assert.equal(page.game.live.decision, null);
  assert.equal(m.tactics[page.game.live.side].defense, 'blitz');
  assert.equal(m.events.length, n, 'no snap yet');
  assert.ok(s.match.answered.includes(d.key), 'the answer is kept in the save');
  assert.ok(page.seen.said.some(line => /Blitz/i.test(line)));
});

test('a fourth-down call is played at once; an option on offer by number key, an unavailable one refused', async t => {
  // Arrange
  const { page, m } = kickedOff(t, 3);
  const d = toDecision(page, 'fourth', 200);
  assert.ok(d, 'a fourth down comes');
  const weighed = page.game.live.weighed.get(d.key);
  const refused = weighed.options.find(o => o.available === false);
  const n = m.events.length;
  assert.ok(refused, 'an option this fourth down cannot take');
  // Act: a refused option does nothing; an unknown id does nothing
  page.click('choose', { id: refused.id });
  page.click('choose', { id: 'nonsense' });
  assert.equal(page.game.live.decision, d);
  // the first option by its number key
  const first = weighed.options.findIndex(o => o.available) + 1;
  page.key(`Digit${first}`);
  // Assert: the call was made and the snap played
  assert.equal(page.game.live.decision === d, false);
  assert.ok(m.events.length > n, 'the fourth-down snap was played');
});

test('the try after a touchdown is asked; Go for two is set for that snap only, then the standing try is back', t => {
  // Arrange
  const { page, m } = kickedOff(t, 11);
  const d = toDecision(page, 'try', 400);
  assert.ok(d, 'the Kangs score in this game');
  const side = page.game.live.side,
    standing = m.tactics[side].try;
  // Act
  page.click('choose', { id: 'two' });
  page.field.run();
  // Assert
  assert.equal(m.events.at(-1).kind, 'two', 'the two-point play was snapped');
  assert.equal(m.tactics[side].try, standing, 'the standing try is put back after it');
});

test('the staff can be left a decision: the team’s own policy plays it', t => {
  // Arrange
  const { page } = kickedOff(t, 3);
  const d = toDecision(page, 'defense');
  // Act
  page.click('choose', { id: 'staff' });
  // Assert
  assert.equal(page.game.live.decision, null);
  assert.ok(page.game.live.answered.has(d.key));
  assert.ok(page.seen.said.at(-1).length > 0);
});

test('an answered decision is not asked again when the save is opened again', t => {
  // Arrange: a save whose decision was answered before
  const s = season(3);
  F.match.start(s);
  const m = s.match.m,
    side = s.match.kangs;
  stepUntil(m, x => !!decisionAt(x, side));
  const d = decisionAt(m, side);
  s.match.answered = [d.key, 42];
  // Act
  const page = livePage(t, s);
  page.render();
  // Assert
  assert.equal(page.game.live.decision, null, 'the answered one is not asked');
  assert.deepEqual([...page.game.live.answered], [d.key], 'what is not a key is dropped');
});

/* ---- the calls, the timeout, the speed and the panels ---- */

test('the coach’s calls: a play for the next snap, the staff’s choice back, a tempo', t => {
  // Arrange
  const { page, m } = kickedOff(t, 3);
  const side = page.game.live.side;
  // Act
  page.click('tactic', { group: 'call', key: 'deepPass' });
  // Assert
  assert.equal(m.tactics[side].call, 'deepPass');
  page.click('tactic', { group: 'call', key: '' });
  assert.equal(m.tactics[side].call, null, 'the staff call it again');
  page.click('tactic', { group: 'tempo', key: 'hurry' });
  assert.equal(m.tactics[side].tempo, 'hurry');
  assert.ok(page.seen.saves >= 3);
  assert.match(page.html('fbg-calls'), /fbg-calls/);
});

test('a timeout is called only while the clock runs and one is left: the clock stops and the timeout is drawn', t => {
  // Arrange
  const { page, m } = kickedOff(t, 3);
  const side = page.game.live.side;
  // the clock is stopped at the kickoff: refused
  page.click('timeout');
  assert.equal(m.timeouts[side], FB.RULES.timeouts);
  // Act: play until the clock runs with no decision waiting
  for (let i = 0; i < 200 && !(m.clock.running && !page.game.live.decision); i++) {
    if (page.game.live.decision) page.click('choose', { id: 'staff' });
    else page.click('next');
    page.field.run();
  }
  assert.ok(m.clock.running);
  page.key('KeyT');
  // Assert
  assert.equal(m.timeouts[side], FB.RULES.timeouts - 1);
  assert.equal(m.events.at(-1).kind, 'timeout');
  assert.equal(m.clock.running, false);
});

test('the speed buttons and the speed key: 1x, 2x, 4x round again; a speed not on offer is ignored', t => {
  // Arrange
  const { page } = kickedOff(t);
  // Act + Assert
  page.click('speed', { speed: '4' });
  assert.equal(page.game.live.speed, 4);
  page.click('speed', { speed: '3' });
  assert.equal(page.game.live.speed, 4, 'not a speed on offer');
  page.key('KeyS');
  assert.equal(page.game.live.speed, 1);
  page.key('KeyS');
  assert.equal(page.game.live.speed, 2);
  assert.match(page.html('fbg-transport'), /data-speed="2" aria-pressed="true"/);
});

test('the panels: the box score, Why that play from a line, and back to the play-by-play; an unknown tab is ignored', t => {
  // Arrange
  const { page, m } = kickedOff(t, 3);
  for (let i = 0; i < 6; i++) {
    if (page.game.live.decision) page.click('choose', { id: 'staff' });
    else page.click('next');
    page.field.run();
  }
  const withChance = m.events.find(e => e.chance);
  // Act + Assert
  page.click('tab', { tab: 'box' });
  assert.equal(page.game.live.tab, 'box');
  assert.match(page.html('fbg-panels'), /fbg-compare/);
  page.click('why', { n: String(withChance.n) });
  assert.equal(page.game.live.tab, 'why');
  assert.equal(page.game.live.whyN, withChance.n);
  assert.match(page.html('fbg-panels'), /fbg-why/);
  page.click('tab', { tab: 'nope' });
  assert.equal(page.game.live.tab, 'why');
  page.click('tab', { tab: 'feed' });
  assert.match(page.html('fbg-panels'), /fbg-feed/);
});

test('the open panel is repainted in place as plays are told, and only when it changed', t => {
  // Arrange
  const { page } = kickedOff(t, 3);
  const panel = page.host.root().querySelector('#fbg-panel');
  // Act
  page.click('next');
  page.field.run();
  const first = panel.innerHTML;
  page.game.mount(); // a mount with nothing new repaints nothing
  // Assert
  assert.match(first, /fbg-feed/);
  assert.equal(panel.innerHTML, first);
});

test('a part repainted under the focus gives it back to the same control', t => {
  // Arrange: the focus is on the 2x button inside the transport
  const { page } = kickedOff(t);
  page.doc.activeElement = { within: 'fbg-transport', dataset: { fb: 'speed', speed: '2' } };
  // Act
  page.click('speed', { speed: '2' });
  // Assert
  assert.ok(page.seen.focused.includes('[data-fb="speed"][data-speed="2"]'));
});

test('Next play pressed while the last play is drawn and leaves a decision asks it instead of snapping', t => {
  // Arrange: play snaps until one leaves the Kangs a decision, pressing Next again before it is drawn
  const { page, m } = kickedOff(t, 3);
  const side = page.game.live.side;
  let asked = null,
    before = 0;
  for (let i = 0; i < 200 && !asked && !m.over; i++) {
    if (page.game.live.decision) page.click('choose', { id: 'staff' });
    page.field.run();
    page.click('next');
    const due = decisionAt(m, side);
    if (due && !page.game.live.answered.has(due.key)) {
      before = m.events.length;
      // Act
      page.click('next');
      asked = page.game.live.decision;
    }
  }
  // Assert
  assert.ok(asked, 'a decision came due');
  assert.equal(m.events.length, before, 'no snap was played');
  assert.match(page.html('fbg-calls'), /fbg-decision/);
});

/* ---- the keys ---- */

test('the shortcut keys: Space and the play key watch, N and the right arrow play the next snap, D the next decision', t => {
  // Arrange
  const { page, m } = kickedOff(t, 3);
  // Act + Assert
  assert.equal(page.key('KeyN'), true, 'the key is taken');
  assert.equal(m.events.length, 1);
  page.field.run();
  page.key('ArrowRight');
  assert.equal(m.events.length, 2);
  page.field.run();
  page.key('KeyX');
  assert.equal(m.events.length, 3);
  page.field.run();
  page.key('Space');
  assert.equal(page.game.live.watching, true);
  page.key('KeyP');
  assert.equal(page.game.live.watching, false);
  page.key('KeyD');
  assert.ok(page.game.live.decision, 'the next decision is asked');
});

test('keys are left alone with a modifier, held down, while typing, on a button (Space), or with a dialog open', t => {
  // Arrange
  const { page, m } = kickedOff(t, 3);
  // Act + Assert
  assert.equal(page.key('KeyN', { ctrlKey: true }), false);
  assert.equal(page.key('KeyN', { repeat: true }), false);
  assert.equal(page.key('KeyN', { target: { tagName: 'INPUT' } }), false);
  assert.equal(page.key('KeyN', { target: { tagName: 'DIV', isContentEditable: true } }), false);
  assert.equal(page.key('Space', { target: { tagName: 'BUTTON', closest: () => ({}) } }), false);
  assert.equal(page.key('KeyQ'), false, 'a key the page does not use');
  page.dialogEl.open = true;
  assert.equal(page.key('KeyN'), false);
  page.dialogEl.open = false;
  assert.equal(m.events.length, 0);
});

/* ---- to the final whistle ---- */

test('Sim to final asks first: told no, the game stays where it is', async t => {
  // Arrange
  const { page, m } = kickedOff(t, 3, { confirm: false });
  // Act
  page.key('KeyF');
  await flush();
  // Assert
  assert.equal(page.seen.asked.length, 2, 'the question and its options');
  assert.equal(m.over, false);
});

test('Sim to final plays the game out, settles it, opens the results and, closed, goes back to the page before kickoff', async t => {
  // Arrange
  const closed = [];
  const { page, m, s } = kickedOff(t, 3, {
    finish: x => finishWithReport(x, F.match.finish),
    extra: { resultClosed: x => closed.push(x) },
  });
  page.click('next');
  // Act
  page.click('final');
  await flush();
  // Assert: the game is over and settled, its results are open
  assert.equal(m.over, true);
  assert.equal(s.match, null, 'the season layer settled it');
  assert.equal(page.seen.shown.length, 1);
  assert.match(page.seen.shown[0], /class="fbr/);
  assert.equal(page.game.live.closing, true);
  // the controls are at rest under the result: nothing plays
  page.click('next');
  page.click('watch');
  page.key('KeyN');
  // a mount while the result is open keeps the finished match on the page
  page.game.mount();
  assert.equal(page.game.live?.m, m);
  // Act: the coach closes the results
  page.click('results-close', {}, { inDialog: true, inRoot: false });
  // Assert
  assert.equal(page.dialogEl.open, false);
  assert.equal(page.game.live, null);
  assert.match(page.markup, /data-fbg="pregame"/);
  assert.deepEqual(closed, [s]);
  // and its report opens again from the save
  page.click('results-open');
  assert.equal(page.seen.shown.length, 2);
});

test('a game the season layer cannot settle still shows its results, the refusal told', async t => {
  // Arrange
  const { page, m } = kickedOff(t, 3, {
    finish: () => {
      throw new Error('The season could not be saved.');
    },
  });
  // Act
  page.click('final');
  await flush();
  // Assert
  assert.equal(m.over, true);
  assert.deepEqual(page.seen.notes, ['The season could not be saved.']);
  assert.equal(page.seen.shown.length, 1);
});

test('a game that ended while the coach was away opens its result when the page is drawn again', t => {
  // Arrange: the match is over in the save, the page drawn on it for the first time
  const s = season(5);
  F.match.start(s);
  FB.simToEnd(s.match.m);
  const page = livePage(t, s);
  // Act
  page.render();
  // Assert
  assert.equal(page.seen.shown.length, 1, 'the results opened');
  assert.equal(s.match, null);
});

test('dispose takes the page’s listeners and its watch off, and the field view with them', t => {
  // Arrange
  const { page } = kickedOff(t);
  // Act
  page.game.dispose();
  // Assert
  assert.equal(page.listeners.get('click').length, 0);
  assert.equal(page.listeners.get('keydown').length, 0);
  assert.equal(page.observers[0].on, false);
  assert.equal(page.game.live, null);
});

test('in node with no document the page draws and mounts without listeners or a field view', () => {
  // Arrange
  const s = season(3);
  F.match.start(s);
  const game = createFootballGame({
    state: () => s,
    root: () => ({ querySelector: () => null }),
    t,
    up,
    number,
    keys: () => DEFAULT_KEYS,
    game: x => nextGameOf(x, F.match.team(x)),
    plan: planOf,
  });
  // Act
  const html = game.page();
  game.mount();
  // Assert
  assert.match(html, /data-fbg="live"/);
  assert.equal(game.live.view, null);
  assert.equal(game.live.watching, false);
  game.dispose();
});

/* ---- the page's edges ---- */

test('the page before kickoff passes on the host’s optional lines: why it is blocked, a notice, the last game, the end', t => {
  // Arrange
  const s = season(),
    page = livePage(t, s, {
      extra: {
        blocked: () => 'Read your inbox first.',
        notice: () => 'Only 9 may play.',
        last: () => ({ label: 'Last game', text: 'Final: Kangs 21, Bothell 14', results: false }),
        over: () => null,
      },
    });
  // Act
  page.render();
  // Assert
  assert.match(page.markup, /data-fb="kickoff" disabled/);
  assert.match(page.markup, /Read your inbox first\./);
  assert.match(page.markup, /Only 9 may play\./);
  assert.match(page.markup, /Final: Kangs 21, Bothell 14/);
});

test('a live match with no game on the schedule to read: no meta line and no records on the bug', t => {
  // Arrange
  const s = season(3);
  F.match.start(s);
  const page = livePage(t, s, { extra: { game: () => null } });
  // Act
  page.render();
  // Assert
  assert.equal(page.game.live.meta, '');
  assert.deepEqual(page.game.live.records, {});
  assert.doesNotMatch(page.markup, /fbg-rec/);
});

test('Why that play before any play had a chance shows its empty state', t => {
  // Arrange
  const { page } = kickedOff(t, 3);
  // Act
  page.click('tab', { tab: 'why' });
  // Assert
  assert.match(page.html('fbg-panels'), /class="fbg-empty"/);
  assert.ok(page.html('fbg-panels').includes(words['football.ui.why.none']));
});

test('the focus inside the open panel is given back after its body is repainted; one with no control is not', t => {
  // Arrange
  const { page } = kickedOff(t, 3);
  page.doc.activeElement = { within: 'fbg-panel', dataset: { fb: 'why', n: '0' } };
  // Act
  page.click('next');
  page.field.run();
  // Assert
  assert.ok(page.seen.focused.includes('[data-fb="why"][data-n="0"]'));
  // a focus on something that is not one of the page's controls is left where it is
  const before = page.seen.focused.length;
  page.doc.activeElement = { within: 'fbg-transport', dataset: {} };
  page.click('speed', { speed: '2' });
  assert.equal(page.seen.focused.length, before);
});

test('with the coach on another page nothing is repainted, and a second mount leaves the field where it is', t => {
  // Arrange
  const { page } = kickedOff(t, 3);
  const view = page.game.live.view,
    el = view.el;
  // Act: mounted again on the same page
  page.game.mount();
  // Assert
  assert.equal(page.game.live.view, view, 'the same view');
  assert.equal(el.parentElement, page.host.root().querySelector('#fbg-field'));
  // the page is swapped for another: the parts are gone, a press repaints nothing and throws nothing
  page.host.root().draw('<section data-fbg="other"></section>');
  assert.doesNotThrow(() => page.click('speed', { speed: '4' }));
  assert.equal(page.game.live.speed, 4);
  assert.doesNotThrow(() => page.click('tab', { tab: 'box' }));
});

test('a playback speed missing from the settings counts as 1x', t => {
  // Arrange
  const { page } = kickedOff(t, 3, { settings: { reducedMotion: false } });
  // Act
  page.click('speed', { speed: '2' });
  // Assert
  assert.equal(page.game.live.view.speed, 2);
});

test('a choice pressed with no decision asked does nothing', t => {
  // Arrange
  const { page, m } = kickedOff(t, 3);
  // Act
  page.click('choose', { id: 'blitz' });
  // Assert
  assert.equal(m.events.length, 0);
  assert.notEqual(m.tactics[page.game.live.side].defense, 'blitz');
});

test('Next decision past exactly one play says one play was simmed', t => {
  // Arrange: the Kangs’ third and 25 at midfield: one play, then their fourth down
  const s = season(3);
  F.match.start(s);
  const m = s.match.m,
    side = s.match.kangs;
  FB.step(m); // the kickoff
  FB.placeBall(m, { side, yardLine: 50, down: 3, toGo: 25 });
  const page = livePage(t, s);
  page.render();
  const before = m.events.length;
  // Act
  page.click('decision');
  // Assert
  assert.equal(m.events.length, before + 1);
  assert.equal(page.game.live.decision?.kind, 'fourth');
  assert.ok(page.seen.said.some(line => line.startsWith(words['football.ui.say.simmedOne'])));
});

test('key moments while watching: the page’s clock draws the next highlight by itself', t => {
  // Arrange
  const { page, m } = kickedOff(t, 9);
  page.click('next');
  page.field.run();
  for (let i = 0; i < 20 && page.game.live.decision; i++) page.click('choose', { id: 'staff' });
  page.click('key');
  page.click('watch');
  page.field.run();
  const before = m.events.length;
  // Act
  for (let i = 0; i < 20 && m.events.length === before && !page.game.live.decision; i++) {
    page.tick(BETWEEN_MS + TICK_MS);
    page.field.run();
  }
  // Assert
  assert.ok(m.events.length > before, 'the clock moved the game on');
});

test('Sim to final pressed twice: the second answer finds the game already settled and does nothing more', async t => {
  // Arrange
  const { page, m, s } = kickedOff(t, 3);
  // Act
  page.click('final');
  page.click('final');
  await flush();
  // Assert
  assert.equal(m.over, true);
  assert.equal(s.match, null);
  assert.equal(page.seen.shown.length, 1, 'one results dialog');
  page.click('final'); // over: not asked again
  await flush();
  assert.equal(page.seen.asked.length, 4);
});

test('the whistle at the half: the last play’s next snap is taken off before the field draws the break', t => {
  // Arrange: the match a few plays from the end of the second quarter
  const s = season(3);
  F.match.start(s);
  const m = s.match.m;
  stepUntil(m, x => x.clock.period === 2 && x.clock.sec <= 40 && x.phase === 'scrimmage');
  const page = livePage(t, s);
  page.render();
  // Act: play on, the staff answering, until the half is drawn
  let half = null;
  for (let i = 0; i < 60 && !half; i++) {
    if (page.game.live.decision) page.click('choose', { id: 'staff' });
    else page.click('next');
    page.field.run();
    half = m.events.find(e => e.kind === 'period' && e.period === 'half');
  }
  // Assert
  assert.ok(half, 'the half came');
  const before = m.events[half.n - 1];
  assert.equal(before.next, undefined, 'no snap follows the last play of the half');
  assert.equal(page.game.live.said, m.events.length - 1, 'the page has told of the whistle');
});
