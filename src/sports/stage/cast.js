// A play's cast on the stage: an athlete per actor (./athlete.js), moved and posed each frame from the play's data
// (./track.js), and the ball put where the play has it. Which pose an act is, is here; the poses are ./poses.js.
// A play that carries a compiled scene (`play.perf`: ../motion compileScene) is run through a performer
// (./perform.js) instead: every athlete and the ball are where the scene has them at that moment.
import * as THREE from 'three';
import { buildAthlete, blobShadow } from './athlete.js';
import { buildPerformer } from './perform.js';
import * as P from './poses.js';
import { sampleActor, sampleBall, MOVING } from './track.js';

const BLEND_S = 0.22; // one act eases into the next over this long
const TURN_PER_S = 9; // how fast a body comes round to a new heading, per second (an ease, not a snap)
const ACT_S = { throw: 0.55, kick: 0.45, reach: 0.5 }; // how long the acts that play once take

/** The pose of `act` for a sample of an actor (track.js sampleActor) at scene time `t`. */
export function poseOf(act, sample, t, seed = 0) {
  const once = ACT_S[act] ? Math.min(1, sample.since / ACT_S[act]) : 0;
  switch (act) {
    case 'run':
      return P.run(sample.stride, 1);
    case 'jog':
      return P.run(sample.stride * 1.25, 0.35);
    case 'carry':
      return P.carry(sample.stride, 1);
    case 'backpedal':
      return P.backpedal(sample.stride * 1.6);
    case 'ready':
      return P.ready(t, seed);
    case 'keeper':
      return P.ready(t, seed, 0.75);
    case 'threePoint':
      return P.threePoint(t, seed);
    case 'block':
      return P.block(t, seed);
    case 'set':
      return P.setToThrow(t);
    case 'throw':
      return P.throwing(once);
    case 'reach':
      return P.reach(sample.stride, once);
    case 'kick':
      return P.kick(once);
    case 'celebrate':
      return P.celebrate(t, seed);
    default:
      return P.stand(t, seed);
  }
}
/** An actor's pose at a moment: his act's, eased in from the one before. */
export function actorPose(sample, t, seed = 0) {
  const now = poseOf(sample.act, sample, t, seed);
  if (sample.since >= BLEND_S || sample.prev === sample.act) return now;
  // the act before, as it ended: its one-off motions finished
  const before = poseOf(sample.prev, { ...sample, since: 10 }, t, seed);
  return P.blend(before, now, P.ease(sample.since / BLEND_S));
}

const shortest = (from, to) => {
  const d = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
  return d < -Math.PI ? d + Math.PI * 2 : d;
};

/**
 * Builds a play's cast. `lookOf(actor)` gives each actor's kit; `ball` is the sport's ball: { mesh, radius,
 * fly(dir, spin) } (fly points it along its flight).
 * @returns {{ group: THREE.Group, pose: (t: number, opts?: object) => object, focus: THREE.Vector3 }}
 */
export function buildCast(play, lookOf, ball) {
  if (play.perf) return compiledCast(play, lookOf, ball);
  const group = new THREE.Group();
  group.name = 'cast';
  const cast = play.actors.map((actor, i) => {
    const rig = buildAthlete(lookOf(actor, i)),
      blob = blobShadow();
    rig.root.add(blob);
    rig.root.name = `actor-${actor.id}`;
    group.add(rig.root);
    return { actor, rig, blob, seed: i * 0.37, heading: null };
  });
  const byId = new Map(cast.map(c => [c.actor.id, c]));
  group.add(ball.mesh);
  const hand = new THREE.Vector3(),
    focus = new THREE.Vector3();

  /** Everyone, and the ball, at moment `t` of the play. `dt` 0 (a still, the first frame) turns no one gradually. */
  function pose(t, { dt = 0, blobs = false } = {}) {
    const time = ((t % play.duration) + play.duration) % play.duration;
    for (const c of cast) {
      const s = sampleActor(c.actor, time);
      c.sample = s;
      c.heading =
        c.heading === null || dt === 0 || c.lastT > time
          ? s.face
          : c.heading + shortest(c.heading, s.face) * Math.min(1, dt * TURN_PER_S);
      c.lastT = time;
      c.rig.root.position.set(s.x, 0, s.z);
      c.rig.root.rotation.y = c.heading;
      c.rig.setPose(actorPose(s, t, c.seed));
      c.blob.visible = blobs;
    }
    const b = sampleBall(play.ball, time);
    if (b.held !== undefined) {
      const c = byId.get(b.held);
      c.rig.root.updateMatrixWorld(true);
      c.rig.joints.rArm.elbow.getObjectByName('rHand').getWorldPosition(hand);
      ball.mesh.position.copy(hand);
      ball.mesh.position.y += ball.radius * 0.4;
      ball.fly([Math.sin(c.heading), 0.25, Math.cos(c.heading)], 0);
    } else if (b.feet !== undefined) {
      const c = byId.get(b.feet),
        lead = MOVING.includes(c.sample.act) ? 0.75 : 0.4;
      ball.mesh.position.set(
        c.sample.x + Math.sin(c.heading) * lead,
        ball.radius,
        c.sample.z + Math.cos(c.heading) * lead,
      );
      ball.fly([Math.sin(c.heading), 0, Math.cos(c.heading)], c.sample.stride * 1.5);
    } else {
      ball.mesh.position.set(b.at[0], Math.max(ball.radius, b.at[1]), b.at[2]);
      ball.fly(b.dir, (b.u ?? 0) * (b.air ? 22 : 30));
    }
    focus.copy(ball.mesh.position);
    return { time, ball: b };
  }
  return { group, pose, focus, cast };
}

// A compiled play's cast: the same athletes, placed and posed by the scene itself. `play.duration` is the loop.
function compiledCast(play, lookOf, ball) {
  const { perf } = play,
    group = new THREE.Group();
  group.name = 'cast';
  const cast = perf.actors.map((actor, i) => {
    const rig = buildAthlete(lookOf(actor, i)),
      blob = blobShadow();
    rig.root.add(blob);
    rig.root.name = `actor-${actor.id}`;
    group.add(rig.root);
    return { actor, rig, blob, seed: i * 0.37, heading: null };
  });
  group.add(ball.mesh);
  const performer = buildPerformer({
      perf,
      rigs: cast.map(c => c.rig),
      ball,
      blobs: cast.map(c => c.blob),
    }),
    focus = new THREE.Vector3(),
    span = play.duration ?? perf.duration;

  /** Everyone, and the ball, at moment `t` of the play. `dt` 0 is a still: the same picture whenever it is asked. */
  function pose(t, { dt = 0, blobs = false } = {}) {
    const time = ((t % span) + span) % span,
      frame = performer.frame(time, dt);
    for (const c of cast) c.blob.visible = blobs;
    focus.copy(ball.mesh.position);
    return { time, ball: frame.ball, frame };
  }
  return { group, pose, focus, cast, performer };
}
