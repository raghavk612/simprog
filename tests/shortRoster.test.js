// A short roster never stops the season: fewer than five who may play is a forfeit (a 0–2 loss with its reason), the
// grade watch warns weeks ahead from a projection of each GPA over the games left, and what games and drills cost a
// GPA is scaled to the schedule's length, so a 12-game and a 15-game season balance the same.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { suggestedPlan, planEffects, prepPrimary } from '../src/prepPlan.js';
import { startPress } from '../src/press.js';
import { logText, reasonText } from '../src/narrative.js';
import { gameTiles, railModel } from '../src/ui/seasonModel.js';
import { leagueModel, leagueTableHtml } from '../src/ui/views/standings.js';
import { tickerModel } from '../src/ui/views/ticker.js';
import {
  gradeWatchModel,
  gradeWatchHtml,
  forfeitPlateHtml,
  forfeitRecapHtml,
} from '../src/ui/views/gradeWatch.js';
import { nextStepLabel } from '../src/ui/nav.js';
import { longSeason } from './fixtures/longSeason.mjs';
import en from '../src/i18n/locales/en.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const game = (level = 'rookie', seed = 7, source = data) => {
  const s = E.createGame(source, 'Short', level, seed);
  s.breaksDone = [...E.BREAK_IDS];
  E.autoLineup(s);
  return s;
};
const playOut = s => {
  let k = 0;
  while (s.match && k++ < 500) E.possession(s);
};
// Leaves `n` players who may play: the rest drop under the grade line.
const failGrades = (s, n) => s.players.forEach((p, i) => (p.gpa = i < n ? 3 : 1.9));

// ---- the forfeit ----

test('fewer than five who may play is a forfeit, not a throw: a 0–2 loss with its reason', () => {
  // Arrange
  const s = game();
  failGrades(s, 4);
  s.players[4].injury = 2;
  const before = { tokens: s.tokens, seed: s.seed, gpa: s.players.map(p => p.gpa) };

  // Act
  const result = E.startMatch(s);

  // Assert
  assert.equal(s.match, null, 'no game is started');
  assert.equal(s.week, 1, 'the week is over');
  assert.deepEqual([s.wins, s.losses], [0, 1]);
  assert.equal(s.results.at(-1), result);
  assert.deepEqual(
    { home: result.home, away: result.away, won: result.won },
    { ...E.FORFEIT_SCORE, won: false },
    'recorded 2-0 for the opponent (NFHS)',
  );
  assert.deepEqual(result.forfeit, { eligible: 4, gpa: s.players.length - 4, injured: 0, tired: 0 });
  assert.deepEqual(result.events, []);
  assert.equal(s.standings['Lake Washington'].l, 1);
  assert.equal(s.standings[result.opponent].w, 1);
  assert.equal(s.tokens, before.tokens, 'no gate, no travel');
  assert.equal(s.seed, before.seed, 'no dice');
  assert.deepEqual(
    s.players.map(p => p.gpa),
    before.gpa,
    'nobody played, so no GPA is lost',
  );
  assert.equal(s.actions, E.PREP_SLOTS, 'the next week’s preparation opens');
  assert.equal(s.log.find(l => l.k === 'forfeit')?.p.n, 4);
  assert.ok(E.validSave(JSON.parse(JSON.stringify(s))), 'a save with a forfeit loads');
});

test('who is out is counted by the first reason that applies; five who may play is no short roster', () => {
  const s = game();
  assert.equal(E.shortRoster(s), null);
  failGrades(s, 3);
  s.players[0].injury = 1;
  s.players[1].energy = 5;
  assert.deepEqual(E.shortRoster(s), {
    eligible: 1,
    need: E.MIN_PLAYERS,
    gpa: s.players.length - 3,
    injured: 1,
    tired: 1,
  });
});

test('a forfeit in the elimination run ends it, and one that misses the qualifying target ends the season', () => {
  const s = game();
  const { cut, need } = E.seasonPlan(s);
  // every game forfeited: the season ends the week the target can no longer be met
  failGrades(s, 0);
  let guard = 0;
  while (!s.finished && guard++ < s.schedule.length + 1) E.startMatch(s);
  assert.ok(s.finished && !s.champion);
  assert.equal(s.week, cut, `out with 0 of the ${need} wins needed`);
  assert.equal(E.seasonReport(s).forfeits, cut);
  assert.equal(E.seasonReport(s).ppg, 0, 'a forfeit has no score to average');
});

