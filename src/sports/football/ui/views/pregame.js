// Football game day before the kickoff: the matchup (both teams, their records, where and when), the standing game
// plan the coach takes into the game (the engine's TACTICS: the offence, the defensive call, fourth downs) and the
// one way forward, Kick off. No DOM.
import { html, esc } from '../../../../ui/html.js';
import { ui, tacticName, tacticHint } from './words.js';

export const PLAN_GROUPS = Object.freeze({
  offense: ['balanced', 'ground', 'air', 'vertical'],
  defense: ['base', 'blitz', 'zone', 'prevent', 'auto'],
  fourth: ['conservative', 'balanced', 'aggressive'],
});

function planRow(c, group, value) {
  const id = `fbp-l-${group}`;
  return html`
    <div class="fbp-row">
      <p class="fbp-rowhead"><span class="fbg-lab" id="${id}">${esc(c.up(ui(c, `pre.${group}`)))}</span><span class="fbg-hint">${esc(tacticHint(c, group, value))}</span></p>
      <div class="fbg-seg" role="group" aria-labelledby="${id}">
        ${PLAN_GROUPS[group]
          .map(
            key => html`
              <button type="button" class="fbg-chip" aria-pressed="${key === value}" data-fb="plan" data-group="${group}" data-key="${key}">${esc(tacticName(c, group, key))}</button>`,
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

/**
 * `game`: { kangs: { name, short, record }, opp: { name, short, record }, home (the Kangs are at home), when, venue,
 * type }, or null when no game is scheduled. `plan`: the standing tactics ({ offense, defense, fourth }).
 * `blocked`: a line saying why the game cannot start yet, or ''.
 */
export function pregameHtml(c, { game, plan, blocked = '' }) {
  if (!game)
    return html`
      <section class="fbg fbp" data-fbg="pregame">
        <h1 tabindex="-1">${esc(c.t('nav.game'))}</h1>
        <p class="fbg-empty">${esc(ui(c, 'pre.none'))}</p>
      </section>`;
  const where = side => c.t(side ? 'game.homeGame' : 'game.awayGame'),
    meta = [game.when, game.venue, game.type].filter(Boolean).join(' · ');
  return html`
    <section class="fbg fbp" data-fbg="pregame">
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
      <section class="fbp-plan" aria-labelledby="fbp-plan-h">
        <h2 id="fbp-plan-h">${esc(ui(c, 'pre.plan'))}</h2>
        ${Object.keys(PLAN_GROUPS)
          .map(group => planRow(c, group, plan[group]))
          .join('')}
        <p class="fbg-hint">${esc(ui(c, 'pre.note'))}</p>
      </section>
      <div class="fbp-go page-action">
        <button type="button" class="primary wide" data-fb="kickoff"${blocked ? ' disabled aria-describedby="fbp-why"' : ''}>${esc(ui(c, 'pre.kickoff'))}</button>
        ${blocked ? `<p class="fbg-hint" id="fbp-why">${esc(blocked)}</p>` : ''}
      </div>
    </section>`;
}
