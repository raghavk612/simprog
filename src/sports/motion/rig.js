// The stage athlete as numbers: where every joint, every contact surface and every part of the body's surface is for
// a pose (./pose.js), worked out with plain sums (no Three.js). It is the same skeleton ../stage/athlete.js builds and
// ./poser.js poses: a test holds the two together to a thousandth of a millimetre on the box figure and both models.
// The motion code asks it where a boot or a hand is before anything is drawn, so a ball starts on the foot, a held
// football rides the forearm and a falling man lies on the turf, in node's tests exactly as in the browser.
//
// Points are metres in the athlete's own frame: x to his left, y up, z the way he faces, from the spot on the turf he
// is placed at. A bone's frame is its joint and its turn; a point of a bone is joint + turn * point.
import { legReach } from '../stage/poses.js';
import { FIGURES } from './rig.data.js';
import { clamp, mul, place, rotX, rotXYZ, rotXZY, rotY, rotZ, set, turn, fromQ, m3 } from './vec.js';

/** The bones, in the order a skeleton keeps them. */
export const BONE = Object.freeze({
  pelvis: 0,
  chest: 1,
  head: 2,
  lUpper: 3,
  lFore: 4,
  lThigh: 5,
  lShin: 6,
  lFoot: 7,
  rUpper: 8,
  rFore: 9,
  rThigh: 10,
  rShin: 11,
  rFoot: 12,
});
const BONES_N = 13;
const SIDE = { l: 1, r: -1 };
const ANKLE_FLAT = [-0.5, 0.6]; // the stage rig's limits on the ankle of a pose that gives none

/** The contact surfaces, and the bone each is on ('Foot': that side's foot; 'chest': the one chest). */
export const SURFACES = Object.freeze({
  inside: 'Foot',
  outside: 'Foot',
  laces: 'Foot',
  toeTop: 'Foot',
  instepIn: 'Foot',
  toe: 'Foot',
  sole: 'Foot',
  heel: 'Foot',
  shin: 'Shin',
  calf: 'Shin',
  thigh: 'Thigh',
  chest: 'chest',
  ribs: 'chest',
  back: 'chest',
  forehead: 'head',
  palm: 'Fore',
  fingers: 'Fore',
  forearm: 'Fore',
});
/** Where a hand lands on another body, and the bone each is on. */
export const TARGETS = Object.freeze({
  chestPlate: 'chest',
  shoulderPad: 'chest',
  helmetTop: 'head',
  facemask: 'head',
  thigh: 'Thigh',
  ankle: 'Shin',
  back: 'chest',
});
/** The parts of the body's surface a pose is tested with (the name is the design's: each is a capsule of sorts).
 *  A part's skin is points of the real surface; as a solid a limb is a chain of balls and a bulky part a ball or two. */
export const CAPSULES = Object.freeze([
  'pelvis',
  'chest',
  'head',
  'lUpper',
  'lFore',
  'lHand',
  'lThigh',
  'lShin',
  'lFoot',
  'rUpper',
  'rFore',
  'rHand',
  'rThigh',
  'rShin',
  'rFoot',
]);
const PART_BONE = { lHand: 'lFore', rHand: 'rFore' };
const boneOfPart = part => BONE[PART_BONE[part] ?? part];