test('every way of playing a season goes through a short roster without a throw', () => {
  // the tests' strategies and the judge demo's playTo: prepare (never studying), pick the best five, start, play
  for (const level of ['rookie', 'standard', 'elite']) {
    const s = game(level, 11);
    s.players.forEach(p => (p.gpa = 2.05)); // a week from the line for the whole rotation
    let guard = 0;
    while (!s.finished && guard++ < s.schedule.length + 1) {
      while (s.actions > 0) E.train(s, 'shooting');
      E.autoLineup(s);
      E.startMatch(s);
      playOut(s);
    }
    assert.ok(s.finished, `${level}: the season ends`);
    assert.ok(
      s.results.some(r => r.forfeit),
      `${level}: forfeits on the way`,
    );
  }
  const demo = game('standard', 3);
  failGrades(demo, 2);
  demo.players.forEach(p => (p.gpa = Math.min(p.gpa, 0.5))); // too far under for the demo's study hall to mend
  assert.doesNotThrow(() => E.playTo(demo, demo.schedule.length));
  assert.ok(demo.finished);
});

test('the week’s next step with a short roster: Prep while a day is left, then the forfeit on Game day', () => {
  const s = game();
  failGrades(s, 4);
  assert.deepEqual(E.nextStep(s), { id: 'short', view: 'practice', n: 4 });
  assert.equal(prepPrimary(s), 'run', 'Prep’s purple button runs the week');
  assert.equal(suggestedPlan(s)[0], 'study', 'and the suggested plan starts with study hall');
  assert.equal(E.tipoffSkips(s).blocked, 'short');
  assert.equal(nextStepLabel(s), en.nudge.btn.short);
  s.actions = 0;
  assert.deepEqual(E.nextStep(s), { id: 'forfeit', view: 'game', n: 4 });
  assert.equal(E.roadmap(s)[0].id, 'post', 'nothing is left to prepare or play this week');
  // study hall brings them back: the step is the week's usual one again
  s.actions = 1;
  E.train(s, 'study');
  assert.equal(E.shortRoster(s), null);
  assert.notEqual(E.nextStep(s).id, 'forfeit');
});

test('after a forfeit there is no press room, and the next meeting does not count it as a game played', () => {
  const s = game();
  failGrades(s, 4);
  E.startMatch(s);
  assert.equal(E.pressPending(s), false);
  assert.equal(startPress(s), null);
  assert.notEqual(E.nextStep(s).id, 'press');
});

// ---- where a forfeit shows ----

test('a forfeit says so wherever results show: journal, standings, bracket, ticker, rail, the trail and the recap', () => {
  const s = game();
  failGrades(s, 3);
  E.startMatch(s);
  const r = s.results[0];
  assert.equal(gameTiles(s).tiles[0].forfeit, true);
  assert.equal(railModel(s, 'bracket').last.forfeit, true);
  assert.equal(leagueModel(s).forfeits, 1);
  assert.match(leagueTableHtml(leagueModel(s), {}), /includes 1 forfeit loss/);
  assert.ok(
    tickerModel(s).items.some(x => JSON.stringify(x).includes('Forfeit loss 0–2')),
    'the ticker’s headline',
  );
  assert.match(logText(s.log.find(l => l.k === 'forfeit')), /^FORFEIT 0–2 vs .+ Only 3 players could play/);
  assert.match(reasonText(r), /Only 3 of 13 players could play/);
  const recap = forfeitRecapHtml(r);
  assert.match(recap, /Only 3 of 13 players could play\. A team needs 5 to start/);
  assert.doesNotMatch(recap, /0–2|Forfeit loss/, 'the score and the word are the dialog’s, said once');
  assert.match(recap, /10 under 2\.0 GPA/);
  assert.match(recap, /Study hall/);
  assert.equal(forfeitRecapHtml(game().results[0]), '');
  // the bracket: a run game forfeited is a round lost, marked as a forfeit
  const run = game();
  const { cut } = E.seasonPlan(run);
  let guard = 0;
  while (run.week < cut && !run.finished && guard++ < 40) {
    E.autoLineup(run);
    run.players.forEach(p => Object.assign(p, { gpa: 3.5, energy: 90, injury: 0 }));
    E.startMatch(run);
    playOut(run);
  }
  if (!run.finished) {
    failGrades(run, 2);
    E.startMatch(run);
    const round = E.runBracket(run).rounds[0];
    assert.deepEqual([round.status, round.forfeit], ['lost', true]);
  }
});

// ---- the early warning ----

