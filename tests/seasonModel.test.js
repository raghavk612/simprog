import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { standingsRows } from '../src/ui/lists.js';
import { standingsRank } from '../src/recap.js';
import { PREP } from '../src/prepPlan.js';
import { startingPlan } from '../src/ui/views/gameday.js';
import {
  TILE_STATES,
  tileState,
  gameTiles,
  climbModel,
  qualifyGauge,
  trailRows,
  bracketSeed,
  railModel,
  RAIL_VIEWS,
} from '../src/ui/seasonModel.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const season = (difficulty = 'standard') => {
  const s = E.createGame(data, 'Strip', difficulty, 7);
  E.autoLineup(s);
  return s;
};
const playOne = s => {
  E.endBreak(s);
  if (s.pendingEvent) s.pendingEvent = null;
  E.startMatch(s);
  while (s.match) E.possession(s);
  if (s.press) s.press.done = true;
  else s.press = { week: s.week, done: true };
  return s;
};

// A season with stand-in results: `won` says each played game's outcome, oldest first.
const played = (won, { finished = false } = {}) => {
  const s = season();
  s.results = won.map((w, i) => ({
    ...s.schedule[i],
    won: w,
    home: w ? 60 : 40,
    away: w ? 40 : 60,
    week: i,
    line: {},
    box: {},
    events: [],
    ripples: [],
  }));
  s.week = won.length;
  s.wins = won.filter(Boolean).length;
  s.losses = won.length - s.wins;
  s.finished = finished;
  return s;
};
const many = (n, w) => Array.from({ length: n }, () => w);

