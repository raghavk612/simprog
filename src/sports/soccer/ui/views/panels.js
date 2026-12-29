// The live soccer page's four panels (play-by-play, "Why that shot?", the stats, the bench) and the pieces the
// results dialog shares with them (the team comparison, the players' marks). No DOM.
import { html, esc } from '../../../../ui/html.js';
import { TEAM_ROWS } from '../summary.js';
import { ui, pct, signed, minuteText, posName, tacticName } from './words.js';

export const TABS = ['feed', 'why', 'stats', 'squad'];
const TAB_LABEL = {
  feed: c => ui(c, 'tab.feed'),
  why: c => ui(c, 'tab.why'),
  stats: c => ui(c, 'tab.stats'),
  squad: c => ui(c, 'tab.squad'),
};
const SIDES = ['home', 'away'];
const BAR_FLOOR_PP = 8; // the widest bar stands for at least this many points, so a small factor looks small
const TOP_MARKS = 3;
const SUB_MODES = ['auto', 'manual'];

// Whose line it is, never by the bar's colour alone: the team's letters behind its shape, the coach's a disc and the
// opponent's a diamond, as the momentum key and the pitch draw them.
const whoHtml = (c, side) =>
  SIDES.includes(side)
    ? `<span class="scg-who ${side === c.side ? 'mine' : 'opp'}"><i></i>${esc(c.teams[side].short)}</span>`
    : '';
/** The play-by-play: model.js feedLines, newest first. A line with a chance opens its Why. */
export function feedHtml(c, lines) {
  if (!lines.length) return `<p class="fbg-empty">${esc(ui(c, 'live.lastNone'))}</p>`;
  return html`
    <ol class="fbg-feed scg-feed">
      ${lines
        .map(
          line => html`
            <li class="fbg-line ${line.tone}${line.side ? ` ${line.side}` : ''}">
              <span class="fbg-when">${esc(line.minute == null ? c.t('soccer.ui.period.kicks') : minuteText(c, line.minute))}${whoHtml(c, line.side)}</span>
              <span class="fbg-what">${line.flair ? `<strong>${esc(c.t(line.flair.key, line.flair.params))}</strong> ` : ''}${esc(c.t(line.text.key, line.text.params))}</span>
              ${line.why ? `<button type="button" class="fbg-whybtn" data-sc="why" data-n="${line.n}" aria-label="${esc(ui(c, 'why.title'))}">?</button>` : ''}
            </li>`,
        )
        .join('')}
    </ol>`;
}

const whyRow = (label, value, share, tone) => html`
  <li class="fbg-why-row ${tone}">
    <span>${esc(label)}</span>
    <b>${esc(value)}</b>
    <i aria-hidden="true" style="width:${Math.round(share * 100)}%"></i>
  </li>`;
/** "Why that shot?": model.js whyModel for one shot, with that shot's line; null shows the empty state. */
export function whyHtml(c, why, line = '') {
  if (!why) return `<p class="fbg-empty">${esc(ui(c, 'why.none'))}</p>`;
  const most = Math.max(BAR_FLOOR_PP, ...why.factors.map(f => Math.abs(f.pp)));
  return html`
    <div class="fbg-why scg-why">
      ${line ? `<p class="fbg-why-play">${esc(line)}</p>` : ''}
      <p class="fbg-why-head">
        <span>${esc(ui(c, `why.head.${why.about}`))}${why.distance == null ? '' : ` ${esc(ui(c, 'why.from', { m: c.n(why.distance, 1) }))}`}</span>
        <b>${pct(c, why.p, 1)}%</b>
        <em class="${why.made ? 'yes' : 'no'}">${esc(ui(c, why.made ? 'why.yes' : 'why.no'))}</em>
      </p>
      <ul class="fbg-why-list">
        ${whyRow(ui(c, 'why.base'), `${pct(c, why.base, 1)}%`, 0, 'base')}
        ${why.factors.map(f => whyRow(c.t(f.key), `${signed(c, f.pp)} pp`, Math.abs(f.pp) / most, f.pp < 0 ? 'down' : 'up')).join('')}
        ${whyRow(ui(c, 'why.total'), `${c.n(why.sum, 1)}%`, 0, 'total')}
      </ul>
    </div>`;
}

