// Clean bindings and no skin through the clothes, worked out once per body variant from the meshes themselves (the
// Houdini source is not needed):
//   the binding tube (trim_mesh round the neck, armholes and hems) is smoothed (smoothTrim): as modelled it kinked into
//          flaps at the shoulders; kPush, the direction to lift it off the body (trimPush: the normal of the torso or
//          thigh skin under it, not the tube's own normals)
//   kCover (a vertex attribute on the body skin) x: the skin vertex is under the kit (jersey or shorts), well away from
//          any opening; y, z: it belongs to the limb an arm or leg sleeve follows. The skin shader (materials.js patch,
//          cover) does not draw skin wholly under the kit, nor the sleeved limb's skin between the sleeve's two planes
//          (sleeveRims), so a bending elbow or hip can never push it through and a sleeve's edge is straight.
//   feet: the shoe's zones (upper, toe box, heel counter, side panel, midsole band, outsole) and the sock lines
//          (shoeZones), for the shoe shader and the sock the skin shader draws
//   kHairEdge (a vertex attribute on each hair style): how far the vertex is from the hair's edge (its hairline, where the
//          cut through the skull was dropped), for the soft hairline the hair shader draws (materials.js hairMaterial)
// The meshes' vertices are split along their UV seams, so positions are welded within a small tolerance, in the template's
// rest pose.
import * as THREE from 'three';
import { KIT_INFLATE, TRIM_INFLATE } from './materials.js';

function worldPositions(mesh) {
  mesh.updateWorldMatrix(true, false);
  const a = mesh.geometry.attributes.position,
    out = new Float64Array(a.count * 3),
    v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i).applyMatrix4(mesh.matrixWorld);
    out[i * 3] = v.x;
    out[i * 3 + 1] = v.y;
    out[i * 3 + 2] = v.z;
  }
  return out;
}
const triIndex = g =>
  g.index ? g.index.array : Uint32Array.from({ length: g.attributes.position.count }, (_, i) => i);

/* Fit the imported kit to an athletic silhouette without changing its topology or the skeleton. The source tank's
   armholes are very deep and its shoulder straps stand above the deltoids; its shorts flare into square tubes. One
   smooth deformation moves fabric and binding together, keeping the UV atlas, skin weights and open seams intact.
   Normals and tangents follow the deformation's Jacobian, so existing baked cloth detail remains in its tangent frame.
   This runs once on the shared template, including its far mesh, never while a player moves. */
export function tailorKit(named, bones) {
  const shoulder = bones.shoulder_L?.getWorldPosition(new THREE.Vector3()),
    hip = bones.hip_L?.getWorldPosition(new THREE.Vector3());
  if (!shoulder || !hip) return { moved: 0, worst: 0 };
  const scale = shoulder.y / 1.65734,
    sx = shoulder.x,
    sy = shoulder.y,
    waist = hip.y + 0.148 * scale,
    smooth = (lo, hi, v) => {
      const t = THREE.MathUtils.clamp((v - lo) / (hi - lo), 0, 1);
      return t * t * (3 - 2 * t);
    },
    bell = (v, at, width) => Math.exp(-(((v - at) / width) ** 2)),
    deform = (x, y, z) => {
      const side = smooth(sx * 0.45, sx * 0.77, Math.abs(x)),
        upper = smooth(sy - 0.39 * scale, sy - 0.23 * scale, y),
        // Lift the lower armhole and move its front/back edges toward the arm, giving the straps useful width.
        underarm = side * bell(y, sy - 0.22 * scale, 0.105 * scale),
        strap = side * upper * bell(y, sy + 0.045 * scale, 0.13 * scale),
        lower = 1 - smooth(waist - 0.34 * scale, waist + 0.02 * scale, y),
        tuck = bell(y, waist, 0.075 * scale);
      let px = x + Math.sign(x) * 0.012 * scale * strap,
        py = y + 0.045 * scale * underarm,
        pz = z;
      // Narrow each leg about its own axis; leave the hem height unchanged because the underlying mesh is cut there.
      const axis = Math.sign(x) * hip.x;
      px -= (x - axis) * 0.17 * lower;
      pz *= 1 - 0.11 * lower;
      px *= 1 - 0.025 * tuck;
      pz *= 1 - 0.035 * tuck;
      // Cloth pulls from the arm openings into an uneven tuck, rather than following the torso like a plastic shell.
      // These broad, unequal ridges leave the chest print quiet; the shorts gather separately below the waistband.
      const normalizedX = x / scale,
        drop = (waist + 0.47 * scale - y) / scale,
        jersey = smooth(waist - 0.01 * scale, waist + 0.045 * scale, y),
        frontBack = smooth(0.035 * scale, 0.085 * scale, Math.abs(z)),
        ridge = (at, width) => Math.exp(-Math.pow((normalizedX - at) / width, 2)),
        drape =
          smooth(0.03, 0.4, drop) *
          (0.01 * ridge(-0.14 + drop * 0.16, 0.022) +
            0.007 * ridge(0.15 - drop * 0.1, 0.026) -
            0.003 * ridge(-0.105 + drop * 0.16, 0.023)),
        legX = (x - Math.sign(x) * hip.x) / scale,
        legFold =
          smooth(waist - 0.015 * scale, waist - 0.25 * scale, y) *
          (0.007 * Math.exp(-Math.pow((legX + 0.045) / 0.022, 2)) +
            0.004 * Math.exp(-Math.pow((legX - 0.065) / 0.028, 2))),
        wrinkle = jersey * drape + (1 - jersey) * legFold;
      pz += Math.sign(z) * scale * frontBack * wrinkle;
      return [px, py, pz];
    },
    seen = new Set(),
    jacobian = new THREE.Matrix3(),
    normalMatrix = new THREE.Matrix3(),
    n = new THREE.Vector3(),
    tangent = new THREE.Vector3(),
    eps = 0.0001 * scale;
  let moved = 0,
    worst = 0;
  for (const [name, mesh] of Object.entries(named)) {
    if (!/^(jersey|shorts|trim)_mesh(?:_lod1)?$/.test(name)) continue;
    const g = mesh.geometry,
      p = g.attributes.position,
      normal = g.attributes.normal,
      push = g.attributes.kPush,
      t = g.attributes.tangent;
    if (seen.has(p)) continue;
    seen.add(p);
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i), p.getZ(i)],
        q = deform(...v),
        cols = v.map((_, k) => {
          const a = [...v],
            b = [...v];
          a[k] += eps;
          b[k] -= eps;
          const hi = deform(...a),
            lo = deform(...b);
          return hi.map((x, j) => (x - lo[j]) / (2 * eps));
        });
      jacobian.set(...[0, 1, 2].flatMap(k => cols.map(c => c[k])));
      normalMatrix.copy(jacobian).invert().transpose();
      n.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
      if (push) {
        tangent.fromBufferAttribute(push, i).applyMatrix3(normalMatrix).normalize();
        push.setXYZ(i, tangent.x, tangent.y, tangent.z);
      }
      if (t) {
        tangent.fromBufferAttribute(t, i).applyMatrix3(jacobian);
        tangent.addScaledVector(n, -tangent.dot(n)).normalize();
        t.setXYZ(i, tangent.x, tangent.y, tangent.z);
      }
      p.setXYZ(i, ...q);
      const d = Math.hypot(...q.map((x, k) => x - v[k]));
      if (d > 1e-5) moved++;
      worst = Math.max(worst, d);
    }
    p.needsUpdate = normal.needsUpdate = true;
    if (t) t.needsUpdate = true;
    if (push) push.needsUpdate = true;
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }
  return { moved, worst };
}

