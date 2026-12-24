// The routes and their levels (Home, a section hub, a page), where a tab, a panel and going back lead, and where the way
// forward is docked. No DOM here, so tests import it.
// Every screen is its own route, so the tutorial and the judge demo can jump straight to one.
import * as E from '../engine.js';
import { t, formatNumber } from '../i18n/index.js';
import { otherSport, shownPages } from '../sports/screens.js';

// The pages' route names, grouped by section, all open at any time. The Shop holds everything that spends tokens; the
// three breaks (preseason, midseason, playoffs) walk through it in this order, but it never closes. `home` is the
// Overview page; Home itself is `hub`. `lockers` is the Locker room, and the Shop's `locker` is the Jerseys page.
export const NAV = {
  week: ['home', 'practice', 'game'],
  team: ['roster', 'lockers'],
  season: ['season', 'bracket', 'standings', 'data'],
  shop: ['recruit', 'staff', 'skills', 'gear', 'locker'],
};
// A section's hub: the screen of panels that opens its pages. This week has none: it opens on the week's current step.
export const HUBS = { team: 'hubTeam', season: 'hubSeason', shop: 'hubShop' };
const HOME = 'hub';
// Every route: Home, the hubs, then the pages.
export const ROUTES = [HOME, ...Object.values(HUBS), ...Object.values(NAV).flat()];
// The section a page or a hub belongs to. Home and anything unknown count as This week.
export const navGroup = v => Object.keys(NAV).find(g => NAV[g].includes(v) || HUBS[g] === v) || 'week';
// One level up, where the back control and the browser's back go: a Team, Season or Shop page to its hub, a hub or a
// week page to Home. Home and the title screen have nothing above them.
export function parentOf(v) {
  if (v === HOME || v === 'landing') return null;
  const hub = HUBS[navGroup(v)];
  return hub && hub !== v ? hub : HOME;
}
// The week page that holds the week's current step: Prep or Game day when the next step is there, else Overview.
export function weekPage(s) {
  const v = E.nextStep(s).view;
  return v === 'practice' || v === 'game' ? v : 'home';
}
// What a section's tab opens: its hub, or for This week the week's current step.
export const tabTarget = (s, g) => (g === 'week' ? weekPage(s) : HUBS[g]);
// Home's panel that holds the next step, and the page it opens. A step with a page of its own (Prep, Game day, the
// Roster, Tryouts for a break, the Journal) is on that page's section. The press room and the inbox are dialogs, which
// a panel never opens by itself: they are on This week, opening Overview, whose purple button opens them.
export function nextPanel(s) {
  const view = E.nextStep(s).view || 'home';
  return { group: navGroup(view), view };
}
// The next step's name in the locales (flow.now.<key>): a break goes by its own id, and scouting is part of planning
// practice. `n` is the engine's nextStep.
export const nextStepKey = n => n.break || (n.id === 'scout' ? 'practice' : n.id);
// The next step in words ("Get five players ready to play."), Home's and Overview's line. `params` are the line's own
// ({ opp }). Basketball's are flow.now.<key>; another sport's short roster names its own minimum (E.startMin:
// football's eleven, soccer's seven), as its grade watch does.
export const nowText = (s, n, params = {}) =>
  nextStepKey(n) === 'short' && otherSport(s)
    ? t('sportScreens.nowShort', { need: formatNumber(E.startMin(s)) })
    : t(`flow.now.${nextStepKey(n)}`, params);
// Where the way forward's words are in the locales: the week's next step, opening a break, and ending one. Every label
// the docked button can carry is under one of these (nextStepLabel, dockedWay), so a check of the longest label reads
// them from here (scripts/e2e/staff.mjs).
export const WAY_LABELS = { step: 'nudge.btn', open: 'flow.btn', done: 'flow.done' };
// What the way forward says: "Open preseason", "Plan practice", "Go to game day".
export function nextStepLabel(s) {
  const n = E.nextStep(s);
  return n.break ? t(`${WAY_LABELS.open}.${n.break}`) : t(`${WAY_LABELS.step}.${nextStepKey(n)}`);
}
// The tabs at the top of a page: This week's three pages. The other sections have their hub instead.
export const subTabs = v => (NAV.week.includes(v) ? NAV.week : []);
// A tab carries a numeral ("01 Overview") only where the order is real: the week's three steps, and the Shop, which the
// breaks walk through in order. The Season pages have no order, so they have none.
const NUMBERED = ['week', 'shop'];
export function tabNumber(v) {
  const g = Object.keys(NAV).find(k => NAV[k].includes(v));
  return NUMBERED.includes(g) ? String(NAV[g].indexOf(v) + 1).padStart(2, '0') : '';
}
// The foot of a Shop page during a break: the next Shop page, or (on the last one) ending the break. Nothing otherwise,
// and nothing on the Shop hub, where the next page to visit carries a badge instead.
export function breakFoot(s, v) {
  const pause = E.breakDue(s),
    shop = shownPages(s, NAV.shop); // without the pages the save's sport does not have (src/sports/screens.js)
  if (!pause || !shop.includes(v)) return null;
  return { pause, next: shop[shop.indexOf(v) + 1] || null };
}
// The docked way forward (the end of the header on a laptop, the bottom of a phone), on every screen that has none of
// its own: ending the break ('break') on a Shop page and the Shop hub during a break; elsewhere the week's next step
// ('next'). null where the screen carries its own: This week's pages (Overview's next-step bar, Prep's Run the week,
// Game day's Tip off), Home (the panel holding the step), and the Roster while the lineup has a problem ("Pick my best
// five"). It never offers the page it is on.
export function dockedGo(s, v) {
  const g = navGroup(v);
  if (g === 'week') return null;
  if (g === 'shop' && E.breakDue(s)) return 'break';
  if (v === 'roster' && E.lineupIssues(s).length) return null;
  return E.nextStep(s).view === v ? null : 'next';
}
// The docked way forward as a button's parts: what it says, and the action it runs or the page it opens. Ending the break
// says so in the break's own words; the next step is the week's, which is a dialog's action where it has no page (the
// press room, the inbox). null where dockedGo has none.
export function dockedWay(s, v) {
  const go = dockedGo(s, v);
  if (!go) return null;
  if (go === 'break')
    return { label: t(`${WAY_LABELS.done}.${E.breakDue(s)}`), action: 'break-done', view: null };
  const n = E.nextStep(s);
  return { label: nextStepLabel(s), action: n.action ?? null, view: n.action ? null : n.view };
}
