// The season layer the new sports share (src/sports/season.js), tried with football's spec: a new season shaped like
// basketball's, the generated playoffs, the week's kickoff, settling a game, the forfeit, the bracket, the report
// card; and basketball left as it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { YOU, leagueHistory } from '../src/league.js';
import { seasonGoals } from '../src/goals.js';
import en from '../src/i18n/locales/en.js';
import { reasonText } from '../src/narrative.js';
import * as S from '../src/sports/season.js';
import { SPEC, createGame, validSave } from '../src/sports/football/season.js';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = read('./fixtures/football.json'),
  kangs = read('../public/data/kangs.json');
const LEVELS = { rookie: 'c', standard: 'jv', elite: 'varsity' };
const season = (difficulty = 'standard', seed = 7) => createGame(data, 'Shared test', difficulty, seed);
// A game as a sport reads it for settleGame: the first `n` players played it all.
const game = (s, us, them, n = 22, extra = {}) => ({
  us,
  them,
  played: Object.fromEntries(s.players.slice(0, n).map(p => [p.id, { load: 1, points: 0, stats: {} }])),
  extra: { kangs: 'home', overtime: 0, stats: { home: {}, away: {} }, keyMoments: [] },
  ...extra,
});
const sum = (rows, key) => Object.values(rows).reduce((total, row) => total + (row[key] || 0), 0);

test('a new season has every field a basketball season has, with the same starting values', () => {
  const s = season(),
    b = E.createGame(kangs, 'Shared test', 'standard', 7);
  for (const key of Object.keys(b)) assert.ok(key in s, `${key} is in the new sport's save`);
  for (const key of [
    'coach',
    'difficulty',
    'seed',
    'seed0',
    'week',
    'tokens',
    'fans',
    'chemistry',
    'actions',
  ])
    assert.deepEqual(s[key], b[key], key);
  for (const key of [
    'wins',
    'losses',
    'assistant',
    'kit',
    'trim',
    'finished',
    'champion',
    'scouted',
    'level',
  ])
    assert.deepEqual(s[key], b[key], key);
  assert.deepEqual(
    [s.sport, s.version, s.ties, s.match, s.lastGame],
    ['football', S.SAVE_VERSION, 0, null, null],
  );
  assert.deepEqual([s.results, s.log, s.ripples], [[], [], []]);
  // a player's shared fields (the rest of a basketball player is his real roster row and his basketball totals)
  const shared = ['id', 'name', 'originalName', 'number', 'position', 'year', 'height', 'skill', 'skill0'];
  for (const key of [
    ...shared,
    'energy',
    'morale',
    'gpa',
    'injury',
    'starter',
    'minutes',
    'points',
    'games',
  ]) {
    assert.ok(key in b.players[0], `a basketball player has ${key}`);
    assert.equal(typeof s.players[0][key], typeof b.players[0][key], `a player's ${key}`);
    assert.equal(typeof s.pool[0][key], typeof b.pool[0][key], `a prospect's ${key}`);
  }
  assert.equal(s.pool.length, b.pool.length, 'six tryout prospects');
  assert.deepEqual(
    s.pool.map(p => p.cost),
    b.pool.map(p => p.cost),
  );
  assert.equal(s.sourceChecked, data.checkedAt);
  assert.equal(s.refPpg, data.levels.jv.refPointsPerGame);
  assert.equal(E.createGame(kangs, 'x', 'standard', 7).sport, undefined, 'a basketball save has no sport');
});

