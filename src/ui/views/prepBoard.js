// Prep's card board, as a model and markup only: no DOM, so node's tests build it, and prep.css draws it. The week is
// three days; a session is a card that is played into a day. screens/prep.js holds the days (slots, a key or null each),
// changes them through src/prepPlan.js and runs the week; this file says what the board shows for them.
import * as E from '../../engine.js';
import { t, formatNumber, formatDate, localeTag } from '../../i18n/index.js';
import {
  PREP,
  planCap,
  planEffects,
  prepBlock,
  fillSlots,
  suggestedPlan,
  lastWeekPlan,
} from '../../prepPlan.js';
import { readyFigures } from '../pageHead.js';
import { energyLevel } from '../../teamLabels.js';
import { packPreview, ghostClip } from '../preview.js';
import { esc, html } from '../html.js';
import { otherSport, practiceOf, sessionWords, nameKey, hasSportDrill } from '../../sports/screens.js';
import { scoutEdge } from '../../sports/season.js';
import { artFor } from './sportArt.js';

const TOTALS = ['skill', 'morale', 'chem', 'gpa', 'tokens', 'fans']; // the meters beside the energy, in this order
const FIGURES = ['energy', ...TOTALS]; // and Week complete's chips
const ENERGY_MAX = 100;
const GPA_PLACES = 2;
const LOW_ENERGY = ['tired', 'exhausted']; // the levels Game day's tape writes in red (teamLabels.js energyLevel)
const NONE = '—'; // a total the plan does not change
const CROSS =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const TICK =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';

const r2 = n => Math.round(n * 100) / 100;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const why = reason => (reason ? t(reason.key, { n: reason.n }) : '');

// `s` is the save where the caller has it: another sport names some sessions in its own words (sessionWords).
export const sessionName = (key, s = null) =>
  sessionWords(s, key)
    ? t(sessionWords(s, key).name)
    : E.plans[key]
      ? t(`plan.${key}.name`)
      : key === 'film'
        ? t('prep.film')
        : t('office.fundraise');
const sessionLine = (key, opp, s) =>
  sessionWords(s, key)
    ? t(sessionWords(s, key).desc)
    : E.plans[key]
      ? t(`plan.${key}.desc`)
      : key === 'film'
        ? // a sport without playing styles to learn says what film does there (its entry's `practice.film`: soccer)
          t(practiceOf(s).film ?? 'prep.filmFx', { opp: esc(opp), n: formatNumber(scoutEdge(s)) })
        : t('prep.clinicDesc');

// The page header's sub-line: at or vs the opponent, and the game's date. `game` is the week's game (E.opponent).
export const gameLine = game =>
  `${t(game.home ? 'data.vs' : 'data.at')} ${esc(game.opponent)} · ${esc(formatDate(game.date))}`;

// ---- The model ----

