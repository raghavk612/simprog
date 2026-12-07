// Washington high-school (WIAA/NFHS) rules in the season sim: fouls, free throws, the bonus, foul trouble and foul-outs,
// turnovers beyond steals, and the game clock and shot clock. The box-score bands are the plan's Global Constraints.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { feedLines } from '../src/narrative.js';
import { cuesOf } from '../src/ui/fastsim.js';
const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const LEVELS = ['rookie', 'standard', 'elite'];
const GAMES = 400; // at least 40 (the plan's bands); 400 keeps a three-point percentage's sampling noise well inside its band

const newGame = (level, seed) => {
  const s = E.createGame(data, 'Rules', level, seed);
  E.autoLineup(s);
  E.startMatch(s);
  return s;
};
// The team a foul is charged to: the defense, except an offensive foul (a turnover), charged to the shooting team.
const charged = p =>
  p.outcome === 'turnover' && p.to === 'offensive' ? p.team : p.team === 'home' ? 'away' : 'home';

// One game's box score per team from the stored plays, plus the players who reached five fouls.
function boxScore(s, onEvent) {
  const T = {};
  for (const t of ['home', 'away'])
    T[t] = { pts: 0, fga: 0, fgm: 0, tpa: 0, tpm: 0, fta: 0, ftm: 0, pf: 0, tov: 0, outs: 0 };
  const pf = { home: {}, away: {} };
  while (s.match) {
    const before = s.match && {
      home: E.teamFouls(s.match, 'home'),
      away: E.teamFouls(s.match, 'away'),
      possession: s.match.possession,
    };
    const m = s.match,
      ev = E.possession(s);
    onEvent?.(ev, before, m);
    for (const p of ev.plays) {
      const x = T[p.team],
        ftMade = p.ft?.made || 0;
      x.pts += p.points;
      if (p.ft) {
        x.fta += p.ft.att;
        x.ftm += p.ft.made;
      }
      if (p.outcome === 'steal' || p.outcome === 'turnover') x.tov++;
      else {
        // a shooting foul on a missed shot is no field-goal attempt
        if (!(p.foul?.kind === 'shooting' && p.outcome === 'miss')) {
          x.fga++;
          if (p.three) x.tpa++;
        }
        if (p.outcome === 'made') {
          x.fgm++;
          if (p.three) x.tpm++;
        }
        if (p.putback) {
          x.fga++;
          if (p.putback === 'made') x.fgm++;
        }
      }
      assert.equal(p.points - ftMade >= 0, true);
      if (p.foul) {
        const t = charged(p);
        T[t].pf++;
        const who = p.foul.by ?? p.foul.name;
        pf[t][who] = (pf[t][who] || 0) + 1;
      }
    }
  }
  for (const t of ['home', 'away']) T[t].outs = Object.values(pf[t]).filter(n => n >= 5).length;
  return T;
}

// The bands, per team, over a pile of box scores (sum: `${side}.${stat}` totals over `games` games): a list of the
// bands it misses, with its figures.
function bandMisses(sum, games, label, margin = 0) {
  const misses = [],
    lines = [];
  for (const t of ['home', 'away']) {
    const g = k => sum[`${t}.${k}`] || 0,
      per = k => g(k) / games,
      r = {
        fg: (100 * g('fgm')) / g('fga'),
        tp: (100 * g('tpm')) / g('tpa'),
        fta: per('fta'),
        ft: (100 * g('ftm')) / g('fta'),
        pf: per('pf'),
        tov: per('tov'),
        ftShare: (100 * g('ftm')) / g('pts'),
        pts: per('pts'),
        outs: per('outs'),
      };
    const tag = `${label} ${t} ${JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, +v.toFixed(1)])))}`;
    lines.push(tag);
    // the plan's shooting, turnover and scoring bands, with the cells' margin; the others exact
    const band = (name, v, lo, hi, m = 0) => (v >= lo + m && v <= hi - m) || misses.push(`${name} ${tag}`);
    band('FG%', r.fg, 38, 47, margin);
    band('3P%', r.tp, 29, 35, margin);
    band('FTA', r.fta, 12, 22);
    band('FT%', r.ft, 60, 72, margin);
    band('PF', r.pf, 12, 19);
    band('TOV', r.tov, 10, 16, margin);
    band('FT share', r.ftShare, 12, 22);
    band('points', r.pts, 48, 66, margin);
    band('foul-outs', r.outs, 0, 0.4);
  }
  return { misses, lines };
}
const addBox = (sum, T) => {
  for (const [t, x] of Object.entries(T))
    for (const [k, v] of Object.entries(x)) sum[`${t}.${k}`] = (sum[`${t}.${k}`] || 0) + v;
};

