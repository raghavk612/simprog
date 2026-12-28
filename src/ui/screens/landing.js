// Title screen: the gym fills the window, and a game's title lies over it. The brand lockup (crest, wordmark, school),
// the title in big italic type, and a short menu of plates: the lead tile (Continue with a save, holding the next game;
// New season without one), the secondary plates under it, and the tools (a bar across the foot on a laptop). New season opens the start form as a
// sheet, whose button is then the screen's one purple plate. Quit (its plate, or Escape) asks, saves the season and
// closes the window where the browser lets a page do that, else shows the end screen in the sheet's place, whose button
// leads back to the menu. views/title.js holds the menu's model, titleReel.js plays the highlight reel's overlays (the
// wipe on each cut, the lower third naming the move) and titlePad.js moves focus with the arrow keys and a controller.
import { getA11y, setPrefs } from '../../settings.js';
import { t, tu, translateError, formatNumber } from '../../i18n/index.js';
import { titleMatchup } from '../../title.js';
import { play } from '../../audio.js';
import * as E from '../../engine.js';
import { state, data, save, setState, setView, takeLateKits } from '../store.js';
import { html, btn, esc, hint, svg, TAB_ICONS } from '../markup.js';
import { stage, render, go } from '../shell.js';
import { startQuestionDefault, stopLessons, forgetLessonChapters } from '../tutorial.js';
import { clearPlan } from './prep.js';
import { arriveHome } from './hub.js';
import { confirmDialog } from '../dialogs.js';
import { notify, announceKits } from '../toast.js';
import { showEvent } from '../postgame.js';
import { arena, host, $ } from '../page.js';
import { titlePlates, matchupLine, titleWords, quitGame } from '../views/title.js';
import { announce } from '../../a11y.js';
import { startReel } from '../titleReel.js';
import { startPad } from '../titlePad.js';
// Multi-sport hook (another session owns this title screen): the sport tag and the sport group over the menu only.
import { DEFAULT_SPORT, sportById, allSports } from '../../sports/index.js';
import { pageSport } from '../../sports/saves.js';
import { sportTabsHtml } from '../views/sportPicker.js';
import { openSportPicker, loadingSport } from '../sport.js';
import { otherSport, titleCount } from '../../sports/screens.js';
import { recordText } from '../record.js';

const DEFAULT_DIFFICULTY = 'standard';
let titlePause = null; // { paused, rm } once the coach has pressed pause; rm is the reduced-motion setting at the time
let launching = false; // true while the camera flies from the title into the gym
let formOpen = false; // New season has opened the start form; kept here so a redraw keeps it open
let difficulty = DEFAULT_DIFFICULTY; // the start form's choice, kept here so a redraw keeps it
let gymShown = false; // the gym has drawn on the title once (menuFirst)
let ended = false; // Quit could not close the window: the end screen stands in the menu's place until Back
let quitting = false; // the quit's confirm is open or the window is closing
// The title gym shows a real season for the chosen difficulty when there is no save: built once per difficulty (seed 1), never saved.
let previews = {};

// The pause toggle follows reduced motion until the coach presses it, and again once that setting changes
// (WCAG 2.2.2: a way to stop the moving gym behind the menu).
const bgPaused = () => {
  if (ended) return true; // the end screen holds the gym still
  const rm = !!getA11y().reducedMotion;
  return titlePause?.rm === rm ? titlePause.paused : rm;
};
/** Whether the title's gym is held still by its pause (titleReel.js plays nothing then). */
export const titleBgPaused = () => bgPaused();
// Multi-sport hook: another sport's title has a still field backdrop and no gym (shell.js stage), so nothing behind it
// moves and its pause plate is not offered; neither is it with reduced motion, where the gym is already still.
const noPause = () => !!getA11y().reducedMotion || pageSport() !== DEFAULT_SPORT;
// The reference's school crest: a purple kangaroo in a clean white outline. Build the edge from the transparent
// school mark so it stays sharp at any title size; the original art remains the high-contrast fallback.
const CREST_SIZE = { w: 581, h: 433 }, // the picture's px
  CREST_EDGE = 10,
  CREST_ROOM = CREST_EDGE + 4; // room round the picture for its edge
