// The Gear scene and the huddle (src/sports/stage/showcase.js), without a page. This test was moved here from
// tests/sportStage.test.js with its body unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../src/sports/stage/poses.js';
import { footballLook, soccerLook, teamPalettes } from '../src/sports/stage/kit.js';
import { buildGearScene, buildHuddleScene, huddleCall } from '../src/sports/stage/showcase.js';

const names = root => {
  const out = [];
  root.traverse(o => out.push(o.name));
  return out;
};
const count = (root, name) => names(root).filter(n => n === name).length;

test('the Gear scene turns one player on the turntable; the huddle is eight who break with a hand in', () => {
  const kangs = teamPalettes().kangs,
    gear = buildGearScene({ look: soccerLook(kangs), pose: P.heroFootOnBall }),
    huddle = buildHuddleScene({ lookOf: (i, number) => footballLook(kangs, { number }) });
  const view = { t: 0, dt: 0, width: 300, height: 570, shot: { place: 'panel', focus: [0.5, 0.5] } };
  gear.frame(view);
  const table = gear.scene.children.find(o => o.getObjectByName('athlete') && o.name !== 'athlete'),
    at = table.rotation.y;
  gear.frame({ ...view, t: 3 });
  assert.ok(table.rotation.y > at, 'the turntable turns');
  assert.equal(gear.scene.background, null, 'the panel shows behind it');
  assert.equal(count(huddle.scene, 'athlete'), 8);
  huddle.frame(view);
  huddle.frame({ ...view, width: 390, height: 300 });
  assert.equal(huddleCall(0), 0);
  assert.ok(huddleCall(6.2) > 0.9, 'hands in');
  assert.equal(huddleCall(7), 0, 'and back to the huddle');
});
