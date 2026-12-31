// Football's Gear scene (the Shop's Gear panel): a Kang on the turntable with the ball.
import { buildGearScene } from '../../stage/showcase.js';
import { footballLook, teamPalettes } from '../../stage/kit.js';
import { heroCarry } from '../../stage/poses.js';
import { buildFootball } from './field.js';

const kangs = () => teamPalettes().kangs;
export function gearScene() {
  return buildGearScene({
    look: footballLook(kangs(), { number: 8, skin: 3 }),
    pose: heroCarry,
    prop(rig) {
      const ball = buildFootball();
      ball.mesh.position.set(0.02, -0.33, 0.07);
      ball.mesh.rotation.set(-0.3, 0.2, 0);
      rig.joints.rArm.elbow.add(ball.mesh);
    },
  });
}