test(`box scores stay inside the high-school realism bands at every level (${GAMES} seeded games each)`, () => {
  for (const level of LEVELS) {
    const sum = {};
    for (let seed = 1; seed <= GAMES; seed++) addBox(sum, boxScore(newGame(level, seed * 7919)));
    const { misses, lines } = bandMisses(sum, GAMES, level);
    lines.forEach(l => console.log(l));
    assert.deepEqual(misses, []);
  }
});

// The home court (engine.js homeCourt, visitorCourt) and the elimination run's tougher opponents change the shot
// chances by venue and by game, so the bands are held where a judge reads them over a season: each level's home
// games and away games of the regular season, and its elimination games, each side. Every seed plays one game of
// the kind with the default lineup of a new season (the opener's roster), cycling through the kind's games.
// 1,200 games a cell keep a three-point percentage's standard error near 0.35 points. The main seed set (seed * 7919)
// must sit CELL_MARGIN inside every shooting, turnover and scoring band; a held-out set (seed * 7919 + 1) must sit
// inside the bands, so the margin is not a property of one set of seeds.
const CELL_GAMES = 1200;
const CELL_MARGIN = 0.5;
const cellWeeks = (s, cell) => {
  const cut = E.seasonPlan(s).cut;
  return s.schedule
    .map((g, i) => i)
    .filter(i =>
      cell === 'elimination'
        ? i >= cut
        : i < cut && (cell === 'away' ? s.schedule[i].home === false : s.schedule[i].home !== false),
    );
};
for (const cell of ['home', 'away', 'elimination'])
  test(`box scores stay inside the realism bands in ${cell === 'elimination' ? 'elimination games' : `regular-season ${cell} games`} at every level (${CELL_GAMES} seeded games each, main and held-out seeds)`, () => {
    const misses = [];
    for (const level of LEVELS) {
      const weeks = cellWeeks(E.createGame(data, 'Rules', level, 1), cell);
      assert.ok(weeks.length, `${level} has ${cell} games`);
      for (const set of [0, 1]) {
        const sum = {};
        for (let seed = 1; seed <= CELL_GAMES; seed++) {
          const s = E.createGame(data, 'Rules', level, seed * 7919 + set);
          s.week = weeks[seed % weeks.length];
          E.autoLineup(s);
          E.startMatch(s);
          addBox(sum, boxScore(s));
        }
        const r = bandMisses(
          sum,
          CELL_GAMES,
          `${level} ${cell} ${set ? 'held-out' : 'main'}`,
          set ? 0 : CELL_MARGIN,
        );
        r.lines.forEach(l => console.log(l));
        misses.push(...r.misses);
      }
    }
    assert.deepEqual(misses, []);
  });

test('team fouls: the bonus from the defense’s 5th foul in a period gives two shots, before it none', () => {
  let bonus = 0,
    common = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const s = newGame('standard', seed * 131);
    boxScore(s, (ev, before) => {
      const [home, away] = ev.plays;
      // fouls the defense had already committed in this period when each play's foul came
      const prior = {
        home: before.away,
        away: before.home + (home.outcome === 'turnover' && home.to === 'offensive' ? 1 : 0),
      };
      for (const p of [home, away]) {
        if (!p.foul || p.foul.kind === 'shooting' || p.outcome === 'turnover') continue;
        if (prior[p.team] + 1 >= 5) {
          assert.equal(p.foul.kind, 'bonus', `foul ${prior[p.team] + 1} of the period`);
          assert.equal(p.ft?.att, 2);
          bonus++;
        } else {
          assert.equal(p.foul.kind, 'common');
          assert.equal(p.ft, undefined);
          common++;
        }
      }
      // team fouls reset when a quarter starts
      const m = s.match;
      if (m && [16, 32, 48].includes(m.possession)) {
        assert.equal(E.teamFouls(m, 'home'), 0);
        assert.equal(E.teamFouls(m, 'away'), 0);
        assert.equal(E.inBonus(m, 'home'), false);
      }
    });
  }
  assert.ok(bonus > 20 && common > 20, `bonus ${bonus}, common ${common}`);
});

