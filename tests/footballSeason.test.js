// Football's season (src/sports/football/season.js on src/sports/season.js): the fictional roster, the Kangs as an
// engine team, the match adapters of the seam (docs/multisport/season-api.md), whole seeded seasons at every level,
// a save resumed in the middle of a game, and the validators that keep the sports' saves apart.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { YOU } from '../src/league.js';
import * as FB from '../src/sports/football/engine.js';
import { buildLineup, OFFENSE, DEFENSE, ATTRS } from '../src/sports/football/players.js';
import * as F from '../src/sports/football/season.js';
import { sportById, currentSport, setCurrentSport, readSave, importRefusal } from '../src/sports/index.js';
import '../src/sports/register.js';
import * as P from '../src/press.js';
import * as V from '../src/events.js';
import en from '../src/i18n/locales/en.js';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const data = read('./fixtures/football.json'),
  kangs = read('../public/data/kangs.json');
const DIFFICULTIES = ['rookie', 'standard', 'elite'];
const { RULES } = FB;
const season = (difficulty = 'standard', seed = 7) => F.createGame(data, 'Football test', difficulty, seed);
const roundTrip = s => JSON.parse(JSON.stringify(s));
const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) };
};
// A coach who practises sensibly (engine.js demoPrep, without basketball's lineup): recover when tired, study when
// grades slip, otherwise build chemistry and then skill.
function prepare(s) {
  if (E.mean(s.players, 'energy') < 70 && s.actions > 0) E.train(s, 'recovery');
  if (E.mean(s.players, 'gpa') < 2.7 && s.actions > 0) E.train(s, 'study');
  while (s.actions > 0) E.train(s, s.chemistry < 85 ? 'bond' : 'shooting');
}
function playGame(s) {
  F.match.start(s);
  if (!s.match) return null;
  FB.simToEnd(s.match.m);
  return F.match.finish(s);
}
function playSeason(s, each) {
  for (let guard = 0; !s.finished && guard < 60; guard++) {
    prepare(s);
    playGame(s);
    each?.(s);
  }
  return s;
}

