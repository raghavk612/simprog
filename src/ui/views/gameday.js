// Game day before tip-off, as a model and markup only: no DOM, so node's tests build it, and gameday.css draws it. The
// matchup slab, the tale of the tape (the model's own readiness figures), the starting five as player cards and the
// game plan: the coach picks the system and tempo before tip-off, and tipOff() copies the pick onto the match, the same
// fields the sideline menu sets during play. screens/game.js holds the pick and passes in what needs the browser.
import * as E from '../../engine.js';
import { gameStakes } from '../../stakes.js';
import { t, formatDate, formatNumber } from '../../i18n/index.js';
import { tv } from '../../narrative.js';
import { energyLevel, moraleLevel, matchupLevel, strengthLevel } from '../../teamLabels.js';
import { readyFigures } from '../pageHead.js';
import { drawing } from '../drawings/index.js';
import { esc, html } from '../html.js';
import { slabHtml, sentence } from './panel.js';
import { playerCardHtml } from './playerCard.js';
import { tipoffModel, beforeHtml, planSlots, planPreview } from './tipoff.js';

export const TACTICS = ['balanced', 'zone', 'pressure', 'perimeter'];
export const PACES = ['steady', 'fast'];
export const DEFAULT_PLAN = E.MATCH_START; // what every game starts on, until Game day picks another

// A validated copy of a pick; anything unknown falls back to the defaults.
export function startingPlan(pick) {
  return {
    tactic: TACTICS.includes(pick?.tactic) ? pick.tactic : DEFAULT_PLAN.tactic,
    pace: PACES.includes(pick?.pace) ? pick.pace : DEFAULT_PLAN.pace,
  };
}

// The cards to draw. The counter badge only shows once the opponent has been scouted.
export function planCards(s, pick) {
  const plan = startingPlan(pick);
  const counter = s.scouted ? E.COUNTER[E.opponent(s).style] : null;
  return {
    tactics: TACTICS.map(key => ({ key, selected: plan.tactic === key, counter: counter === key })),
    paces: PACES.map(key => ({ key, selected: plan.pace === key })),
  };
}

// ---- The tale of the tape ----

const LOW_ENERGY = ['tired', 'exhausted'];
const LOW_MORALE = ['restless', 'unhappy'];
const LOWER_IS_BETTER = ['oppRating', 'injury']; // a next-game modifier that helps the Kangs when it is negative
const FULL = 100; // the top of the skill, energy, morale and chemistry scales
const TICK =
  '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';

// The readiness figures, as the game model counts them for the next game (E.modelSnapshot: buffs and next-game
// modifiers in, the bench out), one row each:
//   skill     the rotation's team skill against the opponent's strength, and the odds word (favoured, even, underdog)
//   energy, morale   the rotation's, each with its word's level
//   chem      the team's chemistry
//   style     the opponent's style once scouted, or { unscouted, film }: film says a prep day is left to watch it
//   travel    away (with what the trip costs) or home
//   timeouts  how many the game starts with
//   mods      the next-game modifiers as chips ({ k, v }); none most weeks
export function tapeRows(s) {
  const M = E.modelSnapshot(s),
    ready = readyFigures(s),
    preview = E.tipoffPreview(s);
  return [
    {
      id: 'skill',
      us: Math.round(M.skill),
      them: Math.round(M.rating),
      odds: matchupLevel(M.skill, M.rating),
    },
    { id: 'energy', value: ready.energy, level: energyLevel(ready.energy) },
    { id: 'morale', value: ready.morale, level: moraleLevel(ready.morale) },
    { id: 'chem', value: Math.round(M.chem) },
    s.scouted
      ? { id: 'style', style: E.opponent(s).style }
      : { id: 'style', unscouted: true, film: s.actions > 0 },
    preview.away ? { id: 'travel', away: true, cost: preview.travel } : { id: 'travel', away: false },
    { id: 'timeouts', n: preview.timeouts },
    { id: 'mods', chips: preview.mods.map(([k, v]) => ({ k, v })) },
  ];
}

// ---- The markup ----

