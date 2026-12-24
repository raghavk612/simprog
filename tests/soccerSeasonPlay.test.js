// Soccer seasons played the way coaches do (src/sports/soccer/season.js on src/sports/season.js): what must hold at
// every week of every season, whatever the coach does, over seeded seasons. Nothing here pins one season's results.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { YOU, leagueHistory } from '../src/league.js';
import * as P from '../src/press.js';
import * as V from '../src/events.js';
import { ROUND_IDS } from '../src/sports/season.js';
import * as SC from '../src/sports/soccer/engine.js';
import * as K from '../src/sports/soccer/season.js';

const data = JSON.parse(fs.readFileSync(new URL('./fixtures/soccer.json', import.meta.url), 'utf8'));
const DIFFICULTIES = ['rookie', 'standard', 'elite'];
const season = (difficulty = 'standard', seed = 7) => K.createGame(data, 'Soccer play', difficulty, seed);
const roundTrip = s => JSON.parse(JSON.stringify(s));
const pick = (list, dice) => list[Math.floor(E.random(dice) * list.length)];
const total = (rows, key) => rows.reduce((sum, row) => sum + (row[key] || 0), 0);

/* What any coach may press between matches, right or wrong: a refusal is a message, never a change. */
const ACTIONS = [
  (s, d) => E.train(s, pick(['shooting', 'defense', 'recovery', 'study', 'bond'], d)),
  (s, d) => E.train(s, pick(['shooting', 'recovery', 'study'], d), pick(s.players, d).id),
  (s, d) => E.talk(s, pick(['listen', 'fundraise', 'academics'], d)),
  s => E.scout(s),
  (s, d) => E.hire(s, pick(E.staff, d).key),
  (s, d) => E.buyUpgrade(s, pick(E.UPGRADES, d).key),
  (s, d) => E.buyGear(s, pick(E.GEAR, d).key, pick(s.players, d).id),
  (s, d) => E.unequipGear(s, pick(s.players, d).id, pick(E.GEAR_SLOTS, d)),
  (s, d) => E.setCaptain(s, pick(s.players, d).id),
  (s, d) => E.recruit(s, pick([...s.pool, { id: -1 }], d).id),
  (s, d) => E.scoutProspect(s, pick([...s.pool, { id: -1 }], d).id),
  (s, d) => E.release(s, pick(s.players, d).id),
  s => E.endBreak(s),
  (s, d) => (s.tactics = { ...s.tactics, formation: pick(Object.keys(SC.TACTICS.formation), d) }),
];
/* The coaches: what each does before a match (`d`: his own dice), and after one with the press and the inbox. */
const sensible = s => {
  if (E.mean(s.players, 'energy') < 70 && s.actions > 0) E.train(s, 'recovery');
  if (E.mean(s.players, 'gpa') < 2.7 && s.actions > 0) E.train(s, 'study');
  while (s.actions > 0) E.train(s, s.chemistry < 85 ? 'bond' : 'shooting');
};
const COACHES = {
  idle: { before() {}, press: null },
  sensible: { before: sensible, press: 'answers' },
  spender: {
    before(s, d) {
      for (let i = 0; i < 12; i++) attempt(ACTIONS[4 + Math.floor(E.random(d) * 3)], s, d);
      sensible(s);
    },
    press: 'skips',
  },
  // wears the squad out, lets its grades go and gives players away
  reckless: {
    before(s, d) {
      attempt(ACTIONS[11], s, d);
      while (s.actions > 0) E.train(s, 'shooting');
    },
    press: null,
  },
  anything: {
    before(s, d) {
      for (let i = Math.floor(E.random(d) * 14); i > 0; i--) attempt(pick(ACTIONS, d), s, d);
    },
    press: 'answers',
  },
};
function attempt(action, s, d) {
  const before = JSON.stringify(s);
  try {
    action(s, d);
  } catch (e) {
    assert.equal(e.constructor, Error, e.stack);
    assert.equal(JSON.stringify(s), before, `refused ("${e.message}"), so nothing changed`);
  }
}