test('the roster is fictional, deterministic and deep enough: two elevens, a kicker and reserves', () => {
  for (const difficulty of DIFFICULTIES) {
    const s = season(difficulty, 21),
      level = F.LEVEL[s.level];
    assert.ok(
      s.players.length >= RULES.rosterMin && s.players.length <= RULES.rosterMax,
      `${s.players.length} players`,
    );
    assert.deepEqual(season(difficulty, 21).players, s.players, 'the same seed, the same roster');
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
    for (const pos of RULES.positions.filter(p => p !== 'P'))
      assert.ok(count(pos) >= [...OFFENSE, ...DEFENSE, 'K'].filter(x => x === pos).length, `enough ${pos}`);
    for (const p of s.players) {
      assert.ok(RULES.positions.includes(p.pos) && p.position === p.pos);
      assert.ok(ATTRS.every(key => p.attrs[key] >= 1 && p.attrs[key] <= 99));
      assert.ok(level.years.includes(p.year), p.year);
      assert.match(p.height, /^\d' \d{1,2}"$/);
      assert.ok(Number.isInteger(p.id) && p.skill === p.skill0);
    }
    const mean = E.mean(
      s.players.filter(p => p.starter && !['K', 'P'].includes(p.pos)),
      'skill',
    );
    assert.ok(
      Math.abs(mean - level.rating) < 4,
      `${s.level} starters are rated about ${level.rating} (${mean.toFixed(1)})`,
    );
  }
});

test('the depth chart: eleven on each side of the ball by position, and `starter` says who is in it', () => {
  const s = season('elite', 4),
    { depth } = s,
    byId = id => s.players.find(p => p.id === id);
  assert.deepEqual([depth.off.length, depth.def.length], [RULES.onField, RULES.onField]);
  assert.equal(new Set(depth.off).size, RULES.onField);
  assert.equal(new Set(depth.def).size, RULES.onField);
  depth.off.forEach((id, slot) => assert.equal(byId(id).pos, OFFENSE[slot], `offence slot ${slot}`));
  depth.def.forEach((id, slot) => assert.equal(byId(id).pos, DEFENSE[slot], `defence slot ${slot}`));
  assert.equal(byId(depth.k).pos, 'K');
  const first = new Set([...depth.off, ...depth.def, depth.k, depth.p]);
  for (const p of s.players) assert.equal(p.starter, first.has(p.id), p.name);
  // an injured starter is out of the chart the next time it is drawn
  const qb = byId(depth.off[0]);
  qb.injury = 2;
  assert.ok(!F.depthChart(s).off.includes(qb.id));
});

test('the tryout pool: six fictional prospects at six positions, cheapest first, clear of the roster', () => {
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
    before = F.match.team(s);
  assert.deepEqual([before.name, before.short], [YOU, 'LW']);
  assert.equal(before.players.length, s.players.length);
  assert.doesNotThrow(() =>
    FB.createMatch({ home: before, away: FB.makeOpponent('Juanita', 70, 1), seed: 1 }),
  );
  s.players.forEach((p, i) => assert.equal(before.players[i].ovr, p.skill, `${p.name} starts at his rating`));
  // practice shows on the field
  E.train(s, 'shooting');
  const after = F.match.team(s);
  assert.ok(after.rating > before.rating, `${before.rating} → ${after.rating}`);
  assert.ok(
    after.players.every((p, i) => p.ovr >= before.players[i].ovr && p.energy < before.players[i].energy),
  );
  // gear and chemistry too
  s.gear = { owned: ['courtshoes'], equipped: { [s.players[0].id]: { feet: 'courtshoes' } } };
  assert.equal(F.match.team(s).players[0].ovr, after.players[0].ovr + 2);
  s.chemistry = 100;
  assert.ok(F.match.team(s).players[1].morale > after.players[1].morale);
  // who may not play does not dress
  s.players[3].gpa = 1.2;
  s.players[4].injury = 1;
  const dressed = F.match.team(s).players.map(p => p.id);
  assert.ok(!dressed.includes(s.players[3].id) && !dressed.includes(s.players[4].id));
  assert.equal(dressed.length, s.players.length - 2);
});

test('match.start and match.finish: the seam’s s.match and s.lastGame', () => {
  const s = season('elite', 6),
    g = s.schedule[0];
  assert.equal(F.match.start(s), undefined);
  const { m } = s.match;
  assert.deepEqual(Object.keys(s.match).sort(), ['game', 'home', 'kangs', 'm', 'opp', 'rating']);
  assert.deepEqual([s.match.game, s.match.opp], [0, g.opponent]);
  assert.equal(g.home, false, 'the varsity opens away');
  assert.deepEqual([s.match.home, s.match.kangs], [false, 'away']);
  assert.equal(m.teams.away.name, YOU);
  assert.equal(m.teams.home.name, g.opponent);
  assert.equal(m.teams.home.rating, s.match.rating);
  assert.deepEqual(
    { ...m.tactics.away, call: null },
    { ...F.STANDING_PLAN, call: null },
    'the standing plan',
  );
  assert.equal(m.seedStart, s.seed);
  assert.throws(() => F.match.start(s), /Finish the current game first/);
  assert.throws(() => F.match.finish(s), /not over/);
  assert.ok(F.validSave(s), 'a save with a game on is valid');
  const events = FB.simToEnd(m),
    last = F.match.finish(s),
    final = FB.result(m);
  assert.equal(s.lastGame, last);
  assert.equal(s.match, null);
  assert.deepEqual(last.score, { us: final.away, them: final.home });
  assert.deepEqual([last.kangs, last.opp, last.week, last.home], ['away', g.opponent, 0, false]);
  assert.equal(last.won, final.winner === 'away');
  assert.deepEqual(last.final, final, 'the engine’s result: team and player stats, key moments');
  assert.equal(last.wp.length, events.length, 'a win probability after every event');
  assert.ok(
    last.wp.every((x, i) => Math.abs(x.wp - (1 - events[i].wp)) < 1e-9),
    'told from the Kangs’ side',
  );
  assert.equal(last.wp.at(-1).wp, last.won ? 1 : 0);
  for (const side of ['home', 'away'])
    assert.equal(
      last.drives.filter(d => d.side === side).reduce((sum, d) => sum + d.pts, 0) +
        events
          .filter(e => e.scored?.side === side && !last.drives.some(d => d.n === e.drive && d.side === side))
          .reduce((sum, e) => sum + e.scored.pts, 0),
      final[side],
      `${side}: the drives’ points are the score`,
    );
  // the result is told from the Kangs' side, as basketball's is
  const r = s.results[0];
  assert.deepEqual([r.home, r.away, r.won, r.kangs], [final.away, final.home, last.won, 'away']);
  assert.deepEqual(r.stats.home, final.stats.team.away);
  assert.deepEqual([s.wins + s.losses, s.week], [1, 1]);
  assert.ok(r.keyMoments.length > 0 && r.keyMoments.every(e => e.text.key.startsWith('football.')));
  assert.ok(F.validSave(s));
});

test('a game’s box score goes into the players’ season: games, points and totals', () => {
  const s = season('standard', 3);
  F.match.start(s);
  const { m, kangs } = s.match;
  FB.simToEnd(m);
  const lines = Object.entries(FB.result(m).stats.players).filter(([, line]) => line.side === kangs);
  F.match.finish(s);
  assert.ok(lines.length > 8);
  let points = 0;
  for (const [id, line] of lines) {
    const p = s.players.find(x => x.id === +id);
    assert.equal(p.games, 1, `${p.name} played`);
    for (const key of F.STAT_KEYS) assert.equal(p.stats[key] ?? 0, line[key] ?? 0, `${p.name} ${key}`);
    points += p.points;
  }
  const r = s.results[0];
  assert.ok(
    points <= r.home && r.home - points <= 2 * 8,
    `the scorers’ points (${points}) are the team’s (${r.home}), less any safeties`,
  );
  assert.ok(s.players.filter(p => p.games === 1).length >= 2 * RULES.onField, 'both elevens played');
  assert.ok(
    s.players.some(p => p.games === 0),
    'someone stayed on the bench',
  );
  assert.equal(
    r.pog.id,
    +lines.map(([id]) => id).find(id => +id === r.pog.id),
    'the player of the game played',
  );
  assert.equal(E.seasonReport(s).awards.find(a => a.key === 'pog').id, r.pog.id);
});

// On the fixture's schedules the first seed of each pair wins the title and the second loses in the playoffs.
const SEASONS = { rookie: [4, 5], standard: [8, 4], elite: [8, 9] };
for (const difficulty of DIFFICULTIES)
  for (const [seed, champion] of [
    [SEASONS[difficulty][0], true],
    [SEASONS[difficulty][1], false],
  ])
    test(`a whole seeded season at ${difficulty}, ${champion ? 'to the title' : 'out in the playoffs'}: the same every time, valid at every step`, () => {
      const trail = [],
        s = playSeason(season(difficulty, seed), now => {
          assert.ok(F.validSave(now), `week ${now.week}: the save is valid`);
          assert.ok(F.validSave(roundTrip(now)), `week ${now.week}: and still valid from storage`);
          trail.push(`${now.wins}-${now.losses}`);
        });
      assert.deepEqual(playSeason(season(difficulty, seed)), s, 'the same seed plays the same season');
      assert.notDeepEqual(
        playSeason(season(difficulty, seed + 100)).results.map(r => [r.home, r.away]),
        s.results.map(r => [r.home, r.away]),
      );
      const P = E.seasonPlan(s);
      assert.ok(s.finished);
      assert.deepEqual([s.results.length, s.week], [trail.length, trail.length]);
      assert.equal(s.wins + s.losses, s.results.length);
      assert.equal(s.ties, 0, 'a football game is never left tied');
      assert.ok(s.results.length > P.cut, `${trail.join(' ')}: this season reaches the playoffs`);
      assert.equal(s.champion, champion, trail.join(' '));
      const bracket = F.bracket(s),
        card = F.reportCard(s),
        statuses = bracket.rounds.map(r => r.status);
      assert.equal(bracket.gate, 'qualified');
      if (champion) {
        assert.deepEqual(statuses, ['won', 'won', 'won', 'won']);
        assert.equal(s.results.length, s.schedule.length);
        assert.ok(
          s.log.some(l => l.k === 'champions'),
          'the log says so',
        );
      } else {
        const lost = statuses.indexOf('lost');
        assert.equal(lost, s.results.length - P.cut - 1, 'the last game played is the one lost');
        assert.ok(
          statuses.slice(0, lost).every(x => x === 'won') && statuses.slice(lost + 1).every(x => x === 'out'),
        );
        assert.equal(card.eliminated, lost < 3);
      }
      assert.deepEqual(card.record, [s.wins, s.losses]);
      assert.equal(card.games, s.results.length);
      assert.ok(
        card.ppg > 5 && card.ppg < 60 && card.oppg > 2 && card.oppg < 60,
        `${card.ppg}–${card.oppg} a game`,
      );
      assert.ok(/^[A-F][+-]?$/.test(card.grade.letter));
      assert.ok(card.awards.some(a => a.key === 'mvp'));
      const you = s.standings[YOU],
        rows = Object.values(s.standings),
        total = key => rows.reduce((sum, row) => sum + row[key], 0);
      assert.deepEqual([you.w, you.l], [s.wins, s.losses], 'the standings hold the Kangs’ record');
      assert.equal(total('w'), total('l'));
      assert.equal(
        total('w'),
        s.results.length * Math.floor(rows.length / 2),
        'the league played every week',
      );
      assert.ok(s.tokens > 1000 && s.fans >= E.FANS.floor);
      assert.ok(E.mean(s.players, 'skill') > E.mean(s.players, 'skill0') + 5, 'practice built the roster');
      assert.throws(() => F.match.start(s), /season is complete/);
      const size = JSON.stringify(s).length;
      assert.ok(size < 400_000, `the finished save is ${Math.round(size / 1024)} KB`);
    });

test('every level can win the title and can miss the playoffs: 40 seeded seasons each', () => {
  const rates = {};
  for (const difficulty of DIFFICULTIES) {
    let champions = 0,
      qualified = 0;
    const N = 40;
    for (let seed = 1; seed <= N; seed++) {
      const s = playSeason(season(difficulty, seed));
      assert.ok(F.validSave(s), `${difficulty} seed ${seed}`);
      champions += s.champion;
      qualified += s.results.length > E.seasonPlan(s).cut;
    }
    rates[difficulty] = { champions, qualified };
    assert.ok(champions >= 2 && champions <= N - 2, `${difficulty}: ${champions} titles in ${N}`);
    assert.ok(qualified >= N / 4 && qualified < N, `${difficulty}: ${qualified} playoff seasons in ${N}`);
  }
  // measured here: rookie 4 titles and 27 playoff seasons of 40, standard 9 and 28, elite 8 and 24
  assert.ok(
    rates.rookie.qualified >= rates.elite.qualified,
    'the C Team reaches the playoffs at least as often as the Varsity',
  );
});

test('a save written in the middle of a game resumes exactly', () => {
  for (const [difficulty, snaps] of [
    ['standard', 1],
    ['elite', 60],
    ['rookie', 140],
  ]) {
    const live = season(difficulty, 31);
    prepare(live);
    F.match.start(live);
    for (let i = 0; i < snaps && !FB.isOver(live.match.m); i++) FB.step(live.match.m);
    const text = JSON.stringify(live),
      stored = JSON.parse(text);
    assert.deepEqual(stored, live, 'nothing in the save is lost in JSON');
    assert.ok(F.validSave(stored), `valid after ${snaps} events`);
    assert.deepEqual(
      FB.simToEnd(stored.match.m),
      FB.simToEnd(live.match.m),
      'the same events to the final whistle',
    );
    assert.deepEqual(F.match.finish(stored), F.match.finish(live));
    assert.deepEqual(stored, live, 'and the same season after it');
    assert.equal(JSON.stringify(playSeason(stored)), JSON.stringify(playSeason(live)), 'to the season’s end');
  }
});

test('a season file exported in the middle of a game keeps the live match whole, and plays on the same', () => {
  const live = season('elite', 31);
  F.match.start(live);
  for (let i = 0; i < 60 && !FB.isOver(live.match.m); i++) FB.step(live.match.m);
  assert.ok(live.match.m.events.length > E.EXPORT_EVENTS);
  const exported = JSON.parse(E.exportJson(live));
  assert.ok(F.validSave(exported));
  assert.deepEqual(exported.match.m.events, live.match.m.events, 'every event of the game on');
  FB.simToEnd(exported.match.m);
  FB.simToEnd(live.match.m);
  assert.deepEqual(F.match.finish(exported), F.match.finish(live), 'the same drives and win probability');
  const done = JSON.parse(E.exportJson(live));
  assert.ok(F.validSave(done), 'and a finished season exports as before');
});

test('the press room and the inbox work on a football season, and leave it a valid save', () => {
  for (const difficulty of DIFFICULTIES) {
    const s = season(difficulty, 14);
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
        assert.throws(() => F.match.start(s), /inbox/);
        const option = V.previewOptions(s).findIndex(o => o.available !== false);
        V.resolveEvent(s, Math.max(0, option));
        events++;
      }
      assert.ok(F.validSave(roundTrip(s)), `${difficulty} week ${s.week}`);
    }
    assert.ok(asked >= 3, `${difficulty}: ${asked} press questions answered`);
    assert.ok(events >= 1 && s.eventLog.length === events, `${difficulty}: ${events} inbox events`);
  }
});

