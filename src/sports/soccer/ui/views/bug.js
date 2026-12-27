// The live soccer page's score bug: both teams with their score and their cards, the period and the minute between
// them, and under them possession, shots and expected goals with the chances of a win, a draw and a defeat; during
// kicks from the mark, the kicks so far in their place. Drawn whole from model.js bugModel; live.js repaints it as
// the pitch draws each event. No DOM.
import { html, esc } from '../../../../ui/html.js';
import { ui, minuteText, pair } from './words.js';
import { kicksHtml } from './kicks.js';

const SIDES = ['home', 'away'];

// A team's cards: a card's own shape for each kind, with its count (colour is never the only cue: the label says it).
function cards(c, line) {
  if (!line.yellow && !line.red) return '';
  const one = (kind, n) => (n ? `<span class="scg-card ${kind}"><i></i>${n}</span>` : '');
  return html`<span class="scg-cards" role="img" aria-label="${esc(ui(c, 'bug.cards', { y: line.yellow, r: line.red }))}">${one('yellow', line.yellow)}${one('red', line.red)}</span>`;
}
// The crest names the team to a screen reader (role img, the full name): the name beside it is hidden where the bug
// is narrow (a phone, a laptop's three columns), so it is left out of the reading there and everywhere, said once.
function team(c, bug, side, record) {
  const t = c.teams[side],
    mine = side === c.side;
  return html`
    <div class="fbg-team ${side}${mine ? ' mine' : ''}">
      <span class="fbg-crest" role="img" aria-label="${esc(t.name)}">${esc(t.short)}</span>
      <span class="fbg-tname">
        <b aria-hidden="true">${esc(c.up(t.name))}</b>
        <small>${record ? `<span class="fbg-rec">${esc(record)}</span>` : ''}${cards(c, bug.tally[side])}</small>
      </span>
      <strong class="fbg-pts${bug.scored === side ? ' scg-scored' : ''}">${bug.score[side]}</strong>
    </div>`;
}
const stat = (label, value) =>
  `<span class="scg-stat"><span class="fbg-lab">${esc(label)}</span><b>${esc(value)}</b></span>`;

// The chances from here as the coach's side sees them: a win, a draw (none in a playoff) and a defeat, as three
// numbers over one bar split the same way.
// The numbers are whole percent rounded together (model.js oddsShares), so they add up to 100; the bar keeps the
// fractions.
function odds(c, bug) {
  const { win, draw, loss } = bug.odds,
    whole = bug.percents,
    mine = c.teams[c.side],
    parts = [
      ['mine', win, ui(c, 'bug.win'), whole.win],
      ...(bug.playoff ? [] : [['draw', draw, ui(c, 'bug.draw'), whole.draw]]),
      ['opp', loss, ui(c, 'bug.loss'), whole.loss],
    ],
    label = ui(c, bug.playoff ? 'bug.oddsAriaKo' : 'bug.oddsAria', {
      team: mine.name,
      win: c.n(whole.win, 0),
      draw: c.n(whole.draw, 0),
      loss: c.n(whole.loss, 0),
    });
  return html`
    <span class="scg-odds" role="img" aria-label="${esc(label)}">
      ${parts.map(([cls, , word, n]) => `<span class="scg-odd ${cls}"><b>${c.n(n, 0)}%</b><small>${esc(word)}</small></span>`).join('')}
      <span class="scg-odds-bar">${parts.map(([cls, p]) => `<i class="${cls}" style="flex-grow:${Math.max(0.001, p).toFixed(3)}"></i>`).join('')}</span>
    </span>`;
}

/** The bug. `records`: { home, away } as text ("3–1–2"), either may be missing; `kicks`: model.js kicksModel during a
    shootout (else null). */
export function bugHtml(c, bug, records = {}, kicks = null) {
  const final = bug.over,
    clock = final || bug.minute == null ? '' : minuteText(c, bug.minute),
    { tally, possession } = bug;
  return html`
    <div class="fbg-bug scg-bug" id="scg-bug" role="group" aria-label="${esc(c.t('bug.aria'))}">
      ${team(c, bug, SIDES[0], records.home)}
      <div class="fbg-mid">
        <span class="fbg-period">${esc(c.up(final ? ui(c, 'bug.final') : c.t(bug.periodName)))}</span>
        <strong class="fbg-clock">${esc(clock)}</strong>
        ${bug.golden && !final ? `<span class="scg-golden">${esc(c.up(ui(c, 'bug.golden')))}</span>` : ''}
      </div>
      ${team(c, bug, SIDES[1], records.away)}
      <div class="fbg-sit scg-sit">
        ${
          kicks
            ? kicksHtml(c, kicks)
            : html`
              ${stat(c.up(ui(c, 'bug.possession')), `${pair(possession.home, possession.away)}%`)}
              ${stat(c.up(ui(c, 'bug.shots')), pair(tally.home.shots, tally.away.shots))}
              ${stat(c.up(ui(c, 'bug.xg')), pair(c.n(tally.home.xg, 2), c.n(tally.away.xg, 2)))}`
        }
        ${final ? '' : odds(c, bug)}
      </div>
    </div>`;
}