test('the schedule is the level’s real games, then four generated playoff rounds a week apart', () => {
  for (const [difficulty, level] of Object.entries(LEVELS)) {
    const s = season(difficulty),
      real = data.levels[level].games,
      rounds = s.schedule.slice(real.length);
    assert.deepEqual(s.schedule.slice(0, real.length), real, `${level}: the real games, untouched`);
    assert.deepEqual(
      rounds.map(g => g.round),
      S.ROUND_IDS,
    );
    assert.equal(E.seasonPlan(s).cut, real.length, `${level}: the elimination run is the playoffs`);
    const names = new Set(real.map(g => g.opponent));
    let before = real.at(-1).date;
    for (const g of rounds) {
      assert.ok(names.has(g.opponent), `${g.opponent} is a school on the real schedule`);
      assert.ok(g.generated && g.type === 'Postseason' && g.points === null && g.against === null);
      const days = (Date.parse(g.date) - Date.parse(before)) / 86400000;
      assert.equal(Math.round(days), 7, `${g.date} is a week after ${before}`);
      before = g.date;
    }
    assert.deepEqual(Object.keys(s.standings).sort(), [YOU, ...names].sort());
  }
  assert.deepEqual(
    season('elite', 3).schedule,
    season('elite', 3).schedule,
    'the same seed, the same bracket',
  );
  const draws = new Set(
    [1, 2, 3, 4, 5, 6, 7, 8].map(seed =>
      season('elite', seed)
        .schedule.slice(-4)
        .map(g => g.opponent)
        .join(),
    ),
  );
  assert.ok(draws.size > 2, `seeds draw different brackets (${draws.size} of 8)`);
});

test('the playoffs draw from the schools engine.js opponentRating rates strongest, easiest first', () => {
  for (const [difficulty, level] of Object.entries(LEVELS))
    for (const seed of [1, 2, 3, 4, 5]) {
      const real = data.levels[level].games,
        rated = name =>
          Math.max(
            ...real.filter(g => g.opponent === name).map(g => E.opponentRating({ schedule: real }, g, 0)),
          ),
        names = [...new Set(real.map(g => g.opponent))],
        sixth = names.map(rated).sort((a, b) => b - a)[5],
        drawn = season(difficulty, seed)
          .schedule.slice(-4)
          .map(g => rated(g.opponent));
      assert.ok(
        drawn.every(r => r >= sixth),
        `${level} seed ${seed}: ${drawn} are among the six strongest`,
      );
      assert.deepEqual(
        drawn,
        [...drawn].sort((a, b) => a - b),
        `${level} seed ${seed}: easiest first`,
      );
    }
});

test('a playoff opponent plays at the standing it was drawn by, with the run’s edge: easiest first', () => {
  const round1 = n => Math.round(n * 10) / 10;
  for (const [difficulty, level] of Object.entries(LEVELS))
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = season(difficulty, seed),
        real = data.levels[level].games,
        { cut } = E.seasonPlan(s),
        ratings = [];
      for (let week = cut; week < s.schedule.length; week++) {
        const g = s.schedule[week],
          drawnBy = Math.max(
            ...real
              .filter(x => x.opponent === g.opponent)
              .map(x => E.opponentRating({ schedule: real }, x, 0)),
          ),
          at = { ...s, week };
        assert.equal(g.standing, drawnBy, `${level} seed ${seed}: ${g.opponent}'s standing is on its row`);
        assert.equal(S.nextOpponent(at).rating, round1(drawnBy + E.TUNING.runEdge));
        assert.equal(S.matchRating(at, null), S.nextOpponent(at).rating, 'and is what the field plays at');
        ratings.push(S.nextOpponent(at).rating);
      }
      assert.deepEqual(
        ratings,
        [...ratings].sort((a, b) => a - b),
        `${level} seed ${seed}: ${ratings}`,
      );
    }
  const s = season('standard', 1);
  assert.equal(S.nextOpponent(s).rating, E.opponentRating(s), 'a real game is rated as basketball rates it');
  assert.ok(validSave(s));
  assert.equal(validSave({ ...s, schedule: s.schedule.map(g => ({ ...g, standing: 'x' })) }), false);
});

test('a level the data file does not have gets the top one; a file with no schedule is refused', () => {
  const noC = { ...data, levels: { varsity: data.levels.varsity, jv: data.levels.jv } },
    s = createGame(noC, 'x', 'rookie', 3);
  assert.equal(s.level, 'c');
  assert.equal(s.schedule[0].opponent, data.levels.varsity.games[0].opponent);
  assert.throws(() => createGame({ levels: {} }, 'x', 'rookie', 3), /no schedule/);
});

