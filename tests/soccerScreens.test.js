// What soccer tells the shared coaching screens (src/sports/soccer/screens.js, docs/multisport/screens.md): the
// starting eleven by formation, a player's attributes and season figures, the stat columns, the leaders and the
// awards, the practice sessions, the points table, and the pages it does not have. The pages as markup are
// tests/soccerViews.test.js; football's part is tests/sportScreens.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
import { PREP } from '../src/prepPlan.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import {
  sportEntry,
  otherSport,
  nameKey,
  hiddenPages,
  shownPages,
  hasLessons,
  practiceOf,
  awardsOf,
  recordOf,
  pickBestChart,
  awardFigure,
  awardValueText,
  CHART_WORDS,
} from '../src/sports/screens.js';
import * as S from '../src/sports/season.js';
import * as K from '../src/sports/soccer/season.js';
import { RULES } from '../src/sports/soccer/rules.js';
import { TACTICS } from '../src/sports/soccer/tactics.js';
import { ATTRS, ROLE_WEIGHTS } from '../src/sports/soccer/players.js';
import {
  attrNow,
  chart,
  chartStands,
  setBestChart,
  figures,
  statOf,
  linesOf,
} from '../src/sports/soccer/screens.js';
import { setPlanOf } from '../src/sports/soccer/ui/adapters.js';
import { NAV } from '../src/ui/nav.js';
import { tickerModel } from '../src/ui/views/ticker.js';
import { buildSaves, buildSportSaves } from '../scripts/fixtures.mjs';
import { lazySaves } from './fixtures/lazySaves.mjs';
import { LONG_ONLY } from './fixtures/soccerMatches.mjs';
import en from '../src/i18n/locales/en.js';
import { setLanguage } from '../src/i18n/index.js';
import fs from 'node:fs';

const hoops = lazySaves('basketball'),
  soccer = lazySaves('soccer'),
  football = lazySaves('football');
const entry = sportById('soccer');
const at = key => key.split('.').reduce((o, k) => o?.[k], en);
const LINES = ['keeper', 'defense', 'midfield', 'attack'];

test('a soccer save reads soccer’s part; basketball’s and football’s keep their own', () => {
  assert.equal(sportEntry(soccer.mid).id, 'soccer');
  assert.equal(otherSport(soccer.mid), entry);
  assert.equal(entry.names, 'soccer');
  assert.equal(otherSport(hoops.mid), null);
  assert.equal(otherSport(football.mid).id, 'football');
  // the season layer's part is still there under the screens'
  assert.deepEqual(entry.stats.player, K.STAT_KEYS);
  assert.equal(entry.stats.pointsOf({ goals: 2 }), 2);
  assert.deepEqual(entry.positions, RULES.positions);
});

test('every formation’s lines are the ones its name counts: a keeper, the back line, the midfield, the forwards', () => {
  for (const [id, { label, slots }] of Object.entries(TACTICS.formation)) {
    const lineOf = linesOf(id),
      sizes = label.split('-').map(Number),
      lines = slots.map((_, i) => lineOf(i)),
      count = line => lines.filter(x => x === line).length;
    assert.equal(lines[0], 'keeper');
    assert.equal(count('keeper'), 1);
    assert.equal(count('defense'), sizes[0], `${label} defends with ${sizes[0]}`);
    assert.equal(count('attack'), sizes.at(-1), `${label} has ${sizes.at(-1)} up front`);
    assert.equal(
      count('midfield'),
      sizes.slice(1, -1).reduce((a, b) => a + b, 0),
    );
    slots.forEach((slot, i) => {
      if (lines[i] === 'defense') assert.ok(['CB', 'FB'].includes(slot.role), `${label} ${slot.role}`);
      if (lines[i] === 'attack') assert.ok(['ST', 'W'].includes(slot.role), `${label} ${slot.role}`);
    });
  }
});

