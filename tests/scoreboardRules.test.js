// The rules on screen: the score bug's clock, period, shot clock, team fouls and bonus; the 3D board's same fields; the
// box score's free throws, personal fouls and fouled-out mark; the play call's foul count; and the minutes and
// substitutions the box score and the play-by-play report. All pure, so no browser is needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { scoreboardData } from '../src/scoreboard.js';
import { clockText, liveClock, eventClock } from '../src/ui/fastsim.js';
import { drawnState } from '../src/gameClock.js';
import { bugModel, foulNote, periodName } from '../src/ui/views/scoreBug.js';
import { boxTable } from '../src/ui/views/boxScore.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const fouls = (home, away) => ({ home, away });
const match = (o = {}) => ({
  home: 30,
  away: 28,
  possession: 20,
  timeouts: 2,
  events: [],
  clock: { period: 2, sec: 83 },
  fouls: fouls([2, 1, 0, 0], [3, 5, 0, 0]),
  ...o,
});
const state = m => ({
  week: 0,
  finished: false,
  match: m,
  results: [],
  schedule: [{ opponent: 'Liberty' }],
  players: [{ id: 1, number: 11 }],
});

test('the score bug reads the match clock: 1:23 in the 2nd', () => {
  const b = bugModel(match());
  assert.equal(b.clock, '1:23');
  assert.equal(b.period, '2nd');
  assert.equal(clockText(83), '1:23');
  assert.equal(clockText(480), '8:00');
  assert.equal(clockText(7), '0:07');
  assert.equal(clockText(0), '0:00');
});

test('periods are named 1st to 4th, then overtime', () => {
  assert.deepEqual([1, 2, 3, 4].map(periodName), ['1st', '2nd', '3rd', '4th']);
  assert.equal(periodName(5), 'OT');
  assert.equal(periodName(6), '2OT');
});

test('the bonus lamp is lit for the team whose opponent has five fouls in the period', () => {
  const b = bugModel(match());
  assert.deepEqual(b.fouls, { home: 1, away: 5 }, 'the 2nd quarter’s team fouls');
  assert.equal(b.bonus.home, true, 'the visitors have five: the Kangs shoot two');
  assert.equal(b.bonus.away, false);
  const d = scoreboardData(state(match()), 30, 28);
  assert.equal(d.foulsHome, '1');
  assert.equal(d.foulsAway, '5');
  assert.equal(d.bonusHome, true);
  assert.equal(d.bonusAway, false);
  assert.equal(d.clock, '1:23');
  assert.equal(d.period, '2');
});

test('team fouls reset in a new quarter and overtime keeps the 4th quarter’s', () => {
  const q3 = bugModel(match({ possession: 33, clock: { period: 3, sec: 400 } }));
  assert.deepEqual(q3.fouls, { home: 0, away: 0 });
  assert.equal(q3.bonus.home, false);
  const ot = bugModel(
    match({ possession: 65, clock: { period: 5, sec: 200 }, fouls: fouls([0, 0, 0, 2], [0, 0, 0, 6]) }),
  );
  assert.equal(ot.period, 'OT');
  assert.deepEqual(ot.fouls, { home: 2, away: 6 });
  assert.equal(ot.bonus.home, true);
});

test('the shot clock shows where the last shot went up; a match from before the rules shows a dash', () => {
  const ev = { number: 20, home: 30, visitor: 28, points: 2, away: 0, plays: [{ sec: 12 }, { sec: 21 }] };
  const live = bugModel(match({ events: [ev], shot: 12 }));
  assert.equal(live.shot, '9', 'the last play of the possession: the visitors’ shot after 21 seconds');
  const running = bugModel(match({ events: [ev] }), { event: ev, index: 0 });
  assert.equal(running.shot, '30', 'the Kangs’ play being run: the shot has not gone up yet');
  const shown = bugModel(match({ events: [ev] }), { event: ev, index: 0, resolved: true });
  assert.equal(shown.shot, '18', 'the Kangs’ shot went up after 12 seconds');
  const old = bugModel({ home: 2, away: 0, possession: 3, events: [{ number: 3, plays: [{}, {}] }] });
  assert.equal(old.shot, '–');
  assert.equal(old.period, '1st', 'a match with no clock gets one from its possessions');
  assert.deepEqual(old.fouls, { home: 0, away: 0 });
});

