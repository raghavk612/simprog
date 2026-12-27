import { t, tu, translateError, formatNumber } from '../../i18n/index.js';
import * as E from '../../engine.js';
import { tv } from '../../narrative.js';
import { sparkPoints } from '../../arcs.js';
import { play } from '../../audio.js';
import { announce } from '../../a11y.js';
import { state, estSrc, teamLabel, save, sorts, ui } from '../store.js';
import { sortRows, sortHead, columnLeaders, yearRank } from '../lists.js';
import { esc, html, capBadge, cap1, btn, pill, issueText, header, short2 } from '../markup.js';
import { energyLevel, moraleLevel, energyBar } from '../../teamLabels.js';
import { avatar } from '../avatar.js';
import { show } from '../dialogs.js';
import { notify } from '../toast.js';
import { app, modal } from '../page.js';
import { render } from '../shell.js';
import {
  courtHtml,
  courtOrder,
  courtLocked,
  flipOrder,
  shineStep,
  swapStarter,
  teamTools,
} from '../views/court.js';
import { lastName } from '../views/playerCard.js';
import { profileHtml, arcWords, NAME_MAX } from '../views/profile.js';
import { tierChipHtml, trendHtml, rateClass } from '../views/tier.js';
import { weekTrend } from '../../tiers.js';
import { otherSport, nameKey, tableKey, pickBestChart } from '../../sports/screens.js';
import { depthChartHtml, chartOrder } from '../views/depthChart.js';
import { pitchBoardHtml } from '../views/pitchBoard.js';
import { statsTableHtml } from '../views/sportStats.js';
import {
  MOTION_MS,
  afterMotion,
  countTo,
  endOnInput,
  flight,
  plainEdges,
  playOnce,
  reducedMotion,
  tween,
} from '../uiMotion.js';

// Team: the lineup as a half court (views/court.js draws it: the starting five on their spots, the bench under them)
// or, with Full stats, one player's card over the whole roster table. And the player profile, the full-screen dialog
// any page opens (views/profile.js draws it): opening it, flipping through the players, renaming, and its reveals.
//
// On the court a bench player is picked and then a starter pressed, or one is dragged onto the other, and the two swap.
// render() rebuilds the page, so nothing moves inside a render: a swap notes where every card was, and after the render
// the cards that changed places fly there from where they were. The five on the court are lit cards: a light runs
// round their gold rims a few times as the Roster opens, and once where the five changed (courtShine, at the end of
// the court's part).
let rosterFull = false;
let rosterSel = null; // the player shown on the card in Full stats

const energyWord = e => t(`rv.energy.${energyLevel(e)}`);
const moraleWord = m => t(`rv.morale.${moraleLevel(m)}`);
const playerStatus = p =>
  p.injury
    ? t('status.injured')
    : p.gpa < 2
      ? t('status.ineligible')
      : p.starter
        ? t('status.starter')
        : p.minutes
          ? t('status.rotation')
          : t('status.bench');
const ineligibleWhy = p =>
  p.injury ? t('status.injured') : p.gpa < 2 ? t('status.ineligible') : t('status.exhausted');
