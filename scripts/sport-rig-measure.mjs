// Measures the stage athletes for the motion code (src/sports/motion/rig.js): the bones' lengths, where each contact
// surface is on its bone (the boot's inside, the laces, the sole, the palm, the chest plate...), and the body's
// surface as a few hundred points of the real skin, which stand in for it when a pose is tested against the turf.
//
//   node scripts/sport-rig-measure.mjs            # writes src/sports/motion/rig.data.js
//   node scripts/sport-rig-measure.mjs --check    # says whether that file still matches the models (exit 1 if not)
//
// It reads the box figure (src/sports/stage/athlete.js) and both models (public/models/athletes/*.glb) in node, as
// tests/sportAthleteModel.test.js loads them. Every figure is measured the same way: the points of its surface, each
// in the frame of every joint it moves with. tests/sportMotionRig.test.js measures again and fails when a model has
// changed under the numbers: run this, then look at the grips and the touches again (npm run sport:sheet).
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildAthlete } from '../src/sports/stage/athlete.js';
import { footballLook, soccerLook, teamPalettes } from '../src/sports/stage/kit.js';
import { athleteModel, setAthleteModel } from '../src/sports/stage/model.js';
import { applyPose } from '../src/sports/motion/poser.js';
import { newPose, pelvisInto } from '../src/sports/motion/pose.js';
import { hash01 } from '../src/sports/motion/vec.js';

const ROOT = new URL('..', import.meta.url);
const DATA = new URL('src/sports/motion/rig.data.js', ROOT);
export const FIGURE_NAMES = ['soccer', 'football', 'box.soccer', 'box.football'];
const SHARE = 0.015; // a joint that holds less of a point than this is left out of it
const SHARES = 4; // the most joints a point is kept in (as many as the models give a point)
// The skin is kept as a few hundred of its points. Resting on the turf, the lowest of them is held SKIN_R above it:
// the real skin's lowest point, which may be between two of them, is then within SKIN_MISS - SKIN_R under the turf
// and SKIN_R over it.
const SKIN_R = 0.0075;
const SKIN_MISS = 0.0105; // the most the kept points may miss the real skin's lowest point by, in any pose tried
const TRAINING = { poses: 1500, seed: 20261231 }; // the poses the kept points are chosen on
// How finely each part's surface is sampled to begin with: ways out from a bulky part; slices and ways round a limb.
const FINE = { pelvis: 8, chest: 8, head: 8, hand: 0, foot: 6, slices: 2, round: 4 };
const CHAIN = 4; // balls along a limb, joint to joint
const ROUND = 1e4;
const r4 = v => Math.round(v * ROUND) / ROUND + 0; // + 0: never -0
const r4s = list => list.map(r4);

/* ---- The figures ---- */

async function parse(sport) {
  const bytes = fs.readFileSync(new URL(`public/models/athletes/${sport}.glb`, ROOT));
  return new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
}
const lookOf = sport => {
  const kangs = teamPalettes().kangs;
  return sport === 'soccer'
    ? soccerLook(kangs, { number: 9, skin: 2, hair: 1, keeper: false })
    : footballLook(kangs, { number: 9, skin: 2 });
};
/** A rig of each figure: { soccer, football, 'box.soccer', 'box.football' }. The models are left loaded. */
export async function buildFigures() {
  const out = {};
  for (const sport of ['soccer', 'football']) {
    setAthleteModel(sport, null); // none: buildAthlete makes the box figure
    out[`box.${sport}`] = { rig: buildAthlete(lookOf(sport)), sport, modelled: false };
    setAthleteModel(sport, await parse(sport));
    out[sport] = { rig: buildAthlete(lookOf(sport)), sport, modelled: true, model: athleteModel(sport) };
  }
  return out;
}

/* ---- A figure's surface, joint by joint ---- */