/* Nearest-point distances to a point set, through a uniform grid. */
function pointGrid(pos, cell) {
  const grid = new Map(),
    key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  for (let i = 0; i < pos.length / 3; i++) {
    const k = key(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  }
  return (x, y, z, max) => {
    let best = max;
    const cx = Math.floor(x / cell),
      cy = Math.floor(y / cell),
      cz = Math.floor(z / cell),
      r = Math.ceil(max / cell);
    for (let dx = -r; dx <= r; dx++)
      for (let dy = -r; dy <= r; dy++)
        for (let dz = -r; dz <= r; dz++)
          for (const i of grid.get(`${cx + dx},${cy + dy},${cz + dz}`) || []) {
            const d = Math.hypot(pos[i * 3] - x, pos[i * 3 + 1] - y, pos[i * 3 + 2] - z);
            if (d < best) best = d;
          }
    return best;
  };
}

/* The binding tube (trim_mesh): smoothed. As modelled it kinks into flaps where it turns at the shoulders. Each vertex is
   welded to its neighbours (the tube's panels meet with small gaps), then Taubin smoothing relaxes the kinks without
   shrinking the tube (plain Laplacian smoothing shrank it into the jersey). Rest-pose positions in the mesh's own space;
   the skinning weights stay as they are. */
export function smoothTrim(mesh, { steps = 6, lambda = 0.5, tol = 0.002 } = {}) {
  const g = mesh.geometry,
    a = g.attributes.position,
    n = a.count,
    id = new Int32Array(n),
    P = [],
    grid = new Map(),
    cell = v => Math.floor(v / tol);
  for (let i = 0; i < n; i++) {
    const x = a.getX(i),
      y = a.getY(i),
      z = a.getZ(i);
    let w = -1;
    for (let dx = -1; dx <= 1 && w < 0; dx++)
      for (let dy = -1; dy <= 1 && w < 0; dy++)
        for (let dz = -1; dz <= 1 && w < 0; dz++)
          for (const q of grid.get(`${cell(x) + dx},${cell(y) + dy},${cell(z) + dz}`) || [])
            if (Math.hypot(P[q][0] - x, P[q][1] - y, P[q][2] - z) <= tol) {
              w = q;
              break;
            }
    if (w < 0) {
      w = P.length;
      P.push([x, y, z]);
      const k = `${cell(x)},${cell(y)},${cell(z)}`;
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(w);
    }
    id[i] = w;
  }
  const nbr = P.map(() => new Set()),
    idx = triIndex(g);
  for (let t = 0; t < idx.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const u = id[idx[t + e]],
        v = id[idx[t + ((e + 1) % 3)]];
      if (u !== v) {
        nbr[u].add(v);
        nbr[v].add(u);
      }
    }
  let cur = P;
  // Taubin smoothing: each shrinking step is followed by an inflating one, so kinks relax without the tube shrinking
  // into the jersey
  for (let it = 0; it < steps * 2; it++) {
    const f = it % 2 ? -(lambda + 0.03) : lambda;
    cur = cur.map((p, w) => {
      if (!nbr[w].size) return p;
      const m = [0, 0, 0];
      for (const q of nbr[w]) for (let k = 0; k < 3; k++) m[k] += cur[q][k] / nbr[w].size;
      return p.map((v, k) => v + f * (m[k] - v));
    });
  }
  for (let i = 0; i < n; i++) a.setXYZ(i, ...cur[id[i]]);
  a.needsUpdate = true;
  g.computeBoundingSphere();
  return cur.length;
}

/* Whether a skin vertex follows the torso or a thigh most (the skin the kit can lie on). */
function torsoSkin(body) {
  const g = body.geometry,
    bones = body.skeleton?.bones.map(b => b.name) || [],
    torso = new Set(['pelvis', 'spine', 'chest', 'hip_L', 'hip_R']),
    sIdx = g.attributes.skinIndex,
    sW = g.attributes.skinWeight;
  return i => {
    if (!sIdx || !bones.length) return true;
    let best = 0,
      w = -1;
    for (let k = 0; k < 4; k++)
      if (sW.getComponent(i, k) > w) {
        w = sW.getComponent(i, k);
        best = sIdx.getComponent(i, k);
      }
    return torso.has(bones[best]);
  };
}
/* kPush on the binding: the direction to lift each of its vertices off the body (materials.js push), the normal of the
   nearest skin vertex. The tube's own normals point all the way round it; the skin's say which way is out from the body,
   the way the jersey itself is lifted. A vertex with no skin within 12 cm keeps its own normal. */
export function trimPush(trim, body) {
  const tp = worldPositions(trim),
    bp = worldPositions(body),
    bn = body.geometry.attributes.normal,
    tn = trim.geometry.attributes.normal,
    n = trim.geometry.attributes.position.count,
    out = new Float32Array(n * 3),
    CELL = 0.04,
    grid = new Map(),
    key = (x, y, z) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`,
    toWorld = new THREE.Matrix3().getNormalMatrix(body.matrixWorld),
    toTrim = new THREE.Matrix4().copy(trim.matrixWorld).invert(),
    v = new THREE.Vector3();
  // only skin the kit lies on (torso and thighs): in the rest pose the hands hang beside the shorts, palms in, and the arms
  // pass through the armholes; their normals would push the binding into the body
  const torso = torsoSkin(body);
  for (let i = 0; i < bp.length / 3; i++) {
    if (!torso(i)) continue;
    const k = key(bp[i * 3], bp[i * 3 + 1], bp[i * 3 + 2]);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  }
  for (let i = 0; i < n; i++) {
    const x = tp[i * 3],
      y = tp[i * 3 + 1],
      z = tp[i * 3 + 2],
      cx = Math.floor(x / CELL),
      cy = Math.floor(y / CELL),
      cz = Math.floor(z / CELL);
    let best = 0.12,
      at = -1;
    for (let dx = -3; dx <= 3; dx++)
      for (let dy = -3; dy <= 3; dy++)
        for (let dz = -3; dz <= 3; dz++)
          for (const j of grid.get(`${cx + dx},${cy + dy},${cz + dz}`) || []) {
            const d = Math.hypot(bp[j * 3] - x, bp[j * 3 + 1] - y, bp[j * 3 + 2] - z);
            if (d < best) {
              best = d;
              at = j;
            }
          }
    if (at < 0) v.fromBufferAttribute(tn, i);
    else v.fromBufferAttribute(bn, at).applyMatrix3(toWorld).transformDirection(toTrim);
    v.normalize();
    out[i * 3] = v.x;
    out[i * 3 + 1] = v.y;
    out[i * 3 + 2] = v.z;
  }
  trim.geometry.setAttribute('kPush', new THREE.BufferAttribute(out, 3));
  return out;
}

/* The binding tube's rings, as modelled (before smoothTrim, which bends them): its vertices joined by its short edges
   (round a ring the edges are about a centimetre, along the tube about six), the seams' doubles included. Ring id per
   vertex; kept on the mesh's userData.tubeRings for fitKitEdges. */
export function tubeRings(trim) {
  const g = trim.geometry,
    a = g.attributes.position,
    n = a.count,
    up = Array.from({ length: n }, (_, i) => i),
    find = x => (up[x] === x ? x : (up[x] = find(up[x]))),
    d = (i, j) => Math.hypot(a.getX(i) - a.getX(j), a.getY(i) - a.getY(j), a.getZ(i) - a.getZ(j)),
    idx = triIndex(g),
    edges = [];
  for (let t = 0; t < idx.length; t += 3)
    for (let e = 0; e < 3; e++) edges.push([idx[t + e], idx[t + ((e + 1) % 3)]]);
  const len = edges.map(([i, j]) => d(i, j)).sort((x, y) => x - y),
    short = 2.5 * len[Math.floor(len.length * 0.25)];
  for (const [i, j] of edges) if (d(i, j) < short) up[find(i)] = find(j);
  // the seams' doubles: one position, one ring
  const at = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(a.getX(i) * 1e4)},${Math.round(a.getY(i) * 1e4)},${Math.round(a.getZ(i) * 1e4)}`;
    if (at.has(k)) up[find(i)] = find(at.get(k));
    else at.set(k, i);
  }
  const ring = Int32Array.from({ length: n }, (_, i) => find(i));
  trim.userData.tubeRings = ring;
  return ring;
}

