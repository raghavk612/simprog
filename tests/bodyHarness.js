// The bodies of a play, driven the way the Arena drives them (src/arena/playback.js playFrame and pose.js posePlayer),
// without the Arena, and measured against themselves: wrists against the head and the torso, knees over the feet, the
// dribbled ball against the legs, the planted toe. Shared by tests/bodies.test.js and the golden body scenes.
import fs from 'node:fs';
import * as THREE from 'three';
import { sampleClip, dribbleAt, family, CLIP_SECONDS } from '../src/basketball.js';
import { changePerform } from '../src/moves/stage.js';

export const kit = {
  mat: (c, e = {}) => new THREE.MeshStandardMaterial({ color: c, ...e }),
  textTexture: () => new THREE.Texture(),
  capMat: new THREE.MeshBasicMaterial(),
};
const templates = {};
export async function loadTemplate(v) {
  if (templates[v]) return templates[v];
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const buf = fs.readFileSync(new URL(`../public/models/players/${v}.glb`, import.meta.url));
  return (templates[v] = await new Promise((res, rej) =>
    new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej),
  ));
}
/* A plain athlete of variant v in a player group (slot idx); one per variant and slot, reused (drive starts him afresh).
   copy: another one for the same variant and slot (an actor listed twice in driveAll). */
