// Notifications in the top right, and the ones that follow a coaching action, an achievement or a new jersey.
import { getA11y } from '../settings.js';
import { t } from '../i18n/index.js';
import { logText } from '../narrative.js';
import * as E from '../engine.js';
import { achievements, newlyEarned } from '../achievements.js';
import { kitName } from '../locker.js';
import { announce } from '../a11y.js';
import { $ } from './page.js';
import { html, TOAST_ICONS, toastIcon, esc, signed, cap1 } from './markup.js';
import { state } from './store.js';
import { ToastHold } from './toastHold.js';
import { MOTION_MS } from './uiMotion.js';

// During a live game (or a replay) notifications wait, except errors and `now` ones, which show in a corner kept free
// of the score, the drawers and the controls (theme.css). They come out at the next quarter break (releaseToasts from
// playback.js) or when the game ends; ones already on screen at tip-off wait as well.
const RESUME_MIN_MS = 900,
  OUT_MS = MOTION_MS.screen; // the card's exit lasts --t-screen (css/choices.css toast-out)
const hold = new ToastHold(),
  isLive = () => document.body.classList.contains('live-match');
let wasLive = false;
function liveChanged() {
  const live = isLive();
  if (live === wasLive) return;
  wasLive = live;
  const box = $('#toast');
  if (live)
    for (const card of [...(box?.children || [])].reverse())
      if (card.toast && !card.classList.contains('error')) {
        card.remove();
        hold.offer(card.toast, true);
      }
  if (!live) releaseToasts();
}
if (typeof MutationObserver === 'function')
  new MutationObserver(liveChanged).observe(document.body, { attributes: true, attributeFilter: ['class'] });
// Shows the notifications that waited during play.
export function releaseToasts() {
  for (const x of hold.release()) notify(x.msg, { ...x.opt, now: true });
}

// Forgets the notifications that waited. The judge demo lands in a game of its own (demo.js): what was on screen was
// about the season it left, and must not open over that game's result; and what waited in the demo's game must not
// open on the title once the demo is left (demo.js exitDemo).
export function dropHeldToasts() {
  hold.release();
}

