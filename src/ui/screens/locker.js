import { tu, t } from '../../i18n/index.js';
import { lockerBody, kitName, jerseyWho, plateName, byNumber } from '../../locker.js';
import * as E from '../../engine.js';
import { play } from '../../audio.js';
import { announce } from '../../a11y.js';
import { KITS } from '../../kits.js';
import { createJerseyShowcase, SCRIPT_FONT } from '../../jerseys.js';
import { getA11y } from '../../settings.js';
import { header, html, svg, esc, btn } from '../markup.js';
import { state, save } from '../store.js';
import { avatar } from '../avatar.js';
import { arena, $, modal } from '../page.js';
import { hiddenPages } from '../../sports/screens.js';
import { hiddenPage } from './breaks.js';
import { render } from '../shell.js';
import { show, confirmDialog } from '../dialogs.js';
import { notify } from '../toast.js';
import { syncPicker } from '../picker.js';
import { kitSceneHtml } from '../views/kitScene.js';

// Jerseys (a Shop page): the team store's wall behind the page (views/kitScene.js), the six kits as 3D jerseys on
// their hangers, whose name is on them, and the captain. The page's one purple button is the docked way forward.
const BACKS_MS = 1600; // how long the jerseys show their backs after the player named on them changes
let jerseys = null; // the showcase: one canvas, created on first use and moved into the page on each draw
let jerseysTried = false;
let jerseyId = null; // whose name and number the jerseys show
let justWorn = null; // the kit just put on: it keeps its front to the coach until the pointer leaves it
let captainPick = null; // the player picked in the captain list, before confirming
export function locker() {
  const hidden = hiddenPages(state).locker; // a sport without jerseys (src/sports/screens.js) says why instead
  if (hidden) return hiddenPage('locker', hidden);
  const room = kitSceneHtml(import.meta.env.BASE_URL),
    art = `<img src="${import.meta.env.BASE_URL}images/kangs-logo-white.png" alt="" width="581" height="433">`;
  return `${room}${header(t('nav.locker'), t('lk.tagline'))}${lockerBody({ state, avatar, jerseyId, captainPick, art })}`;
}
// Wearing a kit: core kits always, special kits once the season has earned them (E.setKit refuses a locked one).
export function wearKit(k) {
  if (!state) return;
  if (!E.kitUnlocked(state, k)) {
    unlockPopup(k);
    return;
  }
  E.setKit(state, k);
  justWorn = k;
  save();
  play('select');
  announce(t('locker.picked', { kit: kitName(k) }));
  arena.update(state);
  render();
}
// A locked special jersey: an animated card that says how to earn it and how close the season is.
function unlockPopup(k) {
  const P = E.seasonPlan(state),
    home = E.lastHomeGame(state),
    n = Math.min(state.week + 1, state.schedule.length),
    total = state.schedule.length,
    col = KITS[k] || KITS.home;
  let pct = 0,
    prog = '';
  if (k === 'throwback') {
    const best = E.winStreak(state);
    pct = Math.min(1, best / E.KIT_STREAK);
    prog = t('lk.unlockProgress.throwback', { n: Math.min(best, E.KIT_STREAK), total: E.KIT_STREAK });
  } else if (k === 'seniornight') {
    if (home < 0) prog = t('lk.unlockProgress.seniornightNone');
    else {
      pct = Math.min(1, state.week / Math.max(1, home));
      prog = t('lk.unlockProgress.seniornight', { n, total, home: home + 1 });
    }
  } else {
    pct = Math.min(1, state.week / Math.max(1, P.cut));
    prog = t('lk.unlockProgress.blackout', { cut: P.cut + 1, n });
  }
  play('select');
  show(
    html`
      <div class="unlock-pop" style="--kit:${col.body};--kit2:${col.trim}">
        <div class="up-art" aria-hidden="true">
          <svg class="up-shirt" viewBox="0 0 120 120">
            <path d="M40 10h11q9 13 18 0h11l27 15-11 23-12-6v66H36V42l-12 6-11-23z"/>
          </svg>
          <span class="up-shine"></span><span class="up-lock">${svg('<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>')}</span>
        </div>
        <span class="eyebrow">${tu('lk.unlockKicker')}</span>
        <h1>${esc(kitName(k))}</h1>
        <p class="up-how">${esc(t(`lk.how.${k}`, { n: E.KIT_STREAK }))}</p>
        <div class="up-meter" role="progressbar" aria-label="${esc(prog)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct * 100)}">
          <i style="--p:${pct}"></i>
        </div>
        <p class="up-prog">${esc(prog)}</p>
        <div class="modal-actions">${btn(t('lk.unlockGot'), 'close', 'primary')}</div>
      </div>`,
  );
}
// Name and number on all the showcase jerseys. Only the textures are repainted; the player list's plate and the 3D
// scene are updated in place. `shown`: the coach has just chosen him, so the jerseys turn to show the name.
export function applyJerseyPlayer(shown = false) {
  const p = jerseyWho(state, jerseyId);
  if (!p) return;
  jerseys?.setPlayer({ name: plateName(p), number: p.number });
  if (shown) jerseys?.showBacks(BACKS_MS);
  syncPicker('jersey-player', p.id);
}
// Naming (or changing) the captain uses the engine's setCaptain; the dialog states the price first.
export async function makeCaptain(id) {
  const p = state.players.find(x => x.id === id);
  if (!p) return;
  const old = state.players.find(x => x.id === state.captain);
  const msg =
    old && old.id !== p.id
      ? t('lk.confirmChange', {
          name: plateName(p),
          old: plateName(old),
          morale: E.CAPTAIN_COST.morale,
          chem: E.CAPTAIN_COST.chem,
        })
      : t('lk.confirmFirst', { name: plateName(p) });
  if (!(await confirmDialog(msg, { yes: t('lk.confirmYes') }))) return;
  E.setCaptain(state, id);
  captainPick = null;
  save();
  play('confirm');
  notify(t('captain.set', { name: p.name }), { type: 'success', icon: 'staff' });
  if (modal.open) modal.close();
  render();
}
export function toggleCaptainPick(id) {
  captainPick = captainPick === id ? null : id;
  render();
}
// The "whose jersey" list.
export function setJerseyPlayer(id) {
  jerseyId = id;
  play('select');
  applyJerseyPlayer(true);
}
export function stepJerseyPlayer(step) {
  const list = byNumber(state.players),
    cur = jerseyWho(state, jerseyId),
    i = Math.max(
      0,
      list.findIndex(p => p.id === cur?.id),
    );
  jerseyId = list[(i + step + list.length) % list.length].id;
  play('select');
  applyJerseyPlayer(true);
  announce(
    t('lk.jerseyNow', {
      num: jerseyWho(state, jerseyId).number,
      name: plateName(jerseyWho(state, jerseyId)),
    }),
  );
}
// Reduced motion: the jerseys hang still, and a turn to the back is a cut.
export function setJerseyMotion(on) {
  jerseys?.setMotion(on);
}
// The showcase into the page render() has just drawn: the canvas over the wall of kits, a jersey in each kit's
// window. The left and right arrows on a kit change the player named on them all.
export function mountJerseys() {
  const box = $('#jersey-stage');
  if (!box) return;
  if (!jerseysTried) {
    jerseysTried = true;
    jerseys = createJerseyShowcase();
    jerseys?.setMotion(!getA11y().reducedMotion);
    document.fonts?.ready.then(() => jerseys?.refreshFont());
    document.fonts
      ?.load(`400 100px ${SCRIPT_FONT}`)
      .then(() => jerseys?.refreshFont())
      .catch(() => {});
    if (import.meta.env.DEV) window.__kangsJerseys = jerseys; // dev only, as window.__kangsArena: the e2e measures it
  }
  if (!jerseys) {
    box.classList.add('no-webgl');
    return;
  }
  jerseys.setUnlocked(state.unlockedKits || []);
  jerseys.setKit(state.kit);
  applyJerseyPlayer();
  jerseys.mount(box);
  // Which kit shows its back: the one under the pointer, or else the one the keyboard is on. Focus a mouse press
  // left on a kit (which render() puts back on the new button) is not :focus-visible and turns nothing, and the kit
  // just put on keeps its front to the coach until the pointer leaves it.
  const cards = [...box.querySelectorAll('.jk-card')],
    kitAt = el => cards.indexOf(el?.closest?.('.jk-card') ?? null),
    keyed = () => {
      const el = document.activeElement;
      return el?.matches?.(':focus-visible') ? kitAt(el) : -1;
    };
  jerseys.focusKit(keyed());
  box.addEventListener('pointerover', e => {
    const i = kitAt(e.target),
      held = i >= 0 && cards[i].dataset.kit === justWorn;
    if (i >= 0 && !held) justWorn = null;
    jerseys.focusKit(i >= 0 && !held ? i : keyed());
  });
  box.addEventListener('pointerleave', () => {
    justWorn = null;
    jerseys.focusKit(keyed());
  });
  box.addEventListener('focusin', () => jerseys.focusKit(keyed()));
  box.addEventListener('focusout', () => jerseys.focusKit(-1));
  box.addEventListener('keydown', e => {
    jerseys.focusKit(keyed()); // a key makes the focus the keyboard's
    if ((e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    stepJerseyPlayer(e.key === 'ArrowRight' ? 1 : -1);
  });
}
