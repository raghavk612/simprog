// Another sport's finished game, as the Journal opens it again (markup only, no DOM): the score, why it went that
// way, the player of the game with his own figures, the two teams head to head in the sport's stats (the shared "Keys
// to the game" panel, views/keys.js, with the sport's rows) and the key moments in the sport's own words. Everything
// is read from the stored result and the sport's registry entry (src/sports/screens.js): nothing is basketball's.
import { t, tu, formatNumber } from '../../i18n/index.js';
import { nameKey, tableKey } from '../../sports/screens.js';
import { esc, html } from '../html.js';
import { keysHtml } from './keys.js';
import { playerCardHtml } from './playerCard.js';
import { shootoutText } from './gameTile.js';

const MOMENTS = 8; // the key moments listed, from the first
const count = n => (Number.isFinite(n) ? { v: n, text: formatNumber(n), sub: '' } : null);

/* The sport's head-to-head rows in the shape views/keys.js compares. */
const keyRows = entry =>
  (entry.result?.rows ?? []).map(row => ({
    key: row.key,
    label: () => t(nameKey(entry, 'result', row.key)),
    lower: !!row.lower,
    of: line => count(row.of(line)),
  }));

// The player of the game: his card beside his line of the game (the award's own stats, never the season's).
function pogHtml(r, entry, { state, avatar }) {
  const p = r.pog ? state.players.find(x => x.id === r.pog.id) : null;
  if (!p) return '';
  const game = { ...p, stats: r.pog.stats ?? {}, points: r.pog.pts ?? 0, games: 1 },
    figures = entry.player
      .figures(game)
      .filter(f => f.key !== 'gp')
      .slice(0, entry.player.cardFigures),
    shown = f => f.text ?? formatNumber(f.value),
    words = figures.map(f => `${shown(f)} ${t(nameKey(entry, 'stat', f.key))}`).join(', ');
  return html`
    <section class="pog-card pog pog-has-card" role="group" aria-label="${esc(`${t('result.pogTitle')}: ${p.name}${words ? `, ${words}` : ''}`)}">
      <div class="pog-pc" inert aria-hidden="true">${playerCardHtml(p, { state, avatar }, { size: 'small', role: p.starter ? 'starter' : 'bench', stats: false })}</div>
      <div class="pog-body">
        <small>${tu('result.pogTitle')}</small><strong class="pog-name">${esc(p.name)}</strong>
        <span class="pog-big">${figures.map(f => `<span><b class="pog-n">${esc(shown(f))}</b><i>${t(nameKey(entry, 'stat', f.key))}</i></span>`).join('')}</span>
      </div>
    </section>`;
}
// The result's board, as basketball's is laid out (css/live.css .post-board): the player of the game beside the keys.
function boardHtml(r, entry, ctx) {
  const pog = pogHtml(r, entry, ctx),
    keys = keysHtml(r.stats, { us: t('game.kangs'), them: r.opponent }, keyRows(entry));
  return pog || keys
    ? `<div class="post-board"><div class="post-in${pog && keys ? ' post-two' : ''}">${pog}${keys}</div></div>`
    : '';
}
// The key moments, each in the engine's own line and the score after it.
function momentsHtml(r) {
  const list = (r.keyMoments ?? []).filter(e => e?.text?.key).slice(0, MOMENTS);
  if (!list.length) return '';
  return html`
    <section class="sr-moments" aria-labelledby="sr-moments-h">
      <h3 id="sr-moments-h">${t('sportScreens.keyMoments')}</h3>
      <ol>
        ${list.map(e => `<li><span>${esc(t(e.text.key, e.text.params))}</span>${e.score ? ` <b>${formatNumber(e.score[r.kangs ?? 'home'])}–${formatNumber(e.score[r.kangs === 'away' ? 'home' : 'away'])}</b>` : ''}</li>`).join('')}
      </ol>
    </section>`;
}

/** The dialog's content for result `r`. ctx: `state`, `avatar`, `reason` (why it went that way, as text), `recap`
    ("What changed", as markup) and `next` (the dialog's one purple button, as markup). */
export function sportResultHtml(r, entry, ctx) {
  const outcome = r.tied
    ? t(tableKey(entry, 'draw', 'sportScreens.tie'))
    : t(r.won ? 'result.win' : 'result.loss');
  return html`
    <span class="eyebrow">${tu('result.kicker', { outcome })}</span>
    <h1>${formatNumber(r.home)}–${formatNumber(r.away)}</h1>
    <h2>${t('game.vs', { opp: esc(r.opponent) })}${r.shootout ? ` · ${esc(shootoutText(r.shootout))}` : ''}</h2>
    <p>${esc(ctx.reason)}</p>
    ${boardHtml(r, entry, ctx)}
    ${momentsHtml(r)}
    ${ctx.recap}
    <div class="modal-actions sticky">${ctx.next}</div>`;
}