test('a tile’s state is one of six, read from the result, the week and the run: the tile-state model', () => {
  assert.deepEqual(TILE_STATES, ['won', 'lost', 'next', 'upcoming', 'out', 'missed']);
  const r = { won: true },
    l = { won: false };
  assert.equal(tileState({ result: r }), 'won');
  assert.equal(tileState({ result: l }), 'lost');
  assert.equal(tileState({ result: l, runStatus: 'lost' }), 'lost', 'a result outranks the run’s word');
  assert.equal(tileState({ isNext: true }), 'next');
  assert.equal(tileState({}), 'upcoming');
  assert.equal(tileState({ over: true }), 'out', 'a season that ended early leaves its games unplayed');
  assert.equal(tileState({ over: true, runStatus: 'missed' }), 'missed');
  assert.equal(tileState({ runStatus: 'out' }), 'out');
  assert.equal(tileState({ runStatus: 'upcoming' }), 'upcoming');
  assert.equal(tileState({ runStatus: 'next', isNext: true }), 'next');
});
test('one tile per scheduled game, numbered 01.., each with its opponent, home or away and its date', () => {
  const s = season(),
    { tiles } = gameTiles(s);
  assert.equal(tiles.length, s.schedule.length);
  assert.deepEqual(
    tiles.map(c => c.n),
    s.schedule.map((_, i) => String(i + 1).padStart(2, '0')),
  );
  tiles.forEach((c, i) => {
    assert.equal(c.index, i);
    assert.equal(c.opponent, s.schedule[i].opponent);
    assert.equal(c.home, !!s.schedule[i].home);
    assert.equal(c.date, s.schedule[i].date);
  });
  assert.equal(gameTiles(season('rookie')).tiles.length, season('rookie').schedule.length);
});
test('before a game is played the first tile is next and every other is upcoming, with no score', () => {
  const { tiles } = gameTiles(season());
  assert.equal(tiles[0].state, 'next');
  assert.ok(tiles.slice(1).every(c => c.state === 'upcoming'));
  assert.ok(tiles.every(c => c.score === null && c.forfeit === false));
});
test('a played game shows its result (the Kangs’ score first), and the game after it is the one next', () => {
  const s = playOne(season());
  const { tiles } = gameTiles(s),
    r = s.results[0];
  assert.equal(tiles[0].state, r.won ? 'won' : 'lost');
  assert.deepEqual(tiles[0].score, { for: r.home, against: r.away });
  assert.equal(tiles[1].state, 'next');
  assert.equal(tiles.filter(c => c.state === 'next').length, 1);
});
test('a forfeit is a loss, 0–2, that says it is a forfeit', () => {
  const s = played([true, false]);
  s.results[1] = {
    ...s.results[1],
    ...E.FORFEIT_SCORE,
    forfeit: { eligible: 4, gpa: 8, injured: 0, tired: 0 },
  };
  const tile = gameTiles(s).tiles[1];
  assert.equal(tile.state, 'lost');
  assert.equal(tile.forfeit, true);
  assert.deepEqual(tile.score, { for: E.FORFEIT_SCORE.home, against: E.FORFEIT_SCORE.away });
});
test('the run’s divider stands where the engine starts the run, whatever the season’s length', () => {
  for (const s of [season(), season('rookie')]) {
    const P = E.seasonPlan(s),
      m = gameTiles(s);
    assert.equal(m.runAt, P.cut);
    assert.equal(m.runAt, s.schedule.length - E.runBracket(s).rounds.length);
    assert.deepEqual(
      m.tiles.map(c => c.run),
      s.schedule.map((_, i) => i >= P.cut),
    );
    assert.deepEqual(
      m.tiles.filter(c => c.run).map(c => c.round),
      E.runBracket(s).rounds.map(r => r.round),
    );
    assert.ok(m.tiles.filter(c => !c.run).every(c => c.round === null));
  }
  const short = season();
  short.schedule = short.schedule.slice(0, 9);
  assert.equal(gameTiles(short).runAt, E.seasonPlan(short).cut, 'a shorter schedule moves it');
});
test('a season that ends early: a lost run game leaves the rest out, a missed gate leaves the run missed', () => {
  const s0 = season(),
    P = E.seasonPlan(s0);
  const out = played([...many(P.cut, true), false], { finished: true }),
    a = gameTiles(out).tiles;
  assert.equal(a[P.cut].state, 'lost');
  assert.ok(a.slice(P.cut + 1).every(c => c.state === 'out'));
  assert.ok(!a.some(c => c.state === 'next'));
  const missed = played(many(P.cut, false), { finished: true }),
    b = gameTiles(missed).tiles;
  assert.ok(b.slice(P.cut).every(c => c.state === 'missed'));
  const early = season();
  early.week = 3;
  early.finished = true;
  assert.ok(
    gameTiles(early)
      .tiles.slice(0, P.cut)
      .every(c => c.state === 'out'),
    'a save that says it is over shows no game as still to come',
  );
});
test('the climb is the run’s tiles, bottom rung first, with the trophy’s state', () => {
  const s0 = season(),
    P = E.seasonPlan(s0),
    runLength = E.runBracket(s0).rounds.length;
  let c = climbModel(s0);
  assert.equal(c.rungs.length, runLength);
  assert.deepEqual(
    c.rungs.map(r => r.state),
    many(runLength, 'upcoming'),
  );
  assert.deepEqual(
    c.rungs.map(r => r.index),
    Array.from({ length: runLength }, (_, i) => P.cut + i),
  );
  assert.equal(c.trophy, 'ahead');
  const inRun = played([...many(P.cut, true), true]);
  c = climbModel(inRun);
  assert.deepEqual(
    c.rungs.map(r => r.state),
    ['won', 'next', ...many(runLength - 2, 'upcoming')],
  );
  const champ = played(many(s0.schedule.length, true), { finished: true });
  champ.champion = true;
  assert.equal(climbModel(champ).trophy, 'won');
  assert.ok(climbModel(champ).rungs.every(r => r.state === 'won'));
  const lost = played([...many(P.cut, true), false], { finished: true });
  assert.equal(climbModel(lost).trophy, 'lost');
});
test('the qualifying gauge’s numbers are the engine’s: wins of the gate, games left, the cut line’s place', () => {
  const s0 = season(),
    P = E.seasonPlan(s0);
  let g = qualifyGauge(s0);
  assert.deepEqual(g, {
    state: 'open',
    wins: 0,
    need: P.need,
    of: P.cut,
    played: 0,
    left: P.cut,
    fill: 0,
    line: P.need / P.cut,
  });
  const three = played([true, false, true]);
  g = qualifyGauge(three);
  assert.deepEqual(
    [g.state, g.wins, g.need, g.played, g.left],
    ['open', 2, E.runBracket(three).need, 3, P.cut - 3],
  );
  assert.equal(g.fill, 2 / P.cut);
  const clinched = played(many(P.need, true));
  assert.equal(qualifyGauge(clinched).state, 'qualified');
  assert.equal(
    qualifyGauge(clinched).fill,
    qualifyGauge(clinched).line,
    'the fill reaches the line as the gate is met',
  );
  const failed = played(many(P.cut, false), { finished: true });
  assert.deepEqual(
    [qualifyGauge(failed).state, qualifyGauge(failed).left, qualifyGauge(failed).fill],
    ['failed', 0, 0],
  );
  // a run game never counts toward the gate, and the fill never passes the gauge's end
  const run = played([...many(P.cut, true), true]);
  assert.deepEqual([qualifyGauge(run).wins, qualifyGauge(run).left, qualifyGauge(run).fill], [P.cut, 0, 1]);
  const longer = season('rookie');
  assert.equal(qualifyGauge(longer).need, E.seasonPlan(longer).need);
  assert.equal(climbModel(s0).gauge.need, P.need, 'the climb carries it as its bottom rung');
});
test('the climb’s projected seed is the Standings page’s place, until the run is real', () => {
  const s = playOne(season());
  assert.deepEqual(climbModel(s).seed, bracketSeed(s));
  s.week = E.seasonPlan(s).cut;
  assert.equal(climbModel(s).seed, null);
});
test('the decision trail has one row per played game, newest first, with the week now on top once it has a decision', () => {
  const fresh = season();
  assert.deepEqual(trailRows(fresh), []);
  const s = season();
  E.endBreak(s);
  s.pendingEvent = null;
  E.train(s, 'shooting');
  E.train(s, 'shooting');
  E.scout(s);
  let rows = trailRows(s);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].state, 'next');
  assert.equal(rows[0].index, 0);
  assert.deepEqual(rows[0].sessions, [
    { key: 'shooting', n: 2 },
    { key: 'film', n: 1 },
  ]);
  assert.deepEqual([rows[0].plan, rows[0].budget, rows[0].score], [null, null, null]);
  E.autoLineup(s);
  E.startMatch(s);
  // Game day's pick goes onto the match as it tips off (playback.js), and it is never logged
  Object.assign(s.match, startingPlan({ tactic: 'zone', pace: 'fast' }));
  while (s.match) E.possession(s);
  rows = trailRows(s);
  const r = s.results[0],
    budget = s.log.find(l => l.k === 'budget');
  assert.equal(rows.length, 1, 'no row for a week with no decision yet');
  assert.equal(rows[0].state, r.won ? 'won' : 'lost');
  assert.equal(rows[0].opponent, r.opponent);
  assert.deepEqual(rows[0].score, { for: r.home, against: r.away });
  assert.deepEqual(rows[0].plan, { tactic: 'zone', pace: 'fast' }, 'the plan the game was played on');
  assert.equal(rows[0].budget.net, budget.p.net);
  assert.equal(rows[0].budget.entry, budget);
  assert.equal(rows[0].sessions.length, 2);
  assert.ok(
    rows[0].more.every(l => !['train', 'scout', 'tipoff', 'result', 'budget'].includes(l.k)),
    'what a plate says is not listed again',
  );
  E.train(s, 'bond');
  rows = trailRows(s);
  assert.deepEqual(
    rows.map(x => x.index),
    [1, 0],
  );
});
test('an old result’s plan is the last one its log says was called in that game', () => {
  const s = playOne(season());
  const w = s.results[0].week + 1;
  delete s.results[0].plan; // a save from before a result kept its plan: the log is all there is
  // the log is newest first
  s.log.unshift({ week: w, text: '', k: 'adjustTactic', p: { q: 1, tactic: 'zone' } });
  s.log.unshift({ week: w, text: '', k: 'advicePace', p: { pace: 'fast' } });
  s.log.unshift({ week: w, text: '', k: 'adjustTactic', p: { q: 3, tactic: 'pressure' } });
  const row = trailRows(s)[0];
  assert.deepEqual(row.plan, { tactic: 'pressure', pace: 'fast' });
  assert.ok(row.more.every(l => !/^(adjust|advice)/.test(l.k)));
});
test('a save’s log is data: a session Prep does not know is no plate, and a budget that is no number is left out', () => {
  const s = playOne(season());
  const w = s.results[0].week + 1;
  s.log.unshift({ week: w, text: '', k: 'train', p: { plan: 'x);color:red' } });
  s.log.find(l => l.k === 'budget').p.net = '<b>';
  const row = trailRows(s)[0];
  assert.ok(row.sessions.every(x => PREP.includes(x.key)));
  assert.equal(row.budget, null);
});
test('a jersey a game unlocks is filed under that game, and never makes a row for the week after it', () => {
  const s = playOne(season());
  // closeWeek turns the week first and unlocks the kit after it, so the entry carries the next game's week
  const entry = E.log(s, 'Jersey unlocked: Throwback.', 'kitUnlocked', { kit: 'throwback' });
  assert.equal(entry.week, s.week + 1, 'as the engine files it');
  const rows = trailRows(s);
  assert.deepEqual(
    rows.map(x => x.index),
    [0],
    'no row for the game still to come: nothing was decided in its week',
  );
  assert.ok(rows[0].more.includes(entry), 'the game that earned it lists it');
});
test('only a decision makes the next game’s row: what merely happened in the week does not', () => {
  const s = playOne(season());
  E.log(s, 'Athletic director: +40 tokens.', 'goalPay', { tokens: 40, n: 1, total: 3 });
  E.log(s, 'Someone: simulated ankle strain.', 'injury', { name: 'Someone' });
  assert.deepEqual(
    trailRows(s).map(x => x.index),
    [0],
    'a payment and an injury are not decisions',
  );
  const hire = E.log(s, 'Hired someone.', 'hire', { staff: 'development' });
  const rows = trailRows(s);
  assert.deepEqual(
    rows.map(x => x.index),
    [1, 0],
    'a hire is',
  );
  assert.equal(rows[0].more[0], hire);
  assert.equal(rows[0].more.length, 3, 'and the row then lists the week’s other entries with it');
});
test('a finished season’s last entries are on its last game’s row: champions, season complete, the run’s end, a last jersey', () => {
  const END = ['champions', 'seasonComplete', 'runEnds', 'kitUnlocked'],
    seen = new Set();
  for (let seed = 1; seed <= 8; seed++) {
    const s = E.createGame(data, 'End', 'standard', seed);
    E.autoLineup(s);
    E.playTo(s, s.schedule.length);
    assert.ok(s.finished, `seed ${seed} ends`);
    const rows = trailRows(s),
      shown = rows.flatMap(x => x.more.map(l => [l, x.index]));
    assert.ok(!rows.some(x => x.state === 'next'), 'no next row once the season is over');
    for (const l of s.log.filter(l => END.includes(l.k))) {
      const at = shown.filter(([x]) => x === l);
      assert.equal(at.length, 1, `seed ${seed}: ${l.k} is shown once`);
      seen.add(l.k);
      if (l.k === 'kitUnlocked')
        assert.equal(at[0][1], l.week - 2, 'under the game before the week it was logged in');
      else assert.equal(at[0][1], s.results.length - 1, `${l.k} is on the last game’s row`);
    }
  }
  assert.ok(seen.has('kitUnlocked'), 'the seeds unlock a jersey');
  assert.ok(seen.has('runEnds') || seen.has('seasonComplete') || seen.has('champions'));
  // the last game itself, stated: a season played to its last game
  const done = played(many(season().schedule.length, true), { finished: true });
  done.champion = true;
  done.log = [];
  const champ = E.log(done, 'STATE CHAMPIONS.', 'champions'),
    kit = E.log(done, 'Jersey unlocked: Blackout.', 'kitUnlocked', { kit: 'blackout' });
  assert.equal(champ.week, done.schedule.length + 1, 'logged after the last week turned');
  const last = trailRows(done)[0];
  assert.equal(last.index, done.schedule.length - 1);
  assert.ok(last.more.includes(champ) && last.more.includes(kit));
});
test('the plan a game starts on is the engine’s', () => {
  const s = playOne(season());
  assert.deepEqual(trailRows(s)[0].plan, E.MATCH_START);
  assert.deepEqual(E.MATCH_START, { tactic: 'balanced', pace: 'steady' });
});
test('a forfeit’s row is a loss with no plan and no budget: nothing was played', () => {
  const s = season();
  E.endBreak(s);
  s.pendingEvent = null;
  s.players.forEach(p => (p.gpa = 1));
  E.startMatch(s);
  assert.ok(s.results[0]?.forfeit, 'the game was forfeited');
  const row = trailRows(s)[0];
  assert.equal(row.state, 'lost');
  assert.equal(row.forfeit, true);
  assert.deepEqual([row.plan, row.budget], [null, null]);
  assert.ok(
    row.more.every(l => l.k !== 'forfeit'),
    'the row says the forfeit itself',
  );
});
test('a game whose decisions the log no longer holds keeps its result and its prep, and guesses nothing', () => {
  const s = playOne(playOne(season()));
  const first = s.results[0];
  first.ripples = [{ week: 0, k: 'train', p: { plan: 'study' } }];
  // the log is full and has dropped all but one of the first game's entries
  s.log = [...s.log.filter(l => l.week > 1), s.log.find(l => l.week === 1 && l.k === 'tipoff')];
  while (s.log.length < E.LOG_MAX) s.log.unshift({ week: 2, text: 'x' });
  const row = trailRows(s).find(x => x.index === 0);
  assert.deepEqual(row.score, { for: first.home, against: first.away });
  assert.deepEqual(row.sessions, [{ key: 'study', n: 1 }], 'from what the result kept');
  assert.deepEqual([row.budget, row.more], [null, []]);
  assert.deepEqual(row.plan, first.plan, 'the plan is on the result, so it outlives the log');
  assert.ok(trailRows(s).find(x => x.index === 1).plan, 'the game the log still holds has its plan');
  delete first.plan; // a save from before results kept their plan
  assert.equal(trailRows(s).find(x => x.index === 0).plan, null, 'an old result whose log is gone: no guess');
});
test('a result keeps the plan in force at the final buzzer, and a forfeit keeps none', () => {
  const s = season();
  E.endBreak(s);
  s.pendingEvent = null;
  E.startMatch(s);
  Object.assign(s.match, { tactic: 'pressure', pace: 'fast' });
  while (s.match) E.possession(s);
  assert.deepEqual(s.results[0].plan, { tactic: 'pressure', pace: 'fast' });
  const back = JSON.parse(JSON.stringify(s));
  assert.equal(E.validSave(back), true, 'a save with a result’s plan loads');
  assert.deepEqual(trailRows(back)[0].plan, { tactic: 'pressure', pace: 'fast' });
  const old = structuredClone(back);
  delete old.results[0].plan;
  assert.equal(E.validSave(old), true, 'a save from before the plan was kept still loads');
  assert.deepEqual(
    trailRows(old)[0].plan,
    E.MATCH_START,
    'and with no call in its log it says the starting plan',
  );
  for (const plan of [
    { tactic: 'x', pace: 'fast' },
    { tactic: 'zone', pace: 7 },
    { tactic: 'zone' },
    null,
    'zone',
  ]) {
    const bad = structuredClone(back);
    bad.results[0].plan = plan;
    assert.equal(E.validSave(bad), false, JSON.stringify(plan));
  }
  const f = season();
  E.endBreak(f);
  f.pendingEvent = null;
  f.players.forEach(p => (p.gpa = 1));
  E.startMatch(f);
  assert.ok(f.results[0].forfeit);
  assert.equal('plan' in f.results[0], false);
});
test('your seed if the season ended today is the Standings page’s own place, shown only before the run', () => {
  const s = playOne(season());
  const seed = bracketSeed(s),
    { rank, of } = standingsRank(s);
  assert.deepEqual(seed, { seed: rank, of });
  assert.equal(seed.seed, standingsRows(s.standings).find(r => r.you).rank);
  s.week = E.seasonPlan(s).cut;
  assert.equal(bracketSeed(s), null, 'once the run starts the bracket is real, not a projection');
  const done = season();
  done.finished = true;
  assert.equal(bracketSeed(done), null);
});