const CREST = html`
  <svg class="tt-mark" viewBox="${-CREST_ROOM} ${-CREST_ROOM} ${CREST_SIZE.w + 2 * CREST_ROOM} ${CREST_SIZE.h + 2 * CREST_ROOM}" aria-hidden="true" focusable="false">
    <filter id="tt-crest-edges" filterUnits="userSpaceOnUse" x="${-CREST_ROOM}" y="${-CREST_ROOM}" width="${CREST_SIZE.w + 2 * CREST_ROOM}" height="${CREST_SIZE.h + 2 * CREST_ROOM}" color-interpolation-filters="sRGB">
      <feMorphology in="SourceAlpha" operator="dilate" radius="${CREST_EDGE}" result="outer"/>
      <feFlood class="tt-crest-edge"/><feComposite in2="outer" operator="in" result="edge"/>
      <feFlood class="tt-crest-purple"/><feComposite in2="SourceAlpha" operator="in" result="purple"/>
      <feMerge><feMergeNode in="edge"/><feMergeNode in="purple"/></feMerge>
    </filter>
    <image class="tt-mark-art" href="${import.meta.env.BASE_URL}images/kangs-logo-white.png" width="${CREST_SIZE.w}" height="${CREST_SIZE.h}" filter="url(#tt-crest-edges)"/>
  </svg>`;
// The swoosh under the title: a stroke that thins to a point at each end, and a lighter one inside it.
const SWOOSH = html`
  <svg class="tt-swoosh" viewBox="0 0 400 26" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path d="M0 25C80 6 210 -3 400 6C230 9 100 15 0 25Z"/>
    <path class="tt-swoosh-core" d="M50 15.5C130 6 230 2 350 5C235 6 145 9.5 50 15.5Z"/>
  </svg>`;
// The way forward's double chevron, and a line icon before each of the other plates' names (decoration: the name
// beside it says the same).
const CHEVRON = svg('<path d="M5 5l7 7-7 7M12.5 5l7 7-7 7"/>', 'tt-chev');
const ICONS = {
  'new-season-form':
    '<rect x="3.5" y="5" width="17" height="15.5" rx="1.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  'demo-start': '<path d="M7 4.5v15l12.5-7.5z"/>',
  rules:
    '<path d="M12 6.6C10 5.2 7 4.7 3 5.1v13c4-.4 7 .1 9 1.5 2-1.4 5-1.9 9-1.5v-13c-4-.4-7 .1-9 1.5zM12 6.6v13"/>',
  credits: TAB_ICONS.team,
  import: '<path d="M12 15.5V4M7.5 8.5L12 4l4.5 4.5M4 15v4.5h16V15"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M12 2.8l1.2 2.6 2.4.9 2.6-1.1 1.6 1.6-1.1 2.6.9 2.4 2.6 1.2-2.6 1.2-.9 2.4 1.1 2.6-1.6 1.6-2.6-1.1-2.4.9-1.2 2.6-1.2-2.6-2.4-.9-2.6 1.1-1.6-1.6 1.1-2.6-.9-2.4L2.8 12l2.6-1.2.9-2.4-1.1-2.6 1.6-1.6 2.6 1.1 2.4-.9z"/>',
  'title-pause': '<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7M14 8.5v7"/>',
  quit: '<path d="M12 3v9M6.8 6.4a8 8 0 1010.4 0"/>',
};

