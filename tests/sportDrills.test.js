// Football's and soccer's playable drills (src/sports/drills, src/sports/<sport>/drills): the run every drill is
// played as, each drill's own scoring, what a result trains in Prep, the 3D scenes built without a canvas, and the
// words in seven languages.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import {
  practiceOf,
  sportDrill,
  hasSportDrill,
  sportDrillWords,
  trainDrilled,
} from '../src/sports/screens.js';
import {
  AUTO,
  SET_S,
  startRun,
  tick,
  press,
  setAim,
  aimAt,
  pointerAims,
  nudge,
  scoreOf,
  resultOf,
  playThrough,
  solver,
} from '../src/sports/drills/run.js';
import { pathAt, pathLength, arc } from '../src/sports/drills/geom.js';
import { GAMES as FOOTBALL } from '../src/sports/football/drills/games.js';
import { GAMES as SOCCER } from '../src/sports/soccer/drills/games.js';
import { passing, receiverAt, flightOf } from '../src/sports/football/drills/passing.js';
import { shed, blockerShift, gapOpen } from '../src/sports/football/drills/shed.js';
import {
  kick,
  needleAt,
  powerAt,
  powerNeeded,
  aimRoom,
  UPRIGHTS_M,
} from '../src/sports/football/drills/kick.js';
import { finishing, keeperAt, keeperDive, loadOf, GOAL } from '../src/sports/soccer/drills/finishing.js';
import { through, runnerAt, defenderAt, offside } from '../src/sports/soccer/drills/through.js';
import { keeper } from '../src/sports/soccer/drills/keeper.js';
import { SCENES as FOOTBALL_SCENES } from '../src/sports/football/drills/scenes.js';
import { SCENES as SOCCER_SCENES } from '../src/sports/soccer/drills/scenes.js';
import { buildSaves, buildSportSaves } from '../scripts/fixtures.mjs';
import en from '../src/i18n/locales/en.js';

const root = new URL('..', import.meta.url).pathname;
const ALL = [...Object.values(FOOTBALL), ...Object.values(SOCCER)];
const at = key => key.split('.').reduce((o, k) => o?.[k], en);
const kinds = run => run.outcomes.map(o => o.kind);
// The run with its clock running, `play` seconds into attempt 0.
const live = (game, play = 0, opts) => tick(tick(startRun(game, opts), SET_S), play || 1e-6);

/* ---- The run ---- */

test('a run: each attempt sets, plays, flies and shows its result, and the drill ends after the last', () => {
  let run = startRun(passing);
  assert.equal(run.phase, 'set');
  assert.equal(press(run), run, 'nothing can be thrown before the clock runs');
  run = tick(run, SET_S);
  assert.equal(run.phase, 'aim');
  const plan = passing.solve(run.layout);
  run = tick(setAim(run, plan.aim), plan.at[0]);
  run = press(run);
  assert.equal(run.phase, 'flight');
  assert.equal(press(run), run, 'the ball is away: a second press does nothing');
  assert.deepEqual(scoreOf(run).made, 0, 'it is scored as it arrives');
  run = tick(run, run.shot.flight);
  assert.equal(run.phase, 'result');
  assert.deepEqual(kinds(run), ['caught']);
  run = tick(run, 5);
  assert.equal(run.phase, 'set');
  assert.equal(run.i, 1);
  assert.ok(Object.isFrozen(run) && Object.isFrozen(run.outcomes));
  const done = playThrough(passing, () => ({}));
  assert.equal(done.phase, 'done');
  assert.equal(tick(done, 1), done);
  assert.equal(done.outcomes.length, passing.reps);
});

test('the score: enough made passes, all made is perfect, and a drill not played is neither', () => {
  for (const game of ALL) {
    const perfect = resultOf(playThrough(game, solver(game))),
      none = resultOf(playThrough(game, () => ({})));
    assert.deepEqual(perfect, { passed: true, perfect: true, made: game.reps, total: game.reps }, game.id);
    assert.deepEqual(none, { passed: false, perfect: false, made: 0, total: game.reps }, game.id);
    assert.ok(game.need >= 3 && game.need < game.reps, `${game.id}: some may be missed, not most`);
  }
  // just enough: the first `need` attempts made, the rest left
  const some = playThrough(shed, run => (run.i < shed.need ? solver(shed)(run) : {}));
  assert.deepEqual(resultOf(some), { passed: true, perfect: false, made: 3, total: 5 });
  const short = playThrough(shed, run => (run.i < shed.need - 1 ? solver(shed)(run) : {}));
  assert.equal(resultOf(short).passed, false);
  assert.deepEqual(AUTO, { skipped: true, passed: true, perfect: false, made: 0, total: 0 });
});