const TEAM_VALUE = {
  xg: (c, v) => c.n(v, 2),
  possession: (c, v) => ui(c, 'team.share', { pct: c.n(v) }),
  passing: (c, v) => ui(c, 'team.ofAtt', v),
};
const teamValue = (c, row, value) => (TEAM_VALUE[row] ? TEAM_VALUE[row](c, value) : String(value));
// A team's cards in the comparison: each card's own shape with its count, as the bug draws them, and the sentence
// ("2 yellow · 0 red") as their label. Written out, the sentence was wider than the column in most languages.
const cardsCell = (c, v) =>
  html`<span class="scg-cards" role="img" aria-label="${esc(ui(c, 'team.cardsLine', { y: v.yellow, r: v.red }))}"><span class="scg-card yellow"><i></i>${v.yellow}</span><span class="scg-card red"><i></i>${v.red}</span></span>`;
const teamCell = (c, row, value) => (row === 'cards' ? cardsCell(c, value) : esc(teamValue(c, row, value)));
/** The two teams head to head: summary.js boxScore's team rows. */
export function teamStatsHtml(c, box) {
  return html`
    <table class="fbg-compare scg-compare">
      <caption class="fbg-sr">${esc(c.t('stats.title'))}</caption>
      <thead>
        <tr>
          <th scope="col">${esc(c.teams.home.short)}</th><th scope="col"><span class="fbg-sr">${esc(c.t('stats.title'))}</span></th><th scope="col">${esc(c.teams.away.short)}</th>
        </tr>
      </thead>
      <tbody>
        ${TEAM_ROWS.map(
          row => html`
            <tr>
              <td>${teamCell(c, row, box.home.team[row])}</td>
              <th scope="row">${esc(ui(c, `team.${row}`))}</th>
              <td>${teamCell(c, row, box.away.team[row])}</td>
            </tr>`,
        ).join('')}
      </tbody>
    </table>`;
}
// A player's cards beside his name, each the card's own shape.
const cardsOf = (c, p) =>
  `${p.yellow ? `<i class="scg-card yellow" role="img" aria-label="${esc(ui(c, 'squad.booked'))}"><i></i></i>` : ''}${p.red ? `<i class="scg-card red" role="img" aria-label="${esc(ui(c, 'squad.off'))}"><i></i></i>` : ''}`;