test('teamFouls and inBonus read the period: overtime shares the 4th quarter’s count', () => {
  const m = { possession: 20, fouls: { home: [6, 2, 0, 4], away: [1, 5, 0, 7] } };
  assert.equal(E.teamFouls(m, 'home'), 2);
  assert.equal(E.teamFouls(m, 'away'), 5);
  assert.equal(E.inBonus(m, 'home'), true, 'the visitors have 5 fouls in the 2nd quarter');
  assert.equal(E.inBonus(m, 'away'), false);
  m.possession = 0;
  assert.equal(E.teamFouls(m, 'home'), 6);
  m.possession = 63;
  assert.equal(E.teamFouls(m, 'away'), 7);
  for (const n of [64, 66, 69, 75]) {
    m.possession = n;
    assert.equal(E.teamFouls(m, 'home'), 4, `overtime possession ${n}`);
    assert.equal(E.inBonus(m, 'home'), true);
  }
  assert.equal(E.teamFouls({ possession: 5 }, 'home'), 0, 'an old match without fouls');
  assert.equal(E.inBonus({ possession: 5 }, 'away'), false);
});

test('shooting fouls: an and-one is one shot, a missed two two shots, a missed three three', () => {
  const seen = { andOne: 0, two: 0, three: 0 };
  for (let seed = 1; seed <= 20; seed++)
    boxScore(newGame('standard', seed * 389), ev => {
      for (const p of ev.plays) {
        if (p.foul?.kind !== 'shooting') continue;
        assert.ok(p.outcome === 'made' || p.outcome === 'miss', p.outcome);
        assert.ok(p.ft.made >= 0 && p.ft.made <= p.ft.att);
        const fg = p.outcome === 'made' ? (p.three ? 3 : 2) : 0;
        assert.equal(p.points, fg + p.ft.made, 'points include the free throws made');
        if (p.outcome === 'made') {
          assert.equal(p.ft.att, 1);
          seen.andOne++;
        } else if (p.three) {
          assert.equal(p.ft.att, 3);
          seen.three++;
        } else {
          assert.equal(p.ft.att, 2);
          seen.two++;
        }
      }
    });
  assert.ok(seen.andOne > 5 && seen.two > 5 && seen.three > 0, JSON.stringify(seen));
});

test('turnovers: passes, travels, offensive fouls and the shot clock, each a turnover and no shot', () => {
  const kinds = {};
  for (let seed = 1; seed <= 20; seed++)
    boxScore(newGame('standard', seed * 211), (ev, before, m) => {
      for (const p of ev.plays) {
        if (p.outcome !== 'turnover') continue;
        kinds[p.to] = (kinds[p.to] || 0) + 1;
        assert.equal(p.points, 0);
        assert.equal(p.ft, undefined);
        if (p.to === 'offensive') {
          assert.equal(p.foul.kind, 'common');
          assert.equal(p.foul.name, p.player, 'the foul is on the shooter');
          if (p.team === 'home') assert.equal(p.foul.by, p.id);
        } else assert.equal(p.foul, undefined);
        if (p.to === 'shotclock') assert.equal(p.sec, 30);
        else assert.ok(p.sec <= 30);
      }
      if (s0(m)) assert.ok(m.shot >= 1 && m.shot <= 30);
    });
  for (const k of ['pass', 'travel', 'offensive']) assert.ok(kinds[k] > 0, `${k}: ${JSON.stringify(kinds)}`);
});
const s0 = m => m && typeof m.shot === 'number';

test('five fouls: a fouled-out player never shoots, helps or defends again; a bench player fills in', () => {
  let outs = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = newGame('standard', seed * 53);
    // everyone starts on four fouls so foul-outs come quickly
    for (const p of s.players.filter(p => p.minutes > 0)) s.match.pf = { ...s.match.pf, [p.id]: 4 };
    const gone = new Set();
    let m = s.match;
    while (s.match) {
      m = s.match;
      const ev = E.possession(s),
        [home, away] = ev.plays;
      for (const id of gone) {
        assert.notEqual(home.id, id, 'fouled-out shooter');
        assert.notEqual(home.helperId, id, 'fouled-out helper');
        assert.notEqual(away.defenderId, id, 'fouled-out defender');
        assert.ok(!ev.lineup.some(p => p.id === id), 'fouled-out player on the floor');
      }
      assert.equal(ev.lineup.length, 5);
      for (const id of m.out || []) gone.add(id);
    }
    outs += gone.size;
    const r = s.results.at(-1);
    for (const id of gone) assert.ok(m.pf[id] >= 5 && r.line[id].pf >= 1);
  }
  assert.ok(outs >= 12, `foul-outs ${outs}`);
});

