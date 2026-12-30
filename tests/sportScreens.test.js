// What the shared coaching screens read of a sport (src/sports/screens.js, docs/multisport/screens.md): basketball's
// part says what its pages have always done, football's is its depth chart, attributes, figures, leaders and awards,
// and the engine's guards for another sport's save leave a basketball save exactly as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { PREP } from '../src/prepPlan.js';
import { t } from '../src/i18n/index.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import {
  sportEntry,
  otherSport,
  nameKey,
  hiddenPages,
  shownPages,
  hasLessons,
} from '../src/sports/screens.js';
import {
  practiceOf,
  awardsOf,
  CHART_WORDS,
  adoptNewcomers,
  gearNameKey,
  titleCount,
} from '../src/sports/screens.js';
import { titleMatchup } from '../src/title.js';
import * as S from '../src/sports/season.js';
import * as F from '../src/sports/football/season.js';
import { RULES } from '../src/sports/football/rules.js';
import { ATTRS, OFFENSE, DEFENSE } from '../src/sports/football/players.js';
import {
  attrNow,
  chart,
  chartStands,
  setBestChart,
  figures,
  statOf,
} from '../src/sports/football/screens.js';
import { NAV } from '../src/ui/nav.js';
import { LEADER_STATS } from '../src/ui/views/standings.js';
import { buildSaves, buildSportSaves } from '../scripts/fixtures.mjs';
import en from '../src/i18n/locales/en.js';
import { EVENTS, resolveEvent } from '../src/events.js';
import { logText } from '../src/narrative.js';
import { gearBody, gearCard } from '../src/gearView.js';
import { createSettingsDialog } from '../src/settingsDialog.js';
import { openSport } from '../src/sports/saves.js';
import { glyphImage } from '../src/ui/art.js';
import { sportChipsHtml } from '../src/ui/views/sportProfile.js';
import { esc } from '../src/ui/html.js';

const root = new URL('..', import.meta.url).pathname;
const hoops = buildSaves(root),
  football = buildSportSaves(root, 'football');
const entry = sportById('football');
const at = key => key.split('.').reduce((o, k) => o?.[k], en);

test('a save’s sport: none is basketball, football’s is football, an unknown one falls back to basketball', () => {
  assert.equal(sportEntry(hoops.mid).id, 'basketball');
  assert.equal(sportEntry(football.mid).id, 'football');
  assert.equal(sportEntry({ sport: 'curling' }).id, 'basketball');
  assert.equal(sportEntry(null).id, 'basketball');
  assert.equal(otherSport(hoops.mid), null);
  assert.equal(otherSport(football.mid), entry);
});

test('basketball’s part says what its pages do: five start, every session and page, the engine’s awards', () => {
  const b = sportById('basketball');
  assert.equal(b.roster.starters, E.MIN_PLAYERS);
  assert.deepEqual(b.stats.leaders, LEADER_STATS);
  assert.deepEqual(b.practice.sessions, PREP);
  assert.equal(b.practice.drills, true);
  assert.deepEqual(hiddenPages(hoops.mid), {});
  for (const pages of Object.values(NAV)) assert.deepEqual(shownPages(hoops.mid, pages), pages);
  assert.equal(hasLessons(hoops.mid), true);
  assert.deepEqual(awardsOf(hoops.finished), E.awards(hoops.finished));
  assert.deepEqual(awardsOf(hoops.finished), E.seasonReport(hoops.finished).awards);
});

test('football hides the jerseys, has its own skill tree, no lessons, and none of its sessions is one of basketball’s drills', () => {
  assert.deepEqual(shownPages(football.mid, NAV.shop), ['recruit', 'staff', 'skills', 'gear']);
  assert.deepEqual(Object.keys(hiddenPages(football.mid)), ['locker']);
  assert.deepEqual(shownPages(football.mid, NAV.team), NAV.team);
  // a hidden page's reason is in the sport's own words (<names>.hidden.<reason>)
  for (const reason of Object.values(hiddenPages(football.mid)))
    assert.equal(typeof at(nameKey(entry, 'hidden', reason)), 'string', reason);
  assert.equal(hasLessons(football.mid), false);
  const practice = practiceOf(football.mid);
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
});

