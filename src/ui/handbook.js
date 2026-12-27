// Help: the handbook dialog, one tab per topic, as a sheet like Settings: the title and the tabs stay in view, the
// topic scrolls, and its foot steps through the topics. The arrow keys change tabs (keyboard.js). The last tab lists the
// assistant coach's lessons (lessons.js) with their status and a Replay button each.
import { keyLabel } from '../keys.js';
import { t, list, tu, formatNumber } from '../i18n/index.js';
import * as E from '../engine.js';
import { TIERS, RATING_BANDS } from '../tiers.js';
import { tierName } from './views/tier.js';
import { state, plan, keys, data, stages, teamName } from './store.js';
import { html, kbd, esc, micon, link, btn } from './markup.js';
import { show } from './dialogs.js';
import { modal } from './page.js';
import { LESSONS } from './lessons.js';
import { tabsHtml } from './views/picker.js';
import { lessonStatus } from './tutorial.js';
import { sportById } from '../sports/index.js';
import { pageSport } from '../sports/saves.js';
import { nameKey } from '../sports/screens.js';
import { chapterHtml } from './views/sportHelp.js';
import { statColumns } from './views/sportStats.js';

// The tiers as the rotation's chapter lists them, lowest first, from the table itself: "Bronze <65 · Silver 65–71 ·
// … · Legend 84+". Signs and digits only between the names, so the list reads the same in every language.
function tierList() {
  const up = [...TIERS].reverse();
  return up
    .map((tier, i) => {
      const next = up[i + 1],
        from = formatNumber(tier.min),
        range = !next
          ? `${from}+`
          : i === 0
            ? `<${formatNumber(next.min)}`
            : `${from}–${formatNumber(next.min - 1)}`;
      return esc(`${tierName(tier.key)} ${range}`);
    })
    .join(' · ');
}
const bandMin = key => RATING_BANDS.find(band => band.key === key).min;
const tierWords = () => ({
  list: tierList(),
  mid: formatNumber(bandMin('mid')),
  high: formatNumber(bandMin('high')),
});

const RULE_TABS = [
  'goal',
  'prep',
  'rotation',
  'gameday',
  'difficulty',
  'controls',
  'court',
  'data',
  'lessons',
];
// A sport with a Help of its own (its registry entry's `help`: football's and soccer's, src/sports/<sport>/help.js) has
// its own topics, drawn by views/sportHelp.js; one it leaves null is the page of that name here. null for basketball.
const ownHelp = () => sportById(pageSport()).help ?? null;
// Help's tabs for the sport being played: the Lessons tab is basketball's (the registry's `lessons`).
const ruleTabs = () =>
  ownHelp()?.tabs ??
  (sportById(pageSport()).lessons === false ? RULE_TABS.filter(x => x !== 'lessons') : RULE_TABS);
/** How many tabs Help shows for the sport being played (the arrow, Home and End keys step through these:
    keyboard.js); basketball's are all of RULE_TABS. */
export const ruleTabCount = () => ruleTabs().length;
const RULE_BODY = [
  'controls',
  'goal',
  'difficulty',
  'rotation',
  'prep',
  'gameday',
  'court',
  'data',
  'lessons',
];
const lessonName = l =>
  l.chapter === 'shop'
    ? t('tutorial.name.shop', { tab: t(`nav.${l.route}`) })
    : t(`tutorial.name.${l.chapter}`);