// 'bench' (a player who has not played) reads a sport's games, not the shared minutes football keeps at 0 (events.js
// sitsOut), and 'shots' (a scorer's complaint) is basketball's alone.
test('basketball’s playing-time inbox events never misname football players: nobody who played “has not played”, nobody wants shots', () => {
  const s = season('standard', 3);
  for (let i = 0; i < 3; i++) playGame(s);
  for (const p of s.players) p.morale = 60;
  assert.ok(
    s.players.some(p => p.starter && p.games > 0),
    'starters have played (the shared minutes stay 0 in football)',
  );
  const event = id => V.EVENTS.find(e => e.id === id);
  assert.equal(event('shots').when(s), false, 'shots is basketball’s');
  for (const p of s.players) p.games = Math.max(p.games ?? 0, 1);
  assert.equal(event('bench').when(s), false, 'everyone has played a game: nobody “has not played”');
  const idle = s.players.find(p => !p.starter);
  idle.games = 0;
  assert.equal(event('bench').when(s), true, 'a bench player with no game has not played');
  assert.equal(event('bench').params(s, 7).pid, idle.id, 'and he is the one named');
  const b = E.createGame(kangs, 'Coach', 'standard', 5);
  for (const p of b.players) Object.assign(p, { morale: 60, minutes: 0, starter: true });
  for (const id of ['bench', 'shots']) assert.equal(event(id).when(b), true, `basketball still has ${id}`);
});