/* A sewn binding is a broad, thin band, not a round cord. Flatten each original tube ring toward the cloth, widening
   it within the cloth's plane. Its centre line and skin weights stay fixed, including at the shoulder turns. */
function flattenBinding(trim) {
  const g = trim.geometry,
    p = g.attributes.position,
    normal = g.attributes.normal,
    tangent = g.attributes.tangent,
    push = g.attributes.kPush,
    rings = trim.userData.tubeRings,
    centers = new Map(),
    delta = new THREE.Vector3(),
    out = new THREE.Vector3(),
    n = new THREE.Vector3();
  if (!rings || !push) return;
  for (let i = 0; i < p.count; i++) {
    const id = rings[i];
    if (!centers.has(id)) centers.set(id, { sum: new THREE.Vector3(), count: 0 });
    const c = centers.get(id);
    c.sum.add(delta.fromBufferAttribute(p, i));
    c.count++;
  }
  for (const c of centers.values()) c.sum.divideScalar(c.count);
  for (let i = 0; i < p.count; i++) {
    const c = centers.get(rings[i]).sum;
    out.fromBufferAttribute(push, i).normalize();
    delta.fromBufferAttribute(p, i).sub(c);
    const depth = delta.dot(out);
    delta
      .multiplyScalar(1.45)
      .addScaledVector(out, depth * (0.5 - 1.45))
      .add(c);
    p.setXYZ(i, delta.x, delta.y, delta.z);
    n.fromBufferAttribute(normal, i);
    const facing = n.dot(out);
    n.multiplyScalar(1 / 1.45)
      .addScaledVector(out, facing * (2 - 1 / 1.45))
      .normalize();
    normal.setXYZ(i, n.x, n.y, n.z);
    if (tangent) {
      delta.fromBufferAttribute(tangent, i);
      const d = delta.dot(out);
      delta.multiplyScalar(1.45).addScaledVector(out, d * (0.5 - 1.45));
      delta.addScaledVector(n, -delta.dot(n)).normalize();
      tangent.setXYZ(i, delta.x, delta.y, delta.z);
    }
  }
  p.needsUpdate = normal.needsUpdate = true;
  if (tangent) tangent.needsUpdate = true;
}
/* The binding as drawn, as a centre line: each ring's centre and radius (tubeRings), and the segments between the
   rings a face joins, by tube (one closed tube per opening). tp: the tube's vertex positions (flat xyz). */