// The game the lead tile leads to: "Game 1 of 17 · vs Bothell · 0–0" (escaped: the opponent is the data's).
// Multi-sport hook: another sport's season writes its record as every other line does, its ties or draws counted
// (record.js recordText: "1–3–0", "0–2–2"); basketball's line is views/title.js matchupLine's, as it was.
const gameLine = m => {
  const words = {
    game: t('landing.nextGame', { n: formatNumber(m.game), total: formatNumber(m.games) }),
    vs: m.opponent ? t('landing.vs', { team: m.opponent }) : '',
  };
  return esc(
    m.continuing && otherSport(state)
      ? [words.game, words.vs, recordText(state)].filter(Boolean).join(' · ')
      : matchupLine(m, words),
  );
};
// The game the title is about (title.js titleMatchup). Multi-sport hook: before a season exists, another sport counts
// the games of the season it would start, its playoff rounds too (sports/screens.js titleCount), as its hub does once
// it has; basketball's is titleMatchup's, as it was.
const matchupOf = level => {
  const m = titleMatchup(state, data, level);
  return state || pageSport() === DEFAULT_SPORT ? m : titleCount(m, titlePreview(level));
};
// The lead tile: the way forward and, under its name, the game it leads to.
function leadTile(action, label, m, primary, extra = '') {
  const line = gameLine(m);
  return html`
    <button class="tt-plate tt-lead ${primary ? 'primary' : 'secondary'}" data-action="${action}" ${extra}>
      <span class="tt-shine" aria-hidden="true"></span>
      <span class="tt-lead-name">${label}</span>${' '}
      ${line ? `<span class="tt-lead-game">${line}</span>` : ''}
      ${CHEVRON}
    </button>`;
}
// A secondary or quiet plate, its icon before its name; a start form that is open marks New season as selected (never
// purple).
const plate = (label, action, cls, extra = '') =>
  btn(
    `${svg(ICONS[action], 'tt-ico')}<span class="tt-label">${label}</span>`,
    action,
    `tt-plate ${cls}`,
    extra,
  );
const PLATES = {
  'new-season-form': cls =>
    plate(
      t('landing.newSeason'),
      'new-season-form',
      cls,
      `aria-expanded="${formOpen}" aria-controls="start-sheet"`,
    ),
  'demo-start': cls => plate(t('landing.demo'), 'demo-start', cls),
  rules: cls => plate(t('landing.howTo'), 'rules', cls),
  credits: cls => plate(t('side.credits'), 'credits', cls),
  import: cls => plate(t('landing.import'), 'import', cls),
  settings: cls => plate(t('top.settings'), 'settings', cls, hint('settings')),
  quit: cls => plate(t('landing.quit'), 'quit', cls),
  // The pause keeps one name and says whether it is on with aria-pressed (never both a changing name and a state).
  // With reduced motion the gym is already still: no pause plate (syncTitlePause shows it again).
  'title-pause': cls =>
    plate(
      t('landing.pauseBg'),
      'title-pause',
      cls,
      `aria-pressed="${bgPaused()}"${noPause() ? ' hidden' : ''}`,
    ),
};
// A row of choice plates: real radio buttons, each drawn as a plate (the arrow keys move between them as in any radio
// group). `options` are [value, name, line under it].
const choices = (name, legend, options, picked) => html`
  <fieldset class="tt-choice">
    <legend>${legend}</legend>
    <div class="tt-opts">
      ${options
        .map(
          ([value, label, line]) => html`
            <label class="tt-opt">
              <input type="radio" name="${name}" value="${value}" ${value === picked ? 'checked' : ''}>
              <span class="tt-opt-face"><b>${label}</b>${line ? `<small>${line}</small>` : ''}</span>
            </label>`,
        )
        .join('')}
    </div>
  </fieldset>`;
