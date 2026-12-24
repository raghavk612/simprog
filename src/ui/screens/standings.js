// Season tab: the Standings page (views/standings.js builds it, css/standings.css draws it) and its two motions, each
// played once: the leaders' figures count up when the page appears, and the League table's rows move from last week's
// order to this week's the first time a new table is shown. Neither under reduced motion; any input ends both.
import { t } from '../../i18n/index.js';
import { state, teamLabel, estSrc } from '../store.js';
import { html, header, LOGO_WHITE } from '../markup.js';
import { withRail } from '../rail.js';
import { avatar } from '../avatar.js';
import { app } from '../page.js';
import { MOTION_MS, afterMotion, endOnInput, flip, reducedMotion, tween } from '../uiMotion.js';
import {
  leagueModel,
  leadersModel,
  trophyModel,
  leagueTableHtml,
  leadersHtml,
  trophyCaseHtml,
  reorderFrom,
  perGame,
} from '../views/standings.js';
import { otherSport } from '../../sports/screens.js';
import { sportLeadersModel, sportLeadersHtml } from '../views/sportStats.js';

const PORTRAIT_PX = 64; // a leader's portrait, as drawn (the stylesheet sizes its frame)
const SEEN_KEY = 'kangs-standings-seen'; // localStorage: the table shown last (leagueModel's key)

let table = null; // the League table as drawn last
let onPage = false; // whether Standings was the page drawn last, so a redraw of it plays nothing

export function standingsView() {
  const ctx = {
    avatar: p => avatar(p, PORTRAIT_PX),
    kangsLogo: LOGO_WHITE,
    team: teamLabel(),
    estSrc: estSrc(),
  };
  table = leagueModel(state);
  const sport = otherSport(state); // another sport's leaders are its own stat columns (views/sportStats.js)
  return withRail(
    'standings',
    header(t('nav.standings')),
    html`
      <div class="lg-box">
        <div class="lg-page">
          ${leagueTableHtml(table, ctx)}
          ${sport ? sportLeadersHtml(sportLeadersModel(state, sport), ctx) : leadersHtml(leadersModel(state), ctx)}
          ${trophyCaseHtml(trophyModel(state))}
        </div>
      </div>`,
  );
}

// The table shown last, kept across visits and reloads so a new table's reorder plays once. A browser that keeps
// nothing (private mode) forgets it, and the reorder then plays on each first visit after a reload.
function seenKey() {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}
function remember(key) {
  try {
    localStorage.setItem(SEEN_KEY, key);
  } catch {
    // nothing to keep it in: the table is still the page's, only the reorder may play again
  }
}

// The rows start where they stood last week and move to their places (FLIP: each row's old box is the box of the row
// now in its old place), after the screen change has shown the page.
function reorderRows() {
  if (!table) return;
  const from = reorderFrom(table, seenKey());
  remember(table.key);
  if (!from) return;
  const rows = [...app.querySelectorAll('.lg-row')],
    boxes = rows.map(row => row.getBoundingClientRect()),
    placeWas = new Map(from.map((name, i) => [name, i]));
  flip(rows, row => boxes[placeWas.get(row.dataset.team)] ?? null, { delay: MOTION_MS.screen });
}

// The leaders' figures count from zero to their value, once the screen change has shown the page. An input at any
// moment, in the wait or in the count, shows the values at once and for good: `over` says so to both, since an input
// that lands as the wait runs out would otherwise find the count just starting. A screen reader has its own copy of
// each figure (the view's sr-only text), so it never hears a number on its way up.
function countLeaders() {
  const figures = [...app.querySelectorAll('.ld-val[data-count]')];
  if (!figures.length || reducedMotion()) return;
  const show = p => {
    for (const el of figures) if (el.isConnected) el.textContent = perGame(Number(el.dataset.count) * p);
  };
  let over = false;
  show(0);
  const counted = endOnInput(() => {
    over = true;
    show(1);
  });
  afterMotion(MOTION_MS.screen, () => {
    if (over) return;
    tween(MOTION_MS.feedback, p => {
      if (over) return;
      show(p);
      if (p === 1) counted();
    });
  });
}

// shell.js render() calls this after every draw, with whether Standings is the page: its motions play when the page
// appears, never on a redraw of it.
export function standingsArrives(isPage) {
  const arrived = isPage && !onPage;
  onPage = isPage;
  if (!arrived) return;
  reorderRows();
  countLeaders();
}
