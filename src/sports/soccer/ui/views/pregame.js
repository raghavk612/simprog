// Soccer game day before the kick-off: the matchup (both teams, their records, where and when), the standing plan
// the coach takes into the match (the engine's TACTICS: formation, pressing, the defensive line, tempo, width), the
// eleven that plan starts, drawn in its shape, and the one way forward, Kick off. No DOM.
import { html, esc } from '../../../../ui/html.js';
import { PLAN_GROUPS } from '../adapters.js';
import { ui, tacticName, tacticHint, groupName, posName } from './words.js';

function planRow(c, group, value) {
  const id = `scp-l-${group}`;
  return html`
    <div class="fbp-row">
      <p class="fbp-rowhead"><span class="fbg-lab" id="${id}">${esc(c.up(groupName(c, group)))}</span><span class="fbg-hint">${esc(tacticHint(c, group, value))}</span></p>
      <div class="fbg-seg" role="group" aria-labelledby="${id}">
        ${PLAN_GROUPS[group]
          .map(
            key => html`
              <button type="button" class="fbg-chip" aria-pressed="${key === value}" data-sc="plan" data-group="${group}" data-key="${key}">${esc(tacticName(c, group, key))}</button>`,
          )
          .join('')}
      </div>
    </div>`;
}
const teamHtml = (c, team, cls) => html`
  <div class="fbp-team ${cls}">
    <span class="fbg-crest" aria-hidden="true">${esc(team.short)}</span>
    <b>${esc(team.name)}</b>
    <small>${team.record ? esc(team.record) : ''}${team.record && team.where ? ' · ' : ''}${esc(team.where ?? '')}</small>
  </div>`;

// The pitch's markings for the eleven's picture, in metres (105 by 68): drawn once, under the players.
const PITCH_LINES = html`
  <svg class="scp-lines" viewBox="0 0 105 68" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <rect x="0.5" y="0.5" width="104" height="67"/>
    <line x1="52.5" y1="0.5" x2="52.5" y2="67.5"/>
    <circle cx="52.5" cy="34" r="9.15"/>
    <rect x="0.5" y="13.84" width="16.5" height="40.32"/>
    <rect x="0.5" y="24.84" width="5.5" height="18.32"/>
    <rect x="88" y="13.84" width="16.5" height="40.32"/>
    <rect x="99" y="24.84" width="5.5" height="18.32"/>
  </svg>`;
const lastName = name => String(name).trim().split(/\s+/).at(-1);
/** The eleven in its shape, attacking left to right: each player's number on his team's colour with his name under
    it; one out of his position is marked and said in a line under the picture. */
function elevenHtml(c, eleven) {
  if (!eleven) return `<p class="fbg-hint" role="status">${esc(ui(c, 'pre.short'))}</p>`;
  const out = eleven.players.filter(p => !p.fit);
  return html`
    <p class="fbg-hint">${esc(ui(c, 'pre.elevenLine', { formation: tacticName(c, 'formation', eleven.formation), n: eleven.bench }))}</p>
    <div class="scp-pitch">
      ${PITCH_LINES}
      <ol class="scp-spots">
        ${eleven.players
          .map(
            p => html`
              <li class="scp-spot${p.fit ? '' : ' out'}" style="left:${p.x}%;top:${p.y}%">
                <span class="scp-num" aria-hidden="true">${esc(p.number)}</span>
                <span class="scp-name">${esc(lastName(p.name))}</span>
                <span class="fbg-sr">${esc(`${p.number} ${p.name}, ${posName(c, p.role)}`)}</span>
              </li>`,
          )
          .join('')}
      </ol>
    </div>
    ${out.map(p => `<p class="fbg-hint scp-out">${esc(ui(c, 'pre.outOf', { name: p.name, pos: posName(c, p.pos), role: posName(c, p.role) }))}</p>`).join('')}`;
}

// The season is over: its record, the last match in a line, and the one way on, the Journal (the report card).
const overHtml = (c, over, last) => html`
  <section class="fbg fbp scp" data-scg="pregame">
    <header class="fbp-head">
      <span class="fbg-eyebrow">${esc(c.up(c.t('nav.game')))}</span>
      <h1 tabindex="-1">${esc(over.title)}</h1>
      <p class="fbp-meta">${esc(over.record)}</p>
    </header>
    ${last ? `<p class="fbp-last"><span class="fbg-eyebrow">${esc(last.label)}</span> ${esc(last.text)}</p>` : ''}
    <div class="fbp-go page-action">
      <button type="button" class="primary wide" data-view="season">${esc(over.next)}</button>
    </div>
  </section>`;

/**
 * `game`: { kangs: { name, short, record }, opp: { name, short, record }, home (the Kangs are at home), when, venue,
 * type }, or null when no match is scheduled. `plan`: the standing tactics. `eleven`: adapters.js elevenOf (null when
 * too few can play). `blocked`: a line saying why the match cannot start yet, or ''. `over`: { title, record, next }
 * once the season is over (with no match), else null; `last`: { label, text } the last match, or null.
 */
export function pregameHtml(c, { game, plan, eleven, blocked = '', last = null, over = null }) {
  if (!game && over) return overHtml(c, over, last);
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
      <div class="fbp-matchup">
        ${teamHtml(c, { ...game.kangs, where: where(game.home) }, 'mine')}
        <span class="fbp-vs" aria-hidden="true">${esc(c.up(ui(c, 'pre.versus')))}</span>
        ${teamHtml(c, { ...game.opp, where: where(!game.home) }, 'opp')}
      </div>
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
          ${elevenHtml(c, eleven)}
        </section>
      </div>
      <div class="fbp-go page-action">
        <button type="button" class="primary wide" data-sc="kickoff"${blocked ? ' disabled aria-describedby="scp-why"' : ''}>${esc(ui(c, 'pre.kickoff'))}</button>
        ${blocked ? `<p class="fbg-hint" id="scp-why">${esc(blocked)}</p>` : ''}
      </div>
    </section>`;
}
