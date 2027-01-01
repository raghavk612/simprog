// The models' own skin, for the tools and tests that measure on it. Every vertex every athlete of a figure wears is
// kept with the joints it moves with (scripts/sport-rig-measure.mjs cloudsOf) and placed for a pose by the pure
// skeleton (src/sports/motion/rig.js): the same sums the model's skinning does (tests/sportMotionRig.test.js holds
// that skeleton to three.js within a micrometre), so a scene is measured on the real surface with nothing drawn.
//
//   wholeSkin(figure)          a figure's every point, flattened: what moves each, its part, the surface's edges
//   skinInto(skin, fk, out)    where each point is for a filled skeleton, in the athlete's own frame
//   measureGrip(skin, perf)    a held ball against the body that holds it (tests/sportMotionGrip.test.js,
//                              scripts/sport-grips.mjs)
//   skinProbe()                what `npm run sport:qa -- --glb` hands the checker: the skin's lowest point, how far
//                              it stretches, and what the turf's last say (src/sports/stage/ground.js) has to move
import * as THREE from 'three';
import { buildFigures, cloudsOf } from '../sport-rig-measure.mjs';
import { applyPose } from '../../src/sports/motion/poser.js';
import { insideBall } from '../../src/sports/motion/checkBall.js';
import { newFrame, sampleScene } from '../../src/sports/motion/compile.js';
import { newPose } from '../../src/sports/motion/pose.js';
import {
  BONE,
  fkInto,
  figureOf,
  newFk,
  newSurfacePoint,
  surfacePointInto,
} from '../../src/sports/motion/rig.js';
import { turnQ } from '../../src/sports/motion/vec.js';
import { grounding } from '../../src/sports/stage/ground.js';

const SHARES = 4, // the most joints a point moves with
  SHARE_IN = 5, // bone, x, y, z, weight
  SHORTEST_EDGE_M = 0.002, // an edge shorter than this at rest says nothing of how the skin stretches
  P99 = 0.99;

/**
 * A figure's whole surface, ready to be placed: { count, part (the bone each point is mostly on), shares, tags,
 * edges (pairs of points), rest (each edge's length standing at rest), at (each point in its own bone's frame) }.
 * `figure` is one of buildFigures()'s; `dims` the pure skeleton's measurements of it (figureOf).
 */
export function wholeSkin(figure, dims) {
  const { clouds, triangles } = cloudsOf(figure),
    points = Object.values(clouds).flat();
  points.forEach((point, i) => (point.i = i));
  const count = points.length,
    skin = {
      dims,
      count,
      part: new Uint8Array(count),
      shares: new Float64Array(count * SHARES * SHARE_IN),
      tags: points.map(point => point.tag),
      at: points.map(point => point.at),
      edges: null,
      rest: null,
      // every triangle, as its three points in the order the surface has them (their way out is the skin's)
      triangles: Uint32Array.from(triangles.flatMap(corners => corners.map(point => point.i))),
    };
  points.forEach((point, i) => {
    skin.part[i] = BONE[point.share[0][0]];
    point.share.slice(0, SHARES).forEach(([part, x, y, z, weight], k) => {
      const o = (i * SHARES + k) * SHARE_IN;
      skin.shares[o] = BONE[part];
      skin.shares[o + 1] = x;
      skin.shares[o + 2] = y;
      skin.shares[o + 3] = z;
      skin.shares[o + 4] = weight;
    });
  });
  // every edge of the surface once
  const seen = new Set(),
    pairs = [];
  for (const corners of triangles)
    for (let k = 0; k < 3; k++) {
      const a = corners[k].i,
        b = corners[(k + 1) % 3].i,
        key = a < b ? a * count + b : b * count + a;
      if (a === b || seen.has(key)) continue;
      seen.add(key);
      pairs.push(a, b);
    }
  const fk = fkInto(newPose(), dims, newFk()),
    rest = skinInto(skin, fk, new Float64Array(count * 3)),
    kept = [],
    lengths = [];
  for (let e = 0; e < pairs.length; e += 2) {
    const length = distance(rest, pairs[e], pairs[e + 1]);
    if (length < SHORTEST_EDGE_M) continue;
    kept.push(pairs[e], pairs[e + 1]);
    lengths.push(length);
  }
  skin.edges = Uint32Array.from(kept);
  skin.rest = Float64Array.from(lengths);
  return skin;
}
const distance = (at, a, b) =>
  Math.hypot(at[a * 3] - at[b * 3], at[a * 3 + 1] - at[b * 3 + 1], at[a * 3 + 2] - at[b * 3 + 2]);

