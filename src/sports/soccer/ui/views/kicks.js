// Kicks from the penalty mark, kick by kick: a row a team, a mark a kick in the order they were taken (a filled disc:
// scored; a cross: saved or missed), and the running count. The live bug shows it during a shootout and the results
// dialog after one. A mark's class is scg-kick-<how> (never a bare .goal: the game's own goals list has that name).
// No DOM.
import { html, esc } from '../../../../ui/html.js';
import { ui } from './words.js';

const SIDES = ['home', 'away'];
const LEAST = 5; // the first five each are always given room, taken or not

/** `kicks`: model.js kicksModel ({ kicks: [{ side, made, how, name? }], home, away }). */
export function kicksHtml(c, kicks) {
  const taken = side => kicks.kicks.filter(k => k.side === side),
    most = Math.max(LEAST, taken('home').length, taken('away').length),
    row = side => {
      const mine = taken(side),
        made = mine.filter(k => k.made).length,
        label = ui(c, 'kicks.rowAria', { team: c.teams[side].name, made, taken: mine.length });
      return html`
        <div class="scg-kickrow ${side}${side === c.side ? ' mine' : ''}" role="img" aria-label="${esc(label)}">
          <span class="fbg-crest" aria-hidden="true">${esc(c.teams[side].short)}</span>
          <span class="scg-kickmarks" aria-hidden="true">
            ${Array.from({ length: most }, (_, i) => {
              const k = mine[i];
              return `<i class="scg-kick scg-kick-${k ? k.how : 'todo'}"${k?.name ? ` title="${esc(`${k.name}: ${ui(c, `kicks.${k.how}`)}`)}"` : ''}></i>`;
            }).join('')}
          </span>
          <b aria-hidden="true">${made}</b>
        </div>`;
    };
  return html`
    <div class="scg-kicks">
      <span class="fbg-lab">${esc(c.up(ui(c, 'kicks.title')))}</span>
      ${SIDES.map(row).join('')}
    </div>`;
}