// One row per lesson: its name, its status, and Replay.
function lessonRows(kind) {
  return LESSONS.filter(l => l.kind === kind)
    .map(l => {
      const name = lessonName(l),
        st = lessonStatus(l.id);
      return html`
        <li class="lesson-row ${st}">
          <div><strong>${name}</strong><small>${t(`tutorial.status.${st}`)}</small></div>
          ${btn(t('tutorial.replay'), 'lesson-replay', 'secondary small', `data-id="${l.id}" aria-label="${esc(`${t('tutorial.replay')}: ${name}`)}"`)}
        </li>`;
    })
    .join('');
}
export function rules(tab = 0) {
  const TABS = ruleTabs();
  tab = (tab + TABS.length) % TABS.length;
  const P = state ? plan() : null;
  const row = (keyHtml, text) =>
    `<div class="ctl-row"><div class="ctl-keys">${keyHtml}</div><span>${text}</span></div>`;
  const chips = list =>
    html`
      <div class="rule-chips">
        ${list.map(([a, b]) => `<div><strong>${a}</strong><span>${b}</span></div>`).join('')}
      </div>`;
  const key = name => kbd(esc(keyLabel(keys[name])));
  const levels = data?.levels || {},
    own = ownHelp(),
    chapter = own?.chapter(TABS[tab], {
      plan: P,
      run: state ? stages().run : '',
      games: Object.values(levels).reduce((a, x) => a + x.games.length, 0),
      columns: statColumns(sportById(pageSport())),
      tiers: ['hb.r.tiers', tierWords()],
    });
  const page = [
    () =>
      html`
        <p class="rule-lead">${t('hb.c.lead')}</p>
        <div class="ctl-grid">
          ${row(micon('drag'), t('hb.c.drag'))}
          ${row(micon('scroll'), t('hb.c.scroll'))}
          ${row(kbd('SPACE') + key('nextPlay'), t('hb.c.next'))}
          ${row(key('playPause'), t('hb.c.watch'))}
          ${row(key('timeout'), t('hb.c.timeout'))}
          ${row(key('skipQuarter'), t('hb.c.skip'))}
          ${row(['camWide', 'camCourt', 'camFollow', 'camPlayer', 'camAuto'].map(key).join(''), t('hb.c.cams'))}
          ${row(key('speed'), t('settings.controls.actions.speed'))}
          ${row(key('sound'), t('settings.controls.actions.sound'))}
          ${row(key('settings'), t('settings.controls.actions.settings'))}
          ${row(key('rules'), t('hb.c.hb'))}
          ${row(kbd('ESC'), t('hb.c.esc'))}
          ${row(kbd('TAB') + kbd('ENTER'), t('hb.c.tab'))}
          ${row(micon('tap'), t('hb.c.tap'))}
        </div>
        <p class="muted">${t('hb.c.rebind')}</p>`,
    () =>
      html`
        <p class="rule-lead">${t('hb.g.lead')}</p>
        ${chips(
          P
            ? [
                [t('hb.g.ofCut', { need: P.need, cut: P.cut }), t('hb.g.early')],
                [t('hb.g.fourGames'), t('hb.g.run', { run: stages().run })],
                [String(P.n), t('hb.g.games')],
              ]
            : [
                [t('hb.g.qualify'), t('hb.g.qualifyLine')],
                [t('hb.g.fourGames'), t('hb.g.finalRun')],
                ['1', t('hb.g.champ')],
              ],
        )}
        <p>${t('hb.g.note')}</p>`,
    () =>
      html`
        <p class="rule-lead">${t('hb.d.lead')}</p>
        ${chips(Object.entries(E.DIFFICULTIES).map(([k, d]) => [esc(teamName(d.level)), `${esc(t(`tier.${k}`))} · ${t('hb.d.scheduled', { n: levels[d.level]?.games.length || 0 })}`]))}
        <p>${t('hb.d.note')}</p>`,
    () =>
      html`
        <p class="rule-lead">${t('hb.r.lead')}</p>
        ${chips([
          ['5', t('hb.r.starters')],
          ['15+', t('hb.r.energy')],
          ['2.0+', t('hb.r.gpa')],
          ['0', t('hb.r.injuries')],
        ])}
        <p>${t('hb.r.tip', { button: `<b>${t('flow.bestFive')}</b>` })}</p>
        <p>${t('hb.r.forfeit')}</p>
        <p>${t('hb.r.season')}</p>
        <p>${t('hb.r.ovr')}</p>
        <p>${t('hb.r.tiers', tierWords())}</p>`,
    () =>
      html`
        <p class="rule-lead">${t('hb.p.lead')}</p>
        ${chips([
          ['3', t('hb.p.slots')],
          ['+' + E.ECON.base, t('hb.p.tokens')],
          ['+' + E.ECON.win, t('hb.p.bonus')],
          ['15', t('hb.p.cap')],
          ['1', t('hb.p.assistant')],
        ])}
        <p>${t('hb.p.note')}</p>
        <p>${t('hb.p.costs', { upkeep: E.ECON.upkeep, travel: E.ECON.travel })}</p>`,
    () =>
      html`
        <p class="rule-lead">${t('hb.gd.lead')}</p>
        ${chips([
          ['3', t('hb.gd.timeouts')],
          [t('bug.ot'), t('hb.gd.ot')],
          ['1× 2× 4×', t('hb.gd.speed')],
        ])}
        <p>${t('hb.gd.note')}</p>`,
    () =>
      html`
        <p class="rule-lead">${t('hb.cr.lead')}</p>
        <ul class="rule-list">
          ${list('hb.cr.list')
            .map(([a, b]) => `<li><b>${a}</b> ${b}</li>`)
            .join('')}
        </ul>
        <p class="muted">
          ${t('hb.cr.note', { link: link('https://www.nfhs.org/sports/basketball/rules', t('hb.cr.link')) })}
        </p>`,
    () => {
      // another sport's schedule is real but its players are fictional (its snapshot lists none): no players chip
      const fictional = pageSport() !== 'basketball';
      return html`
        <p class="rule-lead">${t(fictional ? 'hb.ds.sportLead' : 'hb.ds.lead')}</p>
        ${chips([
          ...(fictional
            ? []
            : [
                [String(Object.values(levels).reduce((a, x) => a + x.players.length, 0)), t('hb.ds.players')],
              ]),
          [String(Object.values(levels).reduce((a, x) => a + x.games.length, 0)), t('hb.ds.matchups')],
          [t('hb.ds.auto'), t('hb.ds.save')],
        ])}
        <p>${t('hb.ds.note', { export: t('top.export'), import: t('landing.import') })}</p>`;
    },
    () =>
      html`
        <p class="rule-lead">${t('hb.l.lead')}</p>
        <h3>${t('hb.l.chapters')}</h3>
        <ul class="lesson-list">${lessonRows('chapter')}</ul>
        <h3>${t('hb.l.tips')}</h3>
        <ul class="lesson-list">${lessonRows('tip')}</ul>`,
  ][RULE_BODY.indexOf(TABS[tab])];
  const body = chapter ? () => chapterHtml(chapter, { keys, kbd, row, chips }) : page;
  const name = i => t(own?.tabName(TABS[i]) ?? `hb.tabs.${TABS[i]}`);
  show(
    html`
      <div class="handbook">
        <span class="eyebrow">${tu('rules.kicker')}</span>
        <h1>${t('landing.howTo')}</h1>
        ${pageSport() === 'basketball' || own ? '' : `<p class="rule-sport">${t(nameKey(sportById(pageSport()), 'help', 'note'))}</p>`}
        <div class="rule-tabs">
          ${tabsHtml({
            label: t('hb.tabsAria'),
            selected: `rtab-${tab}`,
            tabs: TABS.map((_, i) => ({
              id: `rtab-${i}`,
              label: name(i),
              controls: 'rpanel',
              attrs: `data-action="rules" data-tab="${i}"`,
            })),
          })}
        </div>
        <section class="rule-panel" id="rpanel" role="tabpanel" aria-labelledby="rtab-${tab}" tabindex="0" data-rules-tab="${tab}">
          <h2>${name(tab)}</h2>
          ${body()}
        </section>
        <div class="rule-nav">
          ${btn(t('hb.prev'), 'rules', 'secondary small', `data-tab="${tab - 1}" ${tab === 0 ? 'disabled' : ''}`)}
          <div class="rule-dots" aria-hidden="true">
            ${TABS.map((_, i) => `<i class="${i === tab ? 'on' : ''}"></i>`).join('')}
          </div>
          ${btn(tab === TABS.length - 1 ? t('hb.done') : t('hb.next'), tab === TABS.length - 1 ? 'close' : 'rules', 'primary small', `data-tab="${tab + 1}"`)}
        </div>
      </div>`,
  );
  modal.querySelector('.rule-tabs [aria-selected="true"]')?.focus({ preventScroll: true });
}
