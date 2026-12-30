// The live football page's three panels under the controls (play-by-play, "Why that play?", the box score) and the
// pieces the results dialog shares with them (the team comparison, the leaders). No DOM.
import { html, esc } from '../../../../ui/html.js';
import { TEAM_ROWS } from '../summary.js';
import { ui, pct, signed, period, mmss } from './words.js';
import { periodName } from '../model.js';
import { COUNTED } from '../../text.js';
import { lineText } from '../../../../i18n/index.js';

export const TABS = ['feed', 'why', 'box'];
const TAB_LABEL = {
  feed: c => ui(c, 'tab.feed'),
  why: c => ui(c, 'why.title'),
  box: c => ui(c, 'tab.box'),
};
const SIDES = ['home', 'away'];
const LEADER_GROUPS = ['passing', 'rushing', 'receiving', 'defense'];
const BAR_FLOOR_PP = 8; // the widest bar stands for at least this many points, so a small factor looks small

/** A play's line (`event.text`) in `c.t`'s words, in the form its yards ask for: "from 1 yard", "from 2 yards". (Here,
    not in words.js, which soccer's page borrows.) */
export const playLine = (c, text) => lineText(text, COUNTED, c.t);

/** The play-by-play: model.js feedLines, newest first. A line with a chance opens its Why: the button is named for its
 *  play's time and described by its line, so a screen reader tells one from the next. */
export function feedHtml(c, lines) {
  if (!lines.length) return `<p class="fbg-empty">${esc(ui(c, 'live.lastNone'))}</p>`;
  return html`
    <ol class="fbg-feed">
      ${lines
        .map(line => {
          const when = `${period(c, periodName(line.period))}${line.clock ? ` ${line.clock}` : ''}`;
          return html`
            <li class="fbg-line ${line.tone}${line.side ? ` ${line.side}` : ''}">
              <span class="fbg-when">${esc(when)}</span>
              <span class="fbg-what" id="fbg-what-${line.n}">${line.flair ? `<strong>${esc(c.t(line.flair.key, line.flair.params))}</strong> ` : ''}${esc(playLine(c, line.text))}</span>
              ${line.why ? `<button type="button" class="fbg-whybtn" data-fb="why" data-n="${line.n}" aria-label="${esc(ui(c, 'why.titleAt', { when }))}" aria-describedby="fbg-what-${line.n}">?</button>` : ''}
            </li>`;
        })
        .join('')}
    </ol>`;
}

const whyRow = (label, value, share, tone) => html`
  <li class="fbg-why-row ${tone}">
    <span>${esc(label)}</span>
    <b>${esc(value)}</b>
    <i aria-hidden="true" style="width:${Math.round(share * 100)}%"></i>
  </li>`;
/** "Why that play?": model.js whyModel for one play, with that play's line; null shows the empty state. */
export function whyHtml(c, why, line = '') {
  if (!why) return `<p class="fbg-empty">${esc(ui(c, 'why.none'))}</p>`;
  const most = Math.max(BAR_FLOOR_PP, ...why.factors.map(f => Math.abs(f.pp)));
  return html`
    <div class="fbg-why">
      ${line ? `<p class="fbg-why-play">${esc(line)}</p>` : ''}
      <p class="fbg-why-head">
        <span>${esc(ui(c, `why.head.${why.about}`))}</span>
        <b>${pct(c, why.p, 1)}%</b>
        <em class="${why.made ? 'yes' : 'no'}">${esc(ui(c, why.made ? 'why.yes' : 'why.no'))}</em>
      </p>
      <ul class="fbg-why-list">
        ${whyRow(ui(c, 'why.base'), `${pct(c, why.base, 1)}%`, 0, 'base')}
        ${why.factors.map(f => whyRow(c.t(f.key), `${signed(c, f.pp)} pp`, Math.abs(f.pp) / most, f.pp < 0 ? 'down' : 'up')).join('')}
        ${whyRow(ui(c, 'why.total'), `${c.n(why.sum, 1)}%`, 0, 'total')}
      </ul>
    </div>`;
}

const TEAM_VALUE = {
  rushing: (c, v) => ui(c, 'team.forYards', v),
  passing: (c, v) => ui(c, 'team.passLine', v),
  thirdDown: (c, v) => ui(c, 'team.ofAtt', v),
  fourthDown: (c, v) => ui(c, 'team.ofAtt', v),
  possession: (c, v) => mmss(v),
};
const teamValue = (c, row, value) => (TEAM_VALUE[row] ? TEAM_VALUE[row](c, value) : String(value));
/** The two teams head to head: summary.js boxScore's team rows. */
export function teamStatsHtml(c, box) {
  return html`
    <table class="fbg-compare">
      <caption class="fbg-sr">${esc(c.t('stats.title'))}</caption>
      <thead>
        <tr>
          <th scope="col">${esc(c.teams.home.short)}</th><th scope="col"><span class="fbg-sr">${esc(c.t('stats.title'))}</span></th><th scope="col">${esc(c.teams.away.short)}</th>
        </tr>
      </thead>
      <tbody>
        ${TEAM_ROWS.map(
          row => html`
            <tr>
              <td>${esc(teamValue(c, row, box.home.team[row]))}</td>
              <th scope="row">${esc(ui(c, `team.${row}`))}</th>
              <td>${esc(teamValue(c, row, box.away.team[row]))}</td>
            </tr>`,
        ).join('')}
      </tbody>
    </table>`;
}
function leaderGroup(c, group, players) {
  return html`
    <div class="fbg-lead">
      <h4>${esc(c.up(ui(c, `box.${group}`)))}</h4>
      ${
        players.length
          ? players
              .map(p => `<p><b>${esc(p.name)}</b><span>${esc(ui(c, `box.line.${group}`, p))}</span></p>`)
              .join('')
          : `<p class="fbg-none">${esc(ui(c, 'box.none'))}</p>`
      }
    </div>`;
}
/** Each team's leaders: passing, rushing, receiving, defence. */
export function leadersHtml(c, box) {
  return html`
    <div class="fbg-leaders">
      ${SIDES.map(
        side => html`
          <section class="fbg-leadcol ${side}${side === c.side ? ' mine' : ''}">
            <h3><span class="fbg-crest" aria-hidden="true">${esc(c.teams[side].short)}</span>${esc(c.teams[side].name)}</h3>
            ${LEADER_GROUPS.map(group => leaderGroup(c, group, box[side].leaders[group])).join('')}
          </section>`,
      ).join('')}
    </div>`;
}
export const boxHtml = (c, box) => `${teamStatsHtml(c, box)}${leadersHtml(c, box)}`;

/** The three panels' buttons and the open panel. `body` is the open panel's markup. */
export function panelsHtml(c, { tab, body }) {
  return html`
    <section class="fbg-panels" id="fbg-panels" aria-label="${esc(ui(c, 'live.panels'))}">
      <div class="fbg-tabs" role="group" aria-label="${esc(ui(c, 'live.panels'))}">
        ${TABS.map(
          id => html`
            <button type="button" class="fbg-tab" aria-pressed="${id === tab}" aria-controls="fbg-panel" data-fb="tab" data-tab="${id}">${esc(TAB_LABEL[id](c))}</button>`,
        ).join('')}
      </div>
      <div class="fbg-panel" id="fbg-panel" tabindex="0" role="region" aria-label="${esc(TAB_LABEL[tab](c))}">${body}</div>
    </section>`;
}