/** Where every point of a skin is for a filled skeleton, in the athlete's own frame: x, y, z each, into `out`. */
export function skinInto(skin, fk, out) {
  const { shares, count } = skin,
    { O, R } = fk;
  for (let i = 0, o = 0; i < count; i++) {
    let x = 0,
      y = 0,
      z = 0;
    for (let k = 0; k < SHARES; k++, o += SHARE_IN) {
      const weight = shares[o + 4];
      if (!weight) continue;
      const at = O[shares[o]],
        m = R[shares[o]],
        px = shares[o + 1],
        py = shares[o + 2],
        pz = shares[o + 3];
      x += weight * (at[0] + m[0] * px + m[1] * py + m[2] * pz);
      y += weight * (at[1] + m[3] * px + m[4] * py + m[5] * pz);
      z += weight * (at[2] + m[6] * px + m[7] * py + m[8] * pz);
    }
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  }
  return out;
}

/** The lowest point of a placed skin: { y, tag (what it is part of) }. */
export function lowestOf(skin, placed) {
  let y = Infinity,
    at = 0;
  for (let i = 0; i < skin.count; i++)
    if (placed[i * 3 + 1] < y) {
      y = placed[i * 3 + 1];
      at = i;
    }
  return { y, tag: skin.tags[at] };
}

const growth = [];
/** How far a placed skin is stretched: the growth of the edge that 99 in 100 edges grow less than (0.3: by 30 %). */
export function stretchOf(skin, placed) {
  const { edges, rest } = skin;
  growth.length = rest.length;
  for (let e = 0; e < rest.length; e++)
    growth[e] = distance(placed, edges[e * 2], edges[e * 2 + 1]) / rest[e] - 1;
  growth.sort((a, b) => a - b);
  return growth[Math.floor(P99 * (growth.length - 1))];
}

/**
 * How far a point is outside a figure's trunk (negative: inside it), from a placed skin: its distance from the
 * nearest of the trunk's skin, signed by the way out of the skin there (the mean over the patch about that nearest
 * point). `ways` is scratch for the trunk's own ways out, as long as `placed`.
 */
export function outsideTrunk(skin, placed, at, ways) {
  const { triangles, part, count } = skin,
    trunk = i => part[i] === BONE.chest || part[i] === BONE.pelvis;
  ways.fill(0);
  for (let f = 0; f < triangles.length; f += 3) {
    const a = triangles[f],
      b = triangles[f + 1],
      c = triangles[f + 2];
    if (!trunk(a) || !trunk(b) || !trunk(c)) continue;
    const ux = placed[b * 3] - placed[a * 3],
      uy = placed[b * 3 + 1] - placed[a * 3 + 1],
      uz = placed[b * 3 + 2] - placed[a * 3 + 2],
      vx = placed[c * 3] - placed[a * 3],
      vy = placed[c * 3 + 1] - placed[a * 3 + 1],
      vz = placed[c * 3 + 2] - placed[a * 3 + 2],
      nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    for (const i of [a, b, c]) {
      ways[i * 3] += nx;
      ways[i * 3 + 1] += ny;
      ways[i * 3 + 2] += nz;
    }
  }
  let nearest = Infinity;
  for (let i = 0; i < count; i++)
    if (trunk(i))
      nearest = Math.min(
        nearest,
        Math.hypot(at[0] - placed[i * 3], at[1] - placed[i * 3 + 1], at[2] - placed[i * 3 + 2]),
      );
  // the patch about the nearest point: which side of it the point is on
  let side = 0,
    weight = 0;
  for (let i = 0; i < count; i++) {
    if (!trunk(i)) continue;
    const dx = at[0] - placed[i * 3],
      dy = at[1] - placed[i * 3 + 1],
      dz = at[2] - placed[i * 3 + 2],
      far = Math.hypot(dx, dy, dz),
      size = Math.hypot(ways[i * 3], ways[i * 3 + 1], ways[i * 3 + 2]);
    if (far > nearest + 0.025 || !size) continue;
    side += (dx * ways[i * 3] + dy * ways[i * 3 + 1] + dz * ways[i * 3 + 2]) / (size * (far || 1));
    weight++;
  }
  return weight && side < 0 ? -nearest : nearest;
}

/* ---- A held ball against the body that holds it ---- */

const deg = radians => (radians * 180) / Math.PI,
  palm = newSurfacePoint(),
  own = [0, 0, 0],
  inBall = [0, 0, 0],
  axis = [0, 0, 0],
  ballQ = [0, 0, 0, 1],
  vertex = [0, 0, 0],
  TWO_HANDED = new Set(['cover', 'chest', 'handoff', 'punt', 'W', 'scoop', 'clutch']);