/** A team's players by their marks out of ten: summary.js boxScore's players (the first `count`, or all). */
export function ratingsHtml(c, box, side, count = Infinity) {
  const players = box[side].players.slice(0, count),
    head = ['player', 'pos', 'min', 'goals', 'assists', 'rating'];
  return html`
    <section class="scg-marks ${side}${side === c.side ? ' mine' : ''}">
      <h3><span class="fbg-crest" aria-hidden="true">${esc(c.teams[side].short)}</span>${esc(c.teams[side].name)}</h3>
      ${
        players.length
          ? html`
            <table class="scg-ratings">
              <thead><tr>${head.map(k => `<th scope="col"${k === 'player' ? '' : ' class="num"'}>${esc(ui(c, `box.col.${k}`))}</th>`).join('')}</tr></thead>
              <tbody>
                ${players
                  .map(
                    p => html`
                      <tr>
                        <th scope="row"><span class="scg-shirt" aria-hidden="true">${esc(p.number)}</span>${esc(p.name)}${cardsOf(c, p)}</th>
                        <td class="num"><abbr title="${esc(posName(c, p.pos))}">${esc(p.pos)}</abbr></td>
                        <td class="num">${p.minutes}</td>
                        <td class="num">${p.goals || '–'}</td>
                        <td class="num">${p.assists || '–'}</td>
                        <td class="num scg-mark">${c.n(p.rating, 1)}</td>
                      </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>`
          : `<p class="fbg-hint">${esc(ui(c, 'box.none'))}</p>`
      }
    </section>`;
}
/** The live Stats panel: the comparison and each team's top marks. */
export const statsHtml = (c, box) => html`
  ${teamStatsHtml(c, box)}
  <h3 class="scg-sub">${esc(ui(c, 'box.top'))}</h3>
  <div class="scg-tops">${SIDES.map(side => ratingsHtml(c, box, side, TOP_MARKS)).join('')}</div>`;

const energy = (c, p) => html`
  <span class="scg-energy${p.tired ? ' low' : ''}" role="img" aria-label="${esc(ui(c, 'squad.energy', { n: p.energy }))}"><i style="width:${p.energy}%"></i></span>
  <b class="scg-energy-n" aria-hidden="true">${p.energy}</b>`;
const who = (c, p) => html`
  <span class="scg-shirt" aria-hidden="true">${esc(p.number)}</span>
  <span class="scg-pname">${esc(p.name)}${p.booked ? `<i class="scg-card yellow" role="img" aria-label="${esc(ui(c, 'squad.booked'))}"><i></i></i>` : ''}</span>`;
const BENCH_NOTE = { coming: 'squad.coming', waits: 'squad.waits', off: 'squad.off' };
/**
 * The bench: model.js squadModel. Pressing a player on the pitch picks him to come off (`picked`); pressing a
 * substitute then makes the change, at the next stoppage. Each row shows the legs a player has left. During kicks from
 * the mark (`locked`) no change can be made: every row is off, and the hint says so.
 */
export function squadHtml(c, squad) {
  const { picked, locked } = squad,
    hint = locked
      ? ui(c, 'squad.kicks')
      : picked
        ? ui(c, 'squad.bringHint', { name: picked.name, pos: picked.role, n: picked.now })
        : ui(c, 'squad.pickHint'),
    onRow = p => html`
      <li>
        <button type="button" class="scg-player" data-sc="pick" data-id="${esc(p.id)}" aria-pressed="${picked?.id === p.id}"${locked ? ' disabled' : ''}>
          ${who(c, p)}
          <abbr class="scg-role${p.fit ? '' : ' out'}" title="${esc(p.fit ? posName(c, p.role) : ui(c, 'squad.outOfPosition'))}">${esc(p.role)}</abbr>
          ${energy(c, p)}
          ${p.leaving ? `<small class="scg-note">${esc(ui(c, 'squad.leaving'))}</small>` : ''}
        </button>
      </li>`,
    benchRow = p => {
      const off = locked || !picked || p.state === 'off' || p.state === 'coming',
        note = BENCH_NOTE[p.state]
          ? ui(c, BENCH_NOTE[p.state])
          : picked && p.rating != null
            ? ui(c, 'squad.rating', { n: p.rating, pos: picked.role })
            : '';
      return html`
        <li>
          <button type="button" class="scg-player bench ${p.state}" data-sc="bring" data-id="${esc(p.id)}"${off ? ' disabled' : ''}>
            ${who(c, p)}
            <abbr class="scg-role" title="${esc(posName(c, p.pos))}">${esc(p.pos)}</abbr>
            ${energy(c, p)}
            ${note ? `<small class="scg-note">${esc(note)}</small>` : ''}
          </button>
        </li>`;
    };
  // once a player is picked the bench comes first: his replacement is the next press
  const pitch = html`
      <h3 class="scg-sub">${esc(ui(c, 'squad.on'))}</h3>
      <ul class="scg-players">${squad.on.map(onRow).join('')}</ul>`,
    bench = html`
      <h3 class="scg-sub">${esc(ui(c, 'squad.bench'))}</h3>
      ${squad.bench.length ? `<ul class="scg-players">${squad.bench.map(benchRow).join('')}</ul>` : `<p class="fbg-hint">${esc(ui(c, 'squad.empty'))}</p>`}`;
  return html`
    <div class="scg-squad">
      <div class="scg-submode">
        <span class="fbg-lab" id="scg-l-subs">${esc(c.up(ui(c, 'squad.mode')))}</span>
        <div class="fbg-seg" role="group" aria-labelledby="scg-l-subs">
          ${SUB_MODES.map(key => `<button type="button" class="fbg-chip" aria-pressed="${squad.mode === key}" data-sc="tactic" data-group="subs" data-key="${key}" title="${esc(c.t(`soccer.tactic.subs.${key}.hint`))}">${esc(tacticName(c, 'subs', key))}</button>`).join('')}
        </div>
      </div>
      <p class="fbg-hint scg-squad-hint" id="scg-squad-hint" tabindex="-1">${esc(hint)}</p>
      ${picked ? bench + pitch : pitch + bench}
    </div>`;
}

/** The four panels' buttons and the open panel. `body` is the open panel's markup. */
export function panelsHtml(c, { tab, body }) {
  return html`
    <section class="fbg-panels scg-panels" id="scg-panels" aria-label="${esc(ui(c, 'live.panels'))}">
      <div class="fbg-tabs" role="group" aria-label="${esc(ui(c, 'live.panels'))}">
        ${TABS.map(
          id => html`
            <button type="button" class="fbg-tab" aria-pressed="${id === tab}" aria-controls="scg-panel" data-sc="tab" data-tab="${id}">${esc(TAB_LABEL[id](c))}</button>`,
        ).join('')}
      </div>
      <div class="fbg-panel scg-panel" id="scg-panel" tabindex="0" role="region" aria-label="${esc(TAB_LABEL[tab](c))}">${body}</div>
    </section>`;
}