test('a walk-on the shared layer adds gets a position and attributes at the next kickoff', () => {
  const s = season('standard', 5);
  while (s.players.length > 13) E.release(s, s.players[0].id); // starters too: the depth chart is redrawn at kickoff
  assert.ok(F.validSave(roundTrip(s)), 'releasing a starter leaves a valid save');
  const walkOn = E.addWalkOn(s, 'Riley Example', 66);
  assert.ok(F.validSave(roundTrip(s)), 'the save is valid with him as he was added');
  assert.equal(F.match.team(s).players.length, 13, 'he does not dress before he has a position');
  F.match.start(s);
  assert.ok(RULES.positions.includes(walkOn.pos) && walkOn.position === walkOn.pos);
  assert.ok(ATTRS.every(key => walkOn.attrs[key] >= 1 && walkOn.attrs[key] <= 66));
  assert.ok(
    s.match.m.teams[s.match.kangs].players.some(p => p.id === walkOn.id),
    'and plays',
  );
  FB.simToEnd(s.match.m);
  F.match.finish(s);
  assert.ok(F.validSave(roundTrip(s)));
});

test('the roster actions keep football’s limits: tryouts and walk-ons up to 40, releases down to eleven', () => {
  const s = season('standard', 5),
    b = E.createGame(kangs, 'Coach', 'standard', 5);
  assert.deepEqual([E.rosterMax(s), E.rosterMin(s)], [RULES.rosterMax, RULES.onField]);
  assert.deepEqual(
    [E.rosterMax(b), E.rosterMin(b)],
    [E.ROSTER_MAX, E.MIN_PLAYERS],
    'basketball’s are its own',
  );
  const size = s.players.length,
    signed = s.pool[0];
  assert.ok(size > E.ROSTER_MAX, `a football roster (${size}) is over basketball’s cap`);
  E.recruit(s, signed.id);
  assert.equal(s.players.length, size + 1, 'a tryout prospect signs');
  E.addWalkOn(s, 'Riley Example', 66);
  assert.equal(s.players.length, size + 2, 'and a walk-on joins');
  assert.ok(F.validSave(roundTrip(s)));
  F.match.start(s);
  assert.ok(
    s.match.m.teams[s.match.kangs].players.some(p => p.id === signed.id),
    'the prospect plays',
  );
  const full = season('standard', 6);
  while (full.players.length < RULES.rosterMax) E.addWalkOn(full, `Walk On ${full.players.length}`, 60);
  assert.throws(() => E.addWalkOn(full, 'One More', 60), /Roster full/);
  full.tokens = 10000;
  assert.throws(() => E.recruit(full, full.pool[0].id), /Roster full/);
  assert.ok(F.validSave(roundTrip(full)), 'a roster of 40 is a valid save');
  const few = season('standard', 7);
  while (few.players.length > RULES.onField) E.release(few, few.players.at(-1).id);
  assert.throws(() => E.release(few, few.players[0].id), { message: 'Keep at least eleven players.' });
  assert.equal(typeof en.errors['Keep at least eleven players.'], 'string');
  assert.throws(() => E.release({ ...b, players: b.players.slice(0, 5) }, b.players[0].id), {
    message: 'Keep at least five players.',
  });
  // the inbox offers a walk-on again: the roster is under football's cap
  const roll = season('standard', 8);
  roll.tokens = 1000;
  assert.ok(V.EVENTS.find(e => e.id === 'walkon').when(roll), 'a walk-on can be offered');
});