test('the grade watch projects each GPA over the games left and names who is near the line', () => {
  // Arrange: a new season, every starter comfortably eligible
  const s = game();
  assert.equal(E.gradeWatch(s).level, null, 'nothing to warn about at the start');
  assert.equal(gradeWatchModel(s), null);
  assert.equal(gradeWatchHtml(s), '');
  const cost = E.gameGpaCost(s),
    starter = s.players.find(p => p.starter),
    bench = s.players.find(p => !p.starter);

  // Act: one starter two games from the line, one bench player on it
  starter.gpa = E.GPA_LINE + cost * 1.6;
  bench.gpa = E.GPA_LINE + 0.01;
  const w = E.gradeWatch(s);

  // Assert
  assert.equal(w.level, 'watch');
  assert.deepEqual(
    w.near.map(r => [r.id, r.misses]),
    [[starter.id, 2]],
    'he plays this game and the next, and misses the one after; a bench player loses nothing in games',
  );
  assert.equal(w.forfeitIn, null);
  const m = gradeWatchModel(s);
  assert.equal(m.tone, 'watch');
  assert.equal(m.title, '1 player near 2.0 GPA');
  assert.match(m.advice, /Study hall in Prep, \+0\.25 GPA/);
  assert.deepEqual(m.players, [{ name: starter.name, gpa: starter.gpa.toFixed(2), left: 2 }]);
});

test('the watch turns to a forfeit warning weeks ahead, at the pace of last week’s drills and game', () => {
  // Arrange: the whole team lost 0.16 last week (three shooting drills and a game) and sits 0.2 to 0.4 over the line
  const s = game();
  s.players.forEach((p, i) => {
    p.gpa = E.GPA_LINE + 0.2 + (i % 3) * 0.1;
    p.grades = [p.gpa + 0.16, p.gpa];
  });

  // Act
  const w = E.gradeWatch(s),
    m = gradeWatchModel(s);

  // Assert: after one more game five of thirteen are left; after two, none of the 2.2s and 2.3s
  assert.equal(w.level, 'danger');
  assert.equal(w.forfeitIn, 2);
  assert.ok(w.able < E.MIN_PLAYERS);
  assert.equal(m.tone, 'danger');
  assert.match(m.title, /^13 players near 2\.0 GPA: study or you’ll forfeit$/);
  assert.match(m.why, /only \d can play after 2 more games\. Five must start, or the game is a forfeit loss/);
  assert.equal(suggestedPlan(s)[0], 'study');
  assert.match(gradeWatchHtml(s, { to: 'practice' }), /data-view="practice"/);
  // study hall is the way out: a week of it and the forfeit is no longer in sight
  for (let i = 0; i < 3; i++) E.train(s, 'study');
  s.players.forEach(p => (p.grades = [p.gpa, p.gpa]));
  assert.notEqual(E.gradeWatch(s).level, 'danger');
});

test('the watch never looks past the season’s end, and says nothing during a game or after the season', () => {
  const s = game();
  const starter = s.players.find(p => p.starter);
  starter.gpa = E.GPA_LINE + E.gameGpaCost(s) * 1.5;
  s.week = s.schedule.length - 2; // two games left: he plays both
  assert.equal(E.gradeWatch(s).near.length, 0);
  s.week = 0;
  E.startMatch(s);
  assert.equal(gradeWatchModel(s), null, 'not during a game');
  const over = game();
  over.finished = true;
  assert.equal(E.gradeWatch(over).level, null);
});

test('a short roster’s plate says how many can play, who is out and what to do, on Overview, Prep and Game day', () => {
  const s = game();
  failGrades(s, 4);
  s.players[0].injury = 2;
  const m = gradeWatchModel(s);
  assert.equal(m.tone, 'short');
  assert.equal(m.title, 'Only 3 players can play');
  assert.match(
    m.why,
    /Five must start, or this game is a forfeit loss\. Out: 9 under 2\.0 GPA · 1 injured\./,
  );
  assert.match(m.advice, /Study hall.*Recovery heals.*You have 3 prep days left this week/);
  assert.equal(m.canPrep, true);
  assert.match(gradeWatchHtml(s, { to: 'practice' }), /data-view="practice"/, 'Overview offers Prep');
  const plate = forfeitPlateHtml(s);
  assert.match(plate, /Only 3 players can play/);
  assert.match(plate, /recorded 0–2/);
  assert.match(plate, /You have 3 prep days left/);
  assert.equal(plate.match(/forfeit loss/gi).length, 1, 'said once');
  assert.equal(forfeitPlateHtml(game()), '');
});

