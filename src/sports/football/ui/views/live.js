// The live football page, composed: the score bug, the field's slot and the last play's line on the left; the
// coach's calls (or the decision the game has stopped for), the transport and the panels on the right. live.js fills
// the slot with the field view and repaints each part by its id as the game moves. No DOM.
import { html, esc } from '../../../../ui/html.js';
import { ariaKey, keyLabel } from '../../../../keys.js';
import { pageKeys } from '../shortcuts.js';
import { ui } from './words.js';

export const SPEEDS = [1, 2, 4];
// A button's keys for a screen reader (aria-keyshortcuts), or nothing when a binding has taken its letter.
const shortcutAttr = codes =>
  codes.length ? ` aria-keyshortcuts="${esc(codes.map(ariaKey).join(' '))}"` : '';
// The hint under the page: each part with the coach's keys, in this order; a part whose letter is taken is left out.
const HINT_PARTS = ['watch', 'next', 'decision', 'key', 'final', 'timeout', 'speed'];
function keysHint(c, keys) {
  const map = pageKeys(keys),
    label = code => (code === 'Space' ? ui(c, 'hint.space') : keyLabel(code));
  return [
    ...HINT_PARTS.filter(part => map[part].length).map(part =>
      ui(c, `hint.${part}`, { keys: map[part].map(label).join(' / ') }),
    ),
    ui(c, 'hint.call'),
  ].join(' · ');
}

// Why the timeout cannot be called now, or '' when it can (also while a play is drawn: the call cuts it short). Over,
// the whole transport rests under the result.
function timeoutWhy(c, s) {
  if (s.over) return '';
  if (!s.timeouts) return ui(c, 'timeoutNone');
  if (!s.clockRunning) return ui(c, 'timeoutStopped');
  return s.decision ? ui(c, 'timeoutDecision') : '';
}

/**
 * The transport. `s`: { watching, paused, keyMoments, speed, busy (a play is being drawn), decision (one is asked:
 * Watch and the two Next buttons are away until it is answered), over, timeouts, clockRunning, keys (the coach's
 * shortcut bindings, src/keys.js: the defaults when left out) }.
 */
export function transportHtml(c, s) {
  const held = s.decision || s.over,
    watch = s.watching ? 'pause' : s.paused ? 'resume' : s.keyMoments ? 'watchKey' : 'watch',
    why = timeoutWhy(c, s),
    off = on => (on ? ' disabled' : ''),
    keys = pageKeys(s.keys);
  return html`
    <section class="fbg-transport" id="fbg-transport" aria-label="${esc(c.t('game.controls'))}">
      ${
        s.decision
          ? '' // the game waits for the coach's call: nothing plays on until it is made
          : html`
            <button type="button" class="primary wide" data-fb="watch"${shortcutAttr(keys.watch)}${off(held)}>${esc(ui(c, watch))}</button>
            <div class="fbg-row">
              <button type="button" class="secondary" data-fb="next"${shortcutAttr(keys.next)}${off(held)}>${esc(ui(c, 'next'))}</button>
              <button type="button" class="secondary" data-fb="decision"${shortcutAttr(keys.decision)}${off(held)}>${esc(ui(c, 'nextDecision'))}</button>
            </div>`
      }
      <div class="fbg-row">
        <button type="button" class="fbg-chip fbg-toggle" data-fb="key" aria-pressed="${!!s.keyMoments}"${shortcutAttr(keys.key)} title="${esc(ui(c, 'keyHint'))}"${off(s.over)}>${esc(ui(c, 'keyMoments'))}</button>
        <button type="button" class="secondary" data-fb="final"${shortcutAttr(keys.final)}${off(s.over)}>${esc(ui(c, 'toFinal'))}</button>
      </div>
      <div class="fbg-row fbg-lastrow">
        <div class="fbg-seg" role="group" aria-label="${esc(c.t('game.speed'))}">
          ${SPEEDS.map(n => `<button type="button" class="fbg-chip" data-fb="speed" data-speed="${n}" aria-pressed="${s.speed === n}">${n}×</button>`).join('')}
        </div>
        <button type="button" class="secondary" data-fb="timeout"${shortcutAttr(keys.timeout)}${off(!!why || held)}${why ? ' aria-describedby="fbg-to-why"' : ''}>${esc(ui(c, 'timeout', { n: s.timeouts }))}</button>
      </div>
      ${why ? `<p class="fbg-hint fbg-to-why" id="fbg-to-why">${esc(why)}</p>` : ''}
    </section>`;
}

/** The last play's line under the field. `line`: { text, why (it has a chance), n } or null before the kickoff. */
export function lastHtml(c, line) {
  return html`
    <div class="fbg-last" id="fbg-last">
      <p>${esc(line ? line.text : ui(c, 'live.lastNone'))}</p>
      ${line?.why ? `<button type="button" class="secondary small" data-fb="why" data-n="${line.n}">${esc(ui(c, 'why.title'))}</button>` : ''}
    </div>`;
}

/** The whole page: each part is markup from its own view (bug.js, calls.js, panels.js). The rail starts with what
 *  the coach does next: the decision when the game has stopped for one (`deciding`), else the transport. `keys`: the
 *  coach's shortcut bindings, named in the hint under it. */
export function liveHtml(c, { title, meta, bug, last, calls, transport, panels, deciding = false, keys }) {
  return html`
    <section class="fbg fbg-live" data-fbg="live" data-side="${c.side}">
      <header class="fbg-head fbg-sr">
        <h1 tabindex="-1">${esc(title)}</h1>
        <p>${esc(meta)}</p>
      </header>
      <div class="fbg-grid">
        <div class="fbg-main">
          ${bug}
          <div class="fbg-field" id="fbg-field"></div>
          ${last}
        </div>
        <aside class="fbg-rail" aria-label="${esc(c.t('game.sideline'))}">
          ${deciding ? calls + transport : transport + calls}
          ${panels}
        </aside>
      </div>
      <p class="fbg-keys">${esc(keysHint(c, keys))}</p>
    </section>`;
}
