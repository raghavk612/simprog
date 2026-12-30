// Shop pages: Tryouts, Staff, Skill tree and Gear (the locker room is in locker.js). Open at any time; the three breaks
// (preseason, midseason, playoffs) walk through them.
import { t, formatNumber } from '../../i18n/index.js';
import { skillTreeCard, skillSheet, selectSkill, skillNeighbour, skillModel } from '../../skillsView.js';
import { gearBody, gearFilter as knownFilter } from '../../gearView.js';
import * as E from '../../engine.js';
import { play } from '../../audio.js';
import { announce } from '../../a11y.js';
import { html, header, pill, signed, LOGO_WHITE } from '../markup.js';
import { state, save, ui } from '../store.js';
import { perSeason } from '../screenState.js';
import { render } from '../shell.js';
import { notify } from '../toast.js';
import { avatar } from '../avatar.js';
import { $, app, modal } from '../page.js';
import { show } from '../dialogs.js';
import { layoutMode } from '../layoutMode.js';
import { MOTION_MS, afterMotion, countTo, playOnce, reducedMotion, tween } from '../uiMotion.js';
import { staffHtml } from '../views/staff.js';
import { staffSceneHtml } from '../views/staffScene.js';
import { tryoutsHtml, tryoutCards, tryoutCardHtml } from '../views/tryouts.js';
import { hiddenPages, nameKey, sportEntry } from '../../sports/screens.js';

// Tryouts: the scouting board (views/tryouts.js). Scout and Sign are secondary plates: the page's one primary action is
// top right (leaving the break, or the week's next step). The plate at the top says what the team needs; each tile
// shows the tryout's card with his OVR on the roster's scale and how he compares with the starter he would have to
// beat (shopFit.js), so "would he start?" is answered here.
const CREST = `<img src="${LOGO_WHITE}" alt="" decoding="async">`;
// A page the sport being played does not have (src/sports/screens.js hiddenPages: football has no skill tree and no
// jerseys): its header, which has the way back and the docked way forward, and the reason in the sport's own words
// (<names>.hidden.<reason>). No hub or break leads here.
export const hiddenPage = (route, reason) => html`
  ${header(t(`nav.${route}`))}
  <section class="sp-none"><h2>${t('sportScreens.notHere')}</h2><p>${t(nameKey(sportEntry(state), 'hidden', reason))}</p></section>`;
export function recruit() {
  const full = state.players.length >= E.rosterMax(state),
    max = E.rosterMax(state),
    // basketball's line names its fifteen; another sport's roster has its own most
    spots =
      max === E.ROSTER_MAX
        ? t('roster.spots', { n: state.players.length })
        : t('sportScreens.spots', { n: formatNumber(state.players.length), max: formatNumber(max) });
  return html`
    ${header(t('nav.recruit'), t('recruit.intro'))}
    <div class="toolbar">
      ${pill(spots)}${full ? `<span class="toolbar-note">${t('recruit.full')}</span>` : ''}
    </div>
    ${tryoutsHtml(state, { blocked: shopBlocked(), avatar, crest: CREST })}`;
}
// Scouting lands: the card render() has just drawn face up plays its reveal once. The outcome is in the save and on
// the page before anything moves; the reveal only lays a face-down copy over the card and turns it. Its pieces
// (css/tryouts.css): the copy shakes, a beam in the tier's colour rises behind it, and the card turns over, all inside
// --t-reveal; from the middle of the turn, when the card shows its face, what scouting has told counts in: the
// potential up from his skill, and the work ethic a star at a time. The OVR never moves: the coach knew it already
// (ruling R86). The Skip tag and any input end it at its end state (uiMotion.js); reduced motion never starts it, and
// Fewer flashes leaves the beam out.
// Focus goes to his name, never to a plate: a key pressed to hurry the reveal, or held through it, must not sign him.
// The notification that says what was found comes when the reveal ends (at once where nothing plays), so the figures
// are said once and not before the card shows them.
const REVEAL_COUNT_MS = 700,
  REVEAL_FACE_MS = MOTION_MS.feedback; // the shake and half the turn: the face shows from here