test('with no prep day left the three plates say the game can only be forfeited, and none offers Prep', () => {
  // Arrange: four who may play, the week's three days used
  const s = game();
  failGrades(s, 4);
  s.actions = 0;

  // Act
  const m = gradeWatchModel(s),
    overview = gradeWatchHtml(s, { to: 'practice' }),
    prep = gradeWatchHtml(s),
    gameDay = forfeitPlateHtml(s);

  // Assert
  assert.equal(E.nextStep(s).id, 'forfeit');
  assert.equal(m.canPrep, false);
  assert.match(m.advice, /^No prep days are left this week, so this game can only be forfeited\. Next week/);
  for (const [name, plate] of Object.entries({ overview, prep, gameDay })) {
    assert.match(plate, /No prep days are left this week/, name);
    assert.doesNotMatch(
      plate,
      /What to do: play Study hall|prep days? left this week\./,
      `${name}: nothing to play this week`,
    );
    assert.doesNotMatch(plate, /data-view="practice"/, `${name}: no button to Prep`);
  }
  // the weeks-ahead warning does not offer Prep either once the week's days are used
  const ahead = game();
  ahead.players.forEach((p, i) => {
    p.gpa = E.GPA_LINE + 0.2 + (i % 3) * 0.1;
    p.grades = [p.gpa + 0.16, p.gpa];
  });
  assert.match(gradeWatchHtml(ahead, { to: 'practice' }), /data-view="practice"/);
  ahead.actions = 0;
  assert.equal(gradeWatchModel(ahead).tone, 'danger');
  assert.doesNotMatch(gradeWatchHtml(ahead, { to: 'practice' }), /data-view="practice"/);
});

test('the plates format their numbers in the language of the moment, not the one at import', async () => {
  const { setLanguage } = await import('../src/i18n/index.js');
  const s = game();
  failGrades(s, 4);
  await setLanguage('es', { persist: false });
  try {
    assert.match(gradeWatchModel(s).advice, /\+0,25 de GPA/);
  } finally {
    await setLanguage('en', { persist: false });
  }
});

test('the season report counts a forfeited week’s practice, and the forfeit’s roster is counted in one place', () => {
  const s = game();
  E.train(s, 'study');
  failGrades(s, 3);
  E.startMatch(s);
  assert.equal(E.seasonReport(s).sessions, 1);
  assert.equal(E.forfeitRoster(s.results[0].forfeit), s.players.length);
  assert.deepEqual(
    { home: s.log.find(l => l.k === 'forfeit').p.home, away: s.log.find(l => l.k === 'forfeit').p.away },
    E.FORFEIT_SCORE,
  );
});

// ---- GPA decay by the season's length ----

test('on the schedule a level was balanced on, a game and a drill cost what they always did', () => {
  for (const [level, key] of [
    ['rookie', 'c'],
    ['standard', 'jv'],
    ['elite', 'varsity'],
  ]) {
    const s = game(level);
    assert.equal(s.schedule.length, data.levels[key].games.length);
    if (s.schedule.length !== E.GRADES.games[key]) continue; // a refreshed snapshot of another length is scaled
    assert.equal(E.seasonScale(s), 1);
    assert.equal(E.gameGpaCost(s), E.GRADES.game);
    assert.equal(E.planGpa(s, 'shooting'), E.plans.shooting.gpa);
  }
});

