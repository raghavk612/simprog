// Football's match preview as data and on the stage (src/sports/football/stage/play.js): the play is sound, lines up
// legally and is caught; a cast puts it on the field; the match scene dresses it for the next opponent. These tests
// were moved here from tests/sportStage.test.js with their bodies unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { footballLook, teamPalettes } from '../src/sports/stage/kit.js';
import { sampleActor, sampleBall, playProblems } from '../src/sports/stage/track.js';
import { buildCast } from '../src/sports/stage/cast.js';
import { buildMatchScene, nextOpponent } from '../src/sports/stage/match.js';
import { buildFootballField, buildFootball, YD } from '../src/sports/football/stage/field.js';
import {
  footballPlay,
  sidelines,
  BOUNDS as FOOTBALL_BOUNDS,
  BEATS,
} from '../src/sports/football/stage/play.js';

const names = root => {
  const out = [];
  root.traverse(o => out.push(o.name));
  return out;
};
const count = (root, name) => names(root).filter(n => n === name).length;

/* ---- The play ---- */

for (const [sport, play, bounds] of [['football', footballPlay(), FOOTBALL_BOUNDS]]) {
  test(`${sport}’s play is sound: eleven a side on the field, no one faster than a sprinter, the ball always somewhere`, () => {
    assert.deepEqual(playProblems(play, bounds), []);
    for (const team of ['kangs', 'opponent'])
      assert.equal(play.actors.filter(a => a.team === team).length, 11, team);
    assert.equal(new Set(play.actors.map(a => a.id)).size, 22, 'ids are each player’s own');
    for (const a of play.actors) assert.equal(a.keys.at(-1).t, play.duration, `${a.id} is placed to the end`);
  });

  test(`${sport}’s players never stand in one another: a body’s width apart at every moment`, () => {
    for (let t = 0; t <= play.duration; t += 0.1) {
      const at = play.actors.map(a => ({ id: a.id, ...sampleActor(a, t) }));
      for (let i = 0; i < at.length; i++)
        for (let j = i + 1; j < at.length; j++) {
          const d = Math.hypot(at[i].x - at[j].x, at[i].z - at[j].z);
          assert.ok(d > 0.55, `${at[i].id} and ${at[j].id} are ${d.toFixed(2)} m apart at ${t.toFixed(1)}s`);
        }
    }
  });
}

test('football lines up legally: seven Kangs on the line, the defense across it, and the pass is caught', () => {
  const play = footballPlay(),
    los = play.actors.find(a => a.id === 'C').keys[0].x,
    start = team => play.actors.filter(a => a.team === team).map(a => a.keys[0]);
  assert.ok(
    start('kangs').every(k => k.x <= los + 1e-9),
    'the offense is behind the ball',
  );
  assert.ok(
    start('opponent').every(k => k.x > los),
    'the defense is across it',
  );
  assert.equal(start('kangs').filter(k => k.x === los).length, 7, 'seven on the line');
  // the ball leaves the quarterback and comes down where the split end is
  const air = play.ball.find(s => s.t0 === BEATS.release),
    catcher = sampleActor(
      play.actors.find(a => a.id === 'X'),
      BEATS.catch,
    );
  assert.ok(Math.hypot(air.to[0] - catcher.x, air.to[2] - catcher.z) < 0.5, 'thrown to where he is');
  assert.deepEqual(sampleBall(play.ball, BEATS.catch + 0.1), { held: 'X' });
  const end = sampleActor(
    play.actors.find(a => a.id === 'X'),
    play.duration,
  );
  assert.ok(end.x > 50 * YD && end.x < 60 * YD, 'he finishes in the end zone');
  assert.equal(
    sidelines()
      .filter(b => b.team === 'kangs')
      .every(b => b.z < -FOOTBALL_BOUNDS[1]),
    true,
  );
});

test('a cast puts every actor and the ball where the play has them, and the same moment twice is the same', () => {
  const play = footballPlay(),
    palettes = teamPalettes('Woodinville'),
    cast = buildCast(play, a => footballLook(palettes[a.team], { number: a.number }), buildFootball());
  assert.equal(cast.cast.length, 22);
  cast.pose(BEATS.catch + 1);
  const carrier = cast.group.getObjectByName('actor-X'),
    ball = cast.group.getObjectByName('ball');
  assert.ok(ball.position.distanceTo(carrier.position) < 1.6, 'the ball is in the carrier’s hand');
  assert.ok(ball.position.y > 0.6, 'off the ground');
  const once = cast.group.children.map(o => o.position.toArray());
  cast.pose(BEATS.catch + 1);
  assert.deepEqual(
    cast.group.children.map(o => o.position.toArray()),
    once,
  );
  cast.pose(BEATS.release + 0.7);
  assert.ok(ball.position.y > 3, 'the pass is in the air');
});

/* ---- The scene ---- */

test('the match scene builds its cast for the season’s next opponent, and a frame places camera and players', () => {
  // Arrange
  const scene = buildMatchScene({
    ground: { halfLength: 62, halfWidth: 32 },
    field: buildFootballField(),
    play: footballPlay(),
    lookOf: (a, palettes) => footballLook(palettes[a.team], { number: a.number }),
    makeBall: buildFootball,
    shots: [({ focus }) => ({ eye: [focus.x, 20, 50], look: [focus.x, 0, 0], v: 24, h: 40 })],
    stillAt: 6,
    bystanders: sidelines(),
  });
  const state = { week: 1, schedule: [{ opponent: 'Bothell' }, { opponent: 'Hazen' }] };
  assert.equal(nextOpponent(state), 'Hazen');
  assert.equal(nextOpponent(null), '');

  // Act
  scene.setContext({ state });
  scene.frame({
    t: 6,
    dt: 0,
    width: 1366,
    height: 768,
    shot: { place: 'title', focus: [0.7, 0.5] },
    still: true,
    low: false,
  });

  // Assert
  assert.equal(count(scene.scene, 'cast'), 1);
  assert.equal(scene.scene.getObjectByName('bystanders').children.length, sidelines().length);
  assert.ok(Math.abs(scene.camera.aspect - 1366 / 768) < 1e-9);
  assert.equal(scene.camera.position.y, 20);
  assert.ok(scene.camera.view?.enabled, 'the action is moved right of the title’s menu');
  const first = scene.scene.getObjectByName('cast');
  scene.setContext({ state });
  assert.equal(scene.scene.getObjectByName('cast'), first, 'the same opponent keeps the cast');
  scene.setContext({ state: { ...state, week: 0 } });
  assert.notEqual(scene.scene.getObjectByName('cast'), first, 'another opponent dresses a new one');
  assert.equal(count(scene.scene, 'cast'), 1, 'and the old one is gone');
});
