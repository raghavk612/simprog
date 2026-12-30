// A section's hub (Team, Season or Shop: the routes in nav.js HUBS), as a model and markup only: no DOM, so node's
// tests build it. A header, then one drawn panel per page of the section, each one button with one line: a live fact
// where the game has one, a plain label otherwise. During a break the Shop's next page to visit carries the gold badge;
// the hub's purple way forward is the docked one in its header (nav.js dockedGo), never a panel.
import * as E from '../../engine.js';
import { t, formatNumber, localeTag } from '../../i18n/index.js';
import { BASIC_MOVES, SKILL_TREE, unlockedMoves } from '../../skills.js';
import { standingsRank } from '../../recap.js';
import { NAV, HUBS } from '../nav.js';
import { esc, html } from '../html.js';
import { panelHtml } from './panel.js';
import { shownPages } from '../../sports/screens.js';
import { sportArt } from './sportArt.js';
import { sportSkillsLine } from '../../sportSkillsView.js';

const HOME = 'hub';
const MOVES = BASIC_MOVES.length + Object.values(SKILL_TREE).flat().length; // every move there is to know

// A page's drawing (drawings `pages.<key>`): its route's name, except where the drawing was named for what the page
// shows.
const ART = {
  home: 'overview',
  practice: 'prep',
  game: 'gameday',
  season: 'journal',
  recruit: 'tryouts',
  locker: 'jerseys',
  lockers: 'locker',
};
export const pageArt = view => ART[view] ?? view;

// Which of a language's ordinal forms a place takes (hub.line.place.<form>): "1st", "2nd", "3rd", "4th".
export const ordinalKey = n => new Intl.PluralRules(localeTag(), { type: 'ordinal' }).select(n);

// ---- The lines ----

const players = s =>
  t('hub.line.roster', { n: formatNumber(s.players.length), max: formatNumber(E.rosterMax(s)) });
// (a sport with its own tree counts its skills: sportSkillsView.js)
const moves = s =>
  sportSkillsLine(s) ??
  t('skills.progressN', { n: formatNumber(unlockedMoves(s).length), total: formatNumber(MOVES) });
// The Kangs' place in the table, by the table's own name and as the Standings page ranks it; a save with no table gets
// that name alone.
function place(s) {
  const { rank } = standingsRank(s);
  return rank == null
    ? t('journal.table')
    : t(`hub.line.place.${ordinalKey(rank)}`, { n: formatNumber(rank), table: t('journal.table') });
}
const LIVE = { roster: players, skills: moves, standings: place };

// The first Shop page the break has not shown yet, in the break's order; null outside a break or once all were opened.
const breakNext = (s, group, visited) =>
  group === 'shop' && E.breakDue(s)
    ? (shownPages(s, NAV.shop).find(v => !visited.includes(v)) ?? null)
    : null;

// A hub's pages, in the section's order: { view, line, next }. `visited` is the Shop pages opened during this break,
// which only the screen knows. A group with no hub (This week, or an unknown one) has none. The lines are text, not
// markup: panelHtml escapes them.
export function hubPages(s, group, { visited = [] } = {}) {
  if (!Object.hasOwn(HUBS, group)) return [];
  const next = breakNext(s, group, visited);
  // the section's pages, without the ones the save's sport does not have (src/sports/screens.js: basketball has all)
  return shownPages(s, NAV[group]).map(view => ({
    view,
    line: LIVE[view] ? LIVE[view](s) : t(`hub.line.${view}`),
    next: view === next,
  }));
}

// ---- The markup ----

// A hub. ctx is what the screen knows and a view can't: `visited` (for hubPages), `way` (the docked way forward, as
// the markup the screen builds, or none), and `icons` (markup: the section's disc icon under its group, and `home` for
// the Home button). The title is the page's heading and takes focus after a page change; its section colours it. The
// Home button and the title sit in .sh-own, which the phone layout hides: there the shell's header has both. The way
// forward is outside it and stays.
export function sectionHubHtml(s, group, ctx = {}) {
  const pages = hubPages(s, group, { visited: ctx.visited });
  if (!pages.length) return '';
  const panels = pages.map(p =>
    panelHtml({
      group,
      art: ['pages', pageArt(p.view)],
      picture: sportArt(s, 'pages', pageArt(p.view)), // another sport's: none where the drawing is basketball's
      title: t(`nav.${p.view}`),
      line: p.line,
      icon: ctx.icons?.[group] ?? '',
      badge: p.next ? t('flow.next') : '',
      view: p.view,
    }),
  );
  return html`
    <div class="sh sh-${group}" data-group="${group}">
      <header class="sh-head">
        <div class="sh-own">
          <button class="g-back sh-home" data-view="${HOME}">${ctx.icons?.home ?? ''}<span>${t('nav.hub')}</span></button>
          <h1 class="sh-title" tabindex="-1">${t(`nav.${HUBS[group]}`)}</h1>
        </div>
        ${ctx.way ?? ''}
      </header>
      <div class="sh-pages" style="--sh-n:${pages.length}">${panels.join('')}</div>
    </div>`;
}