test('the season goals are the athletic director’s three, with a wins target this schedule can reach', () => {
  for (const difficulty of Object.keys(LEVELS)) {
    const s = season(difficulty),
      { need, cut } = E.seasonPlan(s),
      goals = seasonGoals(s);
    assert.equal(goals.length, 3);
    const wins = s.goals.find(g => g.id === 'wins');
    if (wins) assert.ok(wins.target > need && wins.target <= cut, `${wins.target} of ${cut} (gate ${need})`);
  }
});

test('kickoff is refused while the season is over, a game is on or the inbox waits, in words the locales have', () => {
  const tries = [
    [s => (s.finished = true), 'This season is complete. Start a new season to play again.'],
    [s => (s.match = {}), 'Finish the current game first.'],
    [s => (s.pendingEvent = { id: 'x' }), 'Answer the coach’s inbox first.'],
  ];
  for (const [change, message] of tries) {
    const s = season();
    change(s);
    assert.throws(() => S.beginGame(s, SPEC), { message });
    assert.equal(typeof en.errors[message], 'string', message);
  }
});

test('kickoff opens the week’s game: the seed moves on once, the break ends, the one-game edges are used up', () => {
  const s = season('elite', 11),
    g = s.schedule[0];
  s.nextMods = { chem: 2, morale: 3, energy: -2, fans: 10, offense: 2, defense: 0, oppRating: 1 };
  s.scouted = true;
  const seed = s.seed,
    rating = E.opponentRating(s, g),
    go = S.beginGame(s, SPEC);
  assert.equal(go.rating, Math.round((rating + 1 - 2 * S.MOD_EDGE - S.SCOUT_EDGE) * 10) / 10);
  assert.deepEqual([go.game, go.opp, go.playoff], [0, g.opponent, false]);
  assert.equal(go.kangs, g.home === false ? 'away' : 'home');
  assert.equal(go.home, g.home !== false);
  assert.notEqual(s.seed, seed);
  assert.equal(go.seed, s.seed);
  assert.equal(s.nextMods, null);
  assert.deepEqual([s.chemistry, s.fans], [S.START.chemistry + 2, S.START.fans + 10]);
  assert.ok(s.players.every(p => p.morale === S.START.morale + 3 && p.energy === S.START.energy - 2));
  assert.ok(s.breaksDone.includes('pre'), 'the preseason break ends at kickoff');
  assert.equal(s.log[0].k, 'kickoff');
  assert.equal(typeof en.log.kickoff, 'string');
});

test('a win is settled: the record, the league’s week, income, fans, morale, grades, the log, the next week', () => {
  const s = season('standard', 5),
    before = structuredClone(s),
    opp = s.schedule[0].opponent,
    income = E.gameIncome(s, true, s.schedule[0]);
  S.beginGame(s, SPEC);
  const result = S.settleGame(s, SPEC, game(s, 28, 14));
  assert.deepEqual([s.wins, s.losses, s.ties, s.week], [1, 0, 0, 1]);
  assert.deepEqual([result.home, result.away, result.won, result.week], [28, 14, true, 0]);
  assert.equal(result.opponent, opp);
  assert.equal(s.results.at(-1), result);
  assert.deepEqual([s.standings[YOU].w, s.standings[opp].l], [1, 1]);
  const schools = Object.keys(s.standings).length;
  assert.equal(sum(s.standings, 'w'), Math.floor(schools / 2), 'every school that could pair off played');
  assert.equal(sum(s.standings, 'w'), sum(s.standings, 'l'));
  assert.equal(s.tokens, before.tokens + income.net);
  assert.equal(result.budget.net, income.net);
  assert.equal(s.fans, before.fans + E.FANS.win);
  const cost = E.gameGpaCost(s);
  s.players.forEach((p, i) => {
    const was = before.players[i],
      played = i < 22;
    assert.equal(p.games, played ? 1 : 0);
    assert.equal(p.morale, was.morale + E.WIN_MORALE + (played ? 0 : -2), `${p.name} morale`);
    assert.ok(Math.abs(p.gpa - (was.gpa - (played ? cost : 0))) < 1e-9, `${p.name} GPA`);
    assert.equal(p.energy, Math.min(100, was.energy + (played ? -SPEC.gameEnergy : E.BENCH_REST)));
    assert.deepEqual([p.hist.length, p.form.length, p.grades.length], [1, 1, 1]);
  });
  assert.deepEqual(
    s.log.slice(0, 2).map(l => l.k),
    ['budget', 'result'],
  );
  assert.deepEqual([s.actions, s.scouted, s.conversation, s.match], [E.PREP_SLOTS, false, false, null]);
  assert.deepEqual(s.moraleHistory, [Math.round(E.mean(s.players, 'morale'))]);
});

