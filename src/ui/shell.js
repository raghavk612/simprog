// The page frame (the laptop's bar, the phone's header, This week's tabs, the 3D gym), the router (go / render, going
// back a level) and the camera buttons. Every page is a function in screens/ that returns its HTML; render() redraws the
// whole page from the save.
import { getA11y } from '../settings.js';
import { t, tu, formatNumber } from '../i18n/index.js';
import { startCrowd, stopCrowd } from '../audio.js';
import { stopSpeech } from '../speech.js';
import { announce } from '../a11y.js';
import { locker, mountJerseys, setJerseyMotion } from './screens/locker.js';
import { arena, app, host, $, modal } from './page.js';
import {
  html,
  esc,
  pill,
  micon,
  btn,
  hint,
  logoPair,
  svg,
  backControl,
  TAB_ICONS,
  NAV_GLYPHS,
} from './markup.js';
import { glyphImage, isLiveMatch } from './art.js';
import { syncDrawings } from './drawings/index.js';
import { state, view, setView, ui } from './store.js';
import { landing, titlePreview, mountTitle } from './screens/landing.js';
import { home } from './screens/home.js';
import { hub } from './screens/hub.js';
import { hubTeam, hubSeason, hubShop, noteBreakVisit } from './screens/hubs.js';
import { lockers } from './screens/lockers.js';
import { roster, courtShine } from './screens/roster.js';
import { tierGlow } from './tierGlow.js';
import { practice } from './screens/prep.js';
import { recruit, staffView, skillsView, gear } from './screens/breaks.js';
import { navGroup, parentOf, subTabs, breakFoot, tabNumber, tabTarget } from './nav.js';
import { scorebugData } from './scorebug.js';
import { headEnters, ghostFit, ghostHides, ghostSplit } from './pageHead.js';
import { tabMorphs, screenMoves, scoreFlash, nextGlints } from './navMotion.js';
import { reducedMotion, endOnInput, playOnce } from './uiMotion.js';
import { game } from './screens/game.js';
import { journal, bracketView, dataView } from './screens/season.js';
import { standingsView, standingsArrives } from './screens/standings.js';
import { TOOL_ICONS } from './views/hub.js';
import { nextGameModel, nextGameTileHtml } from './views/nextGame.js';
import { tickerHtml, tickerModel } from './views/ticker.js';
import { noteTickerRoll, syncTicker, tickerPaused } from './ticker.js';
import { demo, renderDemoGuide, leaveDemo } from './demo.js';
import { syncPresentation, restCrowd } from './playback.js';
import { clearCalls } from './bugCall.js';
import { notify } from './toast.js';
import { nthKeys, scrollPlaces, restoreScroll } from './renderKeep.js';
import { syncPickers } from './picker.js';
import { breakHint } from './views/goals.js';