test('a short roster forfeits at kickoff: 0–1, no match, and the results dialog is told', () => {
  const s = season('rookie', 5);
  for (const p of s.players.slice(RULES.onField - 1)) p.injury = 3;
  assert.equal(F.match.team(s).rating, null);
  assert.equal(F.depthChart(s), null);
  const result = F.match.start(s);
  assert.deepEqual([result.home, result.away, result.won], [0, 1, false]);
  assert.equal(s.match, null);
  assert.deepEqual(s.lastGame, { week: 0, opp: s.schedule[0].opponent, forfeit: result.forfeit, won: false });
  assert.deepEqual([s.losses, s.week], [1, 1]);
  assert.ok(F.validSave(roundTrip(s)));
});

test('a one-game energy edge that tires the team under eleven forfeits at kickoff instead of throwing', () => {
  const s = season('standard', 5);
  for (const p of s.players) p.energy = 16; // every player just over the line (engine.js eligible: 15)
  E.addMods(s, { energy: -3 }); // a press answer's cost, applied at kickoff
  assert.equal(F.match.team(s).players.length, s.players.length, 'everyone may play before kickoff');
  const result = F.match.start(s);
  assert.ok(result?.forfeit, 'a forfeit, not a throw');
  assert.deepEqual([result.home, result.away, result.won], [0, 1, false]);
  assert.equal(result.forfeit.eligible, 0);
  assert.equal(s.match, null);
  assert.deepEqual(s.lastGame, { week: 0, opp: s.schedule[0].opponent, forfeit: result.forfeit, won: false });
  assert.deepEqual([s.losses, s.week, s.nextMods], [1, 1, null]);
  assert.equal(s.log[0].k, 'forfeit');
  assert.ok(!s.log.some(l => l.k === 'kickoff'), 'no kickoff was logged');
  assert.ok(F.validSave(roundTrip(s)));
});