// What the board shows for the days in `slots`. `run` is the week being run: { used, now, passed }, the days that were
// already used when it started (the engine spends a day as each session passes, so the count is taken then), the
// session on screen and the ones passed so far. `last` is the last run that ended: { week, ran, missed }.
//
//   days[i]      { n, state, key, reason }: done (used, by something the board did not run), ran (used, showing the
//                session that ran there this week), locked (with the reason), next (the first open day), open, filled,
//                running (its drill is on screen)
//   sessions[j]  { key, n, played, block, fx } in Prep's order: its number key, the day it is in (or null), why it
//                can't be played (or null) and what it changes
//   energy       the rotation's energy now, and after the cards still to be run
//   totals       what those cards change besides, summed
//   full         no day is open
//   locked       nothing can be played or taken back: a game is live, the season is over, the week is running, or
//                every day has been used
//   empty        a day is open and no card is in one yet: the board lights where to act
export function boardModel(s, slots, { run = null, last = null } = {}) {
  const cap = planCap(s),
    used = run ? run.used : slots.length - cap,
    stop = s.finished ? { key: 'prep.seasonOver' } : s.match ? { key: 'notify.finishFirst' } : null,
    ranHere = last?.week === s.week ? last.ran : [],
    placed = slots.map((k, i) => (i >= used && !stop ? k : null)),
    passed = run?.passed ?? [];
  let next = placed.findIndex((k, i) => i >= used && !k);
  if (run || stop) next = -1;
  const days = placed.map((key, i) => {
    const n = i + 1;
    if (i < used)
      return ranHere[i]
        ? { n, state: 'ran', key: ranHere[i], reason: null }
        : { n, state: 'done', key: null, reason: null };
    if (stop) return { n, state: 'locked', key: null, reason: stop };
    if (!key) return { n, state: i === next ? 'next' : 'open', key: null, reason: null };
    const state = key === run?.now ? 'running' : passed.includes(key) ? 'ran' : 'filled';
    return { n, state, key, reason: null };
  });
  const toRun = placed.filter(k => k && !passed.includes(k)),
    effects = toRun.flatMap(k => planEffects(s, k)),
    sum = k => r2(effects.filter(c => c.k === k).reduce((a, c) => a + c.v, 0)),
    now = readyFigures(s).energy;
  return {
    cap,
    used,
    days,
    // the sessions the save's sport lists (src/sports/screens.js: basketball's are PREP, in PREP's order)
    sessions: practiceOf(s).sessions.map((key, j) => ({
      key,
      n: j + 1,
      played: placed.includes(key) ? placed.indexOf(key) + 1 : null,
      block: prepBlock(s, key),
      fx: planEffects(s, key),
    })),
    energy: { now, after: clamp(Math.round(now + sum('energy')), 0, ENERGY_MAX) },
    totals: Object.fromEntries(TOTALS.map(k => [k, sum(k)])),
    full: !days.some(d => d.state === 'next' || d.state === 'open'),
    locked: !!stop || !!run || cap === 0,
    empty: !stop && !run && days.some(d => d.state === 'next') && !days.some(d => d.state === 'filled'),
  };
}

// The season's real figures, for what a run of the week changed: the rotation's energy and morale as Game day counts
// them, the team's average skill (one decimal) and GPA, chemistry, tokens and fans.
export function runFigures(s) {
  const ready = readyFigures(s);
  return {
    energy: ready.energy,
    skill: Math.round(E.mean(s.players, 'skill') * 10) / 10,
    morale: ready.morale,
    chem: Math.round(s.chemistry),
    gpa: r2(E.mean(s.players, 'gpa')),
    tokens: s.tokens,
    fans: s.fans,
  };
}
// What changed between two runFigures, as chips ({ k, v }); zero changes are left out.
export const runChanges = (before, after) =>
  FIGURES.map(k => ({ k, v: r2(after[k] - before[k]) })).filter(c => c.v);

// ---- The markup ----

// A number as the board writes it: GPA to two decimals, everything else as it is, in the locale's digits.
const figure = (k, v) =>
  k === 'gpa'
    ? Number(v).toLocaleString(localeTag(), {
        minimumFractionDigits: GPA_PLACES,
        maximumFractionDigits: GPA_PLACES,
      })
    : formatNumber(v);
const sign = v => (v > 0 ? '+' : v < 0 ? '−' : '');
// One change as a chip, green when it helps (the press room's chips, with the number in the locale's digits).
const chip = c =>
  `<span class="chip ${c.v > 0 ? 'good' : 'bad'}">${sign(c.v)}${figure(c.k, Math.abs(c.v))} ${t(`chip.${c.k}`)}</span>`;
export const chipsHtml = list => list.map(chip).join('');
// The same change in words, for a screen reader: "+3 skill".
export const changeText = c => `${sign(c.v)}${figure(c.k, Math.abs(c.v))} ${t(`chip.${c.k}`)}`;

// The energy bar's two pieces as transforms of full-width strips (only transform moves): the base up to the lower of
// now and after, and the change beside it, a gain or a loss. screens/prep.js slides it with the same function.
export function barParts(now, after) {
  const lo = Math.min(now, after) / ENERGY_MAX,
    span = Math.abs(after - now) / ENERGY_MAX;
  return {
    base: `scaleX(${lo.toFixed(3)})`,
    delta: `translateX(${(lo * 100).toFixed(1)}%) scaleX(${span.toFixed(3)})`,
    kind: after > now ? 'pb-gain' : after < now ? 'pb-loss' : '',
  };
}

