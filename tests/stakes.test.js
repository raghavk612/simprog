// Game nights (src/stakes.js): what a game on the schedule means, its one line, and where the screens show it (Game
// day's matchup slab, the ticker's next game; the score bug's theme classes are drawn by screens/game.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import en from '../src/i18n/locales/en.js';
import { t } from '../src/i18n/index.js';
import { gameStakes, bugThemes, RIVAL, STAKES_TAGS } from '../src/stakes.js';
import { gamedayHtml, stakesHtml } from '../src/ui/views/gameday.js';
import { tickerModel } from '../src/ui/views/ticker.js';
import { bugNight } from '../src/ui/views/scoreBug.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const LEVELS = { varsity: 'elite', jv: 'standard', c: 'rookie' };
const season = level => E.createGame(data, 'Stakes', LEVELS[level], 7);
// The first `n` results, the first `wins` of them won.
const record = (n, wins) => Array.from({ length: n }, (_, i) => ({ won: i < wins }));
const tagsAt = (s, i) => gameStakes(s, i).tags;
// A season whose nights the test places itself, whatever this week's KingCo schedule says: Juanita on the games
// `rival` and nowhere else, and the last home game before the run on `senior` (the regular-season games after it away).
const OTHER = 'Bothell';
const staged = (level, place) => {
  const s = season(level),
    cut = E.seasonPlan(s).cut,
    { rival, senior } = place(cut);
  return {
    ...s,
    schedule: s.schedule.map((g, i) => ({
      ...g,
      opponent: rival.includes(i) ? RIVAL : g.opponent === RIVAL ? OTHER : g.opponent,
      home: i === senior ? true : i > senior && i < cut ? false : g.home,
      venue: i === senior ? 'Lake Washington HS' : g.venue,
    })),
  };
};
const indexes = (s, tag) => s.schedule.flatMap((_, i) => (tagsAt(s, i).includes(tag) ? [i] : []));

for (const level of Object.keys(LEVELS)) {
  test(`${level}: opener, finale, Senior Night, the run and the rivalry fall on the right games`, () => {
    // Arrange
    const s = season(level),
      P = E.seasonPlan(s),
      juanita = s.schedule.flatMap((g, i) => (g.opponent === RIVAL ? [i] : []));

    // Act / Assert
    assert.equal(s.level, level);
    assert.deepEqual(indexes(s, 'opener'), [0]);
    assert.deepEqual(indexes(s, 'finale'), [P.cut - 1]);
    assert.deepEqual(indexes(s, 'senior'), [E.lastHomeGame(s)]);
    assert.ok(E.lastHomeGame(s) >= 0 && E.lastHomeGame(s) < P.cut);
    assert.equal(E.venueSide(s, E.lastHomeGame(s)), 'home', 'Senior Night is in the Kangs’ own gym');
    assert.deepEqual(
      indexes(s, 'run'),
      s.schedule.map((_, i) => i).filter(i => i >= P.cut),
    );
    assert.equal(indexes(s, 'run').length, 4);
    assert.ok(juanita.length >= 2, 'Juanita is on every level’s schedule at least twice');
    assert.deepEqual(indexes(s, 'rivalry'), juanita);
    assert.deepEqual(indexes(s, 'clinch'), [], 'no clinch before any game is played (need is above one win)');
  });

  test(`${level}: the clinch line appears only when one more win reaches the qualifying gate`, () => {
    // Arrange
    const s = season(level),
      P = E.seasonPlan(s),
      w = P.cut - 2; // a regular-season game with enough games before it to have need − 1 wins
    assert.ok(w >= P.need - 1);

    // Act / Assert: need − 1 wins before the game: one more win is in
    s.results = record(w, P.need - 1);
    assert.ok(tagsAt(s, w).includes('clinch'));
    assert.equal(
      gameStakes(s, w).line.key,
      level === 'varsity' ? 'stakes.clinchState' : 'stakes.clinchTitle',
    );
    // need − 2 wins: one more win does not reach it
    s.results = record(w, P.need - 2);
    assert.ok(!tagsAt(s, w).includes('clinch'));
    // the gate already reached: no win is needed
    s.results = record(w, P.need);
    assert.ok(!tagsAt(s, w).includes('clinch'));
    // the finale with need − 1 wins: this game decides it
    s.results = record(P.cut - 1, P.need - 1);
    assert.ok(tagsAt(s, P.cut - 1).includes('clinch') && tagsAt(s, P.cut - 1).includes('finale'));
    // the finale out of reach: too few wins for one more to make it
    s.results = record(P.cut - 1, P.need - 3);
    assert.ok(!tagsAt(s, P.cut - 1).includes('clinch'));
    // never in the run, whatever the record
    s.results = record(P.cut, P.need - 1);
    assert.ok(!tagsAt(s, P.cut).includes('clinch'));
    // a game whose earlier results are not all in yet says nothing about clinching
    s.results = record(w - 2, P.need - 1);
    assert.ok(!tagsAt(s, w).includes('clinch'));
  });
}

