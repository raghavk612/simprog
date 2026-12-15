// The athletic director's season goals (src/goals.js) as markup: the Season page's card of reward plates, the list
// the report card shows, and a break's foot line on what the break pays. No DOM, so node's tests build it.
import { seasonGoals, GOAL_TOKENS, GOAL_COUNT } from '../../goals.js';
import { t, formatNumber, localeTag } from '../../i18n/index.js';
import { esc, html } from '../html.js';
import { CHECK } from './buyPlate.js';

const decimals = (n, d) =>
  Number(n).toLocaleString(localeTag(), { minimumFractionDigits: d, maximumFractionDigits: d });

/* A goal's name, as its key says (the view calls t()), with its target written for the page. Markup: t() is trusted
   and a name from the save goes through esc(). */
export function goalName(g) {
  const n = g.id === 'gpa' ? decimals(g.target, 1) : formatNumber(g.target);
  return t(g.key, { ...g.params, n });
}

/* Where a goal stands, in a few words. */
export function goalProgress(g) {
  switch (g.id) {
    case 'run':
    case 'wins':
    case 'rival':
      return t('goals.prog.wins', { n: formatNumber(g.progress), t: formatNumber(g.target) });
    case 'gpa':
      return t(g.later ? 'goals.prog.gpaLater' : 'goals.prog.gpa', { n: decimals(g.progress, 2) });
    case 'develop':
      return g.progress > 0 && g.who
        ? t('goals.prog.develop', { who: esc(g.who), n: decimals(g.progress, 1) })
        : t('goals.prog.developNone');
    default:
      return t('goals.prog.chem', { n: formatNumber(g.progress) });
  }
}

/* The goals as a list: the name, where it stands and its status in words (the colour only repeats them). */
export function goalsListHtml(goals, cls = '') {
  return html`
    <ul class="goal-list${cls ? ` ${cls}` : ''}">
      ${goals
        .map(
          g => html`
            <li class="goal goal-${g.status}">
              <span class="goal-name">${goalName(g)}</span>
              <span class="goal-prog">${goalProgress(g)}</span>
              <b class="goal-status">${t(`goals.status.${g.status}`)}</b>
            </li>`,
        )
        .join('')}
    </ul>`;
}

/* A goal's figure for its plate: where it stands and what it takes, as written ("1" of "2", "3.07" of "3.0", "+2.0"
   of "8"), and the share of the way there for its bar (0 to 1; a goal past its target stays at 1). */
export function goalFigure(g) {
  const now =
      g.id === 'gpa'
        ? decimals(g.progress, 2)
        : g.id === 'develop'
          ? `+${decimals(g.progress, 1)}`
          : formatNumber(g.progress),
    of = g.id === 'gpa' ? decimals(g.target, 1) : formatNumber(g.target);
  return { now, of, share: g.target > 0 ? Math.min(1, Math.max(0, g.progress / g.target)) : 0 };
}
// The goals whose figure already says all their progress line would (a count of a count): the line is then the screen
// reader's only. The others add something to it: who leads, or that the GPA is not counted yet.
const FIGURE_SAYS_IT = new Set(['run', 'wins', 'rival', 'chem']);

/* A goal as a reward plate (css/season.css .gl): its name, a big italic figure over a thin bar, the tokens it pays on
   a gold tab, and its status in words: a gold stamp once it is met for good. */
function goalPlateHtml(g) {
  const f = goalFigure(g),
    met = g.status === 'met',
    quiet = FIGURE_SAYS_IT.has(g.id) || (g.id === 'gpa' && !g.later);
  return html`
    <li class="gl gl-${g.status}">
      <span class="gl-pay" aria-hidden="true"><i class="gl-coin"></i>+${formatNumber(GOAL_TOKENS)}</span>
      <b class="gl-name">${goalName(g)}</b>
      <span class="gl-fig sn-i" aria-hidden="true"><b>${f.now}</b> / ${f.of}</span>
      <span class="gl-bar" aria-hidden="true" style="--gl-share:${+f.share.toFixed(4)}"><i></i></span>
      <span class="gl-prog${quiet ? ' sr-only' : ''}">${goalProgress(g)}</span>
      <span class="gl-status sn-i${met ? ' gl-stamp' : ''}">${met ? CHECK : ''}${t(`goals.status.${g.status}`)}</span>
    </li>`;
}

/* The Season page's card while the season is on (a finished season's report card lists them instead). The line over
   the plates says what a goal pays and when, so a plate's gold tab is only the figure. */
export function goalsCardHtml(s) {
  const goals = seasonGoals(s);
  if (!goals.length) return '';
  return html`
    <section class="card goals-card" aria-labelledby="goals-h">
      <h2 id="goals-h">${t('goals.title')}</h2>
      <p class="muted">${t('goals.pay', { tokens: formatNumber(GOAL_TOKENS) })}</p>
      <ul class="gl-list">${goals.map(goalPlateHtml).join('')}</ul>
    </section>`;
}

/* A break's foot, in the one line that said the break is optional: that, the goals met now and what ending the break
   pays for them. The list itself is on the Season page, so the break's pages grow no taller. */
export function breakHint(s) {
  const goals = seasonGoals(s);
  if (!goals.length) return t('flow.breakHint');
  const n = goals.filter(g => g.done).length;
  return t('goals.breakHint', {
    n: formatNumber(n),
    total: formatNumber(GOAL_COUNT),
    tokens: formatNumber(n * GOAL_TOKENS),
  });
}

/* The report card's line on the goals (the saved picture's), "Season goals met: 2 of 3". */
export const goalsCount = s => {
  const goals = seasonGoals(s);
  return t('goals.reportCount', {
    n: formatNumber(goals.filter(g => g.done).length),
    total: formatNumber(goals.length),
  });
};
