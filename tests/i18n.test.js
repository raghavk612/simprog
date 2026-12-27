import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import en from '../src/i18n/locales/en.js';
import { GRAPHICS_LEVELS } from '../src/graphics.js';
import { NAV, HUBS } from '../src/ui/nav.js';
import { LESSONS, stepKeys } from '../src/ui/lessons.js';
import { TIP_LEVELS } from '../src/settings.js';
import { THREE_SPOTS, FT_SPOT } from '../src/shotphysics.js';
import {
  LANGUAGES,
  t,
  tu,
  up,
  list,
  has,
  translateError,
  setLanguage,
  getLanguage,
  detectLanguage,
  formatDate,
  supported,
} from '../src/i18n/index.js';
import { plans, staff, DIFFICULTIES, UPGRADES } from '../src/engine.js';
import { VALUES } from '../src/narrative.js';
import { SHOTS } from '../src/basketball.js';
import { SOUND_KEYS } from '../src/audio.js';
import { SKILL_TREE } from '../src/skills.js';
import { ACTIONS } from '../src/keys.js';
import { HEX_AXES } from '../src/ui/views/profile.js';
import { ADVICE_KEYS, ADVICE_REASONS } from '../src/advice.js';
import { TIERS } from '../src/tiers.js';
import { STAKES_TAGS } from '../src/stakes.js';
import * as FB from '../src/sports/football/engine.js';
import { PHRASES } from '../src/sports/football/text.js';
import * as SC from '../src/sports/soccer/engine.js';
import { PHRASES as SOCCER_PHRASES } from '../src/sports/soccer/text.js';
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
// The interface: main.js and everything in src/ui/.
const UI = [
  '../src/main.js',
  ...['../src/ui/', '../src/ui/screens/', '../src/ui/drawings/', '../src/ui/views/'].flatMap(d =>
    fs
      .readdirSync(new URL(d, import.meta.url))
      .filter(n => n.endsWith('.js'))
      .map(n => d + n),
  ),
];
// Every string leaf, keyed by its path. Arrays are indexed.
function flatten(value, prefix = '', out = {}) {
  if (typeof value === 'string') out[prefix] = value;
  else if (Array.isArray(value)) value.forEach((v, i) => flatten(v, `${prefix}.${i}`, out));
  else for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}
const flat = flatten(en);
const placeholders = s =>
  [...s.matchAll(/\{\{(\w+)\}\}/g)]
    .map(m => m[1])
    .sort()
    .join(',');
const codes = LANGUAGES.map(l => l.code).filter(c => c !== 'en');
import { CLOSE_STEPS } from '../src/ui/demoPlan.js';
import { MOVES } from '../src/moves/index.js';

