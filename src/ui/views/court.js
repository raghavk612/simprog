// The Roster screen's court, as a model and markup only: no DOM, so node's tests build it, and roster.css draws it. The
// model: where the starting five stand on the half court, who is on the bench, the order profiles flip through, how the
// starting five rates, and what the tools above it say. screens/roster.js holds the pick and makes the swaps.
import * as E from '../../engine.js';
import { t, formatNumber, localeTag } from '../../i18n/index.js';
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
const MIN_GAP = 0.1; // five that are not the best always read as below it
const PLUS =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 5v14M5 12h14"/></svg>';
const CROSS =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>';
// The tools' icons, drawn on each plate's gold tab: the captain's armband with its C, a stats table, and a star for the
// best five.
const TOOL_ICONS = {
  captain:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 8.4l18-3.2v10.4L3 18.8z"/><path d="M14.4 9.7a3.2 3.2 0 1 0 0 4.6"/></svg>',
  stats:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 5h16v14H4zM4 9.7h16M4 14.3h16M9.5 5v14"/></svg>',
  five: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="ct-solid" d="M12 2.8l2.7 5.7 6.2.8-4.5 4.3 1.1 6.2-5.5-3-5.5 3 1.1-6.2-4.5-4.3 6.2-.8z"/></svg>',
};
export const SHINE_PLAYS = 3; // R85: the starters' sweep plays about three times a visit, then the rim rests
// The half court's lines, basket at the top: the key and its arc, the three-point line, the backboard, the rim and the
// lane's hash lines. Stretched to the court's box, with strokes that keep their width.
const LINES = html`
  <svg class="ct-lines" viewBox="0 0 1000 410" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path d="M425 8V138H575V8"/><path d="M425 138A75 60 0 0 0 575 138"/>
    <path d="M105 8V76C150 360 850 360 895 76V8"/><path d="M470 18H530"/>
    <circle class="ct-rim" cx="500" cy="34" r="9"/><path class="ct-faint" d="M455 8V76M545 8V76"/>
  </svg>`;