const HOME = 'hub';
const GROUPS = Object.keys(TAB_ICONS);
// The page each route draws (the routes and their tabs are in nav.js).
const PAGES = {
  hub,
  hubTeam,
  hubSeason,
  hubShop,
  home,
  roster,
  lockers,
  practice,
  recruit,
  staff: staffView,
  skills: skillsView,
  gear,
  game,
  locker,
  season: journal,
  bracket: bracketView,
  standings: standingsView,
  data: dataView,
};
// Settings that the 3D gym, the jerseys and the drawings follow.
export function applyArena() {
  const a = getA11y();
  setJerseyMotion(!a.reducedMotion);
  arena.motion = !a.reducedMotion;
  arena.shakeOn = a.screenShake;
  arena.setQuality(a.graphics);
  arena.setPlayers(a.players);
  arena.speed = ui.playbackSpeed * a.playbackSpeed;
  syncGfxClass();
}
// Low graphics holds the drawings still (gfx-low, drawings/index.js), whether the coach chose it or Auto stepped the gym
// down to it. Auto can step down whenever the gym measures its frames (Home's gym too), not only when a setting changes,
// so render() and main.js's 100 ms tick ask as well; setting the class it already has changes nothing. The gym's level
// is only read here, never changed.
export function syncGfxClass() {
  document.documentElement.classList.toggle('gfx-low', getA11y().graphics === 'low' || arena.level === 'low');
}
// The 3D gym's frame on a page: the venue tag, and on Game day the camera buttons.
export function stage(cls = '', { controls = true } = {}) {
  const cams = [
    ['auto', 'camAuto', 'stage.auto', 'stage.autoTitle'],
    ['broadcast', 'camWide', 'stage.wide'],
    ['court', 'camCourt', 'stage.court'],
    ['follow', 'camFollow', 'stage.follow'],
    ['player', 'camPlayer', 'stage.player', 'stage.playerTitle'],
  ];
  return html`
    <div id="arena" class="${cls}" role="group" aria-label="${esc(t('a11y.stage'))}">
      <div class="arena-top">
        ${pill('● ' + tu('stage.venue'), 'live')}
        ${controls ? `<span class="orbit-hint">${micon('drag')}${t('stage.orbit')}${micon('scroll')}${t('stage.zoom')}</span>` : ''}
      </div>
      ${cls.includes('game-arena') ? '<div class="fp-hud" role="status" aria-live="polite" hidden></div>' : ''}
      <div class="arena-bottom">
        <div>
          <span class="eyebrow">${tu('stage.place')}</span>
          <h3 class="live-action">${t('stage.tagline')}</h3>
        </div>
        ${
          controls
            ? html`
              <div class="camera-controls" role="group" aria-label="${esc(t('stage.camera'))}">
                ${cams.map(([v, k, l, d]) => btn(t(l), 'camera', arena.mode === v ? 'active' : '', `data-camera="${v}" aria-pressed="${arena.mode === v}" ${hint(k, d ? t(d) : '')}`)).join('')}
              </div>`
            : ''
        }
      </div>
    </div>`;
}
// The ticker's headlines (views/ticker.js): the game's while one is being played, as far as the screen has shown it
// (the scoreboard's score, and the feed's newest plays held back while a possession is drawn, as playback.js holds
// them, with the quarter and clock of that same possession), else the season's. A game just ended is still the game
// until its result is shown. None while a replay plays in the gym: the row is the live game's, and the season's
// headlines (the entry's lines among them) are not what is on the court.
function headlines(live) {
  if (ui.replayEvent) return null;
  const match = state.match || (live ? ui.closingMatch : null);
  if (!match) return tickerModel(state);
  const p = arena.isPlaying() ? arena.presentation() : null,
    held = !p ? 0 : p.index === 1 && p.resolved ? 0 : p.index === 0 && !p.resolved ? 2 : 1;
  return tickerModel(
    { ...state, match },
    {
      home: p?.home,
      away: p?.away,
      possession: p ? arena.event?.number : undefined,
      held,
      closing: !state.match,
    },
  );
}
// The laptop's bar (css/shell.css shows it in full mode): the logo, which opens Home; the four section tabs, each
// opening what nav.js tabTarget says (its hub, or the week's current step), with the open section's marked and none on
// Home; the headline ticker in the room the window has left (views/ticker.js, ticker.js); the Tokens tile (display
// only: the tokens never link to the Shop) and the Next game tile, a matchup that opens Game day (views/nextGame.js);
// and Settings and Help as icon buttons named for screen readers. During a live game it is the slim row, in both
// modes: the logo as the way Home, the tabs and the ticker (a laptop only) and Settings and Help, with no tiles.
function bar(live) {
  const open = view === HOME ? '' : navGroup(view),
    d = scorebugData(state),
    game = nextGameModel(state),
    tab = g => {
      const name = t(`nav.groups.${g}`);
      return `<button class="gb-tab gb-${g}" data-view="${tabTarget(state, g)}" title="${esc(name)}"${g === open ? ' aria-current="true"' : ''}><span class="gb-icon" aria-hidden="true">${svg(TAB_ICONS[g])}</span><b class="gb-name">${name}</b></button>`;
    },
    tool = (action, name) =>
      `<button class="gb-tool" data-action="${action}" aria-label="${esc(t(name))}" ${hint(action, t(name))}>${TOOL_ICONS[action]}</button>`;
  return html`
    <header class="gbar${live ? ' gb-live' : ''}">
      <button class="gb-logo" data-view="${HOME}">${logoPair('gb-mark')}<b class="gb-word">KANGS</b><span class="gb-home">${t('nav.hub')}</span></button>
      <nav class="gb-tabs" aria-label="${esc(t('side.nav'))}">${GROUPS.map(tab).join('')}</nav>
      ${tickerHtml(headlines(live), { paused: tickerPaused() })}
      ${
        live
          ? ''
          : html`
            <div class="gb-tiles">
              <dl class="gb-tile gb-tokens">
                <dt>${t('scorebug.tokens')}</dt>
                <dd class="gb-val">${glyphImage('coin', NAV_GLYPHS.coin, 'gb-coin')}${formatNumber(d.tokens)}</dd>
              </dl>
              ${game ? nextGameTileHtml(game) : ''}
            </div>`
      }
      <div class="gb-tools">${tool('settings', 'top.settings')}${tool('rules', 'top.help')}</div>
    </header>`;
}
// The phone's header (css/shell.css shows it in compact mode), on every screen but Home, whose strip stands in for it:
// the Home button, the back control where a hub is one level up, and the screen's name in its section's colour. The
// page's own h1 stays the heading, so the name here is plain text.
function phoneHead() {
  return html`
    <header class="ghead gh-${navGroup(view)}">
      <button class="gh-home" data-view="${HOME}"><span class="gh-icon" aria-hidden="true">${svg(NAV_GLYPHS.home)}</span><span>${t('nav.hub')}</span></button>
      ${backControl(view, 'gh-back')}
      <b class="gh-title">${t(`nav.${view}`)}</b>
    </header>`;
}
// This week's three big tabs, at the top of every week page: Overview, Prep and Game day, numbered in the week's order
// (nav.js tabNumber). The other sections have their hub instead.
function weekTabs() {
  const tabs = subTabs(view);
  if (!tabs.length) return '';
  const tab = v =>
    `<button class="wk-tab" data-view="${v}"${view === v ? ' aria-current="page"' : ''}><span class="wk-num" aria-hidden="true">${tabNumber(v)}</span><span class="wk-name">${t(`nav.${v}`)}</span></button>`;
  return `<nav class="wk-tabs" aria-label="${esc(t('nav.groups.week'))}">${tabs.map(tab).join('')}</nav>`;
}
// The foot of a Shop page during a break: the break is optional, so it says so with the season goals met and what
// ending the break pays for them (views/goals.js breakHint: one line, no more height), and offers the next page, or leaving
// the break on the last one (secondary there: the purple way forward is the same button docked in the page's header; a
// phone docks that just above, so there the foot leaves it out).
function breakNext(foot) {
  return html`
    <div class="break-next">
      <p>${breakHint(state)}</p>
      ${
        foot.next
          ? `<button class="secondary" data-view="${foot.next}">${t('flow.breakNext', { tab: t(`nav.${foot.next}`) })} <span aria-hidden="true">→</span></button>`
          : btn(t(`flow.done.${foot.pause}`), 'break-done', 'secondary break-leave')
      }
    </div>`;
}
// Focus and scroll survive a re-render, so keyboard users are not thrown back to the top after every action.
// The focused element is found again by these attributes.
const FOCUS_KEYS = [
  'data-action',
  'data-view',
  'data-id',
  'data-plan',
  'data-camera',
  'data-starter',
  'data-speed',
  'data-choice',
  'data-key',
  'data-kit',
  'data-step',
  'data-select',
  'data-index',
  'data-event',
  'data-message',
  'data-tab',
  'id',
];
let renderedView = null;
// Whether the click being handled is the purple way forward (actions.js wayClick): the header's entrance never plays on
// the way to play. Every render() reads it and clears it.
let viaWay = false;
export const wayClick = on => {
  viaWay = !!on;
};
// The record and tokens last on screen (navMotion.js scoreFlash): a change to the tokens flashes once on the next render.
let scoreMemo = null;
// The next game last on screen (navMotion.js nextGlints): the matchup glints once when it arrives and when it changes.
let nextMemo = null;
const NEXT_GAME = '.gbar .gb-next, .hm-strip .hm-next'; // the bar's tile, and Home's strip on a phone
// On a phone the page's .page-action is a bar docked at the bottom: its height goes into --action-bar-h, so the page
// keeps that much room at its foot and notifications sit above it (theme.css).
const actionBar =
  typeof ResizeObserver === 'function'
    ? new ResizeObserver(([e]) =>
        document.body.style.setProperty('--action-bar-h', `${Math.ceil(e.target.offsetHeight)}px`),
      )
    : null;
