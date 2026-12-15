// The Season tab: the journal (the goals, the season game by game and the decision trail), the final run's climb and
// the real team data. A finished season adds the report card. The Standings page is screens/standings.js.
import * as E from '../../engine.js';
import { tu, t, counted, formatDate, formatNumber, formatDateTime } from '../../i18n/index.js';
import { tv } from '../../narrative.js';
import { state, teamLabel, stages, data, lvl, hasScore, teamName, setData, sorts } from '../store.js';
import { sortRows, sortHead, yearRank, heightInches } from '../lists.js';
import { html, esc, btn, oppBadge, header, LOGO_WHITE, pill } from '../markup.js';
import { gameTiles, trailRows, climbModel, seasonPhases } from '../seasonModel.js';
import { withRail } from '../rail.js';
import { emptyArt, emptyPicture } from '../art.js';
import { notify } from '../toast.js';
import { $ } from '../page.js';
import { stage, render } from '../shell.js';
import { clearPreviews } from './landing.js';
import { goalsCardHtml, goalsListHtml, goalsCount } from '../views/goals.js';
import { stripHtml, trailHtml } from '../views/journal.js';
import { climbHtml, phasesHtml } from '../views/climb.js';
import { reportImageOps, REPORT_IMAGE } from '../views/reportImage.js';
import { seasonGoals } from '../../goals.js';

let dataLevel = null; // the level shown on the data page; defaults to the one being coached