function dayHtml(d, s) {
  const name = d.key ? sessionName(d.key, s) : '',
    label = `<span class="pb-day-n">${t('prep.day', { n: d.n })}</span>`,
    take = d.state === 'filled',
    aria = take
      ? t('prep.dayAria', { n: d.n, name })
      : ['next', 'open'].includes(d.state)
        ? t('prep.dayEmptyAria', { n: d.n })
        : '';
  const body = d.key
    ? html`
        ${artFor(s, 'sessions', d.key)}<span class="ka-scrim" aria-hidden="true"></span>
        ${label}<b class="pb-day-t">${name}</b>
        ${d.state === 'ran' ? `<span class="pb-day-s">${TICK}${t('flow.doneBadge')}</span>` : ''}
        ${take ? `<span class="pb-x" aria-hidden="true">${CROSS}</span>` : ''}`
    : d.state === 'next'
      ? `${label}<b class="pb-day-t">${t('prep.nextOpen')}</b>`
      : d.state === 'done'
        ? `${label}<span class="pb-day-s">${TICK}${t('flow.doneBadge')}</span>`
        : d.state === 'locked'
          ? `${label}<span class="pb-day-why">${why(d.reason)}</span>`
          : label;
  return html`
    <button class="pb-day ${d.state}" data-action="plan-day" data-day="${d.n}"
      ${d.key ? ` data-ses="${d.key}" style="--ses:var(--ses-${d.key})"` : ''}
      ${aria ? ` aria-label="${esc(aria)}"` : ''}${take ? '' : ' aria-disabled="true"'}>${body}</button>`;
}

// What a card that can still be played would change, as its preview (preview.js): each figure it moves in that
// figure's slot of the meters, and for the energy the striped piece it would add to the bar, from where the plan so far
// leaves it. A card that is played, blocked or locked previews nothing.
export function cardPreview(x, energyAfter) {
  const slots = Object.fromEntries(x.fx.map(c => [c.k, `${sign(c.v)}${figure(c.k, Math.abs(c.v))}`])),
    energy = x.fx.find(c => c.k === 'energy');
  if (energy) slots.energyBar = ghostClip(energyAfter, energyAfter + energy.v, ENERGY_MAX);
  return packPreview(slots);
}

function cardHtml(x, { opp, locked, energyAfter, s }) {
  const on = x.played !== null,
    no = why(x.block),
    preview = on || no || locked ? '' : cardPreview(x, energyAfter),
    fx = x.fx.length
      ? chipsHtml(x.fx)
      : x.key === 'film'
        ? `<span class="chip">${t('prep.filmFree')}</span>`
        : '';
  // a session another sport earns in a playable drill of its own says so on its card
  const drill = hasSportDrill(s, x.key) ? `<span class="chip pb-drill">${t('sportDrills.chip')}</span>` : '';
  return html`
    <li class="prep-row${on ? ' played' : ''}${no ? ' blocked' : ''}" data-row="${x.key}">
      <button class="pb-card" data-action="plan-toggle" data-plan="${x.key}" aria-pressed="${on}"
        ${locked || no ? ' aria-disabled="true"' : ''} aria-keyshortcuts="${x.n}" style="--ses:var(--ses-${x.key})"
        ${preview ? ` data-pv-src="${esc(preview)}"` : ''}>
        <span class="pb-art">${artFor(s, 'sessions', x.key)}<span class="pb-key" aria-hidden="true">${x.n}</span></span>
        <span class="pb-body">
          <span class="pb-text">
            <b class="pb-name">${sessionName(x.key, s)}</b>
            ${no ? `<span class="pb-line pb-why">${no}</span>` : `<span class="pb-line">${sessionLine(x.key, opp, s)}</span>`}
          </span>
          <span class="pb-fx chips">${fx}${drill}</span>
        </span>
        ${on ? `<span class="pb-tag">${t('prep.day', { n: x.played })}</span>` : ''}
      </button>
    </li>`;
}