test('the depth chart: eleven and eleven by slot, the specialists, and every player has a place or is listed', () => {
  const s = football.mid,
    c = chart(s),
    [off, def, special] = c.groups;
  assert.deepEqual(
    c.groups.map(g => g.id),
    entry.roster.groups,
  );
  assert.deepEqual(
    off.rows.map(r => r.pos),
    OFFENSE,
  );
  assert.deepEqual(
    def.rows.map(r => r.pos),
    DEFENSE,
  );
  assert.deepEqual(
    special.rows.map(r => r.pos),
    ['K', 'P', 'KR'],
  );
  assert.deepEqual(
    off.rows.map(r => r.ids[0]),
    s.depth.off,
  );
  assert.deepEqual(
    def.rows.map(r => r.ids[0]),
    s.depth.def,
  );
  assert.deepEqual(
    special.rows.map(r => r.ids[0]),
    [s.depth.k, s.depth.p, s.depth.kr],
  );
  assert.equal(entry.roster.starters, RULES.onField);
  for (const g of c.groups)
    for (const r of g.rows) {
      assert.equal(r.ids.length, entry.roster.strings);
      assert.ok(r.n >= 1 && r.n <= r.of);
    }
  // within a group nobody stands in two slots, and a reserve plays the slot's own position, the better one first
  const byId = id => s.players.find(p => p.id === id);
  for (const g of [off, def]) {
    const ids = g.rows.flatMap(r => r.ids).filter(x => x !== null);
    assert.equal(new Set(ids).size, ids.length, g.id);
    for (const r of g.rows) {
      const [, second, third] = r.ids.map(id => (id === null ? null : byId(id)));
      if (second) assert.equal(second.pos, r.pos);
      if (second && third) assert.ok(second.skill >= third.skill);
    }
  }
  const placed = new Set(c.groups.flatMap(g => g.rows.flatMap(r => r.ids)));
  for (const p of s.players) assert.ok(placed.has(p.id) || c.rest.includes(p.id), p.name);
});

test('a starter who is released leaves his slot empty; one out of position is marked with his own', () => {
  const s = structuredClone(football.mid),
    qb = s.depth.off[0];
  s.players = s.players.filter(p => p.id !== qb);
  const row = chart(s).groups[0].rows[0];
  assert.equal(row.ids[0], null);
  assert.equal(row.away, null);
  const t = structuredClone(football.mid);
  t.depth.off[5] = t.depth.off[2]; // a wide receiver at tight end
  assert.equal(chart(t).groups[0].rows[5].away, 'WR');
  assert.equal(chart(football.new).groups[0].rows[0].away, null);
});

test('“Set my best depth chart” redraws a stale chart, says when it already stands, and never during a game', () => {
  const s = structuredClone(football.mid);
  assert.equal(chartStands(s), true);
  assert.equal(setBestChart(s), false, 'already the best');
  const qb = s.players.find(p => p.id === s.depth.off[0]);
  qb.injury = 2;
  assert.equal(chartStands(s), false, 'the starting quarterback is hurt');
  assert.equal(setBestChart(s), true);
  assert.ok(!s.depth.off.includes(qb.id) && !qb.starter);
  assert.equal(chartStands(s), true);
  assert.equal(entry.validSave(JSON.parse(JSON.stringify(s))), true);
  assert.throws(() => setBestChart(structuredClone(football.live)), /Finish the current game first/);
  assert.throws(() => setBestChart(structuredClone(football.finished)), /season is complete/);
  assert.equal(chartStands(football.live), true, 'a chart that cannot be set is never called stale');
});

test('the chart’s rating is the engine’s team rating, with each eleven’s own', () => {
  const r = entry.roster.rating(football.mid);
  assert.equal(r.team, F.match.team(football.mid).rating);
  assert.deepEqual(
    r.units.map(u => u.id),
    ['offense', 'defense'],
  );
  for (const u of r.units) assert.ok(Math.abs(u.value - r.team) < 6, `${u.id} ${u.value}`);
  const few = structuredClone(football.mid);
  few.players.forEach((p, i) => {
    if (i >= 8) p.injury = 2;
  });
  assert.deepEqual(entry.roster.rating(few), {
    team: null,
    units: [
      { id: 'offense', value: null },
      { id: 'defense', value: null },
    ],
  });
});