function tubeLines(tp, idx, ringOf) {
  const n = tp.length / 3,
    edges = [];
  for (let t = 0; t < idx.length; t += 3)
    for (let e = 0; e < 3; e++) edges.push([idx[t + e], idx[t + ((e + 1) % 3)]]);
  const find = i => ringOf[i];
  const ring = new Map();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    if (!ring.has(r)) ring.set(r, { c: new THREE.Vector3(), pts: [], r: 0 });
    const R = ring.get(r),
      p = new THREE.Vector3(tp[i * 3], tp[i * 3 + 1], tp[i * 3 + 2]);
    if (!R.pts.some(q => q.distanceToSquared(p) < 1e-8)) R.pts.push(p); // the seams' doubles once
  }
  for (const R of ring.values()) {
    for (const p of R.pts) R.c.addScaledVector(p, 1 / R.pts.length);
    for (const p of R.pts) R.r += p.distanceTo(R.c) / R.pts.length;
  }
  // segments between rings, and the tube each belongs to (rings joined by segments)
  const seen = new Set(),
    segs = [],
    tup = new Map(),
    tf = x => (tup.get(x) === x ? x : (tup.set(x, tf(tup.get(x))), tup.get(x)));
  for (const r of ring.keys()) tup.set(r, r);
  for (const [i, j] of edges) {
    const a = find(i),
      b = find(j);
    if (a === b) continue;
    const k = a < b ? `${a},${b}` : `${b},${a}`;
    if (seen.has(k)) continue;
    seen.add(k);
    segs.push({ a: ring.get(a), b: ring.get(b), ra: a });
    tup.set(tf(a), tf(b));
  }
  for (const s of segs) s.tube = tf(s.ra);
  return segs;
}

/* Distance from the actual sewn opening, carried as a vertex attribute through skinning. The shader can put two
   rows of stitching just inside a curved neckline/armhole/hem without guessing its shape or allocating another mesh. */
export function clothSeams(cloth, trim) {
  const p = cloth.geometry.attributes.position,
    tp = trim.geometry.attributes.position,
    lines = tubeLines(tp.array, triIndex(trim.geometry), trim.userData.tubeRings || tubeRings(trim)),
    segments = lines.map(({ a, b }) => {
      const dx = b.c.x - a.c.x,
        dy = b.c.y - a.c.y,
        dz = b.c.z - a.c.z;
      return [a.c.x, a.c.y, a.c.z, dx, dy, dz, Math.max(dx * dx + dy * dy + dz * dz, 1e-12)];
    }),
    values = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    let best = 0.12 ** 2;
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    for (const [ax, ay, az, dx, dy, dz, length2] of segments) {
      if (Math.abs(y - ay) > 0.16) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / length2)),
        d = (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2 + (z - az - dz * t) ** 2;
      best = Math.min(best, d);
    }
    values[i] = Math.sqrt(best);
  }
  const attribute = new THREE.Float32BufferAttribute(values, 1);
  cloth.geometry.setAttribute('kClothSeam', attribute);
  return attribute;
}
/* The kit's open edges into the binding. The build sweeps the binding along each opening's cut edge after smoothing that
   edge's line (scripts/build_players.py add_trim), so where the cut wanders the fabric's edge runs up to 4 cm outside
   the tube: a ragged rim of kit beyond the binding at the neck and armholes, and the binding showing only in pieces
   where the fabric lies over it. Each edge vertex outside the tube (as drawn: the kit pushed out KIT_INFLATE along its
   normal, the binding TRIM_INFLATE along kPush) moves toward the tube's centre line until it is EDGE_DEPTH inside the
   tube's five flat sides (inside the circle they touch, 0.81 of the radius); the fabric near the edge follows (the moves
   of the nearest edge vertices, fading out over a band at least 2.5 times as wide as the move, so no triangle folds
   over). Edges whose own tube is not within 2 cm (the jersey's hem, tucked into the shorts) stay. Bind pose, in place on
   the mesh's positions (the far mesh shares them in the GLB). Returns the edge vertices moved and the largest move. */