const boneOf = (kind, side) => (kind[0] === kind[0].toUpperCase() ? BONE[`${side}${kind}`] : BONE[kind]);
const mirrored = ([x, y, z]) => [-x, y, z];
// A direction made one long: the measurements are kept to four places, which leaves one a hair off.
const oneLong = ([x, y, z]) => {
  const size = Math.hypot(x, y, z) || 1;
  return [x / size, y / size, z / size];
};
function sided(table, bones) {
  const out = {};
  for (const [name, { p, n: kept }] of Object.entries(table)) {
    const n = oneLong(kept);
    out[name] = Object.freeze({
      l: Object.freeze({
        bone: boneOf(bones[name], 'l'),
        p: Object.freeze([...p]),
        n: Object.freeze([...n]),
      }),
      r: Object.freeze({
        bone: boneOf(bones[name], 'r'),
        p: Object.freeze(mirrored(p)),
        n: Object.freeze(mirrored(n)),
      }),
    });
  }
  return Object.freeze(out);
}
const SOLID_IN = 6; // numbers a solid's ball has in a figure's list: bone, part, x, y, z, r
// A figure's measurements made ready: both sides of every surface, the skin as one flat list (for each point: its
// part, how many joints hold it, then bone, x, y, z, weight for each), and the solids as another (bone, part, x, y, z,
// r for each ball; `chains` says which runs of it are one limb: [first, count] each).
function ready(name, raw) {
  const skin = [],
    solids = [],
    chains = [];
  let skinCount = 0;
  CAPSULES.forEach((part, index) => {
    for (const point of raw.skin[part] ?? []) {
      const own = boneOfPart(part);
      skinCount += 1;
      if (point.length === 3) {
        skin.push(index, 1, own, point[0], point[1], point[2], 1);
        continue;
      }
      const held = [[own, ...point.slice(0, 4)]];
      for (let i = 4; i < point.length; i += 5) held.push([BONE[point[i]], ...point.slice(i + 1, i + 5)]);
      // the weights are kept to two places: made to add up to one again, or the point would drift towards the turf
      const whole = held.reduce((sum, h) => sum + h[4], 0);
      skin.push(index, held.length, ...held.flatMap(([bone, x, y, z, w]) => [bone, x, y, z, w / whole]));
    }
    const limbPart = /^[lr][A-Z]/.test(part), // a limb's solid is measured for the left and mirrored for the right
      left = limbPart ? `l${part.slice(1)}` : part,
      flip = limbPart && part[0] === 'r' ? -1 : 1,
      balls = raw.chains[left] ?? raw.cores[left];
    if (!balls) return;
    chains.push(solids.length / SOLID_IN, raw.chains[left] ? balls.length : 0);
    for (const [x, y, z, r] of balls) solids.push(boneOfPart(part), index, x * flip, y, z, r);
  });
  return Object.freeze({
    name,
    modelled: raw.modelled,
    hipX: raw.hipX,
    spineY: raw.spineY,
    neckY: raw.neckY,
    shoulderX: raw.shoulderX,
    shoulderY: raw.shoulderY,
    upperArm: raw.upperArm,
    forearm: raw.forearm,
    hand: raw.hand,
    thigh: raw.thigh,
    shin: raw.shin,
    leg: raw.thigh + raw.shin,
    boot: Object.freeze({ ...raw.boot }),
    head: Object.freeze({ ...raw.head }),
    surfaces: sided(raw.surfaces, SURFACES),
    targets: sided(raw.targets, TARGETS),
    skin: Float64Array.from(skin),
    skinCount,
    skinR: raw.skinR,
    solids: Float64Array.from(solids),
    chains: Int32Array.from(chains),
  });
}
const made = new Map();
/**
 * A figure's measurements: 'soccer' and 'football' are the modelled athletes, 'box.soccer' and 'box.football' the
 * box figures that stand in where a model has not loaded ('box' is soccer's).
 */
export function figureOf(name) {
  const key = name === 'box' ? 'box.soccer' : name;
  if (!made.has(key)) {
    if (!FIGURES[key])
      throw new Error(`no figure named ${name} (soccer, football, box.soccer, box.football)`);
    made.set(key, ready(key, FIGURES[key]));
  }
  return made.get(key);
}

/* ---- The skeleton for a pose ---- */

const limb = (O, R, upper, fore, thigh, shin, foot) => ({
  shoulder: O[upper],
  elbow: O[fore],
  wrist: [0, 0, 0],
  hand: [0, 0, 0],
  hip: O[thigh],
  knee: O[shin],
  ankle: O[foot],
  upperR: R[upper],
  foreR: R[fore],
  thighR: R[thigh],
  shinR: R[shin],
  footR: R[foot],
});
/**
 * A skeleton to fill: every joint and every bone's turn, and (once bodyInto has run) the body's skin as points.
 * Made once per athlete; fkInto writes into it.
 *   O[bone], R[bone]   a bone's joint and its turn (BONE gives the index)
 *   hips, spine, neck, head   the middle joints and the middle of the head
 *   l, r               { shoulder, elbow, wrist, hand, hip, knee, ankle } and the limb bones' turns
 */
export function newFk() {
  const O = Array.from({ length: BONES_N }, () => [0, 0, 0]),
    R = Array.from({ length: BONES_N }, () => m3());
  return {
    dims: null,
    O,
    R,
    hips: O[BONE.pelvis],
    spine: O[BONE.chest],
    neck: O[BONE.head],
    head: [0, 0, 0],
    l: limb(O, R, BONE.lUpper, BONE.lFore, BONE.lThigh, BONE.lShin, BONE.lFoot),
    r: limb(O, R, BONE.rUpper, BONE.rFore, BONE.rThigh, BONE.rShin, BONE.rFoot),
    skin: null, // after bodyInto: the skin's points, x, y, z each, in the figure's own order
    skinPart: null, // and the part each is on (an index into CAPSULES)
    solids: null, // after solidsInto: the solids' balls, x, y, z, r each
    madeFor: null, // the figure those lists were sized for
    low: 0, // after bodyInto: the lowest point of the body, the part it is on and which skin point it is
    lowPart: 0,
    lowAt: 0,
  };
}

const local = m3(),
  local2 = m3(),
  offset = [0, 0, 0],
  hipsTurn = [0, 0, 0, 1];
