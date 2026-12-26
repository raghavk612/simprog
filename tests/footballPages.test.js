// Football's game day in the real app (src/sports/chunks/football.js, src/sports/football/ui/game.js): the results dialog's
// report kept on s.lastGame so it can be opened again, the season validator that accepts it and refuses a damaged
// one, the page before kickoff (a short roster's warning, the last game, the season's end) and the forfeit's recap,
// which says the sport's own minimum.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import en from '../src/i18n/locales/en.js';
import * as FB from '../src/sports/football/engine.js';
import * as F from '../src/sports/football/season.js';
import '../src/sports/register.js';
import * as E from '../src/engine.js';
import { finishWithReport, planOf, nextGameOf, roundKey } from '../src/sports/football/ui/adapters.js';
import { FINAL_ROUND } from '../src/ui/views/climb.js';
import { dataHtml } from '../src/ui/views/data.js';
import { sportSettings } from '../src/settingsDialog.js';
import { sportById } from '../src/sports/index.js';
import { ACTIONS, DEFAULT_KEYS, rebind } from '../src/keys.js';
import { pregameHtml } from '../src/sports/football/ui/views/pregame.js';
import { resultsHtml, resultsReport } from '../src/sports/football/ui/views/results.js';
import { forfeitRecapHtml } from '../src/ui/views/gradeWatch.js';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = read('./fixtures/football.json');
const season = (seed = 7) => F.createGame(data, 'Football test', 'standard', seed);
const roundTrip = s => JSON.parse(JSON.stringify(s));
const REPORT_MAX_BYTES = 60_000; // the report rides in every save written until the next game

function flatten(value, prefix = '', out = {}) {
  if (typeof value === 'string') out[prefix] = value;
  else for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}
const flat = flatten(en);
const t = (key, params = {}) => {
  assert.equal(typeof flat[key], 'string', `no string for ${key}`);
  return flat[key].replace(/\{\{(\w+)\}\}/g, (all, name) => String(params[name]));
};
const base = { t, up: s => String(s).toUpperCase(), n: (v, d = 0) => Number(v).toFixed(d) };
const played = (seed = 7) => {
  const s = season(seed);
  F.match.start(s);
  FB.simToEnd(s.match.m);
  return s;
};

test('finishWithReport settles the game and keeps the results report, read before the match was cleared', () => {
  const s = played(),
    expected = resultsReport(s.match.m, s.match.kangs),
    last = finishWithReport(s, F.match.finish);
  assert.equal(s.match, null, 'the season layer settled it');
  assert.equal(s.lastGame, last);
  assert.deepEqual(last.report, expected);
  assert.equal(last.won, s.results.at(-1).won, 'the season layer’s own s.lastGame is kept around it');
  assert.ok(JSON.stringify(last.report).length < REPORT_MAX_BYTES, 'small enough for the save');
  const again = roundTrip(s);
  assert.ok(F.validSave(again), 'the validator accepts a save that keeps it');
  const dialog = resultsHtml(base, again.lastGame.report);
  assert.match(dialog, /class="fbr-graph"/, 'the dialog opens again from the save, with its WP graph');
  assert.doesNotMatch(dialog, /undefined|NaN/);
});

test('finishWithReport refuses as the season layer does when no game is on', () => {
  const s = season();
  assert.throws(() => finishWithReport(s, F.match.finish), /no game is being played/);
});

test('a damaged report on s.lastGame is refused on load, never thrown on when the dialog opens again', () => {
  const s = played(11);
  finishWithReport(s, F.match.finish);
  const broken = [
    r => (r.side = 'left'),
    r => delete r.teams,
    r => (r.score.home = -1),
    r => (r.wp.points = 'x'),
    r => (r.wp.points[1].wp = 2),
    r => (r.drives = {}),
    r => delete r.box.away,
    // what the dialog's team comparison, leaders and drive rows read (views/panels.js, views/results.js driveRow)
    r => (r.box.home.leaders = {}),
    r => (r.box.away.leaders.passing = [null]),
    r => (r.box.home.leaders.defense = [{ name: 'Ana Ruiz' }]),
    r => (r.box.home.team = {}),
    r => (r.box.away.team.passing = 12),
    r => (r.box.home.team.thirdDown = { made: 'two', att: 5 }),
    r => (r.box.away.team.possession = '12:00'),
    r => delete r.drives[0].time,
    r => delete r.drives[0].sec,
    r => (r.drives[0].period = 0),
    r => (r.drives[0].from = 'own 20'),
    r => (r.drives[0].plays = -1),
    r => (r.drives[0].yards = null),
    r => (r.drives[0].result = 4),
  ];
  for (const [i, damage] of broken.entries()) {
    const copy = roundTrip(s);
    damage(copy.lastGame.report);
    assert.equal(F.validSave(copy), false, `damage ${i} is refused`);
  }
  const copy = roundTrip(s);
  copy.lastGame.report = 'report';
  assert.equal(F.validSave(copy), false, 'a report that is not an object');
  delete copy.lastGame.report;
  assert.ok(F.validSave(copy), 'a save from before the report was kept still loads');
});