export const EDGE_DEPTH = 0.0045;
const INSCRIBED = Math.cos(Math.PI / 5); // a five-sided tube's flat sides, as a fraction of its radius
export function fitKitEdges(cloth, trim, opts = {}) {
  const { clothInflate = KIT_INFLATE, trimInflate = TRIM_INFLATE, pass = 0 } = opts;
  const g = cloth.geometry,
    a = g.attributes.position,
    cn = g.attributes.normal,
    n = a.count,
    cp = worldPositions(cloth),
    tp = worldPositions(trim),
    tpush = trim.geometry.attributes.kPush || trim.geometry.attributes.normal,
    toWorldN = new THREE.Matrix3().getNormalMatrix(cloth.matrixWorld),
    trimN = new THREE.Matrix3().getNormalMatrix(trim.matrixWorld),
    toLocal = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().copy(cloth.matrixWorld).invert()),
    v = new THREE.Vector3();
  // as drawn: both pushed out
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(cn, i).applyMatrix3(toWorldN).normalize();
    for (let k = 0; k < 3; k++) cp[i * 3 + k] += v.getComponent(k) * clothInflate;
  }
  for (let i = 0; i < tp.length / 3; i++) {
    v.fromBufferAttribute(tpush, i).applyMatrix3(trimN).normalize();
    for (let k = 0; k < 3; k++) tp[i * 3 + k] += v.getComponent(k) * trimInflate;
  }
  // the cloth's vertices welded across UV seams (1 mm), its open edges (welded edges used by one triangle)
  const id = new Int32Array(n),
    rep = [],
    wg = new Map(),
    cell = 0.001,
    wk = (x, y, z) => `${Math.round(x / cell)},${Math.round(y / cell)},${Math.round(z / cell)}`;
  for (let i = 0; i < n; i++) {
    const k = wk(a.getX(i), a.getY(i), a.getZ(i));
    if (!wg.has(k)) wg.set(k, rep.push(i) - 1);
    id[i] = wg.get(k);
  }
  const uses = new Map(),
    idx = triIndex(g);
  for (let t = 0; t < idx.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const p = id[idx[t + e]],
        q = id[idx[t + ((e + 1) % 3)]];
      if (p === q) continue;
      const k = p < q ? p * n + q : q * n + p;
      uses.set(k, (uses.get(k) || 0) + 1);
    }
  // the open edges' loops (welded vertex -> loop)
  const loopOf = new Map(),
    up = [],
    find = x => (up[x] === x ? x : (up[x] = find(up[x])));
  for (const [k, c] of uses) {
    if (c !== 1) continue;
    const p = Math.floor(k / n),
      q = k % n;
    for (const x of [p, q]) if (!loopOf.has(x)) loopOf.set(x, up.push(up.length) - 1);
    up[find(loopOf.get(p))] = find(loopOf.get(q));
  }
  const edge = new Set(loopOf.keys()),
    segs = tubeLines(tp, triIndex(trim.geometry), trim.userData.tubeRings || tubeRings(trim)),
    P = new THREE.Vector3(),
    C = new THREE.Vector3(),
    S = new THREE.Line3();
  // the nearest point of a tube's centre line (of one tube, or of any) to P: {c, r (the radius there), d, tube}
  for (const s of segs) {
    s.mid = s.a.c.clone().add(s.b.c).multiplyScalar(0.5);
    s.half = s.a.c.distanceTo(s.b.c) / 2;
  }
  const nearest = (tube = null) => {
    let best = null,
      bd = Infinity;
    for (const s of segs) {
      if ((tube != null && s.tube !== tube) || s.mid.distanceTo(P) - s.half >= bd) continue;
      S.set(s.a.c, s.b.c);
      const t = S.closestPointToPointParameter(P, true);
      S.at(t, C);
      const d = C.distanceTo(P);
      if (d < bd) {
        bd = d;
        best = { c: C.clone(), r: s.a.r + (s.b.r - s.a.r) * t, d, tube: s.tube };
      }
    }
    return best;
  };
  const at = w => P.set(cp[rep[w] * 3], cp[rep[w] * 3 + 1], cp[rep[w] * 3 + 2]);
  // each loop's own binding: the tube most of its vertices lie nearest, if they lie close to its surface (median under
  // 2 cm; the jersey's hem, tucked into the shorts, passes near the waist's binding only here and there)
  const tubeOf = new Map(),
    near = new Map();
  for (const w of edge) {
    at(w);
    const L = find(loopOf.get(w)),
      b = nearest();
    if (!near.has(L)) near.set(L, []);
    near.get(L).push(b);
  }
  for (const [L, list] of near) {
    const votes = new Map();
    for (const b of list) votes.set(b.tube, (votes.get(b.tube) || 0) + 1);
    const tube = [...votes].sort((x, y) => y[1] - x[1])[0][0],
      ds = list.map(b => (b.tube === tube ? b.d - b.r : Infinity)).sort((x, y) => x - y);
    if (ds[ds.length >> 1] < 0.02) tubeOf.set(L, tube);
  }
  // each edge vertex of a bound loop: its move toward the centre line if it lies outside the tube's flat sides
  const moves = [];
  let worst = 0;
  for (const w of edge) {
    const tube = tubeOf.get(find(loopOf.get(w)));
    if (tube == null) continue;
    at(w);
    const b = nearest(tube),
      inner = Math.max(0.001, b.r * INSCRIBED - EDGE_DEPTH);
    if (b.d <= inner + 0.00015) continue; // seated to within 0.15 mm; ignore floating-point seam chatter
    const d = P.clone()
      .sub(b.c)
      .multiplyScalar(inner / b.d - 1);
    moves.push({ w, p: P.clone(), d, reach: Math.max(0.015, 2.5 * d.length()) });
    worst = Math.max(worst, d.length());
  }
  if (!moves.length) return { moved: 0, worst: 0 };
  // every cloth vertex (welded): the moves of the nearest edge vertices (inverse square distance), faded out with the
  // distance to the nearest of them over their reach; an edge vertex takes its own move
  const own = new Map(moves.map(m => [m.w, m])),
    shift = new Map();
  for (let w = 0; w < rep.length; w++) {
    const m = own.get(w);
    if (m) {
      shift.set(w, m.d);
      continue;
    }
    if (pass > 0 && edge.has(w)) continue; // keep an already seated edge fixed during the correction passes
    // (an edge vertex already inside the tube moves with its neighbours, so the fabric between them does not fold)
    const i = rep[w];
    P.set(cp[i * 3], cp[i * 3 + 1], cp[i * 3 + 2]);
    let sw = 0,
      dmin = Infinity,
      reach = 0;
    const sum = new THREE.Vector3();
    for (const mv of moves) {
      const d2 = mv.p.distanceToSquared(P);
      if (d2 > 0.0144) continue; // 12 cm: too far to matter
      const k = 1 / (d2 + 1e-6);
      sw += k;
      sum.addScaledVector(mv.d, k);
      reach += k * mv.reach;
      dmin = Math.min(dmin, Math.sqrt(d2));
    }
    if (!sw) continue;
    reach /= sw;
    const t = Math.min(1, dmin / reach),
      fade = 1 - t * t * (3 - 2 * t);
    if (fade > 0) shift.set(w, sum.multiplyScalar(fade / sw));
  }
  for (let i = 0; i < n; i++) {
    const d = shift.get(id[i]);
    if (!d) continue;
    v.copy(d).applyMatrix3(toLocal);
    a.setXYZ(i, a.getX(i) + v.x, a.getY(i) + v.y, a.getZ(i) + v.z);
  }
  a.needsUpdate = true;
  g.computeBoundingSphere();
  // Two small correction passes catch the few vertices an edge neighbour carried back out, including the tapered hems.
  if (pass < 2) fitKitEdges(cloth, trim, { ...opts, pass: pass + 1 });
  return { moved: moves.length, worst };
}

/* kCover on the body skin: which clothing (slot 0 kit, 1 arm sleeve, 2 leg sleeve) is over each skin vertex. A short ray
   out along the skin's normal must hit that clothing, and (for the kit) away from its openings. */