/**
 * Measures a held ball at moment `t` of a compiled scene, on a figure's whole skin. Returns, in metres and degrees:
 *   grip, side, by      the grip's name, the arm that has it, who holds it
 *   inside, insidePart  how far the body is inside the ball at its deepest (the holding forearm and hand apart),
 *                       and what part of him that is
 *   ribs                the ball's surface from his trunk (negative: into it)
 *   forearm             the ball's surface from the holding forearm (negative: into it)
 *   upper               and from that arm above the elbow (a tucked ball's back point is closed in the elbow)
 *   hand                how far the hand is inside the ball (negative: clear of it)
 *   palm                the palm's point from the ball's surface (either way): the holding arm's
 *   palms { l, r }      and each hand's (a ball that is held has at least one of them on it)
 *   front               the palm's point from the front third of the ball (0: on it, over the nose's end)
 *   palmFace            how far the palm faces off the ball's own length (the nearest point of its axis)
 *   back                the ball's back point from the middle of the holding elbow (a tucked ball's is in its crook)
 *   noseUp              the nose (the end nearer the hand) above level
 *   under, across       the ball's middle under the line of his shoulders, and out from his breastbone towards the
 *                       arm that has it, both along his chest's own axes
 *   axis                the ball's length against the forearm's
 */
export function measureGrip(
  skin,
  perf,
  t = 1,
  buffer = new Float64Array(skin.count * 3),
  ways = new Float64Array(skin.count * 3),
) {
  const frame = newFrame(perf);
  sampleScene(perf, t, 0, frame);
  const seg = frame.ball.seg,
    actor = perf.byId.get(frame.ball.heldBy);
  if (!actor) throw new Error(`nobody holds the ball at ${t}s`);
  const fa = frame.actors[actor.index],
    fk = fkInto(fa.pose, actor.dims, fa.fk),
    side = seg.side ?? 'r',
    ball = perf.ball,
    s = Math.sin(fa.yaw),
    c = Math.cos(fa.yaw),
    dx = frame.ball.p[0] - fa.x,
    dz = frame.ball.p[2] - fa.z,
    fore = BONE[`${side}Fore`],
    upper = BONE[`${side}Upper`],
    otherFore = BONE[`${side === 'l' ? 'r' : 'l'}Fore`],
    both = TWO_HANDED.has(seg.grip),
    placed = skinInto(skin, fk, buffer),
    out = {
      grip: seg.grip,
      side,
      by: actor.id,
      inside: -Infinity,
      insidePart: '',
      ribs: Infinity,
      forearm: Infinity,
      upper: Infinity,
      hand: -Infinity,
      palm: 0,
      palms: { l: 0, r: 0 },
      front: 0,
      palmFace: 0,
      back: 0,
      noseUp: 0,
      under: 0,
      across: 0,
      axis: 0,
    };
  // the ball in his own frame: its middle, and its turn with his facing taken off
  own[0] = c * dx - s * dz;
  own[1] = frame.ball.p[1];
  own[2] = s * dx + c * dz;
  const h = -fa.yaw / 2,
    q = frame.ball.q,
    hy = Math.sin(h),
    hw = Math.cos(h);
  // (0, hy, 0, hw) * q
  ballQ[0] = hw * q[0] + hy * q[2];
  ballQ[1] = hw * q[1] + hy * q[3];
  ballQ[2] = hw * q[2] - hy * q[0];
  ballQ[3] = hw * q[3] - hy * q[1];
  const wrist = -actor.dims.forearm * 0.86; // along the forearm's own length: past this is the hand
  for (let i = 0; i < skin.count; i++) {
    vertex[0] = placed[i * 3];
    vertex[1] = placed[i * 3 + 1];
    vertex[2] = placed[i * 3 + 2];
    const depth = insideBall(ball, own, ballQ, vertex),
      part = skin.part[i],
      holds = part === fore || (both && part === otherFore);
    if (holds) {
      if (skin.at[i][1] < wrist) out.hand = Math.max(out.hand, depth);
      else if (part === fore) out.forearm = Math.min(out.forearm, -depth);
      continue;
    }
    if (part === BONE.chest || part === BONE.pelvis) out.ribs = Math.min(out.ribs, -depth);
    if (part === upper) out.upper = Math.min(out.upper, -depth);
    if (depth > out.inside) {
      out.inside = depth;
      out.insidePart = `${Object.keys(BONE)[part]}${skin.tags[i] ? ` (${skin.tags[i]})` : ''}`;
    }
  }
  // a ball whose middle is under his skin has none of that skin in it: the ball's middle from his trunk's surface,
  // less the ball's own thickness, is how far it is from his ribs (or into them)
  const middle = outsideTrunk(skin, placed, own, ways);
  if (middle < Math.min(ball.r, ball.long)) {
    out.ribs = Math.min(out.ribs, middle - Math.min(ball.r, ball.long));
    if (-out.ribs > out.inside) {
      out.inside = -out.ribs;
      out.insidePart = 'trunk';
    }
  }
  // each palm, then the holding one, and the nose: the end of the ball that is nearer the hand
  for (const hand of ['l', 'r']) {
    surfacePointInto(fk, 'palm', hand, palm);
    out.palms[hand] = -insideBall(ball, own, ballQ, palm.p);
  }
  surfacePointInto(fk, 'palm', side, palm);
  out.palm = -insideBall(ball, own, ballQ, palm.p);
  turnQ(axis, ballQ, [0, 0, 1]);
  const along =
      (palm.p[0] - own[0]) * axis[0] + (palm.p[1] - own[1]) * axis[1] + (palm.p[2] - own[2]) * axis[2],
    nose = along < 0 ? -1 : 1,
    third = ball.long / 3,
    short = Math.max(0, third - along * nose); // how far short of the front third the palm is, along the ball
  out.front = Math.hypot(Math.max(0, Math.abs(out.palm)), short);
  out.noseUp = deg(Math.asin(Math.max(-1, Math.min(1, axis[1] * nose))));
  // the way out of the palm against the way from it to the ball's own length (the nearest point of its axis)
  const reach = Math.max(-ball.long, Math.min(ball.long, along)),
    tx = own[0] + axis[0] * reach - palm.p[0],
    ty = own[1] + axis[1] * reach - palm.p[1],
    tz = own[2] + axis[2] * reach - palm.p[2],
    toAxis = Math.hypot(tx, ty, tz) || 1;
  out.palmFace = deg(
    Math.acos(Math.max(-1, Math.min(1, (tx * palm.n[0] + ty * palm.n[1] + tz * palm.n[2]) / toAxis))),
  );
  // where the ball is on his chest: in the chest's own frame (y up its length from the base of the spine)
  const chestAt = fk.O[BONE.chest],
    chest = fk.R[BONE.chest],
    rx = own[0] - chestAt[0],
    ry = own[1] - chestAt[1],
    rz = own[2] - chestAt[2];
  out.under = actor.dims.shoulderY - (rx * chest[1] + ry * chest[4] + rz * chest[7]);
  out.across = (rx * chest[0] + ry * chest[3] + rz * chest[6]) * (side === 'l' ? 1 : -1);
  const elbow = fk[side].elbow,
    to = fk[side].wrist;
  out.back = Math.hypot(
    own[0] - axis[0] * nose * ball.long - elbow[0],
    own[1] - axis[1] * nose * ball.long - elbow[1],
    own[2] - axis[2] * nose * ball.long - elbow[2],
  );
  const length = Math.hypot(to[0] - elbow[0], to[1] - elbow[1], to[2] - elbow[2]) || 1;
  inBall[0] = (to[0] - elbow[0]) / length;
  inBall[1] = (to[1] - elbow[1]) / length;
  inBall[2] = (to[2] - elbow[2]) / length;
  out.axis = deg(
    Math.acos(Math.min(1, Math.abs(inBall[0] * axis[0] + inBall[1] * axis[1] + inBall[2] * axis[2]))),
  );
  return out;
}