// A bar's fill, from 0 to 1 (the bar is drawn with a transform).
const share = v => Math.min(1, Math.max(0, v / FULL)).toFixed(2);
// `ghost` is the clip of the striped piece the picked tempo takes off the end of the energy bar (a preview slot).
const bar = (v, ghost = null) => html`
  <span class="gd-bar" aria-hidden="true">
    <i style="--v:${share(v)}"></i>
    ${ghost === null ? '' : `<span class="gd-bar-ghost ghost-stripes" data-pv-slot="drainBar" data-pv-as="clip-path" data-pv-rest="${esc(ghost)}" style="clip-path:${esc(ghost)}"></span>`}
  </span>`;
// A figure with its word and its bar: the word is red when the level is one of `low`. `rest` (the energy's row) is
// what the picked tempo costs: the words after the figure and the bar's striped piece, both preview slots, so a tempo
// card under the pointer shows its own there (preview.js).
const figureRow = (id, label, r, word = '', low = [], rest = null) => html`
  <div class="gd-row gd-row-${id}">
    <dt>${label}</dt>
    <dd>
      <b class="gd-n">${formatNumber(r.value)}</b>
      ${word ? `<span class="gd-w ${low.includes(r.level) ? 'bad' : 'good'}">${word}</span>` : ''}
      ${bar(r.value, rest ? rest.drainBar : null)}
    </dd>
    ${rest ? `<dd class="gd-pv" data-pv-slot="drain" data-pv-rest="${esc(rest.drain)}">${esc(rest.drain)}</dd>` : ''}
  </div>`;
// One next-game modifier, green when it helps the Kangs (the press room's chips).
function modChip({ k, v }) {
  const n = Number.isInteger(v) ? v : Math.round(v * 100) / 100,
    good = LOWER_IS_BETTER.includes(k) ? n < 0 : n > 0;
  return `<span class="chip ${good ? 'good' : 'bad'}">${n > 0 ? '+' : '−'}${formatNumber(Math.abs(n))} ${t(`chip.${k}`)}</span>`;
}

// The Ready plate. `pick` is the plan picked so far: what its tempo costs stands in the energy's row and what its
// system changes in the plan's row, and both are preview slots for the plan cards (the plate is their scope).
function tapeHtml(s, opp, pick) {
  const rows = Object.fromEntries(tapeRows(s).map(r => [r.id, r])),
    { skill, energy, morale, chem, style, travel, timeouts, mods } = rows,
    plan = startingPlan(pick),
    pace = planSlots(s, 'pace', plan.pace),
    system = planSlots(s, 'tactic', plan.tactic).plan;
  const theirs = style.unscouted
    ? html`
        <span class="gd-w">${t('game.unscouted')}</span>
        ${style.film ? `<button class="secondary small" data-view="practice">${t('gameday.film', { prep: t('nav.practice') })}</button>` : ''}`
    : `<b class="gd-style">${t(`style.${style.style}`)}</b>`;
  return html`
    <section class="card gd-ready" aria-labelledby="gd-ready-h">
      <h2 id="gd-ready-h">${t('gameday.ready')}</h2>
      <button class="secondary small gd-model" data-action="model">${t('tipoff.model')}</button>
      <dl class="gd-tape">
        <div class="gd-row gd-row-skill">
          <dt>${t('game.teamSkill')}</dt>
          <dd>
            <span class="gd-split">
              <b class="gd-us-n"><span class="sr-only">${esc(t('game.kangs'))} </span>${formatNumber(skill.us)}</b>
              <span class="gd-sb" aria-hidden="true"><i class="gd-us-b" style="flex-grow:${skill.us}"></i><i class="gd-them-b" style="flex-grow:${skill.them}"></i></span>
              <b class="gd-them-n"><span class="sr-only">${esc(opp)} </span>${formatNumber(skill.them)}</b>
            </span>
            <span class="gd-odds ${skill.odds}">${t(`game.odds.${skill.odds}`)}</span>
          </dd>
        </div>
        ${figureRow('energy', t('tipoff.energy'), energy, t(`rv.energy.${energy.level}`), LOW_ENERGY, pace)}
        ${figureRow('morale', t('tipoff.morale'), morale, t(`rv.morale.${morale.level}`), LOW_MORALE)}
        ${figureRow('chem', t('metrics.chemistry'), chem)}
        <div class="gd-row gd-row-style"><dt>${t('gameday.theirStyle')}</dt><dd>${theirs}</dd></div>
        <div class="gd-row gd-row-timeouts">
          <dt>${t('tipoff.timeouts')}</dt><dd><b class="gd-n">${formatNumber(timeouts.n)}</b></dd>
        </div>
        <div class="gd-row gd-row-plan">
          <dt>${t('gameday.step.plan')}</dt>
          <dd class="gd-pv" data-pv-slot="plan" data-pv-rest="${esc(system)}">${esc(system)}</dd>
        </div>
      </dl>
      ${travel.away ? `<p class="gd-travel">${t('tipoff.travel', { n: formatNumber(travel.cost) })}</p>` : ''}
      ${
        mods.chips.length
          ? `<div class="gd-mods"><h3>${t('tipoff.mods')}</h3><div class="chips">${mods.chips.map(modChip).join('')}</div></div>`
          : ''
      }
    </section>`;
}