// The start form, as a sheet: the coach's name, the team to coach (the difficulty), a season code, and whether to be
// walked through the first game. Its button is the purple plate while it is open.
function startSheet(ask) {
  return html`
    <section class="tt-sheet" id="start-sheet" aria-labelledby="start-title" ${formOpen ? '' : 'hidden'}>
      <header class="tt-sheet-head">
        <h2 id="start-title">${tu('landing.newSeason')}</h2>
        ${btn(t('landing.back'), 'start-close', 'tt-plate tt-back')}
      </header>
      <form id="start-form">
        <label class="tt-field" for="coach">${t('landing.name')}</label>
        <input id="coach" name="coach" maxlength="32" placeholder="${esc(t('landing.namePlaceholder'))}" required autocomplete="given-name">
        ${choices(
          'difficulty',
          t('landing.challenge'),
          Object.keys(E.DIFFICULTIES).map(k => [k, t(`difficulty.${k}`), t(`tier.${k}`)]),
          difficulty,
        )}
        ${
          sportById(pageSport()).lessons === false
            ? '' // multi-sport hook: the lessons are basketball's, so another sport's form does not ask about them
            : choices(
                'tips',
                t('landing.ask'),
                [
                  ['lessons', t('landing.askNo')],
                  ['tips', t('landing.askYes')],
                ],
                ask,
              )
        }
        <details class="code-toggle">
          <summary>${t('code.toggle')}</summary>
          <label class="tt-field" for="code">${t('code.field')}</label>
          <input id="code" name="code" maxlength="16" placeholder="${esc(t('code.placeholder'))}" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="code-hint"><small id="code-hint" class="code-hint">${t('code.hint')}</small>
        </details>
        <button class="tt-plate tt-go primary launch" type="submit">${t('landing.start')}${CHEVRON}</button>
      </form>
    </section>`;
}
// The end screen, in the start form's place, when Quit could not close the window: the season is saved, the tab can
// be closed, and its one button goes back to the menu (so does Escape, or a controller's B).
const endSheet = () => html`
  <section class="tt-sheet tt-end" id="quit-end" aria-labelledby="quit-title">
    <header class="tt-sheet-head"><h2 id="quit-title">${tu('quit.title')}</h2></header>
    ${state ? `<p class="tt-end-line">${t('quit.saved')}</p>` : ''}
    <p class="tt-end-line">${t('quit.close')}</p>
    ${btn(`${t('quit.back')}${CHEVRON}`, 'quit-back', 'tt-plate tt-go primary')}
  </section>`;
