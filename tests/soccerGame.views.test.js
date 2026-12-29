// The soccer game-day page's markup (src/sports/soccer/ui/views): every view drawn from whole seeded matches with a
// translator that refuses a key English lacks or a placeholder left unfilled; one purple button a screen; names
// escaped; and the page's strings in all seven languages, applied to the locale files.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as SC from '../src/sports/soccer/engine.js';
import * as K from '../src/sports/soccer/season.js';
import { TACTICS } from '../src/sports/soccer/tactics.js';
import { LANGUAGES } from '../src/i18n/index.js';
import en from '../src/i18n/locales/en.js';
import {
  bugModel,
  oddsOf,
  feedLines,
  whyModel,
  momentumModel,
  squadModel,
  kicksModel,
} from '../src/sports/soccer/ui/model.js';
import { boxScore, resultsReport, TEAM_ROWS } from '../src/sports/soccer/ui/summary.js';
import { nextGameOf, planOf, elevenOf, PLAN_GROUPS } from '../src/sports/soccer/ui/adapters.js';
import { pregameHtml } from '../src/sports/soccer/ui/views/pregame.js';
import { bugHtml } from '../src/sports/soccer/ui/views/bug.js';
import { kicksHtml } from '../src/sports/soccer/ui/views/kicks.js';
import { momentumHtml } from '../src/sports/soccer/ui/views/momentum.js';
import { sidelineHtml, TWEAKS } from '../src/sports/soccer/ui/views/sideline.js';
import { liveHtml, transportHtml, lastHtml, textLevel, SPEEDS } from '../src/sports/soccer/ui/views/live.js';
import {
  panelsHtml,
  feedHtml,
  whyHtml,
  statsHtml,
  squadHtml,
  ratingsHtml,
  teamStatsHtml,
  TABS,
} from '../src/sports/soccer/ui/views/panels.js';
import { resultsHtml, xgChartHtml, shotMapHtml } from '../src/sports/soccer/ui/views/results.js';
import { pitchMarks, PITCH_VIEW } from '../src/sports/soccer/pitch.js';
import { SOCCER_LABELS, soccerKey } from '../src/ui/field2d/soccerLabels.js';

const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
function flatten(value, prefix = '', out = {}) {
  if (typeof value === 'string') out[prefix] = value;
  else for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}
const flat = flatten(en);
const placeholders = s => [...s.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]).sort();
const strings = JSON.parse(read('../src/sports/soccer/ui/strings.json'));
const data = JSON.parse(read('./fixtures/soccer.json'));
const UI_DIR = '../src/sports/soccer/ui/';
const SOURCES = [
  ...fs
    .readdirSync(new URL(UI_DIR, import.meta.url))
    .filter(n => n.endsWith('.js'))
    .map(n => UI_DIR + n),
  ...fs.readdirSync(new URL(`${UI_DIR}views/`, import.meta.url)).map(n => `${UI_DIR}views/${n}`),
];