test('every attempt of every drill can be made, with the timing assist too, and a drill lasts under a minute', () => {
  for (const game of ALL)
    for (const assist of [false, true]) {
      let seconds = 0;
      const play = solver(game),
        run = playThrough(game, r => ((seconds += 1 / 60), play(r)), { assist });
      assert.ok(
        run.outcomes.every(o => o.made),
        `${game.id}${assist ? ' with assist' : ''}: ${kinds(run)}`,
      );
      assert.ok(seconds > 15 && seconds < 60, `${game.id}: ${seconds.toFixed(1)} s played well`);
      let idle = 0;
      playThrough(game, () => ((idle += 1 / 60), {}), { assist });
      assert.ok(idle > 20 && idle < 60, `${game.id}: ${idle.toFixed(1)} s left alone`);
    }
});

test('a drill is the same every time: no random number, and the same play gives the same run', () => {
  const real = Math.random;
  Math.random = () => assert.fail('a drill drew a random number');
  try {
    for (const game of ALL)
      assert.deepEqual(
        kinds(playThrough(game, solver(game))),
        kinds(playThrough(game, solver(game))),
        game.id,
      );
  } finally {
    Math.random = real;
  }
});

test('the timing assist gives more room: slower runners, a wider catch, a longer gap, slower meters, a slower keeper', () => {
  const pair = game => [game.rep(0, {}), game.rep(0, { assist: true })];
  let [a, b] = pair(passing);
  assert.ok(b.speed < a.speed && b.catch > a.catch && b.clock > a.clock);
  [a, b] = pair(shed);
  assert.ok(b.span[1] - b.span[0] > a.span[1] - a.span[0]);
  [a, b] = pair(kick);
  assert.ok(b.aimS > a.aimS && b.powerS > a.powerS);
  [a, b] = pair(finishing);
  assert.ok(b.keeper.mps < a.keeper.mps);
  [a, b] = pair(through);
  assert.ok(b.speed < a.speed && b.meet > a.meet);
  [a, b] = pair(keeper);
  assert.ok(b.flight > a.flight && b.save > a.save);
});

/* ---- Geometry ---- */

test('a path: where a runner is along it, the way he heads, and its end', () => {
  const path = [
    [0, 0],
    [10, 0],
    [10, 5],
  ];
  assert.equal(pathLength(path), 15);
  assert.deepEqual(pathAt(path, 4), { x: 4, z: 0, face: Math.PI / 2, moving: true });
  const turned = pathAt(path, 12);
  assert.deepEqual([turned.x, turned.z, turned.face, turned.moving], [10, 2, 0, true]);
  const end = pathAt(path, 99);
  assert.deepEqual([end.x, end.z, end.moving], [10, 5, false]);
  assert.deepEqual(arc([0, 0, 0], [10, 0, 4], 0.5, 3), [5, 3, 2]);
});

/* ---- Football ---- */

test('passing: a throw is caught where the receiver will be, long or behind elsewhere, and never in the zone', () => {
  const layout = passing.rep(2), // (the straight route: further along it is still his way)
    plan = passing.solve(layout),
    [t0] = plan.at,
    good = passing.resolve(layout, [t0], plan.aim);
  assert.equal(good.kind, 'caught');
  assert.ok(Math.abs(good.flight - flightOf(plan.aim)) < 1e-9);
  // five metres further along his way, and five behind him
  const face = receiverAt(layout, t0 + good.flight).face,
    along = d => ({ x: plan.aim.x + Math.sin(face) * d, z: plan.aim.z + Math.cos(face) * d });
  assert.equal(passing.resolve(layout, [t0], along(4)).kind, 'long');
  assert.equal(passing.resolve(layout, [t0], along(-4)).kind, 'behind');
  assert.equal(passing.resolve(layout, [t0], { x: layout.zone.x, z: layout.zone.z }).kind, 'picked');
  assert.equal(passing.expire(layout, [], plan.aim).kind, 'late');
  // every route crosses or ends by a zone or a chaser: a ball to a man standing at his route's end is broken up
  const curl = passing.rep(4),
    stop = curl.path.at(-1),
    late = passing.resolve(curl, [curl.clock - 0.3], { x: stop[0], z: stop[1] });
  assert.equal(late.kind, 'broken');
  // the aim stays on the field, and the keys move it a step up the screen (up the field) and across
  assert.deepEqual(passing.clamp(layout, { x: 99, z: -99 }), { x: 34, z: -21 });
  const moved = passing.moved(layout, { x: 10, z: 0 }, 1, -1);
  assert.ok(moved.x > 10 && moved.z > 0);
});