test('before kickoff: a short roster’s warning leaves Kick off on (it forfeits), and the last game can open again', () => {
  const s = season(),
    game = {
      kangs: { name: 'Kangs', short: 'K', record: '0–1' },
      opp: { name: 'Mount Si', short: 'MS', record: '1–0' },
      home: true,
      when: 'Sep 5',
      venue: '',
      type: '',
    },
    notice = 'Only 9 players may play and a team needs 11: playing now forfeits the game.',
    last = { label: 'Last game', text: 'Final: Kangs 21, Bothell 14', results: true };
  const page = pregameHtml(base, { game, plan: planOf(s), notice, last });
  assert.equal(page.match(/class="primary/g).length, 1, 'Kick off stays the one purple button');
  assert.match(page, /data-fb="kickoff">Kick off</, 'and it is on');
  assert.match(page, /role="status"[^>]*>Only 9 players may play/);
  assert.match(page, /Last game<\/span> Final: Kangs 21, Bothell 14/);
  assert.match(page, /<button type="button" class="text-button[^"]*" data-fb="results-open">See the result</);
  const forfeit = pregameHtml(base, {
    game,
    plan: planOf(s),
    last: {
      label: 'Last game',
      text: 'Forfeit against Bothell: too few players could play.',
      results: false,
    },
  });
  assert.match(forfeit, /Forfeit against Bothell/);
  assert.doesNotMatch(forfeit, /results-open/, 'a forfeit has no results dialog to open again');
  assert.doesNotMatch(pregameHtml(base, { game, plan: planOf(s) }), /fbp-last|role="status"/);
});

test('the page before kickoff names the home team first, as the live game does: away, the opponent leads', () => {
  const s = season(),
    game = home => ({
      kangs: { name: 'Lake Washington', short: 'LW', record: '0–1' },
      opp: { name: 'Wenatchee', short: 'WEN', record: '1–0' },
      home,
      when: 'Sep 5',
      venue: '',
      type: '',
    }),
    title = home =>
      pregameHtml(base, { game: game(home), plan: planOf(s) }).match(/<h1[^>]*>([^<]*)<\/h1>/)[1];
  assert.equal(title(true), 'Lake Washington v. Wenatchee');
  assert.equal(title(false), 'Wenatchee v. Lake Washington');
});

test('Game day names a playoff round as the Bracket does: Round 1, Quarterfinal, Semifinal, Final', () => {
  const s = season(),
    { cut, rounds } = E.runBracket(s),
    n = rounds.length,
    words = { round: id => t(roundKey(id)) };
  const named = rounds.map((r, i) => {
    assert.equal(
      roundKey(s.schedule[cut + i].round),
      `bracket.round.${FINAL_ROUND - (n - 1 - i)}`,
      'the Bracket’s key',
    );
    return nextGameOf({ ...s, week: cut + i }, { name: 'Lake Washington' }, words).type;
  });
  assert.deepEqual(named, ['Round 1', 'Quarterfinal', 'Semifinal', 'Final']);
});

test('the season’s end: the record, the last game and one purple way to the Journal', () => {
  const page = pregameHtml(base, {
    game: null,
    plan: planOf(season()),
    over: { title: 'The season is over.', record: 'Record 8–6', next: 'Open the season journal' },
    last: { label: 'Last game', text: 'Final: Kangs 7, Bothell 10', results: true },
  });
  assert.equal(page.match(/class="primary/g).length, 1);
  assert.match(page, /<h1 tabindex="-1">The season is over\.<\/h1>/);
  assert.match(page, /Record 8–6/);
  assert.match(page, /class="primary wide" data-view="season">Open the season journal</);
  assert.match(page, /data-fb="results-open"/);
  assert.doesNotMatch(page, /No game is scheduled/);
});

test('the forfeit’s recap says the sport’s minimum when the record carries one, basketball’s five otherwise', () => {
  const r = { opponent: 'Bothell', forfeit: { eligible: 9, gpa: 1, injured: 2, tired: 0 } };
  assert.match(forfeitRecapHtml(r), /A team needs 5 to start/, 'basketball’s record, as before');
  assert.match(
    forfeitRecapHtml({ ...r, forfeit: { ...r.forfeit, need: 11 } }),
    /Only 9 of 12 players could play\. A team needs 11 to start/,
  );
});

test('the Journal’s past game counts total yards as the results dialog does: net of sacks', async () => {
  const { screens } = await import('../src/sports/football/screens.js'),
    { boxScore } = await import('../src/sports/football/ui/summary.js'),
    total = screens.result.rows.find(row => row.key === 'totalYards');
  let sacked = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const m = FB.createMatch({
      home: FB.makeOpponent('Lake Washington', 70, seed * 2 + 1),
      away: FB.makeOpponent('Wenatchee', 70, seed * 2 + 2),
      seed,
    });
    FB.simToEnd(m);
    const { stats } = FB.result(m),
      box = boxScore(stats);
    for (const side of ['home', 'away']) {
      sacked += stats.team[side].sackYds > 0;
      assert.equal(total.of(stats.team[side]), box[side].team.totalYards, `seed ${seed} ${side}`);
    }
  }
  assert.ok(sacked > 5, `${sacked} sides were sacked`);
});

test('the Data page with football’s snapshot: no empty roster table and no drawer of rosters that list nobody', () => {
  const snap = read('../public/data/football.json'),
    kangs = read('../public/data/kangs.json'),
    page = (data, pick) =>
      dataHtml({ data, today: new Date(2026, 8, 1), pick, coached: pick, kangsLogo: '/k.png', sport: null });
  for (const pick of Object.keys(snap.levels)) {
    assert.equal(snap.levels[pick].players.length, 0, `${pick}: football publishes no names`);
    const html = page(snap, pick),
      roster = html.match(/<section class="card dk-roster"[\s\S]*?<\/section>/)[0];
    assert.doesNotMatch(roster, /<table/, `${pick}: no table with no rows`);
    assert.ok(roster.includes(en.data.noRoster), `${pick}: it says why`);
    assert.ok(!roster.includes('KingCo roster ('), `${pick}: and claims no published roster`);
    assert.match(roster, /data-action|href=/, `${pick}: the KingCo page stays a link`);
    assert.doesNotMatch(html, /dk-opps|dk-opp-team/, `${pick}: no opponents drawer without a name in it`);
  }
  // basketball's snapshot, with names: its table and its drawer as before
  const hoops = page(kangs, 'jv');
  assert.match(hoops, /<section class="card dk-roster"[\s\S]*?<table/);
  assert.ok(!hoops.includes(en.data.noRoster ?? '\u0000'));
  assert.match(hoops, /class="card dk-opps"/);
});

test('Settings in a football season lists only the shortcuts football reads, and no assistant-coach tips', () => {
  const football = sportSettings(sportById('football')),
    live = fs.readFileSync(new URL('../src/sports/football/ui/shortcuts.js', import.meta.url), 'utf8');
  assert.deepEqual(football.actions, [
    'playPause',
    'nextPlay',
    'timeout',
    'speed',
    'sound',
    'settings',
    'rules',
  ]);
  for (const a of ['playPause', 'nextPlay', 'timeout', 'speed'])
    assert.match(live, new RegExp(`keys\\.${a}\\b`), `football's page reads ${a}`);
  assert.equal(football.tips, false, 'the lessons and tips are basketball’s');
  assert.deepEqual(
    sportSettings(sportById('basketball')),
    { actions: ACTIONS, tips: true },
    'basketball’s as before',
  );
});

test('Settings in a football season binds Timeout to Q: the basketball-only shortcut there moves, and is not named', () => {
  // Arrange
  const football = sportSettings(sportById('football')).actions,
    basketball = sportSettings(sportById('basketball')).actions,
    defaults = { ...DEFAULT_KEYS },
    unique = keys => new Set(ACTIONS.map(a => keys[a])).size === ACTIONS.length,
    dialog = fs.readFileSync(new URL('../src/settingsDialog.js', import.meta.url), 'utf8');
  // Act
  const q = rebind(DEFAULT_KEYS, 'timeout', 'KeyQ', football),
    one = rebind(DEFAULT_KEYS, 'timeout', 'Digit1', football),
    home = rebind({ ...DEFAULT_KEYS, skipQuarter: 'KeyZ' }, 'timeout', 'KeyZ', football);
  // Assert
  assert.deepEqual(
    q,
    { keys: { ...DEFAULT_KEYS, timeout: 'KeyQ', skipQuarter: 'KeyT' } },
    'not refused: Skip quarter (basketball’s) takes the key Timeout left, as its own Q is Timeout’s now',
  );
  assert.deepEqual(
    one,
    { keys: { ...DEFAULT_KEYS, timeout: 'Digit1', camWide: 'KeyT' } },
    'a camera key too',
  );
  assert.equal(home.keys.skipQuarter, 'KeyQ', 'a moved shortcut goes back to its default when that is free');
  for (const { keys } of [q, one, home]) assert.ok(unique(keys), 'every action keeps a key of its own');
  assert.deepEqual(DEFAULT_KEYS, defaults, 'the bindings given are not changed');
  // what football lists is still refused by name, and a reserved key is still refused
  assert.deepEqual(rebind(DEFAULT_KEYS, 'timeout', 'KeyW', football), { clash: 'playPause' });
  assert.deepEqual(rebind(DEFAULT_KEYS, 'timeout', 'Escape', football), { clash: 'reserved' });
  // basketball as before: it lists every shortcut, so Q is refused as Skip quarter’s
  assert.deepEqual(rebind(DEFAULT_KEYS, 'timeout', 'KeyQ', basketball), { clash: 'skipQuarter' });
  assert.deepEqual(rebind(DEFAULT_KEYS, 'timeout', 'KeyQ'), { clash: 'skipQuarter' });
  assert.deepEqual(rebind(DEFAULT_KEYS, 'timeout', 'KeyZ', basketball), {
    keys: { ...DEFAULT_KEYS, timeout: 'KeyZ' },
  });
  assert.match(
    dialog,
    /rebind\(keys, action, e\.code, sportSettings\(\)\.actions\)/,
    'the dialog binds with the sport’s own list',
  );
});