// A translator that refuses a key English lacks or a placeholder left unfilled: a view that draws with it has every
// word it needs.
const used = new Set();
function t(key, params = {}) {
  assert.equal(typeof flat[key], 'string', `no string for ${key}`);
  used.add(key);
  return flat[key].replace(/\{\{(\w+)\}\}/g, (all, name) => {
    assert.ok(name in params, `${key}: {{${name}}} was not given`);
    return String(params[name]);
  });
}
const base = { t, up: s => String(s).toUpperCase(), n: (v, d = 0) => Number(v).toFixed(d) };
const match = (seed, options = {}) => {
  const m = SC.createMatch({
    home: SC.makeOpponent('Lake Washington', 72, seed * 2 + 1),
    away: { ...SC.makeOpponent('O’Dea <b>', 70, seed * 2 + 2), short: 'O<D' },
    seed,
    tactics: { home: {} },
    playoff: !!options.playoff,
  });
  return { m, c: { ...base, side: 'home', teams: { home: m.teams.home, away: m.teams.away } } };
};
const finished = (seed, options) => {
  const game = match(seed, options);
  SC.simToEnd(game.m);
  return game;
};
function shootout() {
  for (let seed = 1; seed < 200; seed++) {
    const game = finished(seed, { playoff: true });
    if (game.m.shootout) return { ...game, seed };
  }
  throw Error('no shootout in 200 playoff matches');
}
const clean = markup => {
  const bad = /undefined|NaN|\[object|soccer\.(ui|tactic|group|pos|pbp|why)\.|field2d\./;
  assert.ok(!bad.test(markup), markup.match(new RegExp(`.{0,60}(${bad.source}).{0,40}`))?.[0]);
  assert.ok(!/O’Dea <b>|O<D/.test(markup), 'a team name is escaped');
  return markup;
};
const count = (markup, needle) => markup.split(needle).length - 1;
const odds = m => ({ before: oddsOf(m, 'home'), now: oddsOf(m, 'home') });

test('the page’s strings are in all seven languages with the same placeholders, and applied to the locale files', async () => {
  const codes = LANGUAGES.map(l => l.code),
    keys = Object.keys(strings.en);
  assert.deepEqual(Object.keys(strings).sort(), [...codes].sort());
  assert.ok(keys.length > 150 && keys.every(k => k.startsWith('soccer.ui.')));
  for (const code of codes) {
    const pack = flatten((await import(`../src/i18n/locales/${code}.js`)).default);
    assert.deepEqual(Object.keys(strings[code]).sort(), [...keys].sort(), `${code} has the English keys`);
    for (const key of keys) {
      assert.equal(pack[key], strings[code][key], `${code}.${key} is applied`);
      assert.deepEqual(placeholders(strings[code][key]), placeholders(strings.en[key]), `${code}.${key}`);
      assert.ok(!/[<>]/.test(strings[code][key]), `${code}.${key} has no markup`);
    }
    if (code !== 'en') {
      const same = keys.filter(k => strings[code][k] === strings.en[k] && /[a-z]{4}/i.test(strings.en[k]));
      assert.ok(
        same.length < keys.length * 0.08,
        `${code}: ${same.length} strings are still English (${same})`,
      );
    }
    if (['zh', 'ja', 'hi'].includes(code))
      for (const key of keys.filter(k => /[a-z]{4}/i.test(strings.en[k].replace(/\{\{\w+\}\}/g, ''))))
        assert.ok(
          strings[code][key] === 'PK' || // what a penalty is called in Japanese
            /[^\x00-\x7f]/.test(strings[code][key].replace(/\{\{\w+\}\}|xG/g, '')),
          `${code} ${key} is in its own script`,
        );
  }
  const locale = Object.keys(flat).filter(k => k.startsWith('soccer.ui.'));
  assert.deepEqual(
    locale.sort(),
    [...keys].sort(),
    'no soccer.ui key in the locales is missing from strings.json',
  );
  // the pitch's own words: the renderer's English fallback is the page's English
  for (const [name, text] of Object.entries(SOCCER_LABELS)) assert.equal(flat[soccerKey(name)], text, name);
});

test('every key the page’s source names exists in English', () => {
  const missing = [];
  for (const file of SOURCES) {
    const source = read(file);
    for (const m of source.matchAll(/\bui\((?:c|context\(\)), '([a-zA-Z0-9_.]+)'/g))
      if (typeof flat[`soccer.ui.${m[1]}`] !== 'string') missing.push(`${file}: soccer.ui.${m[1]}`);
    for (const m of source.matchAll(/\bui\(c, [^'()]*\? '([a-zA-Z0-9_.]+)' : '([a-zA-Z0-9_.]+)'/g))
      for (const key of [m[1], m[2]])
        if (typeof flat[`soccer.ui.${key}`] !== 'string') missing.push(`${file}: soccer.ui.${key}`);
    for (const m of source.matchAll(/(?:\bt|\.t)\('([a-zA-Z0-9_.]+)'/g))
      if (typeof flat[m[1]] !== 'string') missing.push(`${file}: ${m[1]}`);
    for (const m of source.matchAll(/'(soccer\.ui\.[a-zA-Z0-9_.]+)'/g))
      if (!Object.keys(flat).some(k => k === m[1] || k.startsWith(m[1]))) missing.push(`${file}: ${m[1]}`);
  }
  assert.deepEqual(missing, []);
  // the keys built at run time
  for (const row of TEAM_ROWS) assert.equal(typeof flat[`soccer.ui.team.${row}`], 'string', row);
  for (const about of ['shot', 'header', 'freekick', 'penalty'])
    assert.equal(typeof flat[`soccer.ui.why.head.${about}`], 'string', about);
  for (const how of ['goal', 'save', 'miss']) assert.equal(typeof flat[`soccer.ui.kicks.${how}`], 'string');
  for (const kind of ['goal', 'save', 'miss', 'block'])
    assert.equal(typeof flat[`soccer.ui.res.shot.${kind}`], 'string');
  for (const col of ['player', 'pos', 'min', 'goals', 'assists', 'rating'])
    assert.equal(typeof flat[`soccer.ui.box.col.${col}`], 'string');
  for (const tab of TABS) if (tab !== 'why') assert.equal(typeof flat[`soccer.ui.tab.${tab}`], 'string');
});

test('before the kick-off: the matchup, the plan’s five groups, the eleven in its shape and one purple Kick off', () => {
  const s = K.createGame(data, 'Coach', 'standard', 7),
    game = {
      ...nextGameOf(s, K.match.team(s)),
      opp: { name: 'O’Dea <b>', short: 'O<D', record: '2–1–1' },
    },
    markup = clean(pregameHtml(base, { game, plan: planOf(s), eleven: elevenOf(s) }));
  assert.equal(count(markup, 'class="primary'), 1);
  assert.match(markup, /data-sc="kickoff">Kick off</);
  for (const [group, keys] of Object.entries(PLAN_GROUPS))
    for (const key of keys)
      assert.ok(markup.includes(`data-sc="plan" data-group="${group}" data-key="${key}"`), `${group}.${key}`);
  assert.equal(count(markup, 'aria-pressed="true"'), 5, 'one choice a group is on');
  assert.equal(count(markup, '<li class="scp-spot'), 11);
  // each place is said once, by its hidden line: the number and the surname drawn on the pitch are not read
  assert.equal(count(markup, '<span class="scp-name" aria-hidden="true">'), 11);
  assert.equal(count(markup, '<span class="scp-num" aria-hidden="true">'), 11);
  assert.match(markup, /4-4-2 · \d+ on the bench/);
  assert.match(markup, /A league match that ends level is a draw/);
  assert.ok(!markup.includes('data-fb='), 'none of football’s buttons');
  // a playoff says what a level match goes to; a blocked kick-off says why; a short squad is told
  const cup = clean(
    pregameHtml(base, { game: { ...game, playoff: true }, plan: planOf(s), eleven: elevenOf(s) }),
  );
  assert.match(cup, /golden-goal overtime, then to kicks from the mark/);
  const blocked = pregameHtml(base, {
    game,
    plan: planOf(s),
    eleven: null,
    blocked: 'Answer the inbox first.',
  });
  assert.match(blocked, /disabled aria-describedby="scp-why"/);
  assert.match(blocked, /Fewer than seven players can play/);
  // nobody fit to keep goal: the player in goal is marked, and a line says he is out of position
  for (const p of s.players.filter(x => x.pos === 'GK')) p.injury = 2;
  const makeshift = clean(pregameHtml(base, { game, plan: planOf(s), eleven: elevenOf(s) }));
  assert.equal(count(makeshift, 'class="scp-spot out"'), 1);
  assert.match(makeshift, /starts at Goalkeeper: out of position, he plays clearly worse/);
  assert.match(clean(pregameHtml(base, { game: null, plan: {}, eleven: null })), /No match is scheduled/);
});

test('before the kick-off, two of the squad with one surname are told apart under the eleven by an initial', () => {
  // Arrange: a starter and a substitute share a surname; another starter's is his own
  const s = K.createGame(data, 'Coach', 'standard', 7),
    [first, lone] = elevenOf(s).players.map(p => s.players.find(x => x.id === p.id)),
    sub = s.players.find(p => !elevenOf(s).players.some(x => x.id === p.id));
  first.name = 'Zeno Quark';
  sub.name = 'Yuri Quark';
  lone.name = 'Grant Quillfeather'; // no name in the pool
  // Act
  const markup = clean(
      pregameHtml(base, { game: nextGameOf(s, K.match.team(s)), plan: planOf(s), eleven: elevenOf(s) }),
    ),
    names = [...markup.matchAll(/<span class="scp-name" aria-hidden="true">([^<]*)</g)].map(m => m[1]);
  // Assert: the board's name is the whole squad's, so the substitute's surname counts though he is on the bench
  assert.ok(names.includes('Z. Quark'), names.join());
  assert.ok(names.includes('Quillfeather'), names.join());
  assert.match(markup, /Zeno Quark, /, 'the hidden line still says the whole name');
});

test('the bug: both scores, the minute, cards as cards, possession, shots and xG, and the three chances', () => {
  let m,
    c,
    seed = 7;
  do {
    ({ m, c } = match(seed++));
    SC.simTo(m, (_, e) => e.kind === 'card');
  } while (m.clock.period > 1); // a match with a card in its first half
  SC.simTo(m, x => x.clock.period === 2 && x.clock.sec > 600);
  const bug = bugModel({ m, side: 'home', odds: odds(m) }),
    markup = clean(bugHtml(c, bug, { home: '2–1–1', away: '0–3' }));
  assert.equal(count(markup, 'class="fbg-pts"'), 2);
  // a goal just scored: that side's number is marked, the other's is not
  const marked = clean(bugHtml(c, { ...bug, scored: 'away' }));
  assert.equal(count(marked, 'class="fbg-pts"'), 1);
  assert.match(marked, /fbg-team away[^>]*>(?:(?!fbg-team home)[\s\S])*<strong class="fbg-pts scg-scored">/);
  assert.match(markup, />2ND HALF</);
  assert.match(markup, /class="fbg-clock">\d+’</);
  assert.match(markup, /class="scg-card yellow"><i><\/i>\d/);
  assert.match(markup, /aria-label="\d cautioned, \d sent off"/);
  assert.match(markup, />POSSESSION<\/span><b>\d+–\d+%</);
  assert.match(markup, />XG<\/span><b>\d\.\d\d–\d\.\d\d</);
  assert.equal(count(markup, 'class="scg-odd '), 3, 'a win, a draw and a defeat');
  assert.match(markup, /aria-label="Lake Washington: win \d+%, draw \d+%, defeat \d+%"/);
  assert.ok(markup.includes('2–1–1') && markup.includes('0–3'));
  // a playoff has no draw; overtime is golden; during the kicks the board takes the stats' place
  const cup = shootout(),
    again = match(cup.seed, { playoff: true });
  SC.simTo(again.m, (x, e) => x.clock.period === 3 && e.kind !== 'period');
  const golden = clean(bugHtml(again.c, bugModel({ m: again.m, side: 'home', odds: odds(again.m) })));
  assert.match(golden, />GOLDEN GOAL</);
  assert.match(golden, />OVERTIME 1</);
  assert.equal(count(golden, 'class="scg-odd '), 2, 'no draw in a playoff');
  SC.simTo(again.m, x => !!x.shootout && x.shootout.taken.home + x.shootout.taken.away >= 3);
  const board = clean(
    bugHtml(
      again.c,
      bugModel({ m: again.m, side: 'home', odds: odds(again.m) }),
      {},
      kicksModel(again.m.events),
    ),
  );
  assert.match(board, />KICKS FROM THE MARK</);
  assert.match(board, />KICKS<\/span><strong class="fbg-clock"><\/strong>/);
  assert.equal(count(board, 'class="scg-kickrow'), 2);
  assert.equal(count(board, 'scg-kick-goal'), again.m.shootout.goals.home + again.m.shootout.goals.away);
  assert.equal(count(board, 'scg-kick-todo'), 10 - 3);
  assert.ok(!board.includes('POSSESSION'));
  assert.equal(count(board, 'class="scg-odd '), 2);
  const final = clean(
    bugHtml(cup.c, bugModel({ m: cup.m, side: 'home', odds: odds(cup.m) }), {}, kicksModel(cup.m.events)),
  );
  assert.match(final, />FULL TIME</);
  assert.equal(count(final, 'class="scg-odd '), 0, 'nothing left to chance');
});

test('the kicks, kick by kick: a mark a kick in order, scored or not by shape, and room for five each', () => {
  const { m, c } = shootout(),
    kicks = kicksModel(m.events),
    markup = clean(kicksHtml(c, { ...kicks, kicks: kicks.kicks.map(k => ({ ...k, name: 'Kai <i>' })) })),
    most = Math.max(5, m.shootout.taken.home, m.shootout.taken.away);
  assert.equal(count(markup, '<i class="scg-kick '), 2 * most);
  assert.equal(count(markup, 'scg-kick-todo'), 2 * most - kicks.kicks.length);
  assert.match(markup, /aria-label="Lake Washington: \d+ scored of \d+ taken"/);
  assert.ok(markup.includes('Kai &lt;i&gt;: ') && !markup.includes('Kai <i>'));
  assert.equal(count(clean(kicksHtml(c, { kicks: [], home: 0, away: 0 })), 'scg-kick-todo'), 10);
});

test('the momentum chart: a column a minute, the coach’s bar up and the opponent’s down, a mark on each goal', () => {
  const { m, c } = finished(3),
    model = momentumModel(m, 'home'),
    markup = clean(momentumHtml(c, model, { id: 'scg-momentum' }));
  assert.match(markup, /id="scg-momentum"/);
  assert.equal(count(markup, 'class="scg-mom-col'), 80);
  assert.match(markup, /style="--scg-minutes:80"/);
  assert.equal(
    count(markup, '<em class="mine">') + count(markup, '<em class="opp">'),
    new Set(model.goals.map(g => `${g.minute}${g.mine}`)).size,
  );
  assert.match(
    markup,
    /aria-label="Momentum by minute: Lake Washington had the better of \d+ minutes?, O’Dea &lt;b&gt; of \d+ minutes?\."/,
  );
  for (const [, h] of markup.matchAll(/height:([\d.]+)%/g))
    assert.ok(+h >= 0 && +h <= 50, `a bar is ${h}% of the plot`);
  assert.match(markup, /40’<\/span>.*80’<\/span>/);
  const empty = clean(momentumHtml(c, momentumModel(match(3).m, 'home')));
  assert.match(empty, /nothing has been played yet/);
  assert.ok(!empty.includes(' id='));
});

test('the transport and the sideline: one purple Watch, the fast controls, six stackable tweaks, five tactics', () => {
  const { m, c } = match(4),
    state = { watching: false, paused: false, keyMoments: false, speed: 1, over: false },
    transport = clean(transportHtml(c, state));
  assert.equal(count(transport, 'class="primary'), 1);
  for (const name of ['watch', 'next', 'chance', 'key', 'final'])
    assert.ok(transport.includes(`data-sc="${name}"`), name);
  assert.equal(count(transport, 'data-sc="speed"'), SPEEDS.length);
  assert.match(transport, />Next chance</);
  assert.match(clean(transportHtml(c, { ...state, watching: true })), />Pause</);
  assert.match(clean(transportHtml(c, { ...state, paused: true })), />Resume</);
  // Watch's triangle is drawn: iPhones write the character U+25B6 as a coloured emoji (iOS 26.1), and read it aloud
  for (const [keyMoments, name] of [
    [false, 'Watch'],
    [true, 'Watch key moments'],
  ]) {
    const button = clean(transportHtml(c, { ...state, keyMoments })).match(
      /<button[^>]*data-sc="watch"[^>]*>(.*?)<\/button>/s,
    )[1];
    assert.match(button, /^<svg class="scg-play"[^>]*aria-hidden="true"/, 'the triangle is a drawing');
    assert.equal(button.replace(/<svg.*<\/svg>/s, '').trim(), name);
  }
  assert.equal(count(clean(transportHtml(c, { ...state, over: true })), ' disabled'), 5);
  SC.setTactic(m, 'home', 'tweaks.pushForward.on');
  SC.setTactic(m, 'home', 'tweaks.wings.on');
  SC.setTactic(m, 'home', 'pressing.high');
  const sideline = clean(
    sidelineHtml(c, { tactics: m.tactics.home, last: { group: 'pressing', key: 'high' } }),
  );
  assert.equal(count(sideline, 'data-sc="tweak"'), TWEAKS.length);
  assert.equal(TWEAKS.length, 6);
  assert.equal(count(sideline.split('scg-tactic')[0], 'aria-pressed="true"'), 2, 'two tweaks are on at once');
  assert.equal(count(sideline, 'data-sc="tactic"'), Object.values(PLAN_GROUPS).flat().length);
  assert.match(sideline, /data-group="pressing" data-key="high"[^>]*>High</);
  assert.ok(
    sideline.includes(`Pressing: ${flat['soccer.tactic.pressing.high.hint']}`),
    'the last change says what it does',
  );
  const shouted = clean(
    sidelineHtml(c, { tactics: m.tactics.home, last: { group: 'tweaks', key: 'wings' } }),
  );
  assert.ok(shouted.includes(flat['soccer.tactic.tweaks.wings.hint']));
  assert.match(clean(sidelineHtml(c, { tactics: m.tactics.home })), /Shout as many as you like/);
  // during kicks from the mark nothing on the sideline is played any more: every chip is off, and one line says why
  const kicks = clean(
    sidelineHtml(c, {
      tactics: m.tactics.home,
      last: { group: 'pressing', key: 'high' },
      locked: 'No change can be made during kicks from the mark.',
    }),
  );
  assert.equal(count(kicks, ' disabled'), TWEAKS.length + Object.values(PLAN_GROUPS).flat().length);
  assert.equal(count(kicks, 'No change can be made during kicks from the mark.'), 1);
  assert.equal(count(kicks, 'class="fbg-hint'), 1, 'and no hint beside it promises that a change counts');
  assert.equal(count(sideline, ' disabled'), 0);
  assert.match(clean(lastHtml(c, null)), /The kickoff is next/);
  assert.match(
    clean(lastHtml(c, { text: 'A <b> shot', why: true, n: 12 })),
    /A &lt;b&gt; shot.*data-sc="why" data-n="12"/,
  );
  // the line can hold the focus its "Why that shot?" had when the next line has none, out of the Tab order
  assert.match(lastHtml(c, null), /<div class="fbg-last scg-last" id="scg-last" tabindex="-1">/);
});

test('the panels: play-by-play with a Why on every shot, the chance’s parts, the stats, and the bench with its legs', () => {
  const { m, c } = finished(3),
    feed = clean(feedHtml(c, feedLines(m.events, 60)));
  assert.equal(count(feed, 'class="fbg-line'), 60);
  assert.equal(count(feed, 'data-sc="why"'), m.events.slice(-60).filter(e => e.chance).length);
  assert.ok(!/class="fbg-line card/.test(feed), 'no line borrows the game’s .card');
  // whose line it is is never the bar's colour alone: the team's letters with its shape, the coach's a disc
  // (the team of the player the line is about: model.js feedLines)
  const teamOf = id => (m.teams.home.players.some(p => p.id === id) ? 'home' : 'away'),
    sided = m.events
      .slice(-60)
      .filter(e => e.side === 'home' || e.side === 'away')
      .map(e => (e.players?.length ? teamOf(e.players[0]) : e.side));
  assert.equal(count(feed, 'class="scg-who mine"><i></i>LW<'), sided.filter(side => side === 'home').length);
  assert.equal(
    count(feed, 'class="scg-who opp"><i></i>O&lt;D<'),
    sided.filter(side => side === 'away').length,
  );
  assert.match(clean(feedHtml(c, [])), /The kickoff is next/);
  const shot = m.events.findLast(e => e.chance && e.chance.factors.length >= 3),
    why = clean(whyHtml(c, whyModel(shot), 'The line')),
    shownPct = [...why.matchAll(/<b>([+−]?[\d.]+)(?:%| pp)<\/b>/g)].map(x =>
      parseFloat(x[1].replace('−', '-')),
    );
  assert.equal(count(why, 'class="fbg-why-row'), shot.chance.factors.length + 2);
  assert.ok(
    Math.abs(shownPct.slice(1, -1).reduce((a, b) => a + b, 0) - shownPct.at(-1)) < 0.11,
    `${shownPct}`,
  );
  assert.match(why, /From \d+\.\d m\./);
  assert.match(why, new RegExp(`<em class="${shot.chance.made ? 'yes">Goal' : 'no">No goal'}<`));
  assert.match(clean(whyHtml(c, null)), /No shot yet/);
  const box = boxScore(SC.result(m).stats),
    stats = clean(statsHtml(c, box));
  assert.equal(count(stats, '<th scope="row">') - count(stats, 'class="scg-shirt"'), TEAM_ROWS.length);
  assert.match(stats, />Expected goals \(xG\)</);
  assert.match(stats, />\d+ of \d+</);
  assert.equal(count(stats, 'class="scg-shirt"'), 6, 'the top three marks a team');
  const all = clean(ratingsHtml(c, box, 'home'));
  assert.equal(count(all, 'class="scg-shirt"'), box.home.players.length);
  assert.match(all, /class="num scg-mark">\d\.\d</);
  assert.match(clean(ratingsHtml(c, boxScore(SC.result(match(3).m).stats), 'home')), /Nobody has played yet/);
  // the bench: pick, then bring
  // half-time of a match in which nobody at home was sent off or sat out for a card
  let live,
    seed = 5;
  do SC.simTo((live = match(seed++).m), x => x.clock.period === 2);
  while (live.events.some(e => e.kind === 'card' && e.side === 'home'));
  const squad = squadModel(live, 'home'),
    plain = clean(squadHtml(c, squad));
  assert.equal(count(plain, 'data-sc="pick"'), 11);
  assert.equal(count(plain, 'data-sc="bring"'), squad.bench.length);
  assert.equal(
    count(plain, 'data-sc="bring"') - count(plain, ' disabled'),
    0,
    'nobody comes on before someone is picked',
  );
  assert.match(plain, /Pick a player to take off/);
  assert.match(plain, /role="img" aria-label="Energy \d+"/);
  assert.ok(plain.indexOf('On the pitch') < plain.indexOf('>Bench<'));
  const picked = clean(squadHtml(c, squadModel(live, 'home', squad.on[10].id)));
  assert.match(picked, /aria-pressed="true"/);
  assert.match(picked, /Who comes on for .+\? He rates \d+ at ST now/);
  assert.match(picked, /class="scg-note">\d+ at ST</);
  assert.ok(
    picked.indexOf('>Bench<') < picked.indexOf('On the pitch'),
    'the bench comes first once a player is picked',
  );
  assert.equal(count(picked, ' disabled'), 0);
  SC.substitute(live, 'home', squad.on[10].id, squad.bench[0].id);
  const queued = clean(squadHtml(c, squadModel(live, 'home')));
  assert.match(queued, />Coming off</);
  assert.match(queued, />Coming on</);
  // during kicks from the mark: every button is off, and the panel says why
  const kicks = clean(squadHtml(c, { ...squadModel(live, 'home'), locked: true, picked: null }));
  assert.equal(
    count(kicks, 'data-sc="pick"') + count(kicks, 'data-sc="bring"'),
    count(kicks, ' disabled'),
    'no player can be picked or brought on',
  );
  assert.match(kicks, /No change can be made during kicks from the mark/);
  const panels = clean(panelsHtml(c, { tab: 'squad', body: queued }));
  assert.equal(count(panels, 'data-sc="tab"'), 4);
  assert.match(panels, /aria-pressed="true" aria-controls="scg-panel" data-sc="tab" data-tab="squad"/);
});

test('the comparison counts the cards as cards, so its row is as narrow in every language as in English', () => {
  // "2 amarillas · 0 rojas" was wider than the Stats panel's column and pushed the opponent's figures out of it
  for (let seed = 1; seed < 40; seed++) {
    const { m, c } = finished(seed),
      { team } = SC.result(m).stats;
    if (!team.home.yellow) continue;
    const table = clean(teamStatsHtml(c, boxScore(SC.result(m).stats))),
      row = table.match(/<tr>(?:(?!<\/tr>)[\s\S])*>Cards<[\s\S]*?<\/tr>/)[0],
      cell = side =>
        `<span class="scg-cards" role="img" aria-label="${team[side].yellow} yellow · ${team[side].red} red"><span class="scg-card yellow"><i></i>${team[side].yellow}</span><span class="scg-card red"><i></i>${team[side].red}</span></span>`;
    assert.ok(row.includes(`<td>${cell('home')}</td>`), row);
    assert.ok(row.includes(`<td>${cell('away')}</td>`), row);
    assert.ok(
      !/yellow|red/.test(row.replace(/<[^>]*>/g, '')),
      'the sentence is the cards’ label, not their text',
    );
    return;
  }
  assert.fail('no match of 40 with a caution');
});

test('the live page says how large its text is, so the stylesheet gives larger words fewer columns', () => {
  // three columns at the largest text size ran the rails into each other on a laptop
  assert.deepEqual([0.7, 1, 1.15, 1.2, 1.45, 1.5, 1.8, undefined, NaN].map(textLevel), [
    '',
    '',
    '',
    'l',
    'l',
    'xl',
    'xl',
    '',
    '',
  ]);
  const { m, c } = match(2),
    parts = {
      title: 'A v. B',
      meta: '',
      bug: '',
      momentum: '',
      last: '',
      transport: '',
      sideline: '',
      panels: '',
    },
    section = text => liveHtml(c, { ...parts, text }).match(/<section[^>]*data-scg="live"[^>]*>/)[0];
  assert.ok(m);
  assert.ok(!section('').includes('data-text'), 'ordinary text: the page as it is');
  assert.ok(!section(undefined).includes('data-text'));
  assert.match(section('l'), / data-text="l"/);
  assert.match(section('xl'), / data-text="xl"/);
});

test('the live page: every part in its place, the pitch’s slot empty for the view, one purple button', () => {
  const { m, c } = match(2);
  SC.simTo(m, x => x.events.length >= 40);
  const markup = clean(
    liveHtml(c, {
      title: 'A v. B',
      meta: 'Conference · Mar 14',
      bug: bugHtml(c, bugModel({ m, side: 'home', odds: odds(m) })),
      momentum: momentumHtml(c, momentumModel(m, 'home'), { id: 'scg-momentum' }),
      last: lastHtml(c, null),
      transport: transportHtml(c, {
        watching: false,
        paused: false,
        keyMoments: false,
        speed: 1,
        over: false,
      }),
      sideline: sidelineHtml(c, { tactics: m.tactics.home }),
      panels: panelsHtml(c, { tab: 'feed', body: feedHtml(c, feedLines(m.events, 20)) }),
    }),
  );
  assert.equal(count(markup, 'class="primary'), 1);
  assert.match(markup, /data-scg="live" data-side="home"/);
  assert.match(markup, /<div class="fbg-field scg-field" id="scg-field"><\/div>/);
  for (const id of [
    'scg-bug',
    'scg-momentum',
    'scg-last',
    'scg-transport',
    'scg-sideline',
    'scg-panels',
    'scg-panel',
  ])
    assert.equal(count(markup, `id="${id}"`), 1, id);
  assert.ok(!/data-fb=|data-fbg=/.test(markup), 'football’s page hears none of it');
  const ids = [...markup.matchAll(/ id="([^"]+)"/g)].map(x => x[1]);
  assert.equal(new Set(ids).size, ids.length, 'no id twice');
});

test('the eleven and the shot map draw the pitch’s markings from one place, in the laws’ metres', () => {
  const s = K.createGame(data, 'Coach', 'standard', 7),
    pre = pregameHtml(base, { game: nextGameOf(s, K.match.team(s)), plan: planOf(s), eleven: elevenOf(s) }),
    map = shotMapHtml(base, resultsReport(finished(3).m, 'home'));
  assert.ok(pre.includes(`viewBox="${PITCH_VIEW}"`) && pre.includes(pitchMarks()), 'the eleven');
  assert.ok(
    map.includes(`<g class="scr-lines">${pitchMarks({ goals: true })}</g>`),
    'the shot map, with its goals',
  );
  const marks = pitchMarks({ goals: true, spots: 'spot' });
  for (const piece of [
    '<rect x="0" y="0" width="105" height="68"/>',
    '<circle cx="52.5" cy="34" r="9.15"/>',
    '<rect x="88.5" y="13.85" width="16.5" height="40.3"/>',
    '<rect x="99.5" y="24.84" width="5.5" height="18.32"/>',
    '<rect x="105" y="30.34" width="1.6" height="7.32"/>',
    '<circle class="spot" cx="94" cy="34" r="0.6"/>',
  ])
    assert.ok(marks.includes(piece), piece);
});

test('the shot map and the momentum chart say each count in its plural form: 1 goal, 8 shots, 1 minute', () => {
  const { m, c } = finished(3),
    report = resultsReport(m, 'home'),
    first = report.shots.find(shot => shot.side === 'home' && shot.kind === 'goal'),
    // the match's shots with one goal among them, the Kangs', and a shot of the other side first
    one = {
      ...report,
      shots: [report.shots[0], ...report.shots].map((shot, i) => ({
        ...shot,
        ...(i === 0 && { side: 'away' }),
        kind: i && shot === first ? 'goal' : 'save',
      })),
    };
  const shotsOf = side => one.shots.filter(shot => shot.side === side).length,
    label = markup => markup.match(/aria-label="([^"]+)"/)[1],
    english = label(shotMapHtml(base, one));
  assert.equal(
    english,
    `Shot map: Lake Washington ${shotsOf('home')} shots and 1 goal, O’Dea &lt;b&gt; ${shotsOf('away')} shots and 0 goals.`,
  );
  const singles = { ...one, shots: one.shots.filter((shot, i) => shot.side === 'home' || i === 0) };
  assert.match(label(shotMapHtml(base, singles)), /O’Dea &lt;b&gt; 1 shot and 0 goals\.$/);
  // the page's plural rules pick the form: French says 0 as it says 1
  const french = { ...base, plural: n => new Intl.PluralRules('fr').select(n) };
  assert.match(label(shotMapHtml(french, singles)), /1 shot and 0 goal\.$/);
  const bars = [
      { minute: 1, mine: 0.4, theirs: 0.1 },
      { minute: 2, mine: 0.1, theirs: 0.3 },
      { minute: 3, mine: 0.2, theirs: 0.5 },
    ],
    chart = momentumHtml(c, { bars, goals: [], minutes: 3, half: 2, regulation: 3 });
  assert.match(chart, /Lake Washington had the better of 1 minute, O’Dea &lt;b&gt; of 2 minutes\./);
  for (const key of ['res.shotCount', 'res.goalCount', 'live.minuteCount'])
    for (const form of ['one', 'other']) assert.equal(typeof flat[`soccer.ui.${key}.${form}`], 'string');
});

test('the results dialog: the score and the goals, the xG timeline, the shot map, momentum, stats and marks', () => {
  for (const side of ['home', 'away']) {
    const { m } = finished(3),
      report = resultsReport(m, side),
      markup = clean(resultsHtml(base, JSON.parse(JSON.stringify(report))));
    assert.equal(count(markup, 'class="primary'), 1);
    assert.match(
      markup,
      new RegExp(
        `<h1 class="fbg-sr">Lake Washington ${report.score.home}, O’Dea &lt;b&gt; ${report.score.away}</h1>`,
      ),
    );
    const outcome = report.winner === null ? 'DRAW' : report.winner === side ? 'WIN' : 'LOSS';
    assert.ok(markup.includes(`FULL TIME · ${outcome}`), outcome);
    assert.equal(count(markup, '<li><span>'), report.goals.length, 'every goal is listed under its team');
    assert.equal(count(markup, 'class="scr-xg-line'), 2);
    // xG is said in plain words under its chart, for a reader who has never met it
    assert.match(
      markup,
      /<p class="fbg-hint scr-xg-note">xG adds up how good each team’s chances were: a shot that is scored one time in four adds 0\.25\.<\/p>/,
    );
    assert.equal(count(markup, 'class="scr-xg-line mine"'), 1);
    assert.equal(count(markup, 'class="scr-shot'), report.shots.length);
    assert.equal(count(markup, ' scored"'), report.goals.length, 'a filled mark a goal');
    assert.ok(!/class="[^"]*\bgoal\b/.test(markup), 'nothing borrows the game’s .goal');
    assert.equal(count(markup, '<circle class="scr-shot'), report.shots.filter(s => s.side === side).length);
    assert.equal(count(markup, 'class="scg-mom-col'), 80);
    // every section starts with a heading: the momentum chart's is the section's, not a label of its own
    assert.equal(
      count(markup, '<section class="fbr-sec">'),
      [...markup.matchAll(/<section class="fbr-sec">\s*<h2>/g)].length,
    );
    assert.match(markup, /<h2>Momentum<\/h2>/);
    assert.ok(!markup.includes('<span class="fbg-lab">MOMENTUM</span>'), 'said once');
    assert.equal(count(markup, 'class="scg-marks'), 2);
    assert.ok(
      markup.indexOf(`scg-marks ${side} mine`) < markup.lastIndexOf('class="scg-marks'),
      'the coach’s team first',
    );
    assert.ok(!markup.includes('scg-kicks'));
    for (const d of markup.matchAll(/ d="([^"]+)"/g))
      assert.match(d[1], /^[MLHVZ\d .-]+$/, 'a path is numbers');
  }
  // a shot's title says when, who, how much and how it ended
  const { m } = finished(3),
    report = resultsReport(m, 'home'),
    c = { ...base, teams: report.teams, side: 'home' };
  assert.match(
    clean(shotMapHtml(c, report)),
    /<title>\d+’ · [^<·]+ · 0\.\d\d xG · (Goal|Saved|Off target|Blocked)<\/title>/,
  );
  assert.match(
    clean(xgChartHtml(c, report)),
    /aria-label="Expected goals through the match: Lake Washington \d\.\d\d, O’Dea &lt;b&gt; \d\.\d\d\."/,
  );
  // a playoff decided on kicks: said in the eyebrow, shown kick by kick, and the chart runs to 90 minutes
  const cup = shootout(),
    decided = resultsReport(cup.m, 'home'),
    kicks = clean(resultsHtml(base, decided)),
    won = decided.winner === 'home';
  assert.ok(
    kicks.includes(
      `KICKS FROM THE MARK ${decided.shootout.home}–${decided.shootout.away} · ${won ? 'WIN' : 'LOSS'}`,
    ),
  );
  assert.equal(count(kicks, 'class="scg-kickrow'), 2);
  assert.equal(count(kicks, 'class="scg-mom-col'), 90);
  assert.match(kicks, />90’</);
  // a league draw is neither
  for (let seed = 1; seed < 60; seed++) {
    const drawn = finished(seed);
    if (SC.result(drawn.m).winner !== null) continue;
    const markup = clean(resultsHtml(base, resultsReport(drawn.m, 'home')));
    assert.ok(markup.includes('FULL TIME · DRAW') && markup.includes('class="fbr scr drawn"'));
    assert.ok(!markup.includes('fbr-team home mine won') && !markup.includes(' won"'));
    return;
  }
  assert.fail('no draw in 60 league matches');
});

/* A match the home side (seven players, tackling hard) is cut under seven in after scoring, so the forfeit's score
   (RULES.forfeitGoals to the other team, nothing to it) is not the play's. */
function abandonedAfterScoring() {
  const seven = team => {
    const keeper = team.players.find(p => p.pos === 'GK');
    return { ...team, players: [keeper, ...team.players.filter(p => p !== keeper).slice(0, 6)] };
  };
  for (let seed = 1; seed < 200; seed++) {
    const m = SC.createMatch({
      home: seven(SC.makeOpponent('Lake Washington', 72, seed * 2 + 1)),
      away: { ...SC.makeOpponent('O’Dea <b>', 70, seed * 2 + 2), short: 'O<D' },
      seed,
      tactics: { home: { tweaks: ['hardTackling'] } },
    });
    SC.simToEnd(m);
    const scored = m.events.filter(e => e.kind === 'goal' && e.side === 'home').length;
    if (m.abandoned === 'home' && scored && m.score.home === 0) return { m, scored };
  }
  throw Error('no abandoned match in 200 in which the short side had scored');
}

test('an abandoned match’s results say so: the eyebrow, a line on the forfeit’s score, the play’s goals counted', () => {
  const { m, scored } = abandonedAfterScoring(),
    whistle = m.events.at(-1);
  for (const side of ['home', 'away']) {
    const report = JSON.parse(JSON.stringify(resultsReport(m, side))),
      markup = clean(resultsHtml(base, report)),
      outcome = side === 'away' ? 'WIN' : 'LOSS';
    assert.deepEqual(report.abandoned, { side: 'home', minute: whistle.minute });
    assert.ok(markup.includes(`ABANDONED · ${outcome}`), `the eyebrow says it was abandoned (${side})`);
    assert.ok(!markup.includes('FULL TIME'), 'not full time');
    assert.match(markup, /<strong>0<\/strong>/, 'the score is the forfeit’s');
    assert.ok(
      markup.includes(
        `Lake Washington fell below seven players at ${whistle.minute}’ and forfeit the match: the score is the one recorded for the forfeit.`,
      ),
      'a line says the score is the forfeit’s',
    );
    // the goals, the shot map and the figures are the play's, and the shot map counts the goals it fills
    assert.equal(count(markup, '<li><span>'), report.goals.length);
    assert.equal(report.goals.filter(g => g.side === 'home').length, scored);
    assert.match(markup, new RegExp(`Shot map: Lake Washington \\d+ shots? and ${scored} goals?,`));
  }
  // a match played to the whistle has no such line
  const played = resultsReport(finished(3).m, 'home');
  assert.equal(played.abandoned, null);
  assert.ok(!clean(resultsHtml(base, played)).includes('fell below seven'));
});

test('the page’s stylesheets animate only transform and opacity (src/ui/README.md)', () => {
  const sheets = [
    'soccergame.css',
    'soccergame.full.css',
    'soccergame.compact.css',
    'soccerresult.css',
    'squad.css',
    'squad.full.css',
    'squad.compact.css',
  ];
  for (const sheet of sheets) {
    const css = read(`../src/ui/css/${sheet}`);
    for (const [, value] of css.matchAll(/(?:^|[;{\s])transition(?:-property)?\s*:\s*([^;}]+)/g))
      for (const part of value.split(','))
        assert.ok(
          ['transform', 'opacity', 'none'].includes(part.trim().split(/\s+/)[0]),
          `${sheet}: "${part.trim()}" animates a property that lays the page out`,
        );
  }
});

// The score bug shows the crests' letters alone once it is narrower than 600 px at 100% zoom: a 1366 × 768 window
// (a 618 px bug) keeps the names, a 1280 × 720 one (545 px) has no room for them in two lines in every language
// (scripts/e2e/soccerGame.mjs NARROW). WebKit (Safari) compares a px container threshold with a layout-sized
// container's width times the page zoom, so at 85% a 620 px switch hid the names at about 729 px; an em threshold is
// read right there. The bug is a query box as tests/zoomSafe.test.js pins them: its own 16px is a fixed anchor and its
// contents take the page's text size back, so the switch stays at 600 px at every text size and in every language.
test('the score bug hides the team names at 600 px at 100%, in em, at every text size and page zoom', () => {
  const css = read('../src/ui/css/soccergame.css').replace(/\/\*[\s\S]*?\*\//g, ''),
    own = /\.scg-bug\s*\{([^}]*)\}/.exec(css)[1],
    anchor = /font-size:\s*([\d.]+)px\s*;/.exec(own),
    threshold = /@container scg-bug \(max-width:\s*([\d.]+)(em|px)\)/.exec(css);
  assert.ok(anchor, 'the bug has a fixed font size of its own, not one that follows --ts or --ls');
  assert.match(
    css,
    /:where\(\.scg-bug\) > \*\s*\{\s*font-size:\s*calc\(15px \* var\(--ts, 1\) \* var\(--ls, 1\)\);\s*\}/,
    'its contents take the page’s text size back',
  );
  assert.equal(threshold[2], 'em', 'an em threshold, which WebKit reads right at page zoom');
  assert.equal(+threshold[1] * +anchor[1], 600, '600 px at 100%');
});

test('every string of the page is used by some view, or by the controller', () => {
  const controller = SOURCES.map(read).join('\n'),
    named = key =>
      controller.includes(`'${key.replace('soccer.ui.', '')}'`) || controller.includes(`'${key}'`),
    // a plural form is named where its block is (views/words.js counted picks the form)
    formNamed = key => /\.(one|other)$/.test(key) && named(key.replace(/\.(one|other)$/, '')),
    prefixes = [
      'field.',
      'team.',
      'why.head.',
      'kicks.',
      'res.shot.',
      'res.how.',
      'box.col.',
      'tab.',
      'period.',
    ],
    unused = Object.keys(strings.en).filter(
      key =>
        !used.has(key) &&
        !named(key) &&
        !formNamed(key) &&
        !prefixes.some(p => key.startsWith(`soccer.ui.${p}`)),
    );
  assert.deepEqual(unused, []);
  assert.ok(Object.keys(TACTICS.tweaks).every(key => used.has(`soccer.tactic.tweaks.${key}.name`)));
});

test('the gold bar of a chosen chip, a picked player and the winning side is a box of its own, never an inset shadow', () => {
  // WebKit leaves an inset shadow out for some widths when a pixel ratio is not whole or is 3, as an iPhone's is: on a
  // 390 px screen the 4× chip was chosen with no bar under it, on a 402 px one the 4-4-2 chip
  const css = ['soccergame', 'soccergame.full', 'soccergame.compact', 'soccerresult']
      .map(name => fs.readFileSync(new URL(`../src/ui/css/${name}.css`, import.meta.url), 'utf8'))
      .join('\n')
      .replace(/\/\*[^]*?\*\//g, ''),
    rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
      selector: selector.trim(),
      body,
    }));
  assert.deepEqual(
    rules.filter(r => /box-shadow:[^;]*\binset\b/.test(r.body)).map(r => r.selector),
    [],
    'no inset shadow in soccer’s stylesheets',
  );
  // the chip and the winning side are football's (footballgame.css, footballresult.css): soccer takes the shadow off
  for (const part of ['.fbg-chip[aria-pressed', '.scg-player[aria-pressed', '.fbr-team.won']) {
    const mine = rules.filter(r => r.selector.includes(part));
    assert.ok(
      mine.some(r => r.selector.includes('::after') && /background: var\(--fb-gold\)/.test(r.body)),
      `${part}: the bar is drawn as a box`,
    );
    if (!part.startsWith('.scg'))
      assert.ok(
        mine.some(r => !r.selector.includes('::') && /box-shadow: none/.test(r.body)),
        `${part}: football’s inset shadow is off`,
      );
  }
});

test('on a phone two quick taps on a button are two presses, not a double-tap zoom', () => {
  const css = fs.readFileSync(new URL('../src/ui/css/soccergame.compact.css', import.meta.url), 'utf8');
  assert.match(css, /:is\(\.scg, \.scp\) button \{\s*touch-action: manipulation;/);
});

test('the results’ marks scroll sideways in a frame of their own and a long name under the score breaks, so the dialog never scrolls sideways', () => {
  // In Hindi, whose headings are single words, a team's marks are wider than a phone's column from text 1.5, and a
  // long surname in the goals took its side of the score past the dialog's edge at text 1.8: the whole dialog
  // scrolled sideways (scripts/e2e/soccerGame.mjs checks it, and that marks only a little too wide still show whole)
  // Arrange
  const rules = [
      ...read('../src/ui/css/soccerresult.css')
        .replace(/\/\*[^]*?\*\//g, '')
        .matchAll(/([^{}]+)\{([^{}]*)\}/g),
    ].map(([, selector, body]) => ({ selector: selector.trim(), body })),
    declared = (selector, prop) =>
      rules
        .filter(r => r.selector.split(',').some(s => s.trim() === selector))
        .flatMap(r => [...r.body.matchAll(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'g'))])
        .map(m => m[1].trim());
  // Act
  const frame = declared('.scr .scg-marks', 'overflow-x'),
    goals = declared('.scr-goals', 'overflow-wrap');
  // Assert
  assert.deepEqual(frame, ['auto'], 'a team’s marks are a frame of their own that scrolls sideways');
  assert.deepEqual(goals, ['anywhere'], 'a name in the goals breaks where it must');
});

// A rule list split at its top-level commas only, so `:is(.a, .b)` stays whole.
const selectorList = list => {
  const out = [];
  let depth = 0,
    cur = '';
  for (const ch of list) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  return [...out, cur.trim()];
};
// A stylesheet's declarations: (selector, property, the @media its rule stands in, '' for none) => their values.
const declarations = file => {
  const rules = [],
    open = [];
  let text = '';
  for (const ch of read(file).replace(/\/\*[^]*?\*\//g, '')) {
    if (ch === '{') {
      open.push(text.split(';').pop().trim().replace(/\s+/g, ' '));
      text = '';
    } else if (ch === '}') {
      const prelude = open.pop();
      if (!prelude.startsWith('@'))
        rules.push({ media: open.join(' '), selectors: selectorList(prelude), body: text });
      text = '';
    } else text += ch;
  }
  return (selector, prop, media = '') =>
    rules
      .filter(r => r.media === media && r.selectors.includes(selector))
      .flatMap(r => [...r.body.matchAll(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'g'))])
      .map(m => m[1].trim());
};

test('a team’s marks reach as far into the room beside them as shows whole what ran into it whole, and never past it', () => {
  // Each team's marks scroll in a frame that reaches past their column (--scr-reach) into the room beside it. Before
  // there was a frame, marks a little too wide ran on into that room, their ratings whole, without scrolling the dialog
  // sideways: into its margin (style.css .modal-content: 35px in a wider window, 22px on a phone) or, the first team's
  // in a wider window, into the gap to the second's. A frame 16px into the margin cut them (Hindi at text 1.5 on a
  // 768px tablet: the second team's 7.7 showed as "7."). A rating and its heading end a cell's padding inside the
  // cell, so a frame that stops no further short of the room's edge than that shows whole whatever ran into the room
  // whole; and stopping inside the room, it never scrolls the dialog sideways or runs over the second team's marks.
  // The foot's plate reaches as far as the frame beside the margin (the same rule), so no row shows beside Continue
  // as the marks scroll under it. scripts/e2e/soccerGame.mjs checks it on a phone and a tablet.
  // Arrange
  const style = declarations('../src/style.css'),
    result = declarations('../src/ui/css/soccerresult.css'),
    game = declarations('../src/ui/css/soccergame.css'),
    full = declarations('../src/ui/css/soccergame.full.css'),
    compact = declarations('../src/ui/css/soccergame.compact.css'),
    px = value => parseFloat(value),
    // a rule of the layout's own sheet, or else the reach every frame takes from .scr
    reachOf = values => px(values[0] ?? result('.scr', '--scr-reach')[0]),
    cell = px(game('.scg-ratings td', 'padding')[0].split(' ')[1]);
  // Act
  const places = [
    {
      where: 'a wider window, the second team’s marks and the foot beside the margin',
      reach: reachOf(
        full(":root[data-mode='full'] .scr :is(.scg-marks:last-child, .fbr-foot)", '--scr-reach'),
      ),
      room: px(style('.modal-content', 'padding')[0]),
      cell,
    },
    {
      where: 'a wider window, the first team’s marks beside the gap to the second’s',
      reach: reachOf([]),
      room: px(result('.scr-ratings', 'gap')[0]),
      cell,
    },
    {
      where: 'a phone, each team’s marks and the foot beside the margin',
      reach: reachOf(compact(":root[data-mode='compact'] .scr", '--scr-reach')),
      room: px(style('.modal-content', 'padding', '@media (max-width: 620px)')[0].split(' ')[1]),
      cell: px(compact(":root[data-mode='compact'] .scg-ratings :is(th, td)", 'padding-inline')[0]),
    },
  ];
  // Assert
  for (const { where, reach, room, cell: inside } of places) {
    assert.ok(reach < room, `${where}: the frame stops inside the room beside it (${reach}px of ${room}px)`);
    assert.ok(
      room - reach <= inside,
      `${where}: the frame stops no further short of the room's edge (${room - reach}px) than a rating ends inside its cell (${inside}px)`,
    );
  }
});

test('Continue, wider than a 320px phone’s column at text 1.8, runs on into the margin without widening the column', () => {
  // The frames reach into the margin from the column's edge, so the column must be no wider than the dialog's content
  // box. Continue, which cannot break, is the widest thing in it on the narrowest phone at the largest text (CONTINUAR
  // at 1.8 on a 320px phone, 22px wider than the column): it widened the column, took everything in it past the
  // column's edge and the frames and the foot's plate past the margin, and the dialog scrolled sideways. The foot may
  // be narrower than Continue, which stands at its end and runs on past it there, into the margin, as it did.
  // scripts/e2e/soccerGame.mjs checks it on a 320px phone.
  // Arrange
  const result = declarations('../src/ui/css/soccerresult.css');
  // Act
  const least = result('.scr .fbr-foot', 'min-width'),
    end = [
      ...result('.scr .fbr-foot', 'justify-content'),
      ...result('.scr .fbr-foot > .primary', 'margin-inline-start'),
    ];
  // Assert
  assert.deepEqual(least, ['0'], 'the foot never widens the column, whatever Continue’s width');
  assert.deepEqual(
    end,
    ['flex-start', 'auto'],
    'Continue stands at the foot’s end and runs on past it at that end',
  );
});