const PART_OF = {
  body: 'pelvis',
  spine: 'chest',
  neck: 'head',
  lShoulder: 'lUpper',
  lElbow: 'lFore',
  lHip: 'lThigh',
  lKnee: 'lShin',
  lAnkle: 'lFoot',
  rShoulder: 'rUpper',
  rElbow: 'rFore',
  rHip: 'rThigh',
  rKnee: 'rShin',
  rAnkle: 'rFoot',
};
const jointsOf = ({ body, spine, neck, lArm, rArm, lLeg, rLeg }) => ({
  body,
  spine,
  neck,
  lShoulder: lArm.shoulder,
  lElbow: lArm.elbow,
  lHip: lLeg.hip,
  lKnee: lLeg.knee,
  lAnkle: lLeg.ankle,
  rShoulder: rArm.shoulder,
  rElbow: rArm.elbow,
  rHip: rLeg.hip,
  rKnee: rLeg.knee,
  rAnkle: rLeg.ankle,
});

// Every point of the figure's surface that every athlete of it wears (a model's figure and helmet, not one style of
// hair or a keeper's gloves), by the joint that holds most of it: part -> [point]. A point is { at: [x, y, z] in that
// joint's frame, tag: its region on a model or its mesh's name on the box figure, share: [[part, x, y, z, weight]]
// for every joint it moves with, the first its own }. `faces` has each part's triangles, for the way a patch faces;
// `triangles` every triangle of the surface as its three points, whatever parts they are on (./motion/skin.mjs
// measures how the skin stretches along their edges).
const WORN_BY_ALL = ['figure', 'gloss'];
export function cloudsOf(figure) {
  const joints = jointsOf(figure.rig.joints),
    byObject = new Map(Object.entries(joints).map(([name, joint]) => [joint, PART_OF[name]])),
    parts = Object.values(PART_OF),
    clouds = Object.fromEntries(parts.map(part => [part, []])),
    faces = Object.fromEntries(parts.map(part => [part, []])),
    all = [],
    // a mesh's triangles, each given to the part all three of its corners are in
    triangles = (geometry, placed) => {
      const index = geometry.index;
      if (!index) return;
      for (let f = 0; f < index.count; f += 3) {
        const corners = [0, 1, 2].map(k => placed[index.getX(f + k)]);
        if (corners.every(Boolean)) all.push(corners.map(c => c.point));
        if (corners.every(c => c && c.part === corners[0].part))
          faces[corners[0].part].push(corners.map(c => c.point.at));
      }
    },
    v = new THREE.Vector3(),
    m = new THREE.Matrix4(),
    source = figure.modelled ? figure.model.scene : figure.rig.root,
    regions = figure.modelled ? figure.model.regions : null;
  source.updateMatrixWorld(true);
  source.traverse(o => {
    const position = o.geometry?.getAttribute('position');
    if (!position || o.name === 'number' || o.name === 'blob') return;
    const placed = [];
    if (o.isSkinnedMesh) {
      if (!WORN_BY_ALL.includes(o.name)) return;
      const index = o.geometry.getAttribute('skinIndex'),
        weight = o.geometry.getAttribute('skinWeight'),
        region = o.geometry.getAttribute('_region'),
        frames = o.skeleton.bones.map((bone, i) => ({
          part: PART_OF[bone.name],
          matrix: new THREE.Matrix4().multiplyMatrices(o.skeleton.boneInverses[i], o.bindMatrix),
        }));
      for (let i = 0; i < position.count; i++) {
        const held = [0, 1, 2, 3]
            .map(k => ({ frame: frames[index.getComponent(i, k)], weight: weight.getComponent(i, k) }))
            .filter(h => h.frame?.part && h.weight >= SHARE)
            .sort((a, b) => b.weight - a.weight)
            .slice(0, SHARES),
          whole = held.reduce((sum, h) => sum + h.weight, 0);
        if (!held.length) continue;
        const share = held.map(h => {
            v.fromBufferAttribute(position, i).applyMatrix4(h.frame.matrix);
            return [h.frame.part, v.x, v.y, v.z, h.weight / whole];
          }),
          point = { at: share[0].slice(1, 4), tag: regions?.[region?.getX(i)] ?? o.name, share };
        clouds[share[0][0]].push(point);
        placed[i] = { part: share[0][0], point };
      }
      triangles(o.geometry, placed);
      return;
    }
    // the box figure: a mesh moves with the joint it hangs from
    let joint = o.parent;
    m.copy(o.matrix);
    while (joint && !byObject.has(joint)) {
      m.premultiply(joint.matrix);
      joint = joint.parent;
    }
    if (!joint) return;
    const part = byObject.get(joint);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(m);
      const point = { at: [v.x, v.y, v.z], tag: o.name, share: [[part, v.x, v.y, v.z, 1]] };
      clouds[part].push(point);
      placed[i] = { part, point };
    }
    triangles(o.geometry, placed);
  });
  return { clouds, faces, triangles: all };
}