// The gym comes first in the markup and fills the window; everything else lies over it. The scrim keeps the words
// readable over whatever the camera shows; the reel's wipe and the lower third are decoration (aria-hidden).
export function landing() {
  const m = matchupOf(difficulty),
    menu = titlePlates({ hasSave: !!state, formOpen }),
    [lineA, lineB] = titleWords(tu('landing.titleA'), tu('landing.titleB')),
    word = (w, i, cls = '') => `<span class="tt-w${cls}" style="--i:${i}">${esc(w)}</span>`;
  return html`
    <main class="landing tt${formOpen || ended ? ' tt-form' : ''}" id="main">
      <div class="tt-stage">${stage('title-arena', { controls: false })}</div>
      <span class="tt-scrim ka-scrim" aria-hidden="true"></span>
      <div class="tt-fx" aria-hidden="true"><i class="tt-wipe"></i><i class="tt-wipe tt-wipe-2"></i></div>
      <div class="tt-brand">
        ${CREST}
        <div class="tt-brand-words">
          <b class="gb-word">KANGS</b>
          <span class="tt-school">${tu('landing.school')}</span>
          <span class="tt-sport"><span>${tu(sportById(pageSport()).labelKey)}</span></span>
        </div>
      </div>
      <h1 class="tt-title" tabindex="-1">
        <span class="tt-line">${lineA.map((w, i) => word(w, i, ' tt-w-a')).join(' ')}</span>${' '}
        <span class="tt-line tt-line-b">${lineB.map(w => word(w, lineA.length, ' tt-w-b')).join(' ')}</span>
        ${SWOOSH}
      </h1>
      ${sportTabsHtml({ current: pageSport(), sports: allSports(), loading: loadingSport() })}
      <nav class="tt-menu" aria-label="${esc(t('landing.menu'))}">
        <div class="tt-row tt-row-lead">
          ${
            state
              ? leadTile('continue', t('landing.continueSeason'), m, menu.primary === 'continue')
              : leadTile(
                  'new-season-form',
                  t('landing.newSeason'),
                  m,
                  menu.primary === 'new-season-form',
                  `aria-expanded="${formOpen}" aria-controls="start-sheet"`,
                )
          }
        </div>
        <div class="tt-row tt-row-alt">${menu.alt.map(a => PLATES[a]('tt-alt secondary')).join('')}</div>
        <div class="tt-row tt-row-quiet">${menu.quiet.map(a => PLATES[a]('tt-quiet-plate')).join('')}</div>
      </nav>
      ${ended ? endSheet() : startSheet(startQuestionDefault())}
      <div class="tt-third" aria-hidden="true" hidden><span class="tt-third-who"></span><b class="tt-third-move"></b><i class="tt-third-slash"></i></div>
      <footer class="tt-foot"><span>${tu('landing.footerNote')}</span></footer>
    </main>`;
}
// After each draw of the title (shell.js render): the gym's pause, the reel's overlays and the controller start (each
// once; they stop by themselves when the title is left), and the lead plate takes focus when the title has just opened.
export function mountTitle(redrawn) {
  if (!gymShown && $('#arena')) menuFirst(); // multi-sport hook: another sport's title holds no gym to show
  syncTitlePause();
  startReel({ paused: bgPaused, opened: !redrawn });
  startPad({ close: closeStartForm, onQuit: quitTitle, onView: openSportPicker });
  if (!redrawn) $('.tt-lead')?.focus({ preventScroll: true });
}
// The first time the title opens, the menu paints before the gym draws. The gym's first frame compiles its shaders,
// and a frame's drawing runs before the page paints, so the menu would wait on it; instead the gym's host stays hidden
// for the title's first two frames (a hidden host draws nothing: arena.frame), then shows. The mark says when.
function menuFirst() {
  gymShown = true;
  host.hidden = true;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (document.body.dataset.view === 'landing' && $('#arena')) host.hidden = false;
      performance.mark('kangs-title-gym');
    }),
  );
}
export function syncTitlePause() {
  arena.setTitlePaused(bgPaused());
  const off = noPause();
  document.querySelectorAll('[data-action="title-pause"]').forEach(b => {
    b.setAttribute('aria-pressed', String(bgPaused()));
    b.hidden = off; // the gym is already still (reduced motion), or there is none (another sport): no pause button
  });
}
export function toggleTitlePause() {
  titlePause = { paused: !bgPaused(), rm: !!getA11y().reducedMotion };
  syncTitlePause();
}
// "New season": opens the start form's sheet, or closes it (and with it, which plate is purple).
export function toggleStartForm() {
  formOpen = !formOpen;
  render();
  if (formOpen) $('#coach')?.focus();
  else $('.tt-menu [data-action="new-season-form"]')?.focus();
}
// The sheet's Back, Escape, or a controller's B; on the end screen they go back to the menu.
export function closeStartForm() {
  if (ended) leaveEnd();
  else if (formOpen) toggleStartForm();
}
// Quit (its plate, or Escape on the menu): asks, saves the season, then closes the window. A browser closes only a window
// a script opened (or an installed app's), and ignores the call otherwise, so a window still open a moment later gets
// the end screen. views/title.js quitGame holds the order.
export async function quitTitle() {
  if (quitting || launching || ended) return;
  quitting = true;
  try {
    await quitGame({
      confirm: () => confirmDialog(t(state ? 'quit.askSaved' : 'quit.ask'), { yes: t('quit.yes') }),
      save: () => state && save(),
      close: () => window.close(),
      wait: () => new Promise(r => setTimeout(r, QUIT_WAIT)),
      isClosed: () => window.closed,
      showEnd: () => {
        ended = true;
        formOpen = false;
        render();
        syncTitlePause();
        $('#quit-end [data-action="quit-back"]')?.focus();
        announce(`${t('quit.title')}. ${state ? `${t('quit.saved')} ` : ''}${t('quit.close')}`);
      },
    });
  } finally {
    quitting = false;
  }
}
const QUIT_WAIT = 250; // ms: how long a window that is closing has before the end screen is drawn instead
// The end screen's Back: the menu again, its gym moving as before, Quit focused.
export function leaveEnd() {
  if (!ended) return;
  ended = false;
  render();
  syncTitlePause();
  $('.tt-menu [data-action="quit"]')?.focus();
}
// The start form's team: the title gym previews that team's first game while there is no save.
export function pickDifficulty(value) {
  if (!E.DIFFICULTIES[value]) return;
  difficulty = value;
  if (state) return;
  arena.update(titlePreview(value));
  const line = $('.tt-lead-game');
  if (line) line.innerHTML = gameLine(matchupOf(value));
}
// Start / Continue: with motion on, the menu slides out while the camera flies into the gym; with reduced motion there is no wait.
async function leaveTitle() {
  const l = $('.landing');
  if (!arena.motion || !l) return;
  l.classList.add('leaving');
  l.inert = true;
  await arena.flyIn(900);
}
// If anything after leaveTitle fails, the menu comes back so the coach can try again.
function restoreTitle() {
  arena.endFly();
  const l = $('.landing');
  if (l) {
    l.classList.remove('leaving');
    l.inert = false;
  }
}
// The start form: a new season, from a season code if one is given. The answer to "Have you coached a KANGS season
// before?" sets the assistant coach's tips (lessons or tips only); a new coach plays game 1 before the preseason break.
export async function startSeason(form) {
  if (launching) return;
  const f = new FormData(form);
  const raw = String(f.get('code') || '').trim(),
    code = raw ? E.parseSeasonCode(raw) : null;
  if (raw && !code) {
    notify(t('code.invalid'), { type: 'error' });
    play('error');
    const d = $('#code')?.closest('details');
    if (d) d.open = true;
    $('#code')?.focus();
    return;
  }
  launching = true;
  try {
    if (state && !(await confirmDialog(t('confirm.replace'), { yes: t('confirm.replaceYes'), danger: true })))
      return;
    await leaveTitle();
    formOpen = false;
    difficulty = DEFAULT_DIFFICULTY;
    setState(
      sportById(pageSport()).createGame(
        data,
        f.get('coach'),
        code ? code.difficulty : f.get('difficulty'),
        code ? code.seed : undefined,
      ),
    );
    E.autoLineup(state);
    const tips = f.get('tips') === 'tips' ? 'tips' : 'lessons',
      asked = f.get('tips') !== null; // multi-sport hook: a sport without the lessons has no such question, and changes none
    // "No, show me as I go": the preseason break waits until after game 1, and every chapter shows again.
    if (asked && tips === 'lessons') {
      state.deferPre = true;
      forgetLessonChapters();
    }
    if (asked) setPrefs({ tips });
    stopLessons();
    clearPlan();
    save();
    play('whistle');
    setView('hub');
    render();
    arena.setView('broadcast');
    arriveHome();
    $('main h1')?.focus({ preventScroll: true });
  } catch (err) {
    restoreTitle();
    play('error');
    notify(translateError(err.message), { type: 'error' });
  } finally {
    launching = false;
  }
}
// Continue on the title screen (with the fly-in, then Home's panels arriving over the court), or the `home` action: both
// open Home.
export async function enterSeason(fromTitle) {
  if (launching) return;
  play('uiClick');
  try {
    if (fromTitle) {
      launching = true;
      await leaveTitle();
    }
    formOpen = false;
    go('hub');
    if (fromTitle) arriveHome();
  } catch (err) {
    restoreTitle();
    throw err;
  } finally {
    launching = false;
  }
  if (!fromTitle) return;
  const kits = takeLateKits();
  if (kits.length) announceKits(kits);
  if (state?.pendingEvent) showEvent();
}
export function titlePreview(level = difficulty) {
  return data && E.DIFFICULTIES[level]
    ? (previews[level] ??= sportById(pageSport()).createGame(data, 'Coach', level, 1))
    : null;
}
// New season data arrived: the previews are rebuilt from it when next needed.
export function clearPreviews() {
  previews = {};
}