function rosterCard(p) {
  const r = E.ratings(p),
    b = E.bio(p),
    line = E.statLine(state, p),
    idx = state.players.indexOf(p),
    n = state.players.length;
  const ring = `conic-gradient(var(--score) ${r.ovr * 3.6}deg,var(--panel-3) 0)`;
  const stars = k =>
    `<span class="stars" role="img" aria-label="${esc(t('rv.stars', { k }))}">${[1, 2, 3].map(i => `<i class="${i <= k ? 'on' : ''}" aria-hidden="true">★</i>`).join('')}</span>`;
  const words = p.name.split(' '),
    first = words.slice(0, -1).join(' '),
    last = words.slice(-1)[0];
  return html`
    <section class="rv-hero" aria-live="polite">
      <button class="rv-arrow prev" data-action="rv-cycle" data-step="-1" aria-label="${esc(t('rv.prev'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button> <div class="rv-portrait">
        <span class="rv-num" aria-hidden="true">${esc(p.number)}</span>${avatar(p, 220)}<span class="rv-count">${idx + 1} / ${n}</span>
      </div> <div class="rv-main">
        <div class="rv-name">
          <span>${esc(first)}</span> <b>${esc(last)}</b><em>| ${esc(p.number)}</em>${capBadge(p.id)}
        </div> <div class="rv-row">
          <div class="rv-ovr">
            <span class="rv-tag">${tu('rv.overall')}</span>
            <div class="ovr-ring" style="background:${ring}"><b>${r.ovr}</b></div>
            <span class="rv-tier">${tierChipHtml(r.ovr)}${trendHtml(weekTrend(p), { words: false })}</span>
          </div> <div class="rv-arch">
            <span class="rv-tag">${esc(cap1(tv(r.archetype)))}</span>${r.attrs.map(a => `<div>${stars(a.stars)}<span>${esc(cap1(tv(a.name)))}</span></div>`).join('')}
          </div> <div class="rv-info">
            ${[
              [tu('rv.position'), cap1(tv(b.position)) + (b.assigned ? '*' : '')],
              [tu('rv.height'), b.height + (b.assigned ? '*' : '')],
              [tu('roster.energy'), cap1(energyWord(p.energy))],
              [tu('roster.morale'), cap1(moraleWord(p.morale))],
              [tu('rv.class'), cap1(tv(p.year))],
              [tu('roster.status'), cap1(playerStatus(p))],
            ]
              .map(([a, v]) => `<div><span class="rv-tag">${a}</span><strong>${esc(v)}</strong></div>`)
              .join('')}
          </div>
        </div> <div class="rv-stats">
          ${['ppg', 'rpg', 'apg', 'spg', 'bpg', 'fgp']
            .map(
              k => html`
                <div>
                  <strong>${line[k] == null ? '0.0' : line[k].toFixed(1)}</strong><span>${t(`stat.${k}`)}</span>
                </div>`,
            )
            .join('')}
          ${arcBlock(p)}<small>${line.est ? t('rv.estLine', { src: estSrc() }) : t(line.gp === 1 ? 'rv.seasonOne' : 'rv.seasonN', { n: line.gp })}</small>
        </div>
      </div> <div class="rv-side">
        ${btn(t('rv.fullProfile'), 'player', 'secondary small', `data-id="${p.id}"`)}
        ${btn(state.captain === p.id ? t('captain.is') : t('captain.name'), 'captain-set', 'secondary small', `data-id="${p.id}" aria-pressed="${state.captain === p.id}" ${state.captain === p.id || state.match ? 'disabled' : ''}`)}
        <label class="rv-start">
          <input type="checkbox" data-starter="${p.id}" ${p.starter ? 'checked' : ''} ${state.match ? 'disabled' : ''}> ${t('status.starter')}
        </label>
      </div> <button class="rv-arrow next" data-action="rv-cycle" data-step="1" aria-label="${esc(t('rv.next'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button>
    </section>`;
}
// Full stats: one row per player with the values the table shows and sorts by, in the order of the store's sort
// (the roster's own order until a header is clicked). The arrows on the player card step through this order.
const RATING_KEYS = ['ins', 'mid', 'tpt', 'perd', 'insd'],
  STAT_KEYS = ['gp', 'ppg', 'rpg', 'apg', 'spg', 'bpg'],
  LEAD_KEYS = ['ovr', ...RATING_KEYS, 'energy', 'ppg', 'rpg', 'apg', 'spg', 'bpg'];
