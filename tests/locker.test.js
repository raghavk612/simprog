import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { CORE_KITS, SPECIAL_KITS, ALL_KITS, KITS, gymColors } from '../src/kits.js';
import { lockerBody, lockerFace, kitCards } from '../src/locker.js';
import { tierOf, weekTrend } from '../src/tiers.js';
import { t } from '../src/i18n/index.js';
import { lazySaves } from './fixtures/lazySaves.mjs';
// Locker-room upgrades: special jerseys earned in the season, the morale history behind the mood board, and the save checks that go with them.
const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const fresh = (seed = 21, diff = 'elite') => {
  const s = E.createGame(data, 'Locker', diff, seed);
  E.autoLineup(s);
  return s;
};
const win = won => ({
  won,
  home: 70,
  away: 60,
  opponent: 'X',
  date: '1/1/2027',
  events: [],
  ripples: [],
  box: {},
});
// A state whose results are filled in directly, so the rules can be checked without playing the games.
const withResults = (wins, week = wins.length, diff = 'elite') => {
  const s = fresh(5, diff);
  s.results = wins.map(win);
  s.week = week;
  return s;
};
const verdict = s => {
  try {
    return E.validSave(s);
  } catch {
    return 'threw';
  }
};

test('kit lists: three always-available kits, three special kits, a palette and gym colours for each', () => {
  assert.deepEqual(CORE_KITS, ['home', 'away', 'alternate']);
  assert.deepEqual(SPECIAL_KITS, ['throwback', 'seniornight', 'blackout']);
  for (const k of ALL_KITS) {
    assert.ok(KITS[k], k);
    for (const f of ['body', 'dark', 'trim', 'ink', 'accent'])
      assert.match(KITS[k][f], /^#[0-9a-f]{6}$/i, `${k}.${f}`);
    const [bg, fg] = gymColors(k, '#e9b858');
    assert.match(bg, /^#[0-9a-f]{6}$/i);
    assert.match(fg, /^#[0-9a-f]{6}$/i);
  }
  assert.equal(
    new Set(ALL_KITS.map(k => gymColors(k)[0] + gymColors(k)[1])).size,
    ALL_KITS.length,
    'every kit looks different in the gym',
  );
});
test('a new season has no special kits and wears the home kit', () => {
  const s = fresh();
  assert.equal(s.kit, 'home');
  assert.equal(s.unlockedKits, undefined);
  assert.deepEqual(E.earnedKits(s), []);
  for (const k of CORE_KITS) assert.equal(E.kitUnlocked(s, k), true);
  for (const k of SPECIAL_KITS) assert.equal(E.kitUnlocked(s, k), false);
});
test('Throwback needs five wins in a row', () => {
  assert.ok(!E.earnedKits(withResults([1, 1, 1, 1])).includes('throwback'));
  assert.ok(E.earnedKits(withResults([1, 1, 1, 1, 1])).includes('throwback'));
  assert.ok(
    !E.earnedKits(withResults([1, 1, 1, 1, 0, 1, 1, 1, 1])).includes('throwback'),
    'a loss resets the streak',
  );
  assert.ok(
    E.earnedKits(withResults([0, 1, 0, 1, 1, 1, 1, 1, 0])).includes('throwback'),
    'the streak can end later and the kit stays earned',
  );
  const s = withResults([1, 1, 1, 1, 1]);
  assert.deepEqual(
    E.updateKits(s),
    ['throwback', 'seniornight'].filter(k => E.earnedKits(s).includes(k)),
  );
});
test('Blackout needs a win in an elimination (final run) game', () => {
  for (const diff of ['rookie', 'standard', 'elite']) {
    const cut = E.seasonPlan(fresh(5, diff)).cut,
      reg = Array(cut).fill(1);
    assert.ok(
      !E.earnedKits(withResults(reg, cut, diff)).includes('blackout'),
      `${diff}: regular-season wins do not count`,
    );
    assert.ok(
      E.earnedKits(withResults([...reg, 1], cut + 1, diff)).includes('blackout'),
      `${diff}: first elimination win`,
    );
    assert.ok(
      !E.earnedKits(withResults([...Array(cut).fill(0), 0], cut + 1, diff)).includes('blackout'),
      `${diff}: an elimination loss does not count`,
    );
    assert.ok(
      E.earnedKits(withResults([...Array(cut - 1).fill(0), 1, 1], cut + 1, diff)).includes('blackout'),
    );
  }
});
test('Senior Night arrives when the next game is the last home game before the final run, and stays', () => {
  for (const [diff, level] of [
    ['rookie', 'c'],
    ['standard', 'jv'],
    ['elite', 'varsity'],
  ]) {
    const s = fresh(5, diff),
      cut = E.seasonPlan(s).cut,
      last = E.lastHomeGame(s),
      games = data.levels[level].games;
    assert.ok(last >= 0 && last < cut);
    assert.notEqual(games[last].home, false);
    assert.equal(E.venueSide(s, last), 'home');
    for (let i = last + 1; i < cut; i++)
      assert.notEqual(E.venueSide(s, i), 'home', `${diff}: game ${i} is away or on a neutral floor`);
    assert.ok(
      !E.earnedKits(withResults(Array(last - 1).fill(0), last - 1, diff)).includes('seniornight'),
      `${diff}: two games out`,
    );
    assert.ok(
      E.earnedKits(withResults(Array(last).fill(0), last, diff)).includes('seniornight'),
      `${diff}: next game is the senior night`,
    );
    assert.ok(
      E.earnedKits(withResults(Array(last + 1).fill(0), last + 1, diff)).includes('seniornight'),
      `${diff}: stays after the game`,
    );
  }
});
test('the engine unlocks kits after a real game result, once, and records them', () => {
  const s = fresh(8),
    last = E.lastHomeGame(s);
  E.playTo(s, last);
  assert.equal(s.week, last);
  assert.ok(s.unlockedKits.includes('seniornight'));
  const r = s.results.at(-1);
  assert.ok(Array.isArray(r.kits) || s.results.every(x => !x.kits), 'result records new kits');
  const entry = s.log.find(l => l.k === 'kitUnlocked' && l.p.kit === 'seniornight');
  assert.ok(entry);
  assert.equal(
    s.results.flatMap(x => x.kits || []).filter(k => k === 'seniornight').length,
    1,
    'announced exactly once',
  );
  assert.equal(E.validSave(s), true);
  assert.deepEqual(
    E.updateKits(s).filter(k => k === 'seniornight'),
    [],
    'nothing is unlocked twice',
  );
});
test('every unlocked kit is justified by the results (full simulated seasons)', () => {
  let sawStreak = false,
    sawBlackout = false;
  for (let seed = 1; seed <= 40; seed++) {
    const s = fresh(seed);
    E.playTo(s, s.schedule.length);
    const earned = E.earnedKits(s);
    assert.deepEqual([...(s.unlockedKits || [])].sort(), [...earned].sort(), `seed ${seed}`);
    assert.equal(E.validSave(s), true, `seed ${seed}`);
    sawStreak ||= earned.includes('throwback');
    sawBlackout ||= earned.includes('blackout');
  }
  assert.ok(sawStreak || sawBlackout, 'at least one seeded season earns a special kit');
});
test('setKit wears core kits always and special kits only when unlocked', () => {
  const s = fresh();
  for (const k of CORE_KITS) assert.equal(E.setKit(s, k), k);
  assert.throws(() => E.setKit(s, 'blackout'), /locked/);
  assert.equal(s.kit, 'alternate');
  assert.throws(() => E.setKit(s, 'neon'), /locked/);
  assert.throws(() => E.setKit(s, undefined), /locked/);
  s.unlockedKits = ['blackout'];
  assert.equal(E.setKit(s, 'blackout'), 'blackout');
  assert.equal(s.kit, 'blackout');
  assert.throws(() => E.setKit(s, 'throwback'), /locked/);
});
test('save validation: special kits only when unlocked, unlockedKits is checked', () => {
  const s = fresh();
  s.kit = 'throwback';
  assert.equal(verdict(s), false, 'locked kit rejected');
  s.unlockedKits = ['throwback'];
  assert.equal(verdict(s), true, 'unlocked kit accepted');
  s.unlockedKits = ['blackout'];
  assert.equal(verdict(s), false, 'kit worn is not the one unlocked');
  for (const bad of [
    ['throwback', 'throwback'],
    ['home'],
    ['neon'],
    'throwback',
    {},
    [1],
    ['throwback', 'seniornight', 'blackout', 'blackout'],
    null,
  ]) {
    const x = fresh();
    x.unlockedKits = bad;
    assert.equal(verdict(x), false, JSON.stringify(bad));
  }
  const x = fresh();
  x.unlockedKits = ['throwback', 'seniornight', 'blackout'];
  assert.equal(verdict(x), true);
  const y = fresh();
  y.kit = 'nope';
  assert.equal(verdict(y), false);
});
test('morale history records the team average after each game, is bounded and validated', () => {
  const s = fresh(3);
  assert.equal(s.moraleHistory, undefined);
  E.playTo(s, 3);
  assert.equal(s.moraleHistory.length, 3);
  for (const n of s.moraleHistory) {
    assert.ok(Number.isInteger(n) && n >= 0 && n <= 100);
  }
  assert.equal(s.moraleHistory.at(-1), Math.round(E.mean(s.players, 'morale')));
  E.playTo(s, s.schedule.length);
  assert.ok(s.moraleHistory.length <= E.MORALE_HISTORY);
  assert.ok(s.moraleHistory.length >= Math.min(s.results.length, E.MORALE_HISTORY));
  assert.equal(verdict(s), true);
  for (const bad of [
    Array(E.MORALE_HISTORY + 1).fill(50),
    [50, NaN],
    [50, 101],
    [-1],
    ['50'],
    '50',
    {},
    [Infinity],
    [null],
  ]) {
    const x = fresh();
    x.moraleHistory = bad;
    assert.equal(verdict(x), false, JSON.stringify(bad));
  }
  const ok = fresh();
  ok.moraleHistory = Array(E.MORALE_HISTORY).fill(100);
  assert.equal(verdict(ok), true);
  ok.moraleHistory = [];
  assert.equal(verdict(ok), true);
});
test('result.kits is validated', () => {
  const s = fresh(8);
  E.playTo(s, E.lastHomeGame(s) + 1);
  assert.equal(verdict(s), true);
  const x = structuredClone(s);
  x.results[0].kits = ['neon'];
  assert.equal(verdict(x), false);
  x.results[0].kits = 'throwback';
  assert.equal(verdict(x), false);
  x.results[0].kits = ['blackout'];
  assert.equal(verdict(x), true);
});
test('old saves without the new fields still validate and survive JSON', () => {
  const s = fresh(4);
  E.playTo(s, 4);
  delete s.unlockedKits;
  delete s.moraleHistory;
  for (const r of s.results) delete r.kits;
  assert.equal(verdict(s), true);
  const copy = JSON.parse(JSON.stringify(s));
  assert.equal(verdict(copy), true);
  E.playTo(copy, 6);
  assert.equal(verdict(copy), true, 'and they keep playing');
});
test('changing captain costs what the locker room says it does', () => {
  assert.deepEqual(E.CAPTAIN_COST, { morale: 4, chem: 2 });
  const s = fresh(6);
  const [a, b] = s.players;
  const m = b.morale,
    c = s.chemistry;
  E.setCaptain(s, a.id);
  assert.equal(s.chemistry, c, 'the first choice is free');
  const am = a.morale;
  E.setCaptain(s, b.id);
  assert.equal(a.morale, am - E.CAPTAIN_COST.morale);
  assert.equal(s.chemistry, c - E.CAPTAIN_COST.chem);
  assert.equal(b.morale, m);
});

// The Locker room's page (lockerBody, part 'lockers'): the team's mood as a board, then one locker per player.
const avatar = p => `<svg data-portrait="${p.id}"></svg>`;
const room = (s, art = '') => lockerBody({ state: s, avatar, part: 'lockers', art });
const lockersOf = html => html.match(/<li class="lr-locker[\s\S]*?<\/li>/g) ?? [];

test('the Locker room is the room, the mood board across the top, then one locker per player in number order', () => {
  // Arrange
  const s = fresh(12);
  E.playTo(s, 3);
  E.setCaptain(s, s.players[0].id);
  // Act
  const html = room(s, '<svg class="lr-scene"></svg>'),
    lockers = lockersOf(html);
  // Assert
  assert.ok(html.indexOf('lr-board') < html.indexOf('lr-grid'), 'the board comes first');
  assert.match(
    html,
    /^<div class="lr"><svg class="lr-scene"><\/svg>/,
    'the room is drawn first, behind the rest',
  );
  assert.ok(!room(s).includes('lr-scene'), 'with no room drawn there is none');
  assert.ok(html.includes(`<b>${Math.round(s.chemistry)}</b>`), 'chemistry');
  assert.match(html, /class="lr-spark"/, 'the morale trend, once two games are played');
  assert.ok(html.includes(s.players[0].name), 'the captain');
  assert.equal(lockers.length, s.players.length);
  const numbers = lockers.map(l => +/class="lc-no">#(\d+)</.exec(l)[1]);
  assert.deepEqual(
    numbers,
    [...numbers].sort((a, b) => a - b),
  );
});
test('a locker is a player card that opens his profile, with his mood and status in its foot', () => {
  // Arrange
  const s = fresh(12),
    p = s.players[4];
  p.morale = 44;
  p.energy = 80;
  // Act
  const locker = lockersOf(room(s)).find(l => l.includes(`data-id="${p.id}"`));
  // Assert
  assert.equal(locker.match(/<button/g).length, 1, 'one button a locker');
  assert.match(locker, new RegExp(`<button class="pc-main" data-action="player" data-id="${p.id}"`));
  assert.ok(locker.includes(`data-portrait="${p.id}"`), 'his portrait');
  assert.match(locker, /<svg class="lr-face upset"/, 'the mood face');
  assert.ok(
    locker.includes('<span class="sr-only">Mood upset, morale 44, energy 80.</span>'),
    'and the same in words',
  );
  assert.match(locker, /<span class="lr-tag good">Ready<\/span>/);
  assert.match(
    locker,
    /class="lc-ovr">\d+<\/b><span class="lc-pos">\w+<\/span><span class="lc-sub"><i class="lc-no">#\d+<\/i>/,
    'rating, position, number',
  );
  assert.match(locker, /class="lc-last">/, 'his family name');
  assert.equal((locker.match(/class="lc-bar /g) ?? []).length, 2, 'energy and morale');
});
test('lockers are marked amber for tired or unhappy and red for injured or ineligible, and the board flags them', () => {
  // Arrange
  const s = fresh(12),
    [fine, unhappy, tired, hurt, failing] = s.players;
  Object.assign(fine, { morale: 80, energy: 90, injury: 0, gpa: 3.2 });
  unhappy.morale = 40;
  tired.energy = 30;
  hurt.injury = 2;
  failing.gpa = 1.8;
  // Act
  const html = room(s),
    of = p => lockersOf(html).find(l => l.includes(`data-id="${p.id}"`)),
    tone = p => /^<li class="lr-locker(?: lr-(\w+))?"/.exec(of(p))[1] ?? '';
  // Assert
  assert.equal(tone(fine), '');
  assert.equal(tone(unhappy), 'warn');
  assert.equal(tone(tired), 'warn');
  assert.equal(tone(hurt), 'bad');
  assert.equal(tone(failing), 'bad');
  assert.match(of(tired), /<span class="lr-tag warn">Tired<\/span>/);
  assert.match(of(hurt), /<span class="lr-tag bad">Injured<\/span>/);
  assert.match(of(failing), /<span class="lr-tag bad">GPA 1\.8<\/span>/);
  const flags = /<div class="lr-tile lr-flags">([\s\S]*?)<\/div>/.exec(html)[1];
  for (const kind of ['injured', 'gpa', 'energy']) assert.ok(flags.includes(`<li class="${kind}">`), kind);
  assert.ok(!flags.includes('lr-clear'));
  // and with nobody to flag, it says so
  const calm = fresh(12);
  for (const p of calm.players) Object.assign(p, { morale: 80, energy: 90, injury: 0, gpa: 3.2 });
  assert.match(room(calm), /<p class="lr-clear">/);
});

// A squad's names are drawn from one pool, so two players of one squad can share a surname: here two hurt Satos and a
// hurt Chen whose surname nobody else has, and nobody else to flag.
function hurtNamesakes(s) {
  const [wyatt, amari, tobias] = s.players;
  for (const [i, p] of s.players.entries())
    Object.assign(p, { name: `Kai Player${i}`, morale: 80, energy: 90, injury: 0, gpa: 3.2 });
  Object.assign(wyatt, { name: 'Wyatt Sato', injury: 2 });
  Object.assign(amari, { name: 'Amari Sato', injury: 3 });
  Object.assign(tobias, { name: 'Tobias Chen', injury: 1 });
  return s;
}
// The names one of the board's flags gives (its kind: injured, gpa, energy or bench).
const flagged = (html, kind) => {
  const item = new RegExp(`<li class="${kind}">([\\s\\S]*?)</li>`).exec(html)?.[1] ?? '';
  return [...item.matchAll(/<span>([^<]*)/g)].map(m => m[1].trim());
};

test('the board’s flags tell apart two players who share a surname, as the formation boards do', () => {
  for (const [sport, s] of [
    ['basketball', fresh(12)],
    ['football', structuredClone(lazySaves('football').new)],
  ]) {
    // Arrange
    hurtNamesakes(s);
    // Act
    const injured = flagged(room(s), 'injured');
    // Assert
    assert.deepEqual([...injured].sort(), ['A. Sato', 'Chen', 'W. Sato'], sport);
  }
});

test('a flag still names a player with a plate of his own by his plate, as his jersey does', () => {
  // Arrange
  const s = hurtNamesakes(fresh(12));
  s.players[1].plate = 'AMARI';
  // Act
  const injured = flagged(room(s), 'injured');
  // Assert
  assert.deepEqual([...injured].sort(), ['AMARI', 'Chen', 'W. Sato']);
});

test('a locker carries its player’s rating tier as the roster’s cards do: the chip, the frame’s colour and his name', () => {
  // Arrange
  const s = fresh(12);
  // Act
  const lockers = lockersOf(room(s));
  // Assert
  for (const p of s.players) {
    const locker = lockers.find(l => l.includes(`data-id="${p.id}"`)),
      tier = tierOf(E.ratings(p).ovr),
      name = t(`cardTier.${tier}`);
    assert.ok(
      locker.startsWith(`<li class="lr-locker`) && locker.includes(`data-tier="${tier}"`),
      `${p.name}: the frame`,
    );
    assert.ok(
      locker.includes(`<b class="tier-chip lc-tier" data-tier="${tier}">${name}</b>`),
      `${p.name}: the chip names it (${name})`,
    );
    const label = /<button class="pc-main"[^>]* aria-label="([^"]+)"/.exec(locker)[1];
    assert.ok(
      label.includes(t('cardTier.aria', { tier: name })),
      `${p.name}: and his card says it (${label})`,
    );
    assert.ok(!label.includes('{{'), `${p.name}: with nothing left unfilled`);
  }
});
test('a locker shows its player’s weekly trend beside his number, as the roster’s card does, and his name says it', () => {
  // Arrange: one player who rose, one who fell, one who stood still and one with no week on record
  const SKILL_MOVE = 8,
    s = fresh(12),
    [rose, fell, level, unknown] = s.players;
  rose.hist = [rose.skill - SKILL_MOVE, rose.skill];
  fell.hist = [fell.skill + SKILL_MOVE, fell.skill];
  level.hist = [level.skill, level.skill];
  delete unknown.hist;
  assert.ok(weekTrend(rose) > 0 && weekTrend(fell) < 0, 'the save has a rise and a fall');
  assert.equal(weekTrend(level), 0);
  assert.equal(weekTrend(unknown), null);
  // Act
  const lockers = lockersOf(room(s)),
    of = p => lockers.find(l => l.includes(`data-id="${p.id}"`)),
    label = p => /<button class="pc-main"[^>]* aria-label="([^"]+)"/.exec(of(p))[1];
  // Assert
  const up = weekTrend(rose),
    down = Math.abs(weekTrend(fell));
  assert.ok(
    of(rose).includes(
      `<span class="lc-sub"><i class="lc-no">#${rose.number}</i><em class="pc-trend lc-trend up">▲${up}</em></span>`,
    ),
    `a rise is an arrow up with how far, on the number’s line (${of(rose)})`,
  );
  assert.ok(of(fell).includes(`<em class="pc-trend lc-trend down">▼${down}</em>`), 'a fall is an arrow down');
  assert.ok(label(rose).includes(t('trend.up', { n: up })), `his name says the rise (${label(rose)})`);
  assert.ok(label(fell).includes(t('trend.down', { n: down })), `or the fall (${label(fell)})`);
  for (const p of [level, unknown]) {
    assert.ok(!of(p).includes('lc-trend'), `${p.name}: no arrow without a change`);
    assert.ok(
      of(p).includes(`<span class="lc-sub"><i class="lc-no">#${p.number}</i></span>`),
      'the number alone',
    );
    assert.ok(!label(p).includes('since last week'), 'and no words for one');
  }
  for (const p of [rose, fell])
    assert.equal(
      of(p).match(/lc-trend/g).length,
      1,
      'the arrow is drawn once, in the drawing a screen reader skips',
    );
});
test('only a Legend’s locker holds the glow’s layer, behind the card and hidden from screen readers', () => {
  // Arrange
  const LEGEND_SKILL = 99,
    s = fresh(12),
    [legend] = s.players;
  legend.skill = LEGEND_SKILL;
  assert.equal(tierOf(E.ratings(legend).ovr), 'legend', 'the save has a Legend');
  // Act
  const lockers = lockersOf(room(s));
  // Assert
  for (const p of s.players) {
    const locker = lockers.find(l => l.includes(`data-id="${p.id}"`)),
      isLegend = tierOf(E.ratings(p).ovr) === 'legend';
    assert.equal(
      locker.includes('data-tier="legend"><span class="pc-aura" aria-hidden="true"></span><div class="lc'),
      isLegend,
      `${p.name}: ${isLegend ? 'the layer is the locker’s own child' : 'no layer'}`,
    );
    assert.equal((locker.match(/pc-aura/g) ?? []).length, isLegend ? 1 : 0, p.name);
  }
});
test('a locker’s rim is its tier’s frame: a status colours the status row and the legend’s swatch, never the rim', () => {
  // Arrange
  const css = file => fs.readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8'),
    rules = sheet =>
      [...sheet.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({
        selector: m[1].trim(),
        body: m[2],
      })),
    all = ['ui/css/lockers.css', 'ui/css/lockers.full.css', 'ui/css/lockers.compact.css', 'a11y.css'].flatMap(
      f => rules(css(f)),
    );
  // Act
  const rim = all.find(r => r.selector === '.lr-locker'),
    onRim = all.filter(r => /\.lr-locker\.lr-(warn|bad)|\.lr-(warn|bad)\.lr-locker/.test(r.selector)),
    row = all.find(r => r.selector === ':is(.lr-warn, .lr-bad) > .lr-status'),
    key = all.find(r => r.selector === '.lr-key');
  // Assert
  assert.match(rim.body, /var\(--tier-c\)[\s\S]*border-box/, 'the rim is drawn in the tier’s colour');
  assert.match(rim.body, /var\(--art-ink\)/, 'with the white glint the roster’s frames have');
  assert.deepEqual(
    onRim.map(r => r.selector),
    [],
    'no rule restyles a tired, unhappy or unavailable player’s rim',
  );
  assert.match(row.body, /background: var\(--lr-tint\)/, 'the status row is tinted');
  assert.match(
    row.body,
    /box-shadow: inset 0 2px 0 var\(--lr-mark\)/,
    'under a 2px edge in the status’s colour',
  );
  assert.match(key.body, /border: 2px solid var\(--lr-mark\)/, 'and the legend’s swatch has that edge');
  assert.match(key.body, /background: var\(--lr-tint\)/, 'and that tint');
});
test('a locker’s mood and status are read with its name: the card is described by the line under it', () => {
  // Arrange
  const s = fresh(12),
    p = s.players[2];
  p.morale = 80;
  p.energy = 30;
  // Act
  const locker = lockersOf(room(s)).find(l => l.includes(`data-id="${p.id}"`)),
    id = /<p class="lr-status" id="([\w-]+)"/.exec(locker)?.[1];
  // Assert
  assert.ok(id, 'the line has an id');
  assert.match(locker, new RegExp(`<button class="pc-main"[^>]* aria-describedby="${id}"`));
  const line = new RegExp(`<p class="lr-status" id="${id}">([\\s\\S]*?)</p>`).exec(locker)[1];
  assert.ok(line.includes('Mood happy, morale 80, energy 30.'), 'his mood');
  assert.ok(line.includes('Tired'), 'and his status');
  const ids = lockersOf(room(s)).map(l => /<p class="lr-status" id="([\w-]+)"/.exec(l)[1]);
  assert.equal(new Set(ids).size, s.players.length, 'one id a locker');
});
test('a player who cannot play says why in the line his locker is described by', () => {
  const s = fresh(12),
    p = s.players[3];
  p.injury = 2;
  const locker = lockersOf(room(s)).find(l => l.includes(`data-id="${p.id}"`)),
    described = /<button class="pc-main"[^>]* aria-describedby="([^"]+)"/.exec(locker)[1].split(' ');
  assert.deepEqual(described, [`lr-status-${p.id}`], 'one line, the status');
  assert.match(locker, /<span class="lr-tag bad">Injured<\/span>/);
  assert.ok(locker.includes('class="lc lc-out"'), 'and the card is marked out');
});
test('an injured player’s locker never smiles: the face is level, whatever his morale', () => {
  // Arrange
  const s = fresh(12),
    [hurt, happy, upset] = s.players;
  Object.assign(hurt, { morale: 90, injury: 2 });
  Object.assign(happy, { morale: 90, injury: 0 });
  Object.assign(upset, { morale: 30, injury: 0 });
  // Act
  const of = p => lockersOf(room(s)).find(l => l.includes(`data-id="${p.id}"`));
  // Assert
  assert.equal(lockerFace(hurt), 'neutral');
  assert.equal(lockerFace(happy), 'happy');
  assert.equal(lockerFace(upset), 'upset');
  assert.match(of(hurt), /<svg class="lr-face neutral"/);
  assert.doesNotMatch(of(hurt), /lr-face happy/);
  assert.match(of(hurt), /<span class="lr-tag bad">Injured<\/span>/);
  assert.ok(of(hurt).includes('Mood happy, morale 90'), 'the words keep his real mood');
  assert.match(of(happy), /<svg class="lr-face happy"/);
});

// The Jerseys page (lockerBody's default part): the wall of kits, a button each, with the player chooser at its head, and the plate of help.
const jerseysPage = (s, jerseyId) => lockerBody({ state: s, avatar, jerseyId });
const kitButtons = html => html.match(/<button type="button" class="jk-card[\s\S]*?<\/button>/g) ?? [];
// A kit's name as its markup spells it for a screen reader: its text, less the window's flat shirt (aria-hidden).
const nameOf = button =>
  button
    .replace(/<span class="jk-win"[\s\S]*?<\/span><\/span>/, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

test('a new season shows six kits: home worn, two that can be worn, three locked with what earns each', () => {
  // Arrange
  const s = fresh(8);
  // Act
  const cards = kitCards(s);
  // Assert
  assert.deepEqual(
    cards.map(c => c.key),
    ALL_KITS,
  );
  assert.deepEqual(
    cards.map(c => c.state),
    ['worn', 'open', 'open', 'locked', 'locked', 'locked'],
  );
  assert.equal(
    cards[3].how,
    `${t('lk.how.throwback', { n: E.KIT_STREAK })} ${t('lk.streak', { n: 0 })}`,
    'the Throwback says the streak it needs, from the engine, and the streak now',
  );
  assert.equal(cards[4].how, t('lk.how.seniornight'));
  assert.equal(cards[5].how, t('lk.how.blackout'));
  for (const c of cards.slice(0, 3)) assert.equal(c.how, '', `${c.key} has nothing to earn`);
});

test('an earned kit can be worn, and wearing it moves the selection: one kit is worn at a time', () => {
  // Arrange
  const s = fresh(8);
  s.unlockedKits = ['blackout'];
  // Act
  const earned = kitCards(s).find(c => c.key === 'blackout');
  E.setKit(s, 'blackout');
  const after = kitCards(s);
  // Assert
  assert.equal(earned.state, 'open');
  assert.equal(earned.how, '');
  assert.deepEqual(
    after.filter(c => c.state === 'worn').map(c => c.key),
    ['blackout'],
  );
  assert.equal(after.find(c => c.key === 'home').state, 'open');
});

test('every kit is a button named by the words on its plate: its name and its state, and a locked one what earns it', () => {
  // Arrange
  const s = fresh(8);
  // Act
  const html = jerseysPage(s),
    buttons = kitButtons(html);
  // Assert
  assert.equal(buttons.length, ALL_KITS.length);
  for (const [i, b] of buttons.entries()) {
    const k = ALL_KITS[i];
    assert.match(b, new RegExp(`data-kit="${k}"`));
    assert.ok(!/aria-label=/.test(b), `${k} is named by its own text`);
    assert.match(b, new RegExp(`<span class="jk-win" data-jersey-slot="${k}" aria-hidden="true">`));
    assert.ok(!/<(div|p|h\d)\b/.test(b), `${k}: only phrasing content in a button`);
  }
  assert.equal(nameOf(buttons[0]), `${t('locker.home')}, ${t('lk.worn')}`);
  assert.match(buttons[0], /class="jk-card is-worn" data-action="kit" data-kit="home" aria-pressed="true"/);
  assert.equal(nameOf(buttons[1]), `${t('locker.away')}, ${t('gear.owned')}`);
  assert.match(buttons[1], /class="jk-card is-open" data-action="kit" data-kit="away" aria-pressed="false"/);
  // a locked kit stays pressable (it opens how close the season is), so it is aria-disabled and never disabled
  assert.match(
    buttons[5],
    /class="jk-card is-locked" data-action="kit-locked" data-kit="blackout" aria-disabled="true"/,
  );
  assert.ok(!/ disabled[ >]/.test(buttons[5]));
  // the parts are separated for a screen reader: "Blackout, Locked. Win an elimination game in the final run."
  assert.equal(nameOf(buttons[5]), `${t('lk.kit.blackout')}, ${t('lk.locked')}. ${t('lk.how.blackout')}`);
  assert.match(buttons[5], /Blackout<span class="jk-said">,<\/span><\/strong> /);
  assert.match(buttons[5], /<span>Locked<span class="jk-said">\.<\/span><\/span>/);
  assert.ok(
    !buttons[5].includes('sr-only'),
    'a mark out of the text’s line would be spaced apart from its word',
  );
  assert.match(buttons[3], new RegExp(`<small class="jk-how">${t('lk.how.throwback', { n: E.KIT_STREAK })}`));
});

test('the Jerseys page: functional destinations, collection count, equipped detail and player chooser', () => {
  // Arrange
  const s = fresh(8),
    who = s.players[4];
  s.unlockedKits = ['throwback'];
  // Act
  const html = jerseysPage(s, who.id),
    detail = html.slice(html.indexOf('class="jk-panel'));
  // Assert
  assert.ok(html.indexOf('class="jk-wall"') < html.indexOf('class="jk-panel'), 'the wall comes first');
  assert.match(html, /<b>4 \/ 6<\/b> <span>Unlocked<\/span>/);
  assert.equal((html.match(/<i class="on"><\/i>/g) ?? []).length, 4);
  assert.match(html, /data-view="locker" aria-current="page"/);
  for (const view of ['gear', 'lockers']) assert.match(html, new RegExp(`data-view="${view}"`));
  assert.match(detail, new RegExp(`<h2 id="jk-equipped-h">${t('locker.home')}</h2>`));
  assert.match(detail, new RegExp(`class="jk-equipped-state">${t('lk.worn')}</span>`));
  // Whose name and number: labelled, beside the equipped kit, with the list between its two steps.
  assert.match(
    detail,
    new RegExp(`<label for="jersey-player" id="jersey-player-label">${t('lk.jerseyPlayer')}</label>`),
  );
  assert.match(detail, new RegExp(`id="jersey-player" value="${who.id}"`));
  assert.equal((detail.match(/data-action="jersey-step"/g) ?? []).length, 2);
  assert.ok(
    detail.indexOf('data-step="-1"') < detail.indexOf('id="jersey-player"') &&
      detail.indexOf('id="jersey-player"') < detail.indexOf('data-step="1"'),
    'previous, the list, next',
  );
  assert.ok(!html.includes('jersey-caption'), 'no unlabelled stand-in for the chooser');
  // the arrow keys are said once: the wall is described by the help's line, and its own name does not repeat them
  const stage = /<div id="jersey-stage"[^>]*>/.exec(html)[0];
  assert.match(
    stage,
    /class="jersey-stage jk-grid" role="group" aria-label="[^"]+" aria-describedby="jersey-tip"/,
  );
  assert.ok(!/arrow|←|→/.test(stage), stage);
  assert.equal((html.match(/id="jersey-tip"/g) ?? []).length, 1);
  assert.match(
    html,
    new RegExp(
      `<p class="jk-hint" id="jersey-tip">${t('lk.pickHint')} <span class="jk-keys">${t('lk.pickKeys')}</span></p>`,
    ),
  );
  // A phone hides only the keys' sentence: "press a jersey" stays for touch.
  const css = fs.readFileSync(new URL('../src/ui/css/jerseys.css', import.meta.url), 'utf8');
  assert.match(css, /@media \(hover: none\) \{\s*\.jk-keys \{\s*display: none;/);
  assert.doesNotMatch(css, /@media \(hover: none\) \{\s*\.jk-hint \{/);
  assert.equal(
    (`${t('lk.pickHint')} ${t('lk.pickKeys')}`.match(/←/g) ?? []).length,
    1,
    'the help says the arrow keys once',
  );
  assert.ok(!/class="[^"]*\bprimary\b/.test(html), 'the page’s one purple button is the docked way forward');
  assert.ok(!/<select\b/.test(html));
  E.setKit(s, 'away');
  assert.match(jerseysPage(s), new RegExp(`<h2 id="jk-equipped-h">${t('locker.away')}</h2>`));
});