const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);
function armInto(fk, dims, part, s, upper, fore, a) {
  const { O, R } = fk,
    chest = R[BONE.chest];
  place(O[upper], O[BONE.chest], chest, set(offset, s * dims.shoulderX, dims.shoulderY, 0));
  mul(R[upper], chest, rotXZY(local, -a.swing, s * a.out, s * num(a.twist, 0)));
  place(O[fore], O[upper], R[upper], set(offset, 0, -dims.upperArm, 0));
  mul(R[fore], R[upper], rotX(local, -a.elbow));
  if (Number.isFinite(a.roll) && a.roll !== 0) mul(R[fore], R[fore], rotY(local, -s * a.roll));
  place(part.wrist, O[fore], R[fore], set(offset, 0, -dims.forearm, 0));
  place(part.hand, O[fore], R[fore], set(offset, 0, -dims.hand, 0));
}
function legInto(fk, dims, s, thigh, shin, foot, l) {
  const { O, R } = fk,
    pelvis = R[BONE.pelvis];
  place(O[thigh], O[BONE.pelvis], pelvis, set(offset, s * dims.hipX, 0, 0));
  mul(R[thigh], pelvis, rotXZY(local, -l.hip, s * l.out, s * num(l.twist, 0)));
  place(O[shin], O[thigh], R[thigh], set(offset, 0, -dims.thigh, 0));
  mul(R[shin], R[thigh], rotX(local, l.knee));
  place(O[foot], O[shin], R[shin], set(offset, 0, -dims.shin, 0));
  if (Number.isFinite(l.ankle)) {
    rotX(local, -l.ankle);
    if (Number.isFinite(l.footRoll) && l.footRoll !== 0) mul(local, local, rotZ(local2, s * l.footRoll));
  } else rotX(local, clamp(l.hip - l.knee, ANKLE_FLAT[0], ANKLE_FLAT[1]));
  mul(R[foot], R[shin], local);
}
/**
 * Fills only the pelvis of `out` (newFk) for a pose: where the hips are and how they are turned. Enough to put a
 * foot somewhere (./ik.js legToInto) before the legs' own angles are known.
 */
export function pelvisFkInto(pose, dims, out) {
  const { O, R } = out,
    height = num(pose.height, Math.max(legReach(pose.lLeg), legReach(pose.rLeg)) + num(pose.rise, 0));
  out.dims = dims;
  set(O[BONE.pelvis], num(pose.moveX, 0), height, num(pose.moveZ, 0));
  rotY(R[BONE.pelvis], num(pose.turn, 0));
  if (Number.isFinite(pose.hipsW)) {
    hipsTurn[0] = pose.hipsX;
    hipsTurn[1] = pose.hipsY;
    hipsTurn[2] = pose.hipsZ;
    hipsTurn[3] = pose.hipsW;
    mul(R[BONE.pelvis], R[BONE.pelvis], fromQ(local, hipsTurn));
  }
  return out;
}
/**
 * Fills `out` (newFk) with a pose's skeleton for a figure (figureOf): every joint, every bone's turn.
 * With `body` it also fills the body's skin and finds the lowest point of it (bodyInto).
 */
export function fkInto(pose, dims, out, body = false) {
  const { O, R } = out;
  pelvisFkInto(pose, dims, out);
  place(O[BONE.chest], O[BONE.pelvis], R[BONE.pelvis], set(offset, 0, dims.spineY, 0));
  mul(R[BONE.chest], R[BONE.pelvis], rotXYZ(local, pose.lean, pose.twist, pose.tilt));
  place(O[BONE.head], O[BONE.chest], R[BONE.chest], set(offset, 0, dims.neckY, 0));
  mul(R[BONE.head], R[BONE.chest], rotXYZ(local, pose.head, pose.headTurn, num(pose.headTilt, 0)));
  place(out.head, O[BONE.head], R[BONE.head], set(offset, 0, dims.head.y, dims.head.z));
  armInto(out, dims, out.l, 1, BONE.lUpper, BONE.lFore, pose.lArm);
  armInto(out, dims, out.r, -1, BONE.rUpper, BONE.rFore, pose.rArm);
  legInto(out, dims, 1, BONE.lThigh, BONE.lShin, BONE.lFoot, pose.lLeg);
  legInto(out, dims, -1, BONE.rThigh, BONE.rShin, BONE.rFoot, pose.rLeg);
  if (body) bodyInto(out);
  return out;
}

function sizeFor(fk, dims) {
  if (fk.madeFor === dims) return;
  fk.skin = new Float64Array(dims.skinCount * 3);
  fk.skinPart = new Uint8Array(dims.skinCount);
  fk.solids = new Float64Array((dims.solids.length / SOLID_IN) * 4);
  fk.madeFor = dims;
}
/**
 * The body's surface for a filled skeleton: every skin point of the figure (`skin`: x, y, z each, in the athlete's
 * frame; `skinPart` the part each is on) and the lowest point of all of them (`low`, on part `lowPart`). A skin point
 * moves with every joint that holds it, as the model's skin does, so a bent shoulder or hip is where the skin is.
 */