test('a loss and a tie: the record, the crowd and the standings’ columns', () => {
  const s = season('standard', 5),
    [first, second] = s.schedule.map(g => g.opponent);
  S.beginGame(s, SPEC);
  S.settleGame(s, SPEC, game(s, 7, 21));
  assert.deepEqual([s.wins, s.losses, s.fans], [0, 1, Math.max(E.FANS.floor, S.START.fans + E.FANS.loss)]);
  s.press = { week: s.week, questions: [], done: true };
  S.beginGame(s, SPEC);
  const tie = S.settleGame(s, SPEC, game(s, 1, 1, 22, { tied: true }));
  assert.deepEqual([s.wins, s.losses, s.ties], [0, 1, 1]);
  assert.deepEqual([tie.won, tie.tied], [false, true]);
  assert.equal(s.standings[YOU].t, 1);
  assert.equal(s.standings[second].t, 1);
  assert.equal(s.standings[YOU].l, 1, 'only the loss is a loss');
  assert.equal(
    s.standings[second].w + s.standings[second].l + s.standings[second].t,
    first === second ? 2 : 2,
  );
  assert.equal(s.log.find(l => l.k?.startsWith('result')).k, 'resultTie');
  assert.equal(typeof en.log.resultTie, 'string');
});

test('injuries come from the season’s own dice: the same season is hurt the same way', () => {
  const run = () => {
    const s = season('rookie', 9);
    for (const p of s.players) p.energy = 30; // tired legs: the higher chance
    S.beginGame(s, SPEC);
    S.settleGame(s, SPEC, game(s, 14, 7));
    return s;
  };
  const a = run();
  assert.deepEqual(a, run());
  const hurt = a.players.filter(p => p.injury > 0);
  assert.ok(a.log.filter(l => l.k === 'injury').length === hurt.length);
  assert.equal(a.tally?.injuries ?? 0, hurt.length);
  assert.ok(
    hurt.every(p => p.injury === SPEC.injury.weeks - 1),
    'a week nearer its end already',
  );
});

test('too few who may play: the game is forfeited without dice, a rest week that costs no grades', () => {
  const s = season('standard', 5);
  s.players.forEach((p, i) => {
    if (i >= SPEC.minPlayers - 1) p.gpa = 1.5;
  });
  const before = structuredClone(s),
    short = S.shortRoster(s, SPEC);
  assert.deepEqual(short, {
    eligible: SPEC.minPlayers - 1,
    need: SPEC.minPlayers,
    gpa: s.players.length - SPEC.minPlayers + 1,
    injured: 0,
    tired: 0,
  });
  const { forfeit } = S.beginGame(s, SPEC);
  assert.deepEqual(
    [forfeit.home, forfeit.away, forfeit.won],
    [SPEC.forfeitScore.us, SPEC.forfeitScore.them, false],
  );
  assert.equal(forfeit.forfeit.eligible, SPEC.minPlayers - 1);
  assert.equal(s.seed, before.seed, 'no dice');
  assert.deepEqual([s.losses, s.week, s.match, s.tokens], [1, 1, null, before.tokens]);
  assert.ok(s.players.every((p, i) => p.gpa === before.players[i].gpa && p.games === 0));
  assert.equal(s.log[0].k, 'forfeit');
  assert.ok(validSave(s), 'a forfeit is a valid season');
  assert.equal(S.shortRoster(season(), SPEC), null);
});

