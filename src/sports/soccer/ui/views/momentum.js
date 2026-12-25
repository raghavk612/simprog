// The momentum of the match, minute by minute: one column a minute, the coach's team's bar up from the middle and
// the opponent's down, with a mark on the minute of each goal (a disc above for the coach's team, a diamond below
// for the opponent: never by colour alone). The live page draws it under the pitch and the results dialog whole.
// No DOM.
import { html, esc } from '../../../../ui/html.js';
import { ui, minuteText, counted } from './words.js';

// A bar's height as a share of the whole plot: a team at full momentum (a goal) fills its half of it. The bars are
// on a square-root scale, so a quiet minute can still be told from an empty one beside a goal's.
const HALF_PLOT = 50;
const share = value => `${Math.round(Math.sqrt(Math.max(0, Math.min(1, value))) * HALF_PLOT * 10) / 10}%`;

/** `model`: model.js momentumModel ({ bars, goals, minutes, half, regulation }). `id` is set on the live page, where
    live.js repaints the chart by it. `label: false` leaves out the chart's own title, where a heading over it says it
    (the results dialog's section). */
export function momentumHtml(c, model, { id = '', label: titled = true } = {}) {
  const { bars, goals, minutes, half, regulation } = model,
    mine = c.teams[c.side],
    theirs = c.teams[c.side === 'home' ? 'away' : 'home'],
    better = bars.filter(b => b.mine > b.theirs).length,
    worse = bars.filter(b => b.theirs > b.mine).length,
    label = bars.length
      ? ui(c, 'live.momentumAria', {
          mine: mine.name,
          a: counted(c, 'live.minuteCount', better),
          theirs: theirs.name,
          b: counted(c, 'live.minuteCount', worse),
        })
      : ui(c, 'live.momentumNone'),
    goalAt = new Map(),
    ticks = [1, half, regulation, ...(minutes > regulation ? [minutes] : [])];
  for (const g of goals) goalAt.set(g.minute, [...(goalAt.get(g.minute) ?? []), g.mine]);
  const column = b => {
    const scored = goalAt.get(b.minute) ?? [],
      marks = `${scored.includes(true) ? '<em class="mine"></em>' : ''}${scored.includes(false) ? '<em class="opp"></em>' : ''}`;
    return `<i class="scg-mom-col${b.minute === half || b.minute === regulation ? ' rule' : ''}"><b style="height:${share(b.mine)}"></b><u style="height:${share(b.theirs)}"></u>${marks}</i>`;
  };
  return html`
    <div class="scg-mom"${id ? ` id="${id}"` : ''}>
      <p class="scg-mom-head${titled ? '' : ' keyed'}">
        ${titled ? `<span class="fbg-lab">${esc(c.up(ui(c, 'live.momentum')))}</span>` : ''}
        <span class="scg-mom-key"><span class="mine"><i></i>${esc(mine.short)}</span><span class="opp"><i></i>${esc(theirs.short)}</span></span>
      </p>
      <div class="scg-mom-plot" role="img" aria-label="${esc(label)}" style="--scg-minutes:${minutes}">${bars.map(column).join('')}</div>
      <div class="scg-mom-x" aria-hidden="true">${ticks.map(m => `<span style="left:${((m - 0.5) / minutes) * 100}%">${esc(minuteText(c, m))}</span>`).join('')}</div>
    </div>`;
}