test('a player’s rating is his saved skill, and his attributes move with what practice has added', () => {
  const s = structuredClone(football.new),
    p = s.players[0];
  assert.equal(E.ratings(p).ovr, Math.round(p.skill));
  for (const key of ATTRS) assert.equal(attrNow(p, key), p.attrs[key]);
  p.skill += 6;
  assert.equal(E.ratings(p).ovr, Math.round(p.skill0 + 6));
  for (const key of ATTRS) assert.equal(attrNow(p, key), Math.min(99, p.attrs[key] + 6));
  assert.deepEqual(entry.player.keyAttrs({ pos: 'QB' }), ['passing', 'awareness', 'agility']);
  // a walk-on the shared layer added has no position yet: basketball's ratings stand in, with no NaN
  const walkOn = E.addWalkOn(s, 'New Kid');
  assert.ok(Number.isFinite(E.ratings(walkOn).ovr));
  assert.ok(Number.isFinite(attrNow(walkOn, 'speed')));
  assert.deepEqual(
    figures(walkOn).map(f => f.key),
    ['gp'],
  );
});

test('season figures by position are counted totals, never estimates: nothing before a game, no NaN after', () => {
  for (const p of football.new.players)
    for (const f of figures(p)) assert.equal(f.value, 0, `${p.pos} ${f.key}`);
  const qb = football.mid.players.find(p => p.id === football.mid.depth.off[0]),
    line = Object.fromEntries(figures(qb).map(f => [f.key, f]));
  assert.equal(line.passYds.value, qb.stats.passYds);
  assert.equal(line.cmp.text, `${qb.stats.cmp}/${qb.stats.att}`);
  assert.equal(statOf(qb, 'fg').text, null, 'no attempts: no made-of line');
  for (const s of Object.values(football))
    for (const p of s.players)
      for (const g of entry.stats.groups)
        for (const col of [...entry.stats.first, ...g.columns])
          assert.ok(Number.isFinite(statOf(p, col).value), `${p.name} ${col}`);
  for (const p of football.mid.players) {
    assert.ok(figures(p).length >= 1 && figures(p).length <= 6);
    for (const f of figures(p)) assert.equal(typeof at(nameKey(entry, 'stat', f.key)), 'string', f.key);
  }
});

test('the leaders are the roster’s own totals: nobody before a game, then the top of each column', () => {
  assert.ok(entry.stats.leaders(football.new).every(l => l.id === null && l.value === 0));
  const top = entry.stats.leaders(football.mid);
  assert.equal(top.length, 6);
  for (const l of top) {
    assert.equal(typeof at(nameKey(entry, 'leader', l.stat)), 'string', l.stat);
    if (l.id === null) continue;
    const best = Math.max(...football.mid.players.map(p => statOf(p, l.stat).value));
    assert.equal(l.value, best, l.stat);
    assert.equal(
      statOf(
        football.mid.players.find(p => p.id === l.id),
        l.stat,
      ).value,
      best,
    );
  }
  // the shared engine's own leaders and lines never hand another sport an estimate
  assert.deepEqual(E.leaders(football.new), { ppg: null, apg: null, rpg: null, bpg: null, spg: null });
  for (const line of Object.values(E.estimateLines(football.new)))
    for (const v of Object.values(line)) assert.ok(v === null || v === true || v === 0);
});

test('football’s awards name players of the roster, each with a title and a value line in the locales', () => {
  const awards = awardsOf(football.finished);
  assert.deepEqual(
    awards.map(a => a.key),
    ['mvp', 'defense', 'improved', 'pog'],
  );
  for (const a of awards) {
    assert.ok(football.finished.players.some(p => p.id === a.id));
    assert.ok(a.value > 0);
    assert.equal(typeof at(nameKey(entry, 'award', a.key)), 'string');
    // a figure's line, or the plural forms of a count's ("1 tackle", "2 tackles")
    const line = at(nameKey(entry, 'awardValue', a.key));
    for (const form of typeof line === 'string' ? [line] : [line?.one, line?.other])
      assert.match(form ?? '', /\{\{v\}\}/, a.key);
  }
  assert.deepEqual(awardsOf(football.new), []);
});

test('fewer than eleven may play: the shared pages count to football’s minimum, basketball’s to five', () => {
  const s = structuredClone(football.mid);
  assert.equal(E.shortRoster(s), null);
  s.players.forEach((p, i) => {
    if (i >= 10) p.gpa = 1.5;
  });
  assert.deepEqual(E.shortRoster(s), S.shortRoster(s, F.SPEC));
  assert.equal(E.shortRoster(s).need, 11);
  s.press = { week: s.week, questions: [], done: true }; // the press room is behind it
  assert.equal(E.nextStep(s).id, 'short');
  assert.equal(E.gradeWatch(s).level, 'forfeit');
  const b = structuredClone(hoops.short);
  assert.equal(E.shortRoster(b).need, 5);
});

