// Shop pages: Tryouts, Staff, Skill tree and Gear (the locker room is in locker.js). Open at any time; the three breaks
// (preseason, midseason, playoffs) walk through them.
import { tu, t } from '../../i18n/index.js';
import { tv } from '../../narrative.js';
import { skillTreeCard, skillSheet, selectSkill, skillNeighbour } from '../../skillsView.js';
import { gearBody } from '../../gearView.js';
import * as E from '../../engine.js';
import { play } from '../../audio.js';
import { announce } from '../../a11y.js';
import { html, header, pill, esc, btn, signed } from '../markup.js';
import { state, save, ui } from '../store.js';
import { render } from '../shell.js';
import { notify } from '../toast.js';
import { avatar } from '../avatar.js';
import { $, app, modal } from '../page.js';
import { show } from '../dialogs.js';
import { layoutMode } from '../layoutMode.js';
import { MOTION_MS, countTo, playOnce, reducedMotion, tween } from '../uiMotion.js';
import { prospectFit, fitLine, teamNeeds, needsLine, shortText } from '../../shopFit.js';
import { staffHtml } from '../views/staff.js';
import { tierChipHtml, rateClass } from '../views/tier.js';
import { tierOf } from '../../tiers.js';

// Tryouts. Each card's buttons are secondary: the page's one primary action is top right (leaving the break, or the
// week's next step). The line at the top says what the team needs; each card shows the prospect's OVR on the roster's
// scale and how he compares with the starter he would have to beat (shopFit.js), so "would he start?" is answered here.
// The card carries that overall's tier (data-tier and the chip under the number: theme.css, "Ratings"), and its skill,
// energy and rating chips take the single ratings' colours.
export function recruit() {
  const full = state.players.length >= E.ROSTER_MAX,
    blocked = shopBlocked(),
    need = teamNeeds(state),
    weak = need?.rating.key;
  return html`
    ${header(t('nav.recruit'), t('recruit.intro'))}
    <div class="toolbar">
      ${pill(t('roster.spots', { n: state.players.length }))}${full ? `<span class="toolbar-note">${t('recruit.full')}</span>` : ''}
    </div>
    <div class="tryouts">
    ${state.pool.length && need ? `<p class="team-needs" role="note">${esc(needsLine(state))}</p>` : ''}
    <div class="cards three">
      ${
        state.pool
          .map(p => {
            const fit = prospectFit(state, p),
              r = E.ratings(p),
              signWhy = blocked || (full ? t('recruit.fullShort') : shortText(state, p.cost)),
              signShort = !blocked && !full && !!signWhy;
            return html`
              <section class="card recruit" data-tier="${tierOf(fit.ovr)}">
                <div class="prospect-jersey-stage" data-prospect="${p.id}" aria-hidden="true">
                  <span class="prospect-jersey">${p.number}</span>
                </div>
                <b class="sq-ovr recruit-ovr" title="${esc(t('rv.overall'))}"><small>${t('rv.ovr')}</small> ${fit.ovr}${tierChipHtml(fit.ovr, { label: true })}</b>
                <span class="eyebrow">${tu('recruit.tryout', { pos: esc(tv(p.position)) })}</span>
                <h2>${esc(p.name)}</h2>
                <p class="recruit-fit${fit.starts ? ' starts' : ''}">${esc(fitLine(state, p))}</p>
                <div class="effect-list">
                  <span>${t('roster.skill')} <b class="${rateClass(p.skill)}">${p.skill}</b></span><span>${t('roster.energy')} <b class="${rateClass(p.energy)}">${p.energy}</b></span><span>${t('roster.gpa')} <b>${p.gpa}</b></span>${weak ? `<span title="${esc(t(`rv.${weak}T`))}">${t(`rv.${weak}`)} <b class="${rateClass(r[weak])}">${r[weak]}</b></span>` : ''}
                </div>
                ${scoutRow(p, blocked, signWhy)}
                ${btn(t('recruit.sign', { cost: p.cost }), 'recruit', 'secondary wide', `data-id="${p.id}" aria-label="${esc(t('recruit.signAria', { name: p.name, cost: p.cost }))}" ${signWhy ? `disabled aria-describedby="sign-why-${p.id}"` : ''}`)}
                ${signWhy ? `<small id="sign-why-${p.id}"${signShort ? ' class="need-tokens"' : ''}>${esc(signWhy)}</small>` : ''}
              </section>`;
          })
          .join('') || `<section class="card">${t('recruit.none')}</section>`
      }
    </div>
    </div>`;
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
// Gear: buy items with tokens and choose who wears them. Whose loadout is shown and the shop filter live here, not in the save.
let gearPlayer = null,
  gearFilter = 'all';
export function gear() {
  return `${header(t('nav.gear'), t('gear.intro'))}${gearBody(state, gearPlayer, gearFilter, { avatar })}`;
}
export function setGearPlayer(id) {
  gearPlayer = id;
  render();
}
export function setGearFilter(f) {
  gearFilter = f === 'owned' ? 'owned' : 'all';
  render();
}
// The skill tree: unlock new moves with tokens (the tree itself is drawn by skillsView.js, and laid out by skills.css).
export function skillsView() {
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
  const k = skillNeighbour(n.dataset.key, e.key, lanesAxis());
  if (!k) return;
  e.preventDefault();
  selectMove(k);
}
// `held` says the coach pressed and held the button (hold.js), not that a click was asked about and answered Yes.
export function unlockSkill(key, { held = false } = {}) {
  const node = E.skillNode(key),
    before = state.tokens,
    inSheet = skillSheetOpen();
  E.unlockSkill(state, key);
  selectSkill(key, state);
  save();
  play('signing');
  const name = t(`shot.${key}`);
  notify(t('skills.unlockedMsg', { move: name }), {
    type: 'success',
    icon: 'ball',
    title: t('skills.unlockedTitle'),
    chips: [signed(-node.cost, t('toast.tokens'))],
  });
  announce(`${t('skills.unlockedTitle')}: ${name}`);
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
  const next = Object.values(E.SKILL_TREE)
    .flat()
    .find(n => n.requires === key)?.key;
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
// Staff: the coaches' cards and the upgrades' tiles (views/staff.js). Hire and Buy are secondary plates; the page's one
// purple button is the docked way forward.
export function staffView() {
  return `${header(t('nav.staff'))}${staffHtml(state, { blocked: shopBlocked() })}`;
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
// Tryouts: scouting reveals a prospect's hidden potential and work ethic for a small token cost. When it is refused for
// a reason the Sign line below does not already give, the reason sits under the Scout button.
function scoutRow(p, blocked, signWhy) {
  if (state.scoutedProspects?.[p.id]) {
    const tr = E.prospectTraits(state.seed, p.id);
    return html`
      <div class="effect-list scout-traits">
        <span>${t('scoutP.potential')} <b>${tr.ceil}</b></span><span>${t('scoutP.work')} <b role="img" aria-label="${esc(t('scoutP.workAria', { k: tr.work }))}">${[1, 2, 3, 4, 5].map(i => (i <= tr.work ? '★' : '☆')).join('')}</b></span>
      </div>`;
  }
  // When the Sign line already says how many tokens the coach has, the Scout line only says what is missing.
  const signShort = !blocked && !!signWhy && signWhy === shortText(state, Number(p.cost)),
    why =
      blocked ||
      (state.tokens < E.SCOUT_COST
        ? signShort
          ? t('office.needTokens', { n: E.SCOUT_COST - state.tokens })
          : shortText(state, E.SCOUT_COST)
        : ''),
    own = why && why !== signWhy;
  return html`
    ${btn(t('scoutP.btn', { cost: E.SCOUT_COST }), 'scout-prospect', 'secondary small wide', `data-id="${p.id}" aria-label="${esc(t('scoutP.aria', { name: p.name, cost: E.SCOUT_COST }))}" ${why ? `disabled aria-describedby="${own ? 'scout' : 'sign'}-why-${p.id}"` : ''}`)}
    ${own ? `<small id="scout-why-${p.id}" class="need-tokens">${esc(why)}</small>` : ''}`;
}