/* ---- Sums on a cloud ---- */

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = d => {
  const size = Math.hypot(...d);
  return d.map(c => c / size);
};
// The furthest of `points` in the direction `d`: { h: how far, point }.
function support(points, d) {
  let h = -Infinity,
    point = null;
  for (const p of points) {
    const far = dot(p.at, d);
    if (far > h) [h, point] = [far, p];
  }
  return { h, point };
}
// A place and the way out of the figure there: the point nearest `wish` on the plane that touches the figure from
// the direction `d` (among the points `keep` passes); with no wish, the point of the figure that plane touches.
function surfaceAt(points, d, { keep = () => true, wish = null } = {}) {
  const n = unit(d),
    kept = points.filter(p => keep(p.at)),
    { h, point } = support(kept.length ? kept : points, n),
    from = wish ?? point.at,
    slide = h - dot(from, n);
  return { p: r4s(from.map((c, i) => c + n[i] * slide)), n: r4s(n) };
}
// The way a patch of surface faces: its triangles' own normals, weighed by their size, for the triangles whose middle
// `keep` passes and that face within about 55 degrees of `toward`. null where there is no such triangle.
function faceNormal(triangles, toward, keep) {
  const want = unit(toward),
    sum = [0, 0, 0];
  for (const [a, b, c] of triangles) {
    const middle = [0, 1, 2].map(k => (a[k] + b[k] + c[k]) / 3);
    if (!keep(middle)) continue;
    const u = [0, 1, 2].map(k => b[k] - a[k]),
      w = [0, 1, 2].map(k => c[k] - a[k]),
      n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
      size = Math.hypot(...n);
    if (size < 1e-12 || dot(n, want) / size < 0.57) continue;
    for (let k = 0; k < 3; k++) sum[k] += n[k]; // a cross product is already as long as twice the triangle's area
  }
  return Math.hypot(...sum) > 1e-12 ? unit(sum) : null;
}
// Evenly spread directions (a Fibonacci sphere).
const ways = count =>
  Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count,
      r = Math.sqrt(1 - y * y),
      a = i * Math.PI * (3 - Math.sqrt(5));
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
// The six ways along the axes and the eight between them: a boxy part's faces and corners are never missed.
const SQUARE = [-1, 0, 1]
  .flatMap(x => [-1, 0, 1].flatMap(y => [-1, 0, 1].map(z => [x, y, z])))
  .filter(d => [1, 3].includes(d.filter(Boolean).length))
  .map(unit);
// The points of a cloud that are outermost in each of `directions`, each once.
function outermost(points, directions) {
  const seen = new Set();
  for (const d of directions) {
    const { point } = support(points, d);
    if (point) seen.add(point);
  }
  return [...seen];
}
// A bulky part's skin: its outermost points every way.
const bulkSkin = (points, count) => outermost(points, [...SQUARE, ...ways(count)]);
// A limb's skin, from its joint (y 0) to the next (y -length): its outermost points round each of a few slices of it,
// and its ends.
function limbSkin(points, length, { slices, round }) {
  const kept = new Set(outermost(points, SQUARE)),
    around = Array.from({ length: round }, (_, i) => {
      const a = (i / round) * Math.PI * 2;
      return [Math.cos(a), 0, Math.sin(a)];
    });
  for (let i = 0; i < slices; i++) {
    const y = -length * ((i + 0.5) / slices),
      slice = points.filter(p => Math.abs(p.at[1] - y) <= (length / slices) * 0.6);
    for (const p of outermost(slice, around)) kept.add(p);
  }
  return [...kept];
}
// A skin point as the data keeps it: [x, y, z] in its part's own joint when it moves with that alone, else
// [x, y, z, weight, part, x, y, z, weight, ...] for each joint it moves with.
const r3 = v => Math.round(v * 1000) / 1000 + 0,
  r2 = v => Math.round(v * 100) / 100 + 0;