function watchActionBar() {
  if (!actionBar) return;
  actionBar.disconnect();
  const bar = app.querySelector('.page-action');
  if (bar) actionBar.observe(bar, { box: 'border-box' });
  else document.body.style.removeProperty('--action-bar-h');
}
function focusMemo() {
  const a = document.activeElement;
  if (!a || a === document.body || !app.contains(a)) return null;
  let sel = a.tagName.toLowerCase(),
    n = 0;
  for (const k of FOCUS_KEYS)
    if (a.hasAttribute(k)) {
      sel += `[${k}="${CSS.escape(a.getAttribute(k))}"]`;
      n++;
    }
  return n ? { sel, nth: [...app.querySelectorAll(sel)].indexOf(a) } : null;
}
// Open drawers (<details>) survive a re-render too, or the box score would close after every play, and so does each
// table's scroll and that of each element marked data-keep-scroll (renderKeep.js finds them again by class list and
// place).
const detailsKeys = () => nthKeys(app.querySelectorAll('details')).map(({ el, key }) => ({ d: el, key }));
const scrollers = () => app.querySelectorAll('.table-wrap, [data-keep-scroll]');
// Draws the current page.
export function render() {
  noteTickerRoll();
  const keep =
    renderedView === view
      ? {
          focus: focusMemo(),
          y: window.scrollY,
          inner: scrollPlaces(scrollers()),
          open: new Set(
            detailsKeys()
              .filter(x => x.d.open)
              .map(x => x.key),
          ),
        }
      : null;
  const enter = headEnters({ from: renderedView, to: view, way: viaWay, reduced: reducedMotion() });
  viaWay = false;
  renderedView = view;
  // The tokens are on screen in the bar's tile, or on a phone in Home's strip; not during a live game.
  const live = isLiveMatch(view, state, ui),
    compact = document.documentElement.dataset.mode === 'compact',
    shown = !live && (!compact || view === HOME),
    flash = scoreFlash(scoreMemo, view === 'landing' ? null : state, {
      shown,
      reduced: reducedMotion(),
      noFlash: document.documentElement.classList.contains('a11y-no-flash'),
    }),
    glint = nextGlints(nextMemo, view === 'landing' ? null : nextGameModel(state)?.key, { shown });
  scoreMemo = flash.memo;
  nextMemo = glint.memo;
  document.body.dataset.view = view;
  document.body.classList.toggle('live-match', live);
  document.body.append(host);
  if (view === 'landing') {
    app.innerHTML = landing();
  } else {
    noteBreakVisit(view);
    const foot = breakFoot(state, view);
    app.innerHTML = html`
      <div class="shell">
        <div class="workspace">
          ${bar(live)}
          ${live || view === HOME ? '' : phoneHead()}
          ${live ? '' : weekTabs()}
          <main class="content" id="main" tabindex="-1">
            ${(PAGES[view] || home)()}
            ${foot ? breakNext(foot) : ''}
          </main>
        </div>
      </div>`;
  }
  if (enter) $('.page-head')?.classList.add('enter');
  fitGhost();
  syncGfxClass();
  syncDrawings(app);
  if (flash.keys.includes('tokens'))
    for (const el of app.querySelectorAll('.gb-tokens .gb-val, .hm-tokens b')) el.classList.add('gb-flash');
  if (glint.glint) for (const el of app.querySelectorAll(NEXT_GAME)) playOnce(el, 'gb-glint');
  syncTicker();
  const target = $('#arena');
  if (target) {
    arena.mount(target);
    arena.update(view === 'landing' ? state || titlePreview() : state);
  }
  // Home's panels and plate cover the gym, so it draws nothing there (arena.frame skips a hidden host); only Home's
  // arrival shows it, and arriveHome() (screens/hub.js) uncovers it for that.
  host.hidden = !target || view === HOME;
  if (view === 'landing') mountTitle(!!keep);
  watchActionBar();
  if (view === 'locker') mountJerseys();
  syncCrowd();
  if (demo && view !== 'landing') renderDemoGuide();
  if (arena.event) syncPresentation(arena.presentation());
  if (keep) {
    for (const { d, key } of detailsKeys()) if (keep.open.has(key)) d.open = true;
    restoreScroll(scrollers(), keep.inner);
    const f = keep.focus,
      el = f && [...app.querySelectorAll(f.sel)][Math.max(0, f.nth)];
    if (el && !el.disabled) el.focus({ preventScroll: true });
    window.scrollTo(0, keep.y);
  }
  syncPickers(); // a dropdown that was open opens again over the redrawn page
  courtShine(view === 'roster'); // the Roster's starting five sweep as it opens and where the five changed (R85)
  tierGlow(view); // a Legend's card glows once as it appears, on whichever page shows it
  standingsArrives(view === 'standings'); // the leaders count up as it opens, and a new table's rows reorder once
}
// The ghost word is sized to show whole in its span (pageHead.js ghostFit), on two lines where a name of several words
// needs that: measured after each render, when the window is resized, once the fonts have loaded and when the text size
// or font changes (main.js). Its words are measured on one line at the CSS size; the name is kept in data-word. A name
// that cannot show whole (ghostHides) is left out, never cut: .unfit.
export function fitGhost() {
  const g = $('.page-head .ph-ghost');
  if (!g) return;
  const name = (g.dataset.word ??= g.textContent);
  g.textContent = name;
  g.style.fontSize = '';
  g.classList.remove('two', 'unfit');
  const cs = getComputedStyle(g),
    size = parseFloat(cs.fontSize),
    room = { w: g.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), h: g.clientHeight },
    text = g.firstChild,
    words = [...name.matchAll(/\S+/g)].map(m => [m.index, m.index + m[0].length]);
  if (!text || !words.length || room.w <= 0) return;
  const width = (a, b) => {
    const r = document.createRange();
    r.setStart(text, words[a][0]);
    r.setEnd(text, words[b - 1][1]);
    return r.getBoundingClientRect().width;
  };
  const split = ghostSplit(words.length, width),
    fit = ghostFit({ one: width(0, words.length), two: split?.widest, room, size });
  if (fit.size !== size) g.style.fontSize = `${fit.size}px`;
  g.classList.toggle('unfit', ghostHides(fit));
  if (fit.lines === 2) {
    // each line its own block in a column (theme.css .ph-ghost.two), so no engine has to lay out a <br> among flex items
    const at = words[split.at][0],
      line = text => Object.assign(document.createElement('span'), { textContent: text });
    g.replaceChildren(line(name.slice(0, at).trimEnd()), line(name.slice(at)));
    g.classList.add('two');
  }
}
let fitFrame = 0;
window.addEventListener('resize', () => {
  cancelAnimationFrame(fitFrame);
  fitFrame = requestAnimationFrame(fitGhost);
});
document.fonts?.addEventListener?.('loadingdone', fitGhost);
// A screen change by the coach's hand (a tab, a panel, the Home button, a back control, the browser's back) moves
// (navMotion.js screenMoves says when and which way; css/shell.css draws it within --t-screen). The page that is left is
// a View Transition's picture, sliding away forward or back, and the new page fades in under it as the page itself, not
// as a picture: what a transition holds takes no presses, and the new page must take them from its first frame. When a
// nav button was clicked the open tab's plate also morphs into its new place (tabMorphs). <html> says what is playing:
// data-dir (forward or back), data-screen (old while the page being left is caught, new once the next one is drawn) and
// data-morph. Any input ends the motion at once. `way` is the purple way forward, which never moves; `push` false is
// the browser's back, whose history entry is already gone.
let moving = null;
export function goByHand(v, { nav = false, way = false, push = true } = {}) {
  const root = document.documentElement,
    supported = typeof document.startViewTransition === 'function',
    reduced = reducedMotion(),
    dir = screenMoves({ from: view, to: v, way, supported, reduced });
  if (push) noteLevel(v);
  if (!dir) return show(v);
  root.dataset.dir = dir;
  root.dataset.screen = 'old';
  root.toggleAttribute('data-morph', tabMorphs({ nav, from: view, to: v, supported, reduced }));
  const transition = document.startViewTransition(() => {
    show(v);
    if (moving === transition) root.dataset.screen = 'new';
  });
  const rest = () => {
    if (moving !== transition) return; // a later screen change has taken over
    moving = null;
    delete root.dataset.dir;
    delete root.dataset.screen;
    root.removeAttribute('data-morph');
  };
  const played = endOnInput(() => {
    transition.skipTransition();
    rest();
  });
  // the new page's own fade, which may end a frame after the transition's pictures
  const arrived = () =>
    Promise.allSettled((app.querySelector('.content')?.getAnimations() ?? []).map(a => a.finished));
  moving = transition;
  transition.ready.catch(() => {}); // skipped by an input or by the next screen change: nothing to report
  transition.finished.then(arrived, arrived).then(() => {
    played();
    rest();
  });
}
// The ambient crowd runs only during a live game, its last possession included (closingMatch), at the game's level
// (playback.js: restCrowd between possessions, syncPresentation while one is drawn).
export function syncCrowd() {
  if (view === 'game' && (state?.match || ui.closingMatch) && !ui.replayEvent && !modal.open) {
    restCrowd();
    startCrowd();
  } else {
    stopCrowd();
    // away from the live game the fans keep only their basket cheer (a dialog over the game keeps its level)
    if (view !== 'game' || ui.replayEvent) arena.crowdLevel = null;
  }
}
const pageName = v => (v === 'landing' ? t('meta.title') : t(`nav.${v}`));
// Going back a level with the browser's back (the Android button, an iOS edge swipe), so it never leaves the game from
// a page: a screen with a level above it (nav.js parentOf) always has a history entry of the game's own under it, and
// taking that off opens the level above. Every entry of the game's own is numbered in its state, the page as loaded
// too (0), so an entry the browser made by itself (a link to a place in the page) is told apart and left alone.
// `depth` is the number of the entry the browser is on. A reload keeps its entries, so it starts from the browser's own.
const numbered = s => typeof s?.kangs === 'number';
let depth = numbered(history.state) ? history.state.kangs : 0;
if (!numbered(history.state)) history.replaceState({ ...history.state, kangs: depth }, '');
const addEntry = () => history.pushState({ kangs: ++depth }, '');
function noteLevel(v) {
  if (v !== view && parentOf(v)) addEntry();
}
// The skip link (index.html, the `skip` action): focus goes to the page's main part by script. Followed as a link it
// would add the browser's own entry for "#main", which is not a level of the game.
export function skipToMain() {
  const main = $('#main');
  if (!main) return;
  if (!main.hasAttribute('tabindex')) main.tabIndex = -1; // the title screen's main is not focusable by itself
  main.focus();
}
// Escape for the dialog on top, as the browser's back means it there: true when one was open (closed or not).
function dismissDialog() {
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (!dialog) return false;
  if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
  return true;
}
window.addEventListener('popstate', e => {
  if (!numbered(e.state)) return; // not an entry of the game's own: the screen and the count stay
  const at = e.state.kangs,
    back = at < depth;
  depth = at;
  if (!back) return; // the browser's forward: the screen stays
  if (dismissDialog()) return addEntry(); // the dialog took this press, so the page keeps its level
  const up = view === 'landing' ? null : parentOf(view);
  if (up) goByHand(up, { push: false });
  const above = up && parentOf(up);
  // A page opened straight from Home has one entry for two levels: its hub gets one now, for the next back.
  if (above && depth === 0) addEntry();
  // With nothing above the screen now shown (Home, the title screen), the entries left over from screens opened
  // earlier are passed in one step, so the next back leaves the game instead of doing nothing.
  if (!above && depth > 0) history.go(-depth);
});
// Opens a page, with its history entry for going back a level: every button, shortcut and step that changes the screen.
export function go(v) {
  noteLevel(v);
  show(v);
}
// Stops any replay or finished game on screen, redraws, and moves the camera.
function show(v) {
  stopSpeech();
  ui.lastWhy = '';
  if (v === 'landing' && demo) {
    leaveDemo();
    notify(t('demo.closed'), { type: 'info', title: t('demo.jumpedTitle') });
  }
  if (v !== 'roster') ui.rosterPick = null; // a bench player picked on the Roster's court is picked there only
  if (v !== 'game') clearCalls(); // the score bug's call belongs to the live game's page: none waits for the way back
  setView(v);
  ui.auto = false;
  arena.clear();
  ui.closingMatch = null;
  ui.pendingResult = null;
  ui.timeoutCalled = false; // a timeout called on a possession the coach left goes with it (playback.js askTimeout)
  ui.replayEvent = null;
  ui.replayOpp = '';
  $('#toast')
    ?.querySelectorAll('.toast-card.error')
    .forEach(c => c.remove());
  render();
  window.scrollTo(0, 0);
  if (v === 'locker') arena.setView('court');
  else if (v === 'staff') arena.setView('office');
  else
    arena.setView(
      v === 'game'
        ? ['player', 'follow', 'court'].includes(arena.mode) && state?.match
          ? arena.mode
          : 'auto'
        : v === 'landing'
          ? 'title'
          : 'broadcast',
    );
  // Keyboard and screen-reader users land at the top of the new page instead of at the start of the document; on the
  // title, on its lead plate (mountTitle), as a game's menu opens.
  if (v !== 'landing') $('main h1')?.focus({ preventScroll: true });
  announce(t('a11y.pageOpened', { page: pageName(v) }));
}
export function setCamera(mode) {
  arena.setView(mode);
  announce(
    t('a11y.camera', { view: document.querySelector(`[data-camera="${mode}"]`)?.textContent.trim() || mode }),
  );
  syncCameraButtons(mode);
}
// The camera buttons show which view is on (the gym also changes view by itself on Auto).
export function syncCameraButtons(mode) {
  document.querySelectorAll('[data-camera]').forEach(b => {
    b.classList.toggle('active', b.dataset.camera === mode);
    b.setAttribute('aria-pressed', b.dataset.camera === mode);
  });
}
// After each render, a row that scrolls sideways keeps its marked item centred: the open tab of the bar or of the
// week's tabs where a narrow window scrolls them, and the next game in the Journal's game-by-game strip on a phone.
export function keepNavTabInView() {
  for (const n of document.querySelectorAll(
    '.gb-tab[aria-current], .wk-tab[aria-current], .strip-card.next',
  )) {
    const bar = n.parentElement;
    if (bar.scrollWidth <= bar.clientWidth) continue;
    const r = n.getBoundingClientRect();
    bar.scrollLeft += r.left - bar.getBoundingClientRect().left - (bar.clientWidth - r.width) / 2;
  }
}
