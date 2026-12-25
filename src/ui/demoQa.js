// The judge demo's Q&A list (demo.js draws its guide; the plan is demoPlan.js QA).
//
// The last chapter keeps the season on screen for the judges' questions, and its guide lists four things they ask to
// see, each one press away and one press back ("Back to Q&A"; a dialog also closes with its × or Esc):
//   1v1         the one-on-one drill, mounted over the page as the topic's drill is (demoTopic.js openDemoDrill): it
//               is no part of a week, so it opens on a finished season and trains nothing
//   Box score   the close game's, in the dialog (the latest game's when the close game was not played)
//   Skill tree, Gear   their pages; the guide there shows the way back (demo.js demoQaBack)
// 1v1 is in this list only, never in the timed talk.
import { t, up } from '../i18n/index.js';
import { drillName } from '../drills.js';
import { state } from './store.js';
import { show } from './dialogs.js';
import { modal } from './page.js';
import { btn, esc, html, kbd } from './markup.js';
import { boxTable } from './screens/game.js';
import { result } from './screens/results.js';
import { QA } from './demoPlan.js';
import { openDemoDrill } from './demoTopic.js';

// Each entry in the game's own name for it.
const NAMES = {
  duel: () => drillName('duel'),
  box: () => t('game.boxScore'),
  skills: () => t('nav.skills'),
  gear: () => t('nav.gear'),
};
const BACK = 'demo-qa-back';
/** The list, for the last chapter's guide on its own screen. */
export const qaHtml = () => html`
  <nav class="demo-qa" aria-label="${esc(t('demo.qa.title'))}">
    <span class="eyebrow">${esc(t('demo.qa.title'))}</span>
    <div class="demo-actions">
      ${QA.map(q => btn(esc(NAMES[q.id]()), 'demo-qa', 'secondary small', `data-id="${q.id}"`)).join('')}
    </div>
  </nav>`;
/** The way back to the list, for the guide on a page the list opened. */
export const qaBackHtml = () =>
  `<div class="demo-actions">${btn(esc(t('demo.qa.back')), BACK, 'demo-way')}</div>`;

/** The one-on-one drill, over the page. */
export const openQaDrill = key =>
  openDemoDrill({
    key,
    eyebrow: t('demo.qa.title'),
    line: t('demo.qa.duel'),
    back: { label: t('demo.qa.back'), action: BACK },
  });
/** The box score of the game at `index` of the results, in the dialog. A game without one (a forfeit, an old result)
 *  opens its result instead. Returns whether anything opened. */
export function openQaBox(index) {
  const r = state.results[index];
  if (!r || modal.open) return false;
  if (!r.line) {
    result(index);
    return true;
  }
  show(html`
    <div class="demo-box">
      <span class="eyebrow">${esc(t('demo.qa.title'))}</span>
      <h1>${esc(t('game.boxScore'))}</h1>
      ${boxTable(r.line, `${up(t('game.kangs'))} ${r.home} · ${up(r.opponent)} ${r.away}`)}
      <div class="modal-actions sticky">${btn(`${esc(t('demo.qa.back'))} ${kbd('Esc')}`, BACK, 'primary')}</div>
    </div>`);
  modal.querySelector(`[data-action="${BACK}"]`)?.focus();
  return true;
}
