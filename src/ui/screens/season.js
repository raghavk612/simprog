// The Season tab: the journal (the goals, the season game by game and the decision trail), the final run's climb and
// the real team data. A finished season adds the report card. The Standings page is screens/standings.js.
import * as E from '../../engine.js';
import { tu, t, counted, formatNumber, formatDateTime } from '../../i18n/index.js';
import { state, teamLabel, stages, data, lvl, teamName, setData, sorts } from '../store.js';
import { perSeason } from '../screenState.js';
import { html, esc, btn, header, LOGO_WHITE } from '../markup.js';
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
import { dataHtml } from '../views/data.js';
import { reportImageOps, REPORT_IMAGE } from '../views/reportImage.js';
import { seasonGoals } from '../../goals.js';
import { otherSport, awardsOf, awardFigure, nameKey, pointsTable, tableKey } from '../../sports/screens.js';
import { perGame } from '../views/standings.js';
import { sportById } from '../../sports/index.js';
import { pageSport } from '../../sports/saves.js';
import { recordParams } from '../record.js';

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
                ${t('journal.summary', { coach: esc(state.coach), ...recordParams(state), fans: formatNumber(state.fans), chem: Math.round(state.chemistry) })}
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
            ? trailHtml(rows, state)
            : html`
              ${otherSport(state)?.art?.emptyJournal ?? emptyPicture(emptyArt('season', state), 'empty-art journal-art')}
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
// The report card's figures and words for the season's sport. Basketball's are the engine's (E.seasonReport) and its
// own lines; another sport's report is its season layer's (ties counted), its awards and their names are its own
// (src/sports/screens.js), and its lines say its own minimum and that its sessions had no drills.
function reportOf(s) {
  const sport = otherSport(s),
    R = sport?.reportCard ? sport.reportCard(s) : E.seasonReport(s),
    need = E.startMin(s);
  return {
    R: { ...R, awards: awardsOf(s) },
    record: sport
      ? t(tableKey(sport, 'reportRecord', 'sportScreens.reportRecord'), {
          w: R.record[0],
          l: R.record[1],
          t: R.ties ?? 0,
        })
      : t('report.record', { w: R.record[0], l: R.record[1] }),
    // goals a match are always written with their decimal ("2.0–1.2"), as every average of soccer's is; points as they were
    // (another sport's in the reader's number format; basketball's as they always were)
    scoring: Object.fromEntries(
      [
        ['f', R.ppg],
        ['a', R.oppg],
      ].map(([key, v]) => [key, pointsTable(s) ? perGame(v) : sport ? awardFigure(v) : v]),
    ),
    practice: sport
      ? t('sportScreens.reportPractice', { n: R.sessions })
      : t('report.practice', { n: R.sessions, p: R.perfect }),
    forfeits:
      R.forfeits &&
      (sport
        ? counted('sportScreens.reportForfeits', R.forfeits, { n: R.forfeits, need })
        : counted('report.forfeits', R.forfeits, { n: R.forfeits })),
    award: key => t(sport ? nameKey(sport, 'award', key) : `report.award.${key}`),
    // another sport's figure in the reader's number format ("8,1"); basketball's lines are as they were
    awardValue: (key, v) =>
      t(sport ? nameKey(sport, 'awardValue', key) : `report.value.${key}`, { v: sport ? awardFigure(v) : v }),
  };
}
// The season report card, with the working behind the grade shown so it can be questioned.
function reportCard() {
  const words = reportOf(state),
    R = words.R,
    G = R.grade,
    who = id => esc(state.players.find(p => p.id === id)?.name || '—');
  const facts = [
    words.record,
    t('report.scoring', words.scoring),
    R.bestWin && t('report.bestWin', { opp: esc(R.bestWin.opponent), h: R.bestWin.home, a: R.bestWin.away }),
    R.toughestLoss &&
      t('report.worstLoss', {
        opp: esc(R.toughestLoss.opponent),
        h: R.toughestLoss.home,
        a: R.toughestLoss.away,
      }),
    words.practice,
    R.eliminated && t('report.eliminated', { n: R.games }),
    words.forfeits,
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
                      <span>${words.award(a.key)}</span><strong>${who(a.id)}</strong><small>${words.awardValue(a.key, a.value)}</small>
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
    const words = reportOf(state),
      R = words.R,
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
        words.record,
        t('report.scoring', words.scoring),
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
          `${words.award(a.key)}: ${state.players.find(p => p.id === a.id)?.name || ''} · ${words.awardValue(a.key, a.value)}`,
      ),
      footer: t(otherSport(state)?.realData?.footer ?? 'side.footerNote'),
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
        ${t('ending.record', recordParams(state))} ${state.champion ? t('ending.championBody') : t('ending.lossBody')}
      </p>
      ${btn(t('ending.story'), 'journal', 'primary')}
      ${btn(t('journal.newSeason'), 'new-season', 'secondary')}
    </section>
    ${reportCard()}`;
}
// The Real Kangs data page (views/data.js): the hero plate is the coached team's, the tabs open any of the three.
export function dataView() {
  // the team last picked this season (screenState.js), else the one being coached
  const pick = perSeason.dataLevel && data.levels[perSeason.dataLevel] ? perSeason.dataLevel : lvl();
  return html`
    ${header(t('data.title'), t(otherSport(state)?.realData?.intro ?? (otherSport(state) ? 'data.sportIntro' : 'data.intro'), { season: esc(data.season) }))}
    ${dataHtml({
      data,
      today: new Date(), // the local date: a game dated before it is past, whatever the snapshot has published
      pick,
      coached: lvl(),
      kangsLogo: LOGO_WHITE,
      sort: sorts.data,
      teamName,
      // a name still on the coached roster opens that player's profile
      ownId: name => state.players.find(p => p.originalName === name)?.id ?? null,
      sport: otherSport(state), // soccer's records read W–D–L and a level game is a draw
    })}`;
}
export function pickDataLevel(key) {
  perSeason.dataLevel = key;
  render();
}
// "Check for updates": loads the published data again, bypassing the cache.
export async function refresh() {
  try {
    // the file of the sport being played (basketball's is data/kangs.json, as it has always been)
    const sport = sportById(pageSport()),
      next = await fetch(`${import.meta.env.BASE_URL}${sport.dataUrl}?t=${Date.now()}`, {
        cache: 'no-store',
      }).then(r => {
        if (!r.ok) throw Error();
        return r.json();
      });
    // basketball's snapshot has its varsity roster; another sport's has a schedule (its players are generated)
    const whole =
      sport.id === 'basketball'
        ? next.levels?.varsity?.players?.length
        : Object.values(next.levels ?? {}).some(team => team?.games?.length);
    if (!whole) throw Error();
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