export function scoutLanded(id) {
  const card = tryoutCards(state, shopBlocked()).find(c => String(c.id) === String(id));
  if (!card?.traits) return;
  const tile = [...app.querySelectorAll('.ty-tile')].find(x => x.dataset.id === String(id)),
    name = tile?.querySelector('.ty-name'),
    told = () =>
      notify(t('scoutP.result', { name: card.name, n: card.traits.ceil, k: card.traits.work }), {
        type: 'success',
        icon: 'film',
        title: t('scoutP.toastTitle'),
        chips: [signed(-E.SCOUT_COST, t('toast.tokens'))],
      });
  if (name) {
    name.tabIndex = -1;
    name.focus({ preventScroll: true });
  }
  if (!tile || reducedMotion()) return told();
  playReveal(tile, card, told);
}
// The reveal itself, on a tile whose card is face up. `onEnd` runs once when it is over, by itself or on an input.
function playReveal(tile, card, onEnd) {
  const stage = tile.querySelector('.ty-stage'),
    pot = stage.querySelector('.ty-pot'),
    stars = stage.querySelector('.ty-stars'),
    from = Math.min(Math.round(card.player.skill), card.traits.ceil);
  stage.insertAdjacentHTML(
    'beforeend',
    html`
      <div class="ty-fx" aria-hidden="true">
        <i class="ty-beam"></i>${tryoutCardHtml(card, { avatar, crest: CREST }, { face: 'down' })}
      </div>`,
  );
  tile.insertAdjacentHTML(
    'beforeend',
    `<button class="ty-skip" data-action="scout-skip">${t('scoutP.skip')}</button>`,
  );
  const fx = stage.querySelector('.ty-fx'),
    skip = tile.querySelector('.ty-skip');
  fx.inert = true;
  playOnce(stage, 'ty-flash');
  playOnce(stage, 'ty-reveal', { onEnd: () => fx.remove() });
  // The stars come in one at a time over the count's time (tryouts.css reads it from --ty-count).
  stars.style.setProperty('--ty-count', `${REVEAL_COUNT_MS}ms`);
  playOnce(stars, 'ty-count');
  // The potential waits at his skill until the card shows its face, then counts; an input before that shows it at once.
  pot.textContent = formatNumber(from);
  afterMotion(REVEAL_FACE_MS, natural => countTo(pot, from, card.traits.ceil, natural ? REVEAL_COUNT_MS : 0));
  // Skip stays until the last figure has counted.
  afterMotion(REVEAL_FACE_MS + REVEAL_COUNT_MS, () => {
    skip.remove();
    onEnd();
  });
}
// What stops any Shop purchase right now, before tokens: the season's end, a game in progress, or the coach's inbox.
const shopBlocked = () =>
  state.finished
    ? t('office.seasonDone')
    : state.match
      ? t('office.gameActive')
      : state.pendingEvent
        ? t('office.inboxFirst')
        : '';
// Gear: buy items with tokens and choose who wears them. Whose loadout is shown and the shop filter (everything, one
// slot's pieces, or what is owned: an empty loadout slot sets its own) are the season's screen state (screenState.js),
// not in the save.
export function gear() {
  return `${header(t('nav.gear'), t('gear.intro'))}${gearBody(state, perSeason.gearPlayer, perSeason.gearFilter, { avatar })}`;
}
export function setGearPlayer(id) {
  perSeason.gearPlayer = id;
  render();
}
export function setGearFilter(f) {
  perSeason.gearFilter = knownFilter(f);
  render();
}
// The skill tree: unlock new moves with tokens (the tree itself is drawn by skillsView.js, and laid out by skills.css).
export function skillsView() {
  const hidden = hiddenPages(state).skills;
  if (hidden) return hiddenPage('skills', hidden);
  return `${header(t('nav.skills'))}${skillTreeCard(state)}`;
}
// A phone held upright has no room for the detail panel, so a move's detail opens as a bottom sheet; a phone on its
// side lays the lanes out as rows. Read from the window, as layoutMode.js does for <html>'s data-mode and data-facing,
// so it is right inside a resize too.
const layoutNow = () => layoutMode({ width: window.innerWidth, height: window.innerHeight });
const sheetLayout = () => {
  const { mode, facing } = layoutNow();
  return mode === 'compact' && facing === 'upright';
};
const lanesAxis = () => {
  const { mode, facing } = layoutNow();
  return mode === 'compact' && facing === 'sideways' ? 'right' : 'up';
};
const skillSheetOpen = () =>
  modal.open && modal.classList.contains('sheet') && !!modal.querySelector('.st-detail');