test('Senior Night is the last game in the Kangs’ own gym: a neutral floor listed as a home game is not it', () => {
  // Arrange: a Varsity season whose last two regular-season games are listed as home games on neutral floors (the
  // ShoWare showcase, and a game marked neutral), after a real home game three games before the run
  const base = staged('varsity', cut => ({ rival: [cut], senior: cut - 3 })),
    cut = E.seasonPlan(base).cut,
    s = {
      ...base,
      schedule: base.schedule.map((g, i) =>
        i === cut - 2
          ? { ...g, home: true, venue: E.NEUTRAL_VENUES[0] }
          : i === cut - 1
            ? { ...g, home: true, neutral: true }
            : g,
      ),
    };
  assert.deepEqual(
    [cut - 3, cut - 2, cut - 1].map(i => E.venueSide(s, i)),
    ['home', 'neutral', 'neutral'],
  );

  // Act / Assert: the night, the jersey it unlocks and the score bug all fall on the real home game
  assert.equal(E.lastHomeGame(s), cut - 3);
  assert.deepEqual(indexes(s, 'senior'), [cut - 3]);
  assert.ok(!E.earnedKits({ ...s, week: cut - 4 }).includes('seniornight'));
  assert.ok(E.earnedKits({ ...s, week: cut - 3 }).includes('seniornight'));
  const played = { ...s, results: record(cut - 2, 0), week: cut - 2 };
  assert.equal(bugNight(played, true).cls, ' bug-night-senior', 'the game just finished');
  assert.equal(bugNight(played, false).cls, '', 'the showcase after it is no Senior Night');
  // a regular season with no game in the Kangs' gym has no Senior Night
  const road = { ...s, schedule: s.schedule.map(g => ({ ...g, neutral: true })) };
  assert.equal(E.lastHomeGame(road), -1);
  assert.deepEqual(indexes(road, 'senior'), []);
});

test('one line by a fixed priority: run, clinch, rivalry, senior, finale, opener; tags list every one', () => {
  // Arrange: a C-team season where Senior Night is also the finale and Juanita comes early and again in the run
  const c = staged('c', cut => ({ rival: [1, cut], senior: cut - 1 })),
    P = E.seasonPlan(c),
    juanitaRun = c.schedule.findIndex((g, i) => i >= P.cut && g.opponent === RIVAL),
    juanitaEarly = c.schedule.findIndex(g => g.opponent === RIVAL);

  // Act
  const run = gameStakes(c, juanitaRun),
    senior = gameStakes(c, P.cut - 1);
  // Juanita moved to a middle game with need − 1 wins before it (game `need`: far enough in for that many wins on a
  // schedule of any length, and before the finale)
  const clinchAt = P.need;
  assert.ok(clinchAt > juanitaEarly && clinchAt < P.cut - 1);
  const moved = {
    ...c,
    schedule: c.schedule.map((g, i) => (i === clinchAt ? { ...g, opponent: RIVAL } : g)),
  };
  moved.results = record(clinchAt, P.need - 1);
  const clinchRival = gameStakes(moved, clinchAt);
  c.results = [];
  const rival = gameStakes(c, juanitaEarly),
    openerRival = gameStakes(
      { ...c, schedule: [{ ...c.schedule[0], opponent: RIVAL }, ...c.schedule.slice(1)] },
      0,
    );

  // Assert
  assert.deepEqual(STAKES_TAGS, ['run', 'clinch', 'rivalry', 'senior', 'finale', 'opener']);
  assert.deepEqual(run, { tags: ['run', 'rivalry'], line: { key: 'stakes.run', params: {} } });
  assert.deepEqual(senior, { tags: ['senior', 'finale'], line: { key: 'stakes.senior', params: {} } });
  assert.deepEqual(clinchRival.tags, ['clinch', 'rivalry']);
  assert.equal(clinchRival.line.key, 'stakes.clinchTitle');
  assert.deepEqual(rival, { tags: ['rivalry'], line: { key: 'stakes.rivalry', params: { opp: RIVAL } } });
  assert.deepEqual(openerRival.tags, ['rivalry', 'opener']);
  assert.equal(openerRival.line.key, 'stakes.rivalry');
  assert.equal(gameStakes(c, 2).line, null, 'an ordinary night has no line');
});