test('the sports’ saves never load as each other', () => {
  const football = season('standard', 5),
    basketball = E.createGame(kangs, 'Coach', 'standard', 5);
  assert.ok(F.validSave(football));
  assert.ok(E.validSave(basketball));
  assert.equal(F.validSave(basketball), false, 'football refuses a basketball save');
  assert.equal(E.validSave(football), false, 'basketball refuses a football save');
  assert.equal(
    F.validSave({ ...basketball, sport: 'football' }),
    false,
    'a basketball save relabelled is still refused',
  );
  assert.equal(F.validSave({ ...football, sport: 'soccer' }), false);
  const { sport, ...unlabelled } = football;
  assert.equal(sport, 'football');
  assert.equal(F.validSave(unlabelled), false);
  assert.equal(E.validSave(unlabelled), false, 'and a football save without its label is no basketball save');
});

test('a damaged football save is refused, never thrown on', () => {
  const live = season('standard', 5);
  F.match.start(live);
  for (let i = 0; i < 30; i++) FB.step(live.match.m);
  const played = playSeason(season('standard', 5));
  const breaks = [
    s => (s.version = 3),
    s => (s.week = 2),
    s => (s.players[0].pos = 'PG'),
    s => (s.players[0].attrs.speed = 'fast'),
    s => delete s.players[1].attrs.kicking,
    s => (s.players[2].id = s.players[3].id),
    s => (s.players[0].stats = { hacked: 1 }),
    s => (s.players = []),
    s => (s.tactics.offense = 'toString'),
    s => (s.tactics = null),
    s => (s.depth = { off: [], def: [], k: 0, p: 0, kr: 0 }),
    s => (s.schedule[0].date = '<b>'),
    s => (s.schedule = s.schedule.slice(0, 3)),
    s => (s.standings[YOU].w = -1),
    s => (s.tokens = Infinity),
    s => (s.log = [{ week: 1, text: 5 }]),
    s => (s.nextMods = { offense: 400 }),
    s => (s.match.m.teams.home.players[0].attrs.speed = null),
    s => (s.match.m.lineup.away.off[0] = 99),
    s => (s.match.m.tactics.home.defense = 'constructor'),
    s => (s.match.m.phase = 'halftime'),
    s => (s.match.m.ball = { side: 'north' }),
    s => (s.match.m.sport = 'soccer'),
    s => (s.match.game = 4),
    s => (s.match.m = null),
    s => (s.lastGame = 'won'),
  ];
  for (const change of breaks) {
    const s = roundTrip(live);
    change(s);
    assert.equal(F.validSave(s), false, String(change));
  }
  for (const change of [
    s => (s.results[0].home = -1),
    s => (s.results[1].stats = null),
    s => (s.lastGame.wp = [{ wp: 2 }]),
  ]) {
    const s = roundTrip(played);
    change(s);
    assert.equal(F.validSave(s), false, String(change));
  }
  for (const junk of [null, undefined, 4, 'football', [], {}, { sport: 'football' }])
    assert.equal(F.validSave(junk), false);
});