test('shedding: the gap opens after the blocker commits, on one side, and only then and there can he be beaten', () => {
  for (let i = 0; i < shed.reps; i++) {
    const layout = shed.rep(i),
      [from, to] = layout.span,
      mid = (from + to) / 2;
    assert.ok(from > layout.tell && to < layout.clock);
    assert.equal(shed.resolve(layout, [mid], { side: layout.gap }).kind, 'shed');
    assert.equal(shed.resolve(layout, [mid], { side: -layout.gap }).kind, 'wrong');
    assert.equal(shed.resolve(layout, [from - 0.05], { side: layout.gap }).kind, 'early');
    assert.equal(shed.expire(layout, [], { side: layout.gap }).kind, 'late');
    assert.equal(gapOpen(layout, mid), true);
    assert.equal(gapOpen(layout, layout.tell), false);
    // he steps away from the gap, and a jab before it opens nothing
    assert.equal(Math.sign(blockerShift(layout, to)), -layout.gap);
    for (const jab of layout.feints) {
      assert.ok(Math.abs(blockerShift(layout, jab.t + 0.15)) > 0.3, 'a jab is seen');
      assert.equal(gapOpen(layout, jab.t + 0.15), false);
      assert.equal(shed.resolve(layout, [jab.t + 0.15], { side: layout.gap }).kind, 'early');
    }
  }
  // a pointer on either half of the picture, and an arrow key, name a side
  assert.deepEqual(shed.aimFrom(shed.rep(0), { x: 1, z: -0.4 }), { side: -1 });
  assert.deepEqual(shed.moved(shed.rep(0), { side: 0 }, 1, 0), { side: 1 });
  assert.equal(shed.keyGo, true);
});

test('kicking: the needle sets the line and the bar the carry; short, wide either way, wild at full power, or good', () => {
  for (let i = 0; i < kick.reps; i++) {
    const layout = kick.rep(i),
      [t1, t2] = kick.solve(layout).at,
      good = kick.resolve(layout, [t1, t2]);
    assert.equal(good.kind, 'good', `${layout.yards} yards`);
    assert.ok(Math.abs(good.needle) < 0.05 && good.power >= powerNeeded(layout));
    assert.ok(Math.abs(good.wide) < UPRIGHTS_M / 2);
    // too little on it
    const weak = kick.resolve(layout, [t1, t1 + 0.02]);
    assert.equal(weak.kind, 'short');
    // the needle at either end
    const quarter = layout.aimS / 4;
    assert.equal(kick.resolve(layout, [quarter, quarter + (t2 - t1)]).kind, 'wideRight');
    assert.equal(kick.resolve(layout, [quarter * 3, quarter * 3 + (t2 - t1)]).kind, 'wideLeft');
    assert.ok(aimRoom(layout) > 0.3, 'the longest kick still has room');
  }
  // the longer the kick, the less room off line and the more power it needs
  const near = kick.rep(0),
    far = kick.rep(4);
  assert.ok(aimRoom(far) < aimRoom(near) && powerNeeded(far) > powerNeeded(near));
  assert.ok(powerNeeded(far) < 0.92, 'the longest kick can be made below the wild end');
  // at full power a needle that would have been inside is wide
  const edge = aimRoom(far) * 0.8,
    t1 = (Math.asin(edge) / (Math.PI * 2)) * far.aimS;
  assert.ok(Math.abs(needleAt(far, t1) - edge) < 1e-9);
  assert.equal(kick.resolve(far, [t1, t1 + far.powerS / 2]).kind, 'wideRight');
  assert.equal(powerAt(far, far.powerS / 2), 1);
  const [aim, power] = kick.meters(far, [], 0.2);
  assert.deepEqual([aim.kind, aim.live, power.kind, power.live], ['needle', true, 'fill', false]);
  assert.equal(kick.meters(far, [0.2], 0.4)[1].live, true);
});