test('five fouls on a visitor: he leaves while five teammates are left, and never shoots, helps or defends again', () => {
  let outs = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const s = newGame('standard', seed * 61),
      roster = E.opponent(s).roster;
    s.match.oppPf = Object.fromEntries(roster.map(x => [x.name, 4]));
    const gone = new Set();
    while (s.match) {
      const m = s.match,
        [home, away] = E.possession(s).plays;
      for (const name of gone) {
        assert.notEqual(home.defender, name, 'fouled-out defender');
        assert.notEqual(away.player, name, 'fouled-out shooter');
        assert.notEqual(away.helper, name, 'fouled-out helper');
      }
      for (const name of m.oppOut || []) gone.add(name);
      assert.ok(roster.length - gone.size >= 5, 'five visitors are always left');
    }
    outs += gone.size;
  }
  assert.ok(outs >= 8, `visitor foul-outs ${outs}`);
});

test('five fouls with no one on the bench: the player plays on and the game finishes', () => {
  const s = E.createGame(data, 'Rules', 'standard', 77);
  E.autoLineup(s);
  for (const p of s.players) if (p.minutes === 0) p.injury = 3; // nobody can come in
  E.startMatch(s);
  for (const p of s.players.filter(p => p.minutes > 0)) s.match.pf = { ...s.match.pf, [p.id]: 4 };
  let k = 0;
  while (s.match && k++ < 500) {
    const ev = E.possession(s);
    assert.equal(ev.lineup.length, 5);
    if (s.match) assert.deepEqual(s.match.out || [], [], 'nobody leaves with no one to come in');
  }
  assert.equal(s.match, null);
  assert.equal(s.results.length, 1);
});

test('foul trouble: starters with three fouls in the first half shoot and defend less', () => {
  // the same games twice: once clean, once with a starter carrying three fouls from the tip
  let clean = 0,
    trouble = 0;
  for (let seed = 1; seed <= 30; seed++) {
    for (const loaded of [false, true]) {
      const s = newGame('standard', seed * 17),
        id = s.players.find(p => p.minutes > 0).id;
      if (loaded) s.match.pf = { [id]: 3 };
      for (let i = 0; i < 16; i++) {
        const [home, away] = E.possession(s).plays;
        const n = (home.id === id ? 1 : 0) + (away.defenderId === id ? 1 : 0);
        if (loaded) trouble += n;
        else clean += n;
      }
    }
  }
  assert.ok(trouble < clean * 0.75, `clean ${clean}, in foul trouble ${trouble}`);
});

test('the clock: 8-minute quarters of 16 possessions, a 30-second shot clock and 4-minute overtimes', () => {
  const s = newGame('standard', 5);
  assert.deepEqual(s.match.clock, { period: 1, sec: 480 });
  let last = 480;
  for (let i = 1; i <= 16; i++) {
    E.possession(s);
    const c = s.match.clock;
    if (i < 16) {
      assert.equal(c.period, 1);
      assert.ok(c.sec < last && c.sec > 0, `possession ${i}: ${c.sec}`);
      last = c.sec;
    }
    assert.ok(s.match.shot >= 1 && s.match.shot <= 30);
  }
  assert.deepEqual(s.match.clock, { period: 2, sec: 480 });
  for (let i = 17; i <= 48; i++) E.possession(s);
  assert.deepEqual(s.match.clock, { period: 4, sec: 480 });
  // an overtime: play to possession 63, then look for a game that is tied after regulation
  let ot = null;
  for (let seed = 1; seed <= 400 && !ot; seed++) {
    const g = newGame('standard', seed * 3);
    while (g.match.possession < 64) {
      E.possession(g);
      if (!g.match) break;
    }
    if (g.match) ot = g;
  }
  assert.ok(ot, 'an overtime game');
  const m = ot.match,
    fourth = { home: m.fouls.home[3], away: m.fouls.away[3] };
  assert.deepEqual(m.clock, { period: 5, sec: 240 });
  assert.equal(E.teamFouls(m, 'home'), fourth.home, 'overtime keeps the 4th quarter’s fouls');
  let prev = 240;
  for (let i = 0; i < 4; i++) {
    E.possession(ot);
    assert.equal(m.clock.period, 5);
    assert.ok(m.clock.sec < prev && m.clock.sec > 0);
    prev = m.clock.sec;
  }
  assert.ok(E.teamFouls(m, 'home') >= fourth.home && E.teamFouls(m, 'away') >= fourth.away);
  E.possession(ot);
  if (ot.match) assert.deepEqual(ot.match.clock, { period: 6, sec: 240 });
});

