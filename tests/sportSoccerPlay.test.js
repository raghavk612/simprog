// Soccer's match preview as data (src/sports/soccer/stage/play.js): the move is sound and ends in the net. These
// tests were moved here from tests/sportStage.test.js with their bodies unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleActor, sampleBall, playProblems } from '../src/sports/stage/track.js';
import { PITCH, GOAL } from '../src/sports/soccer/stage/pitch.js';
import {
  soccerPlay,
  BOUNDS as SOCCER_BOUNDS,
  BEATS as SOCCER_BEATS,
} from '../src/sports/soccer/stage/play.js';

/* ---- The play ---- */

for (const [sport, play, bounds] of [['soccer', soccerPlay(), SOCCER_BOUNDS]]) {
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

test('soccer’s move ends in the net: keepers on their lines, each pass arrives at a Kang, the shot goes in', () => {
  const play = soccerPlay(),
    keepers = play.actors.filter(a => a.keeper);
  assert.deepEqual(keepers.map(k => k.team).sort(), ['kangs', 'opponent']);
  for (const k of keepers)
    assert.ok(Math.abs(k.keys[0].x) > PITCH.long / 2 - PITCH.box.deep, 'in his own area');
  const last = sampleBall(play.ball, SOCCER_BEATS.goal + 0.5).at;
  assert.ok(
    last[0] > PITCH.long / 2 && last[0] < PITCH.long / 2 + GOAL.deep,
    'over the line, inside the net',
  );
  assert.ok(Math.abs(last[2]) < GOAL.wide / 2 && last[1] < GOAL.high, 'between the posts and under the bar');
  for (const seg of play.ball.filter(s => s.feet)) {
    const who = play.actors.find(a => a.id === seg.feet);
    assert.equal(who.team, 'kangs', 'the Kangs keep the ball');
  }
});