const skinPoint = ({ share }) =>
  share.length === 1
    ? share[0].slice(1, 4).map(r3)
    : share.flatMap(([part, x, y, z, w], i) =>
        i ? [part, r3(x), r3(y), r3(z), r2(w)] : [r3(x), r3(y), r3(z), r2(w)],
      );

// A limb as a chain of balls from its joint (y 0) to the next (y -length): [[x, y, z, r], ...]. Each is as wide as the
// limb is there; between two of them the limb is the shape a taut skin round both would make, and the chain holds
// every point of the limb. It is the limb as a solid: what a ball or another body may not be inside.
function chainOf(points, length) {
  const step = length / (CHAIN - 1),
    at = points.map(p => p.at),
    balls = Array.from({ length: CHAIN }, (_, i) => {
      const y = -step * i,
        slice = at.filter(p => Math.abs(p[1] - y) <= step * 0.25),
        list = slice.length ? slice : at,
        mid = [0, 2].map(k => (Math.max(...list.map(p => p[k])) + Math.min(...list.map(p => p[k]))) / 2);
      return [mid[0], y, mid[1], Math.max(...list.map(p => Math.hypot(p[0] - mid[0], p[2] - mid[1])))];
    }),
    // how far a point is outside the chain, and the ball it is nearest to
    outside = p => {
      let best = Infinity,
        nearest = 0;
      for (let i = 0; i < CHAIN - 1; i++)
        for (let n = 0; n <= 8; n++) {
          const t = n / 8,
            [a, b] = [balls[i], balls[i + 1]],
            gap =
              Math.hypot(...[0, 1, 2].map(k => p[k] - (a[k] + (b[k] - a[k]) * t))) -
              (a[3] + (b[3] - a[3]) * t);
          if (gap < best) [best, nearest] = [gap, t < 0.5 ? i : i + 1];
        }
      return [best, nearest];
    };
  // grown until nothing is outside: the point furthest out widens the ball it is nearest to
  for (let pass = 0; pass < 200; pass++) {
    let over = 0,
      which = 0;
    for (const p of at) {
      const [gap, nearest] = outside(p);
      if (gap > over) [over, which] = [gap, nearest];
    }
    if (over <= 1e-5) break;
    balls[which][3] += over;
  }
  return balls.map(r4s);
}
// A bulky part as a ball inside it: at `centre`, as big as fits within the part's surface every way.
function coreOf(points, centre) {
  const reach = [...SQUARE, ...ways(40)].map(d => support(points, d).h - dot(centre, d));
  return r4s([...centre, Math.max(0.02, Math.min(...reach))]);
}

/* ---- Choosing the skin's points on poses ---- */

/** Pose `i` of a family of poses (`seed` names the family): every joint anywhere a body could put it, and for half of
 *  them the pelvis turned any way up (a body lying, rolling, upside down). The same pose every time. */
