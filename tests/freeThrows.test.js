// Free throws and dead balls in the gym (src/freeThrows.js, src/arena/playback.js): a play carrying the rules' `ft` is
// followed by its free throws (the shooter at the line, the lane spaces filled as NFHS has them, everyone else behind the
// arc; bounces, set and shot per attempt, each make or miss on the ball's own flight), and a turnover that is not a steal
// stops on the whistle instead of being stolen. Plays from before the rules are untouched, and the board never shows a
// free throw before its ball has gone through.
import './motionStore.js'; // (each play simulated once for this code: tests/motionStore.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { presentClip, CLIP_SECONDS, BALL, MOTION_VERSION } from '../src/basketball.js';
import { SPACE } from '../src/motion.js';
import {
  freeThrowScene,
  freeThrowFrame,
  freeThrowSpots,
  deadBallScene,
  deadBallFrame,
  shownScore,
  COURT,
  cutStart,
} from '../src/freeThrows.js';
import { commentaryText, feedLines } from '../src/narrative.js';
import { callPlay, feedRows } from '../src/ui/views/playFeed.js';
import { gym, step } from './playbackHarness.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const fouled = (ft, team = 'home', extra = {}) => ({
  team,
  kind: 'drive',
  player: 'Shooter',
  jersey: 4,
  lane: 1,
  contest: 'tight',
  outcome: ft.att === 1 ? 'made' : 'miss',
  points: (ft.att === 1 ? 2 : 0) + ft.made,
  foul: { kind: 'shooting', by: 1, name: 'Fouler', team: team === 'home' ? 'away' : 'home' },
  ft,
  v: MOTION_VERSION,
  ...extra,
});

/* Seeded possessions from real games: the first whose home play (or away play) matches `want`. */
function findEvent(want, side = 0, seeds = 40) {
  for (let seed = 1; seed <= seeds; seed++) {
    const s = E.createGame(data, 'FT', 'standard', seed);
    E.autoLineup(s);
    E.startMatch(s);
    while (s.match) {
      const e = E.possession(s);
      if (e.plays?.length === 2 && want(e.plays[side])) return e;
    }
  }
  return null;
}

test('a play without free throws has no scene, and plays from before the rules are shown as they are', () => {
  const plain = { team: 'home', kind: 'pullup', outcome: 'made', points: 2, v: 2 };
  assert.equal(freeThrowScene(plain), null);
  assert.equal(freeThrowScene({ ...plain, foul: { kind: 'common', name: 'X', team: 'away' } }), null);
  assert.equal(presentClip(plain), plain); // the very same object: replayed exactly
  assert.equal(deadBallScene(presentClip(plain)), null);
  const steal = { ...plain, outcome: 'steal', points: 0 };
  assert.equal(presentClip(steal), steal);
});

test('freeThrowScene: att attempts with made successes, in order, each its own routine', () => {
  for (const [att, made] of [
    [1, 0],
    [1, 1],
    [2, 0],
    [2, 1],
    [2, 2],
    [3, 0],
    [3, 2],
    [3, 3],
  ])
    for (const team of ['home', 'away']) {
      const sc = freeThrowScene(fouled({ att, made }, team));
      assert.ok(sc, `${att}/${made}`);
      assert.equal(sc.attempts.length, att);
      assert.equal(sc.attempts.filter(a => a.made).length, made);
      let t = 0;
      for (const [k, a] of sc.attempts.entries()) {
        assert.equal(a.t0, t, 'each attempt starts where the last one ended');
        assert.equal(a.last, k === att - 1);
        assert.ok(a.t0 < a.release && a.release < a.arrive && a.arrive < a.end, 'bounces, set, shot, result');
        // the bounces come before the set: the ball is dribbled, then gathered
        assert.ok(a.release - a.bounce >= 2 * 0.45, 'two bounces before the set');
        t = a.end;
      }
      assert.ok(Math.abs(sc.duration - t) < 1e-9);
      const per = sc.duration / att;
      assert.ok(per >= 2.2 && per <= 3.2, `${att} attempts: ${per.toFixed(2)} s each`);
      // the made ones are drawn as made: the count goes up as each ball goes through, never before
      const end = sc.attempts.at(-1).end;
      assert.equal(freeThrowFrame(sc, 0).made, 0);
      assert.equal(freeThrowFrame(sc, end).made, made);
      for (const a of sc.attempts) {
        const before = freeThrowFrame(sc, a.arrive - 1e-3).made,
          after = freeThrowFrame(sc, a.arrive + 1e-3).made;
        assert.equal(after - before, a.made ? 1 : 0);
      }
    }
});