function statsRows() {
  const est = E.estimateLines(state);
  const rows = state.players.map(p => ({
    p,
    r: E.ratings(p),
    b: E.bio(p),
    g: p.games ? E.perGame(p) : est[p.id],
  }));
  return sortRows(rows, sorts.stats, statValue);
}
function statValue({ p, r, b, g }, k) {
  if (k === 'name') return p.name;
  if (k === 'pos') return t(`rv.short.${b.position}`);
  if (k === 'yr') return yearRank(p.year);
  if (k === 'energy') return Math.round(p.energy);
  if (k in r) return r[k];
  return g[k];
}
// Who in the rotation can't play, above the court and above Full stats.
const issuesNotice = () => {
  const bad = E.lineupIssues(state);
  return bad.length ? `<p class="notice" role="status">${issueText(bad, true)}</p>` : '';
};
// Full stats' tools: the roster's count, the starters' balance and the captain, then the way back to the lineup and
// "Pick my best five" (the purple while it is the way forward; else the shell puts the week's next step in its slot).
function statsTools() {
  const { cap, capFor, balance, fix } = teamTools(state);
  return html`
    <div class="toolbar">
      <span>${pill(t('roster.spots', { n: state.players.length }))} ${balance ? pill(t('roster.balance', { list: balance })) : ''} ${capFor ? btn(cap ? t('flow.captain', { name: esc(cap.name) }) : `${t('flow.noCaptain')} · ${t('captain.name')}`, 'roster-captain', 'secondary small', `data-id="${capFor.id}"`) : ''}</span><span class="toolbar-go">${btn(t('roster.lineup'), 'roster-full', 'secondary')}${btn(t('flow.bestFive'), 'auto-lineup', fix ? 'primary' : 'secondary')}</span>
    </div>
    ${issuesNotice()}`;
}
// Another sport's Roster (src/sports/screens.js): its depth chart (views/depthChart.js) or, where the sport asks for
// it (`roster.view: 'pitch'`), its eleven on a pitch (views/pitchBoard.js); or with Full stats its own stat sheet
// (views/sportStats.js). Nothing is dragged: a player's button opens his profile, and "Set my best depth chart" asks
// the sport to draw the chart again.
function sportRoster(sport) {
  if (!rosterFull)
    return html`
      ${header(t('nav.roster'), t('sportScreens.rosterLead'))}
      ${sport.roster.view === 'pitch' ? pitchBoardHtml(state, sport, { avatar }) : depthChartHtml(state, sport, { avatar })}`;
  const spots = t('sportScreens.spots', {
    n: formatNumber(state.players.length),
    max: formatNumber(E.rosterMax(state)),
  });
  return html`
    ${header(t('nav.roster'), t('sportScreens.statsLead'))}
    <div class="toolbar">
      <span>${pill(spots)}</span><span class="toolbar-go">${btn(t(nameKey(sport, 'chart', 'back')), 'roster-full', 'secondary')}</span>
    </div>
    ${statsTableHtml(state, sport, {
      avatar,
      captain: capBadge,
      sort: sorts.stats,
      team: tu('rv.team', { team: esc(teamLabel()) }),
      record: tu(tableKey(sport, 'record', 'sportScreens.record'), {
        w: formatNumber(state.wins),
        l: formatNumber(state.losses),
        t: formatNumber(state.ties || 0),
        c: Math.round(state.chemistry),
      }),
    })}
    <p class="footnote">${t('sportScreens.statsNote')}</p>
    <p class="footnote">${t('captain.note')}</p>`;
}
// "Set my best depth chart" (actions.js runs it as a season action): the sport draws the chart again from who may play
// now; when that changes nothing it says so and the chart shakes. With fewer than the sport's minimum able to play no
// chart can be picked, and it says why (a stale chart it has cleared is saved and drawn again, its places empty).
export function setBestChart(sport) {
  const { outcome, changed } = pickBestChart(state);
  if (outcome === 'set') return void notify(t(nameKey(sport, 'chart', 'set')), { type: 'success' });
  if (outcome === 'short')
    notify(t('sportScreens.shortWhy', { need: formatNumber(E.startMin(state)) }), { type: 'error' });
  else notify(t(nameKey(sport, 'chart', 'stands')));
  if (changed) return;
  playOnce(app.querySelector('.dc-units-grid, .pt-board'), 'shake');
  return false;
}
export function roster() {
  const sport = otherSport(state);
  if (sport) return sportRoster(sport);
  if (!rosterFull)
    return html`
      ${header(t('nav.roster'), t('hb.r.lead'))}
      ${courtHtml(state, { avatar, notice: issuesNotice() }, { pick: pickedId() })}`;
  const tools = statsTools();
  if (!state.players.some(p => p.id === rosterSel))
    rosterSel = (state.players.find(p => p.starter) || state.players[0])?.id;
  const sel = state.players.find(p => p.id === rosterSel);
  const assigned = state.players.some(p => E.bio(p).assigned);
  const rows = statsRows(),
    lead = columnLeaders(rows, LEAD_KEYS, statValue);
  // a column's best value is bold (the team leader), so the table reads like a box score; compared as shown, so two
  // players with the same 18.0 are both bold
  const shown = (k, v) =>
    k in lead && k !== 'ovr' && k !== 'energy' && !RATING_KEYS.includes(k) ? v.toFixed(1) : v;
  const top = (row, k, v) =>
    lead[k] != null && shown(k, statValue(row, k)) === shown(k, lead[k]) ? `<b>${v}</b>` : v;
  // a rating is its number, in its band's colour (red, amber or green: src/tiers.js RATING_BANDS)
  const cell = (row, k) => `<td class="rating ${rateClass(row.r[k])}">${top(row, k, row.r[k])}</td>`;
  const head = (k, label, o) => sortHead('stats', sorts.stats, k, label, o);
  return html`
    ${header(t('nav.roster'), t('rv.intro'))} ${tools} ${sel ? rosterCard(sel) : ''} <div class="table-wrap rv-table">
      <div class="rv-team">
        <span>${tu('rv.team', { team: esc(teamLabel()) })}</span><span>${tu('rv.record', { w: state.wins, l: state.losses, c: Math.round(state.chemistry) })}</span>
      </div>
      <table aria-label="${esc(t('nav.roster'))}"> <thead>
          <tr>
            <th scope="col">${t('roster.start')}</th>${head('name', t('rv.name'), { first: 'asc' })}${head('pos', t('rv.pos'), { first: 'asc' })}${head('yr', t('rv.yr'))}${head('ovr', t('rv.ovr'), { cls: 'ovr-col' })}${RATING_KEYS.map(k => head(k, t(`rv.${k}`), { title: esc(t(`rv.${k}T`)) })).join('')}${head('energy', t('roster.energy'))}${STAT_KEYS.map(k => head(k, t(`stat.${k}`), { title: esc(t(`stat.${k}Title`)) })).join('')}
          </tr>
        </thead>
        <tbody> ${rows
          .map(row => {
            const { p, r, b, g } = row;
            return html`
              <tr class="${p.id === rosterSel ? 'selected' : ''} ${E.eligible(p) ? '' : 'out'}" data-select="${p.id}">
                <td><input type="checkbox" data-starter="${p.id}" ${p.starter ? 'checked' : ''} aria-label="${esc(t('roster.startAria', { name: p.name }))}" ${state.match ? 'disabled' : ''}></td><td><button class="player-cell" data-action="rv-select" data-id="${p.id}" ${p.id === rosterSel ? 'aria-current="true"' : ''}>${avatar(p, 34)}<div><strong>${esc(p.name)}${capBadge(p.id)}</strong><small>#${esc(p.number)}${E.eligible(p) ? '' : ` · <span class="warn-text">${esc(ineligibleWhy(p))}</span>`}</small></div></button></td><td>${esc(t(`rv.short.${b.position}`))}${b.assigned ? '*' : ''}</td><td>${esc(short2(tv(p.year)))}</td><td class="ovr-col">${top(row, 'ovr', r.ovr)}${trendHtml(weekTrend(p))}</td>${RATING_KEYS.map(k => cell(row, k)).join('')}<td>${energyBar(p.energy)}<span class="${rateClass(p.energy)}">${top(row, 'energy', Math.round(p.energy))}</span></td><td>${g.gp}</td>${['ppg', 'rpg', 'apg', 'spg', 'bpg'].map(k => `<td class="${g.est ? 'est' : ''}">${top(row, k, g[k].toFixed(1))}</td>`).join('')}
              </tr>`;
          })
          .join('')}
        </tbody>
      </table>
    </div> <p class="footnote">
      ${t('rv.footnote', { italic: `<span class="est-key">${t('rv.italic')}</span>`, src: estSrc() })}
      ${assigned ? ` ${t('rv.assignedNote')}` : ''}
    </p>
    <p class="footnote">${t('captain.note')}</p>`;
}
// A player's development arc on the Full stats card: skill sparkline with a text alternative, ceiling hint, and a
// Breakout or Slump tag (thresholds in arcs.js). The profile draws its own from the same words (views/profile.js).
function arcBlock(p) {
  const { a, trend, room } = arcWords(p),
    pts = a.show ? sparkPoints(a.series) : '',
    end = pts.split(' ').at(-1).split(',');
  return html`
    <aside class="arc" aria-label="${esc(t('arc.title'))}">
      <div class="arc-top">
        <span class="rv-tag">${tu('arc.title')}</span>${a.tag ? `<b class="arc-tag ${a.tag}">${t(`arc.${a.tag}`)}</b>` : ''}
      </div>
      ${
        a.show
          ? html`
            <svg class="spark" viewBox="0 0 120 32" role="img" aria-label="${esc(trend)}" focusable="false">
              <polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${end[0]}" cy="${end[1]}" r="3" fill="currentColor"/>
            </svg>
            <small>${trend}</small>`
          : `<small>${t('arc.none')}</small>`
      }
      ${a.tag ? `<small>${t(`arc.${a.tag}Note`)}</small>` : ''}<small>${room}</small>
    </aside>`;
}
export function toggleFullRoster() {
  rosterFull = !rosterFull;
  ui.rosterPick = null;
  render();
}
// The captain button in the toolbar: Full stats on that player's card, with the focus on Name captain.
export function showCaptain(id) {
  const sport = otherSport(state);
  if (sport) {
    profile(id); // another sport's captain is named from his profile
    // on soccer's board the focus goes to the button that does it, as basketball's does
    if (sport.roster.view === 'pitch')
      modal.querySelector('[data-action="lk-captain"]')?.focus({ preventScroll: false });
    return;
  }
  rosterFull = true;
  ui.rosterPick = null;
  rosterSel = id;
  render();
  const b = document.querySelector('.rv-side [data-action="captain-set"]');
  if (b && !b.disabled) b.focus({ preventScroll: true });
}
export function selectPlayer(id) {
  rosterSel = id;
  render();
}
export function cycleRoster(step) {
  const list = state ? statsRows().map(x => x.p) : [];
  if (!list.length) return;
  const i = Math.max(
    0,
    list.findIndex(p => p.id === rosterSel),
  );
  rosterSel = list[(i + step + list.length) % list.length].id;
  play('select');
  render();
  document.querySelector(`.rv-arrow.${step > 0 ? 'next' : 'prev'}`)?.focus({ preventScroll: true });
}
// The court: Esc cancels a pick. Full stats: the left and right arrow keys step through the players.
export function onRosterKey(e) {
  if (document.body.dataset.view !== 'roster' || modal.open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target.closest?.('input,select,textarea')) return;
  if (otherSport(state)) return; // another sport's chart has no pick to drop and no card to step through
  if (!rosterFull) {
    if (e.key === 'Escape' && !e.defaultPrevented && cancelPick()) e.preventDefault();
    return;
  }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    cycleRoster(e.key === 'ArrowRight' ? 1 : -1);
  }
}