export function randomPose(seed, i, out = newPose()) {
  let n = i * 64;
  const rnd = (lo, hi) => lo + (hi - lo) * hash01(seed, n++);
  out.lean = rnd(-0.5, 1.1);
  out.twist = rnd(-0.8, 0.8);
  out.tilt = rnd(-0.5, 0.5);
  out.head = rnd(-0.7, 0.7);
  out.headTurn = rnd(-1.2, 1.2);
  out.headTilt = rnd(-0.4, 0.4);
  for (const arm of [out.lArm, out.rArm]) {
    arm.swing = rnd(-1.2, 3.1);
    arm.out = rnd(-0.3, 2.0);
    arm.elbow = rnd(0, 2.4);
    arm.twist = rnd(-0.6, 0.6);
    arm.roll = rnd(-1.2, 1.2);
  }
  for (const leg of [out.lLeg, out.rLeg]) {
    leg.hip = rnd(-0.6, 2.0);
    leg.out = rnd(-0.3, 0.9);
    leg.knee = rnd(0, 2.4);
    leg.twist = rnd(-0.6, 0.6);
    leg.ankle = i % 3 ? rnd(-0.9, 0.7) : NaN;
    leg.footRoll = rnd(-0.4, 0.4);
  }
  if (i % 2) pelvisInto(out, rnd(-Math.PI, Math.PI), rnd(-0.6, 0.6), rnd(-Math.PI, Math.PI));
  else pelvisInto(out, rnd(-0.3, 0.6), rnd(-0.4, 0.4), rnd(-0.3, 0.3));
  out.height = rnd(0.2, 1.1);
  out.moveX = rnd(-0.2, 0.2);
  out.moveZ = rnd(-0.2, 0.2);
  out.turn = rnd(-0.5, 0.5);
  return out;
}

const DOWNS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
// The skin's points for a figure: `kept` (a set of points to begin with) and, for every training pose and each of six
// ways that could be down in it, the real skin's lowest point whenever the kept ones miss it by more than SKIN_MISS.
function trainSkin(figure, clouds, kept) {
  const joints = jointsOf(figure.rig.joints),
    order = Object.values(PART_OF),
    index = new Map(order.map((part, i) => [part, i])),
    jointOf = Object.fromEntries(Object.entries(PART_OF).map(([name, part]) => [part, joints[name]])),
    all = order.flatMap(part => clouds[part]),
    // each point as flat numbers: how many joints hold it, then for each its index, x, y, z and weight
    flat = all.map(p =>
      Float64Array.from([
        p.share.length,
        ...p.share.flatMap(([part, x, y, z, w]) => [index.get(part), x, y, z, w]),
      ]),
    ),
    at = new Float64Array(all.length * 3),
    pose = newPose();
  for (let i = 0; i < TRAINING.poses; i++) {
    applyPose(figure.rig.joints, randomPose(TRAINING.seed, i, pose));
    figure.rig.root.updateMatrixWorld(true);
    const frames = order.map(part => jointOf[part].matrixWorld.elements);
    for (let k = 0; k < all.length; k++) {
      const f = flat[k];
      let x = 0,
        y = 0,
        z = 0;
      for (let h = 0, j = 1; h < f[0]; h++, j += 5) {
        const e = frames[f[j]],
          w = f[j + 4];
        x += w * (e[0] * f[j + 1] + e[4] * f[j + 2] + e[8] * f[j + 3] + e[12]);
        y += w * (e[1] * f[j + 1] + e[5] * f[j + 2] + e[9] * f[j + 3] + e[13]);
        z += w * (e[2] * f[j + 1] + e[6] * f[j + 2] + e[10] * f[j + 3] + e[14]);
      }
      at[k * 3] = x;
      at[k * 3 + 1] = y;
      at[k * 3 + 2] = z;
    }
    for (const d of DOWNS) {
      let lowest = Infinity,
        which = -1,
        have = Infinity;
      for (let k = 0; k < all.length; k++) {
        const height = at[k * 3] * d[0] + at[k * 3 + 1] * d[1] + at[k * 3 + 2] * d[2];
        if (height < lowest) [lowest, which] = [height, k];
        if (height < have && kept.has(all[k])) have = height;
      }
      if (have - lowest > SKIN_MISS) kept.add(all[which]);
    }
  }
  return kept;
}

/* ---- One figure's numbers ---- */