const players = new Map();
export async function newPlayer(v, idx, { keep = false, copy = 0 } = {}) {
  const key = `${v}|${idx}|${copy}`;
  if (!players.has(key)) players.set(key, await makePlayer(v, idx));
  const P = players.get(key);
  if (!keep) P.player.userData.motionState = undefined;
  return P;
}
async function makePlayer(v, idx) {
  const { athleteBody, attachBody } = await import('../src/players.js');
  const body = athleteBody(await loadTemplate(v), kit, 3, 0x6832ab, v, {
      hair: 'buzz',
      headband: false,
      armSleeve: false,
      legSleeve: false,
    }),
    player = new THREE.Group();
  player.userData.slot = idx;
  attachBody(player, body);
  return { body, player };
}
/* Arena.shotPerform: a play's world-space hands as a hands-only performance. */
export function shotPerform(hands) {
  const V = p => new THREE.Vector3(...p),
    out = { gait: true, body: {}, feet: {}, look: null, hands: {} };
  for (const h of ['R', 'L']) {
    const H = hands[h];
    if (H) out.hands[h] = { ...H, p: V(H.p), pole: H.pole ? V(H.pole) : null };
  }
  return out;
}
/* The motion.js idle clock is seeded with Math.random: the same numbers every run. */
const lcg =
  (seed = 99) =>
  () =>
    (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
export function seeded(fn, random = lcg()) {
  const rnd = Math.random;
  Math.random = random;
  try {
    return fn();
  } finally {
    Math.random = rnd;
  }
}

const W = (o, out = new THREE.Vector3()) => out.setFromMatrixPosition(o.matrixWorld);
const segDist = (p, a, b) => {
  const ab = b.clone().sub(a),
    t = Math.max(0, Math.min(1, p.clone().sub(a).dot(ab) / Math.max(1e-9, ab.lengthSq())));
  return p.distanceTo(a.clone().addScaledVector(ab, t));
};
/* One frame's measurements of a posed body (world matrices updated). SELF: motion.js SELF (the radii). ball: the drawn
   ball's centre when this player dribbles it, else null. */
export function measure(body, player, SELF, ball = null, drawn = null) {
  player.updateMatrixWorld(true);
  const b = body.bones,
    head = W(b.head),
    spine = W(b.spine),
    neck = W(b.neck),
    torsoR = SELF.torso(body),
    out = {
      head: Infinity,
      torso: Infinity,
      knee: [],
      ball: Infinity,
      toe: {},
      drawn: ball ? ball.clone() : null,
      ballAt: drawn ? drawn.clone() : null, // the ball as drawn, dribbled or not
    };
  for (const s of ['R', 'L']) {
    const w = W(b['wrist_' + s]);
    out.head = Math.min(out.head, w.distanceTo(head));
    out.torso = Math.min(out.torso, segDist(w, spine, neck) - torsoR);
    // the knee over the foot: the way the knee points (out of the hip-ankle line, level) against the way the toes point
    const hip = W(b['hip_' + s]),
      knee = W(b['knee_' + s]),
      ankle = W(b['ankle_' + s]),
      line = ankle.clone().sub(hip),
      t = knee.clone().sub(hip).dot(line) / line.lengthSq(),
      kd = knee.clone().sub(hip.clone().addScaledVector(line, t)).setY(0),
      foot = new THREE.Vector3(0, 0, 1).transformDirection(b['ankle_' + s].matrixWorld).setY(0),
      bend = b['knee_' + s].rotation.x;
    if (kd.length() > 1e-4 && foot.length() > 1e-4)
      out.knee.push({ side: s, angle: kd.angleTo(foot), bend, y: ankle.y });
    // the ball of the foot (motion.js toePoint): where it is in the world
    out.toe[s] = SELF.toe(body, s, new THREE.Vector3()).applyMatrix4(b['ankle_' + s].matrixWorld);
    if (ball) {
      const r = SELF.legs(body);
      out.ball = Math.min(
        out.ball,
        segDist(ball, hip, knee) - r.thigh - 0.13,
        segDist(ball, knee, ankle) - r.shin - 0.13,
      );
    }
  }
  return out;
}

/* Drives actor idx of a play from 0 to its end at 1/60 s, like the Arena: the play's pose, its holder, dribble and shot
   hands, the ball drawn where the Arena draws it (motion.js clearBall for version 4). each(f, m) gets every frame's
   measurements, the actor's pose, the play's pose and the player. keep: carry on from the motion state he has. changes:
   the handler performs a version 4 change of hands (false: posed without it, to compare). */
export async function drive(clip, idx, v, each, opts = {}) {
  await driveAll(clip, [[idx, v]], (k, ...rest) => each(...rest), opts);
}
/* drive for several actors of the same play at once ([[idx, variant]], each a different slot), sampling the play once a
   frame: each actor is posed exactly as drive poses him alone (his own random numbers too). each(k, f, m, a, pose,
   player): k, the actor's place in the list. */
export async function driveAll(clip, actors, each, { every = 1, keep = false, changes = true } = {}) {
  const { animateAthlete, clearBall, SELF } = await import('../src/motion.js');
  const off = clip.team === 'home' ? 0 : 5,
    mk = 5 - off,
    cast = [];
  for (const [idx, v] of actors)
    cast.push({
      idx,
      ...(await newPlayer(v, idx, { keep, copy: cast.filter(c => c.idx === idx).length })),
      ballV: new THREE.Vector3(),
      clear: {},
      random: lcg(),
    });
  for (let f = 0; f <= Math.round(CLIP_SECONDS * 60); f++) {
    const pose = sampleClip(clip, f / 60),
      d = pose.dribble ?? dribbleAt(pose.bounce);
    cast.forEach(({ idx, body, player, ballV, clear, random }, k) =>
      seeded(() => {
        const a = pose.actors[idx];
        player.position.set(a.x, a.y, a.z);
        player.rotation.set(0, a.yaw, 0);
        ballV.set(pose.ball.x, pose.ball.y, pose.ball.z);
        const holder =
            pose.holder !== undefined
              ? pose.holder === idx
              : Math.hypot(a.x - ballV.x, a.z - ballV.z) < 0.85 && ballV.y < 2.9,
          perform =
            idx === off && pose.shotHands
              ? shotPerform(pose.shotHands)
              : idx === mk && pose.blockHands
                ? shotPerform(pose.blockHands)
                : // version 4: the handler performs a change of hands (playback.js, src/moves/stage.js changePerform)
                  changes
                  ? changePerform(
                      pose.changes,
                      idx,
                      f / 60,
                      { x: a.x, z: a.z, yaw: player.rotation.y },
                      1,
                      ballV,
                    )
                  : null;
        animateAthlete(
          player,
          { ...a, perform },
          {
            dt: f ? 1 / 60 : 0,
            motion: true,
            ball: ballV.clone(),
            ballRadius: 0.13,
            holder,
            dribbleHand: d.hand,
            dribble: d,
            perform,
            family: family(clip.kind),
            version: pose.bodyVersion,
          },
        );
        // the Arena (playback.js placePlayBall) draws the play's ball through clearBall every frame of a physical ball
        const dribbling = holder && a.arms === 'dribble' && !!pose.dribble;
        if (pose.ballModel === 'physical')
          clearBall(player, ballV, 0.13, {
            version: pose.bodyVersion,
            state: clear,
            dribbling: holder && !!pose.dribble,
          });
        if (f % every === 0) {
          const out = measure(body, player, SELF, dribbling ? ballV : null, ballV);
          out.lag = clear.lag || 0; // how far the drawn ball is still behind its clear spot (clearBall's rate limit)
          each(k, f, out, a, pose, player);
        }
      }, random),
    );
  }
}

/* The golden body scenes (tests/golden.test.js): [variant, play without a version, actor]. */
export const GOLDEN_SCENES = [
  ['guard', { kind: 'pullup', team: 'home', lane: 1, contest: 'contested', outcome: 'made', points: 2 }, 0],
  ['guard', { kind: 'pullup', team: 'home', lane: 1, contest: 'contested', outcome: 'made', points: 2 }, 5],
  ['forward', { kind: 'drive', team: 'home', lane: 1, contest: 'contested', outcome: 'made', points: 2 }, 0],
  ['center', { kind: 'dunk', team: 'away', lane: -1, contest: 'open', outcome: 'made', points: 2 }, 5],
  ['center', { kind: 'hook', team: 'home', lane: 1, contest: 'tight', outcome: 'miss', points: 0 }, 9],
  [
    'forward',
    {
      kind: 'catch',
      team: 'home',
      lane: -1,
      contest: 'contested',
      outcome: 'block',
      points: 0,
      recovery: 'offense',
      putback: 'made',
    },
    5,
  ],
  ['guard', { kind: 'euro', team: 'away', lane: 1, contest: 'contested', outcome: 'steal', points: 0 }, 0],
  ['guard', { kind: 'roll', team: 'home', lane: 1, contest: 'contested', outcome: 'miss', points: 0 }, 1],
];