// ---- The court: picking, swapping and what moves after ----

const isPhone = () => document.documentElement.dataset.mode === 'compact';
const cardEls = () => [...app.querySelectorAll('.ct .pc')];
const mainEl = id => app.querySelector(`.ct .pc-main[data-id="${id}"]`);
// Where a card stands: its spot on the court (0–4), or the bench.
const placeOf = el => el.closest('.ct-spot')?.dataset.spot ?? 'bench';
// Every card's box and place, by player id, as the page shows them now.
const cardPlaces = () =>
  new Map(cardEls().map(el => [+el.dataset.id, { rect: el.getBoundingClientRect(), place: placeOf(el) }]));
// The picked bench player's id, or null. A pick whose player is no longer on the bench (released, or started from Full
// stats) is none, and there is none while the court is locked.
function pickedId() {
  const id = ui.rosterPick;
  if (id == null || courtLocked(state)) return null;
  return courtOrder(state).bench.some(p => p.id === id) ? id : null;
}
// A press on a card. A bench card is picked to swap in; pressed again it drops the pick on a laptop and opens its
// profile on a phone. A starter swaps with the picked player, or with nobody picked opens its profile.
export function rosterCardClick(id) {
  if (courtLocked(state)) return profile(id);
  const { starters, bench } = courtOrder(state),
    pick = pickedId();
  if (starters.some(p => p?.id === id)) return pick === null ? profile(id) : seat(pick, id);
  if (!bench.some(p => p.id === id)) return;
  if (pick !== id) return pickCard(id);
  if (isPhone()) return profile(id);
  cancelPick();
}
function pickCard(id) {
  ui.rosterPick = id;
  render();
  playOnce(app.querySelector('.ct-row'), 'ct-cue'); // the floor rings pulse once: every starter is now a target
  announce(t('roster.swapHint', { last: lastName(state.players.find(p => p.id === id).name) }));
}
// Drops the pick; false when there was none. The focus goes back to the card when its own button (the hint's) is gone.
export function cancelPick() {
  const id = pickedId();
  ui.rosterPick = null;
  if (id === null) return false;
  render();
  if (!app.contains(document.activeElement)) mainEl(id)?.focus({ preventScroll: true });
  return true;
}
// A press on an empty spot (fewer than five starters): the picked bench player starts.
export function startPicked() {
  const pick = pickedId();
  if (pick !== null && courtOrder(state).starters.includes(null)) seat(pick);
}
// A card dropped (drag.js) on one in the other group: the starter of the two sits and the other starts. A bench card
// dropped on an empty spot starts with nobody sitting. The dropped card is already where it was let go, so it does
// not fly.
export function dropOnCard(from, onto) {
  const id = +from.dataset.id;
  play('select');
  if (onto.matches('.ct-empty')) return seat(id, null, id);
  const [starter, sub] = from.dataset.role === 'starter' ? [from, onto] : [onto, from];
  seat(+sub.dataset.id, +starter.dataset.id, id);
}
// Starts `inId`, in place of `outId` or (null) in an empty spot, then says so; `dropped` is the card a drag has
// already carried there. The focus follows him when the button that was pressed (an empty spot's) is gone.
function seat(inId, outId = null, dropped = null) {
  const last = id => lastName(state.players.find(p => p.id === id)?.name ?? ''),
    before = cardPlaces();
  try {
    if (outId === null) E.setStarter(state, inId, true);
    else swapStarter(state, outId, inId);
  } catch (err) {
    play('error');
    notify(translateError(err.message), { type: 'error' });
    return;
  }
  ui.rosterPick = null;
  save();
  shineHeld = NO_SWEEP;
  render();
  const lit = shineHeld;
  shineHeld = null;
  if (!app.contains(document.activeElement)) mainEl(inId)?.focus({ preventScroll: true });
  const said =
    outId === null
      ? t('roster.started', { name: last(inId) })
      : t('roster.swapped', { in: last(inId), out: last(outId) });
  notify(said, { type: 'success' });
  flyCards(before, inId, dropped, lit);
}
// After the render: every card that changed places (the one or two that moved, and any starter the new five moved to
// another spot) flies there from where it was, and once they have landed on their own the floor ring under the new
// starter bursts and the rims of the starters in `lit` sweep (a sweep as shineStep gives it). An input mid-flight
// lands them at once, with no burst and no sweep. Under reduced motion nothing flies.
function flyCards(before, inId, dropped, lit) {
  if (reducedMotion()) return;
  for (const el of cardEls()) {
    const id = +el.dataset.id,
      was = before.get(id);
    if (was && id !== dropped && was.place !== placeOf(el)) flight(was.rect, el);
  }
  afterMotion(MOTION_MS.flight, natural => {
    if (!natural) return;
    playOnce(mainEl(inId)?.closest('.ct-spot')?.querySelector('.ct-ring'), 'burst');
    sweep(lit);
  });
}