test('a forfeit tells the sport’s minimum: the result carries it, and its reason reads it', () => {
  const s = season('standard', 5);
  for (const p of s.players.slice(SPEC.minPlayers - 3)) p.injury = 2;
  const { forfeit } = S.beginGame(s, SPEC);
  assert.equal(forfeit.forfeit.need, SPEC.minPlayers);
  assert.equal(E.forfeitRoster(forfeit.forfeit), s.players.length, 'the roster count leaves `need` out');
  assert.match(reasonText(forfeit), new RegExp(`Only ${SPEC.minPlayers - 3} of ${s.players.length} players`));
  assert.match(reasonText(forfeit), new RegExp(`needs ${SPEC.minPlayers} to start`));
  assert.ok(validSave(s));
  const { need, ...older } = forfeit.forfeit; // a record without it: basketball's five, as before
  assert.match(reasonText({ ...forfeit, forfeit: older }), new RegExp(`needs ${E.MIN_PLAYERS} to start`));
});

test('the bracket is basketball’s, with each round’s id and name; the report card adds the ties', () => {
  const s = season('standard', 5),
    open = S.bracket(s);
  assert.deepEqual(open, { ...E.runBracket(s), rounds: open.rounds });
  assert.deepEqual(
    open.rounds.map(r => r.id),
    S.ROUND_IDS,
  );
  for (const r of open.rounds) {
    assert.equal(typeof en.sportSeason.round[r.id], 'string', r.nameKey);
    assert.equal(r.nameKey, `sportSeason.round.${r.id}`);
    assert.ok(r.generated);
  }
  assert.equal(open.gate, 'open');
  // win everything: the gate, then the four rounds
  while (!s.finished) {
    s.press = { week: s.week, questions: [], done: true };
    S.beginGame(s, SPEC);
    S.settleGame(s, SPEC, game(s, 21, 20));
  }
  const done = S.bracket(s);
  assert.equal(done.gate, 'qualified');
  assert.deepEqual(
    done.rounds.map(r => r.status),
    ['won', 'won', 'won', 'won'],
  );
  assert.equal(s.champion, true);
  const card = S.reportCard(s);
  assert.deepEqual(card.record, [s.schedule.length, 0]);
  assert.deepEqual([card.ties, card.champion, card.ppg, card.oppg], [0, true, 21, 20]);
  assert.equal(card.bracket.rounds.length, 4);
  assert.ok(card.grade.total > 0 && typeof card.grade.letter === 'string');
  assert.ok(validSave(s));
});

test('the report card: a draw is never the toughest loss, and counts as half a win in the coach grade', () => {
  const s = season('standard', 5),
    play = (us, them, extra) => {
      s.press = { week: s.week, questions: [], done: true };
      S.beginGame(s, SPEC);
      S.settleGame(s, SPEC, game(s, us, them, 22, extra));
    };
  play(3, 0);
  play(1, 1, { tied: true });
  play(2, 0);
  const card = S.reportCard(s);
  assert.deepEqual([card.record, card.ties, card.games], [[2, 0], 1, 3]);
  assert.equal(card.toughestLoss, null, 'no game was lost');
  assert.deepEqual([card.bestWin.home, card.bestWin.away], [3, 0]);
  assert.equal(card.grade.parts.wins, Math.round((45 * 2.5) / 3), 'two wins and a draw: 2.5 of 3');
  assert.deepEqual(card.grade, E.coachGrade({ ...s, wins: 2.5 }));
  play(0, 2);
  play(0, 0, { tied: true });
  const later = S.reportCard(s);
  assert.deepEqual(
    [later.toughestLoss.home, later.toughestLoss.away, later.toughestLoss.week],
    [0, 2, 3],
    'the loss, not a draw',
  );
  assert.deepEqual([later.record, later.ties], [[2, 1], 2]);
});

test('the league replays a season with draws: every school’s games, and the table a week ago', () => {
  const s = season('standard', 5),
    play = (us, them, extra) => {
      s.press = { week: s.week, questions: [], done: true };
      S.beginGame(s, SPEC);
      S.settleGame(s, SPEC, game(s, us, them, 22, extra));
    };
  play(3, 0);
  play(10, 10, { tied: true });
  const drawn = s.results[1].opponent,
    before = structuredClone(s.standings);
  play(2, 0);
  const history = leagueHistory(s);
  assert.deepEqual(Object.keys(history.games).sort(), Object.keys(s.standings).sort(), 'every school');
  assert.deepEqual(history.before, before, 'the table before the last round');
  assert.deepEqual(history.games[YOU], [true, null, true], 'a draw is neither a win nor a loss');
  assert.equal(history.games[drawn].filter(g => g === null).length, 1, `${drawn} drew once`);
  for (const [name, row] of Object.entries(s.standings)) {
    const games = history.games[name];
    assert.deepEqual(
      [
        games.filter(g => g === true).length,
        games.filter(g => g === false).length,
        games.filter(g => g === null).length,
      ],
      [row.w, row.l, row.t || 0],
      name,
    );
  }
});