test('a longer season costs the same GPA in all: games and drills are scaled, study hall is not', () => {
  for (const games of [12, 13, 15, 18]) {
    // Arrange
    const s = game('rookie', 5, longSeason(data, games));
    assert.equal(s.schedule.length, games, 'the fixture builds exactly this length, longer or shorter');
    const n = s.schedule.length;

    // Assert: a rotation player's season of games, and a season of three shooting drills a week
    const close = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${n} games, ${what}: ${a} vs ${b}`);
    close(E.gameGpaCost(s) * n, E.GRADES.game * E.GRADES.games.c, 'games');
    close(E.planGpa(s, 'shooting') * n, E.plans.shooting.gpa * E.GRADES.games.c, 'drills');
    assert.equal(E.planGpa(s, 'study'), E.plans.study.gpa, 'study hall');
    assert.equal(E.planGpa(s, 'recovery'), 0);
    // the Tutor center still halves a game's cost
    s.upgrades = ['tutor'];
    close(E.gameGpaCost(s) * n, E.UPG.tutor * E.GRADES.games.c, 'games with the tutor');
    // Prep's card shows the season's own figure
    const chip = planEffects(s, 'shooting').find(c => c.k === 'gpa');
    assert.equal(chip.v, Math.round(E.planGpa(s, 'shooting') * 100) / 100);
  }
});

test('a practice builds the same skill over a whole season at any length: its gain is scaled like the GPA it costs', () => {
  const gain = games => {
    const s = game('rookie', 5, longSeason(data, games)),
      p = s.players[0],
      was = p.skill;
    E.train(s, 'shooting');
    return {
      per: p.skill - was,
      n: s.schedule.length,
      chip: planEffects(s, 'shooting').find(c => c.k === 'skill').v,
    };
  };
  const balanced = gain(12);
  if (balanced.n === E.GRADES.games.c)
    assert.equal(balanced.chip, E.plans.shooting.skill, 'unchanged at 12 games');
  for (const games of [13, 15, 16]) {
    const g = gain(games);
    // a session's gain is kept to a tenth of a point on the player, so it is within a tenth of the scaled one
    assert.ok(
      Math.abs(g.per - (balanced.per * balanced.n) / g.n) <= 0.1 + 1e-9,
      `${g.n} games: ${g.per} a session against ${balanced.per} at ${balanced.n}`,
    );
    assert.equal(
      g.chip,
      Math.round(
        E.plans.shooting.skill * E.seasonScale({ ...game('rookie', 5, longSeason(data, games)) }) * 100,
      ) / 100,
    );
  }
});

test('the run’s opponents play the same styles at any schedule length, and the regular season counts from the opener', () => {
  const styles = games => {
    const s = game('rookie', 5, longSeason(data, games));
    return s.schedule.map((_, week) => E.opponentStyle(s, week));
  };
  const balanced = styles(12);
  for (const level of ['rookie', 'standard', 'elite']) {
    const s = game(level);
    if (s.schedule.length !== E.GRADES.games[s.level]) continue;
    s.schedule.forEach((_, week) =>
      assert.equal(E.opponentStyle(s, week), E.STYLES[week % 3], `${level} week ${week}`),
    );
  }
  for (const games of [13, 14, 15, 16]) {
    const got = styles(games),
      cut = got.length - 4;
    assert.deepEqual(got.slice(-4), balanced.slice(-4), `${got.length} games: the run`);
    got
      .slice(0, cut)
      .forEach((style, week) => assert.equal(style, E.STYLES[week % 3], `${got.length} games, week ${week}`));
  }
  const s = game();
  assert.equal(E.opponent(s).style, E.opponentStyle(s));
});

test('train and a played game take the scaled cost from every player they should', () => {
  const s = game('rookie', 5, longSeason(data, 15)),
    scale = E.seasonScale(s),
    was = s.players.map(p => p.gpa);
  E.train(s, 'shooting');
  s.players.forEach((p, i) => assert.ok(Math.abs(was[i] + E.plans.shooting.gpa * scale - p.gpa) < 1e-9));
  const before = s.players.map(p => p.gpa);
  E.startMatch(s);
  playOut(s);
  s.players.forEach((p, i) => {
    const played = s.results[0].line[p.id].min > 0 && p.games > 0 && before[i] !== p.gpa;
    if (played) assert.ok(Math.abs(before[i] - E.gameGpaCost(s) - p.gpa) < 1e-9);
    assert.deepEqual(p.grades, [Math.round(p.gpa * 1000) / 1000], 'the week’s GPA is kept for the watch');
  });
});

test('a season that never studies ends on the same grades at 12 and at 15 games, with no forfeit', () => {
  // the economy test's "mix": recover when tired, a team dinner until chemistry is high, then shooting; never study
  const season = (games, seed) => {
    const s = game('rookie', seed, longSeason(data, games));
    let g = 0,
      low = Infinity;
    while (!s.finished && g++ < 30) {
      if (E.mean(s.players, 'energy') < 70 && s.actions > 0) E.train(s, 'recovery');
      while (s.actions > 0) E.train(s, s.chemistry < 85 ? 'bond' : 'shooting');
      E.autoLineup(s);
      low = Math.min(low, s.players.filter(E.eligible).length);
      E.startMatch(s);
      playOut(s);
    }
    return { s, low };
  };
  for (const games of [12, 15]) {
    let full = 0,
      gpa = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { s, low } = season(games, seed);
      assert.equal(s.results.filter(r => r.forfeit).length, 0, `${games} games, seed ${seed}: no forfeit`);
      assert.ok(low >= E.MIN_PLAYERS, `${games} games, seed ${seed}: ${low} could play at the worst`);
      if (s.week === s.schedule.length) {
        full++;
        gpa += E.mean(s.players, 'gpa');
      }
    }
    assert.ok(full >= 5, `${games} games: ${full} seasons went the distance`);
    const end = gpa / full;
    assert.ok(Math.abs(end - 2.06) < 0.08, `${games} games: the team ends on ${end.toFixed(2)}`);
  }
});