// Notification cards: a few at a time, each dismissable, paused while hovered. The text and the title are already in the player's language.
// opt.action = { label, run } adds a button (e.g. Undo) that runs once and closes the card; such a card stays longer.
// opt.key names a notice a newer one replaces: a card with the same key already showing is removed at once.
export function notify(msg, opt = {}) {
  const box = $('#toast');
  if (!box || !hold.offer({ msg, opt }, isLive())) return;
  const type = opt.type || 'info',
    ms = opt.ms ?? (getA11y().timingAssist ? 12000 : opt.action ? 9000 : type === 'error' ? 6500 : 5200);
  const card = document.createElement('div');
  card.className = `toast-card ${type}`;
  card.toast = { msg, opt };
  card.setAttribute('role', type === 'error' ? 'alert' : 'status');
  card.style.setProperty('--life', ms + 'ms');
  card.innerHTML = html`
    <span class="toast-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${toastIcon(opt.icon) || TOAST_ICONS[type]}</svg></span>
    <div class="toast-body">
      <b>${esc(opt.title || t(`toast.${type}`))}</b>
      <p>${esc(msg)}</p>
      ${
        opt.chips?.length
          ? html`
            <div class="toast-chips">
              ${opt.chips.map(c => `<span class="${/^[−-]/.test(c) ? 'down' : 'up'}">${esc(c)}</span>`).join('')}
            </div>`
          : ''
      }
      ${opt.action ? `<button type="button" class="secondary small toast-act">${esc(opt.action.label)}</button>` : ''}
    </div>
    <button type="button" class="toast-close" aria-label="${esc(t('toast.dismiss'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><i class="toast-timer" aria-hidden="true"></i>`;
  const kill = () => {
    if (card.dataset.out) return;
    card.dataset.out = 1;
    card.classList.add('out');
    setTimeout(() => {
      card.remove();
      if (!box.children.length && box.hidePopover && box.matches(':popover-open')) box.hidePopover();
    }, OUT_MS);
  };
  // The card's time stops while the pointer is over it or the keyboard's focus is in it (on Undo, say), and runs on
  // from where it stopped, never for less than RESUME_MIN_MS.
  let left = ms,
    start = Date.now(),
    timer = setTimeout(kill, left),
    held = false;
  const holdCard = () => {
    if (held) return;
    held = true;
    clearTimeout(timer);
    left -= Date.now() - start;
    card.classList.add('hold');
  };
  const releaseCard = () => {
    if (!held || card.matches(':hover') || card.contains(document.activeElement)) return;
    held = false;
    start = Date.now();
    card.classList.remove('hold');
    timer = setTimeout(kill, Math.max(RESUME_MIN_MS, left));
  };
  card.addEventListener('mouseenter', holdCard);
  card.addEventListener('mouseleave', releaseCard);
  card.addEventListener('focusin', holdCard);
  card.addEventListener('focusout', () => setTimeout(releaseCard, 0)); // once focus has landed elsewhere
  card.querySelector('.toast-close').addEventListener('click', e => {
    e.stopPropagation();
    clearTimeout(timer);
    kill();
  });
  card.querySelector('.toast-act')?.addEventListener('click', e => {
    e.stopPropagation();
    clearTimeout(timer);
    kill();
    opt.action.run();
  });
  if (opt.key) dismissToasts(opt.key);
  box.prepend(card);
  [...box.children].slice(3).forEach(c => c.remove());
  if (box.showPopover) {
    try {
      if (box.matches(':popover-open')) box.hidePopover();
      box.showPopover();
    } catch {}
  }
}
// Takes notices that no longer apply off the screen at once: those with the key `key` (as a newer notice with the same
// key does, above), or with no key every one (the judge demo opening, moving to another chapter or being left, demo.js).
export function dismissToasts(key) {
  const box = $('#toast');
  for (const card of [...(box?.children ?? [])])
    if (card.toast && (key === undefined || card.toast.opt.key === key)) {
      card.dataset.out = 1; // its timer's kill() now returns
      card.remove();
    }
}
// After a coaching action: the decision-trail line plus what it cost or gained.
export function actionToast(a, was) {
  if (!state) return;
  const msg = state.log[0] ? logText(state.log[0], state) : t('notify.saved'),
    chips = [];
  if (was) {
    const dt = state.tokens - was.tokens,
      ds = state.actions - was.actions,
      dc = state.chemistry - was.chemistry;
    if (dt) chips.push(signed(dt, t('toast.tokens')));
    if (ds) chips.push(signed(ds, t(Math.abs(ds) === 1 ? 'toast.slot' : 'toast.slots')));
    if (dc) chips.push(signed(dc, t('toast.chemistry')));
  }
  if (a === 'hire') {
    const c = E.staff.find(x => x.key === state.assistant);
    return notify(
      c
        ? t('toast.hired', { name: t(`staff.${c.key}.name`), detail: cap1(t(`staff.${c.key}.detail`)) })
        : msg,
      { type: 'success', icon: 'staff', title: t('toast.hiredTitle'), chips },
    );
  }
  const map = {
    recruit: ['recruit', 'success', 'staff'],
    release: ['release', 'warn', 'staff'],
    dismiss: ['dismiss', 'warn', 'staff'],
    upgrade: ['upgrade', 'success', 'staff'],
    'gear-buy': ['gear', 'success', 'staff'],
  };
  const [key, type, icon] = map[a] || ['saved', 'success'];
  notify(msg, { title: t(`toast.titles.${key}`), type, icon, chips });
}
// Achievements are computed from the save; only the ids already announced are stored. A save that predates them is marked silently on its first save.
export function announceAch() {
  if (!state) return;
  if (!Array.isArray(state.seenAch)) {
    state.seenAch = achievements(state)
      .filter(a => a.earned)
      .map(a => a.id);
    return;
  }
  for (const id of newlyEarned(state)) {
    state.seenAch.push(id);
    notify(t(`ach.items.${id}.desc`), {
      type: 'success',
      icon: 'ball',
      title: t('ach.unlocked', { name: t(`ach.items.${id}.name`) }),
    });
  }
}
// A special jersey was just earned: tell the coach where to find it.
export function announceKits(kits) {
  for (const k of kits || []) {
    const name = kitName(k);
    notify(t('lk.unlockedMsg', { kit: name }), {
      type: 'success',
      icon: 'staff',
      title: t('lk.unlockedTitle'),
    });
    announce(t('lk.unlockedTitle') + ': ' + name);
  }
}