test('a playoff opponent is rated the same by the shared engine and the season layer', () => {
  const s = structuredClone(football.finished);
  s.finished = false;
  for (let week = 0; week < s.schedule.length; week++) {
    s.week = week;
    assert.equal(E.opponent(s).rating, S.nextOpponent(s).rating, `week ${week}`);
  }
});

test('the guards are for another sport only: a basketball save’s ratings, lines and leaders are untouched', () => {
  const s = hoops.pre,
    p = s.players[0];
  assert.equal(p.pos, undefined);
  assert.equal(p.attrs, undefined);
  assert.equal(E.ratings(p).attrs.length, 3);
  assert.equal(E.leaders(s).est, true);
  assert.ok(Object.values(E.estimateLines(s)).every(l => l.ppg > 0));
});

test('the screens’ strings: seven languages with the same keys and placeholders, applied, and every one used', async () => {
  const fs = await import('node:fs'),
    read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8'),
    strings = JSON.parse(read('../src/sports/screens.strings.json')),
    locales = ['en', 'es', 'zh', 'fr', 'ja', 'it', 'hi'],
    keys = Object.keys(strings.en),
    holes = text => [...text.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]).sort();
  assert.deepEqual(Object.keys(strings), locales);
  for (const locale of locales) {
    const pack = (await import(`../src/i18n/locales/${locale}.js`)).default;
    assert.deepEqual(Object.keys(strings[locale]), keys, `${locale} has the English keys`);
    for (const key of keys) {
      assert.match(key, /^(sportScreens|football)\./);
      assert.deepEqual(holes(strings[locale][key]), holes(strings.en[key]), `${locale} ${key}`);
      assert.equal(
        key.split('.').reduce((o, k) => o?.[k], pack),
        strings[locale][key],
        `${locale} ${key} is applied`,
      );
    }
    if (locale === 'en') continue;
    // (a stat's abbreviation is the same in every language: only what is written out is compared)
    const words = keys.filter(k => !/^football\.(stat|col|slot)\./.test(k)),
      same = words.filter(k => strings[locale][k] === strings.en[k]);
    assert.ok(same.length < words.length * 0.05, `${locale} leaves in English: ${same.join(', ')}`);
  }
  // every shared key is named by a page, whole or as the stem of a key built at run time
  const dir = new URL('../src/', import.meta.url),
    files = fs
      .readdirSync(dir, { recursive: true })
      .filter(f => /\.js$/.test(f) && !f.startsWith('i18n'))
      .map(f => fs.readFileSync(new URL(f, dir), 'utf8'))
      .join('\n');
  const BUILT = ['sportScreens.pace.', 'sportScreens.reportForfeits.', 'sportScreens.reportPractice.'];
  for (const key of keys.filter(k => k.startsWith('sportScreens.'))) {
    const stem = BUILT.find(b => key.startsWith(b));
    assert.ok(
      files.includes(`'${key}'`) || (stem && files.includes(stem.slice(0, -1))),
      `${key} is not used`,
    );
  }
  // the shared words are every other sport's, so none of them is football's: soccer registers its own block
  for (const key of keys.filter(k => k.startsWith('sportScreens.')))
    assert.doesNotMatch(
      strings.en[key].replace(/\{\{\w+\}\}/g, ''), // its words, not its placeholders
      /football|depth chart|side of the ball|\bstring\b|kick returner|quarterback/i,
      `${key} is football's: "${strings.en[key]}"`,
    );
  // and football's own are the ones its entry's names resolve to
  const kinds = new Set(keys.filter(k => k.startsWith('football.')).map(k => k.split('.')[1]));
  assert.deepEqual([...kinds].sort(), [
    'attr',
    'award',
    'awardValue',
    'chart',
    'col',
    'group',
    'help',
    'hidden',
    'leader',
    'prep',
    'result',
    'slot',
    'slotFull',
    'stat',
    'statFull',
    'statGroup',
  ]);
  // the chart's words, a string's name for each string it shows, Help's own tab and each hidden page's reason; Help
  // is football's own (tests/football.screens.help.test.js), so it has no note that its guide is basketball's
  for (const word of CHART_WORDS) assert.ok(keys.includes(nameKey(entry, 'chart', word)), word);
  for (let i = 0; i < entry.roster.strings; i++)
    assert.ok(keys.includes(nameKey(entry, 'chart', `string.${i}`)), `string ${i}`);
  assert.ok(keys.includes(entry.help.tabName('chart')));
  assert.ok(!keys.includes(nameKey(entry, 'help', 'note')), 'no note that Help is basketball’s');
  for (const reason of Object.values(entry.hidden))
    assert.ok(keys.includes(nameKey(entry, 'hidden', reason)), reason);
  for (const attr of ATTRS) assert.ok(keys.includes(`football.attr.${attr}`), attr);
  for (const col of [...entry.stats.first, ...entry.stats.groups.flatMap(g => g.columns)])
    for (const kind of ['stat', 'col', 'statFull']) assert.ok(keys.includes(`football.${kind}.${col}`), col);
  for (const row of entry.result.rows) assert.ok(keys.includes(`football.result.${row.key}`), row.key);
});

