// The football field in motion (src/ui/field2d/football.js, footballDraw.js, footballPlay.js): every fixture play
// painted while it is being drawn, not only at rest; the ball in the air over its shadow; the drive chart's live row;
// the defender breaking on a pass he picks off; the words a play resolves with; and the cells under the field before
// the first play and on the far side of midfield. The paint is read from a stand-in 2D context that records every
// fill, stroke and word with its colour and alpha, as tests/field2dDraw.test.js reads it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { football, footballScene } from '../src/ui/field2d/football.js';
import { actorsAt, playResult, playRoles, travel } from '../src/ui/field2d/footballPlay.js';
import { playBar } from '../src/ui/field2d/driveChart.js';
import { makeLabel } from '../src/ui/field2d/labels.js';
import { PALETTE_NAMES } from '../src/ui/field2d/palette.js';
import { footballLayout } from '../src/ui/field2d/geometry.js';

const fixture = JSON.parse(
  fs.readFileSync(new URL('./fixtures/footballEvents.json', import.meta.url), 'utf8'),
);
const { events } = fixture;
const PHONE_PX = 364;
const LAPTOP_PX = 948;
const COLORS = Object.freeze(Object.fromEntries(PALETTE_NAMES.map(name => [name, name])));
const env = {
  teams: fixture.teams,
  label: makeLabel(),
  up: s => s.toUpperCase(),
  playerOf: id => fixture.players[id] ?? null,
};
const at = (x, t, a, y = 26) => ({ x, y, t, a });

// A 2D context that keeps a list of what was painted: { op, fillStyle, strokeStyle, globalAlpha, font, box | text }.
function recorder() {
  const calls = [],
    saved = [];
  let state = {
      fillStyle: '',
      strokeStyle: '',
      globalAlpha: 1,
      font: '10px serif',
      lineWidth: 1,
      textAlign: 'start',
      textBaseline: 'alphabetic',
      lineCap: 'butt',
      lineJoin: 'miter',
    },
    path = [];
  const px = () => Number(/([\d.]+)px/.exec(state.font)[1]);
  const box = () => {
    const xs = path.map(p => p[0]),
      ys = path.map(p => p[1]),
      x = Math.min(...xs),
      y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  };
  const record = (op, extra) => calls.push({ op, ...state, ...extra });
  const c = {
    calls,
    save: () => saved.push({ ...state }),
    restore: () => (state = saved.pop() ?? state),
    beginPath: () => (path = []),
    moveTo: (x, y) => path.push([x, y]),
    lineTo: (x, y) => path.push([x, y]),
    arcTo: (x1, y1, x2, y2) => path.push([x1, y1], [x2, y2]),
    arc: (x, y, r) => path.push([x - r, y - r], [x + r, y + r]),
    ellipse: (x, y, rx, ry) => path.push([x - rx, y - ry], [x + rx, y + ry]),
    quadraticCurveTo: (cx, cy, x, y) => path.push([x, y]),
    bezierCurveTo: (a, b, c2, d, x, y) => path.push([x, y]),
    closePath() {},
    clip() {},
    setTransform() {},
    clearRect() {},
    translate() {},
    rotate() {},
    setLineDash() {},
    fill: () => record('fill', { box: box() }),
    stroke: () => record('stroke', { box: box() }),
    fillRect: (x, y, w, h) => record('fillRect', { box: { x, y, w, h } }),
    strokeRect: (x, y, w, h) => record('strokeRect', { box: { x, y, w, h } }),
    fillText: (text, x, y) => record('fillText', { text: String(text), x, y, px: px() }),
    strokeText: (text, x, y) => record('strokeText', { text: String(text), x, y, px: px() }),
    measureText: text => ({ width: String(text).length * px() * 0.6 }),
  };
  for (const key of Object.keys(state))
    Object.defineProperty(c, key, {
      get: () => state[key],
      set: value => {
        state = { ...state, [key]: value };
      },
    });
  return c;
}