// Game day draws every event of the live game on the field by its side (field2d/football.js reads the team of it): an
// event whose side is not a team's would throw on every draw, so the save is refused as it loads. A quarter's start or
// end is the one event of no side.
test('a live game whose events name no team are refused; a period’s event has none', () => {
  const live = season('standard', 5);
  F.match.start(live);
  for (let i = 0; i < 30; i++) FB.step(live.match.m);
  assert.equal(F.validSave(roundTrip(live)), true);
  const play = live.match.m.events.findIndex(e => e.kind !== 'period');
  for (const side of ['x', null, undefined, 'constructor']) {
    const s = roundTrip(live);
    s.match.m.events[play].side = side;
    assert.equal(F.validSave(s), false, `a play of side ${side}`);
  }
  const s = roundTrip(live);
  s.match.m.events.forEach(e => (e.side = 'x'));
  assert.equal(F.validSave(s), false, 'every event of a side that is no team');
  const ended = season('standard', 6);
  F.match.start(ended);
  while (!ended.match.m.events.some(e => e.kind === 'period')) FB.step(ended.match.m);
  assert.equal(F.validSave(roundTrip(ended)), true, 'a period’s event of no side is whole');
});

test('registered: football is a ready sport with its season layer, its own key and data file', () => {
  const entry = sportById('football');
  assert.equal(entry.ready, true);
  assert.deepEqual([entry.saveKey, entry.dataUrl], ['kangs-football-season-v1', 'data/football.json']);
  assert.equal(entry.createGame, F.createGame);
  assert.equal(entry.validSave, F.validSave);
  assert.deepEqual(Object.keys(entry.match).sort(), ['finish', 'start', 'team']);
  assert.deepEqual(entry.positions, RULES.positions);
  assert.deepEqual(entry.stats.player, F.STAT_KEYS);
  assert.equal(sportById('basketball').createGame, E.createGame, 'basketball is as it was');
  assert.equal(sportById('soccer').ready, true, 'soccer is registered beside it');
  const st = memory();
  assert.equal(currentSport(st), 'basketball', 'nothing remembered: basketball');
  setCurrentSport('football', st);
  assert.equal(currentSport(st), 'football');
  const s = entry.createGame(data, 'Coach', 'elite', 9),
    b = E.createGame(kangs, 'Coach', 'elite', 9);
  st.setItem(entry.saveKey, JSON.stringify(s));
  st.setItem(sportById('basketball').saveKey, JSON.stringify(b));
  assert.deepEqual(readSave(st, 'football'), s);
  assert.deepEqual(readSave(st, 'basketball'), roundTrip(b));
  st.setItem(entry.saveKey, JSON.stringify(b));
  assert.equal(readSave(st, 'football'), null, 'a basketball season under football’s key is not loaded');
  assert.deepEqual(importRefusal(s, 'basketball'), { sport: 'football' });
  assert.deepEqual(importRefusal(b, 'football'), { sport: 'basketball' });
  assert.equal(importRefusal(s, 'football'), null);
});

test('the real published data file makes a season at every level too', () => {
  const published = read('../public/data/football.json');
  for (const difficulty of DIFFICULTIES) {
    const s = F.createGame(published, 'Coach', difficulty, 3);
    assert.ok(F.validSave(s), difficulty);
    assert.equal(s.schedule.length, published.levels[s.level].games.length + 4);
    playGame(s);
    assert.ok(F.validSave(s) && s.week === 1);
  }
});
