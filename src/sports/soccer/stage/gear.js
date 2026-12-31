// Soccer's Gear scene (the Shop's Gear panel): a Kang on the turntable, a foot on the ball.
import { buildGearScene } from '../../stage/showcase.js';
import { soccerLook, teamPalettes } from '../../stage/kit.js';
import { heroFootOnBall } from '../../stage/poses.js';
import { buildSoccerBall } from './pitch.js';

const kangs = () => teamPalettes().kangs;
export function gearScene() {
  return buildGearScene({
    look: soccerLook(kangs(), { number: 10, skin: 3, hair: 2 }),
    pose: heroFootOnBall,
    prop(rig, table) {
      const ball = buildSoccerBall();
      ball.mesh.position.set(-0.17, ball.radius, 0.24);
      table.add(ball.mesh);
    },
  });
}