test('the eleven: the save’s formation by line, each slot where it stands, the bench, and everyone listed once', () => {
  const s = soccer.mid,
    c = chart(s),
    shape = TACTICS.formation[s.depth.formation];
  assert.equal(c.formation, s.depth.formation);
  assert.equal(c.label, shape.label);
  assert.deepEqual(
    c.groups.map(g => g.id),
    LINES,
  );
  assert.deepEqual(entry.roster.groups, LINES);
  assert.equal(entry.roster.starters, RULES.onField);
  assert.equal(entry.roster.strings, 1);
  assert.equal(entry.roster.view, 'pitch');
  const rows = c.groups.flatMap(g => g.rows);
  assert.equal(rows.length, RULES.onField);
  assert.deepEqual(
    rows.map(r => r.ids[0]),
    s.depth.slots,
    'the rows are the slots in the formation’s order',
  );
  rows.forEach((r, i) => {
    assert.equal(r.pos, shape.slots[i].role);
    assert.deepEqual([r.x, r.y], [shape.slots[i].x, shape.slots[i].y]);
    assert.equal(r.ids.length, 1);
    assert.ok(r.n >= 1 && r.n <= r.of);
  });
  assert.deepEqual(c.bench, s.depth.bench);
  const placed = [...rows.map(r => r.ids[0]), ...c.rest];
  assert.equal(new Set(placed).size, placed.length, 'nobody twice');
  assert.deepEqual(
    [...placed].sort((a, b) => a - b),
    s.players.map(p => p.id).sort((a, b) => a - b),
  );
  assert.deepEqual(c.rest.slice(0, c.bench.length), c.bench, 'the bench comes first of the rest');
});

test('a starter out of position is marked with his own; one released leaves his slot empty', () => {
  const s = structuredClone(soccer.mid),
    keeper = s.depth.slots[0];
  s.players = s.players.filter(p => p.id !== keeper);
  const row = chart(s).groups[0].rows[0];
  assert.deepEqual([row.pos, row.ids[0], row.away], ['GK', null, null]);
  assert.ok(!chart(s).rest.includes(keeper));
  const t = structuredClone(soccer.mid),
    striker = t.depth.slots.at(-1);
  t.depth.slots[1] = striker; // a striker at full-back
  const back = chart(t).groups[1].rows[0];
  assert.equal(back.away, 'ST');
  for (const r of chart(soccer.new).groups.flatMap(g => g.rows)) if (r.away) assert.notEqual(r.away, r.pos);
});

test('with too few to dress an eleven the board has its empty places, and with none saved it has eleven', () => {
  const s = structuredClone(soccer.mid);
  s.players.forEach((p, i) => Object.assign(p, i < 9 ? { injury: 0, energy: 80, gpa: 3 } : { injury: 2 }));
  entry.roster.setBest(s);
  const rows = chart(s).groups.flatMap(g => g.rows);
  assert.equal(rows.filter(r => r.ids[0] !== null).length, 9);
  assert.equal(rows.length, RULES.onField);
  assert.equal(chart(s).bench.length, 0);
  assert.equal(chart(s).rest.length, s.players.length - 9);
  const none = structuredClone(soccer.mid);
  none.depth = null; // fewer than seven could dress when it was last picked
  const empty = chart(none);
  assert.equal(empty.groups.flatMap(g => g.rows).length, RULES.onField);
  assert.ok(empty.groups.flatMap(g => g.rows).every(r => r.ids[0] === null));
  assert.equal(empty.rest.length, none.players.length);
});

test('“Pick my best eleven” redraws a stale eleven, says when it stands, and never during a match', () => {
  const s = structuredClone(soccer.mid);
  assert.equal(chartStands(s), true);
  assert.equal(setBestChart(s), false, 'already the best');
  const keeper = s.players.find(p => p.id === s.depth.slots[0]);
  keeper.injury = 2;
  assert.equal(chartStands(s), false, 'the starting keeper is hurt');
  assert.equal(setBestChart(s), true);
  assert.ok(!s.depth.slots.includes(keeper.id) && !keeper.starter);
  assert.equal(chartStands(s), true);
  assert.equal(entry.validSave(JSON.parse(JSON.stringify(s))), true);
  // a formation changed on Game day leaves the saved eleven out of date until it is picked again
  setPlanOf(s, 'formation', 'f433');
  assert.equal(chartStands(s), false);
  assert.equal(setBestChart(s), true);
  assert.equal(chart(s).label, '4-3-3');
  assert.throws(() => setBestChart(structuredClone(soccer.live)), /Finish the current game first/);
  assert.throws(() => setBestChart(structuredClone(soccer.finished)), /season is complete/);
  assert.equal(chartStands(soccer.live), true, 'an eleven that cannot be picked is never called stale');
});