const HAND_TAGS = ['hands', 'lHand', 'rHand'];
const MASK_TAGS = /^mask/;
/** Measures a figure: its bones, its surfaces and its body's stand-ins (see src/sports/motion/rig.js for the shape). */
export function measureFigure(figure) {
  const { joints } = figure.rig,
    { clouds, faces } = cloudsOf(figure),
    fine = FINE,
    handBone = joints.lArm.elbow.getObjectByName('lHand'),
    upperArm = -joints.lArm.elbow.position.y,
    forearm = upperArm, // the two are one length on this rig: the forearm's own end is the hand's bone
    thigh = -joints.lLeg.knee.position.y,
    shin = -joints.lLeg.ankle.position.y,
    wrist = -forearm + 0.02, // below this the forearm's points are the hand's
    isHand = p => p.at[1] < wrist,
    hand = clouds.lFore.filter(p => HAND_TAGS.includes(p.tag) && isHand(p)),
    foot = clouds.lFoot,
    box = (points, k) => [Math.min(...points.map(p => p.at[k])), Math.max(...points.map(p => p.at[k]))],
    [soleY] = box(foot, 1),
    [heelZ, toeZ] = box(foot, 2),
    [innerX, outerX] = box(foot, 0),
    long = toeZ - heelZ,
    midX = (innerX + outerX) / 2,
    band =
      (lo, hi, k = 1) =>
      p =>
        p[k] >= lo && p[k] <= hi,
    both = (f, g) => p => f(p) && g(p),
    // the laces: the top of the boot over the middle of the foot, facing the way that patch of it does
    lacesPatch = both(
      both(band(heelZ + long * 0.48, heelZ + long * 0.8, 2), band(midX - 0.03, midX + 0.03, 0)),
      p => p[1] > soleY + 0.03,
    ),
    lacesWay = faceNormal(faces.lFoot, [0, 0.92, 0.39], lacesPatch) ?? unit([0, 0.92, 0.39]),
    // the top of the boot over the toes: where a running touch and a lift meet the ball
    toePatch = both(band(heelZ + long * 0.78, toeZ, 2), p => p[1] > soleY + 0.025),
    toeWay = faceNormal(faces.lFoot, [0, 0.8, 0.6], toePatch) ?? unit([0, 0.8, 0.6]),
    // the palm: the hand's flat side, which faces the body when the arm hangs (inwards is -x on a left limb). The
    // box figure's hand is a ball: its palm is the side of it that faces the body.
    handY = box(hand, 1),
    palmY = (handY[0] + handY[1]) / 2 - 0.01,
    handZ = (box(hand, 2)[0] + box(hand, 2)[1]) / 2,
    palmBand = band(palmY - 0.035, palmY + 0.035),
    palmWay = (figure.modelled && faceNormal(faces.lFore, [-1, 0, 0], palmBand)) || [-1, 0, 0],
    head = clouds.head,
    chest = clouds.chest,
    mask = head.filter(p => MASK_TAGS.test(p.tag));
  const surfaces = {
    // the boot, round the ankle
    inside: surfaceAt(foot, [-1, 0, 0], {
      keep: band(heelZ + long * 0.35, heelZ + long * 0.62, 2),
      wish: [innerX, soleY + 0.036, heelZ + long * 0.5],
    }),
    outside: surfaceAt(foot, [1, 0, 0], {
      keep: band(heelZ + long * 0.5, heelZ + long * 0.78, 2),
      wish: [outerX, soleY + 0.036, heelZ + long * 0.64],
    }),
    laces: surfaceAt(foot, lacesWay, { keep: lacesPatch, wish: [midX, soleY + 0.06, heelZ + long * 0.66] }),
    toeTop: surfaceAt(foot, toeWay, { keep: toePatch, wish: [midX, soleY + 0.05, heelZ + long * 0.88] }),
    instepIn: surfaceAt(foot, [-0.6, 0.6, 0.53], {
      keep: band(heelZ + long * 0.58, heelZ + long * 0.86, 2),
    }),
    toe: surfaceAt(foot, [0, 0, 1], { wish: [midX, soleY + 0.035, toeZ] }),
    sole: surfaceAt(foot, [0, -1, 0], { wish: [midX, soleY, heelZ + long * 0.68] }),
    heel: surfaceAt(foot, [0, 0, -1], { wish: [midX, soleY + 0.04, heelZ] }),
    // the leg
    shin: surfaceAt(clouds.lShin, [0, 0, 1], { keep: band(-0.3, -0.14), wish: [0, -0.22, 0] }),
    calf: surfaceAt(clouds.lShin, [0, 0, -1], { keep: band(-0.26, -0.1), wish: [0, -0.18, 0] }),
    thigh: surfaceAt(clouds.lThigh, [0, 0, 1], { keep: band(-0.3, -0.14), wish: [0, -0.22, 0] }),
    // the trunk and the head
    chest: surfaceAt(chest, [0, 0, 1], {
      keep: both(band(0.3, 0.42), band(-0.07, 0.07, 0)),
      wish: [0, 0.36, 0],
    }),
    ribs: surfaceAt(chest, [0.8, 0, 0.6], { keep: band(0.2, 0.34) }),
    back: surfaceAt(chest, [0, 0, -1], {
      keep: both(band(0.28, 0.42), band(-0.08, 0.08, 0)),
      wish: [0, 0.36, 0],
    }),
    forehead: surfaceAt(head, [0, 0.2, 0.98], {
      keep: both(band(0.16, 0.23), band(-0.05, 0.05, 0)),
      wish: [0, 0.19, 0],
    }),
    // the arm: the hand is one piece with the forearm
    palm: surfaceAt(hand, palmWay, { keep: palmBand, wish: [0, palmY, handZ] }),
    fingers: surfaceAt(hand, palmWay, {
      keep: band(handY[0], handY[0] + 0.06),
      wish: [0, handY[0] + 0.03, handZ],
    }),
    forearm: surfaceAt(clouds.lFore, [-1, 0, 0], { keep: band(-0.22, -0.12), wish: [0, -0.17, 0] }),
  };
  const targets = {
    chestPlate: surfaces.chest,
    shoulderPad: surfaceAt(chest, [0.25, 0.97, 0], { keep: p => p[0] > 0.1 }),
    helmetTop: surfaceAt(head, [0, 1, 0], { wish: [0, 0, 0] }),
    facemask: surfaceAt(mask.length ? mask : head, [0, 0, 1], {
      keep: both(band(0.04, 0.16), band(-0.05, 0.05, 0)),
      wish: [0, 0.1, 0],
    }),
    thigh: surfaceAt(clouds.lThigh, [0.35, 0, 0.94], { keep: band(-0.3, -0.14) }),
    ankle: surfaceAt(clouds.lShin, [0, 0, 1], { keep: band(-0.44, -0.34), wish: [0, -0.4, 0] }),
    back: surfaces.back,
  };
  // the body's skin: a few points of every part to begin with (both sides measured), then whatever the training
  // poses show those miss
  const partOfPoint = p =>
      isHand(p) && /Fore$/.test(p.share[0][0]) ? p.share[0][0].replace('Fore', 'Hand') : p.share[0][0],
    begun = new Set([
      ...bulkSkin(clouds.pelvis, fine.pelvis),
      ...bulkSkin(chest, fine.chest),
      ...bulkSkin(head, fine.head),
    ]);
  for (const s of ['l', 'r']) {
    const fore = clouds[`${s}Fore`],
      handPoints = fore.filter(isHand);
    for (const p of [
      ...limbSkin(clouds[`${s}Upper`], upperArm, fine),
      ...limbSkin(
        fore.filter(p => !isHand(p)),
        forearm,
        fine,
      ),
      ...bulkSkin(handPoints.length ? handPoints : fore, fine.hand),
      ...limbSkin(clouds[`${s}Thigh`], thigh, fine),
      ...limbSkin(clouds[`${s}Shin`], shin, fine),
      ...bulkSkin(clouds[`${s}Foot`], fine.foot),
    ])
      begun.add(p);
  }
  const skin = {};
  for (const p of trainSkin(figure, clouds, begun)) (skin[partOfPoint(p)] ??= []).push(p);
  const headBox = [0, 1, 2].map(k => box(head, k)),
    headMiddle = headBox.map(([lo, hi]) => (lo + hi) / 2);
  return {
    modelled: figure.modelled,
    hipX: r4(joints.lLeg.hip.position.x),
    spineY: r4(joints.spine.position.y),
    neckY: r4(joints.neck.position.y),
    shoulderX: r4(joints.lArm.shoulder.position.x),
    shoulderY: r4(joints.lArm.shoulder.position.y),
    upperArm: r4(upperArm),
    forearm: r4(forearm),
    hand: r4(handBone?.isBone ? -handBone.position.y : (handY[0] + handY[1]) / -2),
    thigh: r4(thigh),
    shin: r4(shin),
    // the boot round the ankle: the sole's height, its ends and its two edges (inner: towards the other foot)
    boot: { sole: r4(soleY), heel: r4(heelZ), toe: r4(toeZ), inner: r4(innerX), outer: r4(outerX) },
    // the head as a ball: its middle from the neck joint and its size
    head: {
      y: r4(headMiddle[1]),
      z: r4(headMiddle[2]),
      r: r4(Math.max(...headBox.map(([lo, hi]) => (hi - lo) / 2))),
    },
    skinR: SKIN_R,
    surfaces,
    targets,
    skin: Object.fromEntries(Object.entries(skin).map(([part, points]) => [part, points.map(skinPoint)])),
    // the body as solids: each limb a chain of balls (the left one's; the right is its mirror image), and a ball or
    // two inside each bulky part
    chains: {
      lUpper: chainOf(clouds.lUpper, upperArm),
      lFore: chainOf(clouds.lFore, -Math.min(...clouds.lFore.map(p => p.at[1]))),
      lThigh: chainOf(clouds.lThigh, thigh),
      lShin: chainOf(clouds.lShin, shin),
    },
    cores: {
      pelvis: [coreOf(clouds.pelvis, [0, -0.02, 0])],
      chest: [coreOf(chest, [0, 0.16, 0]), coreOf(chest, [0, 0.36, 0])],
      head: [coreOf(head, headMiddle)],
    },
  };
}

