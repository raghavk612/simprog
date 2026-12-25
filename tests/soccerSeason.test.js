// Soccer's season (src/sports/soccer/season.js on src/sports/season.js): the fictional squad, the starting eleven by
// formation, the Kangs as an engine team, the match adapters of the seam (docs/multisport/season-api.md) with a draw
// that stands in the league and a playoff decided in overtime or on kicks, whole seeded seasons at every level, a
// save resumed in the middle of a game, and the validators that keep the sports' saves apart.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { YOU, leagueHistory } from '../src/league.js';
import * as SC from '../src/sports/soccer/engine.js';
import { ATTRS } from '../src/sports/soccer/players.js';
import { TACTICS, DEFAULT_TACTICS } from '../src/sports/soccer/tactics.js';
import { shotsOf, xgTimeline } from '../src/sports/soccer/report.js';
import * as K from '../src/sports/soccer/season.js';
import { playoffGames } from '../src/sports/season.js';
import { nextGameOf } from '../src/sports/soccer/ui/adapters.js';
import * as F from '../src/sports/football/season.js';
import { sportById, currentSport, setCurrentSport, readSave, importRefusal } from '../src/sports/index.js';
import '../src/sports/register.js';
import * as P from '../src/press.js';
import * as V from '../src/events.js';
import { LONG_ONLY } from './fixtures/soccerMatches.mjs';
import { data, DIFFICULTIES, season, roundTrip } from './fixtures/soccerSeasons.mjs';
import { prepare, playGame, theyWin, atThePlayoffs } from './fixtures/soccerSeasons.mjs';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const kangs = read('../public/data/kangs.json');
const { RULES } = SC;
const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
/* A season to its end; its playoffs end in the title, or in a defeat in round `lost` (1 to 4). The luck of the league
   is its own, unless the season would miss the playoffs without a win. `to`: only to that week. */