// The inbox's events read playing time from the box score: another sport's season layer keeps every player's
// `minutes` at 0, so "a player wants minutes" is one who sits on the bench and has played no game, and "not enough
// shots" (a basketball scorer's complaint, which a lineman or a keeper would never make) is not asked.
test('the inbox: a sport player who wants minutes has played no game; only a soccer forward asks for more shots', () => {
  const bench = EVENTS.find(e => e.id === 'bench'),
    shots = EVENTS.find(e => e.id === 'shots');
  for (const sport of ['football', 'soccer']) {
    const s = structuredClone(buildSportSaves(root, sport).mid);
    s.players.forEach(p => (p.morale = 60));
    const idle = s.players.filter(p => !p.starter && !(p.games > 0));
    assert.ok(
      idle.length && s.players.every(p => p.minutes === 0),
      `${sport}: the fixture has some who sat out`,
    );
    assert.equal(bench.when(s), true);
    for (let h = 0; h < 40; h++) {
      const who = s.players.find(p => p.id === bench.params(s, h).pid);
      assert.ok(!who.starter && !(who.games > 0), `${sport}: ${who.name} has played ${who.games} games`);
    }
    idle.forEach(p => (p.games = 1));
    assert.equal(bench.when(s), false, `${sport}: everybody has played`);
    assert.equal(shots.when(s), sport === 'soccer', `${sport}: who asks for shots`);
    for (let h = 0; h < 40 && sport === 'soccer'; h++)
      assert.ok(['ST', 'W', 'AM'].includes(s.players.find(p => p.id === shots.params(s, h).pid).pos));
  }
  const s = structuredClone(hoops.mid);
  assert.equal(shots.when(s), true, 'basketball’s, as it was');
  s.players.forEach(p => (p.morale = 60));
  assert.equal(
    bench.when(s),
    s.players.some(p => p.minutes === 0),
  );
});

// The inbox's walk-on joins as the shared layer adds any player (engine.js addWalkOn: no sport position). Once the
// coach has chosen, the sport gives him his position and attributes at once (its roster.adopt), so his profile and his
// rating are the sport's from then on, not "No position yet" and basketball's OVR until the next kickoff.
test('a walk-on signed from the inbox has the sport’s position and attributes at once', () => {
  for (const sport of ['football', 'soccer']) {
    const s = structuredClone(buildSportSaves(root, sport).mid),
      chart = JSON.stringify(s.depth),
      starters = s.players.filter(p => p.starter).map(p => p.id);
    s.tokens = 1000;
    s.pendingEvent = { id: 'walkon', params: { name: 'Eli Navarro', cost: 120 } };
    resolveEvent(s, 0);
    const walkOn = s.players.find(p => p.name === 'Eli Navarro');
    assert.ok(walkOn && !walkOn.pos, `${sport}: he joins as the shared layer adds him`);
    adoptNewcomers(s);
    assert.ok(sportById(sport).positions.includes(walkOn.pos), `${sport}: ${walkOn.pos}`);
    assert.equal(walkOn.position, walkOn.pos);
    assert.ok(Object.keys(walkOn.attrs).length > 0, `${sport}: his attributes`);
    assert.equal(
      JSON.stringify(s.depth),
      chart,
      `${sport}: the chart is left as it was (it is picked at kickoff)`,
    );
    assert.deepEqual(
      s.players.filter(p => p.starter).map(p => p.id),
      starters,
    );
    assert.ok(sportById(sport).validSave(JSON.parse(JSON.stringify(s))), `${sport}: still a valid save`);
  }
  const hoops2 = structuredClone(hoops.mid),
    before = JSON.stringify(hoops2);
  adoptNewcomers(hoops2);
  assert.equal(JSON.stringify(hoops2), before, 'basketball’s players need nothing');
  const postgame = fs.readFileSync(new URL('../src/ui/postgame.js', import.meta.url), 'utf8');
  assert.match(
    postgame,
    /resolveEvent\(state, i\);\s*adoptNewcomers\(state\);[^\n]*\n\s*save\(\);/,
    'the inbox adopts him as it closes',
  );
});