export function coverField(body, cloths, trim) {
  const g = body.geometry,
    pos = worldPositions(body),
    nrm = g.attributes.normal,
    n = g.attributes.position.count,
    cover = new Float32Array(n * 3),
    CELL = 0.1,
    grid = new Map(),
    key = (x, y, z) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`,
    nearTrim = trim ? pointGrid(worldPositions(trim), 0.07) : () => 1;
  for (const { mesh, slot } of cloths) {
    const cp = worldPositions(mesh),
      idx = triIndex(mesh.geometry),
      cn = mesh.geometry.attributes.normal,
      nmc = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    for (let t = 0; t < idx.length; t += 3) {
      const v = [0, 1, 2].map(
          e => new THREE.Vector3(cp[idx[t + e] * 3], cp[idx[t + e] * 3 + 1], cp[idx[t + e] * 3 + 2]),
        ),
        // facing from the mesh's own normals (its winding is not always consistent)
        tri = {
          v,
          slot,
          n: [0, 1, 2]
            .reduce(
              (a, e) => a.add(new THREE.Vector3().fromBufferAttribute(cn, idx[t + e])),
              new THREE.Vector3(),
            )
            .applyMatrix3(nmc)
            .normalize(),
        },
        // into every cell its bounds reach, grown by the ray's length (a skin vertex looks up only its own cell)
        lo = [0, 1, 2].map(k => Math.floor((Math.min(...v.map(p => p.getComponent(k))) - 0.075) / CELL)),
        hi = [0, 1, 2].map(k => Math.floor((Math.max(...v.map(p => p.getComponent(k))) + 0.075) / CELL));
      for (let x = lo[0]; x <= hi[0]; x++)
        for (let y = lo[1]; y <= hi[1]; y++)
          for (let z = lo[2]; z <= hi[2]; z++) {
            const k = `${x},${y},${z}`;
            if (!grid.has(k)) grid.set(k, []);
            grid.get(k).push(tri);
          }
    }
  }
  // which bones the kit can cover: a hand or forearm hanging beside the shorts in the rest pose never is under them
  const kitBone = torsoSkin(body);
  const ray = new THREE.Ray(),
    hit = new THREE.Vector3(),
    N = new THREE.Vector3(),
    o = new THREE.Vector3(),
    nm = new THREE.Matrix3().getNormalMatrix(body.matrixWorld);
  for (let i = 0; i < n; i++) {
    N.fromBufferAttribute(nrm, i).applyMatrix3(nm).normalize();
    o.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    // skin near an opening stays drawn: through an armhole or under a hem it can be seen (asked only when it matters)
    let open = null;
    ray.set(o.clone().addScaledVector(N, -0.004), N);
    for (const tri of grid.get(key(o.x, o.y, o.z)) || []) {
      if (cover[i * 3 + tri.slot] || (tri.slot === 0 && !kitBone(i))) continue;
      if (tri.slot === 0 && (open ??= nearTrim(o.x, o.y, o.z, 0.07) < 0.07)) continue;
      // the cloth must lie over the skin (a loose jersey hangs a few cm off it) and face the same way: an arm hanging beside the
      // shorts in the rest pose looks at the shorts' outside, which faces back at it
      if (tri.n.dot(N) < 0.5) continue;
      const p = ray.intersectTriangle(tri.v[0], tri.v[1], tri.v[2], false, hit);
      if (p && p.distanceTo(o) < 0.07) cover[i * 3 + tri.slot] = 1;
    }
  }
  // the sleeves (slots 1 and 2): every skin vertex of the limb a sleeve follows is marked; the skin shader hides it only
  // between the sleeve's planes (sleeveRims), so the edge is a straight line across the limb wherever the skin's
  // triangles end (marking only the skin a ray finds under the sleeve left a zig-zag of skin poking through at its rim)
  for (const { mesh, slot } of cloths) {
    if (slot === 0) continue;
    const limb = sleeveBones(mesh, body);
    for (let i = 0; i < n; i++) cover[i * 3 + slot] = limb(i) ? 1 : 0;
  }
  g.setAttribute('kCover', new THREE.BufferAttribute(cover, 3));
  return cover;
}
/* Which skin vertices follow the bones a sleeve follows (most of its weight on one of them). */
function sleeveBones(sleeve, body) {
  const names = sleeve.skeleton?.bones.map(b => b.name) || [],
    si = sleeve.geometry.attributes.skinIndex,
    count = new Map();
  if (si)
    for (let i = 0; i < si.count; i++) count.set(names[si.getX(i)], (count.get(names[si.getX(i)]) || 0) + 1);
  const total = si?.count || 1,
    limb = new Set([...count].filter(([, c]) => c > total * 0.1).map(([b]) => b)),
    bones = body.skeleton?.bones.map(b => b.name) || [],
    bi = body.geometry.attributes.skinIndex,
    bw = body.geometry.attributes.skinWeight;
  return i => {
    if (!bi) return false;
    let best = 0;
    for (let k = 1; k < 4; k++) if (bw.getComponent(i, k) > bw.getComponent(i, best)) best = k;
    return limb.has(bones[bi.getComponent(i, best)]);
  };
}
/* A sleeve's two planes in the bind pose (heights; the limbs hang straight, so a height is a cut across the limb): the top
   is the lowest point of its top rim all the way round, the bottom the highest point of its bottom rim, so the sleeve is
   whole between them. The sleeve is drawn and the skin under it hidden between the same two planes (materials.js cut,
   kArmRim/kLegRim): a straight, clean edge. */
export function sleeveRims(sleeve) {
  const p = sleeve.geometry.attributes.position;
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 0; i < p.count; i++) {
    lo = Math.min(lo, p.getY(i));
    hi = Math.max(hi, p.getY(i));
  }
  const rim = end => {
    const near = [];
    for (let i = 0; i < p.count; i++) if (end > 0 ? p.getY(i) > hi - 0.1 : p.getY(i) < lo + 0.1) near.push(i);
    let cx = 0,
      cz = 0;
    for (const i of near) {
      cx += p.getX(i) / near.length;
      cz += p.getZ(i) / near.length;
    }
    const bins = new Array(16).fill(end > 0 ? -Infinity : Infinity);
    for (const i of near) {
      const k =
        Math.floor(((Math.atan2(p.getZ(i) - cz, p.getX(i) - cx) + Math.PI) / (2 * Math.PI)) * 16) % 16;
      bins[k] = end > 0 ? Math.max(bins[k], p.getY(i)) : Math.min(bins[k], p.getY(i));
    }
    const f = bins.filter(Number.isFinite);
    return end > 0 ? Math.min(...f) : Math.max(...f);
  };
  return { top: rim(1), bottom: rim(-1) };
}

/* The hands, for the finger curl (materials.js patch, hands): the rigid hand hangs straight down in the bind pose, palm
   to the thigh, width front to back. Per hand: the wrist bone's index in the skin's skeleton, the knuckle line (a pivot
   about 45% of the way from the wrist to the fingertips) and the fingers' length below it. Bind space of body_mesh. */
export function handFit(body) {
  const sk = body.skeleton,
    g = body.geometry,
    p = g.attributes.position,
    si = g.attributes.skinIndex,
    sw = g.attributes.skinWeight;
  if (!sk || !si) return null;
  const out = {};
  for (const side of ['R', 'L']) {
    const wi = sk.bones.findIndex(b => b.name === `wrist_${side}`);
    if (wi < 0) return null;
    const joint = new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[wi].clone().invert()),
      pts = [];
    for (let i = 0; i < p.count; i++)
      if (si.getX(i) === wi && sw.getX(i) > 0.99) pts.push([p.getX(i), p.getY(i), p.getZ(i)]);
    if (pts.length < 20) return null;
    const tip = Math.min(...pts.map(q => q[1])),
      knY = joint.y - 0.45 * (joint.y - tip),
      ring = pts.filter(q => Math.abs(q[1] - knY) < 0.012),
      mean = k => ring.reduce((a, q) => a + q[k], 0) / Math.max(1, ring.length);
    out[side] = { wrist: wi, knuckle: [mean(0), knY, mean(2)], length: knY - tip };
  }
  return out;
}

/* ---- Feet: the shoe's zones and the sock lines, in the bind pose (the feet stand flat, the toes forward, +z) ---- */
// Zones of the shoe, coloured by the shoe shader (materials.js shoeMaterial) from a colourway (src/kits.js): the upper
// and toe box in its first colour, the heel counter and side panel in its accent, a band round the midsole, the outsole.
export const SHOE_ZONES = ['upper', 'toe', 'heel', 'panel', 'midsole', 'outsole'];
// how far up the shin each sock reaches above the ankle joint, as a part of the shin (ankle to knee): a crew sock
// 0.13-0.15 units on the three variants
export const SOCK_LINE = { crew: 0.27, mid: 0.16, ankle: 0.09 };
// the side panel: a stripe across the side of the upper, from high at the heel end (h0 of the way from the midsole band
// to the collar, at t0 of the way from heel to toe) down to h1 at t1, narrowing as it goes (width PANEL_W)
const PANEL = { t0: 0.3, t1: 0.74, h0: 0.62, h1: 0.22 },
  PANEL_W = 0.13;
/* The zones of one variant's shoes (upper: the 'shoes' primitive, sole: the 'sole' one) and its sock lines, from the
   meshes and the body's ankle and knee joints. Heights and lengths in the bind pose (the floor is y = 0). */
export function shoeZones(upper, sole, body) {
  const sk = body?.skeleton;
  if (!upper || !sole || !sk) return null;
  const joint = name => {
    const i = sk.bones.findIndex(b => b.name === name);
    return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert());
  };
  const ankle = joint('ankle_R'),
    knee = joint('knee_R');
  if (!ankle || !knee) return null;
  const range = (mesh, k) => {
    const a = mesh.geometry.attributes.position;
    let lo = Infinity,
      hi = -Infinity;
    for (let i = 0; i < a.count; i++) {
      const v = a.getComponent(i, k);
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    return [lo, hi];
  };
  const [uz0, uz1] = range(upper, 2),
    [sz0, sz1] = range(sole, 2),
    [floor, soleTop] = range(sole, 1),
    heel = Math.min(uz0, sz0),
    toe = Math.max(uz1, sz1),
    len = toe - heel,
    collar = range(upper, 1)[1],
    shin = knee.y - ankle.y,
    sh = soleTop - floor;
  return {
    ankle: [Math.abs(ankle.x), ankle.y, ankle.z],
    heel,
    toe,
    collar,
    // the heel counter: the cup round the heel, to just behind the ankle
    counter: Math.min(ankle.z - 0.012, heel + 0.26 * len),
    toeBox: heel + 0.74 * len,
    // the midsole band, between the outsole and the upper (from 28% to 66% of the sole's height: 0.011-0.030 units)
    band: [floor + 0.28 * sh, floor + 0.66 * sh],
    panel: PANEL,
    socks: Object.fromEntries(Object.entries(SOCK_LINE).map(([k, f]) => [k, ankle.y + f * shin])),
  };
}
/* Which zone a point of the shoe (bind pose position p and normal n) is in; the shoe shader does the same per pixel
   (materials.js SHOE_ZONE_GLSL, keep the two alike). sole: the point is on the sole primitive. */
export function shoeZoneAt(z, p, n, sole = false) {
  const [, y, pz] = p;
  if (y < z.band[0]) return 'outsole';
  if (y < z.band[1] || sole) return 'midsole';
  const t = (pz - z.heel) / (z.toe - z.heel),
    h = (y - z.band[1]) / (z.collar - z.band[1]);
  if (pz < z.counter && h < 0.85) return 'heel';
  if (pz > z.toeBox) return 'toe';
  const P = z.panel;
  if (Math.abs(n[0]) > 0.4 && t > P.t0 && t < P.t1) {
    const s = (t - P.t0) / (P.t1 - P.t0);
    if (Math.abs(h - (P.h0 + (P.h1 - P.h0) * s)) < PANEL_W * (1 - 0.55 * s)) return 'panel';
  }
  return 'upper';
}
export const PANEL_WIDTH = PANEL_W;

/* kHairEdge on a hair mesh: the rest-pose distance (game units) from each vertex to the nearest vertex on the mesh's open
   edge, which is its hairline (the hair is a closed solid whose cut through the skull was dropped; build_players.py). The
   UV seams split vertices, so positions are welded first, or every seam would count as an edge. */
export function hairEdge(mesh) {
  const g = mesh.geometry,
    pos = worldPositions(mesh),
    n = pos.length / 3,
    weld = new Int32Array(n),
    key = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(pos[i * 3] * 2e4)},${Math.round(pos[i * 3 + 1] * 2e4)},${Math.round(pos[i * 3 + 2] * 2e4)}`;
    if (!key.has(k)) key.set(k, i);
    weld[i] = key.get(k);
  }
  const idx = triIndex(g),
    uses = new Map();
  for (let t = 0; t < idx.length; t += 3)
    for (let e = 0; e < 3; e++) {
      const a = weld[idx[t + e]],
        b = weld[idx[t + ((e + 1) % 3)]],
        k = a < b ? `${a},${b}` : `${b},${a}`;
      uses.set(k, (uses.get(k) || 0) + 1);
    }
  const rim = new Set();
  for (const [k, c] of uses) if (c === 1) for (const v of k.split(',')) rim.add(+v);
  const edge = [...rim],
    out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let best = Infinity;
    for (const j of edge)
      best = Math.min(
        best,
        Math.hypot(pos[i * 3] - pos[j * 3], pos[i * 3 + 1] - pos[j * 3 + 1], pos[i * 3 + 2] - pos[j * 3 + 2]),
      );
    out[i] = rim.has(weld[i]) ? 0 : best;
  }
  g.setAttribute('kHairEdge', new THREE.BufferAttribute(out, 1));
  return edge.length;
}

