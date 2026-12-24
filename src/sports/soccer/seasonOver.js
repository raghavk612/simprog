// Game day once a soccer season is over: that it is, the record, the last match with the way to its result, and the one
// way on, the Journal with its report card. The live match page (ui/game.js) knows only a match to play or none, so
// src/sports/pages.js draws this in its place when the save is finished and the last result's dialog is closed. Markup
// from the save alone (no DOM): the page's classes are Game day's own (src/ui/css/footballgame.css .fbp).
import { t, tu, formatNumber } from '../../i18n/index.js';
import { nextStepLabel } from '../../ui/nav.js';
import { esc, html } from '../../ui/html.js';
import { kicksHtml } from '../../ui/views/gameTile.js';
import { recordOf } from '../screens.js';
import { screens } from './screens.js';

export function seasonOverHtml(s) {
  const last = s.results.at(-1),
    [w, d, l] = recordOf(s).map(formatNumber),
    kicks = last?.shootout ? screens.result.kicks(last.shootout) : null;
  return html`
    <section class="fbg fbp scp" data-scg="over">
      <header class="fbp-head">
        <span class="fbg-eyebrow">${tu('nav.game')}</span>
        <h1 tabindex="-1">${t('sportSeason.game.over')}</h1>
        <p class="fbp-meta">${t('soccer.table.reportRecord', { w, t: d, l })}</p>
      </header>
      ${
        last
          ? html`
            <p class="fbp-last">
              <span class="fbg-eyebrow">${t('sportSeason.game.last')}</span> ${esc(t('game.vs', { opp: last.opponent }))} ${formatNumber(last.home)}–${formatNumber(last.away)}${kicksHtml(kicks)} <button type="button" class="text-button small" data-action="result" data-index="${s.results.length - 1}">${t(last.forfeit ? 'journal.why' : 'sportScreens.openResult')}</button>
            </p>`
          : ''
      }
      <div class="fbp-go page-action">
        <button type="button" class="primary wide" data-view="season">${nextStepLabel(s)}</button>
      </div>
    </section>`;
}