// The game's line under the matchup: which game it is, its kind (or the season's run once the eliminations start),
// the date, the time and the venue.
function gameLine(s, o) {
  const plan = E.seasonPlan(s),
    varsity = (s.level ?? 'varsity') === 'varsity',
    kind =
      s.week >= plan.cut
        ? t(varsity ? 'season.runState' : 'season.runTitle')
        : o.type
          ? tv(o.type)
          : t('game.typeDefault');
  return [
    t('landing.nextGame', { n: formatNumber(s.week + 1), total: formatNumber(s.schedule.length) }),
    esc(kind),
    esc(formatDate(o.date)),
    esc(o.time),
    esc(o.venue),
  ]
    .filter(Boolean)
    .map(part => `<span>${part}</span>`)
    .join('<i aria-hidden="true"> · </i>');
}

// The night's stakes (src/stakes.js): one line, such as "Crosstown rivals: Juanita" or "Win or go home", on a plate in
// the night's colour; nothing on an ordinary night. Its tags name the plate's colour classes. It leads the game's line
// under the matchup (matchupHtml), so it takes no row of its own: the sideways phone and the 1280 × 800 laptop have none
// to spare.
export function stakesHtml(s, week = s.week) {
  const st = gameStakes(s, week);
  if (!st.line) return '';
  const tags = st.tags.map(tag => ` gd-night-${tag}`).join('');
  return `<b class="gd-stakes${tags}"><span>${esc(t(st.line.key, st.line.params))}</span></b>`;
}

// The matchup slab. The heading is the page's title, for screen readers and the focus; the big names and "VS" repeat
// it for the eye. Both sides slide in once, when the screen is arrived at (ctx.arrive). The opponent's strength is the
// model's (next-game modifiers in), the figure the tape sets against the Kangs' skill, so the screen shows one.
function matchupHtml(s, o, ctx) {
  const strength = Math.round(E.modelSnapshot(s).rating),
    level = strengthLevel(strength),
    theirs = ctx.crest
      ? `<img src="${esc(ctx.crest)}" alt="" decoding="async">`
      : `<span class="gd-crest-text">${esc(ctx.crestText)}</span>`;
  return slabHtml({
    cls: `gd-mu${ctx.arrive ? ' gd-arrive' : ''}`,
    body: html`
      <span class="gd-mu-art" aria-hidden="true">${drawing('pages', 'gameday')}<span class="ka-scrim"></span></span>
      <h1 class="sr-only" tabindex="-1">${t('game.vs', { opp: esc(o.opponent) })}</h1>
      <div class="gd-team gd-us">
        <span class="gd-crest"><img src="${esc(ctx.kangsLogo)}" alt=""></span>
        <div class="gd-id">
          <b class="gd-name" aria-hidden="true">${esc(t('game.kangs'))}</b>
          <span class="gd-sub">${t('gameday.record', { r: `<b>${esc(ctx.record)}</b>` })}</span>
        </div>
      </div>
      <div class="gd-mid">
        <b class="gd-vs" aria-hidden="true">${t('gameday.vs')}</b>
        <span class="gd-where">${t(o.home ? 'game.homeGame' : 'game.awayGame')}</span>
      </div>
      <div class="gd-team gd-them">
        <span class="gd-crest">${theirs}</span>
        <div class="gd-id">
          <b class="gd-name" aria-hidden="true">${esc(o.opponent)}</b>
          <span class="gd-sub">
            ${t('gameday.strength', { n: `<b>${formatNumber(strength)}</b>` })} · ${t(`game.strengthLevel.${level}`)}
          </span>
        </div>
      </div>
      <p class="gd-info">
        ${stakesHtml(s)} ${gameLine(s, o)}
      </p>`,
  });
}

