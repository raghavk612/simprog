// Home (the route `hub`), as a model and markup only: no DOM, so node's tests build it. Four drawn panels, This week,
// Team, Season and Shop, each one button with one live line; the panel that holds the week's next step (nav.js
// nextPanel) carries the gold badge and the purple plate, and is the screen's one way forward. Above them a strip with
// the brand, the tokens, the next game, and Settings and Help.
import * as E from '../../engine.js';
import { t, has, formatDate, formatNumber, localeTag } from '../../i18n/index.js';
import { planCap } from '../../prepPlan.js';
import { NAV, nextPanel, nextStepKey, nextStepLabel, tabTarget } from '../nav.js';
import { issueText } from '../lists.js';
import { scorebugData } from '../scorebug.js';
import { esc, html } from '../html.js';
import { panelHtml, sentence } from './panel.js';

const GROUPS = Object.keys(NAV);
const PREP_STEPS = ['practice', 'scout']; // scouting is one of the week's prep days
const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
const GEAR = icon(
  '<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M5.6 18.4l2.2-2.2M16.2 7.8l2.2-2.2"/>',
);
const QUESTION = icon(
  '<circle cx="12" cy="12" r="9"/><path d="M9.3 9.4a2.8 2.8 0 115 1.8c-.9.9-2.3 1.4-2.3 3"/><path d="M12 17.4v.2"/>',
);
// Settings and Help as icon buttons, by their data-action: Home's strip and the shell's bar draw the same two.
export const TOOL_ICONS = { settings: GEAR, rules: QUESTION };

// ---- The lines ----

// A count in its language's plural form (<key>.one, .many or .other; the seven languages use no other): `n` picks the
// form, and `params` are the string's numbers, already formatted.
function counted(key, n, params) {
  const form = new Intl.PluralRules(localeTag()).select(n);
  return t(has(`${key}.${form}`) ? `${key}.${form}` : `${key}.other`, params);
}

// This week: the break's name during a break; while planning the week is the step, the step and the days planned out
// of the days left; at tip-off the game and where it is; otherwise the step in its own words.
function weekLine(s, planned) {
  const n = E.nextStep(s);
  if (n.break) return t(`flow.step.${n.break}`);
  const opp = s.finished ? '' : E.opponent(s).opponent,
    step = sentence(t(`flow.now.${nextStepKey(n)}`, { opp }));
  if (PREP_STEPS.includes(n.id)) {
    const cap = planCap(s);
    return `${step} · ${counted('home.line.planned', cap, { n: formatNumber(planned), cap: formatNumber(cap) })}`;
  }
  if (n.id === 'tipoff') return t(E.opponent(s).home ? 'home.line.gameHome' : 'home.line.gameAway', { opp });
  return step;
}
// Team: the players out of the most a team may carry and the starters, or who in the rotation cannot play and why.
function teamLine(s) {
  const bad = E.lineupIssues(s);
  if (bad.length) return sentence(issueText(bad));
  const starters = s.players.filter(p => p.starter).length,
    players = t('hub.line.roster', { n: formatNumber(s.players.length), max: formatNumber(E.ROSTER_MAX) });
  return `${players} · ${counted('home.line.starters', starters, { n: formatNumber(starters) })}`;
}
// Season: the record, then the game ("Game 7 of 17"), the final run's stage once it starts, or that it is over.
function seasonLine(s) {
  const record = `${formatNumber(s.wins)}–${formatNumber(s.losses)}`,
    total = s.schedule.length;
  if (s.finished) return `${record} · ${t('scorebug.over')}`;
  if (s.week >= E.seasonPlan(s).cut)
    return `${record} · ${t((s.level ?? 'varsity') === 'varsity' ? 'season.runState' : 'season.runTitle')}`;
  return `${record} · ${t('landing.nextGame', { n: formatNumber(s.week + 1), total: formatNumber(total) })}`;
}
const shopLine = s => counted('home.line.tokens', s.tokens, { n: formatNumber(s.tokens) });
const LINES = { week: weekLine, team: teamLine, season: seasonLine, shop: shopLine };

// The four panels, in the sections' order: { group, view (the route it opens), line, next, way }. The panel holding the
// next step opens that step's page, with `next` true and `way` the step's label; the others open what their tab does
// (the section's hub, or the week's current page). `planned` is how many of the week's days Prep has filled, which
// only the screen knows. The lines are text, not markup: panelHtml escapes them.
export function homePanels(s, { planned = 0 } = {}) {
  const step = nextPanel(s),
    way = nextStepLabel(s);
  return GROUPS.map(group => {
    const next = group === step.group;
    return {
      group,
      view: next ? step.view : tabTarget(s, group),
      line: LINES[group](s, planned),
      next,
      way: next ? way : '',
    };
  });
}

// ---- The markup ----

// The strip: the brand, the tokens, the next game (none once the season is over), and Settings and Help as icon buttons
// named for screen readers. The heading is the page's name, for screen readers and for focus after a page change.
function stripHtml(s, ctx) {
  const d = scorebugData(s),
    game = d.next ? s.schedule[s.week] : null,
    tool = (action, key, glyph) =>
      `<button class="hm-tool" data-action="${action}" aria-label="${esc(t(key))}" title="${esc(t(key))}">${glyph}</button>`;
  return html`
    <header class="hm-strip">
      <span class="hm-brand" aria-hidden="true">${ctx.brand ?? 'KANGS'}</span>
      <h1 class="sr-only" tabindex="-1">${t('nav.hub')}</h1>
      <span class="hm-tokens">${ctx.coin ?? ''}<span class="sr-only">${t('scorebug.tokens')} </span><b>${formatNumber(d.tokens)}</b></span>
      ${
        game
          ? `<span class="hm-next"><span class="hm-next-k">${t('scorebug.next')}</span> ${t(d.next.home ? 'data.vs' : 'data.at')} <b>${esc(d.next.name)}</b> · ${esc(formatDate(game.date))}</span>`
          : ''
      }
      <span class="hm-tools">${tool('settings', 'top.settings', GEAR)}${tool('rules', 'top.help', QUESTION)}</span>
    </header>`;
}

// Home. ctx is what the screen knows and a view can't: `planned` (the days Prep has filled), `icons` (the sections'
// disc icons as markup, by group), `brand` (the logo and name, markup) and `coin` (the token glyph, markup).
export function homeHtml(s, ctx = {}) {
  const panels = homePanels(s, { planned: ctx.planned }).map(p =>
    panelHtml({
      group: p.group,
      art: ['sections', p.group],
      title: t(`nav.groups.${p.group}`),
      line: p.line,
      icon: ctx.icons?.[p.group] ?? '',
      badge: p.next ? t('flow.next') : '',
      way: p.way,
      view: p.view,
    }),
  );
  return html`
    <div class="hm">
      ${stripHtml(s, ctx)}
      <nav class="hm-panels" aria-label="${esc(t('side.nav'))}">${panels.join('')}</nav>
    </div>`;
}