/** The frame the view hands the renderer `time` seconds into the last of `played`, while it is being drawn. */
function frameAt(played, time, { width = PHONE_PX, ...rest } = {}) {
  const event = played.at(-1),
    plan = football.plan(event);
  return {
    width,
    height: football.heightFor(width),
    model: football.model(played),
    env,
    event,
    pathTime: time,
    resolved: time >= plan.decidedAt,
    atRest: false,
    fade: 1,
    sinceResolved: Math.max(0, time - plan.decidedAt),
    reduced: false,
    situation: null,
    colors: COLORS,
    display: 'Display',
    body: 'Body',
    scale: 1,
    highContrast: false,
    ...rest,
  };
}
function paintAt(played, time, options) {
  const c = recorder(),
    frame = frameAt(played, time, options);
  football.draw(c, frame);
  return { calls: c.calls, frame, layout: footballLayout(frame.width, frame.height) };
}

test('every fixture play paints at its start, mid-play, as it resolves and at its end, in palette colours only', () => {
  // Arrange
  const allowed = new Set([...PALETTE_NAMES, '']);
  for (const [i, event] of events.entries()) {
    const played = events.slice(0, i + 1),
      { duration, decidedAt } = football.plan(event);
    for (const time of [0, duration / 3, decidedAt, duration]) {
      for (const options of [{}, { width: LAPTOP_PX, highContrast: true, reduced: true, scale: 1.3 }]) {
        // Act
        const { calls } = paintAt(played, time, options);
        // Assert
        for (const call of calls) {
          assert.ok(allowed.has(call.fillStyle), `play ${event.n}: fill ${call.fillStyle}`);
          assert.ok(allowed.has(call.strokeStyle), `play ${event.n}: stroke ${call.strokeStyle}`);
          if (call.text !== undefined) assert.doesNotMatch(call.text, /undefined|NaN/);
          if (call.box)
            for (const v of Object.values(call.box)) assert.ok(Number.isFinite(v), `play ${event.n}`);
        }
      }
    }
  }
});

test('a pass in the air is drawn lifted off its shadow; a run on the ground casts none', () => {
  // Arrange: play 2 is thrown at 1.9 s and caught at 3.1 s; play 1 is a run
  const pass = events.slice(0, 3),
    run = events.slice(0, 2),
    shadow = calls =>
      calls.filter(
        c => c.op === 'fill' && c.fillStyle === 'ball-edge' && Math.abs(c.globalAlpha - 0.35) < 1e-9,
      );
  // Act
  const flying = paintAt(pass, 2.5, { width: LAPTOP_PX }),
    carried = paintAt(run, 2, { width: LAPTOP_PX });
  // Assert
  assert.ok(footballScene(flying.frame).ball.h > 0, 'the ball is off the ground');
  assert.equal(shadow(flying.calls).length, 1, 'its shadow is drawn on the turf');
  assert.equal(shadow(carried.calls).length, 0);
});

test('while a play is drawn the drive chart lights its row; at rest it does not', () => {
  // Arrange
  const played = events.slice(0, 4),
    lit = ({ calls, layout }) =>
      calls.filter(
        c =>
          c.op === 'fillRect' &&
          c.fillStyle === 'ink' &&
          Math.abs(c.globalAlpha - 0.07) < 1e-9 &&
          c.box.y >= layout.chart.y &&
          c.box.y <= layout.chart.y + layout.chart.h,
      );
  // Act
  const drawing = paintAt(played, 1),
    resting = paintAt(played, 1, { atRest: true });
  // Assert
  assert.equal(lit(drawing).length, 1);
  assert.equal(lit(resting).length, 0);
});

test('before the first play the field is idle: no ball, no players, no result, and the cells say so', () => {
  // Arrange
  const frame = { ...frameAt(events.slice(0, 1), 0), model: football.model([]), event: null };
  // Act
  const scene = footballScene(frame),
    c = recorder();
  football.draw(c, frame);
  const cells = football.cells(frame),
    summary = football.summary(frame);
  // Assert
  assert.equal(scene.idle, true);
  assert.equal(scene.ball, null);
  assert.deepEqual(scene.bars, []);
  assert.deepEqual(
    cells.map(cell => cell.value),
    ['–', '–', env.label('field2d.none')],
  );
  assert.match(summary, new RegExp(env.label('field2d.aria.waiting')));
  assert.ok(c.calls.length > 0, 'the field itself is still drawn');
});

