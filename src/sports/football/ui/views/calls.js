// The coach's side of the live football page: the standing calls (the offence's plan, a play for the next snap, the
// tempo, the defence) and, when the game stops for one, the decision: Go / Punt / Field goal, Kick / Two, or the
// defensive call for the opponent's drive, each choice with what the engine says it is worth. No DOM.
import { html, esc } from '../../../../ui/html.js';
import { STAFF } from '../decisions.js';
import { ui, pct, signed, tacticName, tacticHint, downDistance, ballOn } from './words.js';

const OFFENSE = ['balanced', 'ground', 'air', 'vertical'];
const TEMPO = ['auto', 'hurry', 'normal', 'milk'];
const DEFENSE = ['base', 'blitz', 'zone', 'prevent', 'auto'];
const PLAYS = ['runInside', 'runOutside', 'shortPass', 'deepPass', 'playAction', 'screen'];

// A row of choices where one is on: a group of chips, the chosen one pressed. `group` and each chip's key say what a
// press sets (live.js).
function chips(c, { id, label, group, options, value, hint = '' }) {
  return html`
    <div class="fbg-call">
      <span class="fbg-lab" id="${id}">${esc(c.up(label))}</span>
      <div class="fbg-seg" role="group" aria-labelledby="${id}">
        ${options
          .map(
            o => html`
              <button type="button" class="fbg-chip" aria-pressed="${o.key === value}" data-fb="tactic" data-group="${group}" data-key="${o.key}" title="${esc(o.hint)}">${esc(o.name)}</button>`,
          )
          .join('')}
      </div>
      ${hint ? `<p class="fbg-hint">${esc(hint)}</p>` : ''}
    </div>`;
}
const options = (c, group, keys) =>
  keys.map(key => ({ key, name: tacticName(c, group, key), hint: tacticHint(c, group, key) }));

/**
 * The standing calls. `tactics` is the match's for the coach's side; `phase` says which calls matter now: 'offense'
 * (the coach's ball), 'defense' (the opponent's) or 'none' (a kickoff, a try, the game over).
 */
export function callsHtml(c, { tactics, phase }) {
  const offense = html`
      ${chips(c, {
        id: 'fbg-l-offense',
        label: ui(c, 'calls.offense'),
        group: 'offense',
        options: options(c, 'offense', OFFENSE),
        value: tactics.offense,
        hint: tacticHint(c, 'offense', tactics.offense),
      })}
      ${chips(c, {
        id: 'fbg-l-call',
        label: ui(c, 'calls.nextPlay'),
        group: 'call',
        options: [
          { key: '', name: ui(c, 'calls.staff'), hint: ui(c, 'calls.staffHint') },
          ...options(c, 'plays', PLAYS),
        ],
        value: tactics.call ?? '',
        hint: tactics.call ? tacticHint(c, 'plays', tactics.call) : '',
      })}
      ${chips(c, {
        id: 'fbg-l-tempo',
        label: ui(c, 'calls.tempo'),
        group: 'tempo',
        options: options(c, 'tempo', TEMPO),
        value: tactics.tempo,
      })}`,
    defense = chips(c, {
      id: 'fbg-l-defense',
      label: ui(c, 'calls.defense'),
      group: 'defense',
      options: options(c, 'defense', DEFENSE),
      value: tactics.defense,
      hint: tacticHint(c, 'defense', tactics.defense),
    });
  return html`
    <section class="fbg-calls" id="fbg-calls" aria-labelledby="fbg-calls-h">
      <h2 id="fbg-calls-h">${esc(ui(c, 'calls.title'))}</h2>
      ${phase === 'defense' ? defense : phase === 'offense' ? offense : `<p class="fbg-hint">${esc(ui(c, 'calls.between'))}</p>`}
    </section>`;
}

// One choice of a decision: its number key, its name, a line about it, and what it is worth. `way`: it is the way
// forward, the page's one purple plate while the game waits (the recommended call, or the standing one on defence);
// its tag says which.
function optionHtml(c, { n, id, name, note = '', figures = '', wp = null, tag = '', off = '', way = false }) {
  return html`
    <button type="button" class="fbg-opt${way ? ' primary' : ''}" data-fb="choose" data-id="${id}" aria-keyshortcuts="${n}"${off ? ' disabled' : ''}>
      <kbd class="fbg-key" aria-hidden="true">${n}</kbd>
      <span class="fbg-opt-text">
        <b>${esc(name)}</b>
        ${tag ? `<span class="fbg-tag">${esc(tag)}</span>` : ''}
        <small>${esc(off || note)}</small>
        ${figures ? `<small class="fbg-figures">${esc(figures)}</small>` : ''}
      </span>
      ${wp === null ? '' : `<span class="fbg-opt-wp"><b>${pct(c, wp, 1)}%</b><small>${esc(ui(c, 'decision.toWin'))}</small></span>`}
    </button>`;
}
const staffOption = (c, n) => html`
  <button type="button" class="fbg-opt fbg-opt-staff" data-fb="choose" data-id="${STAFF}" aria-keyshortcuts="${n}">
    <kbd class="fbg-key" aria-hidden="true">${n}</kbd>
    <span class="fbg-opt-text"><b>${esc(ui(c, 'opt.staff'))}</b></span>
  </button>`;