/* Everything a save says about its season agrees with its results. */
function agrees(s, where) {
  const { cut, need } = E.seasonPlan(s),
    rows = Object.values(s.standings),
    you = s.standings[YOU],
    drawn = s.results.filter(r => r.tied);
  JSON.stringify(s, (key, v) => {
    assert.ok(typeof v !== 'number' || Number.isFinite(v), `${where}: ${key} is ${v}`);
    return v;
  });
  assert.equal(total(rows, 'w'), total(rows, 'l'), `${where}: a win is somebody’s defeat`);
  assert.equal(total(rows, 't'), 2 * drawn.length, `${where}: a draw is both schools’`);
  assert.deepEqual([you.w, you.l, you.t ?? 0], [s.wins, s.losses, s.ties], `${where}: the table`);
  assert.equal(s.wins, s.results.filter(r => r.won).length, `${where}: wins`);
  assert.equal(s.ties, drawn.length, `${where}: draws`);
  assert.equal(s.wins + s.losses + s.ties, s.week, `${where}: a result a week`);
  assert.ok(leagueHistory(s)?.before !== undefined, `${where}: the league can be told again`);
  for (const [week, r] of s.results.entries()) {
    const at = `${where}: week ${week}`;
    assert.equal(r.week, week, at);
    assert.equal(r.opponent, s.schedule[week].opponent, at);
    if (r.forfeit) {
      assert.deepEqual([r.home, r.away, r.won, !!r.tied], [0, 1, false, false], at);
      continue;
    }
    assert.equal(!!r.tied, r.home === r.away && !r.shootout, `${at}: a level match is a draw`);
    assert.equal(
      r.won,
      r.shootout ? r.shootout.us > r.shootout.them : r.home > r.away,
      `${at}: ${r.home}–${r.away}`,
    );
    if (r.shootout) assert.equal(r.home, r.away, `${at}: kicks follow a level match`);
    if (week >= cut) assert.ok(!r.tied, `${at}: a playoff has a winner`);
    else assert.ok(!r.shootout && !r.overtime, `${at}: a league match ends at 80 minutes`);
    assert.equal(
      Object.values(r.box).reduce((a, b) => a + b, 0),
      r.home,
      `${at}: the scorers’ goals are the score`,
    );
    assert.deepEqual([r.stats.home.goals, r.stats.away.goals], [r.home, r.away], at);
  }
  for (const p of s.players) {
    assert.ok(
      [p.energy, p.morale, p.skill].every(v => v >= 0 && v <= 100) && p.gpa >= 0 && p.gpa <= 4,
      where,
    );
    assert.ok(p.injury >= 0 && p.games <= s.week && p.points === (p.stats.goals ?? 0), `${where}: ${p.name}`);
  }
  assert.ok(s.tokens >= 0 && s.fans >= E.FANS.floor && s.players.length >= E.rosterMin(s), where);
  // the bracket: four rounds in order against the schedule's last four, and a run that stops at its first defeat
  const { gate, rounds } = K.bracket(s),
    run = s.results.slice(cut),
    won = s.results.slice(0, cut).filter(r => r.won).length;
  assert.deepEqual(
    rounds.map(r => [r.id, r.opponent]),
    ROUND_IDS.map((id, i) => [id, s.schedule[cut + i].opponent]),
    where,
  );
  if (won >= need) assert.equal(gate, 'qualified', where);
  assert.ok(!run.length || won >= need, `${where}: no playoff without the wins for it`);
  assert.ok(
    run.slice(0, -1).every(r => r.won),
    `${where}: a defeat ends the run`,
  );
  const over = (s.week >= cut && won < need) || (run.length && !run.at(-1).won) || run.length === 4;
  assert.equal(s.finished, !!over, `${where}: over when it is over`);
  assert.equal(s.champion, run.length === 4 && run.at(-1).won, `${where}: champions win the final`);
}
/* The save as the store writes and reads it: accepted, and the same. */
function reload(s, where) {
  const stored = roundTrip(s);
  assert.ok(K.validSave(stored), `${where}: the save is refused`);
  assert.deepEqual(stored, roundTrip(stored));
  return stored;
}

test('a one-game energy cost that leaves a starter unable to play: the saved eleven is the one on the pitch', () => {
  const s = season(),
    tired = s.players.find(p => p.starter && p.pos === 'ST');
  tired.energy = 16; // one over the line (engine.js eligible: 15)
  E.addMods(s, { energy: -3 }); // a press answer's cost, applied at kickoff
  K.match.start(s);
  const { m, kangs } = s.match,
    team = m.teams[kangs].players,
    eleven = m.lineup[kangs].slots.map(i => team[i].id);
  assert.ok(!team.some(p => p.id === tired.id), 'he does not dress');
  assert.deepEqual(s.depth.slots, eleven);
  assert.deepEqual(
    s.players.filter(p => p.starter).map(p => p.id),
    [...eleven].sort((a, b) => a - b),
    '`starter` says who started',
  );
  assert.ok(K.validSave(s));
});