test('“Pick my best eleven” with fewer than seven able to play says why, never that an eleven was picked', () => {
  const s = structuredClone(soccer.mid),
    hurt = s.players.slice(RULES.minPlayers - 1);
  for (const p of hurt) p.injury = 2; // six can play: a stale eleven is saved
  assert.equal(chartStands(s), false);
  assert.deepEqual(pickBestChart(s), { outcome: 'short', changed: true }, 'the stale eleven is cleared');
  assert.equal(s.depth, null);
  assert.equal(s.players.filter(p => p.starter).length, 0);
  assert.deepEqual(pickBestChart(s), { outcome: 'short', changed: false }, 'pressed again: still short');
  const ok = structuredClone(soccer.mid);
  assert.deepEqual(pickBestChart(ok), { outcome: 'stands', changed: false });
  ok.players.find(p => p.id === ok.depth.slots[0]).injury = 2;
  assert.deepEqual(pickBestChart(ok), { outcome: 'set', changed: true });
  assert.throws(() => pickBestChart(structuredClone(soccer.live)), /Finish the current game first/);
  const fb = structuredClone(football.mid);
  for (const p of fb.players.slice(10)) p.injury = 2; // football's eleven cannot be fielded by ten
  assert.equal(pickBestChart(fb).outcome, 'short');
});

test('the rating is the engine’s for the eleven, with each line’s own; none when seven cannot dress', () => {
  const r = entry.roster.rating(soccer.mid);
  assert.equal(r.team, K.match.team(soccer.mid).rating);
  assert.deepEqual(
    r.units.map(u => u.id),
    ['defense', 'midfield', 'attack'],
  );
  for (const u of r.units) assert.ok(Math.abs(u.value - r.team) < 10, `${u.id} ${u.value}`);
  // the lines' ratings weigh to the team's: the keeper is counted with the defense
  const sizes = TACTICS.formation[soccer.mid.depth.formation].label.split('-').map(Number),
    counts = [sizes[0] + 1, RULES.onField - 1 - sizes[0] - sizes.at(-1), sizes.at(-1)],
    mean = r.units.reduce((sum, u, i) => sum + u.value * counts[i], 0) / RULES.onField;
  assert.ok(Math.abs(mean - r.team) < 0.2, `${mean} against ${r.team}`);
  const few = structuredClone(soccer.mid);
  few.players.forEach((p, i) => {
    if (i >= 6) p.injury = 2;
  });
  assert.deepEqual(entry.roster.rating(few), {
    team: null,
    units: ['defense', 'midfield', 'attack'].map(id => ({ id, value: null })),
  });
});

test('a player’s attributes move with what practice has added, and his position’s own come first', () => {
  const s = structuredClone(soccer.new),
    p = s.players[0];
  assert.equal(E.ratings(p).ovr, Math.round(p.skill));
  for (const key of ATTRS) assert.equal(attrNow(p, key), p.attrs[key]);
  p.skill += 6;
  for (const key of ATTRS) assert.equal(attrNow(p, key), Math.min(99, p.attrs[key] + 6));
  assert.deepEqual(entry.player.attrs, ATTRS);
  assert.deepEqual(entry.player.keyAttrs({ pos: 'GK' }), [
    'goalkeeping',
    'positioning',
    'composure',
    'aerial',
  ]);
  assert.equal(entry.player.keyAttrs({ pos: 'ST' })[0], 'finishing');
  for (const pos of RULES.positions)
    assert.deepEqual([...entry.player.keyAttrs({ pos })].sort(), Object.keys(ROLE_WEIGHTS[pos]).sort(), pos);
  // a walk-on the shared layer added has no position yet: no NaN, and only his games to show
  const walkOn = E.addWalkOn(s, 'New Kid');
  assert.ok(Number.isFinite(E.ratings(walkOn).ovr));
  assert.ok(Number.isFinite(attrNow(walkOn, 'pace')));
  assert.deepEqual(entry.player.keyAttrs(walkOn), []);
  assert.deepEqual(
    figures(walkOn).map(f => f.key),
    ['gp'],
  );
});