test('the run ends on a playoff loss, and the regular season on a gate missed', () => {
  const lose = season('standard', 5),
    { cut, need } = E.seasonPlan(lose);
  for (let week = 0; week < cut; week++) {
    assert.equal(lose.finished, false, `still playing in week ${week}`);
    lose.press = { week: lose.week, questions: [], done: true };
    S.beginGame(lose, SPEC);
    S.settleGame(lose, SPEC, game(lose, 0, 3));
  }
  assert.deepEqual([lose.finished, lose.champion, lose.week], [true, false, cut]);
  assert.equal(S.bracket(lose).gate, 'failed');
  const out = season('standard', 5);
  for (let week = 0; week <= cut; week++) {
    out.press = { week: out.week, questions: [], done: true };
    S.beginGame(out, SPEC);
    S.settleGame(out, SPEC, week < need ? game(out, 3, 0) : game(out, 0, 3));
  }
  assert.deepEqual([out.finished, out.champion, out.week], [true, false, cut + 1]);
  assert.deepEqual(
    S.bracket(out).rounds.map(r => r.status),
    ['lost', 'out', 'out', 'out'],
  );
});

test('a level playoff game the sport says was won (on penalties) is a win, and the run goes on', () => {
  const s = season('standard', 5),
    { cut } = E.seasonPlan(s),
    play = (us, them, extra) => {
      s.press = { week: s.week, questions: [], done: true };
      S.beginGame(s, SPEC);
      return S.settleGame(s, SPEC, game(s, us, them, 22, extra));
    };
  while (s.week < cut) play(3, 0);
  const wins = s.wins,
    first = play(2, 2, { won: true, shootout: { us: 4, them: 3 } });
  assert.deepEqual([first.won, first.tied, first.shootout], [true, undefined, { us: 4, them: 3 }]);
  assert.deepEqual([s.wins, s.losses, s.ties, s.finished], [wins + 1, 0, 0, false]);
  assert.equal(S.bracket(s).rounds[0].status, 'won');
  assert.ok(validSave(s), 'a result with a shootout is a valid save');
  const second = play(1, 1, { won: false, shootout: { us: 2, them: 4 } });
  assert.deepEqual([second.won, s.losses, s.finished, s.champion], [false, 1, true, false]);
  assert.deepEqual(
    S.bracket(s).rounds.map(r => r.status),
    ['won', 'lost', 'out', 'out'],
  );
  assert.ok(validSave(s));
  assert.throws(
    () => S.settleGame(season(), SPEC, game(season(), 1, 1, 22, { tied: true, won: true })),
    /tied/,
    'a game is either tied or won',
  );
});

test('the shared coaching rules work on the new sport’s save: practice, staff, upgrades, film study', () => {
  const s = season('standard', 5),
    skill = E.mean(s.players, 'skill');
  E.train(s, 'shooting');
  assert.ok(E.mean(s.players, 'skill') > skill);
  E.hire(s, 'recovery');
  E.buyUpgrade(s, 'film');
  E.scout(s);
  E.talk(s, 'listen');
  assert.deepEqual([s.assistant, s.upgrades, s.scouted, s.actions], ['recovery', ['film'], true, 0]);
  assert.ok(validSave(s));
  assert.equal(E.nextStep(s).id, 'break', 'the preseason break comes first, as in basketball');
  E.endBreak(s);
  assert.deepEqual(E.nextStep(s), { id: 'tipoff', view: 'game' }, 'the week’s next step reaches game day');
});

