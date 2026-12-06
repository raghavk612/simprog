import * as E from '../engine.js';
import { t, list } from '../i18n/index.js';
import { state, data, save, KEY, view, plan, setSaveKey, setState, ui } from './store.js';
import { stopLessons } from './tutorial.js';
import { clearPlan } from './screens/prep.js';
import { go, render } from './shell.js';
import { notify } from './toast.js';
import { arena, app, modal } from './page.js';
import { btn, html, esc, hintJ } from './markup.js';
import { noteWeek } from './screens/results.js';
import { resetFast } from './playback.js';
import { demoClose as closeGame, clockText, liveClock } from './fastsim.js';

// Judge demo: a repeatable mid-season save kept under its own key, so a player's own season is never overwritten.
// It walks through DEMO_VIEWS (route names), from Home, with the steps in the locales (demo.steps); J jumps to the final
// run, C to a close fourth quarter (CLOSE_STEP). In a live game the demo adds fast forward (playback.js,
// views/fastBar.js).
const DEMOKEY = 'kangs-demo-season-v1';
const DEMO_TIMES = ['0:00', '0:20', '0:40', '1:00', '1:25', '2:25', '2:45', '3:05', '3:25'];
const DEMO_VIEWS = ['hub', 'roster', 'practice', 'game', 'game', 'season', 'home', 'data', 'game'];
const CLOSE_STEP = 4,
  SETTINGS_STEP = 6;
export let demo = null;
let realState = null;
export function enterDemo() {
  if (demo) return;
  realState = state;
  setSaveKey(DEMOKEY);
  setState(E.demoSeason(data));
  try {
    E.autoLineup(state);
  } catch {}
  demo = { step: 0, hidden: false };
  resetFast();
  stopLessons();
  clearPlan();
  save();
  go(DEMO_VIEWS[0]);
  notify(t('demo.entered', { w: state.wins, l: state.losses }), {
    type: 'success',
    title: t('demo.jumpedTitle'),
  });
}
export function leaveDemo() {
  demo = null;
  resetFast();
  setSaveKey(KEY);
  setState(realState);
  realState = null;
}
export function exitDemo() {
  leaveDemo();
  go('landing');
  notify(t('demo.closed'), { type: 'info', title: t('demo.jumpedTitle') });
}
export function demoStep(delta) {
  if (!demo) return;
  demo.step = Math.max(0, Math.min(DEMO_VIEWS.length - 1, demo.step + delta));
  if (view !== DEMO_VIEWS[demo.step]) go(DEMO_VIEWS[demo.step]);
  else render();
}
// Plays the season on with the same sensible preparation until the final run begins.
export function demoJump() {
  if (!demo || !state) return;
  if (state.match || ui.closingMatch) {
    notify(t('demo.busy'), { type: 'error' });
    return;
  }
  const P = plan();
  if (state.week >= P.cut) {
    notify(t('demo.already'), { type: 'info' });
    return;
  }
  E.playTo(state, P.cut);
  save();
  arena.clear();
  go('game');
  notify(t('demo.jumped'), { type: 'success', title: t('demo.jumpedTitle') });
}
// Lands in a close fourth quarter of the demo season, the same every time (fastsim.js demoClose): a fresh copy of the
// demo save played on to its close game. Whatever the demo had done since it started is replaced, but never a game in
// progress (as J, it says to finish that first).
export function demoClose() {
  if (!demo || modal.open) return;
  if (state?.match || ui.closingMatch) {
    notify(t('demo.busy'), { type: 'error' }); // as J: a game in progress is the presenter's, never replaced
    return;
  }
  const s = closeGame(data, noteWeek);
  if (!s) {
    notify(t('demo.noClose'), { type: 'error' });
    return;
  }
  setState(s);
  clearPlan();
  ui.auto = false;
  resetFast();
  save();
  demo.step = CLOSE_STEP;
  go('game');
  const m = state.match;
  notify(
    t('demo.closeJumped', {
      opp: E.opponent(state).opponent,
      home: m.home,
      away: m.away,
      clock: clockText(liveClock(m).sec),
    }),
    { type: 'success', title: t('demo.jumpedTitle') },
  );
}
// Hide or show the demo card.
export function showDemoGuide(show) {
  demo.hidden = !show;
  render();
}
export function renderDemoGuide() {
  const el = document.createElement('div'),
    total = DEMO_VIEWS.length,
    i = demo.step;
  el.className = 'tutorial demo-guide';
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', t('demo.label'));
  if (demo.hidden) {
    el.classList.add('collapsed');
    el.innerHTML = btn(t('demo.show'), 'demo-show', 'primary small');
    app.append(el);
    return;
  }
  const S = list('demo.steps')[i] || { title: '', body: '' };
  el.innerHTML = html`
    <span class="eyebrow">${esc(t('demo.kicker', { n: i + 1, total, time: DEMO_TIMES[i] }))}</span>
    <h3>${esc(S.title)}</h3>
    <p>${esc(S.body)}</p>
    ${i === SETTINGS_STEP ? `<div class="demo-actions">${btn(t('top.settings'), 'settings', 'secondary small')}</div>` : ''}
    ${i === CLOSE_STEP ? `<div class="demo-actions">${btn(`${t('demo.close')} · C`, 'demo-close', 'secondary small', 'aria-keyshortcuts="C"')}</div>` : ''}
    <div class="demo-nav">
      ${btn(t('demo.back'), 'demo-back', 'secondary small', i ? '' : 'disabled')}
      ${btn(i === total - 1 ? t('demo.finish') : t('demo.next'), i === total - 1 ? 'demo-exit' : 'demo-next', 'primary small')}
    </div>
    <div class="demo-foot">
      ${btn(`${t('demo.jump')} · J`, 'demo-jump', 'text-button', hintJ)}
      ${btn(t('demo.hide'), 'demo-hide', 'text-button')}
      ${btn(t('demo.exit'), 'demo-exit', 'text-button')}
    </div>`;
  app.append(el);
}