test('the lineup is legal: shooter behind the line, at most eight on the lane spaces and nobody in the lane', () => {
  for (const team of ['home', 'away']) {
    const sc = freeThrowScene(fouled({ att: 2, made: 1 }, team)),
      dir = team === 'home' ? 1 : -1,
      o = team === 'home' ? 0 : 5,
      spots = freeThrowSpots(sc);
    assert.equal(spots.length, 10);
    const sh = spots[o];
    assert.equal(sh.role, 'shooter');
    assert.ok(dir * sh.x < COURT.line, 'the shooter is behind the free-throw line');
    assert.ok(dir * sh.x > COURT.line - 0.6, '...and right at it');
    assert.ok(Math.abs(sh.z) < 0.01, '...in the middle of it');
    const lane = spots.filter(s => s.role === 'lane'),
      off = lane.filter(s => s.offense).length;
    assert.ok(lane.length <= 8 && lane.length >= 6, `${lane.length} on the lane`);
    // NFHS: the spaces nearest the basket go to the defense, at most two to the shooting team
    assert.equal(lane.length - off, 4);
    assert.equal(off, 2);
    for (const s of lane) {
      assert.ok(Math.abs(s.z) > COURT.laneHalf + 0.2, 'outside the lane line');
      assert.ok(
        dir * s.x > COURT.line && dir * s.x < COURT.baseline,
        'along the lane, between the line and the baseline',
      );
    }
    for (const s of spots.filter(s => s.role === 'arc')) {
      const fromRim = Math.hypot(s.x - dir * COURT.rimX, s.z);
      assert.ok(fromRim > COURT.arc + 0.2, 'behind the three-point line');
      assert.ok(dir * s.x < COURT.line, 'behind the free-throw line extended');
    }
    assert.equal(spots.filter(s => s.role === 'shooter').length, 1);
    // everyone on his own spot, a body's width from everyone else
    for (let i = 0; i < 10; i++)
      for (let j = i + 1; j < 10; j++)
        assert.ok(Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z) >= SPACE.min, `${i}-${j}`);
    // the lineup holds as the shot goes up
    const f = freeThrowFrame(sc, sc.attempts[0].release - 0.01);
    for (const [i, a] of f.actors.entries())
      if (spots[i].role === 'lane') assert.ok(Math.abs(a.z) > COURT.laneHalf + 0.2);
  }
});

test('the ball: dribbled, shot from the line, through the rim when made and off it when missed', () => {
  const sc = freeThrowScene(fouled({ att: 2, made: 1 })),
    rim = { x: COURT.rimX, y: BALL.rim, z: 0 };
  for (const a of sc.attempts) {
    const bounce = freeThrowFrame(sc, a.bounce + 0.25);
    assert.equal(bounce.holder, 0, 'the shooter has it');
    assert.ok(bounce.dribble, 'and bounces it');
    const up = freeThrowFrame(sc, a.release + 0.05);
    assert.ok(up.flying && up.holder === -1, 'in the air after the release');
    const at = freeThrowFrame(sc, a.arrive).ball;
    if (a.made) assert.ok(Math.hypot(at.x - rim.x, at.y - rim.y, at.z - rim.z) < 0.02, 'into the rim');
    else assert.ok(Math.hypot(at.x - rim.x, at.z - rim.z) > 0.12, 'on the iron');
    const after = freeThrowFrame(sc, a.arrive + 0.3).ball;
    if (a.made)
      assert.ok(Math.hypot(after.x - rim.x, after.z - rim.z) < 0.05 && after.y < rim.y, 'down the net');
  }
  // a missed last free throw is rebounded: the defense has it at the end
  const miss = freeThrowScene(fouled({ att: 2, made: 0 })),
    end = freeThrowFrame(miss, miss.duration);
  assert.ok(end.holder >= 5, 'a defender holds the rebound');
});