/* ---- Soccer ---- */

test('finishing: a hard low shot to the corner the keeper is leaving scores; soft is saved, too hard flies over', () => {
  const layout = finishing.rep(0),
    plan = finishing.solve(layout),
    [t1, t2] = plan.at,
    goal = finishing.resolve(layout, [t1, t2], plan.aim);
  assert.equal(goal.kind, 'goal');
  assert.ok(goal.load > 0.6 && goal.load < 0.82);
  // straight at him, and a tap with no load on it
  assert.equal(finishing.resolve(layout, [t1, t2], { z: keeperAt(layout, t2), y: 1 }).kind, 'saved');
  assert.equal(finishing.resolve(layout, [t1, t1 + 0.05], plan.aim).kind, 'saved');
  // the frame
  assert.equal(finishing.resolve(layout, [t1, t2], { z: GOAL.wide / 2 + 0.3, y: 0.5 }).kind, 'wide');
  assert.equal(finishing.resolve(layout, [t1, t2], { z: 0, y: GOAL.high + 0.3 }).kind, 'over');
  // loaded to the full, a ball aimed under the bar rises over it
  const high = { z: plan.aim.z, y: 2 };
  assert.notEqual(finishing.resolve(layout, [t1, t2], high).kind, 'over');
  assert.equal(finishing.resolve(layout, [t1, t1 + 2], high).kind, 'over');
  assert.equal(loadOf(2), 1);
  // a shot still held when the clock runs out is let go; one never begun is none
  assert.equal(finishing.expire(layout, [], plan.aim).kind, 'late');
  assert.notEqual(finishing.expire(layout, [layout.clock - 0.7], plan.aim).kind, 'late');
  // the keeper goes towards the ball, no further than it, and not before he has seen it
  assert.equal(keeperDive(layout, goal, 0), goal.keeper);
  const end = keeperDive(layout, goal, 1);
  assert.ok(Math.abs(end - goal.to.z) < Math.abs(goal.keeper - goal.to.z));
  assert.equal(finishing.hold, true);
  assert.equal(finishing.steps, 2);
});

test('the through ball: beyond the line, between the defenders, to a runner still onside as it is played', () => {
  for (let i = 0; i < through.reps; i++) {
    const layout = through.rep(i),
      plan = through.solve(layout),
      [t0] = plan.at,
      made = through.resolve(layout, [t0], plan.aim);
    assert.equal(made.kind, 'through', `pass ${i + 1}`);
    assert.ok(plan.aim.x > layout.line, 'it is played past the line');
    assert.equal(offside(layout, t0), false);
    assert.equal(through.resolve(layout, [t0], { x: layout.line - 2, z: plan.aim.z }).kind, 'short');
    assert.equal(through.resolve(layout, [t0], { x: plan.aim.x + 9, z: plan.aim.z }).kind, 'astray');
    // played once he is past the line, it is offside wherever it goes
    assert.equal(through.resolve(layout, [layout.clock - 0.05], plan.aim).kind, 'offside');
    assert.equal(through.expire(layout, [], plan.aim).kind, 'late');
    assert.ok(runnerAt(layout, 0).x < layout.line, 'he starts onside');
    assert.ok(runnerAt(layout, layout.clock).x > layout.line);
  }
  // straight at a defender it is cut out, where he then is
  const layout = through.rep(0),
    def = defenderAt(layout, 0, 1),
    k = 2,
    cut = through.resolve(layout, [0.3], { x: def.x * k, z: def.z * k });
  assert.equal(cut.kind, 'cut');
  assert.equal(cut.cutBy, 0);
  assert.ok(cut.flight < through.resolve(layout, [0.3], { x: def.x * k, z: 15 }).flight);
});

