// The assistant coach's advice (src/advice.js) as markup, for the timeout dialog and the quarter-break card; no DOM.
// A plain heading with the assistant's name, then each item: what the game says, why, and the button that applies its
// system or tempo (secondary: the dialog's way forward is its own). An item whose action is one of the timeout's two
// messages has no button of its own: that message's card below it is marked (`advisedHuddle`) and one tap on it is the
// timeout. With nothing to change it says so once.
import { t } from '../../i18n/index.js';
import { esc, html } from '../html.js';

// The item's words: tactic, pace and style values become their names in the coach's language.
const words = params => {
  const p = { ...params };
  if (p.tactic) p.tactic = t(`tactic.${p.tactic}`);
  if (p.pace) p.pace = t(`pace.${p.pace}`);
  if (p.style) p.style = t(`style.${p.style}`);
  if (p.name !== undefined) p.name = esc(p.name);
  return p;
};
/* The words on an item's button (the judge demo's guide names the button by them). */
export const actionLabel = a =>
  a.tactic
    ? t('advice.do.tactic', { tactic: t(`tactic.${a.tactic}`) })
    : t('advice.do.pace', { pace: t(`pace.${a.pace}`) });

/* The message (calm or belief) the advice points at, or null. */
export const advisedHuddle = model => model?.items.find(x => x.action?.huddle)?.action.huddle ?? null;

/* model: advice(s, { at }); at: 'timeout' or 'break' (the button's data-at). */
export function adviceHtml(model, at) {
  const items = model?.items || [];
  return html`
    <section class="advice" aria-labelledby="advice-who">
      <h2 class="advice-who" id="advice-who">${esc(t(model?.who || 'advice.who'))}</h2>
      ${
        items.length
          ? html`<ul class="advice-list">
            ${items
              .map(x => {
                const p = words(x.params),
                  button =
                    x.action && !x.action.huddle
                      ? `<button class="secondary small advice-do" data-action="advice" data-key="${esc(x.key)}" data-at="${at}">${actionLabel(x.action)}</button>`
                      : '';
                return html`<li class="advice-item" id="advice-${esc(x.key)}">
                  <p><strong>${t(`advice.say.${x.key}`, p)}</strong> <span>${t(`advice.why.${x.reason}`, p)}</span></p>
                  ${button}
                </li>`;
              })
              .join('')}
          </ul>`
          : `<p class="advice-none">${t('advice.none')}</p>`
      }
    </section>`;
}
