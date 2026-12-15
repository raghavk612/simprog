// Tip off, as a model and markup only (no DOM, so node's tests build it; gameday.css draws it): what tipping off now
// would skip, the steps before tip-off as a line of chips, the purple plate with its gold tab, and what a system or a
// tempo changes, for the Ready plate's preview (preview.js shows it; nothing here touches the save).
import * as E from '../../engine.js';
import { t, formatNumber } from '../../i18n/index.js';
import { readyFigures } from '../pageHead.js';
import { packPreview, ghostClip } from '../preview.js';
import { esc, html } from '../html.js';

const FULL = 100; // the top of the energy scale
export const TIP_WHY_ID = 'tipoff-why';

// ---- The model ----

// Game day's way forward, from the engine's tipoffSkips:
//   blocked  why the game cannot tip off ('inbox', 'short', 'issues', 'lineup'), or null
//   skips    what tipping off now leaves undone for good: { id: 'slots' | 'press' | 'break', n, break }
//   ask      Tip off asks first (something would be skipped)
//   ready    nothing is left to do: the plate gets its gold edge
//   steps    the chips, in order: { id, done, view | action } and for prep { n, total } (days used of the week's),
//            for a break { break }. A done step with nowhere to go has neither a view nor an action.
// The lineup can start as it stands. Asked of the engine directly: tipoffSkips names one reason only, so a pending
// inbox would hide a lineup problem behind it.
function lineupFine(s) {
  if (E.shortRoster(s) || E.lineupIssues(s).length) return false;
  try {
    E.validateLineup(s);
    return true;
  } catch {
    return false;
  }
}
export function tipoffModel(s) {
  const { blocked, skips } = E.tipoffSkips(s),
    pause = E.breakDue(s),
    last = s.results.at(-1),
    pressWaits = E.pressPending(s);
  const steps = [
    s.pendingEvent ? { id: 'inbox', done: false, action: 'inbox-open' } : null,
    pause ? { id: 'break', break: pause, done: false, view: 'recruit' } : null,
    { id: 'lineup', done: lineupFine(s), view: 'roster' },
    { id: 'plan', done: true, action: 'gd-plan' },
    { id: 'prep', done: s.actions <= 0, n: E.PREP_SLOTS - s.actions, total: E.PREP_SLOTS, view: 'practice' },
    last && !last.forfeit
      ? { id: 'press', done: !pressWaits, action: pressWaits ? 'press-open' : null }
      : null,
  ].filter(Boolean);
  return { blocked, skips, ask: !blocked && skips.length > 0, ready: !blocked && !skips.length, steps };
}

// What would be skipped, as one phrase: "3 unused prep slots · the press room (fans −10)".
export const skipWords = skips =>
  skips
    .map(x =>
      x.id === 'slots'
        ? t(x.n === 1 ? 'game.skip.slot' : 'game.skip.slots', { n: x.n })
        : x.id === 'press'
          ? t('game.skip.press', { n: x.n })
          : t(`game.skip.${x.break}`),
    )
    .join(' · ');