// ---- The starting five's shine (ruling R85) ----
//
// A starter's card rests on a steady gold rim (card.css .pc-lit). On arrival a light runs round all five, a moment
// apart, SHINE_PLAYS times; after that every change to the five runs it once round the cards that changed
// (views/court.js shineStep says which and how often). Each turn is played once (uiMotion.js playOnce: the class is
// `pc-glint`, so Fewer flashes leaves it out as reduced motion does), any input ends the sweep wherever it is, and
// nothing loops. High contrast and forced colours show the rim alone.
const NO_SWEEP = { ids: [], laps: 0 };
let shine = null; // who stood where when the court last showed (shineStep's memo); null until it shows on this visit
let shineHeld = null; // while seat() draws a swap: the sweep to play once the flights have landed
// The light runs round each of these starters' rims `laps` times, one card a moment after the other. A card's turns
// follow one another; an input ends them all where they are, and a card a redraw has taken away turns no more.
function sweep({ ids, laps }) {
  if (!ids.length || plainEdges()) return;
  let stopped = false,
    turning = 0;
  // noted before any turn is, so an input stops the sweep before it ends the turns (finishAll goes in that order)
  const over = endOnInput(() => {
    stopped = true;
  });
  const done = () => {
    if (--turning === 0) over();
  };
  const turn = (card, left) => {
    const plays = playOnce(card, 'pc-glint', {
      onEnd() {
        if (stopped || left <= 1 || !card.isConnected) return done();
        card.style.setProperty('--pc-glint-i', 0); // the stagger is the first turn's
        turn(card, left - 1);
      },
    });
    if (!plays) done();
  };
  const cards = ids.map(id => mainEl(id)?.closest('.pc')).filter(Boolean);
  turning = cards.length;
  if (!turning) return over();
  cards.forEach((card, i) => {
    card.style.setProperty('--pc-glint-i', i);
    turn(card, laps);
  });
}
// shell.js render() calls this after every draw, with whether the Roster is the page. A swap's own sweep waits for its
// flights (seat holds it); every other change to the five sweeps at once.
export function courtShine(onRoster) {
  if (!onRoster || otherSport(state)) {
    shine = null;
    return;
  }
  const spots = rosterFull ? null : courtOrder(state).starters.map(p => p?.id ?? null),
    step = shineStep(shine, spots);
  shine = step.memo;
  if (shineHeld) shineHeld = step;
  else sweep(step);
}
// The carousel's dots: the one for the spot nearest the row's middle is on. The row tells of its scroll (main.js), and
// render() puts the row back where it was, which scrolls it again.
export function onRosterScroll(e) {
  const row = e.target;
  if (!row.classList?.contains('ct-row')) return;
  const box = row.getBoundingClientRect(),
    middle = box.left + box.width / 2,
    far = [...row.children].map(spot => {
      const r = spot.getBoundingClientRect();
      return Math.abs(r.left + r.width / 2 - middle);
    }),
    near = far.indexOf(Math.min(...far));
  app.querySelectorAll('.ct-dot').forEach((dot, i) => dot.classList.toggle('on', i === near));
}
// Full stats: clicking anywhere on a table row (other than its controls) shows that player.
export function onRosterRowClick(e) {
  const tr = e.target.closest?.('tr[data-select]');
  if (!tr || e.target.closest('input,button,a,select')) return;
  rosterSel = +tr.dataset.select;
  play('select');
  render();
}