export function bodyInto(fk) {
  const { dims, O, R } = fk,
    list = dims.skin,
    size = dims.skinR;
  sizeFor(fk, dims);
  const { skin, skinPart } = fk;
  let low = Infinity,
    lowPart = 0,
    lowAt = 0;
  for (let i = 0, o = 0, n = 0; i < list.length; o += 3, n++) {
    const part = list[i],
      held = list[i + 1];
    let x = 0,
      y = 0,
      z = 0;
    i += 2;
    for (let k = 0; k < held; k++, i += 5) {
      const at = O[list[i]],
        m = R[list[i]],
        px = list[i + 1],
        py = list[i + 2],
        pz = list[i + 3],
        w = list[i + 4];
      x += w * (at[0] + m[0] * px + m[1] * py + m[2] * pz);
      y += w * (at[1] + m[3] * px + m[4] * py + m[5] * pz);
      z += w * (at[2] + m[6] * px + m[7] * py + m[8] * pz);
    }
    skin[o] = x;
    skin[o + 1] = y;
    skin[o + 2] = z;
    skinPart[n] = part;
    if (y - size < low) {
      low = y - size;
      lowPart = part;
      lowAt = n;
    }
  }
  fk.low = low;
  fk.lowPart = lowPart;
  fk.lowAt = lowAt;
  return fk;
}
/** The lowest point of one part of the body (a name from CAPSULES) of a skeleton whose body has been filled. */
export function lowestOfPart(fk, part) {
  const index = CAPSULES.indexOf(part),
    { skin, skinPart } = fk;
  let low = Infinity;
  for (let n = 0; n < skinPart.length; n++)
    if (skinPart[n] === index && skin[n * 3 + 1] < low) low = skin[n * 3 + 1];
  return low - fk.dims.skinR;
}
/**
 * The body as solids for a filled skeleton (`solids`: x, y, z, r for each ball, in the order of the figure's
 * `solids`): each limb a chain of balls from joint to joint (`dims.chains` says which runs), each bulky part a ball
 * or two inside it. What a ball, or another body, may not be inside.
 */
export function solidsInto(fk) {
  const { dims, O, R } = fk,
    list = dims.solids;
  sizeFor(fk, dims);
  const { solids } = fk;
  for (let i = 0, o = 0; i < list.length; i += SOLID_IN, o += 4) {
    const at = O[list[i]],
      m = R[list[i]],
      x = list[i + 2],
      y = list[i + 3],
      z = list[i + 4];
    solids[o] = at[0] + m[0] * x + m[1] * y + m[2] * z;
    solids[o + 1] = at[1] + m[3] * x + m[4] * y + m[5] * z;
    solids[o + 2] = at[2] + m[6] * x + m[7] * y + m[8] * z;
    solids[o + 3] = list[i + 5];
  }
  return fk;
}
/** The part (an index into CAPSULES) solid ball `n` of a figure belongs to. */
export const partOfSolid = (dims, n) => dims.solids[n * SOLID_IN + 1];

/** Somewhere to put a surface's place: { p: where, n: the way out of the figure there }. */
export const newSurfacePoint = () => ({ p: [0, 0, 0], n: [0, 0, 1] });
function pointInto(fk, entry, out) {
  place(out.p, fk.O[entry.bone], fk.R[entry.bone], entry.p);
  turn(out.n, fk.R[entry.bone], entry.n);
  return out;
}
/** Where a contact surface (a name from SURFACES) of side 'l' or 'r' is on a filled skeleton, and the way it faces. */
export function surfacePointInto(fk, surface, side, out) {
  const entry = fk.dims.surfaces[surface];
  if (!entry) throw new Error(`no surface named ${surface}`);
  return pointInto(fk, entry[side === 'r' ? 'r' : 'l'], out);
}
/** Where a target on the body (a name from TARGETS) is on a filled skeleton, and the way it faces. */
export function targetPointInto(fk, target, side, out) {
  const entry = fk.dims.targets[target];
  if (!entry) throw new Error(`no target named ${target}`);
  return pointInto(fk, entry[side === 'r' ? 'r' : 'l'], out);
}
/** A point given in a bone's own frame (BONE gives the index), on a filled skeleton. */
export const bonePointInto = (fk, bone, point, out) => place(out, fk.O[bone], fk.R[bone], point);
/** +1 for 'l', -1 for 'r': the way a limb's sideways numbers are signed. */
export const signOf = side => SIDE[side] ?? 1;