const oneDecimal = n => Math.round(n * 10) / 10;
// The meter's numbers as text: always one decimal ("79.0", "−0.1"), in the language's own digits and separator.
const oneDecimalText = n =>
  Number(n).toLocaleString(localeTag(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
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
/* The starters' mean OVR, whether they are what autoLineup would pick, and how far below that best mean they sit: 0
   for the best five, and at least MIN_GAP for any other (autoLineup ranks by skill and energy, so its five can rate
   no higher by OVR, and five that are not the best never read as level with it). Null while the court is locked, when
   autoLineup can't be asked. */
export function lineupRating(s) {
  if (courtLocked(s)) return null;
  const mine = s.players.filter(p => p.starter);
  const picked = autoPicked(s).filter(p => p.starter);
  const pickedIds = new Set(picked.map(p => p.id));
  const avg = oneDecimal(avgOvr(mine));
  const best = mine.length === picked.length && mine.every(p => pickedIds.has(p.id));
  return {
    avg,
    best,
    gap: best ? 0 : Math.max(MIN_GAP, oneDecimal(oneDecimal(avgOvr(picked)) - avg)),
  };
}

/* Sit one starter and start another, who takes the minutes the starter held, so a rotation that added up still does
   when the incoming player already held some (the engine keeps a new starter's own minutes, and has no setter for
   them). Nothing changes during a live game, nor unless both are on the roster. */
export function swapStarter(s, outId, inId) {
  if (s.match) throw Error('Finish the current game first.');
  const onRoster = id => s.players.some(p => p.id === +id);
  if (!onRoster(outId) || !onRoster(inId)) throw Error('Choose a player');
  const held = s.players.find(p => p.id === +outId).minutes;
  E.setStarter(s, outId, false);
  const incoming = E.setStarter(s, inId, true);
  if (held > 0) incoming.minutes = held;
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

/* Which starters' rims sweep after a draw (R85), and what to remember for the next one. `memo` is the visit so far
   (null as the Roster opens): the player on each spot when the court last showed, and how many sweeps have played.
   `spots` is who stands on each spot now (an id, or null for an empty one), or null while Full stats covers the court.
   The court's first showing sweeps all five; after that only the spots whose player changed (a swap, "Pick my best
   five", a starter ticked in Full stats), in spot order. Once SHINE_PLAYS have played, a change lands on the steady
   rim. */
export function shineStep(memo, spots) {
  const was = memo ?? { spots: null, plays: 0 };
  if (!spots) return { memo: was, ids: [] };
  const changed = spots.filter((id, i) => id !== null && id !== was.spots?.[i]),
    ids = was.plays < SHINE_PLAYS ? changed : [];
  return { memo: { spots: [...spots], plays: was.plays + (ids.length ? 1 : 0) }, ids };
}

// ---- The markup ----

// The "Starting five rating" meter: the mean OVR as bars and a number, then "Best" or how far below the best five it
// is, both numbers to one decimal.
function meterHtml(s) {
  const rating = lineupRating(s);
  if (!rating) return '';
  const lit = Math.min(BARS, Math.max(0, Math.round((rating.avg - BAR_FROM) / BAR_STEP))),
    bars = Array.from({ length: BARS }, (_, i) => `<i${i < lit ? ' class="on"' : ''}></i>`).join(''),
    delta = rating.best
      ? `<span class="ct-delta best">${t('roster.ratingBest')}</span>`
      : `<span class="ct-delta down">−${oneDecimalText(rating.gap)}</span>`;
  return html`
    <dl class="ct-meter">
      <dt>${t('roster.rating')}</dt>
      <dd><span class="ct-bars" aria-hidden="true">${bars}</span><b class="ct-avg">${oneDecimalText(rating.avg)}</b>${delta}</dd>
    </dl>`;
}
// One of the tools: a slanted plate with its icon on a gold tab and its words, which are its whole name (roster.css
// .ct-tool). `way` makes it the purple way forward; `attrs` are the button's own.
const toolHtml = ({ action, icon, label, way = false, attrs = '' }) =>
  `<button class="ct-tool ${way ? 'primary' : 'secondary'}" data-action="${action}"${attrs ? ` ${attrs}` : ''}><span class="ct-tool-ic" aria-hidden="true">${TOOL_ICONS[icon]}</span><span class="ct-tool-l">${label}</span></button>`;
// The captain plate's two lines: a small line over the large one. With a captain that is "Captain:" over the name,
// cut from the one sentence ("Captain: {{name}}") wherever a language puts the name; with none, "No captain yet" over
// "Name captain", with the dot between them kept for a screen reader. Read through, the words are the sentence the
// button always said.
const NAME_MARK = '\u0001';
function captainWords(cap) {
  const small = text => (text ? `<span class="ct-tool-k">${text}</span>` : ''),
    large = text => `<span class="ct-tool-n">${text}</span>`;
  if (!cap) return `${small(t('flow.noCaptain'))}<span class="sr-only"> · </span>${large(t('captain.name'))}`;
  const [lead, tail = ''] = t('flow.captain', { name: NAME_MARK }).split(NAME_MARK);
  return small(lead) + large(esc(cap.name)) + small(tail);
}
// The row above the court: the roster's count, the meter, then today's tools. "Pick my best five" is the purple only
// while it is the way forward.
function headHtml(s) {
  const { cap, capFor, balance, fix } = teamTools(s),
    captain = captainWords(cap);
  return html`
    <div class="ct-head">
      <p class="ct-count">${t('nav.groups.team')} · ${t('roster.spots', { n: formatNumber(s.players.length) })}</p>
      ${meterHtml(s)}
      <div class="ct-tools">
        ${balance ? `<span class="pill ct-balance">${t('roster.balance', { list: balance })}</span>` : ''}
        ${capFor ? toolHtml({ action: 'roster-captain', icon: 'captain', label: captain, attrs: `data-id="${esc(capFor.id)}"` }) : ''}
        ${toolHtml({ action: 'roster-full', icon: 'stats', label: t('roster.fullStats') })}
        ${toolHtml({ action: 'auto-lineup', icon: 'five', label: t('flow.bestFive'), way: fix })}
      </div>
    </div>`;
}

// The Roster's court: the row above it, the half court with the starting five on its spots (a spot is never Prep's
// .slot; one with no starter is .ct-empty, which a bench card can be dropped on), the bench, and while a bench player is picked the hint that says what a starter's press will do. ctx is what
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
  // an empty spot (fewer than five starters) is a button while a bench player is picked: it starts him
  const open = picked
    ? `<button class="ct-open" data-action="rv-spot" aria-label="${esc(t('roster.startAria', { name: picked.name }))}">${PLUS}</button>`
    : '';
  const spot = (p, i) => html`
    <li class="ct-spot${p ? '' : ' ct-empty'}" data-spot="${i}">
      <span class="ct-ring" aria-hidden="true"></span>
      ${p ? playerCardHtml(p, cards, { size: 'big', role: 'starter', action, pending, lit: true }) : picked ? open : ''}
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