test('season figures are counted totals by position: nothing before a match, an average to one decimal after', () => {
  for (const p of soccer.new.players)
    for (const f of figures(p)) assert.deepEqual([f.value, f.text], [0, null], `${p.pos} ${f.key}`);
  const s = soccer.mid,
    keeper = s.players.find(p => p.pos === 'GK' && p.games > 0),
    line = Object.fromEntries(figures(keeper).map(f => [f.key, f]));
  assert.deepEqual(Object.keys(line).slice(0, 3), ['saves', 'cleanSheets', 'avg'], 'a keeper’s card');
  assert.equal(line.saves.value, keeper.stats.saves);
  assert.equal(line.avg.value, Math.round((keeper.stats.rating / keeper.games) * 10) / 10);
  assert.match(line.avg.text, /^\d\.\d$/);
  assert.equal(statOf(keeper, 'min').value, keeper.stats.minutes);
  const striker = s.players.find(p => p.pos === 'ST' && p.games > 0);
  assert.deepEqual(
    figures(striker)
      .slice(0, entry.player.cardFigures)
      .map(f => f.key),
    ['goals', 'shots', 'avg'],
  );
  assert.equal(statOf(striker, 'goals').value, striker.stats.goals || 0);
  assert.equal(statOf(striker, 'goals').text, null);
  const shooter = s.players.find(p => p.stats.xg >= 0.1); // (less than that is written as nothing)
  assert.match(statOf(shooter, 'xg').text, /^\d+\.\d$/, 'expected goals to one decimal');
  for (const save of Object.values(soccer))
    for (const p of save.players) {
      assert.ok(figures(p).length >= 1 && figures(p).length <= 6);
      for (const f of figures(p)) assert.equal(typeof at(nameKey(entry, 'stat', f.key)), 'string', f.key);
      for (const col of [...entry.stats.first, ...entry.stats.groups.flatMap(g => g.columns)])
        assert.ok(Number.isFinite(statOf(p, col).value), `${p.name} ${col}`);
    }
});

test('Full stats’ columns are soccer’s: goals, assists, shots, xG, saves, clean sheets, tackles, cards, minutes, rating', () => {
  const columns = [...entry.stats.first, ...entry.stats.groups.flatMap(g => g.columns)];
  for (const col of [
    'gp',
    'min',
    'avg',
    'goals',
    'assists',
    'shots',
    'xg',
    'tackles',
    'saves',
    'cleanSheets',
  ])
    assert.ok(columns.includes(col), col);
  assert.ok(columns.includes('yellow') && columns.includes('red'));
  assert.equal(new Set(columns).size, columns.length);
  assert.deepEqual(
    entry.stats.groups.map(g => g.id),
    ['attack', 'defense', 'keeper', 'cards'],
  );
  for (const col of entry.stats.lower) assert.ok(columns.includes(col), col);
  assert.deepEqual(entry.stats.lower, ['conceded', 'yellow', 'red']);
});

test('the leaders are the squad’s own: nobody before a match, then each column’s best, the rating’s among regulars', () => {
  assert.ok(entry.stats.leaders(soccer.new).every(l => l.id === null && l.value === 0));
  const s = soccer.finished,
    top = entry.stats.leaders(s);
  assert.deepEqual(
    top.map(l => l.stat),
    ['goals', 'assists', 'avg', 'tackles', 'saves', 'cleanSheets'],
  );
  for (const l of top) {
    assert.equal(typeof at(nameKey(entry, 'leader', l.stat)), 'string', l.stat);
    if (l.id === null) continue;
    const who = s.players.find(p => p.id === l.id);
    assert.equal(statOf(who, l.stat).value, l.value);
    if (l.stat !== 'avg') assert.equal(l.value, Math.max(...s.players.map(p => statOf(p, l.stat).value)));
  }
  const rated = top.find(l => l.stat === 'avg'),
    best = s.players.find(p => p.id === rated.id);
  assert.match(rated.text, /^\d\.\d$/);
  assert.ok(best.games >= s.results.length / 3, 'a regular, not one good afternoon');
  // one substitute's one great match is not the season's best rating
  const t = structuredClone(s),
    sub = t.players.reduce((a, p) => (p.games < a.games ? p : a));
  Object.assign(sub, { games: 1, stats: { ...sub.stats, rating: 9.9 } });
  assert.notEqual(entry.stats.leaders(t).find(l => l.stat === 'avg').id, sub.id);
  assert.deepEqual(E.leaders(soccer.new), { ppg: null, apg: null, rpg: null, bpg: null, spg: null });
});