test('an old save’s game in progress (no fouls, personal fouls, clock or free-throw stats) loads and finishes', () => {
  const s = newGame('standard', 2024);
  for (let i = 0; i < 20; i++) E.possession(s);
  const old = structuredClone(s);
  for (const k of ['fouls', 'pf', 'clock', 'shot', 'out', 'subs', 'oppPf', 'oppOut']) delete old.match[k];
  for (const l of Object.values(old.match.line)) for (const k of ['pf', 'fta', 'ftm']) delete l[k];
  for (const p of old.players) for (const k of ['pf', 'fta', 'ftm']) delete p[k];
  // the events of an old save carry only the four old outcomes and no new fields
  old.match.events = old.match.events.map(e => ({
    ...e,
    points: Math.min(3, e.points),
    plays: e.plays.map(({ foul, ft, to, sec, ...p }) => ({
      ...p,
      outcome: p.outcome === 'turnover' ? 'steal' : p.outcome,
      points: Math.min(3, p.points),
    })),
  }));
  assert.ok(E.validSave(old), 'the old save is valid');
  assert.deepEqual(old.match.clock, undefined);
  E.possession(old);
  assert.equal(old.match.clock.period, 2, 'the clock is rebuilt from the possession count');
  while (old.match) E.possession(old);
  assert.equal(old.results.length, 1);
  assert.ok(E.validSave(old));
  for (const p of old.players)
    for (const k of ['pts', 'pf', 'fta', 'ftm']) assert.ok(Number.isFinite(p[k] ?? 0), k);
  assert.ok(old.players.every(p => Number.isFinite(p.pf) && Number.isFinite(p.fta)));
});

test('stat lines: free throws and fouls are in the box score and add up to the score', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const s = newGame('elite', seed * 101);
    let fta = 0,
      pf = 0;
    while (s.match) {
      const [home, away] = E.possession(s).plays;
      fta += home.ft?.att || 0;
      if (home.outcome === 'turnover' && home.to === 'offensive') pf++;
      if (away.foul && away.outcome !== 'turnover') pf++;
    }
    const r = s.results.at(-1),
      lines = Object.values(r.line);
    assert.equal(
      lines.reduce((a, l) => a + l.pts, 0),
      r.home,
    );
    assert.equal(
      lines.reduce((a, l) => a + l.fta, 0),
      fta,
    );
    assert.equal(
      lines.reduce((a, l) => a + l.pf, 0),
      pf,
    );
    assert.ok(lines.every(l => l.ftm <= l.fta));
    assert.ok(E.validSave(s));
  }
});

// ---- fix round 1: honest minutes, substitution lines, scouting, the rebounder, sounds ----
const minutesOf = r => Object.values(r.line).reduce((a, l) => a + (l.min || 0), 0);
const regulationMinutes = r => 160 + 20 * Math.max(0, Math.ceil((r.events.at(-1).number - 64) / 5));

test('minutes are the minutes played: they add up to 160 (20 more an overtime), a starter who sat shows fewer, his cover more than 0', () => {
  let covered = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = newGame('standard', seed * 41),
      starter = s.players.find(p => p.minutes > 0);
    s.match.pf = { [starter.id]: 3 }; // in foul trouble from the tip: he sits half his time until the 4th quarter
    let m;
    while (s.match) {
      m = s.match;
      E.possession(s);
    }
    const r = s.results.at(-1);
    assert.equal(minutesOf(r), m.possession > 64 ? 160 + 20 * Math.ceil((m.possession - 64) / 5) : 160);
    assert.ok(r.line[starter.id].min < 32, `the starter played ${r.line[starter.id].min}`);
    const bench = s.players.filter(p => p.minutes === 0 && r.line[p.id].min > 0);
    assert.ok(bench.length >= 1, 'a bench player came in');
    covered++;
  }
  assert.equal(covered, 20);
});

test('without foul trouble the coach’s rotation plays as set: equal minutes for five starters, none for the bench', () => {
  let checked = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const s = newGame('standard', seed * 13);
    for (let i = 0; i < 8; i++) E.possession(s);
    const m = s.match;
    if (Object.values(m.pf).some(n => n >= 3)) continue;
    const mins = s.players.map(p => [p.minutes, Math.round((m.secs[p.id] || 0) / 60)]);
    const starters = mins.filter(([plan]) => plan > 0).map(([, min]) => min);
    assert.ok(Math.max(...starters) - Math.min(...starters) <= 1, `${starters}`);
    assert.ok(mins.filter(([plan]) => plan === 0).every(([, min]) => min === 0));
    checked++;
  }
  assert.ok(checked >= 5);
});