for (const [n, difficulty] of DIFFICULTIES.entries())
  test(`every coach’s season at ${difficulty} adds up, ends, and plays on from its save at any moment`, () => {
    for (const [i, [who, coach]] of Object.entries(COACHES).entries()) {
      const seed = 31 + 10 * n + i;
      const d = { seed: seed * 7919 };
      let s = season(difficulty, seed),
        weeks = 0;
      while (!s.finished) {
        const where = `${who} ${seed} week ${s.week}`;
        assert.ok(++weeks <= s.schedule.length, `${where}: the season ends`);
        coach.before(s, d);
        s = reload(s, where);
        K.match.start(s);
        if (s.match) {
          // put down in the middle of the match, picked up from the save, and played out beside the one left open
          const stop = 1 + Math.floor(E.random(d) * 150);
          SC.simTo(s.match.m, m => m.events.length >= stop);
          const resumed = reload(s, `${where}, event ${stop}`);
          for (const x of [s, resumed]) {
            SC.simToEnd(x.match.m);
            K.match.finish(x);
          }
          assert.deepEqual(roundTrip(resumed), roundTrip(s), `${where}: the reloaded match ends the same`);
        }
        agrees(s, where);
        if (s.finished) break;
        if (coach.press && P.startPress(s, 2)) {
          if (coach.press === 'skips') P.skipPress(s);
          else P.previewPress(s).forEach((q, i) => P.answerPress(s, i, pick(q.answers, d).id));
        }
        if (V.rollEvent(s)) {
          assert.throws(() => K.match.start(roundTrip(s)), /inbox/);
          const open = V.previewOptions(reload(s, `${where}, inbox`)).flatMap((o, i) =>
            o.available ? [i] : [],
          );
          V.resolveEvent(s, pick(open, d));
        }
        s = reload(s, `${where}, after`);
      }
      assert.throws(() => K.match.start(s), /season is complete/);
      const next = season(difficulty, seed + 1);
      assert.deepEqual(
        [next.week, next.finished, next.results.length],
        [0, false, 0],
        'and a new one starts',
      );
    }
  });

test('beaten in each round, and champions: the season ends there, and the bracket says so', () => {
  const seen = new Map();
  for (let seed = 1; seed <= 300 && seen.size < 5; seed++) {
    const s = season('rookie', seed);
    for (const p of s.players) p.skill = 90; // a squad that reaches the playoffs
    while (!s.finished) {
      sensible(s);
      K.match.start(s);
      SC.simToEnd(s.match.m);
      K.match.finish(s);
    }
    const { cut } = E.seasonPlan(s),
      played = s.results.length - cut;
    if (!played || seen.has(s.champion ? 'title' : played)) continue;
    seen.set(s.champion ? 'title' : played, seed);
    agrees(s, `seed ${seed}`);
    reload(s, `seed ${seed}`);
    assert.deepEqual(
      K.bracket(s).rounds.map(r => r.status),
      ROUND_IDS.map((_, i) => (i > played - 1 ? 'out' : i === played - 1 && !s.champion ? 'lost' : 'won')),
    );
    const card = K.reportCard(s);
    assert.deepEqual([card.champion, card.record, card.ties], [s.champion, [s.wins, s.losses], s.ties]);
  }
  assert.deepEqual([...seen.keys()].sort(), [1, 2, 3, 4, 'title'], 'every way a run can end was played');
});

test('a side of seven that plays rough is short for a while, and its save is valid at every event', () => {
  let short = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const s = season('elite', seed);
    for (const p of s.players.slice(7)) p.injury = 3;
    K.match.start(s);
    const { m, kangs } = s.match;
    SC.setTactic(m, kangs, 'tweaks.hardTackling.on');
    while (!SC.isOver(m)) {
      const e = SC.step(m);
      short += m.lineup[kangs].slots.filter(i => i !== null).length < 7;
      assert.ok(K.validSave(s), `seed ${seed}: refused after event ${e.n} (${e.kind})`);
    }
    K.match.finish(s);
    assert.ok(K.validSave(roundTrip(s)));
  }
  assert.ok(short > 0, 'a caution with nobody to come on left it short');
});
