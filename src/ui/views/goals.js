// The athletic director's season goals (src/goals.js) as markup: the Season page's card, the list the report card and
// a break's foot share, and the break's line on what it pays. No DOM, so node's tests build it.
import { seasonGoals, GOAL_TOKENS, GOAL_COUNT } from '../../goals.js';
import { t, formatNumber, localeTag } from '../../i18n/index.js';
import { esc, html } from '../html.js';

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
      return t('goals.prog.gpa', { n: decimals(g.progress, 2) });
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

/* The Season page's card while the season is on (a finished season's report card lists them instead). */
export function goalsCardHtml(s) {
  const goals = seasonGoals(s);
  if (!goals.length) return '';
  return html`
    <section class="card goals-card" aria-labelledby="goals-h">
      <h2 id="goals-h">${t('goals.title')}</h2>
      <p class="muted">${t('goals.pay', { tokens: formatNumber(GOAL_TOKENS) })}</p>
      ${goalsListHtml(goals)}
    </section>`;
}

/* A break's foot: how many goals are met now and what ending this break pays for them, then the list. */
export function breakGoalsHtml(s) {
  const goals = seasonGoals(s);
  if (!goals.length) return '';
  const n = goals.filter(g => g.done).length,
    line = n
      ? t('goals.breakPay', {
          n: formatNumber(n),
          total: formatNumber(GOAL_COUNT),
          tokens: formatNumber(n * GOAL_TOKENS),
        })
      : t('goals.breakNone', { total: formatNumber(GOAL_COUNT), tokens: formatNumber(GOAL_TOKENS) });
  return html`
    <section class="break-goals" aria-labelledby="break-goals-h">
      <h2 id="break-goals-h">${t('goals.title')}</h2>
      <p>${line}</p>
      ${goalsListHtml(goals, 'compact')}
    </section>`;
}

/* The report card's line on the goals (the saved picture's), "Season goals met: 2 of 3". */
export const goalsCount = s => {
  const goals = seasonGoals(s);
  return t('goals.reportCount', {
    n: formatNumber(goals.filter(g => g.done).length),
    total: formatNumber(goals.length),
  });
};