test('the lines read as the brief gives them', () => {
  assert.equal(t('stakes.rivalry', { opp: RIVAL }), 'Crosstown rivals: Juanita');
  assert.equal(t('stakes.senior'), 'Senior Night');
  assert.equal(t('stakes.clinchState'), 'Win and you’re in the State run');
  assert.equal(t('stakes.run'), 'Win or go home');
  assert.match(en.credits.rivalry, /game’s own choice/);
  assert.match(en.credits.rivalry, /not a claim about the real schools/);
});

test('old and odd saves never throw: no schedule, no results, no level, an index off the schedule', () => {
  // Arrange
  const s = season('varsity'),
    old = structuredClone(s);
  delete old.results;
  delete old.level;
  const none = { tags: [], line: null };

  // Act / Assert
  for (const bad of [null, undefined, {}, { schedule: null }, { schedule: 'x' }])
    assert.deepEqual(gameStakes(bad, 0), none);
  for (const i of [-1, s.schedule.length, 1.5, '0', NaN, null]) assert.deepEqual(gameStakes(s, i), none);
  assert.deepEqual(gameStakes(old, 0).tags, ['opener']);
  assert.deepEqual(gameStakes(old, 14).tags, ['run', 'rivalry'], 'a save without a level is varsity');
  assert.deepEqual(gameStakes(old, 5).tags, [], 'no results: no clinch claimed');
});

test('gameStakes is pure: it changes nothing in the save and answers the same twice', () => {
  // Arrange
  const s = season('jv');
  s.results = record(6, 5);
  const before = JSON.stringify(s);

  // Act
  const a = s.schedule.map((_, i) => gameStakes(s, i)),
    b = s.schedule.map((_, i) => gameStakes(s, i));

  // Assert
  assert.equal(JSON.stringify(s), before);
  assert.deepEqual(a, b);
});

test('the score bug’s themes: gold for the run, the rival’s stripe, white for Senior Night; they combine', () => {
  assert.deepEqual(bugThemes({ tags: ['run', 'rivalry'] }), ['run', 'rivalry']);
  assert.deepEqual(bugThemes({ tags: ['senior', 'finale'] }), ['senior']);
  assert.deepEqual(bugThemes({ tags: ['clinch', 'opener'] }), []);
  assert.deepEqual(bugThemes(null), []);
});