test('the context rail is on Journal, Bracket and Standings only: on Skills the detail panel has its place', () => {
  assert.deepEqual(RAIL_VIEWS, ['season', 'bracket', 'standings']);
  const s = season();
  for (const v of [
    'home',
    'practice',
    'game',
    'roster',
    'data',
    'recruit',
    'staff',
    'skills',
    'gear',
    'locker',
  ])
    assert.equal(railModel(s, v), null, v);
  for (const v of RAIL_VIEWS) assert.ok(railModel(s, v), v);
});
test('the rail’s next game: the opponent, home or away, their record in the standings and the scouting line', () => {
  const s = playOne(season());
  const m = railModel(s, 'bracket'),
    g = s.schedule[s.week];
  assert.equal(m.next.name, g.opponent);
  assert.equal(m.next.home, !!g.home);
  assert.deepEqual(m.next.record, { w: s.standings[g.opponent].w, l: s.standings[g.opponent].l });
  assert.equal(m.next.style, null, 'unscouted');
  s.scouted = true;
  assert.equal(railModel(s, 'bracket').next.style, E.opponent(s).style);
  s.finished = true;
  assert.equal(railModel(s, 'bracket').next, null);
});
test('the rail’s last result and top four, each left out on the page that already shows it', () => {
  const fresh = season();
  assert.equal(railModel(fresh, 'bracket').last, null, 'no game played yet');
  const s = playOne(season());
  const m = railModel(s, 'bracket'),
    r = s.results.at(-1);
  assert.deepEqual(m.last, {
    index: s.results.length - 1,
    opponent: r.opponent,
    won: r.won,
    for: r.home,
    against: r.away,
    date: r.date,
  });
  const rows = standingsRows(s.standings);
  assert.deepEqual(
    m.top.rows.map(x => x.name),
    rows.slice(0, 4).map(x => x.name),
  );
  assert.deepEqual(
    m.top.rows.map(x => x.rank),
    rows.slice(0, 4).map(x => x.rank),
  );
  assert.equal(railModel(s, 'season').last, null, 'Journal lists the results itself');
  assert.equal(railModel(s, 'standings').top, null, 'Standings is the table itself');
});
test('the rail never repeats a scorebug number: no W–L for the Kangs, no tokens, slots or game count', () => {
  const s = playOne(season());
  // put the Kangs in the top four, where a record would be tempting (whatever the opener's result)
  s.standings['Lake Washington'].w = 30;
  s.standings['Lake Washington'].l = 0;
  const m = railModel(s, 'bracket'),
    you = m.top.rows.find(x => x.you);
  assert.ok(you, 'the Kangs are in the top four');
  assert.ok(!('w' in you) && !('l' in you), 'the Kangs row has no record');
  assert.equal(m.top.place, null, 'in the top four: no separate place line');
  const flat = JSON.stringify(m);
  for (const k of ['tokens', 'slots', 'actions', 'wins', 'losses', 'game'])
    assert.ok(!flat.includes(`"${k}":`), k);
  s.standings['Lake Washington'].w = 0;
  s.standings['Lake Washington'].l = 30;
  const low = railModel(s, 'bracket');
  assert.ok(!low.top.rows.some(x => x.you));
  assert.deepEqual(low.top.place, standingsRank(s));
});
test('the rail holds secondary links only, never the page the purple way forward opens nor the page itself', () => {
  const s = playOne(season());
  for (const v of RAIL_VIEWS) {
    const m = railModel(s, v),
      way = E.nextStep(s).view;
    const links = [m.next?.link, m.top?.link].filter(Boolean);
    for (const l of links) {
      assert.notEqual(l, way, `${v}: ${l} is the way forward`);
      assert.notEqual(l, v, `${v}: links to itself`);
    }
  }
  // unscouted with slots left: the scout link goes to Prep, unless Prep is the way forward
  s.pendingEvent = null;
  s.press = { week: s.week, done: true };
  s.actions = 2;
  s.scouted = false;
  E.autoLineup(s); // a lineup that stands, whoever the first game left hurt or tired
  assert.equal(E.nextStep(s).view, 'practice');
  assert.notEqual(railModel(s, 'bracket').next.link, 'practice');
  s.actions = 0;
  assert.equal(E.nextStep(s).view, 'game');
  assert.equal(
    railModel(s, 'bracket').next.link,
    null,
    'Game day is the way forward and nothing is left to scout',
  );
  assert.equal(railModel(s, 'bracket').top.link, 'standings');
});