test('a turnover that is not a steal stops on the whistle; the other team gets the ball', () => {
  for (const to of ['travel', 'pass', 'shotclock', 'offensive']) {
    const c = { team: 'home', kind: 'pullup', outcome: 'turnover', to, points: 0, v: MOTION_VERSION },
      shown = presentClip(c);
    assert.notEqual(shown.outcome, 'steal', `${to}: not shown as a steal`);
    assert.equal(shown.source, c);
    const sc = deadBallScene(shown);
    assert.ok(sc, to);
    assert.ok(sc.at > 0 && sc.at < CLIP_SECONDS * 0.6, 'the play stops before the shot');
    assert.ok(sc.duration >= 1 && sc.duration <= 2);
    const start = Array.from({ length: 10 }, (_, i) => ({
        x: i - 5,
        z: i % 2 ? 2 : -2,
        vx: 3,
        vz: 0,
        yaw: 0,
      })),
      f0 = deadBallFrame(sc, 0, start, { ball: { x: -5, y: 1, z: -2 }, holder: 0 }),
      f1 = deadBallFrame(sc, sc.duration, start, { ball: { x: -5, y: 1, z: -2 }, holder: 0 });
    assert.equal(f0.holder, to === 'pass' ? -1 : 0);
    // everyone pulls up: no one moves in the last part of it
    const late = deadBallFrame(sc, sc.duration - 0.2, start, { ball: { x: -5, y: 1, z: -2 }, holder: 0 });
    for (let i = 0; i < 10; i++)
      assert.ok(Math.hypot(late.actors[i].x - f1.actors[i].x, late.actors[i].z - f1.actors[i].z) < 1e-6);
    if (to === 'pass') assert.ok(Math.abs(f1.ball.z) > COURT.sideline, 'the bad pass goes out of bounds');
    else assert.ok(f1.holder >= 5, 'the defense has the ball after the whistle');
  }
  // a steal is still a steal
  const st = { team: 'home', kind: 'pullup', outcome: 'steal', points: 0, v: MOTION_VERSION };
  assert.equal(deadBallScene(presentClip(st)), null);
});

test('shownScore: the board adds each free throw as it is drawn, and old plays as they always were', () => {
  const e = { home: 20, points: 4, visitor: 18, away: 3 };
  // no free throws pending: the old arithmetic
  assert.deepEqual(shownScore(e, 0, false, [0, 0]), { home: 16, away: 15 });
  assert.deepEqual(shownScore(e, 0, true, [0, 0]), { home: 20, away: 15 });
  assert.deepEqual(shownScore(e, 1, false, [0, 0]), { home: 20, away: 15 });
  assert.deepEqual(shownScore(e, 1, true, [0, 0]), { home: 20, away: 18 });
  // two free throws of the home play still to be drawn, then one
  assert.deepEqual(shownScore(e, 0, true, [2, 0]), { home: 18, away: 15 });
  assert.deepEqual(shownScore(e, 0, true, [1, 0]), { home: 19, away: 15 });
});

/* A possession played on the Arena's playback (tests/playbackHarness.js): every frame's presentation. */
function playOut(event, max = 4000) {
  const g = gym(true, 1);
  g.score = (home, away) => (g.board = { home, away });
  g.play(event);
  const out = [];
  for (let k = 0; k < max && g.isPlaying(); k++) {
    step(g);
    const p = g.presentation();
    out.push({ ...p, scene: p.stoppage && !p.stoppage.done ? p.stoppage : null, board: g.board });
  }
  step(g);
  out.push({ ...g.presentation(), board: g.board });
  return { g, frames: out };
}