function playSeason(s, { lost = 0, each, to = Infinity } = {}) {
  const { cut, need } = E.seasonPlan(s);
  while (!s.finished && s.week < to) {
    prepare(s);
    const must = s.week < cut ? need - s.wins >= cut - s.week : s.week - cut + 1 !== lost;
    if (s.week < cut) playGame(s, must ? theyWin : undefined);
    else playGame(s, (m, us) => theyWin(m, us) === must);
    each?.(s);
  }
  return s;
}
test('the squad is fictional, deterministic and 18 to 22 strong, with every position covered', () => {
  for (const difficulty of DIFFICULTIES) {
    const s = season(difficulty, 21),
      level = K.LEVEL[s.level];
    assert.ok(s.players.length >= 18 && s.players.length <= K.SQUAD_MOST, `${s.players.length} players`);
    assert.deepEqual(season(difficulty, 21).players, s.players, 'the same seed, the same squad');
    assert.notDeepEqual(
      season(difficulty, 22).players.map(p => p.name),
      s.players.map(p => p.name),
    );
    for (const key of ['id', 'number', 'name'])
      assert.equal(
        new Set(s.players.map(p => p[key])).size,
        s.players.length,
        `every ${key} is one player's`,
      );
    const real = new Set(kangs.levels[s.level].players.map(p => p.name));
    assert.ok(!s.players.some(p => real.has(p.name)), 'nobody shares a name with the real basketball roster');
    const count = pos => s.players.filter(p => p.pos === pos).length;
    assert.ok(count('GK') >= 2, 'two keepers');
    for (const pos of RULES.positions) assert.ok(count(pos) >= 1, `a ${pos}`);
    for (const p of s.players) {
      assert.ok(RULES.positions.includes(p.pos) && p.position === p.pos);
      assert.ok(ATTRS.every(key => p.attrs[key] >= 1 && p.attrs[key] <= 99));
      assert.ok(level.years.includes(p.year), p.year);
      assert.match(p.height, /^\d' \d{1,2}"$/);
      assert.ok(Number.isInteger(p.id) && p.skill === p.skill0);
      assert.equal(p.ovr, undefined, 'a saved player has no ovr: his rating is skill');
    }
    const mean = E.mean(
      s.players.filter(p => p.starter),
      'skill',
    );
    assert.ok(
      Math.abs(mean - level.rating) < 4,
      `${s.level} starters are rated about ${level.rating} (${mean.toFixed(1)})`,
    );
  }
});

test('every new season has room to sign players, and is otherwise the squad its seed has always drawn', () => {
  const sizes = new Set();
  for (const difficulty of DIFFICULTIES)
    for (let n = 1; n <= 30; n++) {
      const seed = n + 100 * DIFFICULTIES.indexOf(difficulty),
        s = season(difficulty, seed),
        full = SC.makeOpponent(YOU, K.LEVEL[s.level].rating, seed).players;
      sizes.add(s.players.length);
      assert.ok(
        RULES.rosterMax - s.players.length >= 2,
        `${difficulty} ${seed}: ${s.players.length} players`,
      );
      // only the deepest cover of the biggest squads is left out
      assert.equal(s.players.length, Math.min(full.length, K.SQUAD_MOST));
      assert.deepEqual(
        s.players.map(p => [p.name, p.number, p.pos, p.skill]),
        full.slice(0, s.players.length).map(p => [p.name, p.number, p.pos, p.ovr]),
      );
      assert.doesNotThrow(() => E.recruit(s, s.pool[0].id), 'the first signing goes through');
    }
  assert.deepEqual([...sizes].sort(), [18, 19, 20, 21, 22]);
});

test('the starting eleven: one player a slot of the standing formation, and `starter` says who is in it', () => {
  const s = season('elite', 4),
    { depth } = s,
    byId = id => s.players.find(p => p.id === id),
    shape = TACTICS.formation[depth.formation].slots;
  assert.equal(depth.formation, s.tactics.formation);
  assert.equal(depth.slots.length, RULES.onField);
  assert.equal(new Set(depth.slots).size, RULES.onField);
  assert.equal(byId(depth.slots[0]).pos, 'GK', 'a keeper is in goal');
  assert.ok(
    depth.slots.filter((id, slot) => byId(id).pos === shape[slot].role).length >= 9,
    'nearly everyone plays his own position',
  );
  const first = new Set(depth.slots);
  for (const p of s.players) assert.equal(p.starter, first.has(p.id), p.name);
  assert.deepEqual(
    [...depth.slots, ...depth.bench].sort((a, b) => a - b),
    s.players.map(p => p.id),
    'everyone who may play starts or sits on the bench',
  );
  // an injured starter is out of the eleven the next time it is drawn, and a new formation redraws it
  const striker = byId(depth.slots.at(-1));
  striker.injury = 2;
  const next = K.depthChart(s);
  assert.ok(!next.slots.includes(striker.id) && !next.bench.includes(striker.id));
  s.tactics = { ...s.tactics, formation: 'f532' };
  const five = K.depthChart(s),
    backs = five.slots.filter((_, slot) => TACTICS.formation.f532.slots[slot].role === 'CB').map(byId);
  assert.equal(five.formation, 'f532');
  assert.equal(new Set(five.slots).size, RULES.onField);
  assert.equal(backs.length, 3, 'three centre-backs in a 5-3-2');
  // (a squad has two at least; the third is one, or whoever plays there best)
  assert.ok(backs.filter(p => p.pos === 'CB').length >= 2, backs.map(p => p.pos).join(' '));
});

test('the tryout pool: six fictional prospects at six positions, cheapest first, clear of the squad', () => {
  const s = season('standard', 12);
  assert.equal(s.pool.length, 6);
  assert.equal(new Set(s.pool.map(p => p.pos)).size, 6);
  const names = new Set(s.players.map(p => p.name)),
    numbers = new Set(s.players.map(p => p.number));
  for (const p of s.pool) assert.ok(!names.has(p.name) && !numbers.has(p.number), p.name);
  assert.deepEqual(
    s.pool.map(p => p.id),
    [100, 101, 102, 103, 104, 105],
  );
  assert.deepEqual(
    s.pool.map(p => p.skill),
    [...s.pool.map(p => p.skill)].sort((a, b) => a - b),
    'the dearer prospect is the better one',
  );
  assert.ok(E.mean(s.pool, 'skill') > E.mean(s.players, 'skill'));
});

test('match.team: the Kangs as the engine plays them, from the save as it stands', () => {
  const s = season('standard', 8),
    before = K.match.team(s);
  assert.deepEqual([before.name, before.short], [YOU, 'LW']);
  assert.equal(before.players.length, s.players.length);
  assert.doesNotThrow(() =>
    SC.createMatch({ home: before, away: SC.makeOpponent('Juanita', 70, 1), seed: 1 }),
  );
  s.players.forEach((p, i) => assert.equal(before.players[i].ovr, p.skill, `${p.name} starts at his rating`));
  assert.ok(Math.abs(before.rating - K.LEVEL.jv.rating) < 4, `the eleven's rating (${before.rating})`);
  // the week's energy is the tank he kicks off with: a rested player full, a tired one not empty
  assert.deepEqual([100, 88, 50, 15, 0].map(K.matchFitness), [100, 95.2, 80, 66, 60]);
  s.players.forEach((p, i) => assert.equal(before.players[i].energy, K.matchFitness(p.energy), p.name));
  // practice shows on the field
  E.train(s, 'shooting');
  const after = K.match.team(s);
  assert.ok(after.rating > before.rating, `${before.rating} to ${after.rating}`);
  // chemistry moves the morale a player takes into the game; an injured player is not in the team
  const morale = after.players[0].morale;
  s.chemistry += 20;
  assert.ok(K.match.team(s).players[0].morale > morale);
  s.players[0].injury = 2;
  assert.ok(!K.match.team(s).players.some(p => p.id === s.players[0].id));
  // fewer than seven who may play: no rating
  for (const p of s.players.slice(6)) p.injury = 2;
  s.players[0].injury = 0;
  assert.equal(K.match.team(s).rating, null);
});

test('match.start and match.finish: the seam’s s.match and s.lastGame', () => {
  const s = season('elite', 6),
    g = s.schedule[0];
  s.tactics = { ...s.tactics, formation: 'f433', pressing: 'high' };
  assert.equal(K.match.start(s), undefined);
  const { m } = s.match,
    us = g.home === false ? 'away' : 'home',
    them = us === 'home' ? 'away' : 'home';
  assert.deepEqual(Object.keys(s.match).sort(), ['game', 'home', 'kangs', 'm', 'opp', 'rating']);
  assert.deepEqual([s.match.game, s.match.opp, s.match.kangs], [0, g.opponent, us]);
  assert.equal(m.teams[us].name, YOU);
  assert.equal(m.teams[them].name, g.opponent);
  assert.equal(m.teams[them].rating, s.match.rating);
  assert.match(m.teams[them].short, /^[A-Z]{2,4}$/, 'the opponent has letters for its crest');
  assert.deepEqual(m.tactics[us], { ...DEFAULT_TACTICS, formation: 'f433', pressing: 'high' });
  assert.equal(m.ai[us], false, 'the coach runs the Kangs');
  assert.equal(m.ai[them], true, 'and the AI the opponent');
  assert.equal(m.playoff, false);
  assert.equal(m.seedStart, s.seed);
  assert.deepEqual(
    m.lineup[us].slots.map(i => m.teams[us].players[i].id),
    s.depth.slots,
    'the eleven that starts is the save’s',
  );
  assert.throws(() => K.match.start(s), /Finish the current game first/);
  assert.throws(() => K.match.finish(s), /not over/);
  assert.ok(K.validSave(s), 'a save with a game on is valid');
  const events = SC.simToEnd(m),
    momentum = SC.momentum(m),
    last = K.match.finish(s),
    final = SC.result(m);
  assert.equal(s.lastGame, last);
  assert.equal(s.match, null);
  assert.deepEqual(last.score, { us: final[us], them: final[them] });
  assert.deepEqual([last.kangs, last.opp, last.week], [us, g.opponent, 0]);
  assert.equal(last.won, final.winner === us);
  assert.equal(last.tied, final.winner === null);
  assert.deepEqual(last.final, final, 'the engine’s result: team and player stats, ratings, key moments');
  assert.deepEqual(last.shots, shotsOf(events), 'the shot map');
  assert.deepEqual(last.xg, xgTimeline(events), 'the xG timeline');
  assert.deepEqual(last.momentum, momentum, 'the momentum of every minute');
  assert.ok(last.shots.length >= 8 && last.shots.every(shot => shot.xg > 0 && shot.xg < 1));
  for (const side of ['home', 'away']) {
    assert.ok(
      Math.abs((last.xg.at(-1)?.[side] ?? 0) - final.stats.team[side].xg) < 0.02,
      `${side}: the timeline ends on the box score’s xG`,
    );
    assert.equal(last.shots.filter(shot => shot.side === side).length, final.stats.team[side].shots);
    assert.equal(last.momentum[side].length, 80, 'a minute each');
  }
  // the result is told from the Kangs' side, as basketball's is
  const r = s.results[0];
  assert.deepEqual([r.home, r.away, r.won, r.kangs], [final[us], final[them], last.won, us]);
  assert.equal(!!r.tied, last.tied);
  assert.deepEqual(r.stats.home, final.stats.team[us]);
  assert.deepEqual([s.wins + s.losses + s.ties, s.week], [1, 1]);
  assert.ok(r.keyMoments.every(e => e.text.key.startsWith('soccer.')));
  assert.ok(K.validSave(s) && K.validSave(roundTrip(s)));
});

test('a league match that ends level is a draw: it stands, in the record, the standings and the log', () => {
  const s = season('standard', 1);
  playGame(s, theyWin);
  const before = { wins: s.wins, losses: s.losses, ties: s.ties },
    last = playGame(s, m => m.score.home === m.score.away),
    r = s.results.at(-1);
  assert.equal(last.score.us, last.score.them);
  assert.deepEqual([last.won, last.tied, last.overtime, last.shootout], [false, true, 0, undefined]);
  assert.deepEqual([r.won, r.tied], [false, true]);
  assert.deepEqual(
    [s.wins, s.losses, s.ties],
    [before.wins, before.losses, before.ties + 1],
    'neither a win nor a loss',
  );
  assert.equal(s.standings[YOU].t, s.ties);
  assert.equal(s.standings[r.opponent].t >= 1, true);
  assert.ok(s.log.some(l => l.k === 'resultTie'));
  assert.ok(K.validSave(s));
});

test('a playoff match level after 80 minutes goes to golden-goal overtime, then to kicks from the mark', () => {
  const kicks = atThePlayoffs('rookie'),
    last = playGame(kicks, m => !!m.shootout),
    r = kicks.results.at(-1);
  assert.equal(last.score.us, last.score.them, 'level after overtime');
  assert.equal(last.overtime, 2);
  assert.notEqual(last.shootout.us, last.shootout.them);
  assert.equal(last.won, last.shootout.us > last.shootout.them, 'the kicks decide it');
  assert.equal(last.tied, false);
  assert.deepEqual(r.shootout, last.shootout);
  assert.deepEqual([r.won, r.tied], [last.won, undefined]);
  assert.ok(last.final.keyMoments.some(e => e.kind === 'pk'));
  assert.ok(
    last.shots.every(shot => shot.from !== 'shootout'),
    'a kick from the mark is no shot of the match',
  );
  // beaten on kicks, the run is over; won, it goes on, unless it was the final and that is the title
  const final = kicks.week === kicks.schedule.length;
  assert.deepEqual([kicks.finished, kicks.champion], [!last.won || final, last.won && final]);
  assert.ok(K.validSave(kicks) && K.validSave(roundTrip(kicks)));

  const golden = atThePlayoffs('rookie'),
    won = playGame(golden, m => m.golden);
  assert.equal(Math.abs(won.score.us - won.score.them), 1, 'the golden goal ends it');
  assert.equal(won.won, won.score.us > won.score.them);
  assert.equal(golden.ties, golden.results.filter(x => x.tied).length);
  assert.ok(
    golden.results.slice(E.seasonPlan(golden).cut).every(x => !x.tied),
    'no playoff match is ever left drawn',
  );
});

test('the real schedule’s Postseason matches are knockouts: overtime and kicks, never a draw', () => {
  let level = 0;
  for (let seed = 1; seed <= 80 && level < 3; seed++) {
    const s = season('elite', seed),
      weeks = s.schedule.flatMap((g, i) => (g.type === 'Postseason' && !g.generated ? [i] : []));
    assert.equal(weeks.length, 2, 'the Varsity’s two real Postseason matches');
    for (const week of weeks) {
      const copy = roundTrip(s);
      copy.week = week;
      assert.equal(nextGameOf(copy, K.match.team(copy)).playoff, true, 'the page before kick-off says so');
      K.match.start(copy);
      assert.equal(copy.match.m.playoff, true, `seed ${seed} week ${week}`);
      SC.simToEnd(copy.match.m);
      const last = K.match.finish(copy);
      assert.equal(last.tied, false, `seed ${seed} week ${week}`);
      assert.ok(!copy.results.at(-1).tied);
      level += last.score.us === last.score.them;
    }
  }
  assert.ok(level >= 3, `${level} level after 80 minutes`);
});

// A knockout lost on kicks ends the run only in the bracket: lost in the first of the real Postseason matches, the season
// goes on and the press room asks about it (soccer.press.shootoutlost is not dead).
test('a shootout lost in a real Postseason match the run outlives is asked about in the press room', () => {
  let asked = null;
  for (let seed = 1; seed <= 60 && !asked; seed++) {
    const s = season('elite', seed);
    s.week = s.schedule.findIndex(g => g.type === 'Postseason' && !g.generated);
    K.match.start(s);
    SC.simToEnd(s.match.m);
    K.match.finish(s);
    const r = s.results.at(-1);
    if (!r.shootout || r.won) continue;
    assert.equal(s.finished, false, `seed ${seed}: the run goes on`);
    // a story question, asked unless the match's other stories (its scorers) fill the room first
    asked = P.startPress(s).questions.find(q => q.id === 'shootoutlost') ?? null;
    if (asked) assert.deepEqual(asked.params, { us: r.shootout.us, them: r.shootout.them });
  }
  assert.ok(asked, 'a shootout lost and asked about within 60 seasons');
});

// Soccer keeps no basketball minutes (p.minutes stays 0): "a player wants minutes" is about one who has not played a
// match, never one who has.
test('the inbox’s “wants minutes” names only a player who has not played a match', () => {
  const bench = V.EVENTS.find(e => e.id === 'bench'),
    s = season('standard', 9);
  K.match.start(s);
  SC.simToEnd(s.match.m);
  K.match.finish(s);
  for (const p of s.players) p.morale = 50;
  const played = s.players.filter(p => p.games > 0),
    unplayed = s.players.filter(p => p.games === 0);
  assert.ok(
    played.length >= 11 && unplayed.length > 0,
    `${played.length} played, ${unplayed.length} did not`,
  );
  assert.ok(
    s.players.every(p => p.minutes === 0),
    'no basketball minutes in a soccer save',
  );
  for (let h = 0; h < 200; h++) {
    const { pid } = bench.params(s, h);
    assert.ok(
      unplayed.some(p => p.id === pid),
      `hash ${h}: ${pid} has played`,
    );
  }
  for (const p of unplayed) p.morale = 90;
  assert.equal(bench.when(s), false, 'nobody who has not played is unhappy');
  // basketball's reads its minutes, as before
  const hoops = E.createGame(kangs, 'Bench test', 'standard', 9);
  hoops.players.forEach((p, i) => Object.assign(p, { minutes: i ? 30 : 0, games: 1, morale: 50 }));
  assert.equal(bench.params(hoops, 0).pid, hoops.players[0].id);
});

// The other schools' games end level too, about as often as the engine's matches between equal teams (a quarter), so a
// .500 side is not ranked under schools that only ever won or lost; the rounds replay exactly from the save, and a
// soccer save from before keeps the rounds it was made with.
test('the league’s other schools draw each other too, and the table replays from the save', () => {
  const played = (s, weeks) => {
    for (let w = 0; w < weeks; w++) {
      K.match.start(s);
      SC.simToEnd(s.match.m);
      K.match.finish(s);
    }
    return s;
  };
  const s = played(season('standard', 9), 12),
    rows = Object.values(s.standings),
    others = rows.filter(row => row.name !== YOU),
    games = others.reduce((n, row) => n + row.w + row.l + (row.t || 0), 0),
    level = others.reduce((n, row) => n + (row.t || 0), 0);
  assert.equal(s.leagueDraws, true);
  assert.ok(K.validSave(s));
  assert.ok(others.filter(row => row.t > 0).length > 8, 'most schools have drawn');
  assert.ok(level / games > 0.15 && level / games < 0.35, `${level} of ${games} games drawn`);
  assert.equal(
    rows.reduce((n, row) => n + row.w, 0),
    rows.reduce((n, row) => n + row.l, 0),
  );
  const history = leagueHistory(s);
  assert.notEqual(history.before, null, 'the whole table replays');
  assert.deepEqual(Object.keys(history.games).sort(), Object.keys(s.standings).sort());
  assert.ok(Object.values(history.games).some(g => g.includes(null)));
  // a soccer save made before has only the Kangs' draws, and its rounds replay as they were played
  const old = season('standard', 9);
  delete old.leagueDraws;
  played(old, 12);
  assert.ok(
    Object.values(old.standings).every(
      row => !row.t || row.name === YOU || old.results.some(r => r.tied && r.opponent === row.name),
    ),
  );
  assert.notEqual(leagueHistory(old).before, null);
  assert.ok(K.validSave(old));
});

// A published result's margin is in goals: at basketball's 0.3 a point a real 8–0 was worth 2.4 and every real
// opponent sat between 70.5 and 74.4. A goal is worth a rating point, to the same cap of six; and a school with a
// published result is drawn into the playoffs by it, not by the rating its name alone would give it.
test('a published result rates a school on soccer’s scale, and a school is drawn by its results', () => {
  const s = season('elite', 1),
    real = s.schedule.filter(g => !g.generated),
    rated = (opponent, us, them) =>
      E.opponentRating(
        s,
        real.find(g => g.opponent === opponent && g.points === us && g.against === them),
        0,
      );
  assert.equal(rated('Skyline', 0, 8), 78, 'eight goals down: the cap');
  assert.equal(rated('Woodinville', 0, 5), 77);
  assert.equal(rated('Bellevue', 0, 1), 73);
  assert.equal(rated('Interlake', 1, 0), 71);
  const results = name =>
    real.filter(g => g.opponent === name && Number.isInteger(g.points) && Number.isInteger(g.against));
  let interlake = 0;
  for (let seed = 1; seed <= 40; seed++)
    for (const row of playoffGames(real, seed, 'soccer')) {
      const known = results(row.opponent);
      if (known.length)
        assert.equal(row.standing, Math.max(...known.map(g => E.opponentRating(s, g, 0))), row.opponent);
      interlake += row.opponent === 'Interlake';
    }
  assert.ok(!interlake, 'Interlake, beaten 1–0, is no longer the field’s strongest by its name');
  // football keeps the shared scale
  const fb = read('./fixtures/football.json').levels.varsity.games;
  assert.deepEqual(playoffGames(fb, 3, 'football'), playoffGames(fb, 3));
});

test('a clean sheet is the keeper’s who played half the match or more of one the opponent never scored in', () => {
  const kept = [],
    let_in = [];
  for (let seed = 1; seed <= 40 && !(kept.length && let_in.length); seed++) {
    const s = season('rookie', seed);
    K.match.start(s);
    SC.simToEnd(s.match.m);
    const last = K.match.finish(s),
      keepers = s.players.filter(p => p.pos === 'GK' && (p.stats.minutes || 0) >= RULES.periodSec / 60);
    assert.ok(keepers.length >= 1, 'a keeper played');
    for (const p of s.players) {
      const clean = p.stats.cleanSheets ?? 0;
      assert.equal(clean, last.score.them === 0 && keepers.includes(p) ? 1 : 0, `seed ${seed} ${p.name}`);
    }
    (last.score.them === 0 ? kept : let_in).push(seed);
    assert.equal(K.validSave(roundTrip(s)), true);
  }
  assert.ok(kept.length && let_in.length, 'a match of each kind was played');
});

test('a keeper who came on for the last twenty minutes of a match without a goal against has no clean sheet; the one he relieved has', () => {
  let found = 0;
  for (let seed = 1; seed <= 60 && !found; seed++) {
    const s = season('rookie', seed);
    K.match.start(s);
    const { m, kangs: us } = s.match,
      minutes = p => p.stats.minutes || 0;
    SC.simTo(m, x => x.clock.period === 2 && x.clock.sec >= 20 * 60);
    const { players } = m.teams[us],
      starter = players[m.lineup[us].slots[0]],
      reserve = players.find((p, i) => p.pos === 'GK' && !m.lineup[us].slots.includes(i));
    if (!reserve || starter.pos !== 'GK') continue;
    SC.substitute(m, us, starter.id, reserve.id);
    SC.simToEnd(m);
    const last = K.match.finish(s),
      [first, second] = [starter, reserve].map(p => s.players.find(x => x.id === p.id));
    if (last.score.them !== 0 || !minutes(second)) continue;
    assert.ok(
      minutes(first) >= 40 && minutes(second) < 40,
      `seed ${seed}: ${minutes(first)}, ${minutes(second)}`,
    );
    assert.deepEqual([first.stats.cleanSheets ?? 0, second.stats.cleanSheets ?? 0], [1, 0], `seed ${seed}`);
    found++;
  }
  assert.equal(found, 1, 'such a match was played');
});

test('a clean sheet is the keeper’s who kept goal: a second keeper who played outfield gets none', () => {
  let shutouts = 0;
  for (let seed = 1; seed <= 80 && shutouts < 2; seed++) {
    const s = season('rookie', seed),
      keepers = s.players.filter(p => p.pos === 'GK');
    for (const p of s.players.filter(x => x.pos !== 'GK').slice(7)) p.injury = 3;
    K.match.start(s);
    const { m, kangs: us } = s.match,
      on = m.lineup[us].slots.flatMap(i => (i === null ? [] : [m.teams[us].players[i].id])),
      inGoal = on[0];
    assert.ok(
      keepers.length === 2 && keepers.every(k => on.includes(k.id)),
      `seed ${seed}: both keepers start`,
    );
    SC.simToEnd(m);
    const last = K.match.finish(s);
    if (last.score.them !== 0 || m.events.some(e => e.kind === 'card' && e.players[0] === inGoal)) continue;
    shutouts++;
    for (const k of keepers)
      assert.equal(k.stats.cleanSheets ?? 0, k.id === inGoal ? 1 : 0, `seed ${seed}: ${k.name}`);
  }
  assert.ok(shutouts >= 2, `${shutouts} shutouts`);
});

test('a game’s box score goes into the players’ season: games, goals and totals', () => {
  const s = season('standard', 3);
  K.match.start(s);
  const { m, kangs: us } = s.match;
  SC.simToEnd(m);
  const final = SC.result(m),
    lines = Object.entries(final.stats.players).filter(([, line]) => line.side === us && line.minutes > 0);
  K.match.finish(s);
  assert.ok(lines.length >= RULES.onField);
  let goals = 0;
  for (const [id, line] of lines) {
    const p = s.players.find(x => x.id === +id);
    assert.equal(p.games, 1, `${p.name} played`);
    // (a clean sheet is the season's own count, not a line of the box score: the next test)
    for (const key of K.STAT_KEYS.filter(k => k !== 'cleanSheets'))
      assert.equal(p.stats[key] ?? 0, line[key] ?? 0, `${p.name} ${key}`);
    assert.equal(p.points, line.goals);
    goals += p.points;
  }
  const r = s.results[0];
  assert.equal(goals, r.home, 'the scorers’ goals are the team’s');
  assert.ok(
    s.players.some(p => p.games === 0),
    'someone stayed on the bench',
  );
  const best = Math.max(...lines.map(([, line]) => line.rating));
  assert.equal(final.stats.players[r.pog.id].rating, best, 'the player of the game has the best mark');
  assert.equal(r.pog.rating, best);
  assert.equal(E.seasonReport(s).awards.find(a => a.key === 'pog').id, r.pog.id);
  // a full match tires a starter more than a late substitute
  const started = s.players.find(p => p.id === +lines.find(([, line]) => line.minutes === 80)[0]),
    late = lines.find(([, line]) => line.minutes < 30);
  if (late) assert.ok(s.players.find(p => p.id === +late[0]).energy > started.energy);
});

test('the same seed plays the same season, to the last number of its save', () => {
  const [once, again] = [1, 2].map(() => JSON.stringify(playSeason(season('standard', 3), { to: 8 })));
  assert.equal(once, again);
  assert.equal(JSON.parse(once).results.length, 8);
});

for (const [n, difficulty] of DIFFICULTIES.entries())
  test(`whole seasons at ${difficulty}: valid at every step, to the title and out before it`, () => {
    const trail = [],
      each = now => {
        assert.ok(K.validSave(now), `week ${now.week}: the save is valid`);
        assert.ok(K.validSave(roundTrip(now)), `week ${now.week}: and still valid from storage`);
        trail.push(`${now.wins}-${now.losses}-${now.ties}`);
      },
      s0 = season(difficulty, 1),
      league = JSON.stringify(playSeason(s0, { each, to: E.seasonPlan(s0).cut }));
    // one league, and from its end the title and a defeat in the playoffs
    for (const lost of [0, 1 + n]) {
      const title = !lost,
        s = playSeason(JSON.parse(league), { lost, each });
      const P = E.seasonPlan(s);
      assert.ok(s.finished);
      assert.equal(s.wins + s.losses + s.ties, s.results.length);
      assert.equal(s.ties, s.results.filter(r => r.tied).length);
      assert.equal(s.champion, title, trail.join(' '));
      const bracket = K.bracket(s),
        card = K.reportCard(s),
        statuses = bracket.rounds.map(r => r.status);
      assert.equal(bracket.gate, 'qualified');
      if (title) {
        assert.deepEqual(statuses, ['won', 'won', 'won', 'won']);
        assert.equal(s.results.length, s.schedule.length);
      } else {
        assert.equal(statuses.indexOf('lost'), lost - 1);
        assert.equal(lost, s.results.length - P.cut, 'the last game played is the one lost');
      }
      assert.deepEqual(card.record, [s.wins, s.losses]);
      assert.equal(card.ties, s.ties);
      assert.ok(card.ppg > 0.4 && card.ppg < 5 && card.oppg < 5, `${card.ppg}–${card.oppg} goals a game`);
      assert.ok(/^[A-F][+-]?$/.test(card.grade.letter));
      const you = s.standings[YOU];
      assert.deepEqual(
        [you.w, you.l, you.t ?? 0],
        [s.wins, s.losses, s.ties],
        'the standings hold the record',
      );
      assert.ok(E.mean(s.players, 'skill') > E.mean(s.players, 'skill0') + 5, 'practice built the squad');
      assert.throws(() => K.match.start(s), /season is complete/);
      const size = JSON.stringify(s).length;
      assert.ok(size < 400_000, `the finished save is ${Math.round(size / 1024)} KB`);
    }
  });

/* What the chances at each kick-off (the engine's own, SC.outcome) make of a level's league for a coach: the win
   chance of an average match, and the chance of enough wins for the playoffs. One season says as much as a hundred
   counted by their results: over 14, the playoff chance varied by 2 points in 100 from season to season, and by 5 for
   the C Team left to itself. */
function leagueChances(difficulty, before) {
  const s = season(difficulty, 1),
    { cut, need } = E.seasonPlan(s);
  let wins = [1], // the chance of each number of wins
    win = 0;
  while (!s.finished && s.week < cut) {
    before(s);
    K.match.start(s);
    // (a squad with fewer than seven fit to dress forfeits: no chance)
    const chance = s.match ? SC.outcome(s.match.m)[s.match.kangs] : 0,
      next = Array(wins.length + 1).fill(0);
    wins.forEach((p, n) => {
      next[n] += p * (1 - chance);
      next[n + 1] += p * chance;
    });
    wins = next;
    win += chance / cut;
    if (!s.match) continue;
    SC.simToEnd(s.match.m);
    K.match.finish(s);
  }
  return { win, playoffs: wins.slice(need).reduce((a, b) => a + b, 0) };
}
test('the levels are a ladder, by the chances at every kick-off: the playoffs 88, 62 and 32 % of the time for a coach who practises, 63, 1 and 0 % for one who does nothing (over 14 seasons each)', t => {
  const levels = DIFFICULTIES.map(difficulty => ({
      coached: leagueChances(difficulty, prepare),
      idle: leagueChances(difficulty, () => {}),
    })),
    pct = x => (100 * x).toFixed(0),
    told = levels
      .map(
        ({ coached, idle }, i) =>
          `${DIFFICULTIES[i]}: playoffs ${pct(coached.playoffs)} % (idle ${pct(idle.playoffs)}), a match won ${pct(coached.win)} % (idle ${pct(idle.win)})`,
      )
      .join('; '),
    [c, jv, varsity] = levels.map(level => level.coached);
  t.diagnostic(told);
  assert.ok(c.playoffs > jv.playoffs + 0.12 && jv.playoffs > varsity.playoffs + 0.15, told);
  assert.ok(varsity.playoffs > 0.2 && c.playoffs > 0.75, told);
  for (const { coached, idle } of levels)
    assert.ok(coached.win > idle.win + 0.02 && coached.playoffs > idle.playoffs + 0.03, told);
});

test(
  'the levels are a ladder, by the results of 214 seasons: each is harder than the one below it, and coaching pays at every one',
  LONG_ONLY,
  () => {
    // Shares of `n` seeded seasons in percent. Over 50 a share swings by about 7 points and the difference of two by
    // about 9, so the order is asked of neighbours (measured some 25 apart in playoffs) and a span of 30 of the whole
    // ladder (measured near 50; three levels as hard as each other would show next to none). The titles, 37 / 27 / 16 %
    // over 600 and more (season.js LEVEL), are not asked for in order: over 50 seasons these come out at 24 / 24 / 26
    const rates = (difficulty, n, before) => {
      let titles = 0,
        playoffs = 0;
      for (let seed = 1; seed <= n; seed++) {
        const s = season(difficulty, seed);
        while (!s.finished) {
          before(s);
          playGame(s);
        }
        assert.ok(K.validSave(s), `${difficulty} seed ${seed}`);
        titles += s.champion;
        playoffs += s.results.length > E.seasonPlan(s).cut;
      }
      return { titles: (100 * titles) / n, playoffs: (100 * playoffs) / n };
    };
    const [c, jv, varsity] = DIFFICULTIES.map(difficulty => rates(difficulty, 50, prepare)),
      told = `playoffs ${c.playoffs} / ${jv.playoffs} / ${varsity.playoffs}, titles ${c.titles} / ${jv.titles} / ${varsity.titles}`;
    assert.ok(c.playoffs > jv.playoffs && jv.playoffs > varsity.playoffs, told);
    assert.ok(c.playoffs >= varsity.playoffs + 30, told);
    for (const level of [c, jv, varsity]) assert.ok(level.titles > 0 && level.titles < 60, told);
    assert.ok(varsity.playoffs >= 15, told);
    for (const [i, level] of [c, jv, varsity].entries()) {
      // (the C Team starts over its opponents, so doing nothing still reaches 61 % of the playoffs: read over more)
      const idle = rates(DIFFICULTIES[i], i ? 12 : 40, () => {});
      assert.ok(
        idle.titles <= level.titles - 5,
        `${DIFFICULTIES[i]}: ${idle.titles} % titles for doing nothing`,
      );
      assert.ok(idle.playoffs <= level.playoffs - 15, `${DIFFICULTIES[i]}: ${idle.playoffs} % playoffs`);
    }
  },
);

test('a save written in the middle of a game resumes exactly', () => {
  const s = season('standard', 11);
  K.match.start(s);
  SC.simTo(s.match.m, m => m.events.length >= 70);
  SC.setTactic(s.match.m, s.match.kangs, 'tweaks.pushForward.on');
  // the change: the last man on the pitch for somebody on the bench who has not been on
  const { m, kangs: us } = s.match,
    { players } = m.teams[us],
    fresh = players.findIndex((p, i) => !m.secs[us][i] && !m.lineup[us].slots.includes(i));
  SC.substitute(m, us, players[m.lineup[us].slots.findLast(i => i !== null)].id, players[fresh].id);
  const stored = roundTrip(s);
  assert.ok(K.validSave(stored), 'a save with a game half played, a tweak on and a change waiting is valid');
  assert.deepEqual(stored, s);
  SC.simToEnd(s.match.m);
  SC.simToEnd(stored.match.m);
  assert.deepEqual(stored.match.m.events, s.match.m.events);
  assert.deepEqual(K.match.finish(stored), K.match.finish(s));
  assert.deepEqual(stored, s);
});

test('a season file exported in the middle of a game keeps the live match whole, and plays on the same', () => {
  const s = season('standard', 5);
  K.match.start(s);
  SC.simTo(s.match.m, m => m.events.length >= 60);
  const file = JSON.parse(E.exportJson(s));
  assert.equal(file.match.m.events.length, s.match.m.events.length);
  assert.ok(K.validSave(file));
  SC.simToEnd(s.match.m);
  SC.simToEnd(file.match.m);
  assert.deepEqual(K.match.finish(file).final, K.match.finish(s).final);
});

test('the press room and the inbox work on a soccer season, and leave it a valid save', () => {
  const s = season('standard', 14);
  let asked = 0,
    events = 0;
  for (let guard = 0; !s.finished && guard < 60; guard++) {
    prepare(s);
    playGame(s);
    const press = P.startPress(s);
    if (press) {
      assert.equal(E.nextStep(s).id, 'press');
      P.previewPress(s).forEach((q, i) => P.answerPress(s, i, q.answers[0].id));
      assert.ok(s.press.done);
      asked += press.questions.length;
    }
    if (V.rollEvent(s)) {
      assert.throws(() => K.match.start(s), /inbox/);
      const option = V.previewOptions(s).findIndex(o => o.available !== false);
      V.resolveEvent(s, Math.max(0, option));
      events++;
    }
    assert.ok(K.validSave(roundTrip(s)), `week ${s.week}`);
  }
  assert.ok(asked >= 3, `${asked} press questions answered`);
  assert.ok(events >= 1 && s.eventLog.length === events, `${events} inbox events`);
});

test('a walk-on the shared layer adds gets a position and attributes at the next kickoff', () => {
  const s = season('standard', 5);
  while (s.players.length > 13) E.release(s, s.players[0].id); // starters too: the eleven is redrawn at kickoff
  assert.ok(K.validSave(roundTrip(s)), 'releasing a starter leaves a valid save');
  const walkOn = E.addWalkOn(s, 'Riley Example', 66);
  assert.ok(K.validSave(roundTrip(s)), 'the save is valid with him as he was added');
  assert.equal(K.match.team(s).players.length, 13, 'he does not dress before he has a position');
  K.match.start(s);
  assert.ok(RULES.positions.includes(walkOn.pos) && walkOn.position === walkOn.pos);
  assert.notEqual(walkOn.pos, 'GK', 'nobody walks on as a keeper');
  assert.ok(ATTRS.every(key => walkOn.attrs[key] >= 1 && walkOn.attrs[key] <= 66));
  assert.ok(
    s.match.m.teams[s.match.kangs].players.some(p => p.id === walkOn.id),
    'and is in the squad',
  );
  SC.simToEnd(s.match.m);
  K.match.finish(s);
  assert.ok(K.validSave(roundTrip(s)));
});

test('the roster actions keep soccer’s limits: signings up to 24, releases down to eleven', () => {
  const s = season('standard', 5),
    b = E.createGame(kangs, 'Coach', 'standard', 5);
  assert.deepEqual([E.rosterMax(s), E.rosterMin(s)], [RULES.rosterMax, RULES.onField]);
  assert.deepEqual(
    [E.rosterMax(b), E.rosterMin(b)],
    [E.ROSTER_MAX, E.MIN_PLAYERS],
    'basketball’s are its own',
  );
  const full = season('standard', 6);
  while (full.players.length < RULES.rosterMax) E.addWalkOn(full, `Walk On ${full.players.length}`, 60);
  assert.throws(() => E.addWalkOn(full, 'One More', 60), /Roster full/);
  full.tokens = 10000;
  assert.throws(() => E.recruit(full, full.pool[0].id), /Roster full/);
  assert.ok(K.validSave(roundTrip(full)), 'a squad of 24 is a valid save');
  const few = season('standard', 7);
  while (few.players.length > RULES.onField) E.release(few, few.players.at(-1).id);
  assert.throws(() => E.release(few, few.players[0].id), { message: 'Keep at least eleven players.' });
  const signed = few.pool[0];
  E.recruit(few, signed.id);
  K.match.start(few);
  assert.ok(
    few.match.m.teams[few.match.kangs].players.some(p => p.id === signed.id),
    'a tryout prospect signs and plays',
  );
});

test('a team may start with seven (NFHS 3-1-1); fewer forfeits at kickoff: 0–1, no match', () => {
  const s = season('standard', 4);
  for (const p of s.players.slice(7)) p.injury = 3;
  assert.equal(K.match.start(s), undefined, 'seven may play');
  const { m, kangs: us } = s.match;
  assert.equal(m.lineup[us].slots.filter(i => i !== null).length, 7);
  SC.simToEnd(m);
  assert.doesNotThrow(() => K.match.finish(s));
  assert.ok(K.validSave(roundTrip(s)));

  const short = season('standard', 4);
  for (const p of short.players.slice(6)) p.injury = 3;
  const result = K.match.start(short);
  assert.equal(short.match, null);
  assert.deepEqual([result.home, result.away, result.won], [0, 1, false]);
  assert.equal(result.forfeit.need, RULES.minPlayers);
  assert.deepEqual(short.lastGame, {
    week: 0,
    opp: short.schedule[0].opponent,
    forfeit: result.forfeit,
    won: false,
  });
  assert.equal(short.losses, 1);
  assert.ok(K.validSave(short) && K.validSave(roundTrip(short)));
});

test('the sports’ saves never load as each other', () => {
  const s = season(),
    football = F.createGame(read('./fixtures/football.json'), 'Football', 'standard', 7),
    basketball = E.createGame(kangs, 'Basketball', 'standard', 7);
  assert.ok(K.validSave(s));
  assert.ok(!K.validSave(football) && !K.validSave(basketball));
  assert.ok(!F.validSave(s) && !E.validSave(s));
  assert.deepEqual(importRefusal(s, 'basketball'), { sport: 'soccer' });
  assert.deepEqual(importRefusal(football, 'soccer'), { sport: 'football' });
  assert.equal(importRefusal(s, 'soccer'), null);
});

test('a damaged soccer save is refused, never thrown on', () => {
  const s = season('standard', 5);
  K.match.start(s);
  SC.simTo(s.match.m, m => m.events.length >= 40);
  const good = roundTrip(s);
  assert.ok(K.validSave(good));
  const broken = [
    x => (x.sport = 'football'),
    x => (x.tactics.formation = 'f999'),
    x => (x.tactics.tweaks = ['toString']),
    x => (x.tactics.tweaks = 'pushForward'),
    x => (x.depth.slots = [1, 2]),
    x => (x.depth.formation = 'constructor'),
    x => (x.players[0].pos = 'QB'),
    x => (x.players[0].attrs.pace = 'fast'),
    x => (x.players[0].stats = { touchdowns: 2 }),
    x => (x.match.m.sport = 'football'),
    x => (x.match.m.phase = 'scrimmage'),
    x => (x.match.m.clock.period = 9),
    x => (x.match.m.lineup.home.slots = [0, 1]),
    x => (x.match.m.lineup.away.slots[3] = 99),
    x => (x.match.m.tactics.home.pressing = 'ultra'),
    x => (x.match.m.tactics.away.tweaks = ['__proto__']),
    x => (x.match.m.teams.home.players[2].attrs = null),
    x => (x.match.m.teams.away.players = x.match.m.teams.away.players.slice(0, 5)),
    x => (x.match.m.secs.home = []),
    x => (x.match.m.inGoal.away = [Infinity]),
    x => (x.match.m.pending.home = [[0]]),
    x => (x.match.m.events[3].text = 'hello'),
    x => (x.match.m.events = 'none'),
    x => (x.match.m.stats.team.home = null),
    x => (x.match.m.next = { side: 'north', kind: 'restart' }),
    x => (x.match.m.shootout = { first: 'home' }),
    x => delete x.match.m.threat,
    x => (x.match.m.teams[x.match.kangs].players[0].id = 999),
    x => (x.lastGame = { week: 0, opp: 'X', won: true }),
    x => delete x.match.m.stats.team.home.shots, // step() would add to it and write NaN into the save
    x => (x.match.m.stats.team.away.xg = null),
  ];
  for (const [i, damage] of broken.entries()) {
    const copy = roundTrip(good);
    damage(copy);
    assert.doesNotThrow(() => K.validSave(copy), `damage ${i}`);
    assert.equal(K.validSave(copy), false, `damage ${i} is refused`);
  }
  // a finished game's record, as the Journal and the results dialog read it
  const after = season('standard', 5);
  playGame(after);
  const done = roundTrip(after);
  assert.ok(K.validSave(done) && done.results[0].keyMoments.length > 0);
  const moment = x => x.results[0].keyMoments[0];
  const damaged = [
    x => (moment(x).text = { key: 5, params: {} }), // the Journal splits the key: it would throw
    x => (moment(x).text = { key: 'soccer.pbp.kickoff.1', params: 'none' }),
    x => delete moment(x).minute,
    x => (moment(x).n = -1),
    x => (moment(x).side = 'north'),
    x => (moment(x).kind = 7),
    x => (moment(x).score = 'one-nil'),
    x => delete x.results[0].stats.home.shots,
    x => delete x.lastGame.final.stats.team.away.possession,
  ];
  for (const [i, damage] of damaged.entries()) {
    const copy = roundTrip(done);
    damage(copy);
    assert.doesNotThrow(() => K.validSave(copy), `result damage ${i}`);
    assert.equal(K.validSave(copy), false, `result damage ${i} is refused`);
  }
  for (const junk of [null, undefined, 7, 'soccer', [], {}]) assert.equal(K.validSave(junk), false);
});

// Game day adds up each side's shots and cards from the events (ui/model.js tallyOf): a shot or a card of no side would
// throw on every draw, so the save is refused as it loads. Only a period's whistle is of no side.
test('a live match whose shot, goal or card names no side is refused; a period’s whistle has none', () => {
  const s = season('standard', 5);
  K.match.start(s);
  SC.simTo(s.match.m, m => m.events.some(e => e.chance) && m.events.some(e => e.side === null));
  const good = roundTrip(s);
  assert.ok(K.validSave(good), 'a period’s whistle of no side is whole');
  const shot = good.match.m.events.findIndex(e => e.chance);
  for (const side of [null, 'x', undefined]) {
    const copy = roundTrip(good);
    copy.match.m.events[shot].side = side;
    assert.equal(K.validSave(copy), false, `a shot of side ${side}`);
  }
  const card = roundTrip(good);
  card.match.m.events[shot] = { ...card.match.m.events[shot], kind: 'card', card: 'yellow', side: null };
  assert.equal(K.validSave(card), false, 'a card of no side');
});

test('registered: soccer is a ready sport with its season layer, its own key and data file', () => {
  const sport = sportById('soccer');
  assert.equal(sport.ready, true);
  assert.deepEqual([sport.saveKey, sport.dataUrl], ['kangs-soccer-season-v1', 'data/soccer.json']);
  assert.equal(sport.createGame, K.createGame);
  assert.equal(sport.validSave, K.validSave);
  assert.equal(sport.match, K.match);
  assert.deepEqual(sport.positions, RULES.positions);
  assert.deepEqual(sport.stats.player, K.STAT_KEYS);
  assert.equal(sport.stats.pointsOf({ goals: 2 }), 2);
  const storage = memory();
  setCurrentSport('soccer', storage);
  assert.equal(currentSport(storage), 'soccer');
  const s = sport.createGame(data, 'Registered', 'standard', 3);
  storage.setItem(sport.saveKey, JSON.stringify(s));
  assert.deepEqual(readSave(storage, 'soccer'), s);
  assert.equal(readSave(storage, 'football'), null);
  assert.equal(sportById('football').ready, true, 'football stays registered beside it');
});

test('the real published data file makes a season at every level too', () => {
  const published = read('../public/data/soccer.json');
  for (const difficulty of DIFFICULTIES) {
    const s = K.createGame(published, 'Published', difficulty, 31);
    assert.ok(K.validSave(s), difficulty);
    assert.equal(
      s.schedule.length,
      published.levels[s.level].games.length + 4,
      'the real games and a bracket',
    );
    assert.ok(s.schedule.slice(-4).every(g => g.generated && g.type === 'Postseason'));
    playGame(s);
    assert.ok(K.validSave(roundTrip(s)));
  }
});