function metersHtml(m, s) {
  const { now, after } = m.energy,
    bar = barParts(now, after),
    dir = after > now ? ' up' : after < now ? ' down' : '';
  const total = k => {
    const v = m.totals[k],
      cls = v > 0 ? 'up' : v < 0 ? 'down' : 'zero';
    // nothing planned changes it: a dash, never a zero (and "no change" for a screen reader). The slot after it takes
    // what the card under the pointer would add (preview.js): decoration, since that card's own name says it.
    const value = v
      ? `<span class="pb-sign">${sign(v)}</span><b data-count="${k}">${figure(k, Math.abs(v))}</b>`
      : `<b class="pb-none" data-count="${k}"><span aria-hidden="true">${NONE}</span><span class="sr-only">${t('prep.noChange')}</span></b>`;
    return html`
      <div class="pb-total ${cls}" data-k="${k}">
        <dt>${t(`chip.${k}`)}</dt>
        <dd>${value}<span class="pb-pend" data-pv-slot="${k}" aria-hidden="true"></span></dd>
      </div>`;
  };
  return html`
    <div class="pb-meters">
      <div class="pb-meter">
        <span class="pb-meter-l">${t(otherSport(s) ? 'sportScreens.startersEnergy' : 'tipoff.energy')}</span>
        <span class="pb-meter-v">
          <span class="pb-from">${formatNumber(now)}</span><span class="pb-arrow">→</span>
          <b class="pb-to${dir}" data-count="energy">${formatNumber(after)}</b>
          <span class="pb-pend" data-pv-slot="energy" aria-hidden="true"></span>
        </span>
        <span class="pb-bar" aria-hidden="true">
          <i class="pb-bar-base" style="transform:${bar.base}"></i>
          <i class="pb-bar-delta${bar.kind ? ` ${bar.kind}` : ''}" style="transform:${bar.delta}"></i>
          <i class="pb-bar-ghost ghost-stripes" data-pv-slot="energyBar" data-pv-as="clip-path"></i>
        </span>
      </div>
      <dl class="pb-totals">${TOTALS.map(total).join('')}</dl>
    </div>`;
}

// What to do next, under the days: why the board is locked, play a card into the next open day, or take one back.
// How a card is played is said twice, for a mouse and keys and for a finger; prep.css shows the one that fits the
// layout mode.
// When another step is the hero (`stepFirst`), the line is that step's: it comes first. How to play a card would tell
// the coach to do something other than the plate above it.
function hintHtml(m, stepFirst = false, keys = PREP.length) {
  const stop = m.days.find(d => d.state === 'locked');
  if (stop) return why(stop.reason);
  if (m.days.some(d => d.state === 'running')) return '';
  if (m.cap === 0) return t('prep.hintDone');
  if (stepFirst) return t('prep.afterStep');
  const planned = m.days.filter(d => d.state === 'filled').length,
    next = m.days.find(d => d.state === 'next');
  if (planned) return t('prep.hintPlanned', { n: planned, cap: m.cap });
  if (!next) return '';
  // basketball's line names its eight keys; a sport with fewer sessions says how many it has
  const play =
    keys === PREP.length
      ? t('prep.hintPlay', { n: next.n })
      : t('sportScreens.prepHintPlay', { day: next.n, n: keys });
  return html`
    <span class="pb-hint-pointer">${play}</span>
    <span class="pb-hint-touch">${t('prep.hintTouch')}</span>`;
}

// The two one-click plans, each offered only while it would add a card to an open day (they never replace one).
function fillsHtml(s, slots, m) {
  if (m.locked || m.full) return '';
  const adds = picks => fillSlots(s, slots, picks).some((k, i) => k !== slots[i]),
    button = (key, action) =>
      `<button class="secondary small" data-action="${action}">${t(`prep.${key}`)}</button>`;
  const out = [
    adds(suggestedPlan(s)) ? button('suggest', 'plan-suggest') : '',
    adds(lastWeekPlan(s)) ? button('repeat', 'plan-repeat') : '',
  ].join('');
  return out;
}

// The week's fourth plate, after the three days: the game they lead to, with the energy the rotation would tip off at
// if the plan so far is run (the meter's "after"), red with its word when that is low. Not a button: Game day has its
// own tab and the foot's plate.
function gameHtml(s, m) {
  if (s.finished) return '';
  const game = E.opponent(s),
    level = energyLevel(m.energy.after),
    low = LOW_ENERGY.includes(level);
  return html`
    <div class="pb-game${low ? ' low' : ''}">
      <span class="pb-day-n">${t('prep.game')}</span>
      <b class="pb-day-t">${t(game.home ? 'data.vs' : 'data.at')} ${esc(game.opponent)}</b>
      <span class="pb-game-e">
        ${t(otherSport(s) ? 'sportScreens.gameEnergy' : 'prep.gameEnergy')} <b>${formatNumber(m.energy.after)}</b>${low ? ` <em>${t(`rv.energy.${level}`)}</em>` : ''}
      </span>
    </div>`;
}