test('in the gym: the free throws follow the play, and the board never runs ahead of the ball', () => {
  const e = findEvent(p => p.ft?.att >= 2 && p.ft.made >= 1);
  assert.ok(e, 'a seeded possession with free throws');
  const { frames } = playOut(e),
    home = e.plays[0],
    fg = home.points - home.ft.made,
    base = e.home - e.points;
  const ft = frames.filter(f => f.scene?.kind === 'ft');
  assert.ok(ft.length > 0, 'a free-throw scene is drawn');
  const secs = ft.length / 60;
  assert.ok(secs >= home.ft.att * 2.2 - 0.1 && secs <= home.ft.att * 3.2 + 0.1, `${secs.toFixed(2)} s`);
  // during the scene the board shows the field goal and only the free throws already through the net
  assert.equal(ft[0].home, base + fg);
  for (const f of frames) {
    assert.ok(f.home <= e.home, 'never more than the play scored');
    assert.equal(f.board?.home ?? f.home, f.home, 'the 3D board shows what the bug shows');
  }
  let last = -Infinity;
  for (const f of frames) {
    assert.ok(f.home >= last, 'never goes back');
    last = f.home;
  }
  assert.equal(frames.at(-1).home, e.home, 'all of it once the free throws are over');
  assert.equal(frames.at(-1).away, e.visitor);
  assert.ok(
    ft.every(f => f.index === 0 && f.resolved && !f.done),
    'the play stays resolved and the possession going',
  );
  // the visitors' play comes after the free throws
  const after = frames.findIndex((f, k) => k > 0 && f.index === 1);
  assert.ok(after > frames.indexOf(ft.at(-1)));
});

test('in the gym: the last play of a possession can end on free throws too', () => {
  const e = findEvent(p => p.ft?.att >= 1, 1);
  assert.ok(e);
  const { g, frames } = playOut(e);
  const ft = frames.filter(f => f.scene?.kind === 'ft');
  assert.ok(ft.length > 0);
  assert.ok(ft.every(f => f.index === 1 && !f.done));
  assert.equal(frames.at(-1).away, e.visitor);
  assert.ok(!g.isPlaying());
  // the gym holds where the free throws left it (no jump back to the play's last frame)
  const before = g.people.map(p => p.position.clone());
  step(g);
  g.people.forEach((p, i) =>
    assert.ok(p.position.distanceTo(before[i]) < 1e-3, `${i}: ${p.position.distanceTo(before[i])}`),
  );
});

test('in the gym: a travel or shot-clock turnover stops on the whistle, then the visitors play', () => {
  const e = findEvent(p => p.outcome === 'turnover');
  assert.ok(e);
  const { frames } = playOut(e),
    dead = frames.filter(f => f.scene?.kind === 'whistle');
  assert.ok(dead.length > 0, 'a dead ball is drawn');
  assert.ok(dead.every(f => f.index === 0 && f.resolved));
  assert.notEqual(frames.find(f => f.index === 0)?.clip.outcome, 'steal');
  assert.ok(
    frames.some(f => f.index === 1 && f.resolved),
    'the visitors play on',
  );
});

/* A live game's state right after a possession whose play (side 0 home, 1 away) matches `want`: the possession and
   the match as the page has it then (its feed holds the possession's lines). */
function findLive(want, side = 0, seeds = 40) {
  for (let seed = 1; seed <= seeds; seed++) {
    const s = E.createGame(data, 'FT', 'standard', seed);
    E.autoLineup(s);
    E.startMatch(s);
    while (s.match) {
      const e = E.possession(s);
      if (s.match && e.plays?.length === 2 && want(e.plays[side])) return { e, m: structuredClone(s.match) };
    }
  }
  return null;
}
/* The free-throw sentence of a play: what its commentary says with them that it does not say without. */
function ftSentence(play) {
  const full = commentaryText(play),
    without = commentaryText({ ...play, points: play.points - play.ft.made, ft: undefined });
  assert.ok(
    full.startsWith(without) && full.length > without.length,
    'the commentary tells the free throws last',
  );
  return full.slice(without.length).trim();
}