test('a played game’s clock: each possession stores where the clock stood, and the bug and board agree', () => {
  const s = E.createGame(data, 'Board', 'standard', 5);
  E.autoLineup(s);
  E.startMatch(s);
  assert.deepEqual(liveClock(s.match), { period: 1, sec: 480 });
  let last = null;
  for (let i = 0; i < 16; i++) last = E.possession(s);
  assert.deepEqual(last.clock, { period: 1, sec: 0 }, 'the 16th possession ends the quarter');
  assert.deepEqual(liveClock(s.match), { period: 2, sec: 480 }, 'and the next starts full');
  assert.equal(bugModel(s.match).clock, '8:00');
  const ev = E.possession(s);
  assert.equal(ev.clock.period, 2);
  assert.equal(ev.clock.sec, s.match.clock.sec);
  assert.deepEqual(eventClock(s.match, ev.number), ev.clock);
  assert.deepEqual(ev.tf, [E.teamFouls(s.match, 'home'), E.teamFouls(s.match, 'away')]);
  const d = scoreboardData(s, s.match.home, s.match.away, ev, 1, true);
  assert.equal(d.clock, clockText(ev.clock.sec), 'once both plays are shown: where the possession ended');
  assert.equal(d.foulsHome, String(ev.tf[0]));
  assert.ok(E.validSave(s), 'the stored clock and team fouls validate');
});

test('a match from before the clock: the estimate is an even share of the period', () => {
  assert.deepEqual(eventClock({ events: [] }, 60), { period: 4, sec: 120 }, 'two minutes left after 60');
  assert.deepEqual(eventClock({ events: [] }, 16), { period: 1, sec: 0 });
  assert.deepEqual(liveClock({ possession: 16 }), { period: 2, sec: 480 });
  assert.deepEqual(
    liveClock({ possession: 20, clock: { period: 1, sec: 100 } }),
    { period: 2, sec: 360 },
    'a clock that disagrees with the possessions played is not trusted',
  );
});

test('the board after a final shows 0:00 and the last team fouls', () => {
  const ev = {
    number: 64,
    home: 60,
    visitor: 50,
    points: 2,
    away: 0,
    id: 1,
    plays: [],
    clock: { period: 4, sec: 0 },
    tf: [4, 6],
  };
  const s = {
    ...state(null),
    week: 1,
    results: [{ opponent: 'Liberty', home: 60, away: 50, events: [ev], line: {}, stats: null }],
    schedule: [{ opponent: 'Liberty' }, { opponent: 'Skyline' }],
    finished: true,
  };
  const d = scoreboardData(s, 60, 50);
  assert.equal(d.final, true);
  assert.equal(d.clock, '0:00');
  assert.equal(d.foulsHome, '4');
  assert.equal(d.bonusHome, true);
});

const line = o => ({ ...E.blankLine(), min: 0, ...o });
const players = [
  { id: 1, name: 'Ada Starter', number: 3, position: 'Guard' },
  { id: 2, name: 'Ben Bench', number: 12, position: 'Forward' },
];

test('the box score has FT (made-attempted) and PF columns, and team totals', () => {
  const html = boxTable(
    {
      1: line({ min: 30, pts: 14, fgm: 5, fga: 11, ftm: 3, fta: 4, pf: 2, start: true }),
      2: line({ min: 2, pts: 1, ftm: 1, fta: 2, pf: 1 }),
    },
    'KANGS',
    { players },
  );
  assert.match(html, />FT</);
  assert.match(html, />PF</);
  assert.match(html, /<td>3-4<\/td>/);
  const total = html.slice(html.indexOf('box-total'));
  assert.match(total, /<td>4-6<\/td>/, 'free throws add up');
  assert.match(total, /<td>3<\/td><\/tr>/, 'personal fouls add up in the last column');
});

test('a player with five fouls is marked fouled out', () => {
  const html = boxTable({ 1: line({ min: 20, pf: 5, start: true }), 2: line({ min: 12, pf: 4 }) }, 'KANGS', {
    players,
  });
  assert.equal((html.match(/class="box-out"/g) || []).length, 1);
  assert.match(html, /Fouled out/);
  const compact = boxTable({ 1: line({ min: 20, pf: 5, start: true }) }, 'KANGS', { players, compact: true });
  assert.match(compact, /class="box-out"/);
  assert.match(compact, />PF</, 'the live box score counts fouls too');
});

test('a bench player with only a foul or free throws still shows in the box score', () => {
  const html = boxTable({ 1: line({ min: 32, start: true }), 2: line({ pf: 1 }) }, 'KANGS', { players });
  assert.match(html, /Ben Bench/);
});

