// The player of the game in the result dialog, as markup only (no DOM, so node's tests render it; css/live.css draws
// it, over style.css's gold .pog-card). He is the Kang with the best all-round line: the award the game stored
// (result.pog), or for a result from before it was stored the engine's pick from that result's box score
// (E.playerOfGame). He is shown as his player card beside his line: points, rebounds and assists as the three big
// figures, which screens/results.js counts up once (each carries its number as data-n), and the rest as chips.
import * as E from '../../engine.js';
import { t, tu, formatNumber } from '../../i18n/index.js';
import { esc, html } from '../html.js';
import { playerCardHtml } from './playerCard.js';

const BIG = ['pts', 'reb', 'ast'];
const CHIPS = ['stl', 'blk'];
const UNKNOWN = '–'; // a figure the result never stored (an old save's box score had only the scoring)
const known = v => Number.isFinite(v);
const figure = v => (known(v) ? formatNumber(v) : UNKNOWN);

// `r` is a result; `state` the season (its players) and `avatar` the portrait, as playerCardHtml takes them. '' when
// the result has neither an award nor a box score. The card is a picture, not a button (`inert`): his profile would
// replace the dialog. A player who has left the team has no card, only the jersey.
export function pogHtml(r, { state, avatar }) {
  const pog = r.pog ?? E.playerOfGame(r.line);
  if (!pog) return '';
  const p = state.players.find(x => x.id === pog.id),
    line = r.line?.[pog.id],
    name = p?.name || t('result.former'),
    chips = CHIPS.filter(k => known(pog[k])).map(k => `${formatNumber(pog[k])} ${t(`box.${k}`)}`);
  if (known(line?.fgm) && known(line?.fga)) chips.push(`${line.fgm}-${line.fga} ${t('box.fg')}`);
  const picture = p
    ? `<div class="pog-pc" inert aria-hidden="true">${playerCardHtml(p, { state, avatar }, { size: 'small', role: p.starter ? 'starter' : 'bench', stats: false })}</div>`
    : `<span class="jersey" aria-hidden="true"></span>`;
  const big = k =>
    `<span><b class="pog-n"${known(pog[k]) ? ` data-n="${pog[k]}"` : ''}>${figure(pog[k])}</b><i>${t(`box.${k}`)}</i></span>`;
  return html`
    <section class="pog-card pog${p ? ' pog-has-card' : ''}" role="group" aria-label="${esc(t('result.pog', { name, pts: figure(pog.pts), reb: figure(pog.reb), ast: figure(pog.ast) }))}">
      ${picture}
      <div class="pog-body">
        <small>${tu('result.pogTitle')}</small><strong class="pog-name">${esc(name)}</strong>
        <span class="pog-big">${BIG.map(big).join('')}</span>
        <span class="pog-line">${chips.map(x => `<span>${esc(x)}</span>`).join('')}</span>
      </div>
    </section>`;
}
