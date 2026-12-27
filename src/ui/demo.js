import * as E from '../engine.js';
import { t, translateError } from '../i18n/index.js';
import { state, data, save, view, plan, setSaveKey, setState, ui } from './store.js';
import { stopLessons } from './tutorial.js';
import { clearPlan } from './screens/prep.js';
import { go, render } from './shell.js';
import { notify } from './toast.js';
import { arena, app, modal } from './page.js';
import { btn, html, esc, hintJ } from './markup.js';
import { noteWeek } from './screens/results.js';
import { resetFast, simFast } from './playback.js';
import { showEvent } from './postgame.js';
import { saveKeyOf, pageSport } from '../sports/saves.js';
import { switchToBasketball } from './sport.js';
import { confirmDialog } from './confirm.js';
import { play } from '../audio.js';
import { getA11y, setA11y, reloadA11y } from '../settings.js';
import { demoClose as closeGame, clockText, liveClock } from './fastsim.js';
import {
  CHAPTERS,
  TOPIC,
  clockState,
  slotText,
  demoEvent,
  playToEnd,
  a11yToggle,
  a11yPressed,
  noteA11y,
  restoreA11y,
} from './demoPlan.js';

// Judge demo: a repeatable mid-season save kept under its own key, so a player's own season is never overwritten.
// Its guide walks the chapters of the 7-minute talk in order (demoPlan.js CHAPTERS, words demo.ch.<id>), from Home:
// Next and Back, or a chapter's number to jump to it. A chapter opens its screen and, where the talk needs it, its state
// (the close fourth quarter, the finished game's result). The guide's clock counts the talk from the moment it
// is first pressed or Next first moves on (the demo is loaded in the silent set-up), quietly amber from the 6:00 warning;
// pressing it again restarts it at 0:00. Restart rebuilds the same season. The accessibility chapter's toggles change the
// real settings, so the player's own are set aside first and written back exactly on leaving (demoPlan.js noteA11y).
// J jumps to the final run, C to the close fourth quarter. In a live game the demo adds fast forward (playback.js,
// views/fastBar.js).
const DEMOKEY = 'kangs-demo-season-v1';
const at = id => CHAPTERS.findIndex(c => c.id === id);
export let demo = null;
let realState = null,
  ticker = 0;
// A page closed or reloaded in the demo after a toggle: the player's own settings come back on the next start.
const storage = () => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};
function putBackA11y() {
  const st = storage();
  if (st && restoreA11y(st) !== null) reloadA11y();
}
putBackA11y();