/** Every figure measured: { soccer, football, 'box.soccer', 'box.football' }. */
export async function measureAll() {
  const figures = await buildFigures();
  return Object.fromEntries(FIGURE_NAMES.map(name => [name, measureFigure(figures[name])]));
}

const HEAD = `// The stage athletes as numbers, measured from the box figure and both models by scripts/sport-rig-measure.mjs.
// Written by that script: do not edit by hand (run it again when a model changes; a test says when).
// Lengths are metres. A surface is a point on its bone and the way out of the figure there, given for the LEFT limb
// (x pointing away from the body; ./rig.js mirrors it for the right). \`skin\` is the body's surface as points of it,
// part by part: [x, y, z] in the part's own joint, or [x, y, z, weight, joint, x, y, z, weight, ...] for a point that
// moves with more than one. \`chains\` are the left limbs as solids: balls [x, y, z, r] from a joint to the next;
// \`cores\` a ball or two inside each bulky part.
`;
export async function dataText() {
  const { format, resolveConfig } = await import('prettier'),
    text = `${HEAD}export const FIGURES = ${JSON.stringify(await measureAll())};\n`;
  return format(text, { ...(await resolveConfig(DATA.pathname)), parser: 'babel' });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const text = await dataText();
  if (process.argv.includes('--check')) {
    const same = fs.existsSync(DATA) && fs.readFileSync(DATA, 'utf8') === text;
    console.log(
      same
        ? 'rig.data.js matches the models'
        : 'rig.data.js no longer matches the models: run without --check',
    );
    process.exit(same ? 0 : 1);
  }
  fs.writeFileSync(DATA, text);
  console.log(`wrote ${DATA.pathname} (${text.length} bytes)`);
}