/* Works the attributes out for a loaded athlete template (gltf), once. Every level of detail gets its own. */
export function prepareCloth(template) {
  template.userData ??= {};
  if (template.userData.clothFit) return template.userData.clothFit;
  const scene = template.scene,
    named = {},
    bones = {};
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (o.isMesh && o.name) named[o.name] = o;
    if (o.isBone) bones[o.name] = o;
  });
  const out = { covered: {}, edges: {} };
  // the far mesh (scripts/player_lods.mjs) keeps the near mesh's vertices and only drops triangles: copy, do not redo
  const sameVerts = (a, b) =>
    a &&
    b &&
    a.geometry.attributes.position.array.length === b.geometry.attributes.position.array.length &&
    a.geometry.attributes.position.array.every((x, i) => x === b.geometry.attributes.position.array[i]);

  // the binding's rings as modelled, before it is smoothed below (the far binding shares its vertices)
  if (named.trim_mesh) {
    tubeRings(named.trim_mesh);
    const far = named.trim_mesh_lod1;
    if (far?.geometry.attributes.position === named.trim_mesh.geometry.attributes.position)
      far.userData.tubeRings = named.trim_mesh.userData.tubeRings;
  }
  const preparedTrim = new Set();
  for (const lod of ['', '_lod1']) {
    const trim = named[`trim_mesh${lod}`],
      jersey = named[`jersey_mesh${lod}`],
      shorts = named[`shorts_mesh${lod}`],
      arm = named[`sleeve_arm_mesh${lod}`],
      leg = named[`sleeve_leg_mesh${lod}`],
      body = named[`body_mesh${lod}`];
    // the far mesh keeps the near mesh's vertices (scripts/player_lods.mjs): copy what was worked out for it
    if (lod && sameVerts(named.body_mesh, body) && named.body_mesh.geometry.attributes.kCover) {
      body.geometry.setAttribute('kCover', named.body_mesh.geometry.attributes.kCover);
    } else if (body)
      out.covered[`body${lod}`] = coverField(
        body,
        [
          jersey && { mesh: jersey, slot: 0 },
          shorts && { mesh: shorts, slot: 0 },
          arm && { mesh: arm, slot: 1 },
          leg && { mesh: leg, slot: 2 },
        ].filter(Boolean),
        // the binding marks the openings (neck, armholes, waist, legs), where the skin stays drawn
        named.trim_mesh,
      ).reduce((c, v, i) => ((c[i % 3] += v), c), [0, 0, 0]);
    if (trim) {
      if (preparedTrim.has(trim.geometry.attributes.position)) {
        trim.geometry.setAttribute('kPush', named.trim_mesh.geometry.attributes.kPush);
      } else {
        smoothTrim(trim); // after the coverage, which reads where the openings are from the tube as modelled
        if (body) trimPush(trim, body);
        flattenBinding(trim);
        preparedTrim.add(trim.geometry.attributes.position);
      }
    }
  }
  // the kit's open edges into the binding, once the binding is as drawn (the far meshes share the near ones' vertex
  // positions in the GLB, so the binding is smoothed again above and the far kit moves with the near one)
  for (const name of ['jersey', 'shorts'])
    for (const lod of ['', '_lod1']) {
      const cloth = named[`${name}_mesh${lod}`],
        trim = named[`trim_mesh${lod}`];
      if (!cloth || !trim) continue;
      if (lod && cloth.geometry.attributes.position === named[`${name}_mesh`]?.geometry.attributes.position)
        continue;
      out.edges[`${name}${lod}`] = fitKitEdges(cloth, trim);
    }
  out.fit = tailorKit(named, bones);
  // The silhouette also bends the shader's inflation directions; reseat the cut edge under its transformed binding.
  for (const name of ['jersey', 'shorts'])
    for (const lod of ['', '_lod1']) {
      const cloth = named[`${name}_mesh${lod}`],
        trim = named[`trim_mesh${lod}`];
      if (!cloth || !trim) continue;
      if (lod && cloth.geometry.attributes.position === named[`${name}_mesh`]?.geometry.attributes.position)
        continue;
      fitKitEdges(cloth, trim);
    }
  for (const name of ['jersey', 'shorts']) {
    const near = named[`${name}_mesh`],
      far = named[`${name}_mesh_lod1`];
    if (near && named.trim_mesh) clothSeams(near, named.trim_mesh);
    if (far && near?.geometry.attributes.position === far.geometry.attributes.position)
      far.geometry.setAttribute('kClothSeam', near.geometry.attributes.kClothSeam);
    else if (far && named.trim_mesh_lod1) clothSeams(far, named.trim_mesh_lod1);
  }
  if (named.body_mesh) out.hands = handFit(named.body_mesh);
  // the soft hairline of every hair style (the far mesh keeps the near one's vertices: it shares the attribute)
  for (const [name, m] of Object.entries(named)) {
    if (!/^hair_[a-z]+_mesh$/.test(name)) continue;
    hairEdge(m);
    const far = named[`${name}_lod1`];
    if (far && sameVerts(m, far)) far.geometry.setAttribute('kHairEdge', m.geometry.attributes.kHairEdge);
    else if (far) hairEdge(far);
  }
  // the shoe's zones and the sock lines (the near meshes; the far ones share their vertices)
  const shoeMesh = name => Object.values(named).find(o => o.material?.name === name && !/_lod1/.test(o.name));
  out.feet = shoeZones(shoeMesh('shoes'), shoeMesh('sole'), named.body_mesh);
  // the sleeves' planes (bind pose heights)
  out.sleeves = {};
  if (named.sleeve_arm_mesh) out.sleeves.arm = sleeveRims(named.sleeve_arm_mesh);
  if (named.sleeve_leg_mesh) out.sleeves.leg = sleeveRims(named.sleeve_leg_mesh);
  // the shorts' height range in the bind pose, for their sway (materials.js sway): waistband to hem
  if (named.shorts_mesh) {
    const a = named.shorts_mesh.geometry.attributes.position;
    let lo = Infinity,
      hi = -Infinity;
    for (let i = 0; i < a.count; i++) {
      lo = Math.min(lo, a.getY(i));
      hi = Math.max(hi, a.getY(i));
    }
    out.shorts = { top: hi, bottom: lo };
  }
  template.userData.clothFit = out;
  return out;
}
