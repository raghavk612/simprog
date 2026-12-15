// "Skip quarter" on the live game's sideline (screens/game.js draws it under Timeout, playback.js skipQuarter runs it):
// the rest of the quarter, or of an overtime, for E.SKIP_QUARTER_COST tokens, played through exactly as watching it
// (engine.js skipQuarter). A secondary button, never the purple one; over it the coach's tokens (the live game's top
// row has no token tile), or, when it cannot be pressed, why. No DOM: tests import it.
import * as E from '../../engine.js';
import { t as translate, formatNumber } from '../../i18n/index.js';
import { esc, html } from '../html.js';

const WHY = 'skip-why';

/* Whether the button is offered at all: a live game of the coach's own season that is still being played, and not the
   first-game walkthrough (its cards are about watching that game) or the judge demo (it has its own fast forward,
   views/fastBar.js). */
export const skipOffered = ({ demo = false, match = false, closing = false, walkthrough = false } = {}) =>
  !demo && !!match && !closing && !walkthrough;

/* The possession on the court is the last of its period (possession: the save's count, already past it): its whistle
   brings the quarter break, overtime or the result, so nothing of that period is left to skip until it is drawn. */
export const periodEnding = ({ possession = 0, playing = false, replay = false } = {}) =>
  playing && !replay && possession > 0 && E.periodEnd(possession - 1) === possession;

/* What a press does: a quarter break the coach has not seen yet (its card not up, as after a reload at halftime) opens
   first, free, as "Sim to next decision" does; otherwise the confirm dialog asks, if the tokens are there. */
export const skipStep = ({ breakPending = false, tokens = 0, cost }) =>
  breakPending ? 'break' : tokens >= cost ? 'ask' : 'none';

/* What the button says and whether it can be pressed.
   cost, tokens  the price and the coach's tokens     period  1–4, then 5, 6... for overtimes (engine.js periodOf)
   ending        the quarter's last possession is on the court: its break comes next, nothing is left to skip
   key, keyName  the shortcut for aria-keyshortcuts and for the tooltip */
export function skipModel({ cost, tokens, period, ending = false, key = '', keyName = '', t = translate }) {
  const short = tokens < cost,
    n = formatNumber(tokens),
    why = short ? t('skip.short', { cost, n }) : ending ? t('skip.ending') : '';
  return {
    label: t(period > 4 ? 'skip.overtime' : 'skip.quarter', { cost }),
    have: short ? '' : t('skip.have', { n }),
    why,
    key,
    title: keyName ? t('keys.shortcut', { key: keyName }) : '',
  };
}

export function skipQuarterHtml(m) {
  if (!m) return '';
  const off = m.why ? `disabled aria-describedby="${WHY}"` : '';
  return html`
    <div class="skip-q">
      <p class="skip-q-line">${m.have ? `<span>${esc(m.have)}</span>` : ''}${m.why ? `<span id="${WHY}">${esc(m.why)}</span>` : ''}</p>
      <button class="secondary wide skip-q-btn" data-action="skip-quarter" ${m.key ? `aria-keyshortcuts="${esc(m.key)}"` : ''} ${m.title ? `title="${esc(m.title)}"` : ''} ${off}>${esc(m.label)}</button>
    </div>`;
}