test('the play-by-play says when a player sits with fouls, checks back in, fouls out or plays on', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 10; seed++) {
    const s = newGame('standard', seed * 29);
    for (const p of s.players.filter(p => p.minutes > 0)) s.match.pf = { ...s.match.pf, [p.id]: 2 };
    while (s.match) {
      const m = s.match;
      E.possession(s);
      m.feedMeta.forEach((f, i) => {
        if (f.t !== 's') return;
        kinds.add(f.k);
        assert.ok(m.feed[i].length > 5);
        const text = feedLines(m)[i];
        assert.ok(text.includes(f.a), text);
      });
    }
  }
  // a starter who fouls out while his cover is on the floor keeps him there ('stay'); without one a bench player comes
  // in ('out', also checked in scoreboardRules.test.js)
  for (const k of ['sit', 'back', 'stay']) assert.ok(kinds.has(k), `${k}: ${[...kinds]}`);
  // nobody to come in: the note says he plays on
  const s = E.createGame(data, 'Rules', 'standard', 77);
  E.autoLineup(s);
  for (const p of s.players) if (p.minutes === 0) p.injury = 3;
  E.startMatch(s);
  for (const p of s.players.filter(p => p.minutes > 0)) s.match.pf = { ...s.match.pf, [p.id]: 4 };
  let on = false;
  while (s.match) {
    const m = s.match;
    E.possession(s);
    if (m.feedMeta.some(f => f.t === 's' && f.k === 'on')) on = true;
  }
  assert.ok(on, 'a plays-on note');
});

test('a fouled-out visitor is never named as the rebounder', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const s = newGame('standard', seed * 61);
    s.match.oppPf = Object.fromEntries(E.opponent(s).roster.map(x => [x.name, 4]));
    const gone = new Set();
    while (s.match) {
      const m = s.match,
        [home] = E.possession(s).plays;
      assert.ok(!gone.has(home.rebounder), `${home.rebounder} fouled out`);
      for (const name of m.oppOut || []) gone.add(name);
    }
  }
});

test('scouting beats the same practice without it on JV (seeded seasons)', () => {
  const season = (seed, scout) => {
    const s = E.createGame(data, 'Scout', 'standard', seed);
    let g = 0;
    while (!s.finished && g++ < 30) {
      if (scout && !s.scouted && s.actions > 0 && s.tokens >= 50) E.scout(s);
      if (E.mean(s.players, 'energy') < 70 && s.actions > 0) E.train(s, 'recovery');
      if (E.mean(s.players, 'gpa') < 2.7 && s.actions > 0) E.train(s, 'study');
      while (s.actions > 0) E.train(s, s.chemistry < 85 ? 'bond' : 'shooting');
      E.autoLineup(s);
      E.startMatch(s);
      while (s.match) E.possession(s);
    }
    return s;
  };
  let mix = 0,
    scout = 0,
    winsMix = 0,
    winsScout = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const a = season(seed, false),
      b = season(seed, true);
    mix += a.champion ? 1 : 0;
    scout += b.champion ? 1 : 0;
    winsMix += a.wins;
    winsScout += b.wins;
  }
  assert.ok(scout >= mix + 6, `titles: scout ${scout}, mix ${mix} of 60`);
  assert.ok(winsScout > winsMix, `wins: scout ${winsScout}, mix ${winsMix}`);
});

test('fouls blow the whistle and turnovers have a sound', () => {
  const shot = { outcome: 'miss', team: 'home', kind: 'pullup', points: 0 };
  assert.deepEqual(cuesOf(shot), ['rim']);
  assert.deepEqual(cuesOf({ ...shot, foul: { kind: 'shooting' }, ft: { att: 2, made: 1 }, points: 1 }), [
    'rim',
    'whistle',
  ]);
  assert.deepEqual(
    cuesOf({ ...shot, outcome: 'made', points: 3, foul: { kind: 'shooting' }, ft: { att: 1, made: 1 } }),
    ['swish', 'whistle'],
  );
  assert.deepEqual(cuesOf({ ...shot, outcome: 'turnover', to: 'travel' }), ['whistle']);
  assert.deepEqual(cuesOf({ ...shot, outcome: 'steal' }), ['steal']);
  assert.deepEqual(cuesOf({ ...shot, outcome: 'block' }), ['block']);
});