test('goalkeeping: the gloves trail where they are sent, and save what they reach in time', () => {
  for (let i = 0; i < keeper.reps; i++) {
    const layout = keeper.rep(i);
    assert.equal(keeper.expire(layout, [], layout.to).kind, 'saved');
    assert.equal(keeper.expire(layout, [], keeper.aim0(layout)).kind, 'goal', 'standing still saves nothing');
    assert.ok(Math.abs(layout.clock - layout.fire - layout.flight) < 1e-9);
  }
  // a keeper who waits to see it struck, then takes a quarter of a second to move, still gets there
  const first = keeper.rep(0);
  let run = setAim(live(keeper, first.fire + 0.25), first.to);
  assert.notDeepEqual(run.aim, run.want, 'the gloves are not there at once');
  while (run.phase === 'aim') run = tick(run, 1 / 60);
  assert.deepEqual(kinds(run), ['saved']);
  // sent too late, they do not arrive
  run = setAim(live(keeper, first.clock - 0.05), first.to);
  while (run.phase === 'aim') run = tick(run, 1 / 60);
  assert.deepEqual(kinds(run), ['goal']);
  // nothing is pressed: a press changes nothing
  run = live(keeper, 0.5);
  assert.equal(press(run), run);
  // the keys move the gloves between six places, right on the screen being the keeper's left
  const layout = keeper.rep(4),
    home = keeper.aim0(layout),
    right = keeper.moved(layout, home, 1, 0);
  assert.ok(right.z < 0);
  assert.ok(keeper.moved(layout, right, 0, -1).y > keeper.moved(layout, right, 0, 1).y);
  assert.deepEqual(keeper.moved(layout, right, 1, 0), right, 'no further than the post');
  // every shot is within a save's reach of one of the six places, so the keys can make it
  for (let i = 0; i < keeper.reps; i++) {
    const shot = keeper.rep(i);
    let aim = keeper.aim0(shot);
    aim = keeper.moved(shot, aim, shot.to.z < 0 ? 1 : -1, 0);
    aim = keeper.moved(shot, aim, 0, shot.to.y > 1.1 ? -1 : 1);
    assert.equal(keeper.expire(shot, [], aim).kind, 'saved', `shot ${i + 1} by the keys`);
  }
});

test('a pointer and the keys aim only while an attempt can still be aimed', () => {
  let run = live(finishing, 0.5);
  run = aimAt(run, { x: 0, y: 99, z: -99 });
  assert.deepEqual(run.aim, { z: -5, y: 3.4 }, 'kept in bounds');
  run = nudge(run, 1, 0);
  assert.ok(run.aim.z > -5);
  run = press(run);
  assert.equal(run.steps.length, 1, 'the shot is being loaded');
  assert.equal(run.phase, 'aim');
  run = press(tick(run, 0.7));
  assert.equal(run.phase, 'flight');
  assert.equal(aimAt(run, { x: 0, y: 1, z: 0 }), run);
  assert.equal(nudge(run, 1, 0), run);
});

/* ---- Prep ---- */

test('three sessions of each sport open a drill, by its own names, and basketball’s open none of these', () => {
  const hoops = buildSaves(root).mid;
  for (const [sport, games] of [
    ['football', FOOTBALL],
    ['soccer', SOCCER],
  ]) {
    const s = buildSportSaves(root, sport).mid,
      entry = sportById(sport),
      mount = () => () => {};
    assert.deepEqual(Object.keys(games), ['shooting', 'defense', 'bond']);
    assert.deepEqual(practiceOf(s).game, Object.keys(games));
    assert.equal(practiceOf(s).drills, false, 'none is one of basketball’s drills');
    for (const key of practiceOf(s).sessions) {
      const has = Object.hasOwn(games, key);
      assert.equal(hasSportDrill(s, key), has, key);
      assert.equal(sportDrill(s, key, { ...entry, drill: mount }), has ? mount : null, key);
      assert.ok(!has || E.plans[key], `${key} is a session the engine trains`);
    }
    // before its chunk has registered the mount there is none, and the session runs as planned
    assert.equal(sportDrill(s, 'shooting', { ...entry, drill: undefined }), null);
    assert.ok(!entry.noTrophies.includes('perfectDrill'), 'a perfect drill can be earned');
    assert.equal(new Set(Object.values(games).map(g => g.id)).size, 3);
  }
  assert.equal(hasSportDrill(hoops, 'shooting'), false);
  assert.equal(sportDrill(hoops, 'shooting'), null);
});