test('the picked-off pass: the defender breaks on the ball until the pick, then carries it back', () => {
  // Arrange: play 8 is intercepted at 3 s
  const event = events[8];
  // Act
  const roles = playRoles(event),
    before = actorsAt(event, 2).find(a => a.role === 'defender'),
    meeting = actorsAt(event, 3).find(a => a.role === 'defender'),
    after = actorsAt(event, 4).find(a => a.role === 'defender');
  // Assert
  assert.deepEqual(
    roles.map(r => r.role),
    ['passer', 'defender', 'tackler'],
  );
  assert.equal(before.ball, false, 'not his ball yet');
  assert.equal(meeting.ball, false);
  const pick = event.path.find(p => p.a === 'intercept');
  assert.ok(Math.hypot(meeting.x - pick.x, meeting.y - pick.y) < 1e-9, 'he is at the pick as it happens');
  assert.equal(after.ball, true, 'then he runs it back');
});

test('a play with no path has no actors, and roles the engine names itself are taken as they are', () => {
  // Arrange
  const named = {
    side: 'home',
    kind: 'run',
    path: [at(20, 0, 'snap')],
    roles: [{ id: 9, role: 'carrier', team: 'home' }],
  };
  // Act + Assert
  assert.deepEqual(actorsAt({ side: 'home', kind: 'run', path: [] }, 1), []);
  assert.deepEqual(playRoles(named), named.roles);
  assert.deepEqual(
    playRoles({ side: 'home', kind: 'run', path: [at(20, 0, 'snap')] }),
    [],
    'no players listed',
  );
});

test('a two-point try is drawn as the run or the pass it was; a pass try has a passer and a receiver', () => {
  // Arrange
  const passTry = {
      side: 'away',
      kind: 'two-point',
      players: [1, 2, 3],
      path: [at(97, 0, 'snap'), at(95, 1, 'throw'), at(100, 2, 'catch'), at(100, 2.2, 'score')],
    },
    runTry = { ...passTry, path: [at(97, 0, 'snap'), at(100, 1.5, 'score')] };
  // Act + Assert
  assert.deepEqual(
    playRoles(passTry).map(r => `${r.role}:${r.team}`),
    ['passer:away', 'receiver:away', 'tackler:home'],
  );
  assert.deepEqual(
    playRoles(runTry).map(r => r.role),
    ['carrier', 'tackler'],
  );
});

test('a pass that hits the ground: the receiver arrives where it lands, the tackler has nobody to bring down', () => {
  // Arrange: play 3 falls incomplete at 3.5 s
  const event = events[3],
    end = event.path.find(p => p.a === 'incomplete');
  // Act
  const receiver = actorsAt(event, end.t).find(a => a.role === 'receiver'),
    early = actorsAt(event, 0).find(a => a.role === 'receiver');
  // Assert
  assert.ok(Math.hypot(receiver.x - end.x, receiver.y - end.y) < 1e-9);
  assert.equal(receiver.ball, false);
  assert.notDeepEqual([early.x, early.y], [end.x, end.y], 'he started elsewhere, wider');
});