const recTag = (c, weighed, id) => (weighed.recommend === id ? ui(c, 'decision.rec') : '');

const FOURTH_NOTE = {
  go: (c, o) => ui(c, 'note.go', { pct: pct(c, o.rate) }),
  punt: c => ui(c, 'note.punt'),
  fg: (c, o) => ui(c, 'note.fg', { yards: o.yards, pct: pct(c, o.p) }),
};
const REFUSED = {
  range: (c, o) => ui(c, 'reason.range', { yards: o.yards }),
  overtime: c => ui(c, 'reason.overtime'),
};
// What going for it (or for two) is worth against the kick, in words: the verb says which way, so the number has no
// sign ("costs 0.9 points", never a minus boost); a gap that rounds to nothing is said once, as even, with no toss-up
// after it. A toss-up is said beside a gap that is one (decisions.js tossUpGap).
const BOOST = {
  go: { gain: 'boost.goGain', cost: 'boost.goCost', even: 'boost.goEven' },
  two: { gain: 'boost.twoGain', cost: 'boost.twoCost', even: 'boost.twoEven' },
};
const BOOST_DIGITS = 1;
function boostLine(c, lead, weighed) {
  const pp = weighed.goBoost;
  if (pp === null) return '';
  const keys = BOOST[lead];
  if (Math.round(Math.abs(pp) * 10 ** BOOST_DIGITS) === 0) return ui(c, keys.even);
  const said = ui(c, pp > 0 ? keys.gain : keys.cost, { pp: c.n(Math.abs(pp), BOOST_DIGITS) });
  return weighed.tossUp ? `${said} ${ui(c, 'decision.tossUp')}` : said;
}
function fourthBody(c, weighed) {
  return html`
    <div class="fbg-opts">
      ${weighed.options
        .map((o, i) =>
          optionHtml(c, {
            n: i + 1,
            id: o.id,
            name: ui(c, `opt.${o.id}`),
            note: o.available ? FOURTH_NOTE[o.id](c, o) : '',
            off: o.available ? '' : REFUSED[o.reason](c, o),
            wp: o.available ? o.wp : null,
            tag: recTag(c, weighed, o.id),
            way: weighed.recommend === o.id,
          }),
        )
        .join('')}
      ${staffOption(c, weighed.options.length + 1)}
    </div>
    <p class="fbg-boost">${esc(boostLine(c, 'go', weighed))}</p>
    <p class="fbg-method">${esc(ui(c, 'decision.method', { n: weighed.samples }))}</p>`;
}
function tryBody(c, weighed) {
  return html`
    <div class="fbg-opts">
      ${weighed.options
        .map((o, i) =>
          optionHtml(c, {
            n: i + 1,
            id: o.id,
            name: ui(c, `opt.${o.id}`),
            note: ui(c, `note.${o.id}`, { pct: pct(c, o.p) }),
            wp: o.wp,
            tag: recTag(c, weighed, o.id),
            way: weighed.recommend === o.id,
          }),
        )
        .join('')}
      ${staffOption(c, weighed.options.length + 1)}
    </div>
    <p class="fbg-boost">${esc(boostLine(c, 'two', weighed))}</p>
    <p class="fbg-method">${esc(ui(c, 'decision.methodTry'))}</p>`;
}
// What a defensive call changes, as the engine's table has it: percentage points on a chance, or a multiplier.
const effect = (c, e) =>
  'pp' in e
    ? ui(c, `fx.${e.id}`, { pp: signed(c, e.pp) })
    : ui(c, `fx.${e.id}`, { times: c.n(e.times, Number.isInteger(e.times * 10) ? 1 : 2) });
function defenseBody(c, weighed) {
  return html`
    <div class="fbg-opts">
      ${weighed.options
        .map((o, i) =>
          optionHtml(c, {
            n: i + 1,
            id: o.id,
            name: tacticName(c, 'defense', o.id),
            note: tacticHint(c, 'defense', o.id),
            figures: o.effects.map(e => effect(c, e)).join(' · '),
            tag: weighed.current === o.id ? ui(c, 'decision.current') : '',
            way: weighed.current === o.id,
          }),
        )
        .join('')}
    </div>
    <p class="fbg-method">${esc(ui(c, 'decision.methodDefense'))}</p>`;
}
const BODY = { fourth: fourthBody, try: tryBody, defense: defenseBody };
const TITLE = {
  fourth: (c, s) => ui(c, 'decision.fourth', { dd: downDistance(c, s), spot: ballOn(c, s) }),
  try: c => ui(c, 'decision.try'),
  defense: (c, s) => ui(c, 'decision.defense', { team: c.teams[s.side].short, spot: ballOn(c, s) }),
};

/** The decision the game has stopped for. `decision` is decisions.js decisionAt's, `weighed` its options, and
 *  `situation` the snap it is about. */
export function decisionHtml(c, { decision, weighed, situation }) {
  return html`
    <section class="fbg-decision" id="fbg-calls" data-kind="${decision.kind}" aria-labelledby="fbg-dq">
      <span class="fbg-eyebrow">${esc(c.up(ui(c, 'decision.eyebrow')))}</span>
      <h2 id="fbg-dq" tabindex="-1">${esc(TITLE[decision.kind](c, situation))}</h2>
      ${BODY[decision.kind](c, weighed)}
    </section>`;
}