/* ---- What the checker is handed for --glb ---- */

const drawnAt = new THREE.Vector3();
/** The lowest point of an athlete's skin as he is drawn (the real rig, posed): { y, tag }. */
export function lowestDrawn(rig) {
  rig.root.updateMatrixWorld(true);
  let y = Infinity,
    tag = '';
  rig.root.traverse(o => {
    const position = o.geometry?.getAttribute('position');
    if (!position || o.name === 'blob' || o.name === 'number') return;
    if (o.isSkinnedMesh) o.skeleton.update();
    for (let i = 0; i < position.count; i++) {
      if (o.isSkinnedMesh) o.getVertexPosition(i, drawnAt);
      else drawnAt.fromBufferAttribute(position, i);
      const at = drawnAt.applyMatrix4(o.matrixWorld).y;
      if (at < y) {
        y = at;
        tag = o.name;
      }
    }
  });
  return { y, tag };
}
/**
 * The models, loaded, as the checker's `rig` for a scene: `probe.for(perf)` gives { hz, at(fa) }, and at(fa) what
 * the real athlete shows at that frame of an actor: { low (the lowest point of his skin, metres), lowTag, stretch
 * (how far his skin is stretched: stretchOf), settle (how far the turf's last say, src/sports/stage/ground.js,
 * moves the whole of him: only run, as on the stage, for a man who is hit, in the air or down) }. A man on his feet
 * is measured on his skin as the pure skeleton places it; a fallen one on the real rig after that last say.
 */