// The shared layer marks a player whose height it does not know with the word "Tryout" (engine.js addWalkOn, and a
// prospect in sports/season.js): basketball's profile estimates one (engine.js bio), and another sport's showed the
// word as his height ("HEIGHT TRYOUT", untranslated). A signed prospect keeps the height his sport gave him, a walk-on
// gets one with his position, and the profile names no height it does not have.
test('a signed tryout and an inbox walk-on have a height, and the profile never shows the placeholder as one', () => {
  const HEIGHT = /^\d' \d{1,2}"$/;
  for (const sport of ['football', 'soccer']) {
    // Arrange
    const s = structuredClone(buildSportSaves(root, sport).new),
      spec = sportById(sport),
      prospect = s.pool[0];
    s.tokens = 5000;

    // Act: a prospect signs; a walk-on joins from the inbox; an older save's signing still has the placeholder
    E.recruit(s, prospect.id);
    const signedAtOnce = s.players.find(p => p.id === prospect.id).height; // before adoptNewcomers can make one up
    s.pendingEvent = { id: 'walkon', params: { name: 'Eli Navarro', cost: 120 } };
    resolveEvent(s, 0);
    adoptNewcomers(s);
    const signed = s.players.find(p => p.id === prospect.id),
      walkOn = s.players.find(p => p.name === 'Eli Navarro'),
      old = structuredClone(s);
    old.players.find(p => p.id === prospect.id).height = 'Tryout';
    const before = sportChipsHtml(
      spec,
      old.players.find(p => p.id === prospect.id),
      false,
    );
    adoptNewcomers(old);

    // Assert
    assert.match(prospect.height, HEIGHT, `${sport}: the pool's prospect has a real height`);
    assert.equal(signedAtOnce, prospect.height, `${sport}: signing alone keeps the prospect's own height`);
    assert.match(signed.height, HEIGHT, `${sport}: the prospect's own height`);
    assert.match(walkOn.height, HEIGHT, `${sport}: the walk-on's`);
    assert.ok(spec.validSave(JSON.parse(JSON.stringify(s))), `${sport}: still a valid save`);
    assert.ok(sportChipsHtml(spec, signed, false).includes(`${t('rv.height')}</small>${esc(signed.height)}`));
    assert.doesNotMatch(before, /Tryout/, `${sport}: no "Tryout" as a height`);
    assert.ok(!before.includes(t('rv.height')), `${sport}: no height chip for a height not known`);
    assert.match(
      old.players.find(p => p.id === prospect.id).height,
      HEIGHT,
      `${sport}: an old save's, at once`,
    );
  }
});

// Film study in another sport: it has no opponent styles (its rail shows a rating), so its log says what was studied,
// never "the opponent's preferred style". The entry stays a film session (k 'scout') for the Journal's plates.
test('film study in a sport names the opponent studied, never a preferred style', () => {
  for (const sport of ['football', 'soccer']) {
    const s = structuredClone(buildSportSaves(root, sport).mid);
    s.scouted = false;
    s.tokens = 1000;
    E.scout(s);
    const entry = s.log[0],
      opp = s.schedule[s.week].opponent;
    assert.equal(entry.k, 'scout');
    assert.doesNotMatch(entry.text, /style/, entry.text);
    // (soccer says what it does: the opponent plays the next match a few rating points weaker)
    assert.equal(
      logText(entry, s),
      sport === 'soccer'
        ? `Film study on ${opp}: their strength is lower in the next match.`
        : `Film study on ${opp}: tactical reads improved.`,
    );
    assert.ok(sportById(sport).validSave(JSON.parse(JSON.stringify(s))));
  }
  const s = structuredClone(hoops.mid);
  s.scouted = false;
  s.tokens = 1000;
  E.scout(s);
  assert.equal(
    logText(s.log[0], s),
    'Film study revealed the opponent’s preferred style. Tactical reads improved.',
  );
});