// The demo season, fresh: the same save every time.
function freshSeason() {
  setState(E.demoSeason(data));
  try {
    E.autoLineup(state);
  } catch {}
  ui.auto = false;
  resetFast();
  clearPlan();
  save();
}
// The demo season is basketball's (engine.js demoSeason). Another sport's title asks to switch to basketball first:
// No changes nothing; Yes makes basketball the sport (sport.js, as a pick of its card does) and opens the demo, which
// ends on basketball's title.
async function demoInBasketball() {
  if (!(await confirmDialog(t('demo.basketballOnly'), { yes: t('demo.switchYes') }))) return;
  if (!(await switchToBasketball())) return;
  try {
    enterDemo();
  } catch (err) {
    play('error');
    notify(translateError(err.message), { type: 'error' });
  }
}
export function enterDemo() {
  if (demo) return;
  if (pageSport() !== 'basketball') return void demoInBasketball();
  realState = state;
  setSaveKey(DEMOKEY);
  const a = getA11y();
  demo = {
    step: 0,
    hidden: false,
    clockStart: null,
    a11yBefore: { highContrast: a.highContrast, textScale: a.textScale },
  };
  stopLessons();
  try {
    freshSeason();
  } catch (err) {
    leaveDemo(); // no demo season: the save key and the season are the player's again
    throw err;
  }
  startTicker();
  go(CHAPTERS[0].view);
  notify(t('demo.entered', { w: state.wins, l: state.losses }), {
    type: 'success',
    title: t('demo.jumpedTitle'),
  });
}
export function leaveDemo() {
  demo = null;
  putBackA11y();
  clearInterval(ticker);
  ticker = 0;
  resetFast();
  setSaveKey(saveKeyOf(pageSport())); // the season put back is the current sport's
  setState(realState);
  realState = null;
}
export function exitDemo() {
  leaveDemo();
  go('landing');
  notify(t('demo.closed'), { type: 'info', title: t('demo.jumpedTitle') });
}
// The same season again, at chapter 1; the talk clock keeps running (a restart mid-talk is a recovery, not a new talk).
export function restartDemo() {
  if (!demo || modal.open) return;
  arena.clear();
  freshSeason();
  demo.step = 0;
  go(CHAPTERS[0].view);
  notify(t('demo.restarted'), { type: 'success', title: t('demo.jumpedTitle') });
}
export function demoStep(delta) {
  if (!demo) return;
  if (delta > 0) demo.clockStart ??= Date.now(); // the first Next starts the talk clock, if it was not pressed
  demoGo(demo.step + delta);
}
// Opens chapter `i`: its screen, and what the talk needs there.
export function demoGo(i) {
  if (!demo || modal.open) return;
  demo.step = Math.max(0, Math.min(CHAPTERS.length - 1, i));
  const c = CHAPTERS[demo.step];
  if (c.land === 'close' && !state.match && !ui.closingMatch) {
    landClose();
    return;
  }
  if ((c.land === 'close' || c.land === 'result') && (state.match || ui.closingMatch)) {
    // a game in progress stays the presenter's: the close chapter shows it, the outcomes chapter finishes it
    if (view !== 'game') go('game');
    if (c.land === 'result') simFast(true);
    else render();
    return;
  }
  if (view !== c.view) go(c.view);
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
// Plays the rest of the season (as the J jump plays it) and opens the Season journal with its report card.
export function demoEnd() {
  if (!demo || !state || modal.open) return;
  if (state.match || ui.closingMatch) {
    notify(t('demo.busy'), { type: 'error' });
    return;
  }
  const out = playToEnd(state);
  if (!out) return;
  save();
  arena.clear();
  go('season');
  notify(out === 'champion' ? t('demo.endChampion') : t('demo.endOut', { w: state.wins, l: state.losses }), {
    type: 'success',
    title: t('demo.jumpedTitle'),
  });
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
  landClose();
}
function landClose() {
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
  demo.step = at('close');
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
// The topic chapter's links: a part's screen, or the coach's inbox with an unexpected challenge (demoPlan.js demoEvent).
export function demoTopic(id) {
  const p = TOPIC.find(x => x.id === id);
  if (!demo || !p || modal.open) return;
  if (p.view) {
    go(p.view);
    return;
  }
  if (state.match || ui.closingMatch || state.finished) {
    notify(t('demo.busy'), { type: 'error' });
    return;
  }
  state.pendingEvent ??= demoEvent(state);
  save();
  showEvent();
}
// The accessibility chapter's live toggles: the real settings, so Settings shows the same and a second press undoes it.
export function demoA11y(kind) {
  if (!demo) return;
  const patch = a11yToggle(kind, getA11y(), demo.a11yBefore),
    st = storage();
  if (!patch) return;
  if (st) noteA11y(st);
  setA11y(patch);
  render();
}
// The outcomes chapter's game result closed: the demo coach has talked to the press, and the bracket shows where the
// season stands (instead of the press room and Home). Returns true when it took over (postgame.js postGame).
export function demoAfterResult() {
  if (!demo || CHAPTERS[demo.step].id !== 'outcomes' || !state || state.finished) return false;
  if (E.pressPending(state)) state.press = { week: state.week, questions: [], done: true };
  save();
  go('bracket');
  return true;
}
// The talk clock: pressing it starts the talk again at 0:00.
export function restartClock() {
  if (!demo) return;
  demo.clockStart = Date.now();
  tick();
}
const NOTES = { idle: 'demo.clockIdle', warn: 'demo.clockWarn', over: 'demo.clockOver' };
function clockParts() {
  const c = clockState(demo.clockStart, Date.now());
  return { ...c, note: NOTES[c.phase] ? t(NOTES[c.phase]) : '' };
}
// Each second the clock's own button is brought up to date; nothing else on the page is redrawn.
function tick() {
  const el = document.querySelector('.demo-guide .demo-clock');
  if (!demo || !el) return;
  const c = clockParts();
  el.dataset.phase = c.phase;
  el.querySelector('.demo-clock-time').textContent = c.text;
  el.querySelector('.demo-clock-note').textContent = c.note;
}
function startTicker() {
  clearInterval(ticker);
  ticker = setInterval(tick, 1000);
}
// Hide or show the demo card.
export function showDemoGuide(show) {
  demo.hidden = !show;
  render();
}
const pressed = on => `aria-pressed="${on}"`;
// What a chapter adds under its words.
function extras(id) {
  const a = getA11y();
  if (id === 'topic')
    return html`<ul class="demo-topic">
        ${TOPIC.map(
          p =>
            `<li>${btn(esc(t(`demo.topic.${p.id}`)), 'demo-topic', 'text-button', `data-id="${p.id}"`)}</li>`,
        ).join('')}
      </ul>`;
  const row = inner => `<div class="demo-actions">${inner}</div>`;
  if (id === 'rules')
    return row(btn(`${esc(t('top.help'))} · H`, 'rules', 'secondary small', 'aria-keyshortcuts="H"'));
  if (id === 'close')
    return row(btn(`${esc(t('demo.close'))} · C`, 'demo-close', 'secondary small', 'aria-keyshortcuts="C"'));
  if (id === 'outcomes')
    return row(
      btn(`${esc(t('demo.jump'))} · J`, 'demo-jump', 'secondary small', hintJ) +
        btn(esc(t('demo.end')), 'demo-end', 'secondary small'),
    );
  if (id === 'access')
    return row(
      btn(
        esc(t('demo.contrast')),
        'demo-a11y',
        'secondary small',
        `data-kind="contrast" ${pressed(a11yPressed('contrast', a, demo.a11yBefore))}`,
      ) +
        btn(
          esc(t('demo.bigText')),
          'demo-a11y',
          'secondary small',
          `data-kind="text" ${pressed(a11yPressed('text', a, demo.a11yBefore))}`,
        ) +
        btn(`${esc(t('top.settings'))} · O`, 'settings', 'secondary small', 'aria-keyshortcuts="O"'),
    );
  return '';
}
export function renderDemoGuide() {
  const el = document.createElement('div'),
    total = CHAPTERS.length,
    i = demo.step,
    id = CHAPTERS[i].id,
    last = i === total - 1;
  el.className = 'tutorial demo-guide';
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', t('demo.label'));
  if (demo.hidden) {
    el.classList.add('collapsed');
    el.innerHTML = btn(t('demo.show'), 'demo-show', 'primary small');
    app.append(el);
    return;
  }
  const c = clockParts(),
    title = n => t(`demo.ch.${CHAPTERS[n].id}.title`);
  el.innerHTML = html`
    <div class="demo-head">
      <span class="eyebrow">${esc(t('demo.kicker', { n: i + 1, total, time: slotText(i) }))}</span>
      <button class="demo-clock" data-action="demo-clock" data-phase="${c.phase}" aria-label="${esc(t('demo.clock'))}">
        <span class="demo-clock-time">${c.text}</span><span class="demo-clock-note">${esc(c.note)}</span>
      </button>
    </div>
    <h3>${esc(title(i))}</h3>
    <p>${esc(t(`demo.ch.${id}.body`))}</p>
    ${extras(id)}
    <nav class="demo-chapters" aria-label="${esc(t('demo.chapters'))}">
      ${CHAPTERS.map(
        (_, n) =>
          `<button class="demo-chapter" data-action="demo-go" data-step="${n}" aria-label="${esc(t('demo.chapter', { n: n + 1, title: title(n) }))}" title="${esc(title(n))}" ${n === i ? 'aria-current="step"' : ''}>${n + 1}</button>`,
      ).join('')}
    </nav>
    <div class="demo-nav">
      ${btn(esc(t('demo.back')), 'demo-back', 'secondary small', i ? '' : 'disabled')}
      ${btn(esc(last ? t('demo.finish') : t('demo.next')), last ? 'demo-exit' : 'demo-next', 'primary small')}
    </div>
    <div class="demo-foot">
      ${btn(esc(t('demo.restart')), 'demo-restart', 'text-button')}
      ${btn(esc(t('demo.hide')), 'demo-hide', 'text-button')}
      ${btn(esc(t('demo.exit')), 'demo-exit', 'text-button')}
    </div>`;
  app.append(el);
}
