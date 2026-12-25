// The context rail beside Journal, Bracket and Standings (seasonModel.js railModel says what it holds): the next
// game, the last result and the top four. From 1440 px it is a 320 px column to the right of the page; below that it
// follows the page. Information and secondary links only: the purple way forward stays in the page's header.
// The next game and the last result are matchup cards in the bar tile's language (css/matchup.css .mu): a dark board
// with the two crests, and between them the gold plate that says home or away, or the result between the two scores.
import { t, formatDate, formatNumber } from '../i18n/index.js';
import { crestText, opponentLogo } from '../logos.js';
import { pctText } from './lists.js';
import { state } from './store.js';
import { html, esc, btn, LOGO_WHITE } from './markup.js';
import { railModel } from './seasonModel.js';
import { crestHtml } from './views/crest.js';
import { openWord, kicksText } from './views/gameTile.js';

// A side's crest (views/crest.js): the Kangs' own mark, a school's logo, or its letters where it has none.
const crest = (name, own = false) =>
  crestHtml('mu', { logo: own ? LOGO_WHITE : opponentLogo(name), letters: crestText(name), own });
const go = (v, label) => `<button class="secondary small" data-view="${v}">${label}</button>`;
const card = (cls, title, body) =>
  html`
    <section class="card rail-card ${cls}">
      <h2>${title}</h2>
      ${body}
    </section>`;

function nextCard(n) {
  const kangs = t('game.kangs');
  return card(
    'rail-next',
    t('bracket.status.next'),
    html`
      <div class="mu-box">
      <p class="mu mu-next">
        <span class="mu-side">${crest(kangs, true)}<b class="mu-name">${esc(kangs)}</b></span>
        <span class="mu-mid">
          <b class="mu-plate">${t(n.home ? 'gameday.vs' : 'nextgame.away')}</b><span class="mu-where">${t(n.home ? 'game.homeGame' : 'game.awayGame')}</span>
        </span>
        <span class="mu-side">${crest(n.name)}<b class="mu-name">${esc(n.name)}</b></span>
      </p>
      </div>
      <dl class="rail-facts">
        <div><dt>${t('rail.theirRecord')}</dt><dd>${n.record ? (n.record.all?.join('–') ?? `${n.record.w}–${n.record.l}`) : '—'}</dd></div>
        ${
          n.rating != null
            ? `<div><dt>${t('sportScreens.railRating')}</dt><dd>${formatNumber(n.rating)}</dd></div>`
            : `<div><dt>${t('game.style')}</dt><dd>${n.style ? t(`style.${n.style}`) : t('game.unscouted')}</dd></div>`
        }
      </dl>
      <p class="rail-when">${esc(formatDate(n.date))}${n.time ? ` · ${esc(n.time)}` : ''}</p>
      ${n.link ? go(n.link, n.link === 'practice' ? t('nudge.btn.scout') : t('rail.toGame')) : ''}`,
  );
}
function lastCard(r) {
  const kangs = t('game.kangs'),
    score = (n, top) => `<b class="mu-score${top ? ' top' : ''}">${formatNumber(n)}</b>`,
    // a level game (another sport's draw or tie) is neither side's: its own letter and word, on the plain plate
    letter = r.level?.letter ?? (r.won ? 'journal.col.w' : 'journal.col.l'),
    word = r.level?.word ?? (r.won ? 'result.win' : 'result.loss');
  return card(
    'rail-last',
    t('rail.last'),
    html`
      <div class="mu-box">
      <p class="mu mu-final">
        <span class="mu-side">${crest(kangs, true)}<span class="sr-only">${esc(kangs)}</span>${score(r.for, r.won)}</span>
        <span class="mu-mid">
          <b class="mu-plate ${r.won ? 'mu-win' : 'mu-loss'}${r.level ? ' mu-level' : ''}"><span aria-hidden="true">${t(letter)}</span><span class="sr-only">${t(word)}</span></b>${r.kicks ? `<small class="mu-kicks">${esc(kicksText(r.kicks))}</small>` : ''}
        </span>
        <span class="mu-side">${score(r.against, !r.won && !r.level)}<span class="sr-only">${esc(r.opponent)}</span>${crest(r.opponent)}</span>
      </p>
      </div>
      <p class="rail-when">${esc(r.opponent)} · ${esc(formatDate(r.date))}${r.forfeit ? ` · ${t('journal.forfeit')}` : ''}</p>
      ${btn(openWord(r), 'result', 'secondary small', `data-index="${r.index}"`)}`,
  );
}
function topCard(top) {
  return card(
    'rail-top',
    t('rail.top'),
    html`
      <ol class="rail-table">
        ${top.rows
          .map(
            x =>
              `<li class="${x.you ? 'you' : ''}"><span class="rt-rank">${x.rank}</span><span class="rt-name">${x.you ? t('journal.you', { team: esc(t('game.kangs')) }) : esc(x.name)}</span><span class="rt-pct"><span class="sr-only">${t(top.ptsLabel ?? 'journal.col.pctFull')} </span>${top.ptsLabel ? `${formatNumber(x.pts)}<span aria-hidden="true"> ${t(top.ptsUnit)}</span>` : pctText(x.pct)}</span></li>`,
          )
          .join('')}
      </ol>
      ${top.place ? `<p class="rail-place">${t('rail.place', top.place)}</p>` : ''}
      ${top.link ? go(top.link, t('rail.toStandings')) : ''}`,
  );
}

// The page's body with the rail beside it (or under it). `head` is the page's header, which stays full width.
export function withRail(v, head, body) {
  const m = railModel(state, v);
  if (!m) return `${head}${body}`;
  const cards = [m.next && nextCard(m.next), m.last && lastCard(m.last), m.top && topCard(m.top)].filter(
    Boolean,
  );
  return html`
    ${head}
    <div class="railed">
      <div class="railed-main">${body}</div>
      ${cards.length ? `<aside class="context-rail" aria-label="${esc(t('rail.label'))}">${cards.join('')}</aside>` : ''}
    </div>`;
}
