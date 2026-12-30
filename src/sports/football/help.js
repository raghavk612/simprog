// Football's own Help (the handbook, src/ui/handbook.js): its topics as data, which src/ui/views/sportHelp.js draws in
// the handbook's own pieces, as it draws soccer's (src/sports/soccer/help.js says what a topic holds). No DOM and no
// words: every sentence is a locale key with its values, the numbers are the rules' and the season's own, and a name
// Help uses is the one the pages carry (a position's, the depth chart's button, Game day's panels and its tag on the
// recommended call), so Help never says another thing than the page it explains. The levels are the handbook's own page
// (null), as soccer's are.
import * as E from '../../engine.js';
import { RULES } from './rules.js';
import { SPEC } from './season.js';
import { skillsChapter } from '../skills.js';
import { SKILLS } from './skills.js';

/* The topics, in the tabs' order, and each tab's name. */
const TABS = {
  goal: 'hb.tabs.goal',
  week: 'hb.tabs.prep',
  chart: 'football.help.chart',
  skills: 'nav.skills',
  game: 'hb.tabs.gameday',
  difficulty: 'hb.tabs.difficulty',
  controls: 'hb.tabs.controls',
  data: 'hb.tabs.data',
};
const minutes = sec => sec / 60;
const { overtime } = RULES;
/* Game day's viewing speeds (ui/views/live.js SPEEDS, which this season layer cannot import: it stays without the
   page, tests/sportChunks.test.js; tests/football.screens.help.test.js holds the two the same). */
const SPEEDS = [1, 2, 4];

/* Each topic from what the handbook knows: `plan` (the season's shape, engine.js seasonPlan; null on the title), `run`
   (the final run's name) and `games` (how many real games the data file has). */
const CHAPTERS = {
  goal: ({ plan, run }) => ({
    lead: ['hb.g.lead'],
    chips: plan
      ? [
          [['hb.g.ofCut', { need: plan.need, cut: plan.cut }], ['hb.g.early']],
          [['hb.g.fourGames'], ['hb.g.run', { run }]],
          [`${plan.n}`, ['hb.g.games']],
        ]
      : [
          [['hb.g.qualify'], ['hb.g.qualifyLine']],
          [['hb.g.fourGames'], ['hb.g.finalRun']],
          ['1', ['hb.g.champ']],
        ],
    lines: [['hb.g.note']],
  }),
  week: () => ({
    lead: ['hb.p.lead'],
    chips: [
      [`${E.PREP_SLOTS}`, ['hb.p.slots']],
      [`+${E.ECON.base}`, ['hb.p.tokens']],
      [`+${E.ECON.win}`, ['hb.p.bonus']],
      [`${SPEC.rosterMax}`, ['hb.p.cap']],
      ['1', ['hb.p.assistant']],
    ],
    lines: [
      ['football.help.weekNote'],
      ['football.help.weekCosts', { upkeep: E.ECON.upkeep, travel: E.ECON.travel }],
    ],
  }),
  // who may play is the engine's (engine.js eligible): the same three lines as every sport's
  chart: () => ({
    lead: ['football.chart.note', { n: RULES.onField }],
    chips: [
      ['15+', ['hb.r.energy']],
      [`${E.GPA_LINE.toFixed(1)}+`, ['hb.r.gpa']],
      ['0', ['hb.r.injuries']],
    ],
    terms: RULES.positions.map(pos => [pos, [`football.pos.${pos}`]]),
    lines: [
      ['football.help.chartPick', { button: ['football.chart.best'] }],
      ['football.help.chartForfeit', { need: SPEC.minPlayers, points: SPEC.forfeitScore.them }],
    ],
  }),
  // the Shop's Skill tree: the costs and the effects are the tree's own (./skills.js)
  skills: () => skillsChapter(SKILLS, 'football'),
  game: () => ({
    lead: ['football.help.gameLead'],
    chips: [
      [`${RULES.periods} × ${minutes(RULES.periodSec)}`, ['football.help.gameMinutes']],
      [`${RULES.timeouts}`, ['football.help.gameTimeouts']],
      [SPEEDS.map(n => `${n}×`).join(' '), ['hb.gd.speed']],
    ],
    lines: [
      ['football.help.gameCalls', { rec: ['football.ui.decision.rec'] }],
      ['football.help.gamePlan', { plan: ['football.ui.pre.plan'], calls: ['football.ui.calls.title'] }],
      ['football.help.gameTie', { line: overtime.lines[0], later: overtime.lines.at(-1) }],
    ],
  }),
  difficulty: null,
  // Game day's keys: the coach's bindings (src/keys.js, the ones football reads: screens.js KEY_ACTIONS) and the page's
  // fixed letters and number keys (ui/shortcuts.js)
  controls: () => ({
    lead: ['hb.c.lead'],
    keys: [
      [['Space', 'playPause'], ['hb.c.watch']],
      [['nextPlay', '→'], ['football.ui.next']],
      [['D'], ['football.ui.nextDecision']],
      [['K'], ['football.ui.keyMoments']],
      [['F'], ['football.ui.toFinal']],
      [['timeout'], ['football.help.timeoutKey']],
      [['1–5'], ['football.help.callKeys']],
      [['speed'], ['settings.controls.actions.speed']],
      [['sound'], ['settings.controls.actions.sound']],
      [['settings'], ['settings.controls.actions.settings']],
      [['rules'], ['hb.c.hb']],
      [['Esc'], ['hb.c.esc']],
      [['Tab', 'Enter'], ['hb.c.tab']],
    ],
  }),
  data: ({ games }) => ({
    lead: ['hb.ds.sportLead'],
    chips: [
      [`${games}`, ['hb.ds.matchups']],
      [['hb.ds.auto'], ['hb.ds.save']],
    ],
    lines: [['hb.ds.note', { export: ['top.export'], import: ['landing.import'] }]],
  }),
};

export const help = {
  tabs: Object.keys(TABS),
  tabName: id => TABS[id],
  chapter: (id, ctx) => CHAPTERS[id]?.(ctx) ?? null,
};