test('the call and the play-by-play keep how the free throws went until the last one is at the rim', () => {
  for (const side of [0, 1]) {
    const found = findLive(p => p.ft?.att >= 2, side);
    assert.ok(found, `a seeded possession with free throws (side ${side})`);
    const { e, m } = found,
      play = e.plays[side],
      said = ftSentence(play),
      g = gym(true, 1);
    g.play(e);
    let ahead = 0,
      told = 0,
      held = 0;
    for (let k = 0; k < 5000 && g.isPlaying(); k++) {
      step(g);
      const p = g.presentation(),
        texts = [
          ...feedRows({ match: m, p, number: e.number, clips: g.clips }),
          ...feedRows({ replay: true, p, clips: g.clips }),
          p.resolved || p.ftHeld ? commentaryText(callPlay(p, g.clips).clip) : '',
        ].join('\n');
      const st = p.stoppage,
        drawn = st?.kind === 'ft' && p.index === side && st.shots >= play.ft.att;
      if (p.index === side && p.ftAhead) {
        ahead++;
        assert.ok(!texts.includes(said), `told before the free throws are drawn: ${texts}`);
        assert.ok(!(st?.kind === 'ft' && st.shots >= play.ft.att), 'ahead only while some are to come');
      }
      if (drawn) {
        told++;
        assert.ok(!p.ftAhead);
        assert.ok(texts.includes(said), 'told once the last one is at the rim');
      }
      if (p.ftHeld) {
        held++;
        assert.ok(
          commentaryText(callPlay(p, g.clips).clip).includes(said),
          'the call holds the Kangs’ free throws',
        );
      }
    }
    assert.ok(ahead > 0 && told > 0, `side ${side}: ${ahead} frames ahead, ${told} told`);
    if (side === 0) assert.ok(held >= 60, `the call holds them a second or more (${held} frames)`);
  }
  // the feed's own hold: only the play named, only its free throws
  const { e, m } = findLive(p => p.ft?.att >= 1);
  const full = feedLines(m),
    held = feedLines(m, { n: e.number, team: 'home' });
  const i = full.findIndex(x => x.includes(ftSentence(e.plays[0])));
  assert.ok(i >= 0);
  assert.ok(!held[i].includes(ftSentence(e.plays[0])));
  held.forEach((x, k) => k !== i && assert.equal(x, full[k]));
});

test('under the cut to the free-throw angle the shooter walks to the line; the ball comes back on a bounce pass', () => {
  const sc = freeThrowScene(fouled({ att: 2, made: 1 })),
    spots = freeThrowSpots(sc),
    // everyone far off: the shooter under the far side of the basket, moving fast
    start = spots.map((s, i) => ({ x: s.x + (i === 0 ? 4.8 : 2.5), z: s.z + 1.5, vx: 6, vz: 0, yaw: 0 })),
    from = cutStart(sc, start),
    places = freeThrowSpots(sc, start); // (who takes which place: nearest first)
  from.forEach((f, i) => {
    const d = Math.hypot(f.x - places[i].x, f.z - places[i].z);
    assert.ok(d <= (i === 0 ? 1.2 : 2) + 1e-9, `${i} starts near his place`);
  });
  // the shooter's pace on the way: a walk (under 3.2 units, about 3 m, a second)
  let top = 0;
  for (let t = 0.01; t < sc.attempts[0].bounce; t += 0.01) {
    const a = freeThrowFrame(sc, t - 0.01, start, { from }).actors[0],
      b = freeThrowFrame(sc, t, start, { from }).actors[0];
    top = Math.max(top, Math.hypot(b.x - a.x, b.z - a.z) / 0.01);
  }
  assert.ok(top < 3.2, `shooter at most ${top.toFixed(2)} u/s`);
  // between attempts the ball bounces once on the floor on its way back into his hands
  const A = sc.attempts[1];
  let low = Infinity;
  for (let t = A.t0; t < A.bounce; t += 0.005) low = Math.min(low, freeThrowFrame(sc, t).ball.y);
  assert.ok(low < BALL.floor + 0.01, `the pass back bounces (lowest ${low.toFixed(3)})`);
  const caught = freeThrowFrame(sc, A.bounce - 1e-3);
  assert.equal(caught.holder, 0, 'and he has it before he bounces it');
});