test('the words a play resolves with: no gain, a gain, a loss, a sack, a kick and a punt measured from the snap', () => {
  // Arrange
  const play = (kind, gain, path, extra = {}) => ({ side: 'home', kind, gain, yardLine: 30, path, ...extra });
  const bar = event => playBar(event, { home: 0, away: 0 });
  const said = event => playResult(event, bar(event));
  // Act + Assert
  assert.equal(said(play('run', 0, [at(30, 0, 'snap'), at(30, 2, 'tackle')])).key, 'field2d.result.noGain');
  assert.deepEqual(said(play('run', 7, [at(30, 0, 'snap'), at(37, 2, 'tackle')])).params, { n: 7 });
  assert.equal(said(play('run', -3, [at(30, 0, 'snap'), at(27, 2, 'tackle')])).key, 'field2d.result.loss');
  assert.equal(said(play('sack', -6, [at(30, 0, 'snap'), at(24, 2, 'sack')])).key, 'field2d.result.sack');
  assert.equal(
    said(play('kickoff', 0, [at(40, 0, 'kick'), at(95, 4, 'field'), at(70, 7, 'tackle')], { yardLine: 40 }))
      .params.n,
    55,
  );
  assert.equal(
    said(play('punt', 0, [at(30, 0, 'snap'), at(30, 1, 'punt'), at(72, 5, 'faircatch')])).params.n,
    42,
  );
  assert.equal(
    said(play('run', 4, [at(30, 0, 'snap'), at(34, 2, 'tackle')], { down: 4, toGo: 6 })).key,
    'field2d.result.downs',
  );
  assert.equal(said(play('safety', 0, [at(2, 0, 'snap'), at(-1, 2, 'safety')])).key, 'field2d.result.safety');
  assert.equal(
    said(play('pat', 0, [at(97, 0, 'snap'), at(97, 1, 'kick'), at(110, 2, 'miss')])).key,
    'field2d.result.noGood',
  );
});

test('the ball travels on the ground, in the air off a throw, a kick or a punt, and is set down at a spot', () => {
  // Arrange
  const from = a => ({ x: 0, y: 0, t: 0, a }),
    to = a => ({ x: 40, y: 0, t: 2, a });
  // Act + Assert
  assert.equal(travel(from('snap'), to('tackle'), 40).mode, 'ground');
  assert.equal(travel(from('throw'), to('catch'), 40).mode, 'air');
  assert.ok(travel(from('punt'), to('field'), 40).peak > travel(from('throw'), to('catch'), 40).peak);
  assert.equal(travel(from('kick'), to('good'), 1).peak, 5, 'a short kick still clears the line');
  assert.equal(travel(from('tackle'), to('spot'), 10).mode, 'jump');
});

test('the cells read the far side of midfield from the other team’s goal, and say midfield at the 50', () => {
  // Arrange
  const base = frameAt(events.slice(0, 2), 0, { atRest: true });
  const cellsAt = (yardLine, phase = 'scrimmage', extra = {}) =>
    football.cells({
      ...base,
      situation: { phase, side: 'home', down: 2, toGo: 4, yardLine, goal: false, ...extra },
    });
  // Act
  const far = cellsAt(70),
    half = cellsAt(50),
    goal = cellsAt(96, 'scrimmage', { toGo: 4, goal: true }),
    kick = cellsAt(35, 'kickoff'),
    tryCells = cellsAt(97, 'try');
  // Assert
  assert.equal(far[1].value, env.label('field2d.ballOn', { team: fixture.teams.away.short, yard: 30 }));
  assert.equal(half[1].value, env.label('field2d.midfield'));
  assert.match(
    goal[0].value,
    new RegExp(env.label('field2d.downGoal', { down: env.label('field2d.down2') })),
  );
  assert.equal(kick[0].value, env.label('field2d.kickoff'));
  assert.equal(tryCells[0].value, env.label('field2d.try'));
});

test('an event with no place on the field shows the last play as it ended', () => {
  // Arrange: a timeout after the kickoff
  const played = [
    ...events.slice(0, 1),
    { n: 1, side: 'home', kind: 'timeout', clock: { period: 1, sec: 600 } },
  ];
  const frame = { ...frameAt(events.slice(0, 1), 0), model: football.model(played), event: played.at(-1) };
  // Act
  const scene = footballScene(frame),
    snapshot = football.snapshot(frame);
  // Assert
  assert.equal(scene.idle, false);
  assert.equal(snapshot.n, 1, 'the frame’s own event is named');
  assert.equal(snapshot.ball?.x, scene.ball?.x, 'the ball where the kickoff left it');
  assert.equal(scene.result?.key, 'field2d.result.kick', 'the kickoff’s result stands');
});