// The Gear page in another sport: basketball's court shoes and shooter's sleeve go by sport-neutral names there (on the
// cards, the loadout and in the log the toast and Journal read); the rest are any sport's, and basketball keeps its own.
test('another sport’s Gear page and log name no basketball shoes or shooter’s sleeve', () => {
  for (const sport of ['football', 'soccer']) {
    const s = structuredClone(buildSportSaves(root, sport).mid),
      p = s.players[0],
      // soccer has its own names for the three (screens.test); football the shared ones
      [pro, speed, sleeve] = ['courtshoes', 'speedshoes', 'shootingsleeve'].map(key =>
        t(gearNameKey(s, key)),
      );
    if (sport === 'football')
      assert.deepEqual([pro, speed, sleeve], ['Pro cleats', 'Speed cleats', 'Performance sleeve']);
    s.tokens = 5000;
    s.match = null;
    assert.equal(gearCard(s, p, E.gearItem('courtshoes')).name, pro);
    assert.equal(gearCard(s, p, E.gearItem('speedshoes')).name, speed);
    assert.equal(gearCard(s, p, E.gearItem('shootingsleeve')).name, sleeve);
    assert.equal(gearCard(s, p, E.gearItem('compression')).name, 'Compression sleeve');
    E.buyGear(s, 'courtshoes', p.id);
    E.buyGear(s, 'shootingsleeve', p.id);
    const page = gearBody(s, p.id);
    assert.doesNotMatch(page, /Court Pro|Fastbreak|Shooter/, sport);
    assert.ok(page.includes(pro));
    assert.equal(logText(s.log[0], s), `Equipped ${sleeve} on ${p.name}.`);
    assert.equal(logText(s.log[1], s), `Bought ${sleeve} for 160 tokens.`);
    assert.ok(sportById(sport).validSave(JSON.parse(JSON.stringify(s))));
  }
  const s = structuredClone(hoops.mid),
    p = s.players[0];
  assert.equal(gearCard(s, p, E.gearItem('courtshoes')).name, 'Court Pro shoes');
  assert.equal(
    logText({ k: 'gearBuy', p: { item: 'courtshoes', cost: 180 } }, s),
    'Bought Court Pro shoes for 180 tokens.',
  );
  assert.equal(
    logText({ k: 'gearBuy', p: { item: 'courtshoes', cost: 180 } }),
    'Bought Court Pro shoes for 180 tokens.',
  );
  // the toast, the Journal's lines and the prep notes read the log with the save, so they say the sport's names
  const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.match(read('../src/ui/toast.js'), /logText\(state\.log\[0\], state\)/);
  assert.doesNotMatch(read('../src/ui/views/journal.js'), /logText\([^,)]*\)/);
  assert.match(read('../src/ui/screens/season.js'), /trailHtml\(rows, state\)/);
});

// Settings > Sound in another sport lists only the sounds its pages can make: the basket, the three, the rim, the block,
// the steal, the crowd's cheer and groan at a play and the timeout huddle's bells are basketball's game alone.
test('Settings > Sound lists no basketball-only sounds in another sport', () => {
  globalThis.CSS ??= { escape: String };
  globalThis.document ??= { activeElement: null };
  const page = sport => {
    let shown = '';
    openSport(sport);
    const modal = { open: true, addEventListener() {}, querySelector: () => null, contains: () => true };
    createSettingsDialog({ modal, show: h => (shown = h), notify() {}, onKeysChange() {} }).open('sound');
    return shown;
  };
  const COURT = ['swish', 'three', 'rim', 'block', 'steal', 'cheer', 'groan', 'timeout'];
  try {
    for (const sport of ['football', 'soccer']) {
      const html = page(sport);
      for (const k of COURT) assert.ok(!html.includes(`"sound.${k}"`), `${sport}: ${k}`);
      for (const k of ['whistle', 'victory', 'crowd', 'uiClick'])
        assert.ok(html.includes(`"sound.${k}"`), `${sport}: ${k}`);
    }
    const html = page('basketball');
    for (const k of COURT) assert.ok(html.includes(`"sound.${k}"`), `basketball: ${k}`);
  } finally {
    openSport('basketball');
  }
});

