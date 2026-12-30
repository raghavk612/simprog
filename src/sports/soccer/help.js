// Soccer's own Help (the handbook, src/ui/handbook.js): its topics as data, which src/ui/views/sportHelp.js draws in
// the handbook's own pieces. No DOM and no words: every sentence is a locale key with its values, the numbers are the
// engine's and the season's own, and a term's meaning is the one the pages already carry (a column's full name, a
// position's name), so Help can never say another thing than the page it explains.
//
// A topic is { lead, chips: [[figure, words]], lines: [words], terms: [[short, words]], keys: [[keys, words]] }, every
// part optional; `words` is [key, values], a value a number, text or words of its own, and a figure is text or words. A
// topic Help shares with basketball (the levels) is null: the handbook's own page of that name is drawn.
import * as E from '../../engine.js';
import { RULES } from './rules.js';
import { SPEC } from './season.js';
import { skillsChapter } from '../skills.js';
import { SKILLS } from './skills.js';

/* The topics, in the tabs' order, and each tab's name. */
const TABS = {
  goal: 'hb.tabs.goal',
  week: 'hb.tabs.prep',
  squad: 'nav.roster',
  skills: 'nav.skills',
  match: 'hb.tabs.gameday',
  figures: 'soccer.help.figures',
  difficulty: 'hb.tabs.difficulty',
  controls: 'hb.tabs.controls',
  data: 'hb.tabs.data',
};
const minutes = sec => sec / 60;
const { overtime } = RULES;

/* Each topic from what the handbook knows: `plan` (the season's shape, engine.js seasonPlan; null on the title), `run`
   (the final run's name), `games` (how many real games the data file has), `columns` (Full stats' columns) and `tiers`
   (the line on the cards' tiers, as words). */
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
    lines: [['soccer.help.goalDraw'], ['hb.g.note']],
  }),
  week: () => ({
    lead: ['hb.p.lead'],
    chips: [
      ['3', ['hb.p.slots']],
      [`+${E.ECON.base}`, ['hb.p.tokens']],
      [`+${E.ECON.win}`, ['hb.p.bonus']],
      [`${SPEC.rosterMax}`, ['hb.p.cap']],
      ['1', ['hb.p.assistant']],
    ],
    lines: [
      ['soccer.help.weekNote'],
      ['soccer.help.weekCosts', { upkeep: E.ECON.upkeep, travel: E.ECON.travel }],
    ],
  }),
  squad: () => ({
    lead: ['soccer.help.squadLead'],
    chips: [
      [`${RULES.onField}`, ['hb.r.starters']],
      [`${RULES.minPlayers}`, ['soccer.help.squadNeed']],
      ['15+', ['hb.r.energy']],
      ['2.0+', ['hb.r.gpa']],
      ['0', ['hb.r.injuries']],
    ],
    terms: RULES.positions.map(pos => [pos, [`soccer.pos.${pos}`]]),
    lines: [
      ['soccer.help.squadPick', { button: ['soccer.chart.best'] }],
      ['soccer.help.squadForfeit', { need: RULES.minPlayers, goals: SPEC.forfeitScore.them }],
    ],
  }),
  // the Shop's Skill tree: the costs and the effects are the tree's own (./skills.js)
  skills: () => skillsChapter(SKILLS, 'soccer'),
  match: () => ({
    lead: ['soccer.help.matchLead'],
    chips: [
      [`${RULES.periods} × ${minutes(RULES.periodSec)}`, ['soccer.help.matchMinutes']],
      [`${overtime.periods} × ${minutes(overtime.periodSec)}`, ['soccer.help.matchGolden']],
      ['1× 2× 4×', ['hb.gd.speed']],
    ],
    lines: [
      ['soccer.help.matchPlan'],
      ['soccer.help.matchSubs'],
      ['soccer.help.matchCards'],
      ['soccer.help.matchLevel'],
    ],
  }),
  figures: ({ columns, tiers }) => ({
    lead: ['soccer.help.figuresLead'],
    terms: columns.map(col => [[`soccer.col.${col}`], [`soccer.statFull.${col}`]]),
    lines: [
      ['soccer.ui.res.xgNote', { xg: 0.25 }],
      ['hb.r.ovr'],
      ['soccer.help.figuresScale'],
      tiers,
      ['soccer.table.note'],
    ],
  }),
  difficulty: null,
  controls: () => ({
    lead: ['hb.c.lead'],
    keys: [
      [['Space', 'playPause'], ['hb.c.watch']],
      [['nextPlay', '→'], ['soccer.ui.next']],
      [['C'], ['soccer.ui.nextChance']],
      [['K'], ['soccer.ui.keyMoments']],
      [['F'], ['soccer.ui.toFinal']],
      [['speed'], ['settings.controls.actions.speed']],
      [['sound'], ['settings.controls.actions.sound']],
      [['settings'], ['settings.controls.actions.settings']],
      [['rules'], ['hb.c.hb']],
      [['Esc'], ['hb.c.esc']],
      [['Tab', 'Enter'], ['hb.c.tab']],
    ],
  }),
  data: ({ games }) => ({
    lead: ['soccer.help.dataLead'],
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
/* The coach's keys a soccer match answers (src/keys.js ACTIONS), the ones Settings lists: no camera, no timeout and no
   quarter to skip. */
export const controls = ['playPause', 'nextPlay', 'speed', 'sound', 'settings', 'rules'];