test('a team conversation after twelve ripples (engine.js talk does not trim them) leaves a valid save', () => {
  const s = season('standard', 5),
    play = () => {
      s.press = { week: s.week, questions: [], done: true };
      S.beginGame(s, SPEC);
      S.settleGame(s, SPEC, game(s, 21, 7));
    };
  while (s.ripples.length < 12) {
    E.train(s, 'recovery');
    if (!s.actions) play();
  }
  E.talk(s, 'fundraise'); // Prep's Community clinic as the week's last session
  assert.equal(s.ripples.length, 13);
  assert.ok(validSave(s), 'the save written after the clinic loads');
  play();
  assert.ok(validSave(s), 'and the one written after the next game');
  // a season of conversations alone, never trimmed: one more ripple a week, still a valid save
  const talks = season('standard', 6);
  while (!talks.finished) {
    talks.press = { week: talks.week, questions: [], done: true };
    E.talk(talks, 'listen');
    S.beginGame(talks, SPEC);
    S.settleGame(talks, SPEC, game(talks, 21, 7));
    assert.ok(validSave(talks), `week ${talks.week}: ${talks.ripples.length} ripples`);
  }
});

test('basketball’s lineup rules step aside for another sport, and only for another sport', () => {
  const s = season(),
    b = E.createGame(kangs, 'x', 'standard', 7);
  assert.equal(E.validateLineup(s), true);
  assert.deepEqual(E.lineupIssues(s), []);
  const starters = s.players.map(p => p.starter);
  E.autoLineup(s);
  assert.deepEqual(
    s.players.map(p => p.starter),
    starters,
    'the depth chart is the sport’s own',
  );
  assert.throws(
    () => E.validateLineup({ ...b, players: b.players.map(p => ({ ...p, starter: false })) }),
    /five starters/,
  );
  b.players[0].injury = 2;
  assert.equal(E.lineupIssues(b).length, 1);
  E.autoLineup(b);
  assert.equal(b.players.filter(p => p.starter).length, 5);
});

test('every string the season layer and its game-day page name is in the locales', () => {
  const flat = (o, at = '') =>
      Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [`${at}${k}`] : flat(v, `${at}${k}.`))),
    keys = new Set(flat(en)),
    need = new Set(S.ROUND_IDS.map(id => `sportSeason.round.${id}`)),
    // the layer, and the modules each sport's chunk imports (src/sports/chunks: the registry and the sport's pages:
    // football's game day, football/ui/game.js, names the layer's sportSeason.game lines), so a page replaced there
    // needs no change here
    chunks = ['football', 'soccer'].map(id => new URL(`../src/sports/chunks/${id}.js`, import.meta.url)),
    files = [
      new URL('../src/sports/season.js', import.meta.url),
      // what every sport's Game day says around its games (the last game, the season over), shared by their pages
      new URL('../src/ui/sportGameDay.js', import.meta.url),
      ...chunks.flatMap(chunk =>
        [...fs.readFileSync(chunk, 'utf8').matchAll(/from '(\.[^']+)'/g)].map(m => new URL(m[1], chunk)),
      ),
    ];
  assert.ok(files.length > 2, `the layer, the registry and a page at least (${files.length} files)`);
  for (const file of files)
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/'(sportSeason\.[a-zA-Z0-9.]+)'/g)) need.add(m[1]);
  // a count's string is a block of its plural forms (i18n counted: "Only 1 player may play", "Only 9 players..."): the
  // source names the block, the locales hold its forms
  const FORM = /\.(one|other)$/,
    isBlock = key => keys.has(`${key}.one`) && keys.has(`${key}.other`);
  for (const key of need) assert.ok(keys.has(key) || isBlock(key), key);
  const used = [...keys].filter(k => k.startsWith('sportSeason.'));
  assert.deepEqual(
    used.filter(k => !need.has(k) && !(FORM.test(k) && need.has(k.replace(FORM, '')))),
    [],
    'no string of the layer is left unused',
  );
  // the log lines a new sport writes are told in the reader's language (narrative.js logText reads log.<k>)
  for (const k of ['kickoff', 'resultTie', 'result', 'budget', 'forfeit', 'injury', 'pressSkip'])
    assert.equal(typeof en.log[k], 'string', `log.${k}`);
});