// The season code, a footnote under the Bracket, and copying it.
function codeNote() {
  const c = E.seasonCode(state);
  return html`
    <p class="sn-code">
      <span class="sn-l">${tu('code.kicker')}</span>${
        c
          ? html`
            <code class="code-box" id="season-code">${esc(c)}</code>${btn(t('code.copy'), 'copy-code', 'secondary small', `data-code="${esc(c)}"`)}<span class="sn-code-what">${t('code.body')}</span>`
          : `<span class="sn-code-what">${t('code.unavailable')}</span>`
      }
    </p>`;
}
export async function copyCode(c) {
  try {
    await navigator.clipboard.writeText(c);
    notify(t('code.copied', { code: c }), { type: 'success' });
  } catch {
    const el = $('#season-code');
    if (el) {
      const r = document.createRange();
      r.selectNodeContents(el);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
    }
    notify(t('code.failed'), { type: 'info' });
  }
}
// The Journal: the goals as reward plates (a finished season's summary and report card in their place), the season
// game by game as state-coded tiles with the run's divider, and the decision trail, one row a game. A played game's
// tile and its row open the same result; pointing at either lights the other (seasonLink.js).
export function journal() {
  const rows = trailRows(state);
  return withRail(
    'season',
    header(t('nav.season'), t('journal.intro')),
    html`
      ${
        state.finished
          ? html`
            <section class="card purple">
              <span class="eyebrow">${state.champion ? tu('journal.bannerYours') : tu('journal.teaches')}</span>
              <h2>${state.champion ? t('home.champions') : t('journal.whistle')}</h2>
              <p>
                ${t('journal.summary', { coach: esc(state.coach), w: state.wins, l: state.losses, fans: formatNumber(state.fans), chem: Math.round(state.chemistry) })}
              </p>
              ${btn(t('journal.newSeason'), 'new-season', 'primary')}
              ${btn(t('journal.export'), 'export', 'secondary')}
            </section>
            ${reportCard()}`
          : goalsCardHtml(state)
      }
      <section class="card sn-games" aria-labelledby="strip-h">
        <h2 id="strip-h">${t('strip.title')}</h2>
        ${stripHtml(gameTiles(state), { runName: stages().run })}
      </section>
      <section class="card sn-trail" aria-labelledby="trail-h">
        <h2 id="trail-h">${t('journal.trail')}</h2>
        ${
          rows.length
            ? trailHtml(rows)
            : html`
              ${emptyPicture(emptyArt('season', state), 'empty-art journal-art')}
              <p>${t('journal.noGames')}</p>
              <p class="muted">${t('journal.trailEmpty')}</p>`
        }
      </section>`,
  );
}
// The Bracket: the season's phases as three plates, the run as a climb to the trophy with the qualifying gauge under
// it (views/climb.js), and the season code as a footnote.
export function bracketView() {
  const label = { regular: t('journal.regular'), ...stages() };
  return withRail(
    'bracket',
    header(t('nav.bracket')),
    html`
      ${phasesHtml(
        seasonPhases(state).map(p => ({ ...p, label: label[p.key] })),
        t('journal.path'),
      )}
      ${climbHtml(climbModel(state), { runName: stages().run })}
      ${codeNote()}`,
  );
}
// The season report card, with the working behind the grade shown so it can be questioned.
function reportCard() {
  const R = E.seasonReport(state),
    G = R.grade,
    who = id => esc(state.players.find(p => p.id === id)?.name || '—');
  const facts = [
    t('report.record', { w: R.record[0], l: R.record[1] }),
    t('report.scoring', { f: R.ppg, a: R.oppg }),
    R.bestWin && t('report.bestWin', { opp: esc(R.bestWin.opponent), h: R.bestWin.home, a: R.bestWin.away }),
    R.toughestLoss &&
      t('report.worstLoss', {
        opp: esc(R.toughestLoss.opponent),
        h: R.toughestLoss.home,
        a: R.toughestLoss.away,
      }),
    t('report.practice', { n: R.sessions, p: R.perfect }),
    R.eliminated && t('report.eliminated', { n: R.games }),
    R.forfeits && counted('report.forfeits', R.forfeits, { n: R.forfeits }),
  ].filter(Boolean);
  return html`
    <section class="card report" aria-labelledby="report-h">
      <span class="eyebrow">${tu('report.kicker')}</span>
      <h2 id="report-h">${t('report.title')}</h2>
      <div class="report-grid">
        <div class="report-grade">
          <small>${t('report.grade')}</small><strong>${esc(G.letter)}</strong><span>${G.total} / 100</span>
        </div>
        <ul class="report-parts">
          ${Object.entries(G.parts)
            .map(
              ([k, v]) =>
                html`
                  <li>
                    <span>${t(`report.parts.${k}`)}</span><b>${t('report.points', { pts: v, max: E.GRADE_POINTS[k] })}</b>
                  </li>`,
            )
            .join('')}
        </ul>
      </div>
      <p class="muted">${t('report.how')}</p>
      <h3>${t('report.awards')}</h3>
      <ul class="report-awards">
        ${
          R.awards.length
            ? R.awards
                .map(
                  a => html`
                    <li>
                      <span>${t(`report.award.${a.key}`)}</span><strong>${who(a.id)}</strong><small>${t(`report.value.${a.key}`, { v: a.value })}</small>
                    </li>`,
                )
                .join('')
            : `<li class="muted">${t('report.noAwards')}</li>`
        }
      </ul>
      <ul class="report-facts">${facts.map(x => `<li>${x}</li>`).join('')}</ul>
      <h3>${t('goals.title')}</h3>
      ${goalsListHtml(seasonGoals(state), 'report-goals')}
      ${btn(t('report.save'), 'report-save', 'secondary')}
    </section>`;
}
export async function saveReportCard() {
  try {
    const R = E.seasonReport(state),
      G = R.grade,
      font = getComputedStyle(document.body).fontFamily,
      cv = document.createElement('canvas');
    cv.width = REPORT_IMAGE.width;
    cv.height = REPORT_IMAGE.height;
    const x = cv.getContext('2d');
    x.fillStyle = '#17181c';
    x.fillRect(0, 0, cv.width, cv.height);
    try {
      await document.fonts.ready;
    } catch {}
    await new Promise(done => {
      const im = new Image();
      im.onload = () => {
        x.drawImage(im, 48, 36, 116, 87);
        done();
      };
      im.onerror = done;
      im.src = LOGO_WHITE;
    });
    // reportImageOps (views/reportImage.js) places every line; the type shrinks until it fits its width
    const ops = reportImageOps({
      kicker: t('report.kicker'),
      title: t('meta.title'),
      sub: `${t('side.coach', { name: state.coach })} · ${teamLabel()} · ${data?.season ?? ''}`,
      gradeLabel: t('report.grade'),
      letter: G.letter,
      total: `${G.total} / 100`,
      goals: goalsCount(state),
      lines: [
        t('report.record', { w: R.record[0], l: R.record[1] }),
        t('report.scoring', { f: R.ppg, a: R.oppg }),
        ...(R.bestWin
          ? [t('report.bestWin', { opp: R.bestWin.opponent, h: R.bestWin.home, a: R.bestWin.away })]
          : []),
        ...(R.toughestLoss
          ? [
              t('report.worstLoss', {
                opp: R.toughestLoss.opponent,
                h: R.toughestLoss.home,
                a: R.toughestLoss.away,
              }),
            ]
          : []),
      ],
      awardsHead: t('report.awards'),
      awards: R.awards.map(
        a =>
          `${t(`report.award.${a.key}`)}: ${state.players.find(p => p.id === a.id)?.name || ''} · ${t(`report.value.${a.key}`, { v: a.value })}`,
      ),
      footer: t('side.footerNote'),
    });
    const P = REPORT_IMAGE.panel;
    x.fillStyle = '#292b31';
    x.fillRect(P.x, P.y, P.w, P.h);
    for (const o of ops) {
      let size = o.px;
      x.fillStyle = o.color;
      do {
        x.font = `${o.weight} ${size}px ${font}`;
        size -= 2;
      } while (x.measureText(o.text).width > o.max && size > 14);
      x.fillText(o.text, o.left, o.y);
    }
    const a = document.createElement('a');
    a.href = cv.toDataURL('image/png');
    a.download = 'kangs-report-card.png';
    document.body.append(a);
    a.click();
    a.remove();
    notify(t('report.saved'), { type: 'success' });
  } catch {
    notify(t('report.failed'), { type: 'error' });
  }
}
// Game day once the season is over.
export function endscreen() {
  return html`
    ${header(state.champion ? t('ending.won') : t('ending.over'))} ${stage()}
    <section class="card ending">
      <h2>${state.champion ? t('ending.bannerTitle') : t('ending.lossTitle')}</h2>
      <p>
        ${t('ending.record', { w: state.wins, l: state.losses })} ${state.champion ? t('ending.championBody') : t('ending.lossBody')}
      </p>
      ${btn(t('ending.story'), 'journal', 'primary')}
      ${btn(t('journal.newSeason'), 'new-season', 'secondary')}
    </section>
    ${reportCard()}`;
}
export function dataView() {
  const levels = Object.entries(data.levels),
    pick = dataLevel && data.levels[dataLevel] ? dataLevel : lvl(),
    rec = lv => {
      const done = lv.games.filter(hasScore),
        left = lv.games.length - done.length;
      return done.length
        ? `${done.filter(g => g.points > g.against).length}–${done.filter(g => g.points < g.against).length}${left ? ` · ${t('data.upcomingN', { n: left })}` : ''}`
        : t('data.upcomingGames', { n: left });
    };
  return html`
    ${header(t('data.title'), t('data.intro', { season: esc(data.season) }))}
    <section class="card source-summary">
      <div>
        ${pill(tu('data.badge'), 'good')}
        <h2>${t('data.school')}</h2>
        <p>${t('data.checked', { date: formatDateTime(data.checkedAt) })}</p>
        <p>${t('data.notice')}</p>
      </div>
      ${btn(t('data.refresh'), 'refresh', 'secondary')}
    </section>
    <div class="level-tabs" role="group" aria-label="${esc(t('data.title'))}">
      ${levels.map(([k]) => btn(esc(teamName(k)), 'data-level', 'secondary small', `data-key="${k}" aria-pressed="${k === pick}"`)).join('')}
    </div>
    ${levels
      .filter(([key]) => key === pick)
      .map(
        ([key, lv]) =>
          html`
            <h2 class="section-title">${esc(teamName(key))} · ${rec(lv)}</h2>
            <div class="data-cols">
              <div>
                <div class="table-wrap">
                  <table aria-label="${esc(teamName(key))}">
                    <thead>
                      <tr>
                        ${dataHead('num', '#', 'asc')}${dataHead('name', t('data.player'), 'asc')}${dataHead('pos', t('data.position'), 'asc')}${dataHead('height', t('data.height'), 'desc')}${dataHead('year', t('data.grade'), 'desc')}
                      </tr>
                    </thead>
                    <tbody>
                      ${sortRows(lv.players, sorts.data, dataValue)
                        .map(p => {
                          // on the coached level, a name still on the roster opens that player's profile
                          const own = key === lvl() && state.players.find(x => x.originalName === p.name);
                          return html`
                            <tr>
                              <td>${p.number}${p.numberAssigned ? `<span class="muted" title="${esc(t('data.assignedTitle'))}">*</span>` : ''}</td><td>${own ? `<button class="player-link" data-action="player" data-id="${own.id}">${esc(p.name)}</button>` : esc(p.name)}</td><td>${esc(tv(p.position))}</td><td>${esc(p.height)}</td><td>${esc(tv(p.year))}</td>
                            </tr>`;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>
                <p class="footnote">
                  ${t('data.rosterNote', { season: esc(lv.rosterSeason || data.season) })}
                  ${lv.players.some(p => p.numberAssigned) ? ` ${t('data.assignedNote')}` : ''}
                </p>
              </div>
              <div>
                <details class="schedule-drawer" open>
                  <summary>
                    ${t('data.scheduleSummary', { team: esc(teamName(key)), season: esc(data.season), n: lv.games.length })}
                  </summary>
                  <div class="table-wrap">
                    <table aria-label="${esc(t('data.scheduleSummary', { team: teamName(key), season: data.season, n: lv.games.length }))}">
                      <thead>
                        <tr>
                          <th scope="col">${t('data.date')}</th><th scope="col">${t('data.time')}</th><th scope="col">${t('data.opponent')}</th><th scope="col">${t('data.type')}</th><th scope="col">${t('data.score')}</th><th scope="col">${t('data.venue')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${lv.games
                          .map(
                            g => html`
                              <tr>
                                <td>${esc(formatDate(g.date))}</td><td>${esc(g.time || '')}</td><td>${t(g.home ? 'data.vs' : 'data.at')} ${esc(g.opponent)}</td><td>${esc(tv(g.type))}</td>${hasScore(g) ? `<td class="${g.points > g.against ? 'good-text' : 'warn-text'}"><span aria-hidden="true">${g.points > g.against ? 'W' : 'L'}</span><span class="sr-only">${g.points > g.against ? t('result.win') : t('result.loss')}</span> ${g.points}–${g.against}</td>` : `<td class="muted">${t('data.upcoming')}</td>`}<td>${esc(g.venue)}</td>
                              </tr>`,
                          )
                          .join('')}
                      </tbody>
                    </table>
                  </div>
                </details>
                ${(o => html`
                  <details class="schedule-drawer">
                    <summary>
                      ${t('data.oppSummary', { team: esc(teamName(key)), real: o.filter(([, v]) => v.real).length, fiction: o.filter(([, v]) => !v.real).length })}
                    </summary>
                    ${o
                      .map(
                        ([n, v]) => html`
                          <p class="opp-roster">
                            <b>${oppBadge(n)}${esc(n)}</b> <span class="muted">${t(v.real ? 'data.oppReal' : 'data.oppFictional')}</span><br>${v.players.map(x => `#${x.number} ${esc(x.name)}`).join(' · ')}
                          </p>`,
                      )
                      .join('')}
                  </details>`)(Object.entries(lv.opponents || {}))}
                <p class="footnote">
                  <a href="${esc(lv.source)}" target="_blank" rel="noreferrer">${t('data.openPage', { team: esc(teamName(key)) })}<span class="sr-only"> (${t('a11y.newTab')})</span></a>
                </p>
              </div>
            </div>`,
      )
      .join('')}`;
}
// The real roster table's sortable columns (the sort is kept in the store, shared by the three levels).
const dataHead = (key, label, first) => sortHead('data', sorts.data, key, label, { first });
function dataValue(p, k) {
  if (k === 'num') return p.number;
  if (k === 'name') return p.name;
  if (k === 'pos') return tv(p.position);
  if (k === 'height') return heightInches(p.height);
  return yearRank(p.year);
}
export function pickDataLevel(key) {
  dataLevel = key;
  render();
}
// "Check for updates": loads the published data again, bypassing the cache.
export async function refresh() {
  try {
    const next = await fetch(`${import.meta.env.BASE_URL}data/kangs.json?t=${Date.now()}`, {
      cache: 'no-store',
    }).then(r => {
      if (!r.ok) throw Error();
      return r.json();
    });
    if (!next.levels?.varsity?.players?.length) throw Error();
    setData(next);
    clearPreviews();
    render();
    notify(t('notify.checked', { date: formatDateTime(data.checkedAt) }), {
      type: 'success',
      title: t('toast.dataChecked'),
    });
  } catch {
    notify(t('notify.snapshotFailed'), { type: 'error', title: t('toast.snapshotTitle') });
  }
}
