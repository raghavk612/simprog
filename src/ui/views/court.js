// The Roster screen's court, as a model and markup only: no DOM, so node's tests build it, and roster.css draws it. The
// model: where the starting five stand on the half court, who is on the bench, the order profiles flip through, how the
// starting five rates, and what the tools above it say. screens/roster.js holds the pick and makes the swaps.
import * as E from '../../engine.js';
import { t, formatNumber } from '../../i18n/index.js';
import { captainPick, positionBalance } from '../lists.js';
import { esc, html } from '../html.js';
import { playerCardHtml, lastName } from './playerCard.js';

const ovr = p => E.ratings(p).ovr;
const byOvr = (a, b) => ovr(b) - ovr(a);
const END_SPOTS = [0, 4];
const FILL_ORDER = [2, 1, 3, 0, 4];
const BARS = 10; // the meter's bars: one lit per BAR_STEP of mean OVR from BAR_FROM up
const BAR_FROM = 60;
const BAR_STEP = 3;
const CROSS =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>';
// The half court's lines, basket at the top: the key and its arc, the three-point line, the backboard, the rim and the
// lane's hash lines. Stretched to the court's box, with strokes that keep their width.
const LINES = html`
  <svg class="ct-lines" viewBox="0 0 1000 410" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path d="M425 8V138H575V8"/><path d="M425 138A75 60 0 0 0 575 138"/>
    <path d="M105 8V76C150 360 850 360 895 76V8"/><path d="M470 18H530"/>
    <circle class="ct-rim" cx="500" cy="34" r="9"/><path class="ct-faint" d="M455 8V76M545 8V76"/>
  </svg>`;
const oneDecimal = n => Math.round(n * 10) / 10;
const avgOvr = players => (players.length ? players.reduce((sum, p) => sum + ovr(p), 0) / players.length : 0);

/* Nothing on the court can change during a live game or once the season is over (the engine's open() throws). */
export const courtLocked = s => !!(s.match || s.finished);

/* Forwards, best first, take the end spots; the rest, best first, fill 2, 1, 3, 0, 4 skipping what is taken. With fewer
   than five starters the spots left over are null. */
export function courtOrder(s) {
  const starters = s.players.filter(p => p.starter).sort(byOvr);
  const forwards = starters.filter(p => E.bio(p).position === 'Forward').slice(0, END_SPOTS.length);
  const spots = Array(5).fill(null);
  forwards.forEach((p, i) => (spots[END_SPOTS[i]] = p));
  const rest = starters.filter(p => !forwards.includes(p));
  for (const spot of FILL_ORDER) {
    if (spots[spot] === null && rest.length) spots[spot] = rest.shift();
  }
  // everyone not on a spot sits: the players who don't start, and any starter past the fifth (Full stats can tick six)
  const bench = s.players.filter(p => !spots.includes(p)).sort(byOvr);
  return { starters: spots, bench };
}

/* Player ids in the order profiles flip: court spots 0–4, then the bench. */
export function flipOrder(s) {
  const { starters, bench } = courtOrder(s);
  return [...starters, ...bench].filter(Boolean).map(p => p.id);
}

/* The roster as autoLineup would leave it. */
function autoPicked(s) {
  const clone = structuredClone(s);
  E.autoLineup(clone);
  return clone.players;
}
/* Whether "Pick my best five" would change nothing: those five start already, on the minutes it gives. */
export function bestFiveStands(s) {
  if (courtLocked(s)) return false;
  return autoPicked(s).every(
    (p, i) => p.starter === !!s.players[i].starter && p.minutes === s.players[i].minutes,
  );
}
/* The starters' mean OVR, whether they are what autoLineup would pick, and how far below that best mean they sit; null
   while the court is locked, when autoLineup can't be asked. */
export function lineupRating(s) {
  if (courtLocked(s)) return null;
  const mine = s.players.filter(p => p.starter);
  const picked = autoPicked(s).filter(p => p.starter);
  const pickedIds = new Set(picked.map(p => p.id));
  const avg = oneDecimal(avgOvr(mine));
  return {
    avg,
    best: mine.length === picked.length && mine.every(p => pickedIds.has(p.id)),
    gap: Math.max(0, oneDecimal(oneDecimal(avgOvr(picked)) - avg)),
  };
}

/* Sit one starter and start another. Nothing changes during a live game, nor unless both are on the roster. */
export function swapStarter(s, outId, inId) {
  if (s.match) throw Error('Finish the current game first.');
  const onRoster = id => s.players.some(p => p.id === +id);
  if (!onRoster(outId) || !onRoster(inId)) throw Error('Choose a player');
  E.setStarter(s, outId, false);
  E.setStarter(s, inId, true);
}

/* What the tools above the court and above Full stats say: the captain (or null), the player the captain button opens
   Full stats on (the captain, or with none yet the best candidate), the starters' position balance in words, and
   whether "Pick my best five" is the way forward (the lineup has a problem, or picking it is the week's next step). */