test('every language is listed, supported and has a locale file', () => {
  assert.deepEqual(
    LANGUAGES.map(l => l.code),
    ['en', 'es', 'zh', 'fr', 'ja', 'it', 'hi'],
  );
  for (const l of LANGUAGES) {
    assert.ok(supported(l.code));
    assert.ok(l.native && l.tag);
    assert.ok(fs.existsSync(new URL(`../src/i18n/locales/${l.code}.js`, import.meta.url)), l.code);
  }
});
test('every static translation key used by the code exists in English', () => {
  const missing = [];
  for (const file of [
    ...UI,
    '../src/settingsDialog.js',
    '../src/narrative.js',
    '../src/drills.js',
    '../src/locker.js',
    '../src/drillscenes.js',
    '../src/drills3d.js',
    '../src/skillsView.js',
    '../src/i18n/index.js',
  ]) {
    for (const m of read(file).matchAll(/\b(?:t|tu|tb|list|has)\('([a-zA-Z0-9_.]+)'/g)) {
      const key = m[1];
      if (!Object.keys(flat).some(k => k === key || k.startsWith(`${key}.`))) missing.push(`${file}: ${key}`);
    }
  }
  assert.deepEqual(missing, []);
});
test('every key built at run time resolves to a string for each value it can take', () => {
  const need = [];
  for (const v of [
    'home',
    'roster',
    'practice',
    'recruit',
    'staff',
    'skills',
    'game',
    'locker',
    'season',
    'data',
  ])
    need.push(`nav.${v}`);
  for (const k of Object.keys(plans)) need.push(`plan.${k}.name`, `plan.${k}.desc`);
  for (const a of staff)
    need.push(
      `staff.${a.key}.name`,
      `staff.${a.key}.detail`,
      `staff.${a.key}.when`,
      `staff.${a.key}.big`,
      `staff.${a.key}.unit`,
    );
  for (const k of Object.keys(SHOTS)) need.push(`shot.${k}`);
  for (const k of SOUND_KEYS) need.push(`settings.sound.items.${k}.name`, `settings.sound.items.${k}.desc`);
  for (const a of ACTIONS) need.push(`settings.controls.actions.${a}`);
  for (const l of LANGUAGES) need.push(`lang.${l.code}`);
  for (const l of GRAPHICS_LEVELS) need.push(`settings.accessibility.graphicsOptions.${l}`);
  for (const v of ['perimeter', 'paint', 'transition']) need.push(`style.${v}`, `game.advice.${v}`);
  // Game day before tip-off: what tipping off skips (E.tipoffSkips), why it is blocked, the energy and morale words.
  for (const v of ['pre', 'mid', 'playoff']) need.push(`game.skip.${v}`);
  for (const v of ['inbox', 'lineup', 'short']) need.push(`game.blocked.${v}`);
  for (const v of ['low', 'medium', 'high']) need.push(`game.strengthLevel.${v}`);
  for (const v of ['favoured', 'even', 'underdog']) need.push(`game.odds.${v}`); // matchupLevel()
  for (const v of ['balanced', 'zone', 'pressure', 'perimeter']) need.push(`tactic.${v}`);
  for (const v of ['steady', 'fast']) need.push(`pace.${v}`);
  // Game day's plan cards: one line each on what the system or tempo does.
  for (const v of ['balanced', 'zone', 'pressure', 'perimeter', 'steady', 'fast'])
    need.push(`gameplan.line.${v}`);
  for (const v of ['home', 'away', 'alternate']) need.push(`locker.${v}`);
  for (const v of ['throwback', 'seniornight', 'blackout']) need.push(`lk.kit.${v}`, `lk.how.${v}`);
  for (const v of ['injured', 'gpa', 'energy', 'bench']) need.push(`lk.flag.${v}`);
  for (const v of ['ready', 'tired', 'injured', 'gpa']) need.push(`lk.tag.${v}`);
  for (const v of ['happy', 'neutral', 'upset']) need.push(`lk.face.${v}`);
  need.push('log.kitUnlocked');
  for (const v of ['rookie', 'standard', 'elite']) need.push(`level.${v}`, `difficulty.${v}`);
  // The assistant coach's lessons: every step's line, each lesson's name in Help, the statuses and the setting.
  for (const l of LESSONS) {
    need.push(`tutorial.name.${l.chapter}`);
    for (const st of l.steps) need.push(...stepKeys(l, st));
  }
  // Game nights (src/stakes.js): a line for every tag, the clinch in each level's run.
  for (const v of STAKES_TAGS.filter(x => x !== 'clinch')) need.push(`stakes.${v}`);
  need.push('stakes.clinchState', 'stakes.clinchTitle');
  for (const v of ['done', 'dismissed', 'armed', 'new']) need.push(`tutorial.status.${v}`);
  for (const v of HEX_AXES) need.push(`pf.axis.${v}`); // the profile's hexagon, one label an axis
  for (const tier of TIERS) need.push(`cardTier.${tier.key}`); // a card's tier, on its chip and in its name
  for (const v of TIP_LEVELS) need.push(`settings.game.tipsOptions.${v}`);
  for (const v of [
    'pre',
    'mid',
    'playoff',
    'practice',
    'tipoff',
    'live',
    'press',
    'inbox',
    'issues',
    'lineup',
    'finished',
  ])
    need.push(`flow.now.${v}`);
  for (const v of ['pre', 'mid', 'playoff', 'prepare', 'play', 'post', 'end']) need.push(`flow.step.${v}`);
  for (const v of ['pre', 'mid', 'playoff']) need.push(`flow.btn.${v}`, `flow.done.${v}`);
  for (const g of Object.keys(NAV)) need.push(`nav.groups.${g}`); // the top tabs and the tab rows' names
  for (const v of ['made', 'miss', 'block', 'steal']) need.push(`outcome.${v}`);
  for (const v of [
    'skill',
    'energy',
    'morale',
    'chemistry',
    'shotType',
    'space',
    'tactics',
    'repertoire',
    'court',
    'curve',
    'defense',
  ])
    need.push(`impact.${v}`);
  // the crowd's lines in the play call (src/crowdTension.js crowdNotes): a run either side, with English's "an", and
  // a close game's final minute
  for (const side of ['Us', 'Them']) need.push(`crowd.run${side}`, `crowd.run${side}An`);
  need.push('crowd.finalMinute', 'crowd.finalMinuteTied');
  for (const v of ['open', 'tight', 'contested']) need.push(`contest.${v}`);
  for (const v of ['pass', 'attack', 'gather', 'blocked', 'turnover', 'flight', 'basket', 'rebound'])
    need.push(`phase.${v}`);
  for (const v of ['assists', 'blocks', 'steals', 'rebounds']) need.push(`stats.${v}`);
  for (const m of MOVES) need.push(`landing.move.${m.id}`); // the title's lower third names the dribbler's move
  for (const v of ['controls', 'sound', 'accessibility', 'language']) need.push(`settings.tabs.${v}`);
  for (const v of ['none', 'deuteranopia', 'protanopia', 'tritanopia'])
    need.push(`settings.accessibility.colorBlindOptions.${v}`);
  for (const v of ['default', 'modern', 'readable']) need.push(`settings.accessibility.fontOptions.${v}`);
  for (const v of ['0_5', '0_75', '1']) need.push(`settings.accessibility.playbackSpeedOptions.${v}`);
  for (const v of [...THREE_SPOTS.map(x => x.id), FT_SPOT.id]) need.push(`drill.d3.spots.${v}`);
  for (const v of ['left', 'right', 'onLine']) need.push(`drill.d3.${v}`);
  for (const v of ['guard', 'forward']) need.push(`pos.${v}`);
  for (const v of ['rank', 'w', 'l', 'pct', 'gb']) need.push(`journal.col.${v}`, `journal.col.${v}Full`); // standings
  for (const v of ['fresh', 'rested', 'tired', 'exhausted']) need.push(`rv.energy.${v}`); // energyLevel()
  for (const v of ['fired', 'content', 'restless', 'unhappy']) need.push(`rv.morale.${v}`); // moraleLevel()
  for (const v of ['injured', 'gpa', 'tired']) need.push(`lineup.${v}`); // E.lineupIssues reasons
  for (const v of ['over', 'under']) need.push(`recruit.${v}`); // fitWords()
  for (const v of ['Guard', 'Forward', 'Center']) need.push(`rv.short.${v}`); // positionBalance()
  for (const v of ['senior', 'junior', 'sophomore', 'prospect', 'tryout']) need.push(`year.${v}`);
  for (const v of ['injured', 'ineligible', 'exhausted']) need.push(`status.${v}`);
  for (const v of [
    'wholeTeam',
    'train',
    'recruit',
    'release',
    'hire',
    'dismiss',
    'talkListen',
    'talkFundraise',
    'talkAcademics',
    'scout',
    'tipoff',
    'injury',
    'win',
    'loss',
    'result',
    'reason',
    'reasonWithScouting',
    'runEnds',
    'champions',
    'seasonComplete',
  ])
    need.push(`log.${v}`);
  for (const v of ['calm', 'belief']) need.push(`timeout.feed.${v}`);
  need.push('timeout.feedPrefix');
  // the assistant's advice (src/advice.js): every item and every reason it can give, and its log lines
  for (const v of ADVICE_KEYS) need.push(`advice.say.${v}`);
  for (const v of ADVICE_REASONS) need.push(`advice.why.${v}`);
  for (const v of ['adjustTactic', 'adjustPace', 'adviceTactic', 'advicePace']) need.push(`log.${v}`);
  for (const v of ['dunk', 'three', 'two', 'block', 'steal']) need.push(`hl.kind.${v}`);
  for (const v of ['block', 'steal']) need.push(`hl.def.${v}`);
  for (const [k, d] of Object.entries(DIFFICULTIES))
    need.push(`difficulty.${k}`, `level.${k}`, `team.${d.level}`);
  for (const v of ['runState', 'runTitle', 'stretchDistrict', 'stretchLeague']) need.push(`season.${v}`);
  for (const v of ['ppg', 'apg', 'rpg', 'bpg', 'spg']) need.push(`leaders.${v}`);
  for (const v of ['gp', 'ppg', 'rpg', 'apg', 'spg', 'bpg']) need.push(`stat.${v}`, `stat.${v}Title`);
  for (const v of ['min', 'pts', 'fg', 'tp', 'reb', 'ast', 'stl', 'blk', 'to', 'starters', 'bench', 'team'])
    need.push(`box.${v}`);
  for (const v of ['info', 'success', 'warn', 'error']) need.push(`toast.${v}`);
  for (const v of ['train', 'recruit', 'talk', 'scout', 'release', 'dismiss', 'saved'])
    need.push(`toast.titles.${v}`);
  for (const v of ['rookie', 'standard', 'elite']) need.push(`tier.${v}`);
  for (const v of [
    'controls',
    'goal',
    'difficulty',
    'rotation',
    'prep',
    'gameday',
    'court',
    'data',
    'lessons',
  ])
    need.push(`hb.tabs.${v}`);
  for (const u of UPGRADES)
    need.push(`upg.${u.key}.name`, `upg.${u.key}.fx`, `upg.${u.key}.big`, `upg.${u.key}.unit`);
  for (const v of [
    'finished',
    'live',
    'inbox',
    'press',
    'short',
    'forfeit',
    'issues',
    'practice',
    'scout',
    'lineup',
    'tipoff',
  ])
    need.push(`nudge.btn.${v}`); // the button on Home's next step
  for (const v of ['short', 'forfeit']) need.push(`flow.now.${v}`); // and its sentence, with fewer than five who may play
  for (const v of ['upgrade', 'budget']) need.push(`log.${v}`);
  need.push('toast.titles.upgrade', 'toast.titles.gear');
  for (const v of ['shooting', 'bond', 'defense', 'recovery', 'study', 'duel'])
    need.push(`drill.${v}.name`, `drill.${v}.how`);
  for (const v of ['starter', 'rotation', 'bench']) need.push(`status.${v}`);
  for (const v of ['auto', 'player']) need.push(`stage.${v}`);
  for (const v of ['ins', 'mid', 'tpt', 'perd', 'insd']) need.push(`rv.${v}`, `rv.${v}T`);
  for (const v of [0, 1, 2, 3]) need.push(`bracket.round.${v}`);
  for (const v of ['won', 'lost', 'forfeit', 'next', 'upcoming', 'out', 'missed'])
    need.push(`bracket.status.${v}`);
  for (const v of ['mvp', 'defense', 'improved', 'pog']) need.push(`report.award.${v}`, `report.value.${v}`);
  for (const v of ['wins', 'postseason', 'development', 'academics', 'chemistry'])
    need.push(`report.parts.${v}`);
  for (const v of ['open', 'qualified', 'failed']) need.push(`bracket.${v}`);
  for (const v of ['ppg', 'rpg', 'apg', 'spg', 'bpg', 'fgp']) need.push(`stat.${v}`);
  for (const v of ['slashing', 'post', 'midrange', 'sharp', 'stretch', 'lockdown', 'rim', 'glass'])
    need.push(`arch.${v}`);
  for (const v of ['inside', 'mid', 'three', 'perim', 'interior']) need.push(`attr.${v}`);
  for (const v of [
    'firstWin',
    'perfectDrill',
    'streak10',
    'undefeated',
    'zeroInjury',
    'fullStrength',
    'champion',
  ])
    need.push(`ach.items.${v}.name`, `ach.items.${v}.desc`);
  for (const v of ['high', 'some', 'low']) need.push(`arc.level.${v}`);
  for (const v of ['breakout', 'slump']) need.push(`arc.${v}`, `arc.${v}Note`);
  for (const v of ['rose', 'fell', 'flat']) need.push(`arc.${v}`);
  need.push('log.scoutP');
  for (const [b, nodes] of Object.entries(SKILL_TREE)) {
    need.push(`skills.branch.${b}`);
    for (const n of nodes) need.push(`skills.hint.${n.key}`);
  }
  // Home and the section hubs: their names, each hub page's line (the Skill tree and Standings say a live fact, and
  // Standings falls back to the table's name), the ordinal forms of the place, and Season's line in the final run.
  for (const v of ['hub', ...Object.values(HUBS), 'lockers', 'bracket', 'standings']) need.push(`nav.${v}`);
  for (const g of Object.keys(HUBS))
    for (const v of NAV[g]) if (!['skills', 'standings'].includes(v)) need.push(`hub.line.${v}`);
  for (const v of ['one', 'two', 'few', 'many', 'other']) need.push(`hub.line.place.${v}`);
  need.push('home.line.gameHome', 'home.line.gameAway', 'season.runState', 'season.runTitle');
  for (const k of ['starters', 'tokens', 'planned'])
    for (const v of ['one', 'many', 'other']) need.push(`home.line.${k}.${v}`); // the counts' plural forms
  for (const v of ['one', 'many', 'other']) need.push(`nextgame.prepDays.${v}`); // the Next game tile's day word
  // The judge demo's close finish: each next action of its guide (demoPlan.js closeStep; a message the advice marks
  // has its own words) and each row of what a timeout changed (decisionFacts; a counter is on or lost).
  for (const v of CLOSE_STEPS) need.push(`demo.closeStep.${v}`);
  need.push('demo.closeStep.messageAdvised', 'demo.closeStep.label');
  for (const v of [
    'title',
    'steal',
    'counterOn',
    'counterOff',
    'tactic',
    'drain',
    'energy',
    'morale',
    'boost',
  ])
    need.push(`demo.changed.${v}`);
  for (const k of need) assert.equal(typeof flat[k], 'string', k);
  assert.ok(
    Array.isArray(en.drill.quiz) && en.drill.quiz.length >= 6 && en.drill.quiz.every(q => q.length === 4),
  );
  assert.equal(en.hb.cr.list.length, 5);
});
// Football and the field view (src/sports/**, src/ui/field2d/**): the engine and the renderer say keys as data.
const FIELD2D = fs
  .readdirSync(new URL('../src/ui/field2d/', import.meta.url))
  .filter(n => n.endsWith('.js'))
  .map(n => `../src/ui/field2d/${n}`);
test('every field view key used in its source exists in English, and each one built at run time resolves', () => {
  const need = [];
  for (const file of FIELD2D)
    for (const m of read(file).matchAll(/'(field2d\.[a-zA-Z0-9_.]+)'/g)) need.push(m[1]);
  for (const v of [1, 2, 3, 4]) need.push(`field2d.down${v}`);
  for (const v of ['play', 'loss', 'kick', 'turnover', 'score', 'penalty']) need.push(`field2d.legend.${v}`);
  assert.ok(need.length > 30);
  for (const k of need) assert.equal(typeof flat[k], 'string', k);
});
test('every key the football engine emits exists in English: play-by-play, factors, tactics, positions', () => {
  const need = new Set();
  for (const [stem, count] of Object.entries(PHRASES))
    for (let n = 1; n <= count; n++) need.add(`football.pbp.${stem}.${n}`);
  for (const [group, table] of Object.entries(FB.TACTICS))
    for (const key of Object.keys(table))
      need.add(`football.tactic.${group}.${key}.name`).add(`football.tactic.${group}.${key}.hint`);
  for (const pos of FB.RULES.positions) need.add(`football.pos.${pos}`);
  for (let seed = 1; seed <= 40; seed++) {
    const m = FB.createMatch({
      home: FB.makeOpponent('Lake Washington', 60 + (seed % 25), seed * 2 + 1),
      away: FB.makeOpponent('Juanita', 60 + ((seed * 7) % 25), seed * 2 + 2),
      seed,
    });
    for (const e of FB.simToEnd(m)) {
      need.add(e.text.key);
      for (const f of e.chance?.factors ?? []) need.add(f.key);
    }
  }
  // a line that says a number of yards is a block of its plural forms (src/i18n lineText): `.one` and `.other`
  const said = k => (typeof flat[`${k}.other`] === 'string' ? [`${k}.one`, `${k}.other`] : [k]);
  for (const k of need) for (const form of said(k)) assert.equal(typeof flat[form], 'string', form);
  for (const file of ['chance.js', 'text.js', 'engine.js'])
    for (const m of fs
      .readFileSync(new URL(`../src/sports/football/${file}`, import.meta.url), 'utf8')
      .matchAll(/'(football\.[a-zA-Z0-9_.]+)'/g))
      assert.ok(
        Object.keys(flat).some(k => k.startsWith(m[1])),
        m[1],
      );
});
test('every key the soccer engine emits exists in English: play-by-play, factors, tactics, groups, positions', () => {
  const need = new Set();
  for (const [stem, count] of Object.entries(SOCCER_PHRASES))
    for (let n = 1; n <= count; n++) need.add(`soccer.pbp.${stem}.${n}`);
  for (const [group, table] of Object.entries(SC.TACTICS)) {
    need.add(`soccer.group.${group}`);
    for (const key of Object.keys(table))
      need.add(`soccer.tactic.${group}.${key}.name`).add(`soccer.tactic.${group}.${key}.hint`);
  }
  for (const pos of SC.RULES.positions) need.add(`soccer.pos.${pos}`);
  for (let seed = 1; seed <= 40; seed++) {
    const m = SC.createMatch({
      home: SC.makeOpponent('Lake Washington', 60 + (seed % 25), seed * 2 + 1),
      away: SC.makeOpponent('Juanita', 60 + ((seed * 7) % 25), seed * 2 + 2),
      seed,
      playoff: seed % 2 === 0,
    });
    for (const e of SC.simToEnd(m)) {
      need.add(e.text.key);
      for (const f of e.chance?.factors ?? []) need.add(f.key);
    }
  }
  assert.ok(need.size > 150);
  for (const k of need) assert.equal(typeof flat[k], 'string', k);
  for (const file of ['chance.js', 'text.js', 'engine.js'])
    for (const m of fs
      .readFileSync(new URL(`../src/sports/soccer/${file}`, import.meta.url), 'utf8')
      .matchAll(/'(soccer\.[a-zA-Z0-9_.]+)'/g))
      assert.ok(
        Object.keys(flat).some(k => k.startsWith(m[1])),
        m[1],
      );
});
test('every message thrown by the interface has a translation entry', () => {
  const thrown = UI.flatMap(f => [...read(f).matchAll(/throw Error\('([^']+)'/g)].map(m => m[1])).filter(
    m => /\s/.test(m) && !m.includes('${') && m !== 'Data unavailable',
  ); // that one is never shown: the page shows its own error screen
  for (const message of thrown) assert.ok(en.errors[message], message);
});
test('every message thrown by the engine has a translation entry', () => {
  const thrown = ['../src/engine.js', '../src/events.js', '../src/press.js'].flatMap(f =>
    [...read(f).matchAll(/Error\('([^']+)'\)/g)].map(m => m[1]),
  );
  assert.ok(thrown.length > 15);
  for (const message of thrown) assert.ok(en.errors[message], message);
});
test('all languages define exactly the English keys with matching placeholders', async () => {
  for (const code of codes) {
    const pack = flatten((await import(`../src/i18n/locales/${code}.js`)).default);
    const missing = Object.keys(flat).filter(k => !(k in pack)),
      extra = Object.keys(pack).filter(k => !(k in flat));
    assert.deepEqual(missing, [], `${code} is missing keys`);
    assert.deepEqual(extra, [], `${code} has extra keys`);
    for (const [k, v] of Object.entries(pack)) {
      // The commentary joiner is deliberately a space, or empty for Chinese and Japanese.
      if (k !== 'cm.join') assert.ok(v.trim().length > 0, `${code}.${k} is empty`);
      assert.equal(placeholders(v), placeholders(flat[k]), `${code}.${k} placeholders`);
      assert.ok(!/[<>]/.test(v), `${code}.${k} contains markup`);
    }
  }
});
test('translations are real: most strings differ from English in every other language', async () => {
  const brand = new Set(['kangs', 'k', 'ppg', 'gpa']);
  for (const code of codes) {
    const pack = flatten((await import(`../src/i18n/locales/${code}.js`)).default);
    const same = Object.keys(flat).filter(
      k =>
        pack[k] === flat[k] &&
        !k.startsWith('errors.') &&
        flat[k].length > 12 &&
        /[^\s{}\w]*[A-Za-z]{3}/.test(flat[k].replace(/\{\{\w+\}\}/g, '')) && // a bare template like '{{team}} {{yard}}' is the same everywhere
        !brand.has(flat[k].toLowerCase()),
    );
    assert.ok(
      same.length < 15,
      `${code} leaves ${same.length} long strings in English: ${same.slice(0, 8).join(', ')}`,
    );
  }
});
test('difficulty options show the level name only, in every language', async () => {
  for (const { code } of LANGUAGES) {
    const pack = (await import(`../src/i18n/locales/${code}.js`)).default;
    for (const k of ['rookie', 'standard', 'elite']) {
      const name = pack.difficulty[k];
      assert.ok(name && name === name.trim(), `${code}.difficulty.${k} is empty or padded: "${name}"`);
      assert.ok(
        !name.includes('·') && !name.includes(' - '),
        `${code}.difficulty.${k} still has a description: "${name}"`,
      );
    }
  }
});
test('t() interpolates, falls back to English and then to the key', async () => {
  await setLanguage('en', { persist: false });
  assert.equal(t('home.welcome', { name: 'Sam' }), 'Welcome back, Coach Sam.');
  assert.equal(t('no.such.key'), 'no.such.key');
  assert.equal(tu('home.welcome', { name: 'Sam' }), t('home.welcome', { name: 'Sam' }));
  assert.equal(list('hb.cr.list').length, 5);
  assert.ok(has('nav.home'));
  assert.ok(!has('nav.nope'));
  assert.equal(t('home.welcome'), 'Welcome back, Coach {{name}}.');
});
test('switching language changes output; unknown codes fall back to English', async () => {
  for (const code of codes) {
    assert.equal(await setLanguage(code, { persist: false }), code);
    assert.equal(getLanguage(), code);
    assert.notEqual(t('landing.start'), en.landing.start, code);
    assert.equal(
      translateError('Not enough program tokens.'),
      (await import(`../src/i18n/locales/${code}.js`)).default.errors['Not enough program tokens.'],
    );
  }
  assert.equal(await setLanguage('xx', { persist: false }), 'en');
  assert.equal(t('landing.start'), en.landing.start);
  assert.equal(translateError('Something unexpected'), 'Something unexpected');
});
test('uppercasing follows language rules', async () => {
  await setLanguage('fr', { persist: false });
  assert.equal(up(t('top.settings')), t('top.settings').toLocaleUpperCase('fr'));
  await setLanguage('en', { persist: false });
});
// Runs fn with a global temporarily replaced (Node 22 has no localStorage, Node 25 has one).
function withGlobals(values, fn) {
  const saved = Object.keys(values).map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  for (const [k, v] of Object.entries(values))
    Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  try {
    fn();
  } finally {
    for (const [k, d] of saved) d ? Object.defineProperty(globalThis, k, d) : delete globalThis[k];
  }
}
test('language detection honours a saved choice, then the browser, then English', () => {
  const empty = { getItem: () => null },
    saved = { getItem: () => 'it' };
  withGlobals({ localStorage: empty, navigator: { languages: ['pt-BR', 'xx'] } }, () =>
    assert.equal(detectLanguage(), 'en'),
  );
  withGlobals({ localStorage: empty, navigator: { languages: ['pt-BR', 'ja-JP', 'fr'] } }, () =>
    assert.equal(detectLanguage(), 'ja'),
  );
  withGlobals({ localStorage: saved, navigator: { languages: ['ja-JP'] } }, () =>
    assert.equal(detectLanguage(), 'it'),
  );
  withGlobals({ localStorage: { getItem: () => 'zz' }, navigator: { languages: ['es-MX'] } }, () =>
    assert.equal(detectLanguage(), 'es'),
  );
  withGlobals(
    {
      localStorage: {
        getItem() {
          throw Error('blocked');
        },
      },
      navigator: { languages: ['hi'] },
    },
    () => assert.equal(detectLanguage(), 'hi'),
  );
});
test('schedule dates are formatted for the active language', async () => {
  await setLanguage('en', { persist: false });
  assert.match(formatDate('12/2/2025'), /Dec/);
  assert.equal(formatDate('TBD'), 'TBD');
  await setLanguage('ja', { persist: false });
  assert.match(formatDate('12/2/2025'), /12月/);
  await setLanguage('en', { persist: false });
});
test('every position, grade and game type in the published data has a translation', () => {
  const data = JSON.parse(read('../public/data/kangs.json')),
    words = new Set();
  for (const lv of Object.values(data.levels)) {
    for (const p of lv.players) {
      words.add(p.position);
      words.add(p.year);
    }
    for (const g of lv.games) words.add(g.type);
  }
  for (const w of words) {
    assert.ok(VALUES[w], `no translation entry for "${w}"`);
    assert.equal(typeof flat[VALUES[w]], 'string', VALUES[w]);
  }
  for (const k of Object.keys(data.levels)) assert.equal(typeof flat[`team.${k}`], 'string', `team.${k}`);
});