// The tokens tile's coin is a rendered basketball: another sport shows the coin's plain SVG (as when the render fails).
test('the tokens coin is a plain coin in another sport', () => {
  assert.match(glyphImage('coin', '<circle/>', 'gb-coin'), /<picture/);
  const plain = glyphImage('coin', '<circle/>', 'gb-coin', true);
  assert.doesNotMatch(plain, /<picture/);
  assert.match(plain, /class="art-glyph no-img"/);
  // the bar's and Home's coin is one, drawn for the page's sport (markup.js needs a page, so it is read, not run)
  const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.match(
    read('../src/ui/markup.js'),
    /glyphImage\('coin', NAV_GLYPHS\.coin, cls, pageSport\(\) !== DEFAULT_SPORT\)/,
  );
  for (const f of ['../src/ui/shell.js', '../src/ui/screens/hub.js'])
    assert.match(read(f), /tokenCoin\('\w+-coin'\)/, f);
});

// Help > Data & saves in another sport: its schedule is real but its players are fictional (its snapshot lists none),
// so the tab says so and has no "0 real KingCo players" chip.
test('Help’s Data & saves tab says another sport’s players are fictional and counts none', () => {
  const src = fs.readFileSync(new URL('../src/ui/handbook.js', import.meta.url), 'utf8'),
    tab = src.slice(src.indexOf("'hb.ds.") - 200, src.indexOf("t('hb.ds.note'"));
  assert.match(tab, /t\(fictional \? 'hb\.ds\.sportLead' : 'hb\.ds\.lead'\)/);
  assert.match(tab, /\.\.\.\(fictional\s*\?\s*\[\]\s*:\s*\[\s*\[[^\]]*t\('hb\.ds\.players'\)\],?\s*\]\)/);
  assert.equal(en.hb.ds.sportLead, 'Real schedule; fictional players. Your season is a simulation.');
  for (const sport of ['football', 'soccer'])
    for (const lv of Object.values(
      JSON.parse(fs.readFileSync(`${root}public/data/${sport}.json`, 'utf8')).levels,
    ))
      assert.equal(lv.players.length, 0, `${sport}: the snapshot lists no players`);
});

// The title's lead tile says which game of how many is next. Before a season exists, title.js titleMatchup counts the
// level's published games, but another sport's season adds its playoff rounds to them (season.js createSeason), so the
// title counts the games of the season it would start (the title's preview: titleCount), and "Game 1 of 10" on the
// title is still "Game 1 of 10" on the hub once the season has started. Basketball's count is titleMatchup's, as it was.
test('another sport’s title counts the games of the season it would start, as its hub then does', () => {
  for (const sport of ['football', 'soccer']) {
    const entry = sportById(sport),
      data = JSON.parse(fs.readFileSync(`${root}public/${entry.dataUrl}`, 'utf8'));
    for (const level of Object.keys(E.DIFFICULTIES)) {
      const before = titleCount(titleMatchup(null, data, level), entry.createGame(data, 'Coach', level, 1)),
        after = titleMatchup(entry.createGame(data, 'Taylor', level, 7), data, level);
      assert.equal(
        before.games,
        after.games,
        `${sport} ${level}: as many games before the start as after it`,
      );
      assert.deepEqual(
        [before.game, before.opponent, before.continuing],
        [1, after.opponent, false],
        `${sport} ${level}: the same first game, not yet a season`,
      );
      const under = titleMatchup(entry.createGame(data, 'Taylor', level, 7), data, level);
      assert.equal(
        titleCount(under, entry.createGame(data, 'Coach', level, 1)),
        under,
        'a season counts its own',
      );
    }
  }
  const kangs = JSON.parse(fs.readFileSync(`${root}public/data/kangs.json`, 'utf8'));
  for (const level of Object.keys(E.DIFFICULTIES)) {
    const own = titleMatchup(null, kangs, level);
    assert.equal(
      titleCount(own, E.createGame(kangs, 'Coach', level, 1)),
      own,
      `basketball ${level}: as it was`,
    );
  }
  const landing = fs.readFileSync(`${root}src/ui/screens/landing.js`, 'utf8');
  assert.match(landing, /titleCount\(m, titlePreview\(level\)\)/, 'the title and its start form count so');
  assert.equal(landing.split('matchupOf(').length, 3, 'the lead tile and the start form’s level both');
  assert.equal(landing.split('titleMatchup(').length, 2, 'and nothing else on the title counts');
});