test('a box score from before the rules shows a dash for free throws', () => {
  const old = {
    pts: 4,
    reb: 1,
    ast: 0,
    stl: 0,
    blk: 0,
    fgm: 2,
    fga: 3,
    tpm: 0,
    tpa: 0,
    tov: 0,
    min: 30,
    start: true,
  };
  const html = boxTable({ 1: old }, 'KANGS', { players });
  assert.match(html, /<td>—<\/td>/);
});

test('the play call counts a player’s fouls and says when a team reaches the bonus', () => {
  const foul = (team, name) => ({
    team: team === 'home' ? 'away' : 'home',
    foul: { team, name, kind: 'common' },
  });
  const events = [1, 2, 3, 4, 5].map(n => ({
    number: 16 + n,
    plays: [{ team: 'home' }, foul('away', n < 3 ? 'Cy' : 'Dee')],
  }));
  const m = { possession: 21, events };
  assert.equal(foulNote(m, events[1], 1), 'Cy: 2 fouls.');
  assert.equal(
    foulNote(m, events[4], 1),
    'Dee: 3 fouls. Visitors: 5 team fouls, the Kangs are in the bonus.',
  );
  assert.equal(foulNote(m, events[0], 0), '', 'no foul, no note');
  const early = [{ number: 3, plays: [{ team: 'home' }, foul('away', 'Cy')] }, ...events];
  assert.equal(
    foulNote({ possession: 21, events: early }, events[4], 1),
    'Dee: 3 fouls. Visitors: 5 team fouls, the Kangs are in the bonus.',
    'a foul from the 1st quarter is not in the 2nd quarter’s count',
  );
  const one = [{ number: 2, plays: [foul('home', 'Ada'), { team: 'away' }] }];
  assert.equal(foulNote({ possession: 2, events: one }, one[0], 0), 'Ada: 1 foul.');
});

test('minutes: anyone with a stat or time on the floor shows at least 1, and the total stays 160', () => {
  const m = {
    line: {
      1: line({}),
      2: line({}),
      3: line({ reb: 1 }),
      4: line({}),
      5: line({}),
      6: line({}),
      7: line({}),
    },
    secs: { 1: 1920, 2: 1920, 3: 20, 4: 1920, 5: 1900, 6: 1920, 7: 0 },
  };
  E.setMinutes(m);
  const mins = Object.values(m.line).map(l => l.min);
  assert.equal(
    mins.reduce((a, b) => a + b, 0),
    160,
  );
  assert.ok(m.line[3].min >= 1, '20 seconds and a rebound');
  assert.equal(m.line[7].min, 0, 'never on the floor');
  const stat = { line: { 1: line({ pf: 1 }), 2: line({}) }, secs: { 1: 0, 2: 9600 } };
  E.setMinutes(stat);
  assert.deepEqual([stat.line[1].min, stat.line[2].min], [1, 159]);
});

test('minutes stay at least 1 for every player with stats over many games', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const s = E.createGame(data, 'Mins', 'rookie', seed);
    E.autoLineup(s);
    E.startMatch(s);
    let n = 0;
    while (s.match) {
      E.possession(s);
      n++;
    }
    const r = s.results.at(-1),
      lines = Object.values(r.line),
      ot = Math.max(0, n - 64) / 5;
    assert.equal(
      lines.reduce((a, l) => a + l.min, 0),
      160 + 20 * ot,
      `seed ${seed}`,
    );
    for (const l of lines)
      if (l.pts || l.reb || l.ast || l.stl || l.blk || l.fga || l.fta || l.tov || l.pf)
        assert.ok(l.min >= 1, `seed ${seed}: a line with stats and 0 MIN`);
  }
});

test('a starter who fouls out while his cover is in keeps the cover on the floor', () => {
  const p = (id, o) => ({ id, name: `P${id}`, minutes: 0, skill: 60, gpa: 3, injury: 0, energy: 90, ...o });
  const s = {
    players: [
      p(1, { minutes: 32 }),
      p(2, { minutes: 32 }),
      p(3, { minutes: 32 }),
      p(4, { minutes: 32 }),
      p(5, { minutes: 32 }),
      p(6, { skill: 50 }), // the cover
      p(7, { skill: 80 }), // a better bench player
    ],
  };
  const m = { pf: { 1: 5 }, out: [], sitting: { 1: 6 }, subs: {} };
  const rotation = s.players.slice(0, 5);
  E.foulOuts(s, m, rotation, [s.players[5]]);
  assert.deepEqual(m.out, [1]);
  assert.equal(m.subs[6], 32, 'the cover takes the minutes');
  assert.equal(m.subs[7], undefined);
  assert.deepEqual(m.news, [{ k: 'stay', a: 'P1', b: 'P6' }]);
  assert.equal(m.sitting, undefined, 'nobody covers a player who has left');
  // with no cover on the floor the best bench player comes in
  const fresh = { pf: { 2: 5 }, out: [], subs: {} };
  E.foulOuts(s, fresh, rotation, []);
  assert.deepEqual(fresh.subs, { 7: 32 });
  assert.deepEqual(fresh.news, [{ k: 'out', a: 'P2', b: 'P7' }]);
});

