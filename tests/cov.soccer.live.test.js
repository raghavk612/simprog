// The live soccer page's controller (src/sports/soccer/ui/live.js) on a stand-in page in node: the coach's buttons and
// keys, the match the field view draws event by event, the parts repainted by their ids, the sideline, the bench and
// the final whistle with its results dialog. The page has just enough of a DOM for the controller (a document that
// holds listeners, a root that finds the page's parts by the markup last drawn) and for the 2D field view (elements,
// frames run when the test says). setInterval is node:test's mock, so the watched clock runs only when ticked.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as SC from '../src/sports/soccer/engine.js';
import * as K from '../src/sports/soccer/season.js';
import { createSoccerGame } from '../src/sports/soccer/ui/live.js';
import { nextGameOf, planOf, setPlanOf, elevenOf } from '../src/sports/soccer/ui/adapters.js';

const data = JSON.parse(fs.readFileSync(new URL('./fixtures/soccer.json', import.meta.url), 'utf8'));
const t = (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key);
const FRAME_S = 0.05;
const TICK_MS = 100;
const KEYS = Object.freeze({ playPause: 'KeyP', nextPlay: 'KeyX', speed: 'KeyS' });

/* ---- a page for the field view: elements that hold children, frames run by the test ---- */

function fieldPage() {
  let frames = [],
    nextId = 1,
    now = 1000;
  const doc = { hidden: false, addEventListener() {}, removeEventListener() {} };
  const classList = { contains: () => false, add() {}, remove() {}, toggle() {} };
  const element = tag => {
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      ownerDocument: doc,
      parentNode: null,
      childNodes: [],
      className: '',
      classList,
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
        return 900;
      },
      get clientHeight() {
        return 0;
      },
      get parentElement() {
        return el.parentNode;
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
    matchMedia: () => ({ matches: false }),
    addEventListener() {},
    removeEventListener() {},
  };
  doc.createElement = element;
  doc.createTextNode = text => ({ nodeType: 3, textContent: String(text), parentNode: null });
  doc.documentElement = element('html');
  doc.body = element('body');
  return {
    element,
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

/* ---- the app's page around the controller ---- */

/**
 * A soccer page on `state`: the global document the controller listens on, the root it draws into (its parts found
 * in the markup last drawn), the dialog, and a host that records what it was asked to do.
 */
function stage(state, overrides = {}) {
  const calls = [],
    said = [],
    notes = [],
    focused = [],
    painted = new Map(),
    field = fieldPage(),
    slot = field.element('div');
  let markup = '',
    settings = { reducedMotion: true, timingAssist: false, playbackSpeed: 1 };
  const part = id => ({
    id,
    scrollTop: 0,
    // a control the test has put the focus on says which part it is in
    contains: el => el?.within === id,
    // a repainted part is no control itself; a control asked for inside it is there
    matches: () => false,
    querySelector: selector => ({ focus: () => focused.push(selector) }),
    focus() {
      focused.push(`#${id}`);
    },
    set outerHTML(html) {
      painted.set(id, html);
    },
    set innerHTML(html) {
      painted.set(`${id}:inner`, html);
    },
  });
  const parts = new Map();
  const root = {
    contains: el => !!el?.inRoot,
    querySelector(selector) {
      if (selector === '#scg-field') return markup.includes('id="scg-field"') ? slot : null;
      if (selector === '[data-scg="live"]') return markup.includes('data-scg="live"') ? {} : null;
      const id = /^#([\w-]+)$/.exec(selector)?.[1];
      if (id) {
        const drawn = [markup, ...painted.values()].some(html => html.includes(`id="${id}"`));
        if (!drawn) return null;
        if (!parts.has(id)) parts.set(id, part(id));
        return parts.get(id);
      }
      return { focus: () => focused.push(selector) };
    },
  };
  const closers = [];
  const dialog = {
    open: false,
    html: '',
    contains: el => !!el?.inDialog,
    addEventListener(type, fn) {
      if (type === 'close') closers.push(fn);
    },
  };
  const listeners = {};
  const doc = {
    activeElement: null,
    addEventListener(type, fn) {
      (listeners[type] ??= []).push(fn);
    },
    removeEventListener(type, fn) {
      listeners[type] = (listeners[type] ?? []).filter(f => f !== fn);
    },
    querySelector: selector => (selector === 'dialog[open]' && dialog.open ? dialog : null),
  };
  const observers = [];
  globalThis.document = doc;
  globalThis.MutationObserver = class {
    constructor(fn) {
      this.fn = fn;
      this.on = false;
      observers.push(this);
    }
    observe() {
      this.on = true;
    }
    disconnect() {
      this.on = false;
    }
  };
  const host = {
    state: () => state,
    save: () => calls.push('save'),
    render: () => {
      calls.push('render');
      markup = game.page();
    },
    root: () => root,
    match: { start: s => K.match.start(s), finish: s => K.match.finish(s) },
    t,
    up: s => String(s).toUpperCase(),
    number: (v, d = 0) => Number(v).toFixed(d),
    dialog: {
      el: dialog,
      show(html) {
        dialog.open = true;
        dialog.html = html;
        calls.push('dialog');
      },
      close() {
        dialog.open = false;
        for (const fn of closers.splice(0)) fn();
      },
    },
    confirm: async () => true,
    announce: text => said.push(text),
    notify: text => notes.push(text),
    settings: () => settings,
    keys: () => KEYS,
    game: s => nextGameOf(s, K.match.team(s)),
    plan: planOf,
    setPlan: setPlanOf,
    eleven: elevenOf,
    ...overrides,
  };
  const game = createSoccerGame(host);
  const button = (sc, data = {}, where = { inRoot: true }) => ({
    ...where,
    disabled: false,
    dataset: { sc, ...data },
    closest() {
      return this;
    },
  });
  return {
    game,
    host,
    calls,
    said,
    notes,
    focused,
    painted,
    dialog,
    listeners,
    observers,
    field,
    slot,
    /** Draws the page as the shell would, and puts the pitch back in its slot. */
    draw() {
      markup = game.page();
      game.mount();
      return markup;
    },
    get markup() {
      return markup;
    },
    set settings(value) {
      settings = value;
    },
    button,
    click(sc, data, where) {
      const target = button(sc, data, where);
      for (const fn of listeners.click ?? []) fn({ target });
      return target;
    },
    key(code, extra = {}) {
      const event = { code, target: { tagName: 'BODY', closest: () => null }, prevented: false, ...extra };
      event.preventDefault = () => (event.prevented = true);
      for (const fn of listeners.keydown ?? []) fn(event);
      return event;
    },
    /** The field view draws what it was asked to, to its end. */
    settle() {
      field.run();
    },
    done() {
      game.dispose();
      delete globalThis.document;
      delete globalThis.MutationObserver;
    },
  };
}

const season = (seed = 7) => K.createGame(data, 'Coach', 'standard', seed);
const live = () => {
  const s = season();
  K.match.start(s);
  return s;
};
const flush = () => new Promise(resolve => setImmediate(resolve));

test('before the kick-off: the pre-game page, a plan choice saved and redrawn, and Kick off starts the match', async () => {
  // Arrange
  const s = season(),
    page = stage(s);
  try {
    // Act: the page before kick-off, then a choice of the standing plan
    const before = page.draw();
    page.click('plan', { group: 'pressing', key: 'high' });
    // Assert
    assert.doesNotMatch(before, /data-scg="live"/);
    assert.match(before, /data-sc="kickoff"/);
    assert.equal(s.tactics.pressing, 'high', 'the plan is the save’s');
    assert.deepEqual(page.calls.slice(0, 2), ['save', 'render']);
    assert.ok(page.focused.some(f => f.includes('data-group="pressing"') && f.includes('data-key="high"')));
    assert.equal(page.game.live, null);

    // Act: Kick off
    page.click('kickoff');
    await flush();
    // Assert
    assert.ok(s.match, 'the match is in the save');
    assert.equal(page.game.live?.m, s.match.m);
    assert.match(page.markup, /data-scg="live"/);
    assert.ok(
      page.said.some(x => x.startsWith('soccer.ui.live.title')),
      'the match is announced',
    );
    assert.ok(page.focused.includes('[data-sc="watch"]'), 'the focus goes to Watch');
    assert.equal(s.match.m.tactics[s.match.kangs].pressing, 'high', 'the match starts on the plan');
  } finally {
    page.done();
  }
});

test('Kick off asked twice at once starts one match; told no, or refused by the season, it starts none', async () => {
  // Arrange: a question that waits for its answer
  const s = season();
  let answer;
  const page = stage(s, { confirmKickoff: () => new Promise(resolve => (answer = resolve)) });
  try {
    page.draw();
    // Act: two presses while the question is open, then "no"
    page.click('kickoff');
    page.click('kickoff');
    answer(false);
    await flush();
    // Assert
    assert.equal(s.match, null, 'told no: no match');
    assert.ok(!page.calls.includes('save'));
  } finally {
    page.done();
  }

  // Arrange: the season refuses the kick-off (the inbox waits)
  const blocked = season(),
    refused = stage(blocked, {
      match: {
        start: () => {
          throw new Error('soccer: the inbox waits');
        },
        finish: () => {},
      },
    });
  try {
    refused.draw();
    // Act
    refused.click('kickoff');
    await flush();
    // Assert
    assert.deepEqual(refused.notes, ['soccer: the inbox waits']);
    assert.equal(blocked.match, null);
  } finally {
    refused.done();
  }
});

test('Kick off with fewer than seven who may play is a forfeit: no match on the page, and the app is told', async () => {
  // Arrange: all but six of the squad hurt
  const s = season(),
    forfeits = [];
  s.players.slice(6).forEach(p => (p.injury = 3));
  const page = stage(s, { forfeited: x => forfeits.push(x) });
  try {
    page.draw();
    // Act
    page.click('kickoff');
    await flush();
    // Assert
    assert.equal(s.match, null);
    assert.deepEqual(forfeits, [s], 'the season layer settled it without a match');
    assert.equal(page.game.live, null);
    assert.ok(s.lastGame?.forfeit, 'the forfeit is the last game');
  } finally {
    page.done();
  }
});

test('Next play draws one event: the engine steps once, the save is written, and the page tells it once it resolves', () => {
  // Arrange
  const s = live(),
    page = stage(s);
  try {
    const html = page.draw(),
      m = s.match.m,
      before = m.events.length;
    // Assert: the live page, and the pitch in its slot
    assert.match(html, /data-scg="live"/);
    assert.ok(page.game.live.view, 'the field view is made');
    assert.equal(page.game.live.view.el.parentNode, page.slot);
    // Act
    page.click('next');
    // Assert: stepped and saved, drawn but not yet told
    assert.equal(m.events.length, before + 1);
    assert.ok(page.calls.includes('save'));
    assert.ok(page.painted.has('scg-transport'), 'the transport is repainted as it plays');
    // Act: the view draws the event to its end
    page.settle();
    // Assert: told once it resolved, every told part repainted
    assert.equal(page.game.live.said, m.events.length - 1);
    assert.ok(page.said.length >= 1);
    for (const id of ['scg-bug', 'scg-momentum', 'scg-last']) assert.ok(page.painted.has(id), id);
    assert.ok(page.painted.has('scg-panel:inner'), 'the open panel’s body is replaced inside it');
  } finally {
    page.done();
  }
});

test('a goal is announced with the score; Next play pressed mid-play cuts the play short and tells it at once', () => {
  // Arrange
  const s = live(),
    page = stage(s),
    m = s.match.m;
  try {
    page.draw();
    // Act: play until a goal has been told
    let guard = 0;
    while (!m.over && !page.said.some(x => x.includes('soccer.ui.say.score')) && guard++ < 600) {
      page.click('next');
      page.settle();
    }
    // Assert
    assert.ok(
      page.said.some(x => x.includes('soccer.ui.say.score')),
      'a goal tells the score',
    );

    // Arrange: a fresh event on the way, with motion so it takes time
    page.settings = { reducedMotion: false, timingAssist: false, playbackSpeed: 1 };
    assert.equal(m.over, false, 'the match goes on after the goal');
    page.click('next');
    page.field.run(0.05);
    // Act: Next pressed while it is drawn
    page.click('next');
    // Assert: the first was told when it was cut, the second is on its way
    assert.equal(page.game.live.said, m.events.length - 2);
    page.settle();
    assert.equal(page.game.live.said, m.events.length - 1);
  } finally {
    page.done();
  }
});

test('Watch plays on by the clock: each tick waits the gap between events, a pause holds it, a dialog stops it', () => {
  // Arrange
  mock.timers.enable({ apis: ['setInterval'] });
  const s = live(),
    page = stage(s),
    m = s.match.m;
  try {
    page.draw();
    // Act: Watch
    page.click('watch');
    const after = m.events.length;
    page.settle();
    // Assert: watching started a play
    assert.equal(page.game.live.watching, true);
    assert.ok(after >= 1);
    // Act: the clock ticks past the gap between two events at 1x
    mock.timers.tick(TICK_MS * 5);
    // Assert: the next one was played
    assert.ok(m.events.length > after, 'the clock played on');

    // Act: a dialog over the page holds the clock
    page.settle();
    page.dialog.open = true;
    const held = m.events.length;
    mock.timers.tick(TICK_MS * 10);
    // Assert
    assert.equal(m.events.length, held, 'nothing plays under a dialog');
    page.dialog.open = false;

    // Act: Watch again pauses
    page.click('watch');
    mock.timers.tick(TICK_MS * 10);
    // Assert
    assert.equal(page.game.live.watching, false);
    assert.equal(m.events.length, held, 'paused: nothing plays');

    // Act: timing assist waits longer
    page.settings = { reducedMotion: true, timingAssist: true, playbackSpeed: 1 };
    page.click('watch');
    page.settle();
    const assisted = m.events.length;
    mock.timers.tick(TICK_MS * 5);
    // Assert
    assert.equal(m.events.length, assisted, 'timing assist: half a second is too soon');
    mock.timers.tick(TICK_MS * 25);
    assert.ok(m.events.length > assisted, 'timing assist plays on after its wait');
  } finally {
    page.done();
    mock.timers.reset();
  }
});

test('key moments and Next chance pass over the quiet events: the event drawn is one they pick', () => {
  // Arrange
  const s = live(),
    page = stage(s),
    m = s.match.m;
  page.settings = { reducedMotion: false, timingAssist: false, playbackSpeed: 1 };
  try {
    page.draw();
    // Act: Next chance
    page.click('chance');
    // Assert: the event being drawn is a shot at goal, and the ones before it are told at once
    const drawn = m.events.at(-1);
    assert.equal(m.over, false);
    assert.ok(drawn.chance, 'the next chance is a shot at goal');
    assert.equal(page.game.live.said, drawn.n - 1);
    page.settle();

    // Act: key moments on, then Watch plays the next one it picks
    page.click('key');
    assert.equal(page.game.live.keyMoments, true);
    page.click('watch');
    page.settle();
    // Assert
    assert.match(page.painted.get('scg-transport'), /aria-pressed="true"/);
    assert.ok(m.events.length > drawn.n + 1);

    // Act: the K key turns key moments off again
    page.key('KeyK');
    // Assert
    assert.equal(page.game.live.keyMoments, false);
  } finally {
    page.done();
  }
});

test('the speed chips and the speed key cycle 1x, 2x, 4x; a speed the page lacks is ignored', () => {
  // Arrange
  const s = live(),
    page = stage(s);
  try {
    page.draw();
    // Act / Assert
    page.click('speed', { speed: '2' });
    assert.equal(page.game.live.speed, 2);
    assert.equal(page.game.live.view.speed, 2);
    page.click('speed', { speed: '3' });
    assert.equal(page.game.live.speed, 2, '3x is no speed of the page');
    page.key(KEYS.speed);
    assert.equal(page.game.live.speed, 4);
    page.key(KEYS.speed);
    assert.equal(page.game.live.speed, 1);
    // the playback setting multiplies the view's speed
    page.settings = { reducedMotion: true, timingAssist: false, playbackSpeed: 2 };
    page.click('speed', { speed: '4' });
    assert.equal(page.game.live.view.speed, 8);
  } finally {
    page.done();
  }
});

test('the panels: each tab is drawn on demand, Why opens on a shot, and the bench is read from the match', () => {
  // Arrange
  const s = live(),
    page = stage(s),
    m = s.match.m;
  try {
    page.draw();
    page.click('chance');
    page.settle();
    const shot = m.events.findLast(e => e.chance);
    // Act / Assert: every tab
    for (const tab of ['stats', 'squad', 'why', 'feed']) {
      page.click('tab', { tab });
      assert.equal(page.game.live.tab, tab);
      assert.ok(page.painted.has('scg-panels'), `${tab} drawn`);
    }
    page.click('tab', { tab: 'nope' });
    assert.equal(page.game.live.tab, 'feed', 'a tab the page lacks is ignored');
    // Why on a shot by its number
    page.click('why', { n: String(shot.n) });
    assert.equal(page.game.live.tab, 'why');
    assert.equal(page.game.live.whyN, shot.n);
    assert.match(page.painted.get('scg-panels'), /scg-panel/);
  } finally {
    page.done();
  }
});

test('the sideline: a tactic is the engine’s at once and announced, a tweak toggles, a choice the engine lacks is told', () => {
  // Arrange
  const s = live(),
    page = stage(s),
    m = s.match.m,
    side = s.match.kangs;
  try {
    page.draw();
    // Act: a formation, then pressing
    page.click('tactic', { group: 'formation', key: 'f433' });
    page.click('tactic', { group: 'pressing', key: 'low' });
    // Assert
    assert.equal(m.tactics[side].formation, 'f433');
    assert.equal(m.tactics[side].pressing, 'low');
    assert.deepEqual(page.game.live.lastTactic, { group: 'pressing', key: 'low' });
    assert.ok(page.said.some(x => x.startsWith('soccer.ui.say.tactic')));
    assert.ok(page.painted.has('scg-sideline'));

    // Act: a tweak on and off, and one the page does not have
    const tweak = Object.keys(SC.TACTICS?.tweaks ?? {})[0] ?? 'pushForward';
    page.click('tweak', { key: tweak });
    const on = [...m.tactics[side].tweaks];
    page.click('tweak', { key: tweak });
    page.click('tweak', { key: 'nope' });
    // Assert
    assert.ok(on.includes(tweak));
    assert.ok(!m.tactics[side].tweaks.includes(tweak));
    assert.ok(page.said.some(x => x.startsWith('soccer.ui.say.tweakOn')));
    assert.ok(page.said.some(x => x.startsWith('soccer.ui.say.tweakOff')));

    // Act: a choice the engine refuses
    page.click('tactic', { group: 'formation', key: 'f999' });
    // Assert
    assert.equal(page.notes.length, 1, 'the refusal is told');
    assert.equal(m.tactics[side].formation, 'f433');
  } finally {
    page.done();
  }
});

test('the bench: pick a player on the pitch, pick again to let go, then bring a substitute on at the next stoppage', () => {
  // Arrange
  const s = live(),
    page = stage(s),
    m = s.match.m,
    side = s.match.kangs,
    lineup = m.lineup[side],
    players = m.teams[side].players,
    onPitch = players[lineup.slots.find(i => i !== null && i !== lineup.slots[0])],
    bench = players.find((p, i) => !lineup.slots.includes(i));
  try {
    page.draw();
    page.click('tab', { tab: 'squad' });
    // Act: pick and let go
    page.click('pick', { id: String(onPitch.id) });
    assert.equal(page.game.live.pick, onPitch.id);
    assert.ok(page.focused.includes('#scg-squad-hint'), 'the focus goes to the hint');
    page.click('pick', { id: String(onPitch.id) });
    assert.equal(page.game.live.pick, null, 'picked again: let go');
    // a player who is not the team's is ignored
    page.click('pick', { id: '-1' });
    assert.equal(page.game.live.pick, null);

    // Act: pick, then bring the substitute
    page.click('pick', { id: String(onPitch.id) });
    page.click('bring', { id: String(bench.id) });
    // Assert: queued for the next stoppage, and said
    assert.equal(page.game.live.pick, null);
    assert.equal(m.pending[side].length, 1);
    assert.ok(page.said.some(x => x.startsWith('soccer.ui.squad.queued')));

    // Act: bring with nobody picked does nothing
    page.click('bring', { id: String(bench.id) });
    assert.equal(m.pending[side].length, 1);

    // Act: leaving the bench tab lets the pick go
    page.click('pick', { id: String(onPitch.id) });
    page.click('tab', { tab: 'feed' });
    assert.equal(page.game.live.pick, null);
  } finally {
    page.done();
  }
});

test('a substitution the engine refuses is told, and the pick is kept', () => {
  // Arrange: a bench player who was sent off (the engine's record of a red card on the bench)
  const s = live(),
    page = stage(s),
    m = s.match.m,
    side = s.match.kangs,
    lineup = m.lineup[side],
    players = m.teams[side].players,
    out = players[lineup.slots[1]],
    benchIndex = players.findIndex((p, i) => !lineup.slots.includes(i)),
    bench = players[benchIndex];
  lineup.off = [...lineup.off, benchIndex];
  try {
    page.draw();
    page.click('tab', { tab: 'squad' });
    page.click('pick', { id: String(out.id) });
    // Act
    page.click('bring', { id: String(bench.id) });
    // Assert
    assert.equal(page.notes.length, 1, 'the engine’s refusal is told');
    assert.match(page.notes[0], /sent off/);
    assert.equal(page.game.live.pick, out.id, 'the pick stays for another try');
    assert.deepEqual(m.pending[side], []);
  } finally {
    page.done();
  }
});

test('the keys: Space, the coach’s own and N, the arrow, C and F; none while typing, held, with a modifier or under a dialog', async () => {
  // Arrange
  const s = live(),
    page = stage(s),
    m = s.match.m;
  try {
    page.draw();
    const count = () => m.events.length;
    // Act / Assert: ignored ones first
    let n = count();
    assert.equal(page.key('KeyN', { ctrlKey: true }).prevented, false);
    assert.equal(page.key('KeyN', { repeat: true }).prevented, false);
    assert.equal(page.key('KeyN', { target: { tagName: 'INPUT', closest: () => null } }).prevented, false);
    assert.equal(
      page.key('KeyN', { target: { tagName: 'DIV', isContentEditable: true, closest: () => null } })
        .prevented,
      false,
    );
    assert.equal(page.key('KeyZ').prevented, false, 'a key the page has no use for');
    page.dialog.open = true;
    assert.equal(page.key('KeyN').prevented, false, 'a dialog has the keys');
    page.dialog.open = false;
    assert.equal(count(), n);
    // Space on a control is the control's own
    assert.equal(page.key('Space', { target: { tagName: 'BUTTON', closest: () => ({}) } }).prevented, false);

    // N, the right arrow and the coach's next-play key each play one
    for (const code of ['KeyN', 'ArrowRight', KEYS.nextPlay]) {
      n = count();
      assert.equal(page.key(code).prevented, true, code);
      page.settle();
      assert.equal(count(), n + 1, code);
    }
    // Space and the coach's play/pause key toggle watching
    page.key('Space');
    assert.equal(page.game.live.watching, true);
    page.settle();
    page.key(KEYS.playPause);
    assert.equal(page.game.live.watching, false);
    // C goes to the next chance
    page.key('KeyC');
    page.settle();
    assert.ok(m.events.at(-1).chance, 'C lands on a shot at goal');
    // F asks, then sims to the final whistle
    page.key('KeyF');
    await flush();
    page.settle();
    assert.equal(m.over, true);
  } finally {
    page.done();
  }
});

test('To the final: told no, nothing is played; told yes, the match is simmed, settled, and its result opens', async () => {
  // Arrange
  const s = live();
  let yes = false;
  const closed = [],
    page = stage(s, { confirm: async () => yes, resultClosed: x => closed.push(x) }),
    m = s.match.m;
  try {
    page.draw();
    const n = m.events.length;
    // Act: told no
    page.click('final');
    await flush();
    // Assert
    assert.equal(m.events.length, n, 'nothing is played');

    // Act: told yes
    yes = true;
    page.click('final');
    await flush();
    page.settle();
    // Assert: the match is over and settled, the result is open and announced
    assert.equal(m.over, true);
    assert.equal(s.match, null, 'the season layer settled it');
    assert.ok(s.lastGame?.final, 'the last game is the report');
    assert.equal(page.dialog.open, true);
    assert.match(page.dialog.html, /data-sc="results-close"/);
    assert.ok(
      page.said.some(x => x.startsWith('soccer.ui.say.simmed')),
      'the simmed stretch is said',
    );
    assert.ok(page.said.at(-1).startsWith('soccer.ui.say.score'));
    assert.equal(page.game.live.closing, true);

    // Act: buttons other than the result's are no use now; the result's own button closes it
    const events = m.events.length;
    page.click('next');
    page.click('watch');
    page.click('tactic', { group: 'pressing', key: 'high' });
    page.click('results-close', {}, { inDialog: true });
    // Assert
    assert.equal(m.events.length, events);
    assert.equal(page.dialog.open, false);
    assert.deepEqual(closed, [s], 'the app hears the result closed, with the save it settled');
    assert.equal(page.game.live, null, 'the match is off the page');
    assert.ok(page.focused.includes('[data-scg] h1'));
  } finally {
    page.done();
  }
});

test('the final whistle drawn by the pitch opens the result; settling that fails is told, and the result still opens', async () => {
  // Arrange: a season layer that cannot settle
  const s = live(),
    page = stage(s, {
      match: {
        start: () => {},
        finish: () => {
          throw new Error('soccer: cannot settle');
        },
      },
    }),
    m = s.match.m;
  try {
    page.draw();
    // Act: play to the end one event at a time
    let guard = 0;
    while (!m.over && guard++ < 2000) {
      page.click('next');
      page.settle();
    }
    // Assert
    assert.equal(m.over, true);
    assert.deepEqual(page.notes, ['soccer: cannot settle']);
    assert.equal(page.dialog.open, true, 'the result opens anyway');
    // Act: drawing the page while the result is open keeps the closing match
    const html = page.draw();
    assert.match(html, /data-scg="live"/);
    assert.equal(page.game.live.closing, true);
  } finally {
    page.done();
  }
});

test('clicks the page does not own are ignored: a disabled button, one outside the page, an unknown action', () => {
  // Arrange
  const s = live(),
    page = stage(s),
    m = s.match.m;
  try {
    page.draw();
    const n = m.events.length;
    // Act
    const off = page.button('next');
    off.disabled = true;
    for (const fn of page.listeners.click) fn({ target: off });
    page.click('next', {}, { inRoot: false });
    page.click('nope');
    for (const fn of page.listeners.click) fn({ target: { closest: () => null } });
    // Assert
    assert.equal(m.events.length, n);
  } finally {
    page.done();
  }
});

test('the coach leaving the page stops the watching, and coming back puts the pitch back in its slot', () => {
  // Arrange
  const s = live(),
    page = stage(s),
    m = s.match.m;
  try {
    page.draw();
    page.click('watch');
    page.settle();
    const view = page.game.live.view;
    // Act: another page drawn (no slot for the pitch)
    const root = page.host.root(),
      find = root.querySelector;
    root.querySelector = () => null;
    page.game.mount();
    // Assert
    assert.equal(page.game.live.watching, false);
    assert.equal(page.game.live.view, view, 'the view is kept for when the coach is back');
    // Act: the live page drawn again
    root.querySelector = find;
    page.draw();
    // Assert: the same view, back in the slot
    assert.equal(page.game.live.view, view);
    assert.equal(view.el.parentNode, page.slot);
    assert.ok(m.events.length >= 1);
  } finally {
    page.done();
  }
});

test('dispose takes the page’s listeners and its watch on the root away', () => {
  // Arrange
  const s = live(),
    page = stage(s);
  page.draw();
  // Act
  page.game.dispose();
  // Assert
  assert.deepEqual(page.listeners.click, []);
  assert.deepEqual(page.listeners.keydown, []);
  assert.equal(page.observers[0].on, false);
  assert.equal(page.game.live, null);
  delete globalThis.document;
  delete globalThis.MutationObserver;
});

test('a repaint keeps the focus on the same control: the speed chip pressed, and a control inside the open panel', () => {
  // Arrange
  const s = live(),
    page = stage(s);
  try {
    page.draw();
    page.click('tab', { tab: 'stats' });
    // the coach's focus is on the 2x chip in the transport
    globalThis.document.activeElement = { within: 'scg-transport', dataset: { sc: 'speed', speed: '2' } };
    // Act
    page.click('speed', { speed: '2' });
    // Assert: the repainted transport's 2x chip has the focus again
    assert.ok(page.focused.includes('[data-sc="speed"][data-speed="2"]'), page.focused.join(' | '));

    // Arrange: the focus on a tab inside the open panel
    globalThis.document.activeElement = { within: 'scg-panel', dataset: { sc: 'tab', tab: 'stats' } };
    // Act: the panel's body changes with the next event
    page.click('next');
    page.settle();
    // Assert
    assert.ok(page.focused.includes('[data-sc="tab"][data-tab="stats"]'), page.focused.join(' | '));

    // Arrange: the focus on something that is no control of the page
    globalThis.document.activeElement = { within: 'scg-transport', dataset: {} };
    const before = page.focused.length;
    // Act
    page.click('speed', { speed: '4' });
    // Assert: no control to put the focus back on, so it stays in the repainted part rather than falling to the page
    assert.deepEqual(page.focused.slice(before), ['#scg-transport']);
  } finally {
    page.done();
  }
});

/* The engine played on by itself until exactly one event is left in the match. */
function oneLeft(m) {
  for (;;) {
    const ahead = structuredClone(m);
    SC.step(ahead);
    if (ahead.over) return m;
    SC.step(m);
  }
}

test('one event from the end: Next chance finds none and lands on the whistle; To the final says one event was simmed', async () => {
  // Arrange
  const s = live(),
    m = oneLeft(s.match.m),
    page = stage(s);
  try {
    page.draw();
    const said = page.said.length;
    // Act: no chance is left, so the last event is passed over and the match lands at its end
    page.click('chance');
    page.settle();
    // Assert
    assert.equal(m.over, true);
    assert.equal(page.dialog.open, true, 'the result opens');
    assert.ok(
      !page.said.slice(said).some(x => x.startsWith('soccer.ui.say.simmed')),
      'a skip says nothing of a sim',
    );
  } finally {
    page.done();
  }

  // Arrange: the same moment again
  const t2 = live(),
    page2 = stage(t2),
    m2 = oneLeft(t2.match.m);
  try {
    page2.draw();
    // Act
    page2.click('final');
    await flush();
    // Assert
    assert.ok(
      page2.said.some(x => x === 'soccer.ui.say.simmedOne' || x.startsWith('soccer.ui.say.simmedOne ')),
    );
    // Act: the buttons that play have nothing left to do once the match is over
    assert.equal(m2.over, true);
    const n = m2.events.length,
      shown = page2.calls.filter(c => c === 'dialog').length;
    page2.click('chance');
    page2.click('final');
    await flush();
    assert.equal(m2.events.length, n, 'nothing more is played');
    assert.equal(page2.calls.filter(c => c === 'dialog').length, shown, 'the result is not opened again');
  } finally {
    page2.done();
  }
});

test('a match that ended while the coach was away opens its result when its page is drawn again', () => {
  // Arrange: the engine played to the end with the page not drawn
  const s = live(),
    page = stage(s);
  try {
    SC.simToEnd(s.match.m);
    // Act
    page.draw();
    // Assert
    assert.equal(page.game.live.closing, true);
    assert.equal(page.dialog.open, true);
    assert.equal(s.match, null, 'settled');
  } finally {
    page.done();
  }
});

test('To the final asked while the match ends on its own: nothing more is played after the answer', async () => {
  // Arrange: the question is answered after the match has already ended
  const s = live(),
    m = s.match.m;
  let ended = null;
  const page = stage(s, {
    confirm: async () => {
      SC.simToEnd(m);
      ended = m.events.length;
      return true;
    },
  });
  try {
    page.draw();
    const before = page.said.length;
    // Act
    page.click('final');
    await flush();
    // Assert
    assert.equal(m.over, true);
    assert.equal(m.events.length, ended, 'no event after the match ended');
    assert.equal(page.said.slice(before).filter(x => x.startsWith('soccer.ui.say.simmed')).length, 0);
  } finally {
    page.done();
  }
});

test('key moments watched by the clock: each tick that passes the gap plays the next moment it picks', () => {
  // Arrange
  mock.timers.enable({ apis: ['setInterval'] });
  const s = live(),
    page = stage(s),
    m = s.match.m;
  page.settings = { reducedMotion: true, timingAssist: false }; // no playback speed set: 1x
  try {
    page.draw();
    page.click('key');
    page.click('watch');
    page.settle();
    const after = m.events.length;
    // Act
    mock.timers.tick(TICK_MS * 5);
    page.settle();
    // Assert
    assert.ok(m.events.length > after, 'the next key moment was played');
    assert.equal(page.game.live.view.speed, 1);
  } finally {
    page.done();
    mock.timers.reset();
  }
});

test('the page with nothing to say about the match: no game on the schedule, no shot yet for Why, a reason Kick off waits', () => {
  // Arrange
  const s = live(),
    page = stage(s, { game: () => null });
  try {
    // Act
    const html = page.draw();
    page.click('tab', { tab: 'why' });
    // Assert
    assert.match(html, /<p><\/p>/, 'no game: no line of where and when');
    assert.match(page.painted.get('scg-panels'), /soccer\.ui\.why\.none/);
  } finally {
    page.done();
  }
  // Arrange: before kick-off, with a reason it cannot start
  const before = season(),
    pre = stage(before, { blocked: () => 'game.blocked.inbox' });
  try {
    // Act
    const html = pre.draw();
    // Assert
    assert.match(html, /data-sc="kickoff" disabled/);
    assert.match(html, /game\.blocked\.inbox/);
  } finally {
    pre.done();
  }
});

test('the kicks from the mark on the live page: the bug counts them, and no change can be picked', () => {
  // Arrange: a playoff the save holds at its kicks
  const s = live(),
    side = s.match.kangs;
  let m = null;
  for (let seed = 1; seed < 300 && !m; seed++) {
    const x = SC.createMatch({ home: s.match.m.teams.home, away: s.match.m.teams.away, seed, playoff: true });
    SC.simTo(x, y => y.phase === 'shootout' && y.events.some(e => e.kind === 'pk'));
    if (x.phase === 'shootout') m = x;
  }
  s.match.m = m;
  const page = stage(s);
  try {
    // Act
    const html = page.draw();
    page.click('tab', { tab: 'squad' });
    const p = m.teams[side].players[m.lineup[side].slots[3]];
    page.click('pick', { id: String(p.id) });
    // Assert
    assert.match(html, /data-scg="live"/);
    assert.ok(page.game.live.m.shootout);
    assert.equal(page.game.live.pick, null, 'no change is picked during the kicks');
    page.click('next');
    page.settle();
    assert.equal(m.events.at(-1).kind, 'pk', 'the next event is a kick');
  } finally {
    page.done();
  }
});