test('a result trains as basketball’s does: a pass runs the session, a perfect one with the bonus, a miss nothing', () => {
  for (const sport of ['football', 'soccer']) {
    const fresh = () => structuredClone(buildSportSaves(root, sport).mid),
      skill = s => s.players.reduce((sum, p) => sum + p.skill, 0),
      morale = s => s.players.reduce((sum, p) => sum + p.morale, 0);
    const planned = fresh(),
      passed = fresh(),
      perfect = fresh(),
      missed = fresh(),
      auto = fresh();
    E.train(planned, 'shooting');
    assert.equal(
      trainDrilled(E.train, passed, 'shooting', { passed: true, perfect: false, made: 3, total: 5 }),
      true,
    );
    assert.equal(
      trainDrilled(E.train, perfect, 'shooting', { passed: true, perfect: true, made: 5, total: 5 }),
      true,
    );
    assert.equal(
      trainDrilled(E.train, missed, 'shooting', { passed: false, perfect: false, made: 1, total: 5 }),
      false,
    );
    assert.equal(trainDrilled(E.train, auto, 'shooting', { ...AUTO, perfect: true }), true);
    assert.deepEqual(passed.players, planned.players, 'a pass is the session as planned');
    assert.deepEqual(auto.players, planned.players, 'a drill not played is never a perfect one');
    assert.deepEqual(missed, fresh(), 'a miss changes nothing');
    assert.ok(skill(perfect) > skill(passed), 'a perfect drill adds skill');
    assert.ok(morale(perfect) > morale(passed), '... and morale');
    assert.equal(perfect.log[0].p?.perfect ?? perfect.ripples?.at(-1)?.p?.perfect, true);
  }
  assert.deepEqual(sportDrillWords({ passed: false }), {
    msg: 'sportDrills.missed',
    badge: 'sportDrills.badgeMissed',
  });
  assert.equal(sportDrillWords({ passed: true, perfect: true }).msg, 'sportDrills.perfect');
  assert.equal(sportDrillWords({ passed: true, perfect: false }).badge, 'sportDrills.badgePassed');
});

/* ---- The pictures ---- */

test('every drill’s 3D scene is built without a canvas and places everyone at every moment of a run', () => {
  for (const [games, scenes] of [
    [FOOTBALL, FOOTBALL_SCENES],
    [SOCCER, SOCCER_SCENES],
  ])
    for (const game of Object.values(games)) {
      const scene = scenes[game.id]({ low: true });
      assert.ok(scene.scene && scene.camera && scene.space, game.id);
      let frames = 0;
      const look = run => {
        scene.frame(run, { t: frames / 30, dt: 1 / 30 });
        for (const tall of [false, true]) {
          const { eye, look: to, v, h } = scene.eye(tall, run);
          assert.ok([...eye, ...to, v, h].every(Number.isFinite), `${game.id}: the camera`);
          scene.view({ eye, look: to, v, h }, tall ? 390 : 1184, 437);
        }
        scene.space.traverse(o => {
          assert.ok(
            [o.position.x, o.position.y, o.position.z, o.rotation.x, o.rotation.y, o.rotation.z].every(
              Number.isFinite,
            ),
            `${game.id}: ${o.name || o.type} is nowhere at frame ${frames}`,
          );
        });
        frames += 1;
      };
      // played well, left alone, and (where a drill has more than one way to miss) played badly
      const play = solver(game);
      playThrough(game, run => (look(run), play(run)), { step: 1 / 30 });
      playThrough(game, run => (look(run), {}), { step: 1 / 30 });
      playThrough(game, run => (look(run), { press: run.play > 0.2 }), { step: 1 / 30 });
      assert.ok(frames > 900, `${game.id}: ${frames} frames`);
    }
});

/* ---- The words ---- */