// ---- The player profile: a full-screen dialog over whatever page opened it ----
//
// The dialog keeps its bar and its arrows; only the pieces of the profile that follow the save (data-part) are swapped,
// on a flip and after a rename, so a button that is being pressed is still there for its click and the focus stays put.

const TURN_MS = { out: 230, in: 330 }; // a flip: the old player turns away, then the new one turns in
const TURN_DEG = 80; // how far round, edge on to the coach
const TURN_FAINT = 0.15; // how faint at that point
const SWIPE_PX = 50; // a sideways drag across the hero flips from here
let profileId = null; // whose profile the dialog shows
let turn = null; // the flip that is turning now (its tween)
let swipeFrom = null; // where a press on the hero began

const profileEl = () => (modal.open ? modal.querySelector('.pf') : null);
// The order profiles flip in: the court's (its five, then the bench), or another sport's own (down its depth chart).
function profileOrder() {
  const sport = otherSport(state);
  return sport ? chartOrder(state, sport) : flipOrder(state);
}
function profileMarkup() {
  const p = state?.players.find(x => x.id === profileId),
    order = p ? profileOrder() : [];
  return p ? profileHtml(p, { state, avatar }, { index: order.indexOf(p.id), total: order.length }) : '';
}
export function profile(id) {
  if (!state?.players.some(p => p.id === +id)) return;
  landTurn();
  profileId = +id;
  show(profileMarkup(), { full: true });
  reveal();
}
// The reveals: the numbers count up, and the hexagon, the arc and the bars draw themselves (roster-profile.css, under
// .pf-reveal), all within the reveal time. Any input ends them. Under reduced motion the markup's own end state stands.
function reveal() {
  const pf = profileEl();
  if (!pf || reducedMotion()) return;
  for (const el of pf.querySelectorAll('[data-count]')) {
    el.textContent = formatNumber(0); // now, not a frame late: the value it will reach never shows first
    countTo(el, 0, +el.dataset.count, MOTION_MS.reveal);
  }
  playOnce(pf, 'pf-reveal');
}
// Brings the open profile up to date with the save, and with whose it is: each piece whose markup has changed is
// replaced and the rest is left alone. If the focus was in a piece that went, it goes to the same field or button of
// the new one, or else to an arrow.
function redrawProfile() {
  const pf = profileEl();
  if (!pf) return;
  const fresh = document.createElement('template'),
    active = pf.contains(document.activeElement) ? document.activeElement : null,
    again = active?.id
      ? `#${active.id}`
      : active?.dataset.action
        ? `[data-action="${active.dataset.action}"]`
        : null;
  fresh.innerHTML = profileMarkup();
  for (const part of fresh.content.querySelectorAll('[data-part]')) {
    const live = pf.querySelector(`[data-part="${part.dataset.part}"]`);
    if (live && !live.isEqualNode(part)) live.replaceWith(part);
  }
  if (active && !active.isConnected)
    ((again && pf.querySelector(again)) || pf.querySelector('.pf-arrow'))?.focus({ preventScroll: true });
}
// One half of a flip: draw(p) poses the profile as p goes from 0 to 1 (now, and then every frame), and then() runs
// once at the end, or as soon as any input ends it.
function turnPhase(ms, draw, then) {
  let over = false;
  draw(0);
  return tween(ms, p => {
    if (over) return;
    draw(p);
    if (p < 1) return;
    over = true;
    then();
  });
}
// Lands a flip that is still turning, both halves of it.
function landTurn() {
  while (turn) {
    const now = turn;
    now.finish();
    if (turn === now) turn = null;
  }
}
// The arrows, ← and →, and a swipe: the next or the previous player in the order the court shows them (its five, then
// the bench), round and round. The profile turns away and the new one turns in, replaying its reveals; a flip never
// waits for the one before, which lands at once. Under reduced motion the new profile simply shows.
export function profileStep(step) {
  const pf = profileEl(),
    order = pf ? profileOrder() : [];
  if (order.length < 2) return;
  landTurn();
  const dir = step < 0 ? -1 : 1,
    at = Math.max(0, order.indexOf(profileId)),
    flip = pf.querySelector('.pf-flip');
  profileId = order[(at + dir + order.length) % order.length];
  play('select');
  if (reducedMotion()) return redrawProfile();
  const pose = (deg, shown) => {
    flip.style.transform = `rotateY(${deg}deg)`;
    flip.style.opacity = String(shown);
  };
  turn = turnPhase(
    TURN_MS.out,
    p => pose(-dir * TURN_DEG * p, 1 - (1 - TURN_FAINT) * p),
    () => {
      redrawProfile();
      reveal();
      turn = turnPhase(
        TURN_MS.in,
        p => pose(dir * TURN_DEG * (1 - p), TURN_FAINT + (1 - TURN_FAINT) * p),
        () => {
          flip.style.transform = flip.style.opacity = '';
          turn = null;
        },
      );
    },
  );
}
// The name field. Enter (the form's submit) or leaving the field saves what it holds, trimmed, at most NAME_MAX
// characters; an empty name or the same one changes nothing, and nor does anything during a live game. The profile
// stays open on the renamed player.
export function renamePlayer(form) {
  const field = form.elements.name,
    p = state.players.find(x => x.id === +form.dataset.id);
  form.classList.remove('pf-editing');
  if (!p) return;
  const name = field.value.trim().slice(0, NAME_MAX);
  if (!name || name === p.name || state.match) {
    field.value = p.name;
    return;
  }
  p.name = name;
  save();
  render();
  play('confirm');
  redrawProfile();
}
const renameForm = el => (profileEl() ? el.closest?.('#rename-form') : null);
// What the dialog hears while it holds a profile (main.js binds each to #modal).
export const PROFILE_EVENTS = {
  // ← and → flip, except from a field, where they move the caret. A held key is one press.
  keydown(e) {
    if (!profileEl() || e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') || e.target.closest?.('input, select, textarea'))
      return;
    e.preventDefault();
    profileStep(e.key === 'ArrowRight' ? 1 : -1);
  },
  // A press on the name begins an edit, and so does typing in it; a press on the hero may become a swipe.
  pointerdown(e) {
    const form = renameForm(e.target);
    if (form && !form.elements.name.readOnly) form.classList.add('pf-editing');
    swipeFrom =
      e.isPrimary && profileEl() && e.target.closest?.('.pf-hero') ? { x: e.clientX, y: e.clientY } : null;
  },
  input(e) {
    renameForm(e.target)?.classList.add('pf-editing');
  },
  // A drag across the hero, more sideways than up or down: to the left for the next player, to the right for the last.
  pointerup(e) {
    const from = swipeFrom;
    swipeFrom = null;
    if (!from || !profileEl()) return;
    const dx = e.clientX - from.x,
      dy = e.clientY - from.y;
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy)) profileStep(dx < 0 ? 1 : -1);
  },
  // Leaving the name field saves it.
  focusout(e) {
    const form = renameForm(e.target);
    if (form?.isConnected && e.target === form.elements.name) renamePlayer(form);
  },
  // Esc while renaming puts the name back and ends the edit, without closing the dialog; the next Esc closes it.
  cancel(e) {
    const form = e.target === modal && profileEl()?.querySelector('#rename-form.pf-editing');
    if (!form) return;
    e.preventDefault();
    form.elements.name.value = form.elements.name.defaultValue;
    form.classList.remove('pf-editing');
  },
};