// The board. ctx: `opp` (the opponent's name, as the save has it), `run` and `last` for the model, `hero`, the one
// purple plate screens/prep.js builds (Run the week, or the week's actual next step), and `more`, the small plates that
// go beside the one-click plans (Go to the game, the next step). The foot is the hero with one line under it, which
// says what to do next or why the week can't run yet (it is the hero's description while that is off: `hero` may be a
// function, which is given the line's id, or '' when no line is drawn, so it never names one that is not there), then
// the small plates and once-per-week note, leaving every card's grid cell free. `stepFirst` says the hero is another
// step, so the line is about that step (hintHtml). The sessions come first in the page and the days after them, so the keyboard goes pick, check, run; prep.css
// draws the days on top. The sessions scroll inside themselves on a phone, and render() keeps that scroll
// (data-keep-scroll). The keys tag is for the eye only: each card's name has its own key. The board is the preview's
// scope: a card under the pointer shows what it would change in the meters (preview.js).
export const HINT_ID = 'pb-hint';
export function boardHtml(
  s,
  slots,
  { opp = '', run = null, last = null, hero = '', more = '', stepFirst = false } = {},
) {
  const m = boardModel(s, slots, { run, last }),
    sport = otherSport(s),
    hint = hintHtml(m, stepFirst, m.sessions.length),
    plate = typeof hero === 'function' ? hero(hint ? HINT_ID : '') : hero,
    fills = fillsHtml(s, slots, m),
    keysText =
      m.sessions.length === PREP.length
        ? t('prep.keys')
        : t('sportScreens.prepKeys', { n: m.sessions.length }),
    keys = m.locked ? '' : ` <span class="pb-keys" aria-hidden="true">${keysText}</span>`,
    // a sport whose sessions are run without a drill says so, once, under the sessions
    plain =
      sport && !sport.practice.drills ? `<p class="pb-sport">${t(nameKey(sport, 'prep', 'note'))}</p>` : '',
    cls = ['pb', m.locked && 'pb-locked', m.full && 'pb-full', m.empty && 'pb-empty']
      .filter(Boolean)
      .join(' '),
    card = { opp, locked: m.locked, energyAfter: m.energy.after, s };
  return html`
    <div class="${cls}" data-pv-scope>
      <section class="prep-list" aria-label="${esc(t('prep.sessions'))}">
        <ul class="pb-cards" data-keep-scroll>${m.sessions.map(x => cardHtml(x, card)).join('')}</ul>
        ${plain}
      </section>
      <section class="prep-side">
        <div class="pb-days" role="group" aria-label="${esc(t('prep.weekPlan'))}">
          ${m.days.map(d => dayHtml(d, s)).join('')}${gameHtml(s, m)}
        </div>
        ${metersHtml(m, s)}
        <div class="pb-foot">
          <div class="page-action pb-hero">
            ${plate}
            ${hint ? `<p class="pb-hint" id="${HINT_ID}">${hint}</p>` : ''}
          </div>
          <div class="pb-more">
            <p class="pb-once">${t('prep.once')}${keys}</p>
            ${fills}${more}
          </div>
        </div>
      </section>
    </div>`;
}

// "Week complete", the card that ends a run in the dialog: how many sessions were played, what really changed
// (runChanges) and `next`, its button. A run that passed nothing says so instead.
export function weekDoneHtml({ played, missed, changes, next }) {
  const count = played === 1 ? t('prep.playedOne') : t('prep.playedMany', { n: formatNumber(played) });
  return html`
    <div class="week-done ${played ? 'pass' : 'fail'}" role="status">
      <h1>${played ? t('prep.weekDone') : t('practice.titleNone')}</h1>
      <p>${played ? count : t('practice.doneNone')}</p>
      ${changes.length ? `<div class="chips">${chipsHtml(changes)}</div>` : ''}
      ${played && missed ? `<p class="week-missed">${t('practice.doneMissed')}</p>` : ''}
      ${next}
    </div>`;
}
