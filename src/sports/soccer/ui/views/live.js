// The live soccer page, composed: the score bug, the pitch's slot, the momentum of every minute and the last event's
// line on the left; the transport and the sideline (the standing tactics and the tweaks shouted over them) in the
// middle; the panels (play-by-play, Why that shot?, stats, the bench) on the right. live.js fills the slot with the
// field view and repaints each part by its id as the match moves. No DOM.
import { html, esc } from '../../../../ui/html.js';
import { ui } from './words.js';

export const SPEEDS = [1, 2, 4];
/* The text size (Settings: 0.7 to 1.8 times) from which the page takes fewer columns: at `l` the panels go under the
   pitch and the sideline, at `xl` a window under 1200px is one column (soccergame.full.css). */
const TEXT_LEVELS = [
  ['xl', 1.5],
  ['l', 1.2],
];
/** How large the page's text is, for its layout: '' (as designed), 'l' or 'xl'. `scale` is settings().textScale. */
export const textLevel = scale => TEXT_LEVELS.find(([, from]) => scale >= from)?.[0] ?? '';

/* Watch's triangle, drawn. In the strings it is the character U+25B6, which iPhones write as a coloured emoji
   (iOS 26.1's Safari) and a screen reader reads aloud. */
const PLAY_GLYPH = /^\u25b6\ufe0e?\s*/;
const PLAY =
  '<svg class="scg-play" viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path d="M1 0v10l9-5z"/></svg>';
const watchLabel = text => (PLAY_GLYPH.test(text) ? PLAY : '') + esc(text.replace(PLAY_GLYPH, ''));

/**
 * The transport. `s`: { watching, paused, keyMoments, speed, over }. Watch is the page's one purple button; the
 * fast controls beside it play one event, go to the next chance, or sim to the final whistle.
 */
export function transportHtml(c, s) {
  const watch = s.watching ? 'pause' : s.paused ? 'resume' : s.keyMoments ? 'watchKey' : 'watch',
    off = on => (on ? ' disabled' : '');
  return html`
    <section class="fbg-transport scg-transport" id="scg-transport" aria-label="${esc(c.t('game.controls'))}">
      <button type="button" class="primary wide" data-sc="watch" aria-keyshortcuts="Space"${off(s.over)}>${watchLabel(ui(c, watch))}</button>
      <div class="fbg-row">
        <button type="button" class="secondary" data-sc="next" aria-keyshortcuts="N ArrowRight"${off(s.over)}>${esc(ui(c, 'next'))}</button>
        <button type="button" class="secondary" data-sc="chance" aria-keyshortcuts="C"${off(s.over)}>${esc(ui(c, 'nextChance'))}</button>
      </div>
      <div class="fbg-row">
        <button type="button" class="fbg-chip fbg-toggle" data-sc="key" aria-pressed="${!!s.keyMoments}" aria-keyshortcuts="K" title="${esc(ui(c, 'keyHint'))}"${off(s.over)}>${esc(ui(c, 'keyMoments'))}</button>
        <button type="button" class="secondary" data-sc="final" aria-keyshortcuts="F"${off(s.over)}>${esc(ui(c, 'toFinal'))}</button>
      </div>
      <div class="fbg-seg scg-speeds" role="group" aria-label="${esc(c.t('game.speed'))}">
        ${SPEEDS.map(n => `<button type="button" class="fbg-chip" data-sc="speed" data-speed="${n}" aria-pressed="${s.speed === n}">${n}×</button>`).join('')}
      </div>
    </section>`;
}

/** The last event's line under the pitch. `line`: { text, why (it has a chance), n } or null before the kick-off. The
 *  line takes the focus (out of the Tab order) when its "Why that shot?" had it and the next line has none to give. */
export function lastHtml(c, line) {
  return html`
    <div class="fbg-last scg-last" id="scg-last" tabindex="-1">
      <p>${esc(line ? line.text : ui(c, 'live.lastNone'))}</p>
      ${line?.why ? `<button type="button" class="secondary small" data-sc="why" data-n="${line.n}">${esc(ui(c, 'why.title'))}</button>` : ''}
    </div>`;
}

/** The whole page: each part is markup from its own view (bug.js, momentum.js, sideline.js, panels.js). `text` is
    textLevel() of the text size now. */
export function liveHtml(c, { title, meta, bug, momentum, last, transport, sideline, panels, text = '' }) {
  return html`
    <section class="fbg fbg-live scg" data-scg="live" data-side="${c.side}"${text ? ` data-text="${esc(text)}"` : ''}>
      <header class="fbg-head fbg-sr">
        <h1 tabindex="-1">${esc(title)}</h1>
        <p>${esc(meta)}</p>
      </header>
      <div class="fbg-grid scg-grid">
        <div class="fbg-main scg-main">
          ${bug}
          <div class="fbg-field scg-field" id="scg-field"></div>
          ${momentum}
          ${last}
        </div>
        <aside class="fbg-rail scg-coach" aria-label="${esc(c.t('game.sideline'))}">
          ${transport}
          ${sideline}
        </aside>
        <div class="fbg-rail scg-info">${panels}</div>
      </div>
      <p class="fbg-keys">${esc(ui(c, 'live.keys'))}</p>
    </section>`;
}
