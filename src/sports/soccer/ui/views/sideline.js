// The coach's side of the live soccer page: the sideline tweaks (shouted from the touchline, any number at once, on
// top of the plan) and the standing tactics (formation, pressing, the defensive line, tempo, width), every choice a
// chip that takes effect at once (the engine's setTactic). No DOM.
import { html, esc } from '../../../../ui/html.js';
import { TACTICS } from '../../tactics.js';
import { PLAN_GROUPS } from '../adapters.js';
import { ui, tacticName, tacticHint, groupName } from './words.js';

export const TWEAKS = Object.freeze(Object.keys(TACTICS.tweaks));

function tweaks(c, on, hint, off) {
  return html`
    <div class="fbg-call scg-tweaks">
      <span class="fbg-lab" id="scg-l-tweaks">${esc(c.up(groupName(c, 'tweaks')))}</span>
      <div class="fbg-seg" role="group" aria-labelledby="scg-l-tweaks">
        ${TWEAKS.map(
          key => html`
            <button type="button" class="fbg-chip scg-tweak" aria-pressed="${on.includes(key)}" data-sc="tweak" data-key="${key}"${off} title="${esc(tacticHint(c, 'tweaks', key))}">${esc(tacticName(c, 'tweaks', key))}</button>`,
        ).join('')}
      </div>
      <p class="fbg-hint"${off ? ' id="scg-side-why"' : ''}>${esc(hint)}</p>
    </div>`;
}
function group(c, name, value, off) {
  const id = `scg-l-${name}`;
  return html`
    <div class="scg-tactic">
      <span class="fbg-lab" id="${id}">${esc(c.up(groupName(c, name)))}</span>
      <div class="fbg-seg" role="group" aria-labelledby="${id}">
        ${PLAN_GROUPS[name]
          .map(
            key => html`
              <button type="button" class="fbg-chip" aria-pressed="${key === value}" data-sc="tactic" data-group="${name}" data-key="${key}"${off} title="${esc(tacticHint(c, name, key))}">${esc(tacticName(c, name, key))}</button>`,
          )
          .join('')}
      </div>
    </div>`;
}

/**
 * `tactics` is the match's for the coach's side ({ formation, pressing, line, tempo, width, tweaks }); `last` names
 * the choice made last ({ group, key }, or null), whose one-line hint is shown: what the engine says it changes.
 * `locked` is a line saying why nothing here can be changed (kicks from the mark), or '': every chip is off then, and
 * that line stands in place of the hints.
 */
export function sidelineHtml(c, { tactics, last = null, over = false, locked = '' }) {
  const off = locked ? ' disabled aria-describedby="scg-side-why"' : '',
    tweakHint = last?.group === 'tweaks' ? tacticHint(c, 'tweaks', last.key) : ui(c, 'side.tweaksHint'),
    shown = last && last.group !== 'tweaks' ? last.group : null;
  return html`
    <section class="fbg-calls scg-sideline${over ? ' over' : ''}" id="scg-sideline" aria-labelledby="scg-side-h">
      <h2 class="fbg-sr" id="scg-side-h">${esc(ui(c, 'side.title'))}</h2>
      ${tweaks(c, tactics.tweaks, locked || tweakHint, off)}
      ${Object.keys(PLAN_GROUPS)
        .map(name => group(c, name, tactics[name], off))
        .join('')}
      ${locked ? '' : html`<p class="fbg-hint scg-tactic-hint">${esc(shown ? `${groupName(c, shown)}: ${tacticHint(c, shown, tactics[shown])}` : ui(c, 'side.takes'))}</p>`}
    </section>`;
}
