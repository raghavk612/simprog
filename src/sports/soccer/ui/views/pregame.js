// Soccer game day before the kick-off: the matchup (both teams, their records, where and when, the Kangs' last
// results), the team's rating, chemistry and links, the standing plan the coach takes into the match (the engine's
// TACTICS: formation, pressing, the defensive line, tempo, width), the eleven that plan starts as cards on a lit
// pitch in its shape, and the one way forward, Kick off. No DOM.
//
// The cards, the links and the readout need the squad (squad.js squadOf, which the app's host gives); without it
// (a host that has only the eleven) each player is his number and name on a plain card. css/squad.css draws them;
// squadMotion.js moves them when the formation changes.
import { html, esc } from '../../../../ui/html.js';
import { PLAN_GROUPS } from '../adapters.js';
import { READY_MOST, spotAt, glyphOf } from '../../squad.js';
import { ui, tacticName, tacticHint, groupName, posName } from './words.js';
import { glyphHtml, linksHtml, pipsHtml } from '../../squadParts.js';
import { formHtml } from './formGuide.js';
import { pitchMarks, PITCH_VIEW } from '../../pitch.js';

const PORTRAIT_PX = 64;
const oneDecimal = (c, n) => c.n(n, 1);

function planRow(c, group, value) {
  const id = `scp-l-${group}`;
  return html`
    <div class="fbp-row">
      <p class="fbp-rowhead"><span class="fbg-lab" id="${id}">${esc(c.up(groupName(c, group)))}</span><span class="fbg-hint">${esc(tacticHint(c, group, value))}</span></p>
      <div class="fbg-seg" role="group" aria-labelledby="${id}">
        ${PLAN_GROUPS[group]
          .map(
            key => html`
              <button type="button" class="fbg-chip${group === 'formation' ? ' sq-fchip' : ''}" aria-pressed="${key === value}" data-sc="plan" data-group="${group}" data-key="${key}">${group === 'formation' ? glyphHtml(glyphOf(key)) : ''}${esc(tacticName(c, group, key))}</button>`,
          )
          .join('')}
      </div>
    </div>`;
}
/* A team of the matchup: its crest, name, record and where it plays; `form` (the Kangs') adds the last results. */
const teamHtml = (c, team, cls, form = null) => html`
  <div class="fbp-team ${cls}">
    <span class="fbg-crest" aria-hidden="true">${esc(team.short)}</span>
    <b>${esc(team.name)}</b>
    <small>${team.record ? esc(team.record) : ''}${team.record && team.where ? ' · ' : ''}${esc(team.where ?? '')}</small>
    ${form ? formHtml(form, formWords(c)) : ''}
  </div>`;
const formWords = c => ({
  label: ui(c, 'pre.form'),
  W: ui(c, 'bug.win'),
  D: ui(c, 'bug.draw'),
  L: ui(c, 'bug.loss'),
  none: ui(c, 'pre.formNone'),
  letters: { W: ui(c, 'pre.formW'), D: ui(c, 'pre.formD'), L: ui(c, 'pre.formL') },
});

/* The readout under the matchup: the eleven's rating with each line's, the team's chemistry, and how many of the
   links between neighbours are strong. */
function readoutHtml(c, squad) {
  const { rating, chemistry, links, strong } = squad,
    units = (rating?.units ?? [])
      .filter(u => u.value !== null)
      .map(u => `<span>${esc(groupName(c, u.id))} <b>${esc(oneDecimal(c, u.value))}</b></span>`)
      .join('');
  return html`
    <dl class="sq-readout">
      ${
        rating?.team != null
          ? html`<div class="sq-stat sq-stat-ovr"><dt>${esc(c.t('sportScreens.teamRating'))}</dt><dd><b class="sq-big">${esc(oneDecimal(c, rating.team))}</b><span class="sq-units">${units}</span></dd></div>`
          : ''
      }
      <div class="sq-stat"><dt>${esc(c.t('metrics.chemistry'))}</dt><dd><b class="sq-big">${esc(c.n(chemistry))}</b><span class="sq-meter" aria-hidden="true"><s style="--v:${(Math.max(0, Math.min(100, chemistry)) / 100).toFixed(2)}"></s></span></dd></div>
      <div class="sq-stat"><dt>${esc(c.t('soccer.board.links'))}</dt><dd><b class="sq-big">${esc(c.n(strong))}<small>/${esc(c.n(links.length))}</small></b><span class="sq-units">${esc(c.t('soccer.board.linksOf', { strong: c.n(strong), all: c.n(links.length) }))}</span></dd></div>
    </dl>`;
}

// The pitch's markings for the eleven's picture (pitch.js): drawn once, under the players.
const PITCH_LINES = `<svg class="scp-lines" viewBox="${PITCH_VIEW}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${pitchMarks({ spots: 'scp-mark' })}</svg>`;
const TURF = `<span class="sq-turf" aria-hidden="true">${PITCH_LINES}<i class="sq-glow"></i></span>`;

/* One starter's card at his place: his overall and the place's role, his portrait, number and name (adapters.js
   elevenOf `label`: his surname, with his initial where the squad has it twice) and his three marks. Without the
   squad's figures it is his number and name alone. One out of his position is marked, and said under the picture. */
