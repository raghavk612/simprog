// The live football page's score bug: both teams with their score and timeouts, the period and clock between them,
// and under them the down and distance, the ball's spot, whose ball it is and the coach's win probability.
// It is drawn whole from model.js bugModel; live.js repaints it as the field draws each play. No DOM.
import { html, esc } from '../../../../ui/html.js';
import { ui, pct, period, downDistance, ballOn } from './words.js';

const SIDES = ['home', 'away'];

const timeouts = (c, left, max) =>
  html`<span class="fbg-to" role="img" aria-label="${esc(c.t('bug.timeouts', { n: left }))}">
    ${Array.from({ length: max }, (_, i) => `<i${i < left ? ' class="on"' : ''}></i>`).join('')}
  </span>`;

function team(c, bug, side, record) {
  const t = c.teams[side],
    mine = side === c.side,
    has = bug.possession === side;
  return html`
    <div class="fbg-team ${side}${mine ? ' mine' : ''}${has ? ' has-ball' : ''}">
      <span class="fbg-crest" aria-hidden="true">${esc(t.short)}</span>
      <span class="fbg-tname">
        <b>${esc(c.up(t.name))}</b>
        <small>${record ? `<span class="fbg-rec">${esc(record)}</span>` : ''}${timeouts(c, bug.timeouts[side], bug.timeoutsMax)}</small>
      </span>
      <strong class="fbg-pts">${bug.score[side]}</strong>
    </div>`;
}

/** The bug. `records`: { home, away } as text ("3–1"), either may be missing. */
export function bugHtml(c, bug, records = {}) {
  const sit = bug.situation,
    mine = c.teams[c.side],
    share = pct(c, bug.wp),
    final = bug.over;
  return html`
    <div class="fbg-bug" id="fbg-bug" role="group" aria-label="${esc(c.t('bug.aria'))}">
      ${team(c, bug, SIDES[0], records.home)}
      <div class="fbg-mid">
        <span class="fbg-period">${esc(c.up(final ? ui(c, 'bug.final') : period(c, bug.periodName)))}</span>
        <strong class="fbg-clock">${final ? '' : esc(bug.clock)}</strong>
      </div>
      ${team(c, bug, SIDES[1], records.away)}
      <div class="fbg-sit">
        <span class="fbg-dd">${esc(final ? '' : downDistance(c, sit))}</span>
        <span class="fbg-on">${sit && !final ? esc(ui(c, 'bug.ballOn', { spot: ballOn(c, sit) })) : ''}</span>
        <span class="fbg-poss">${bug.possession && !final ? esc(c.t('field2d.possession', { team: c.teams[bug.possession].short })) : ''}</span>
        <span class="fbg-wp" role="img" aria-label="${esc(ui(c, 'bug.wpAria', { team: mine.name, pct: share }))}">
          <span class="fbg-wp-lab">${esc(ui(c, 'bug.win'))}</span>
          <span class="fbg-wp-bar"><i style="width:${Math.round(bug.wp * 100)}%"></i></span>
          <b>${share}%</b>
        </span>
      </div>
    </div>`;
}
