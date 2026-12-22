// The judge demo's fast-forward group on the live game's sideline, under the speed buttons (screens/game.js): sim to
// the next decision, key moments (a toggle), sim to final, each with its key (ui/fastsim.js DEMO_KEYS). Outside the demo
// it draws nothing, so the real game's screen is the same as ever. No DOM: tests import it.
//   demo        the judge demo is on
//   keyMoments  key moments is playing (the toggle is pressed)
//   closing     the game's last possession is on the court: nothing is left to sim but the result, and key moments
//               cannot start (the line under the buttons says so)
//   held        the demo's close finish holds that result for its next chapter: nothing here opens it, and the line
//               says Next does
// What a sim did ("Simmed 12 possessions: ...") is the play-call line under the gym (ui.fastNote), not part of this group.
import { t, tu } from '../../i18n/index.js';
import { esc, html } from '../html.js';

const key = k => `<kbd class="key">${k}</kbd>`; // as markup.js kbd draws a key
const button = (action, label, k, extra = '', cls = '') =>
  `<button class="secondary small ${cls}" data-action="${action}" data-fast aria-keyshortcuts="${k}" ${extra}>${esc(label)} ${key(k)}</button>`;

export function fastBarHtml({ demo = false, keyMoments = false, closing = false, held = false } = {}) {
  if (!demo) return '';
  const why = 'fast-why',
    off = `disabled aria-describedby="${why}"`;
  return html`
    <div class="fast-controls" role="group" aria-labelledby="fast-label">
      <span id="fast-label">${tu('fast.label')}</span>
      <div class="fast-buttons">
        ${button('fast-decision', t('fast.decision'), 'D', held ? off : '')}
        ${button('fast-keys', t('fast.keys'), 'K', `aria-pressed="${keyMoments && !closing}" ${closing ? off : ''}`, keyMoments && !closing ? 'selected' : '')}
        ${button('fast-final', t('fast.final'), 'F', held ? off : '')}
      </div>
      ${closing ? `<p class="fast-why" id="${why}">${esc(t(held ? 'demo.closeStep.done' : 'fast.closing'))}</p>` : ''}
    </div>`;
}