test('soccer’s awards: player of the season, Golden Boot, Golden Glove, most improved, players of the match', () => {
  const s = soccer.finished,
    awards = awardsOf(s);
  assert.deepEqual(
    awards.map(a => a.key),
    ['mvp', 'boot', 'glove', 'improved', 'pog'],
  );
  for (const a of awards) {
    assert.ok(s.players.some(p => p.id === a.id));
    assert.ok(a.value > 0);
    assert.equal(typeof at(nameKey(entry, 'award', a.key)), 'string');
    // a figure's line, or the plural forms of a count's ("1 tackle", "2 tackles")
    const line = at(nameKey(entry, 'awardValue', a.key));
    for (const form of typeof line === 'string' ? [line] : [line?.one, line?.other])
      assert.match(form ?? '', /\{\{v\}\}/, a.key);
  }
  const by = Object.fromEntries(awards.map(a => [a.key, a])),
    who = id => s.players.find(p => p.id === id);
  assert.equal(by.boot.value, Math.max(...s.players.map(p => p.stats.goals || 0)));
  assert.equal(who(by.boot.id).stats.goals, by.boot.value);
  assert.equal(who(by.glove.id).pos, 'GK');
  assert.equal(by.glove.value, who(by.glove.id).stats.cleanSheets);
  assert.deepEqual(awardsOf(soccer.new), []);
});

test('soccer hides the jerseys, has its own skill tree, no lessons, and none of its sessions is one of basketball’s drills', () => {
  assert.deepEqual(shownPages(soccer.mid, NAV.shop), ['recruit', 'staff', 'skills', 'gear']);
  assert.deepEqual(shownPages(soccer.mid, NAV.team), NAV.team);
  assert.deepEqual(Object.keys(hiddenPages(soccer.mid)), ['locker']);
  for (const reason of Object.values(hiddenPages(soccer.mid)))
    assert.match(at(nameKey(entry, 'hidden', reason)), /soccer/, reason);
  assert.equal(hasLessons(soccer.mid), false);
  const practice = practiceOf(soccer.mid);
  assert.equal(practice.drills, false);
  assert.deepEqual(
    practice.sessions,
    PREP.filter(k => k !== 'duel'),
    'the shared sessions without basketball’s 1v1',
  );
  for (const key of practice.named) {
    assert.ok(E.plans[key], key);
    for (const part of ['name', 'desc'])
      assert.equal(typeof at(nameKey(entry, 'prep', `${key}.${part}`)), 'string', `${key}.${part}`);
  }
  // three are earned in a playable drill of soccer's own (tests/sportDrills.test.js), so a perfect one can be
  assert.deepEqual(practice.game, ['shooting', 'defense', 'bond']);
  assert.match(at('soccer.prep.note'), /playable 3D drill/);
  assert.deepEqual(entry.noTrophies, ['fullStrength']);
});