export function teamTools(s) {
  const cap = s.players.find(p => p.id === s.captain) ?? null,
    capFor = cap ?? captainPick(s.players, ovr, E.eligible) ?? s.players.find(p => p.starter) ?? s.players[0];
  const balance = positionBalance(s.players.filter(p => p.starter).map(p => E.bio(p).position))
    .map(([k, n]) => `${formatNumber(n)} ${t(`rv.short.${k}`)}`)
    .join(' · ');
  return {
    cap,
    capFor: capFor ?? null,
    balance,
    fix: E.nextStep(s).view === 'roster' || E.lineupIssues(s).length > 0,
  };
}

// ---- The markup ----

// The "Starting five rating" meter: the mean OVR as bars and a number, then "Best" or how far below the best five it
// is. Five that differ from autoLineup's without rating lower (it ranks by skill and energy, not OVR) get neither.
function meterHtml(s) {
  const rating = lineupRating(s);
  if (!rating) return '';
  const lit = Math.min(BARS, Math.max(0, Math.round((rating.avg - BAR_FROM) / BAR_STEP))),
    bars = Array.from({ length: BARS }, (_, i) => `<i${i < lit ? ' class="on"' : ''}></i>`).join(''),
    delta = rating.best
      ? `<span class="ct-delta best">${t('roster.ratingBest')}</span>`
      : rating.gap > 0
        ? `<span class="ct-delta down">−${formatNumber(rating.gap)}</span>`
        : '';
  return html`
    <dl class="ct-meter">
      <dt>${t('roster.rating')}</dt>
      <dd><span class="ct-bars" aria-hidden="true">${bars}</span><b class="ct-avg">${formatNumber(rating.avg)}</b>${delta}</dd>
    </dl>`;
}
// The row above the court: the roster's count, the meter, then today's tools. "Pick my best five" is the purple only
// while it is the way forward.
function headHtml(s) {
  const { cap, capFor, balance, fix } = teamTools(s),
    captain = cap
      ? t('flow.captain', { name: esc(cap.name) })
      : `${t('flow.noCaptain')} · ${t('captain.name')}`;
  return html`
    <div class="ct-head">
      <p class="ct-count">${t('nav.groups.team')} · ${t('roster.spots', { n: formatNumber(s.players.length) })}</p>
      ${meterHtml(s)}
      <div class="ct-tools">
        ${balance ? `<span class="pill ct-balance">${t('roster.balance', { list: balance })}</span>` : ''}
        ${capFor ? `<button class="secondary small" data-action="roster-captain" data-id="${esc(capFor.id)}">${captain}</button>` : ''}
        <button class="secondary" data-action="roster-full">${t('roster.fullStats')}</button>
        <button class="${fix ? 'primary' : 'secondary'}" data-action="auto-lineup">${t('flow.bestFive')}</button>
      </div>
    </div>`;
}

// The Roster's court: the row above it, the half court with the starting five on its spots (a spot is never Prep's
// .slot), the bench, and while a bench player is picked the hint that says what a starter's press will do. ctx is what
// the screen knows and a view can't: `avatar` (a player's portrait) and `notice` (who in the rotation can't play, as
// markup, or ''). `pick` is the picked bench player's id; anyone else's is no pick. While the court is locked every
// card opens its profile, and there is no pick and no meter.
export function courtHtml(s, ctx, { pick = null } = {}) {
  const { starters, bench } = courtOrder(s),
    locked = courtLocked(s),
    picked = locked ? null : (bench.find(p => p.id === pick) ?? null),
    cards = { state: s, avatar: ctx.avatar },
    action = locked ? 'player' : 'rv-card',
    pending = picked?.name ?? '';
  const spot = (p, i) => html`
    <li class="ct-spot" data-spot="${i}">
      <span class="ct-ring" aria-hidden="true"></span>
      ${p ? playerCardHtml(p, cards, { size: 'big', role: 'starter', action, pending }) : ''}
    </li>`;
  const seat = p =>
    `<li>${playerCardHtml(p, cards, { size: 'small', role: 'bench', action, picked: p === picked })}</li>`;
  return html`
    <div class="ct${picked ? ' ct-picking' : ''}${locked ? ' ct-locked' : ''}">
      ${headHtml(s)}
      ${ctx.notice ?? ''}
      <section class="ct-court" aria-labelledby="ct-h">
        <h2 class="ct-h" id="ct-h">${t('box.starters')}</h2>
        ${LINES}
        <ul class="ct-row" data-keep-scroll>${starters.map(spot).join('')}</ul>
        <div class="ct-dots" aria-hidden="true">
          ${starters.map((_, i) => `<i class="ct-dot${i ? '' : ' on'}"></i>`).join('')}
        </div>
      </section>
      <section class="bn" aria-labelledby="bn-h">
        <h2 class="bn-h" id="bn-h">${t('box.bench')} <span class="bn-n">${formatNumber(bench.length)}</span></h2>
        <ul class="bn-grid">${bench.map(seat).join('')}</ul>
      </section>
      ${
        picked
          ? html`
        <p class="ct-hint">
          <span>${t('roster.swapHint', { last: esc(lastName(picked.name)) })}</span>
          <button class="ct-cancel" data-action="rv-cancel" aria-label="${esc(t('confirm.no'))}">${CROSS}</button>
        </p>`
          : ''
      }
    </div>`;
}