// What a plan card changes, in the engine's own numbers (E.PLAN_FX, E.TUNING), or nothing for an unknown card:
//   drain   a tempo: the energy a player on the floor all game loses
//   notes   a system: { id: 'counter', n } (points off the visitors' shot chance; only once they are scouted, as the
//           card's badge), { id: 'steals', n } (more a game under pressure), { id: 'clock', n } (seconds a zone adds
//           to their possessions)
//   unknown a system the engine can name as a counter (E.COUNTER), before the opponent is scouted: the engine
//           applies the counter either way, so it may be the one, and the notes cannot say. The line then says so and
//           never that nothing changes. A system that counters no style (Perimeter) is never unknown.
export function planEffect(s, kind, key) {
  const games = E.RULES.regulation;
  if (kind === 'pace' && Object.hasOwn(E.PLAN_FX.drain, key))
    return { drain: Math.round(games * E.PLAN_FX.drain[key]), notes: [], unknown: false };
  if (kind !== 'tactic' || !Object.hasOwn(SYSTEM_NOTES, key))
    return { drain: null, notes: [], unknown: false };
  const counters = s.scouted && E.COUNTER[E.opponent(s).style] === key;
  return {
    drain: null,
    notes: [
      counters ? { id: 'counter', n: -E.PLAN_FX.counter * FULL } : null,
      ...SYSTEM_NOTES[key](games),
    ].filter(Boolean),
    unknown: !s.scouted && Object.values(E.COUNTER).includes(key),
  };
}
// What each system changes whoever the opponent is.
const SYSTEM_NOTES = {
  balanced: () => [],
  perimeter: () => [],
  pressure: games => [{ id: 'steals', n: Math.round((E.PLAN_FX.pressSteal - E.PLAN_FX.steal) * games) }],
  zone: () => [{ id: 'clock', n: E.TUNING.packed }],
};
const signed = n => `${n > 0 ? '+' : '−'}${formatNumber(Math.abs(Math.round(n * 10) / 10))}`;
const noteText = x => t(`gameday.fx.${x.id}`, { n: x.id === 'counter' ? signed(x.n) : formatNumber(x.n) });
// The Ready plate's slots for one card: a tempo fills `drain` (its words) and `drainBar` (the striped piece at the end
// of the energy bar: preview.js ghostClip); a system fills `plan`, its line.
export function planSlots(s, kind, key) {
  const fx = planEffect(s, kind, key);
  if (fx.drain !== null) {
    const energy = readyFigures(s).energy,
      lost = Math.min(energy, fx.drain);
    return {
      drain: t('gameday.drain', { n: signed(-fx.drain) }),
      drainBar: ghostClip(energy - lost, energy),
    };
  }
  if (kind !== 'tactic') return {};
  // before scouting, what it counters is not known: said after its own notes, or in the plain line's place
  const parts = [...fx.notes.map(noteText), fx.unknown ? t('gameday.fx.unscouted') : ''].filter(Boolean);
  return { plan: parts.length ? parts.join(' · ') : t('gameday.fx.plain') };
}
// The same as a card's data-pv-src value.
export const planPreview = (s, kind, key) => packPreview(planSlots(s, kind, key));

// ---- The markup ----

const stepName = x =>
  x.id === 'prep'
    ? t('gameday.step.prep', { n: formatNumber(x.n), total: formatNumber(x.total) })
    : x.id === 'break'
      ? t(`flow.step.${x.break}`)
      : t(`gameday.step.${x.id}`);
// One step: a small dark plate that goes to it, or a tag once it is done and has nowhere to go. Done or to do is a mark
// for the eye (a tick, or a gold dot drawn by the sheet) and a word for a screen reader.
function stepHtml(x) {
  const state = x.done ? 'done' : 'todo',
    body = html`
      ${stepName(x)}
      <span class="gd-step-m" aria-hidden="true">${x.done ? ' ✓' : ''}</span>
      <span class="sr-only"> ${t(`gameday.step.${state}`)}</span>`,
    to = x.view ? `data-view="${x.view}"` : x.action ? `data-action="${x.action}"` : '';
  return to
    ? `<li><button class="secondary small gd-step" data-state="${state}" ${to}>${body}</button></li>`
    : `<li><span class="gd-step-tag" data-state="${state}">${body}</span></li>`;
}
// "Before tip-off": the steps as one line of chips.
export const beforeHtml = m => html`
  <div class="gd-before" role="group" aria-labelledby="gd-before-h">
    <h2 class="gd-before-h" id="gd-before-h">${t('gameday.before')}</h2>
    <ul class="gd-steps">${m.steps.map(stepHtml).join('')}</ul>
  </div>`;

// Tip off, the screen's one purple plate, whenever the game can be played ('' when it is blocked: the screen then
// shows what unblocks it). While steps remain, a gold tab on it says what tipping off skips, and is the button's
// description; with nothing left it carries a gold edge (the screen plays a light across it once: TIP_GLINT, a glint,
// so Fewer flashes leaves it out).
export const TIP_GLINT = 'gd-tip-glint';
export function tipHeroHtml(m) {
  if (m.blocked) return '';
  const tab = m.ask
      ? `<p class="gd-tip-tab" id="${TIP_WHY_ID}">${esc(t('game.skipTab', { list: skipWords(m.skips) }))}</p>`
      : '',
    edge = m.ready ? '<span class="gd-tip-edge" aria-hidden="true"></span>' : '';
  return html`
    <div class="page-action gd-tip">
      ${tab}
      <button class="primary wide" data-action="start-match"${tab ? ` aria-describedby="${TIP_WHY_ID}"` : ''}>${t('game.tipOff')}${edge}</button>
    </div>`;
}
