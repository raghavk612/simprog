// The Journal's own parts, as markup only (no DOM): the season game by game as a strip of state-coded tiles
// (views/gameTile.js) with a gold divider where the run starts, and the decision trail, one row a game, each row a
// line of small plates: the result, the prep sessions played (in their sessions' colours, as on Prep), the plan and
// tempo the game ended on, and the budget. A row is linked to its tile by data-game: pointing at one or focusing it
// lights the other (seasonLink.js), so a result can be traced to what was decided before it.
import { t, counted, formatDate, formatNumber } from '../../i18n/index.js';
import { logText, reasonText } from '../../narrative.js';
import { esc, html } from '../html.js';
import { tileHtml, resultHtml, openWord } from './gameTile.js';
import { sessionName } from './prepBoard.js';

const gameWords = n => t('journal.gameN', { n: formatNumber(+n) });

// The strip. `model` is seasonModel's gameTiles ({ runAt, tiles }); `runName` is the run's name for this level.
// The divider stands before the tile at `runAt`, the engine's cut, and is said once, as the list's own item.
export function stripHtml(model, { runName }) {
  const tile = x => tileHtml(x, { lead: x.n, said: gameWords(x.n) }),
    divider = `<li class="sn-run sn-i" data-run-at="${model.runAt}"><span>${esc(runName)}</span></li>`;
  return html`
    <ol class="sn-strip">
      ${model.tiles.map(x => `${x.index === model.runAt ? divider : ''}${tile(x)}`).join('')}
    </ol>`;
}

const sign = n => `${n < 0 ? '−' : '+'}${formatNumber(Math.abs(n))}`;
const plate = (cls, label, body) =>
  `<span class="tr-plate ${cls}">${label ? `<span class="tr-k sn-l">${label}</span> ` : ''}${body}</span>`;
// A prep session's plate, with its session's colour as its edge and how many times it was played.
const sessionPlate = x =>
  `<span class="tr-plate tr-ses" style="--tr-pc:var(--ses-${esc(x.key)})">${esc(x.words ? t(x.words) : sessionName(x.key))}${x.n > 1 ? ` <b>×${formatNumber(x.n)}</b>` : ''}</span>`;

function rowHtml(row, s) {
  const played = row.state !== 'next',
    more = row.more.length;
  return html`
    <li class="tr-row tr-${row.state}${row.level ? ' tr-level' : ''}" data-game="${row.index}">
      <p class="tr-head">
        <span class="tr-n sn-i" aria-hidden="true">${row.n}</span><span class="sr-only">${gameWords(row.n)} </span>
        <span class="tr-who"><b class="tr-opp sn-i">${esc(row.opponent)}</b><small>${esc(formatDate(row.date))}</small></span>
      </p>
      <div class="tr-plates">
        ${played ? plate(`tr-res gt-${row.state}${row.level ? ' gt-level' : ''}`, '', resultHtml(row)) : plate('tr-now', '', `<b class="sn-i">${t('bracket.status.next')}</b>`)}
        ${row.sessions.map(sessionPlate).join('')}
        ${row.plan ? plate('tr-plan', t('gameplan.title'), `${esc(t(`tactic.${row.plan.tactic}`))} · ${esc(t(`pace.${row.plan.pace}`))}`) : ''}
        ${
          row.budget
            ? plate(
                `tr-budget ${row.budget.net < 0 ? 'tr-down' : 'tr-up'}`,
                t('journal.budget'),
                `<b aria-hidden="true">${sign(row.budget.net)}</b><span class="sr-only">${esc(logText(row.budget.entry, s))}</span>`,
              )
            : ''
        }
      </div>
      ${row.forfeit && row.result ? `<p class="tr-why">${esc(reasonText(row.result))}</p>` : ''}
      ${
        more
          ? html`
            <details class="tr-more">
              <summary>${counted('journal.more', more, { n: formatNumber(more) })}</summary>
              <ul>${row.more.map(l => `<li>${esc(logText(l, s))}</li>`).join('')}</ul>
            </details>`
          : ''
      }
      ${played ? `<button class="secondary small tr-open" data-action="result" data-index="${row.index}">${openWord(row)}</button>` : ''}
    </li>`;
}

// The trail. `rows` is seasonModel's trailRows, newest first, and `s` the save, whose sport may name some things its own
// way (narrative.js logText). No rows, no list: the page says what an empty trail is.
export const trailHtml = (rows, s = null) =>
  rows.length ? `<ol class="tr">${rows.map(row => rowHtml(row, s)).join('')}</ol>` : '';