test('the score bug’s theme colours are tokens with dark, light and high-contrast values', () => {
  const theme = fs.readFileSync(new URL('../src/theme.css', import.meta.url), 'utf8'),
    a11y = fs.readFileSync(new URL('../src/a11y.css', import.meta.url), 'utf8'),
    block = re => re.exec(theme)?.[1] ?? '',
    dark = block(/:root,\s*#arena[^{]*\{([^}]*)\}/),
    light = block(/html\.theme-light:not\(\.a11y-high-contrast\)\s*\{([^}]*)\}/),
    hc = /html\.a11y-high-contrast,\s*html\.a11y-high-contrast\s+:is[^{]*\{([^}]*)\}/.exec(a11y)?.[1] ?? '';
  for (const k of ['run', 'rival', 'senior'])
    for (const name of [`--night-${k}:`, `--night-${k}-ink:`])
      for (const [where, css] of Object.entries({ dark, light, hc }))
        assert.ok(css.includes(name), `${where} ${name}`);
  const rules = theme.slice(theme.indexOf('Game nights on the score bug'));
  assert.ok(!/#[0-9a-f]{3,8}\b/i.test(rules), 'the bug’s night rules use tokens, never hex');
  for (const k of ['run', 'rivalry', 'senior']) assert.ok(rules.includes(`.bug2k.bug-night-${k}`), k);
});

test('Game day shows the night’s line on the matchup slab, in the night’s colour, and nothing on an ordinary night', () => {
  // Arrange
  const s = season('jv');
  E.autoLineup(s);
  E.endBreak(s);
  const ctx = {
    avatar: () => '',
    crest: null,
    crestText: 'BOT',
    kangsLogo: '',
    record: '0–0',
    stage: '',
    action: '',
    pick: {},
    arrive: false,
  };

  // Act
  const opener = gamedayHtml(s, ctx);
  s.week = 1;
  const ordinary = gamedayHtml(s, ctx);
  s.week = 2;
  s.results = record(2, 1);
  const rival = stakesHtml(s);

  // Assert
  // the plate leads the game's line, in the same paragraph, so it takes no row of its own
  assert.match(
    opener,
    /<p class="gd-info">\s*<b class="gd-stakes gd-night-opener"><span>Season opener<\/span><\/b> <span>/,
  );
  assert.equal(opener.match(/Season opener/g).length, 1, 'the line is said once');
  assert.ok(!ordinary.includes('gd-stakes'));
  assert.match(ordinary, /<p class="gd-info">\s*<span>/);
  assert.equal(rival, '<b class="gd-stakes gd-night-rivalry"><span>Crosstown rivals: Juanita</span></b>');
});

// ---- Fix round 1 ----

test('every answer is a fresh object: an ordinary night’s tags can be changed like a themed night’s', () => {
  // Arrange
  const s = season('jv');

  // Act
  const a = gameStakes(s, 1),
    b = gameStakes(s, 1),
    bad = gameStakes(null, 0);

  // Assert
  assert.notEqual(a, b);
  assert.notEqual(a.tags, b.tags);
  for (const st of [a, bad]) {
    assert.ok(!Object.isFrozen(st) && !Object.isFrozen(st.tags));
    st.tags.push('x');
  }
  assert.deepEqual(gameStakes(s, 1).tags, [], 'a change to one answer never reaches the next');
});

test('the bug’s night follows the game on it: the one just finished while its last play is shown', () => {
  // Arrange: a JV season with Senior Night three games before the run and Juanita in the run's first game; Senior
  // Night was just played, so the save's next game is an ordinary one
  const s = staged('jv', cut => ({ rival: [cut], senior: cut - 3 })),
    firstRun = E.seasonPlan(s).cut,
    senior = E.lastHomeGame(s);
  assert.equal(senior, firstRun - 3);
  s.results = record(senior + 1, 3); // too few wins for a clinch
  s.week = senior + 1;

  // Act
  const closing = bugNight(s, true),
    next = bugNight(s, false);

  // Assert
  assert.equal(closing.index, senior);
  assert.equal(closing.cls, ' bug-night-senior');
  assert.equal(closing.stakes.line.key, 'stakes.senior');
  assert.equal(next.index, senior + 1);
  assert.equal(next.cls, '');
  assert.deepEqual(bugNight({ ...s, week: firstRun }, false).cls, ' bug-night-run bug-night-rivalry');
});

test('the Game day plate wraps rather than cutting its line short, and the run’s plate is not a second gold fill', () => {
  const css = fs.readFileSync(new URL('../src/ui/css/gameday.css', import.meta.url), 'utf8'),
    a11y = fs.readFileSync(new URL('../src/a11y.css', import.meta.url), 'utf8'),
    rule = (src, sel) =>
      new RegExp(`(^|\\})\\s*${sel.replace(/[.*+?^${}()|[\]\\>]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(
        src,
      )?.[2] ?? '';
  const plate = rule(css, '.gd-stakes > span');
  assert.ok(plate, 'the plate rule');
  assert.doesNotMatch(plate, /nowrap|ellipsis/);
  assert.match(plate, /text-wrap:\s*balance/);
  assert.doesNotMatch(rule(css, '.gd-night-run > span'), /background:\s*var\(--night-run\)/);
  // high contrast: an edge that the slant's clip-path cannot clip away
  assert.match(rule(a11y, '.a11y-high-contrast .gd-stakes > span'), /clip-path:\s*none/);
});

test('the ticker names the rival once', () => {
  // Arrange
  const s = season('varsity');
  E.autoLineup(s);
  E.endBreak(s);
  s.week = 2;
  s.results = record(2, 2);

  // Act
  const next = tickerModel(s).items.find(x => x.id === 'next').text;

  // Assert
  assert.equal(next.split(RIVAL).length - 1, 1, next);
  assert.match(next, / · Rivalry night$/);
});