test('the drills’ strings: seven languages with the same keys and placeholders, applied, and every key a drill builds', async () => {
  const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8'),
    strings = JSON.parse(read('../src/sports/drills/strings.json')),
    locales = ['en', 'es', 'zh', 'fr', 'ja', 'it', 'hi'],
    keys = Object.keys(strings.en),
    holes = text => [...text.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]).sort();
  assert.deepEqual(Object.keys(strings), locales);
  for (const locale of locales) {
    const pack = (await import(`../src/i18n/locales/${locale}.js`)).default;
    assert.deepEqual(Object.keys(strings[locale]), keys, `${locale} has the English keys`);
    for (const key of keys) {
      assert.match(key, /^sportDrills\./);
      assert.deepEqual(holes(strings[locale][key]), holes(strings.en[key]), `${locale} ${key}`);
      assert.equal(
        key.split('.').reduce((o, k) => o?.[k], pack),
        strings[locale][key],
        `${locale} ${key} is applied`,
      );
      assert.doesNotMatch(strings[locale][key], /[<>]/, `${locale} ${key}: no markup`);
      if (locale !== 'en' && strings.en[key].length > 12)
        assert.notEqual(strings[locale][key], strings.en[key], `${locale} ${key} is translated`);
    }
    assert.deepEqual(
      Object.keys(pack.sportDrills).length > 0 && flatKeys(pack.sportDrills).sort(),
      keys.map(k => k.slice('sportDrills.'.length)).sort(),
      `${locale} has no drill string its source lacks`,
    );
  }
  // every key the page builds: each drill's own words, its buttons, its meters and each way an attempt can end
  const need = [
    'chip',
    'play',
    'auto',
    'autoNote',
    'rep',
    'passed',
    'perfect',
    'missed',
    'badgePassed',
    'badgeMissed',
  ];
  for (const game of ALL) {
    for (const part of ['name', 'goal', 'how', 'scene', 'tip', 'keys']) need.push(`${game.id}.${part}`);
    for (const b of game.buttons ?? (game.steps === 0 ? [] : [{ id: 'go' }]))
      need.push(b.id === 'go' ? `${game.id}.go` : b.id);
    for (const m of game.meters?.(game.rep(0), [], 0) ?? []) need.push(`meter.${m.id}`);
    const seen = new Set();
    for (const player of [
      solver(game),
      () => ({}),
      run => ({ press: run.play > 0.2 }),
      run => ({ press: true }),
    ])
      for (const o of playThrough(game, player).outcomes) seen.add(o.kind);
    for (const kind of seen) need.push(`${game.id}.said.${kind}`);
    for (const key of keys.filter(k => k.startsWith(`sportDrills.${game.id}.said.`)))
      need.push(key.slice('sportDrills.'.length));
  }
  for (const key of need) assert.equal(typeof at(`sportDrills.${key}`), 'string', key);
  assert.deepEqual(
    keys.filter(k => !need.includes(k.slice('sportDrills.'.length))),
    [],
    'every string is used',
  );
  // Prep's note names the three sessions and no longer says there are none
  for (const sport of ['football', 'soccer']) {
    assert.match(at(`${sport}.prep.note`), /playable 3D drill/);
    assert.doesNotMatch(at(`${sport}.prep.note`), /not in this build|no mini-game/);
  }
});
function flatKeys(o, prefix = '') {
  return Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'string' ? [`${prefix}${k}`] : flatKeys(v, `${prefix}${k}.`),
  );
}

test('every way an attempt can end has its words, found by playing each drill every way a model allows', () => {
  const said = {
    passing: ['caught', 'long', 'behind', 'broken', 'picked', 'late'],
    shed: ['shed', 'early', 'wrong', 'late'],
    kick: ['good', 'short', 'wideLeft', 'wideRight', 'late'],
    finishing: ['goal', 'saved', 'wide', 'over', 'late'],
    through: ['through', 'cut', 'astray', 'short', 'offside', 'late'],
    keeper: ['saved', 'goal'],
  };
  for (const game of ALL) {
    assert.deepEqual(
      Object.keys(at(`sportDrills.${game.id}.said`)).sort(),
      [...said[game.id]].sort(),
      game.id,
    );
    assert.equal(typeof at(`sportDrills.${game.id}.name`), 'string');
  }
});

test('only a drill a pointer aims waits for the pointer to lift: a kick, which has nothing to aim, plays as it comes down', () => {
  const aims = Object.fromEntries(
    [...Object.values(FOOTBALL), ...Object.values(SOCCER)].map(game => [
      game.id,
      pointerAims(startRun(game)),
    ]),
  );
  assert.deepEqual(aims, {
    passing: true,
    shed: true,
    kick: false,
    finishing: true,
    keeper: true,
    through: true,
  });
});