export async function skinProbe() {
  const figures = await buildFigures(),
    made = {};
  for (const sport of ['soccer', 'football']) {
    const dims = figureOf(sport),
      skin = wholeSkin(figures[sport], dims),
      rig = figures[sport].rig;
    made[sport] = {
      skin,
      rig,
      settle: grounding(rig, { skinned: true }),
      buffer: new Float64Array(skin.count * 3),
    };
  }
  return {
    figures,
    for(perf) {
      const { skin, rig, settle, buffer } = made[perf.figure] ?? made[perf.sport];
      return {
        hz: 30,
        at(fa) {
          const fk = fkInto(fa.pose, skin.dims, fa.fk),
            placed = skinInto(skin, fk, buffer),
            low = lowestOf(skin, placed),
            out = { low: low.y, lowTag: low.tag, stretch: stretchOf(skin, placed), settle: 0 };
          if (fa.mode === 'up' && !(fa.reacting > 0)) return out;
          // the real athlete, posed and laid on the turf as the stage's performer does it
          rig.root.position.set(0, 0, 0);
          rig.root.rotation.set(0, 0, 0);
          applyPose(rig.joints, fa.pose);
          settle();
          const drawn = lowestDrawn(rig);
          out.settle = Math.abs(rig.root.position.y);
          out.low = drawn.y;
          out.lowTag = drawn.tag;
          return out;
        },
      };
    },
  };
}

/* ---- What a grip is held to (design §7) ---- */

const cm = metres => `${(metres * 100).toFixed(1)} cm`;
/** The numbers a held ball must keep, by the kind of grip. */
export const GRIP_RULES = Object.freeze({
  inside: 0.01, // nothing of him is further inside the ball than this
  ribs: [-0.01, 0.015], // a tucked ball's surface from his trunk: on it
  under: [0.1, 0.26], // its middle under the line of his shoulders: on his chest, not up at his shoulder
  across: [0.04, 0.2], // and out from his breastbone, on the side of the arm that has it
  forearm: [-0.01, 0.015], // and from the forearm it lies along
  front: 0.03, // the palm from the front third of the ball: the fingers are over the nose
  noseUp: [20, 45], // degrees the nose is above level
  axis: 15, // degrees between the ball's length and the forearm's
  palm: 0.02, // a hand that has the ball has its palm on the ball's surface
  hand: 0.012, // and is not in it
});
/**
 * What is wrong with a measured grip (measureGrip), as text; [] when it holds. `tucked`: it lies along the forearm
 * against the ribs (the tuck, the cover); otherwise a hand, or both, has it. `model` false: the box figure, the
 * stand-in drawn when a model cannot be loaded, which is only held to nothing being inside the ball (its chest is
 * a hand's breadth shallower than a padded one, so a ball tucked to the pads stands off it).
 */
export function gripProblems(m, { tucked, model = true }) {
  const out = [],
    R = GRIP_RULES,
    band = (value, [low, high], what) =>
      (value < low || value > high) && out.push(`${what} is ${cm(value)} (${cm(low)} to ${cm(high)})`);
  if (m.inside > R.inside) out.push(`his ${m.insidePart} is ${cm(m.inside)} inside the ball`);
  if (!model) return out;
  if (m.hand > R.hand) out.push(`his hand is ${cm(m.hand)} inside the ball`);
  if (tucked) {
    band(m.ribs, R.ribs, 'the ball from his ribs');
    band(m.forearm, R.forearm, 'the ball from his forearm');
    band(m.under, R.under, 'the ball’s middle under his shoulders');
    band(m.across, R.across, 'the ball’s middle out from his breastbone');
    if (m.front > R.front) out.push(`his palm is ${cm(m.front)} from the front third of the ball`);
    if (m.noseUp < R.noseUp[0] || m.noseUp > R.noseUp[1]) out.push(`the nose is ${m.noseUp.toFixed(0)}° up`);
    if (m.axis > R.axis) out.push(`the ball lies ${m.axis.toFixed(0)}° off the forearm`);
  } else if (Math.abs(m.palm) > R.palm) out.push(`his palm is ${cm(m.palm)} from the ball’s surface`);
  return out;
}