test('the model page states scouting’s turnover effect per team', () => {
  const s = E.createGame(data, 'Model', 'standard', 3);
  assert.equal(E.modelSnapshot(s).scoutTo, Math.round(E.TUNING.scoutTurnover * E.RULES.regulation));
});

// Plays a seeded game, calling `at(s, before, ev)` after every possession; `before` is the bug and the team fouls
// as they stood just before it.
function playGame(seed, at) {
  const s = E.createGame(data, 'Drawn', 'standard', seed);
  E.autoLineup(s);
  E.startMatch(s);
  while (s.match) {
    const m = s.match,
      before = {
        bug: bugModel(m),
        fouls: [E.teamFouls(m, 'home'), E.teamFouls(m, 'away')],
        clock: { ...liveClock(m) },
      };
    const ev = E.possession(s);
    if (s.match) at(m, before, ev);
  }
}
const foulsOn = (ev, i) => (ev.plays[i].foul ? ev.plays[i].foul.team : null);

test('while a possession is drawn the bug and the board show no foul before its play does', () => {
  let checked = 0,
    bonus = 0;
  for (const seed of [3, 8, 21]) {
    playGame(seed, (m, before, ev) => {
      if (ev.clock.sec === 0) return; // the period's last possession: the next starts a new count
      const at = (index, resolved) => bugModel(m, { event: ev, index, resolved });
      const start = at(0, false);
      assert.deepEqual(
        start.fouls,
        { home: before.fouls[0], away: before.fouls[1] },
        `#${ev.number} before any play`,
      );
      assert.deepEqual(start.bonus, before.bug.bonus, `#${ev.number}: no bonus before its foul is shown`);
      const d = scoreboardData({ ...state(m), players: [] }, 0, 0, ev, 0, false);
      assert.deepEqual([+d.foulsHome, +d.foulsAway], before.fouls, `#${ev.number}: the board agrees`);
      // the Kangs' play shown: its foul counts, the visitors' play's not yet
      const one = at(0, true),
        f = [...before.fouls];
      if (foulsOn(ev, 0)) f[foulsOn(ev, 0) === 'home' ? 0 : 1]++;
      assert.deepEqual([one.fouls.home, one.fouls.away], f, `#${ev.number} after the Kangs' play`);
      assert.deepEqual(at(1, false).fouls, one.fouls);
      const end = at(1, true);
      assert.deepEqual([end.fouls.home, end.fouls.away], ev.tf, `#${ev.number} after both`);
      if (foulsOn(ev, 0) || foulsOn(ev, 1)) checked++;
      if (!start.bonus.home && end.bonus.home) bonus++;
    });
  }
  assert.ok(checked > 50, `possessions with a foul checked: ${checked}`);
  assert.ok(bonus > 0, 'some possession lit the Kangs’ bonus, only once its foul was shown');
});

test('the clock stays where the possession started until a play resolves, and never runs ahead', () => {
  playGame(5, (m, before, ev) => {
    const at = (index, resolved) => drawnState(m, ev, index, resolved).clock;
    assert.deepEqual(at(0, false), before.clock, `#${ev.number} before the Kangs' play resolves`);
    const mid = at(0, true);
    assert.equal(mid.period, ev.clock.period);
    assert.ok(mid.sec <= before.clock.sec && mid.sec >= ev.clock.sec, `#${ev.number}: between start and end`);
    assert.deepEqual(at(1, false), mid, 'the visitors’ play starts where the Kangs’ ended');
    assert.deepEqual(at(1, true), ev.clock, 'and the possession ends where the engine says');
  });
});

test('a fifth foul that is itself the bonus foul is announced once', () => {
  const foul = (name, kind) => ({ team: 'home', foul: { team: 'away', name, kind } });
  const events = [1, 2, 3, 4, 5].map(n => ({
    number: 16 + n,
    plays: [{ team: 'home' }, foul('Cy', n === 5 ? 'bonus' : 'common')],
  }));
  assert.equal(foulNote({ events }, events[4], 1), 'Cy: 5 fouls.', 'the commentary already says “two shots”');
});
