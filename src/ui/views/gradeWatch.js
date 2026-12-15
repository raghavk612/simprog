// The grade watch and the forfeit, as models and markup only: no DOM, so node's tests build them, and css/grades.css
// draws them. The watch is the early warning where the coach plans the week (Overview and Prep): which players are near
// the 2.0 GPA line, when fewer than five could play at this pace, and what to do about it (engine.js gradeWatch and
// shortRoster). The forfeit is Game day's plate when fewer than five can play, and the result dialog's recap of a game
// that was forfeited.
import * as E from '../../engine.js';
import { t, counted, formatNumber, localeTag } from '../../i18n/index.js';
import { esc, html } from '../html.js';

const NAMES_SHOWN = 4; // the players listed on the plate, nearest the line first
const GPA_PLACES = 2;
const gpaText = v =>
  Number(v).toLocaleString(localeTag(), {
    minimumFractionDigits: GPA_PLACES,
    maximumFractionDigits: GPA_PLACES,
  });
const count = (key, n, more) => counted(key, n, { n: formatNumber(n), ...more });
const STUDY_GAIN = gpaText(E.plans.study.gpa);

// Who is out and why, as one phrase: "8 under 2.0 GPA · 1 injured". `out` has gpa, injured and tired counts.
export function outList(out) {
  return [
    out.gpa ? count('grades.outGpa', out.gpa) : '',
    out.injured ? count('grades.outInjured', out.injured) : '',
    out.tired ? count('grades.outTired', out.tired) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

// ---- The watch ----

// What the plate says, or null when there is nothing to warn about (and never during a game or once the season is
// over): { tone, title, lines, players }.
//   tone     'short' (fewer than five can play this week), 'danger' (a forfeit within the watch) or 'watch'
//   title    the warning in plain words; lines: why, then what to do
//   players  up to NAMES_SHOWN of { name, gpa, left }: `left` is the games he can still play at this pace (0: none)
export function gradeWatchModel(s) {
  if (!s || s.finished || s.match) return null;
  const short = E.shortRoster(s),
    w = E.gradeWatch(s),
    study = t('grades.doStudy', { gain: STUDY_GAIN }),
    row = r => ({ name: r.name, gpa: gpaText(r.gpa), left: Number.isFinite(r.misses) ? r.misses : null }),
    players = [...w.out, ...w.near].slice(0, NAMES_SHOWN).map(row);
  if (short)
    return {
      tone: 'short',
      title: count('grades.short', short.eligible),
      lines: [
        `${t('grades.shortWhy')} ${t('grades.outNow', { list: outList(short) })}`,
        [short.gpa ? study : '', short.injured || short.tired ? t('grades.doRecover') : '']
          .filter(Boolean)
          .join(' '),
      ],
      players: short.gpa ? players : [],
    };
  if (!w.level) return null;
  if (w.level === 'forfeit' || w.level === 'danger') {
    const n = w.near.length + w.out.length;
    return {
      tone: 'danger',
      title: count('grades.nearForfeit', n),
      lines: [
        w.forfeitIn
          ? count('grades.pace', w.forfeitIn, { able: formatNumber(w.able) })
          : t('grades.paceNow', { able: formatNumber(w.able) }),
        study,
      ],
      players,
    };
  }
  return {
    tone: 'watch',
    title: w.near.length ? count('grades.near', w.near.length) : count('grades.under', w.out.length),
    lines: [t('grades.watchWhy'), study],
    players,
  };
}

const playerHtml = p => html`
  <li class="gw-p${p.left === 0 ? ' out' : ''}">
    <b>${esc(p.name)}</b><span class="gw-gpa">${p.gpa}</span>
    <small>${p.left === 0 ? t('grades.cannotPlay') : p.left === null ? '' : count('grades.left', p.left)}</small>
  </li>`;

// The plate. `to` is a page its button opens ('practice' on Overview; none on Prep, which is that page).
export function gradeWatchHtml(s, { to = null } = {}) {
  const m = gradeWatchModel(s);
  if (!m) return '';
  return html`
    <section class="gw gw-${m.tone}" role="group" aria-labelledby="gw-h">
      <div class="gw-in">
        <span class="gw-tag">${t('grades.title')}</span>
        <h2 id="gw-h" class="gw-h">${esc(m.title)}</h2>
        ${m.lines
          .filter(Boolean)
          .map((line, i) => `<p class="${i ? 'gw-do' : 'gw-why'}">${esc(line)}</p>`)
          .join('')}
        ${m.players.length ? `<ul class="gw-list">${m.players.map(playerHtml).join('')}</ul>` : ''}
        ${to ? `<button class="secondary small gw-go" data-view="${to}">${t('grades.toPrep')}</button>` : ''}
      </div>
    </section>`;
}

// ---- The forfeit ----

// Game day when fewer than five can play: what a forfeit is, who is out, and what the prep days left could still do.
// Empty when a five can start.
export function forfeitPlateHtml(s) {
  const short = E.shortRoster(s);
  if (!short || s.finished || s.match) return '';
  const days = s.actions > 0 ? count('game.forfeitPrep', s.actions) : '';
  return html`
    <section class="gw gw-short" role="group" aria-labelledby="ff-h">
      <div class="gw-in">
        <span class="gw-tag">${t('result.forfeit')}</span>
        <h2 id="ff-h" class="gw-h">${esc(count('grades.short', short.eligible))}</h2>
        <p class="gw-why">${esc(`${t('grades.shortWhy')} ${t('grades.outNow', { list: outList(short) })}`)}</p>
        <p class="gw-do">${esc([t('game.forfeitWhy'), days].filter(Boolean).join(' '))}</p>
      </div>
    </section>`;
}

// The result dialog's body for a forfeited game: the reason in words, who was out, what the forfeit cost and did not
// cost, and what to do before the next game. `r` is the result; a result that is no forfeit gives nothing.
export function forfeitRecapHtml(r) {
  const f = r?.forfeit;
  if (!f) return '';
  const of = f.eligible + f.gpa + f.injured + f.tired,
    facts = [
      [t('grades.fact.could'), `${formatNumber(f.eligible)}/${formatNumber(of)}`],
      [t('grades.fact.need'), formatNumber(E.MIN_PLAYERS)],
      [t('grades.fact.score'), `${formatNumber(r.home)}–${formatNumber(r.away)}`],
    ];
  return html`
    <section class="gw gw-short fr" aria-labelledby="fr-h">
      <div class="gw-in">
        <span class="gw-tag">${t('result.forfeit')}</span>
        <h3 id="fr-h" class="gw-h">${esc(t('result.forfeitTitle'))}</h3>
        <p class="gw-why">${esc(t('result.forfeitWhy', { n: formatNumber(f.eligible), of: formatNumber(of), need: formatNumber(E.MIN_PLAYERS), opp: r.opponent }))}</p>
        <dl class="fr-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        <p class="gw-why">${esc(t('grades.outNow', { list: outList(f) }))} ${esc(t('result.forfeitFree'))}</p>
        <p class="gw-do">${esc(
          [
            f.gpa ? t('grades.doStudy', { gain: STUDY_GAIN }) : '',
            f.injured || f.tired ? t('grades.doRecover') : '',
          ]
            .filter(Boolean)
            .join(' '),
        )}</p>
      </div>
    </section>`;
}