test('the pictures are soccer’s own or a shared one with nothing of basketball in it', () => {
  for (const [key, svg] of Object.entries(entry.art.own.sessions)) assert.match(svg, /^<svg /, key);
  // the two tactics boards are drawn in the session's own colour (the scenes have theirs: soccer.screens.art.test.js)
  for (const key of entry.practice.named)
    assert.doesNotMatch(entry.art.own.sessions[key], /#[0-9a-f]{3,6}\b/i);
  assert.deepEqual(entry.art.shared, sportById('football').art.shared);
});

test('a result’s head-to-head rows read the two teams’ lines of the match', () => {
  const r = soccer.mid.results[0];
  for (const row of entry.result.rows) {
    assert.equal(typeof at(nameKey(entry, 'result', row.key)), 'string', row.key);
    for (const side of ['home', 'away']) assert.ok(Number.isFinite(row.of(r.stats[side])), row.key);
  }
  const by = Object.fromEntries(entry.result.rows.map(row => [row.key, row]));
  assert.ok(Math.abs(by.possession.of(r.stats.home) + by.possession.of(r.stats.away) - 100) < 0.01);
  assert.equal(by.shots.of(r.stats.home), r.stats.home.shots);
  assert.equal(by.fouls.lower, true);
});

test('the league table is soccer’s: three points a win, one a draw, and the record reads W–D–L', () => {
  assert.deepEqual(entry.table.points, { win: 3, draw: 1 });
  const s = soccer.finished;
  assert.deepEqual(recordOf(s), [s.wins, s.ties, s.losses]);
  assert.deepEqual(recordOf(football.mid), [football.mid.wins, football.mid.losses, football.mid.ties]);
  assert.deepEqual(recordOf(hoops.mid), [hoops.mid.wins, hoops.mid.losses]);
});

test('seven may start a match: the short roster and the grade watch count to seven, release keeps eleven', () => {
  const s = structuredClone(soccer.mid);
  assert.equal(E.startMin(s), RULES.minPlayers);
  assert.equal(E.rosterMin(s), RULES.onField);
  assert.equal(E.shortRoster(s), null);
  s.players.forEach((p, i) => {
    if (i >= 8) p.gpa = 1.5;
  });
  assert.equal(E.shortRoster(s), null, 'eight may play: no forfeit, though the eleven is short');
  s.players[7].gpa = 1.5;
  s.players[6].gpa = 1.5;
  assert.deepEqual(E.shortRoster(s), S.shortRoster(s, K.SPEC));
  assert.equal(E.shortRoster(s).need, 7);
  s.press = { week: s.week, questions: [], done: true }; // the press room is behind it
  assert.equal(E.nextStep(s).id, 'short');
  assert.equal(E.gradeWatch(s).level, 'forfeit');
  // football's and basketball's count as they did
  assert.equal(E.startMin(football.mid), 11);
  assert.equal(E.rosterMin(football.mid), 11);
  assert.equal(E.startMin(hoops.mid), E.MIN_PLAYERS);
  const four = structuredClone(hoops.mid);
  four.players.forEach((p, i) => {
    if (i >= 4) p.gpa = E.GPA_LINE - 0.1;
  });
  assert.equal(E.shortRoster(four).need, 5);
});

test('soccer’s strings: seven languages with the same keys and placeholders, applied, real translations', async () => {
  const fs = await import('node:fs'),
    strings = JSON.parse(
      fs.readFileSync(new URL('../src/sports/soccer/screens.strings.json', import.meta.url), 'utf8'),
    ),
    locales = ['en', 'es', 'zh', 'fr', 'ja', 'it', 'hi'],
    keys = Object.keys(strings.en),
    holes = text => [...text.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]).sort();
  assert.deepEqual(Object.keys(strings), locales);
  for (const locale of locales) {
    const pack = (await import(`../src/i18n/locales/${locale}.js`)).default;
    assert.deepEqual(Object.keys(strings[locale]), keys, `${locale} has the English keys`);
    for (const key of keys) {
      assert.match(key, /^soccer\./);
      assert.deepEqual(holes(strings[locale][key]), holes(strings.en[key]), `${locale} ${key}`);
      assert.equal(
        key.split('.').reduce((o, k) => o?.[k], pack),
        strings[locale][key],
        `${locale} ${key} is applied`,
      );
    }
    if (locale === 'en') continue;
    // (a stat's abbreviation may be the same in every language: only what is written out is compared)
    const words = keys.filter(k => !/^soccer\.(stat|col)\./.test(k)),
      same = words.filter(k => strings[locale][k] === strings.en[k]);
    assert.ok(same.length < words.length * 0.05, `${locale} leaves in English: ${same.join(', ')}`);
  }
  // what the entry's names resolve to is all there
  const need = [
    ...CHART_WORDS.map(word => nameKey(entry, 'chart', word)),
    nameKey(entry, 'chart', 'string.0'),
    nameKey(entry, 'chart', 'bench'),
    'soccer.data.noRoster',
    ...['courtshoes', 'speedshoes', 'shootingsleeve'].map(key => nameKey(entry, 'gear', key)),
    nameKey(entry, 'result', 'kicks'),
    nameKey(entry, 'prep', 'note'),
    ...Object.values(entry.hidden).map(reason => nameKey(entry, 'hidden', reason)),
    ...ATTRS.map(attr => nameKey(entry, 'attr', attr)),
    ...entry.positions.map(pos => nameKey(entry, 'posCard', pos)),
    ...entry.roster.groups.map(id => nameKey(entry, 'group', id)),
    ...entry.stats.groups.map(g => nameKey(entry, 'statGroup', g.id)),
    ...[...entry.stats.first, ...entry.stats.groups.flatMap(g => g.columns)].flatMap(col =>
      ['stat', 'col', 'statFull'].map(kind => nameKey(entry, kind, col)),
    ),
    ...entry.result.rows.map(row => nameKey(entry, 'result', row.key)),
    ...['draw', 'col.d', 'col.dFull', 'col.pts', 'col.ptsFull', 'note', 'record', 'reportRecord'].map(word =>
      nameKey(entry, 'table', word),
    ),
  ];
  for (const key of need) assert.ok(keys.includes(key), key);
  // and nothing in the file is left unused: every key is one of the kinds the pages build
  const kinds = new Set(keys.map(k => k.split('.')[1]));
  assert.deepEqual(
    [...kinds].sort(),
    [
      'attr',
      'award',
      'awardValue',
      'board',
      'chart',
      'col',
      'credits',
      'data',
      'ev',
      'gear',
      'group',
      'help',
      'hidden',
      'leader',
      'log',
      'posCard',
      'prep',
      'result',
      'stat',
      'statFull',
      'statGroup',
      'table',
    ].sort(),
  );
});