test('a drive of one play is counted in the singular; the legend names its six keys', () => {
  // Arrange: the kickoff and home’s first run of 6 yards, at rest
  const frame = frameAt(events.slice(0, 2), 3.3, { atRest: true, resolved: true });
  // Act
  const cells = football.cells(frame);
  // Assert
  assert.equal(
    cells[2].value,
    `${fixture.teams.home.short} · ${env.label('field2d.driveOne', { yards: 6 })}`,
  );
  assert.deepEqual(
    football.legend(env).map(k => k.id),
    ['play', 'loss', 'kick', 'turnover', 'score', 'penalty'],
  );
});

test('wherever across the field a run is stopped, the result plate never covers the carrier’s name', () => {
  // Arrange: a run tackled at every yard across the field, on a phone, a laptop and a squat box, at two text sizes
  const plates = calls => {
    const chips = calls.filter(c => c.op === 'fill' && c.fillStyle === 'chip');
    return {
      name: chips.find(c => Math.abs(c.globalAlpha - 0.88) < 1e-9)?.box ?? null,
      result: chips.find(c => c.globalAlpha === 1)?.box ?? null,
    };
  };
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const sizes = [
    { width: PHONE_PX },
    { width: LAPTOP_PX },
    { width: LAPTOP_PX, height: 170 },
    { width: LAPTOP_PX, height: 170, scale: 2 },
  ];
  let checked = 0;
  for (let y = 1; y <= 52; y += 1) {
    const run = {
      n: 0,
      side: 'home',
      kind: 'run',
      yardLine: 30,
      gain: 6,
      down: 1,
      toGo: 10,
      players: [2, 105],
      score: { home: 0, away: 0 },
      path: [at(30, 0, 'snap', y), at(36, 2, 'tackle', y)],
    };
    for (const size of sizes) {
      // Act
      const { calls } = paintAt([run], 2, { ...size, sinceResolved: 5 });
      const { name, result } = plates(calls);
      // Assert
      assert.ok(name && result, `both plates are drawn (y ${y})`);
      assert.equal(overlap(name, result), false, `y ${y} at ${JSON.stringify(size)}`);
      checked++;
    }
  }
  assert.equal(checked, 52 * sizes.length);
});

test('a frame with no text scale draws at 1x; players the roster does not know are dots with no number or name', () => {
  // Arrange: play 2 (a completed pass) after the catch, on a laptop where the dots are big enough for numbers
  const played = events.slice(0, 3),
    draw = playerOf => {
      const c = recorder();
      football.draw(c, {
        ...frameAt(played, 3.5, { width: LAPTOP_PX }),
        scale: undefined,
        env: { ...env, playerOf },
      });
      return c.calls;
    };
  // Act
  const known = draw(env.playerOf),
    unknown = draw(() => null),
    atOne = recorder();
  football.draw(atOne, { ...frameAt(played, 3.5, { width: LAPTOP_PX }), scale: 1 });
  // Assert
  assert.deepEqual(known, atOne.calls, 'no scale given: painted exactly as at 1x');
  const words = calls => calls.filter(x => x.op === 'fillText').map(x => x.text),
    namePlates = calls => calls.filter(x => x.op === 'fill' && Math.abs(x.globalAlpha - 0.88) < 1e-9);
  assert.equal(namePlates(known).length, 1, 'the receiver is named');
  assert.equal(namePlates(unknown).length, 0, 'nobody to name');
  assert.ok(words(unknown).length < words(known).length, 'no jersey numbers on the dots');
  assert.ok(words(known).includes(String(fixture.players[3].number)));
});

test('a play with a line of scrimmage and no path is drawn without a ball, even on a very wide canvas', () => {
  // Arrange
  const played = [{ n: 0, side: 'home', kind: 'run', yardLine: 40, gain: 3, down: 1, toGo: 10, path: [] }];
  // Act
  const { calls } = paintAt(played, 0, { width: 2400 });
  // Assert
  assert.equal(calls.filter(c => c.fillStyle === 'ball').length, 0, 'no ball to draw');
  assert.ok(calls.length > 0);
});
