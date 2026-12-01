import { t, tu, translateError } from '../../i18n/index.js';
import * as E from '../../engine.js';
import { tv } from '../../narrative.js';
import { arc, roomLevel, sparkPoints } from '../../arcs.js';
import { play } from '../../audio.js';
import { announce } from '../../a11y.js';
import { state, estSrc, teamLabel, save, sorts, ui } from '../store.js';
import { sortRows, sortHead, columnLeaders, yearRank } from '../lists.js';
import { esc, html, capBadge, cap1, btn, pill, issueText, header, short2, f1 } from '../markup.js';
import { energyLevel, moraleLevel, energyBar } from '../../teamLabels.js';
import { avatar } from '../avatar.js';
import { show } from '../dialogs.js';
import { notify } from '../toast.js';
import { app, modal } from '../page.js';
import { render } from '../shell.js';
import { courtHtml, courtOrder, courtLocked, swapStarter, teamTools } from '../views/court.js';
import { lastName } from '../views/playerCard.js';
import { MOTION_MS, flight, playOnce, reducedMotion, tween } from '../uiMotion.js';

// Team: the lineup as a half court (views/court.js draws it: the starting five on their spots, the bench under them)
// or, with Full stats, one player's card over the whole roster table.
//
// On the court a bench player is picked and then a starter pressed, or one is dragged onto the other, and the two swap.
// render() rebuilds the page, so nothing moves inside a render: a swap notes where every card was, and after the render
// the cards that changed places fly there from where they were.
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
export function roster() {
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
  // players with the same grade or the same 18.0 are both bold
  const shown = (k, v) =>
    RATING_KEYS.includes(k) ? E.grade(v) : k in lead && k !== 'ovr' && k !== 'energy' ? v.toFixed(1) : v;
  const top = (row, k, v) =>
    lead[k] != null && shown(k, statValue(row, k)) === shown(k, lead[k]) ? `<b>${v}</b>` : v;
  const cell = (row, k) =>
    `<td class="grade g-${E.grade(row.r[k])[0]}">${top(row, k, E.grade(row.r[k]))}</td>`;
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
                <td><input type="checkbox" data-starter="${p.id}" ${p.starter ? 'checked' : ''} aria-label="${esc(t('roster.startAria', { name: p.name }))}" ${state.match ? 'disabled' : ''}></td><td><button class="player-cell" data-action="rv-select" data-id="${p.id}" ${p.id === rosterSel ? 'aria-current="true"' : ''}>${avatar(p, 34)}<div><strong>${esc(p.name)}${capBadge(p.id)}</strong><small>#${esc(p.number)}${E.eligible(p) ? '' : ` · <span class="warn-text">${esc(ineligibleWhy(p))}</span>`}</small></div></button></td><td>${esc(t(`rv.short.${b.position}`))}${b.assigned ? '*' : ''}</td><td>${esc(short2(tv(p.year)))}</td><td class="ovr-col">${top(row, 'ovr', r.ovr)}</td>${RATING_KEYS.map(k => cell(row, k)).join('')}<td>${energyBar(p.energy)}${top(row, 'energy', Math.round(p.energy))}</td><td>${g.gp}</td>${['ppg', 'rpg', 'apg', 'spg', 'bpg'].map(k => `<td class="${g.est ? 'est' : ''}">${top(row, k, g[k].toFixed(1))}</td>`).join('')}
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
// A player's development arc: skill sparkline with a text alternative, ceiling hint, and a Breakout or Slump tag (thresholds in arcs.js).
function arcBlock(p) {
  const a = arc(p),
    lvl = roomLevel(E.growthRoom(p.skill, p.ceil)),
    rf = Math.round(a.from),
    rt = Math.round(a.to);
  const alt = a.show
      ? t(rt > rf ? 'arc.rose' : rt < rf ? 'arc.fell' : 'arc.flat', { from: rf, to: rt, n: a.games })
      : '',
    pts = a.show ? sparkPoints(a.series) : '',
    end = pts.split(' ').at(-1).split(',');
  const stars = p.work
    ? `<span role="img" aria-label="${esc(t('scoutP.workAria', { k: p.work }))}">${[1, 2, 3, 4, 5].map(i => (i <= p.work ? '★' : '☆')).join('')}</span>`
    : '';
  return html`
    <aside class="arc" aria-label="${esc(t('arc.title'))}">
      <div class="arc-top">
        <span class="rv-tag">${tu('arc.title')}</span>${a.tag ? `<b class="arc-tag ${a.tag}">${t(`arc.${a.tag}`)}</b>` : ''}
      </div>
      ${
        a.show
          ? html`
            <svg class="spark" viewBox="0 0 120 32" role="img" aria-label="${esc(alt)}" focusable="false">
              <polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${end[0]}" cy="${end[1]}" r="3" fill="currentColor"/>
            </svg>
            <small>${alt}</small>`
          : `<small>${t('arc.none')}</small>`
      }
      ${a.tag ? `<small>${t(`arc.${a.tag}Note`)}</small>` : ''}<small>${p.ceil ? `${t('arc.potential', { n: p.ceil })} · ` : ''}${t('arc.room', { level: t(`arc.level.${lvl}`) })}${stars ? ` · ${t('scoutP.work')} ${stars}` : ''}</small>
    </aside>`;
}
export function profile(id) {
  const p = state.players.find(p => p.id === +id);
  if (!p) return;
  const b = E.bio(p),
    r = E.ratings(p),
    g = E.statLine(state, p);
  show(
    html`
      <div class="profile-head">
        ${avatar(p, 96)}
        <div>
          <span class="eyebrow">${tu('profile.kicker', { n: esc(p.number) })}</span>
          <h1>${esc(p.name)}${capBadge(p.id)}</h1>
          <p>
            ${esc(tv(b.position))} · ${esc(b.height)}${b.assigned ? ` (${t('profile.est')})` : ''} · ${esc(tv(p.year))} · ${r.ovr} ${t('rv.ovr')} · ${esc(tv(r.archetype))}
          </p>
        </div>
      </div>
      <div class="profile-stats">
        ${[
          [t('roster.skill'), Math.round(p.skill)],
          [t('roster.energy'), Math.round(p.energy)],
          [t('roster.morale'), Math.round(p.morale)],
          [t('roster.gpa'), p.gpa.toFixed(2)],
          [g.est ? `${t('stat.ppg')} (${t('profile.est')})` : t('stat.ppg'), f1(g.ppg)],
          [t('stat.rpg'), f1(g.rpg)],
          [t('stat.apg'), f1(g.apg)],
          [t('stat.spg'), f1(g.spg)],
          [t('stat.bpg'), f1(g.bpg)],
          [t('stat.fgp'), f1(g.fgp)],
          [t('profile.risk'), p.energy < 45 ? t('profile.riskHigh') : t('profile.riskLow')],
        ]
          .map(([a, b]) => `<div><strong>${b}</strong><span>${a}</span></div>`)
          .join('')}
      </div>
      <p>${p.injury ? t('profile.injured', { n: p.injury }) : t('profile.healthy')}</p>
      ${arcBlock(p)}
      <form id="rename-form" data-id="${p.id}">
        <label for="rename">${t('profile.rename')}</label>
        <input id="rename" name="name" maxlength="36" value="${esc(p.name)}" required><button class="primary" ${state.match ? 'disabled' : ''}>${t('profile.save')}</button>
      </form>
      <small>${p.custom ? t('profile.custom') : t('profile.sourceName', { name: esc(p.originalName) })} ${t('profile.renameNote')}</small>
      <div class="modal-actions">
        ${state.captain === p.id ? '' : btn(t('flow.makeCaptain'), 'lk-captain', 'secondary', `data-id="${p.id}" ${state.match ? 'disabled' : ''}`)}
        ${btn(t('profile.release'), 'release', 'danger-button', `data-id="${p.id}" ${state.match ? 'disabled' : ''}`)}
      </div>`,
  );
}
export function toggleFullRoster() {
  rosterFull = !rosterFull;
  ui.rosterPick = null;
  render();
}
// The captain button in the toolbar: Full stats on that player's card, with the focus on Name captain.
export function showCaptain(id) {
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
  render();
  if (!app.contains(document.activeElement)) mainEl(inId)?.focus({ preventScroll: true });
  const said =
    outId === null
      ? t('roster.started', { name: last(inId) })
      : t('roster.swapped', { in: last(inId), out: last(outId) });
  notify(said, { type: 'success' });
  flyCards(before, inId, dropped);
}
// After the render: every card that changed places (the one or two that moved, and any starter the new five moved to
// another spot) flies there from where it was, and once they have landed on their own the floor ring under the new
// starter bursts. An input mid-flight lands them at once, with no burst. Under reduced motion nothing flies.
function flyCards(before, inId, dropped) {
  if (reducedMotion()) return;
  for (const el of cardEls()) {
    const id = +el.dataset.id,
      was = before.get(id);
    if (was && id !== dropped && was.place !== placeOf(el)) flight(was.rect, el);
  }
  // Frame time, which is the clock tween() counts on: the wall clock can read a few ms short when the flights land on
  // their own, since the frame that starts them may begin before this line runs.
  const frameTime = () => document.timeline.currentTime,
    from = frameTime();
  tween(MOTION_MS.flight, p => {
    if (p < 1 || frameTime() - from < MOTION_MS.flight) return;
    playOnce(mainEl(inId)?.closest('.ct-spot')?.querySelector('.ct-ring'), 'burst');
  });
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
// The rename form in a player's profile.
export function renamePlayer(form) {
  const name = new FormData(form).get('name').trim();
  if (!name) return;
  state.players.find(p => p.id === +form.dataset.id).name = name.slice(0, 36);
  save();
  modal.close();
  render();
  play('confirm');
}
