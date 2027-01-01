// A compiled scene on the stage: each frame it reads the scene at a moment (../motion: sampleScene) and puts every
// athlete and the ball where the scene has them. There is no motion logic here: an athlete's root carries his place
// and the way he faces, his pose carries everything else (the hips' own lean and height included), and a man who is
// hit, in the air or on the turf is then laid on it by ./ground.js, on his real skin: the scene has his trunk and legs
// on the turf already, and what is left under it (an arm reaching past his body) is turned up onto it.
import { applyPose, newFrame, sampleScene } from '../motion/index.js';
import { putBall } from './ballView.js';
import { grounding } from './ground.js';

/**
 * @param {object} o
 * @param {object} o.perf a compiled scene (../motion compileScene)
 * @param {Array<{ root: object, joints: object }>} o.rigs the athlete built for each of `perf.actors`, in order,
 *   already in the scene (or in a trick's or a drill's own group: the scene's coordinates are that group's)
 * @param {{ mesh: object }} [o.ball] the sport's ball
 * @param {Array<object>} [o.blobs] a soft shadow under each athlete, for the levels where none is cast
 * @returns {{ frame: (t: number, dt?: number, options?: object) => object, dispose: () => void }}
 */
export function buildPerformer({ perf, rigs, ball = null, blobs = null }) {
  if (rigs.length !== perf.actors.length)
    throw new Error(`a performer needs a rig for each of the scene's ${perf.actors.length} actors`);
  const frame = newFrame(perf);
  // (on the model's own skin: the scene has him on the turf to the centimetre, and this must leave him there)
  for (const rig of rigs) rig.settle ??= grounding(rig, { skinned: true });
  return {
    /** Everyone and the ball at moment `t`. `dt` more than nothing lets a frame that holds a contact show it;
     *  `settleAll` lays every athlete on the turf, not only those in the air or down (a check asks for it). */
    frame(t, dt = 0, { settleAll = false } = {}) {
      sampleScene(perf, t, dt, frame);
      for (let i = 0; i < rigs.length; i++) {
        const rig = rigs[i],
          fa = frame.actors[i];
        rig.root.position.set(fa.x, 0, fa.z);
        rig.root.rotation.y = fa.yaw;
        applyPose(rig.joints, fa.pose);
        // (anyone who is hit, in the air or down: the scene rests his trunk and legs on the turf, and his arms are
        // laid on it here, on his real skin: ../motion/body.js)
        if (settleAll || fa.mode !== 'up' || fa.reacting > 0) rig.settle();
        if (blobs?.[i]) blobs[i].position.y = 0.012 - rig.root.position.y;
      }
      if (ball) putBall(ball, frame.ball.p, frame.ball.q);
      return frame;
    },
    dispose() {
      for (const rig of rigs) delete rig.settle;
    },
  };
}
