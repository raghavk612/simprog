// The grade watch and the forfeit, as models and markup only: no DOM, so node's tests build them, and css/grades.css
// draws them. The watch is the early warning where the coach plans the week (Overview and Prep): which players are near
// the 2.0 GPA line, when fewer than five could play at this pace, and what to do about it (engine.js gradeWatch and
// shortRoster). The forfeit is Game day's plate when fewer than five can play, and the result dialog's recap of a game
// that was forfeited.
import * as E from '../../engine.js';
import { t, counted, formatNumber, localeTag } from '../../i18n/index.js';
import { esc, html } from '../html.js';
import { otherSport } from '../../sports/screens.js';

const NAMES_SHOWN = 4; // the players listed on the plate, nearest the line first
const GPA_PLACES = 2;
const gpaText = v =>
  Number(v).toLocaleString(localeTag(), {
    minimumFractionDigits: GPA_PLACES,
    maximumFractionDigits: GPA_PLACES,
  });
const count = (key, n, more) => counted(key, n, { n: formatNumber(n), ...more });
// Basketball's lines say "five"; another sport's say its own minimum (E.startMin: football's eleven, soccer's seven).
const ownMin = s => E.startMin(s) !== E.MIN_PLAYERS;
const shortWhy = s =>
  ownMin(s) ? t('sportScreens.shortWhy', { need: formatNumber(E.startMin(s)) }) : t('grades.shortWhy');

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
// What brings players back, for who is out: Study hall for grades, Recovery for the hurt and the worn out. Worded in
// the language of the moment (the study gain is a number in the reader's format).
const remedy = out =>
  [
    out.gpa ? t('grades.doStudy', { gain: gpaText(E.plans.study.gpa) }) : '',
    out.injured || out.tired ? t('grades.doRecover') : '',
  ]
    .filter(Boolean)
    .join(' ');

// ---- The model: one for Overview's plate, Prep's and Game day's, so the three always say the same ----

// What the plate says, or null when there is nothing to warn about (and never during a game or once the season is
// over): { tone, title, why, advice, players, canPrep }.
//   tone     'short' (fewer than five can play this week), 'danger' (a forfeit within the watch) or 'watch'
//   title    the warning in plain words; why: the reason; advice: what to do
//   players  up to NAMES_SHOWN of { name, gpa, left }: `left` is the games he can still play at this pace (0: none)
//   canPrep  a prep day is left this week, so Prep can still change it. With none left a short roster's advice says
//            so (this game can only be forfeited; what to play first next week) and no plate offers Prep.
export function gradeWatchModel(s) {
  if (!s || s.finished || s.match) return null;
  const short = E.shortRoster(s),
    w = E.gradeWatch(s),
    canPrep = s.actions > 0,
    study = remedy({ gpa: 1 }),
    row = r => ({ name: r.name, gpa: gpaText(r.gpa), left: Number.isFinite(r.misses) ? r.misses : null }),
    players = [...w.out, ...w.near].slice(0, NAMES_SHOWN).map(row);
  if (short)
    return {
      tone: 'short',
      title: count('grades.short', short.eligible),
      why: `${shortWhy(s)} ${t('grades.outNow', { list: outList(short) })}`,
      advice: canPrep ? `${remedy(short)} ${count('game.forfeitPrep', s.actions)}` : t('grades.noDays'),
      players: short.gpa ? players : [],
      canPrep,
    };
  if (!w.level) return null;
  // (fewer than five academically able this week is a short roster, above: here the forfeit is at least a game away)
  if (w.level === 'danger')
    return {
      tone: 'danger',
      title: count('grades.nearForfeit', w.near.length + w.out.length),
      why: ownMin(s)
        ? count('sportScreens.pace', w.forfeitIn, {
            able: formatNumber(w.able),
            need: formatNumber(E.startMin(s)),
          })
        : count('grades.pace', w.forfeitIn, { able: formatNumber(w.able) }),
      advice: study,
      players,
      canPrep,
    };
  return {
    tone: 'watch',
    title: w.near.length ? count('grades.near', w.near.length) : count('grades.under', w.out.length),
    // basketball's line names its drills; another sport's sessions are run without one (src/sports/screens.js)
    why: t(otherSport(s) ? 'sportScreens.watchWhy' : 'grades.watchWhy'),
    advice: study,
    players,
    canPrep,
  };
}

// ---- The markup ----

const playerHtml = p => html`
  <li class="gw-p${p.left === 0 ? ' out' : ''}">
    <b>${esc(p.name)}</b><span class="gw-gpa">${p.gpa}</span>
    <small>${p.left === 0 ? t('grades.cannotPlay') : p.left === null ? '' : count('grades.left', p.left)}</small>
  </li>`;
// A model as a plate: `id` names its heading, `tag` is the plate's label, `more` a line after the advice, and `to` a
// page its button opens (only while a prep day is left).
const plateHtml = (m, { id, tag, more = '', to = null }) => html`
  <section class="gw gw-${m.tone}" role="group" aria-labelledby="${id}">
    <div class="gw-in">
      <span class="gw-tag">${esc(tag)}</span>
      <h2 id="${id}" class="gw-h">${esc(m.title)}</h2>
      <p class="gw-why">${esc(m.why)}</p>
      <p class="gw-do">${esc(m.advice)}</p>
      ${more ? `<p class="gw-why">${esc(more)}</p>` : ''}
      ${m.players.length ? `<ul class="gw-list">${m.players.map(playerHtml).join('')}</ul>` : ''}
      ${to && m.canPrep ? `<button class="secondary small gw-go" data-view="${to}">${t('grades.toPrep')}</button>` : ''}
    </div>
  </section>`;

// The grade watch, on Overview and Prep. `to` is the page its button opens ('practice' on Overview; none on Prep,
// which is that page).
export function gradeWatchHtml(s, { to = null } = {}) {
  const m = gradeWatchModel(s);
  return m ? plateHtml(m, { id: 'gw-h', tag: t('grades.title'), to }) : '';
}

// Game day when fewer than five can play: the same plate, with what a forfeit records. Empty when a five can start.
export function forfeitPlateHtml(s) {
  const m = gradeWatchModel(s);
  return m?.tone === 'short'
    ? plateHtml({ ...m, players: [] }, { id: 'ff-h', tag: t('result.forfeit'), more: t('game.forfeitWhy') })
    : '';
}

// The result dialog's body for a forfeited game, under its score and "Final · Forfeit": why in one sentence, who was
// out and what the forfeit did not cost, and what to do before the next game. Each fact once. `r` is the result; a
// result that is no forfeit gives nothing.
export function forfeitRecapHtml(r) {
  const f = r?.forfeit;
  if (!f) return '';
  const why = t('result.forfeitWhy', {
    n: formatNumber(f.eligible),
    of: formatNumber(E.forfeitRoster(f)),
    need: formatNumber(f.need ?? E.MIN_PLAYERS), // another sport's record carries its own minimum
    opp: r.opponent,
  });
  return html`
    <section class="gw gw-short" aria-label="${esc(t('result.forfeit'))}">
      <div class="gw-in">
        <p class="gw-why">${esc(why)}</p>
        <p class="gw-why">${esc(t('grades.outNow', { list: outList(f) }))} ${esc(t('result.forfeitFree'))}</p>
        <p class="gw-do">${esc(remedy(f))}</p>
      </div>
    </section>`;
}