const showSkillSheet = () => show(skillSheet(state), { sheet: true });
// Turning the phone onto its side puts the panel back on the page, so the sheet goes.
window.addEventListener('resize', () => {
  if (skillSheetOpen() && !sheetLayout()) modal.close();
});
// Selecting a move shows it in the detail panel; focus follows so the tree stays one Tab stop.
function selectMove(key) {
  selectSkill(key, state);
  render();
  $(`#skill-${key}`)?.focus({ preventScroll: true });
}
// A click or tap on a move selects it, and on an upright phone opens its sheet (which gives focus back to the move when
// it closes: dialogs.js).
export function pickSkill(key) {
  selectMove(key);
  if (sheetLayout()) showSkillSheet();
}
// Arrow keys walk the tree from the focused move (roving focus), along the lanes as the layout shows them.
export function onSkillKey(e) {
  const n = e.target.closest?.('.st-node');
  if (!n || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = skillNeighbour(n.dataset.key, e.key, lanesAxis(), state);
  if (!k) return;
  e.preventDefault();
  selectMove(k);
}
// `held` says the coach pressed and held the button (hold.js), not that a click was asked about and answered Yes.
export function unlockSkill(key, { held = false } = {}) {
  // the tree is the save's sport's (skillsView.js skillModel): a sport's own learns through its season layer
  const tree = skillModel(state),
    node = tree.all.find(n => n.key === key),
    before = state.tokens,
    inSheet = skillSheetOpen();
  (tree.learn ?? E.unlockSkill)(state, key);
  selectSkill(key, state);
  save();
  play('signing');
  const name = tree.name(key),
    title = tree.word('unlockedTitle');
  notify(tree.word('unlockedMsg', { move: name }), {
    type: 'success',
    icon: 'ball',
    title,
    chips: [signed(-node.cost, t('toast.tokens'))],
  });
  announce(`${title}: ${name}`);
  ui.skillFx = key;
  render();
  // The hold button is gone, so focus goes to the move; in the sheet, which now shows the move as known, to its close
  // button (the sheet hands focus to the move when it closes).
  if (inSheet) {
    showSkillSheet();
    modal.querySelector('.close')?.focus({ preventScroll: true });
  } else $(`#skill-${key}`)?.focus({ preventScroll: true });
  celebrate(key, before, { inSheet, held });
}
// The unlock celebration, on the page render() has just drawn in its end state: a burst at the move's badge and the
// badge flipping to full colour (on the tree, and on the panel or the sheet), its segment of the progress ticking, the
// count popping, the tokens counting down, then the path to the next move drawing and that move popping to available.
// Where the page's panel shows the move's lane (a laptop), its segment there ticks too and the tile of the move it
// leads to pops with that move.
// skills.css times the pieces inside --t-celebrate. Every piece is a class that plays once (playOnce) or a count, so
// none blocks input, any input ends them all at their end state, and reduced motion shows that state at once.
// On an upright phone the sheet hides the tree, so after a hold it closes once the badge has flipped, to show the rest,
// unless the coach has pressed anything by then. It stays open after an unlock that was asked about (assistive tech:
// reading on from the dialog sends no press to cancel a close, which would cut the announcement short) and under
// reduced motion (there is nothing to show).
const SHEET_CLOSE_MS = 900;
function celebrate(key, tokensBefore, { inSheet, held }) {
  const next = skillModel(state).all.find(n => n.requires === key)?.key;
  // The move's badge on the tree, and its big one where it shows: in the sheet, or else in the page's panel.
  for (const badge of [
    $(`#skill-${key} .st-badge`),
    (inSheet ? modal : app).querySelector('.st-badge-big'),
  ]) {
    playOnce(badge, 'st-burst');
    playOnce(badge, 'st-flip');
  }
  playOnce($(`.st-segs i[data-key="${key}"]`), 'st-tick');
  playOnce($('.st-n'), 'pop');
  countTo($('.st-tokens-n'), tokensBefore, state.tokens);
  playOnce($(`.st-path[data-from="${key}"]`), 'draw');
  if (next) playOnce($(`#skill-${next}`), 'st-pop');
  // The panel's lane: only where it is drawn (it has boxes), so a class never waits out its time on a hidden element.
  // Asked of its boxes, not checkVisibility(), which Safari has only from 17.4.
  const lane = app.querySelector('.st-detail .st-more');
  if (lane?.getClientRects().length) {
    playOnce(lane.querySelector(`.st-meter-segs i[data-key="${key}"]`), 'st-tick');
    if (next) playOnce(lane.querySelector(`button.st-leads[data-key="${next}"]`), 'st-pop');
  }
  const closeSheet =
    inSheet && held && !reducedMotion()
      ? setTimeout(() => {
          if (ui.skillFx === key && skillSheetOpen()) modal.close();
        }, SHEET_CLOSE_MS)
      : 0;
  // Over: at its natural end, or at once on any input (uiMotion.js finishAll ends this tween with the rest).
  tween(MOTION_MS.celebrate, p => {
    if (p < 1 || ui.skillFx !== key) return;
    ui.skillFx = null;
    clearTimeout(closeSheet);
  });
}
// Staff: the office behind the page, with the props of the upgrades the save owns lit (views/staffScene.js), then the
// coaches' cards and the upgrades' tiles (views/staff.js). Hire and Buy are secondary plates; the page's one purple
// button is the docked way forward. The office looks out on a basketball court, so a sport whose entry says
// `art.office: false` (soccer, football) has the plain page every other Shop page of its is.
export function staffView() {
  const room =
    sportEntry(state).art?.office === false
      ? ''
      : staffSceneHtml(state.upgrades ?? [], import.meta.env.BASE_URL);
  return `${room}${header(t('nav.staff'))}${staffHtml(state, { blocked: shopBlocked() })}`;
}
// A hire or a purchase lands: the card render() has just drawn in its new state pops once and its gold stamp bursts
// (the stamp, not the medal on the art, whose box would clip the sparks). playOnce plays neither under reduced motion,
// no burst under Fewer flashes, and any input ends both.
export function staffLanded(key) {
  const card = [...app.querySelectorAll('.sf-card')].find(c => c.dataset.key === key);
  if (!card) return;
  playOnce(card, 'pop');
  playOnce(card.querySelector('.sf-stamp'), 'burst');
}