function cardHtml(c, p) {
  const spot = p.spot ?? spotAt(p),
    rated = Number.isFinite(p.ovr),
    said = rated
      ? ui(c, 'pre.card', {
          number: p.number,
          name: p.name,
          pos: posName(c, p.role),
          ovr: c.n(p.ovr),
          ready: c.n(p.ready.points),
          most: c.n(READY_MOST),
        })
      : `${p.number} ${p.name}, ${posName(c, p.role)}`;
  return html`
    <li class="scp-spot${p.fit ? '' : ' out'}" data-sq-id="${esc(p.id)}" style="--lx:${spot.lying.x}%;--ly:${spot.lying.y}%;--sx:${spot.standing.x}%;--sy:${spot.standing.y}%">
      <span class="sq-card${rated ? '' : ' sq-plain'}" data-sq-move${p.tier ? ` data-tier="${p.tier}"` : ''} aria-hidden="true">
        <i class="sq-sheen"></i>
        ${rated ? `<b class="sq-ovr">${esc(c.n(p.ovr))}</b>` : ''}
        <i class="sq-role">${esc(p.role)}</i>
        ${p.player && c.portrait ? `<span class="sq-port">${c.portrait(p.player, PORTRAIT_PX)}</span>` : ''}
        ${p.captain ? `<b class="sq-cap">${esc(c.t('captain.c'))}</b>` : ''}
        <span class="scp-num" aria-hidden="true">${esc(p.number)}</span>
        <span class="scp-name" aria-hidden="true">${esc(p.label)}</span>
        ${p.ready ? pipsHtml(p.ready.points) : ''}
      </span>
      <span class="fbg-sr">${esc(said)}</span>
    </li>`;
}
/** The eleven in its shape (the own goal on the left of a lying pitch, at the foot of a standing one), over the
    links between neighbours. */
function elevenHtml(c, eleven, squad) {
  if (!eleven) return `<p class="fbg-hint" role="status">${esc(ui(c, 'pre.short'))}</p>`;
  const players = squad?.players ?? eleven.players,
    out = players.filter(p => !p.fit),
    links = squad?.links ?? [];
  return html`
    <p class="fbg-hint">${esc(ui(c, 'pre.elevenLine', { formation: tacticName(c, 'formation', eleven.formation), n: eleven.bench }))}</p>
    <div class="scp-pitch">
      <div class="sq-field" data-sq-scene="pregame" data-formation="${esc(eleven.formation)}">
      ${TURF}
      ${linksHtml(links, at => spotAt(at).lying, 'sq-links-lying')}
      ${linksHtml(links, at => spotAt(at).standing, 'sq-links-standing')}
      <ol class="scp-spots">
        ${players.map(p => cardHtml(c, p)).join('')}
      </ol>
      </div>
    </div>
    ${squad ? `<p class="fbg-hint sq-key">${esc(c.t('soccer.board.key'))}</p>` : ''}
    ${out.map(p => `<p class="fbg-hint scp-out">${esc(ui(c, 'pre.outOf', { name: p.name, pos: posName(c, p.pos), role: posName(c, p.role) }))}</p>`).join('')}`;
}

/**
 * `game`: { kangs: { name, short, record }, opp: { name, short, record }, home (the Kangs are at home), when, venue,
 * type }, or null when no match is scheduled. `plan`: the standing tactics. `eleven`: adapters.js elevenOf (null when
 * too few can play). `squad`: squad.js squadOf with the eleven's `rating` (screens.js chartRating), or null: the cards'
 * figures, the links and the readout. `blocked`: a line saying why the match cannot start yet, or ''. `c.portrait`
 * (optional) draws a player's portrait: (player, px) => markup.
 */
export function pregameHtml(c, { game, plan, eleven, squad = null, blocked = '' }) {
  if (!game)
    return html`
      <section class="fbg fbp scp" data-scg="pregame">
        <h1 tabindex="-1">${esc(c.t('nav.game'))}</h1>
        <p class="fbg-empty">${esc(ui(c, 'pre.none'))}</p>
      </section>`;
  const where = side => c.t(side ? 'game.homeGame' : 'game.awayGame'),
    meta = [game.type, game.when, game.venue].filter(Boolean).join(' · ');
  return html`
    <section class="fbg fbp scp" data-scg="pregame">
      <header class="fbp-head">
        <span class="fbg-eyebrow">${esc(c.up(c.t('nav.game')))}</span>
        <h1 tabindex="-1">${esc(ui(c, 'live.title', { home: game.kangs.name, away: game.opp.name }))}</h1>
        <p class="fbp-meta">${esc(meta)}</p>
      </header>
      <div class="fbp-matchup sq-hero">
        ${teamHtml(c, { ...game.kangs, where: where(game.home) }, 'mine', squad?.form ?? null)}
        <span class="fbp-vs" aria-hidden="true">${esc(c.up(ui(c, 'pre.versus')))}</span>
        ${teamHtml(c, { ...game.opp, where: where(!game.home) }, 'opp')}
      </div>
      ${squad ? readoutHtml(c, squad) : ''}
      <div class="scp-cols">
        <section class="fbp-plan" aria-labelledby="scp-plan-h">
          <h2 id="scp-plan-h">${esc(ui(c, 'pre.plan'))}</h2>
          ${Object.keys(PLAN_GROUPS)
            .map(group => planRow(c, group, plan[group]))
            .join('')}
          <p class="fbg-hint">${esc(ui(c, game.playoff ? 'pre.notePlayoff' : 'pre.note'))}</p>
        </section>
        <section class="fbp-plan scp-eleven mine" aria-labelledby="scp-eleven-h">
          <h2 id="scp-eleven-h">${esc(ui(c, 'pre.eleven'))}</h2>
          ${elevenHtml(c, eleven, squad)}
        </section>
      </div>
      <div class="fbp-go page-action">
        <button type="button" class="primary wide" data-sc="kickoff"${blocked ? ' disabled aria-describedby="scp-why"' : ''}>${esc(ui(c, 'pre.kickoff'))}</button>
        ${blocked ? `<p class="fbg-hint" id="scp-why">${esc(blocked)}</p>` : ''}
      </div>
    </section>`;
}