function fiveHtml(s, ctx) {
  const cards = { state: s, avatar: ctx.avatar };
  return html`
    <section class="gd-five" aria-labelledby="gd-five-h">
      <div class="gd-head">
        <h2 class="gd-h" id="gd-five-h">${t('game.startingFive')}</h2>
        <button class="secondary small" data-action="rotation">${t('game.adjust')}</button>
      </div>
      <ul class="gd-five-row" data-keep-scroll>
        ${s.players
          .filter(p => p.starter)
          .map(p => `<li>${playerCardHtml(p, cards, { size: 'small', role: 'starter', stats: false })}</li>`)
          .join('')}
      </ul>
    </section>`;
}

// One plan card: a button whose name is its title, its line and its badge, so a line or a name that the card cuts
// short is still read whole; everything visible inside it is decoration for that name.
function planHtml(s, kind, card, badge) {
  const title = t(`${kind}.${card.key}`),
    line = t(`gameplan.line.${card.key}`),
    tag = card.counter ? badge : '',
    name = [title, line, tag].map(sentence).filter(Boolean).join('. ');
  return html`
    <button class="gd-plan" data-action="gp-pick" data-kind="${kind}" data-key="${card.key}"
      aria-pressed="${card.selected}" aria-label="${esc(name)}" data-pv-src="${esc(planPreview(s, kind, card.key))}">
      <span class="gd-plan-art" aria-hidden="true">
        ${drawing('plans', card.key)}<span class="gd-plan-check">${TICK}</span>
        ${tag ? `<span class="gd-plan-badge">${esc(tag)}</span>` : ''}
      </span>
      <span class="gd-plan-text" aria-hidden="true">
        <b class="gd-plan-name">${title}</b><span class="gd-plan-line">${line}</span>
      </span>
    </button>`;
}
function plansHtml(s, o, pick) {
  const cards = planCards(s, pick),
    badge = t('gameplan.counter', { style: t(`style.${o.style}`) }),
    group = (kind, id, title, list) => html`
      <section class="gd-picks gd-picks-${kind}">
        <h2 class="gd-h" id="${id}">${title}</h2>
        <div class="gd-plan-row" role="group" aria-labelledby="${id}">
          ${list.map(card => planHtml(s, kind, card, badge)).join('')}
        </div>
      </section>`;
  return (
    group('tactic', 'gd-plan-h', t('gameplan.title'), cards.tactics) +
    group('pace', 'gd-tempo-h', t('game.tempo'), cards.paces)
  );
}

// Game day before tip-off. ctx is what the screen knows and a view can't: `avatar` (a player's portrait), `crest` (the
// opponent's logo, or null) and `crestText` (its letters, shown when there is none), `kangsLogo`, `record` ("3–1"),
// `stage` (the 3D gym's frame, which stays in the page), `action` (the way forward: Tip off, or the week's next step
// with Tip off beside it), `pick` (the game plan picked so far) and `arrive` (the screen has just been opened).
// The order is the reading order, and the keyboard's: the matchup, the gym, the tape (with "How the model works", whose
// figures it holds), the five, the plan, then the foot: the steps before tip-off as chips, and the way on. The screen
// is the preview's scope: a plan card under the pointer shows what it changes in the tape (preview.js).
export function gamedayHtml(s, ctx) {
  const o = E.opponent(s);
  return html`
    <div class="gd" data-pv-scope>
      ${matchupHtml(s, o, ctx)}
      <div class="gd-stage">${ctx.stage}</div>
      ${tapeHtml(s, o.opponent, ctx.pick)}
      ${fiveHtml(s, ctx)}
      ${plansHtml(s, o, ctx.pick)}
      <div class="gd-foot">
        ${beforeHtml(tipoffModel(s))}
        ${ctx.action}
      </div>
    </div>`;
}