test('an award’s figure on the report card is in the reader’s number format, as the leaders’ are', async () => {
  try {
    assert.equal(awardFigure(8.1), '8.1');
    assert.equal(awardFigure(1234), '1,234');
    await setLanguage('fr', { persist: false });
    assert.equal(awardFigure(8.1), '8,1');
    assert.equal(awardFigure(34.6), '34,6');
    assert.equal(awardFigure(12), '12');
    // the line under the winner carries the figure so, in the count's plural form where it counts something
    assert.equal(awardValueText(entry, 'mvp', 8.1), '8,1 de note moyenne');
    assert.equal(awardValueText(entry, 'boot', 1), '1 but');
    assert.equal(awardValueText(entry, 'boot', 12), '12 buts');
  } finally {
    await setLanguage('en', { persist: false });
  }
  const screen = fs.readFileSync(new URL('../src/ui/screens/season.js', import.meta.url), 'utf8');
  assert.match(
    screen,
    /sport \? awardValueText\(sport, key, v\) : t\(`report\.value\.\$\{key\}`, \{ v \}\)/,
    'another sport’s figure is formatted; basketball’s is not',
  );
  // the scoring line too, on the card and on its picture: goals a game are "1,5–0,8" in French, not "1.5–0.8"
  assert.equal(screen.match(/t\('report\.scoring', words\.scoring\)/g)?.length, 2, 'both scoring lines');
  assert.match(screen, /pointsTable\(s\) \? perGame\(v\) : sport \? awardFigure\(v\) : v\]/);
  assert.ok(!screen.includes("t('report.scoring', { f: R.ppg"), 'no scoring line left unformatted');
});

test('the headlines read a draw as a draw, and a draw ends a run of wins or losses', () => {
  const s = soccer.mid,
    r = { ...s.results.at(-1), opponent: 'Interlake', won: false, home: 1, away: 1, tied: true },
    win = { ...r, tied: undefined, won: true, home: 2, away: 0 },
    loss = { ...r, tied: undefined, home: 0, away: 1 },
    text = (results, id) => tickerModel({ ...s, results }).items.find(x => x.id === id)?.text;
  assert.match(text([win, r], 'result'), /^Drew 1–1 (vs|at) Interlake$/);
  assert.equal(text([win, win, r], 'streak'), undefined, 'a draw is no win, so no "Won 3 in a row"');
  assert.equal(text([loss, r, r], 'streak'), undefined, 'two draws are no losing run');
  assert.equal(text([win, r, win, win], 'streak'), 'Won 2 in a row', 'the draw ends the older run');
  assert.equal(text([loss, r, loss, loss], 'streak'), 'Lost 2 in a row');
  assert.equal(text([r, win, win, win], 'streak'), 'Won 3 in a row');
});

test(
  'the saves these tests open are the ones the browser checks open (scripts/fixtures.mjs), save for save',
  LONG_ONLY,
  () => {
    const root = new URL('..', import.meta.url).pathname;
    for (const [id, theirs] of [
      ['soccer', buildSportSaves(root, 'soccer')],
      ['football', buildSportSaves(root, 'football')],
      ['basketball', buildSaves(root)],
    ])
      for (const name of ['new', 'pre', 'mid', 'live', 'finished']) {
        const ours = lazySaves(id)[name];
        if (ours) assert.deepEqual(ours, theirs[name], `${id} ${name}`);
      }
  },
);
