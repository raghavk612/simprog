// Bind-pose refinement for the shared athletes. Bone locations, topology and baked UVs stay fixed.
// The small smooth deformation also transports normals/tangents through its Jacobian, so the existing normal atlas
// remains in the correct frame. See docs/player-realism.md for modeling and material references.
import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const bell = (x, at, width) => Math.exp(-(((x - at) / width) ** 2));
const smooth = x => ((x = clamp(x)), x * x * (3 - 2 * x));
const ready = new WeakSet();

function frame(a, b, p) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z,
    length2 = dx * dx + dy * dy + dz * dz,
    t = ((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / length2;
  return { t, x: p.x - a.x - t * dx, z: p.z - a.z - t * dz };
}

function anatomyPoint(p, bones, isHead) {
  const q = p.clone();
  if (isHead) {
    const h = bones.head,
      y = p.y - h.y,
      x = Math.abs(p.x - h.x),
      front = smooth((p.z - h.z - 0.055) / 0.035);
    // Relax the heavy brow shelf and square jaw while retaining the authored nose, lips and facial landmark positions.
    q.z +=
      front *
      (-0.0045 * bell(y, 0.076, 0.015) * bell(x, 0.033, 0.028) +
        0.0038 * bell(y, 0.014, 0.025) * bell(x, 0.045, 0.023) -
        0.003 * bell(y, -0.04, 0.025) * bell(x, 0.052, 0.019));
    return q;
  }
  for (const side of ['R', 'L']) {
    for (const [start, end, part] of [
      ['shoulder', 'elbow', 'arm'],
      ['elbow', 'wrist', 'forearm'],
      ['knee', 'ankle', 'shin'],
    ]) {
      const a = bones[`${start}_${side}`],
        b = bones[`${end}_${side}`];
      if (!a || !b) continue;
      const f = frame(a, b, p),
        radial = Math.hypot(f.x, f.z);
      if (f.t < -0.08 || f.t > 1.08 || radial > 0.14 || radial < 0.015) continue;
      // Restrict the arm work to that arm, keeping the torso/neck and the jersey's fit completely unchanged.
      if (part !== 'shin' && Math.sign(p.x) !== Math.sign(a.x)) continue;
      const edge = smooth((f.t - 0.04) / 0.2) * smooth((1.06 - f.t) / 0.12) * smooth((0.14 - radial) / 0.035);
      let scale,
        dz = 0;
      if (part === 'arm') {
        // A broad shoulder cap gives way to the biceps/triceps, then tapers into the elbow rather than ending in a ball.
        scale = -0.07 * bell(f.t, 0.28, 0.2) + 0.045 * bell(f.t, 0.52, 0.22) - 0.045 * bell(f.t, 0.92, 0.15);
        dz = 0.0035 * bell(f.t, 0.52, 0.2) * Math.sign(f.z);
      } else if (part === 'forearm') {
        scale = 0.055 * bell(f.t, 0.26, 0.18) - 0.035 * bell(f.t, 0.83, 0.2);
        dz = -0.0022 * bell(f.t, 0.1, 0.13);
      } else {
        // The calf belly is high and posterior; the front shin is relatively straight and narrows into the Achilles.
        scale = 0.055 * bell(f.t, 0.33, 0.18) - 0.045 * bell(f.t, 0.76, 0.21);
        dz = -0.006 * bell(f.t, 0.34, 0.19) * smooth((-f.z + 0.01) / 0.04);
      }
      q.x += f.x * scale * edge;
      q.z += (f.z * scale + dz) * edge;
    }
  }
  return q;
}

function deform(geometry, fn) {
  const p = geometry.attributes.position,
    n = geometry.attributes.normal,
    t = geometry.attributes.tangent,
    point = new THREE.Vector3(),
    axis = new THREE.Vector3(),
    normal = new THREE.Vector3(),
    tangent = new THREE.Vector3(),
    J = new THREE.Matrix3(),
    inv = new THREE.Matrix3(),
    eps = 0.00015;
  for (let i = 0; i < p.count; i++) {
    point.fromBufferAttribute(p, i);
    const q = fn(point),
      columns = [];
    for (let k = 0; k < 3; k++) {
      axis.set(0, 0, 0).setComponent(k, eps);
      columns.push(
        fn(point.clone().add(axis))
          .sub(fn(point.clone().sub(axis)))
          .multiplyScalar(1 / (2 * eps)),
      );
    }
    J.set(
      columns[0].x,
      columns[1].x,
      columns[2].x,
      columns[0].y,
      columns[1].y,
      columns[2].y,
      columns[0].z,
      columns[1].z,
      columns[2].z,
    );
    inv.copy(J).invert().transpose();
    normal.fromBufferAttribute(n, i).applyMatrix3(inv).normalize();
    p.setXYZ(i, q.x, q.y, q.z);
    n.setXYZ(i, normal.x, normal.y, normal.z);
    if (t) {
      tangent.fromBufferAttribute(t, i).applyMatrix3(J);
      tangent.addScaledVector(normal, -tangent.dot(normal)).normalize();
      t.setXYZ(i, tangent.x, tangent.y, tangent.z);
    }
  }
  p.needsUpdate = n.needsUpdate = true;
  if (t) t.needsUpdate = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

export function prepareAnatomy(template) {
  if (ready.has(template)) return;
  ready.add(template);
  const bones = {},
    meshes = [];
  template.scene.updateMatrixWorld(true);
  template.scene.traverse(o => {
    if (o.isBone) bones[o.name] = o.getWorldPosition(new THREE.Vector3());
    if (o.isSkinnedMesh) meshes.push(o);
  });
  if (!bones.head) return;
  // LOD index buffers share their vertex attributes. Refine each position buffer once, retaining that sharing.
  const positions = new Set();
  for (const m of meshes) {
    const g = m.geometry,
      hair = /^hair_(buzz|crop|fade|rows)_mesh/.exec(m.name);
    if (positions.has(g.attributes.position) || (!/^(body|head)_mesh/.test(m.name) && !hair)) continue;
    positions.add(g.attributes.position);
    if (hair) {
      const style = hair[1],
        amp = { buzz: 0.001, crop: 0.0018, fade: 0.0025, rows: 0.0012 }[style],
        h = bones.head;
      deform(g, p => {
        const q = p.clone(),
          y = p.y - h.y,
          edge = smooth((y - 0.07) / 0.025),
          grain = Math.sin(p.x * 35 + p.z * 21) * Math.sin(p.z * 31 - p.y * 18),
          radius = Math.max(0.05, Math.hypot(p.x - h.x, p.z - h.z));
        // Small clump variation along the outer silhouette; retain a clean, fitted hairline and existing style identity.
        q.x += ((p.x - h.x) / radius) * grain * amp * edge;
        q.z += ((p.z - h.z) / radius) * grain * amp * edge;
        q.y += grain * amp * edge;
        if (style === 'fade') q.y -= 0.09 * Math.max(0, y - 0.07);
        return q;
      });
    } else deform(g, p => anatomyPoint(p, bones, m.name.startsWith('head')));
  }
}

// Front-surface intersection of a head triangle at (x,y), used to put the wet eye surface onto the actual sculpt.
function frontZ(geometry, x, y) {
  const p = geometry.attributes.position,
    idx = geometry.index;
  let z = -Infinity;
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i),
      b = idx.getX(i + 1),
      c = idx.getX(i + 2),
      ax = p.getX(a),
      ay = p.getY(a),
      bx = p.getX(b),
      by = p.getY(b),
      cx = p.getX(c),
      cy = p.getY(c),
      det = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(det) < 1e-12) continue;
    const u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / det,
      v = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / det;
    if (u >= -1e-5 && v >= -1e-5 && u + v <= 1.00001)
      z = Math.max(z, p.getZ(a) * (1 - u - v) + p.getZ(b) * u + p.getZ(c) * v);
  }
  return z;
}

export function eyeGeometry(head, center, size, features, boneIndex) {
  const positions = [],
    uv = [],
    joints = [],
    weights = [],
    indices = [],
    cols = 16,
    rows = 6,
    mm = (size.x * features.M.pupil) / 33;
  for (const side of [-1, 1]) {
    const offset = positions.length / 3,
      cx = center.x + side * (33 + features.spread) * mm,
      cy = center.y + (0.5 - features.M.eye) * size.y,
      half = features.eyeW * mm;
    for (let row = 0; row <= rows; row++)
      for (let col = 0; col <= cols; col++) {
        // A convex almond patch, not a full eyeball laid on top of a closed face: its edge meets the sculpted eyelids.
        const u = (col / cols) * 2 - 1,
          v = (row / rows) * 2 - 1,
          x = cx + half * u,
          y =
            cy + (v < 0 ? 3.35 : 4.6) * mm * v * Math.pow(Math.max(0, 1 - u * u), 0.7) + side * u * mm * 0.5,
          surface = frontZ(head, x, y),
          z = surface + 0.00045 + 0.0015 * (1 - u * u) * (1 - v * v);
        positions.push(x, y, Number.isFinite(z) ? z : center.z);
        uv.push((u + 1) / 2, (y - cy) / (10 * mm) + 0.5);
        joints.push(boneIndex, 0, 0, 0);
        weights.push(1, 0, 0, 0);
      }
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const a = offset + row * (cols + 1) + col,
          b = a + 1,
          c = a + cols + 1,
          d = c + 1;
        if (col !== 0) indices.push(a, b, c);
        if (col !== cols - 1) indices.push(b, d, c);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(joints, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

function eyeTexture(seed) {
  if (typeof document === 'undefined') return new THREE.Texture();
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const x = c.getContext('2d'),
    rand = i => {
      const n = Math.sin(seed * 91.7 + i * 17.7) * 43871;
      return n - Math.floor(n);
    };
  x.fillStyle = '#a39a8e';
  x.fillRect(0, 0, 256, 96);
  const corners = x.createLinearGradient(0, 0, 256, 0);
  corners.addColorStop(0, '#9c7870');
  corners.addColorStop(0.2, '#aaa396');
  corners.addColorStop(0.8, '#aaa396');
  corners.addColorStop(1, '#a37b72');
  x.fillStyle = corners;
  x.fillRect(0, 0, 256, 96);
  x.save();
  x.translate(128, 53);
  x.scale(1, 1.12);
  const iris = x.createRadialGradient(0, 0, 13, 0, 0, 43);
  iris.addColorStop(0, '#65452d');
  iris.addColorStop(0.62, '#48321f');
  iris.addColorStop(0.9, '#30291e');
  iris.addColorStop(1, '#191916');
  x.fillStyle = iris;
  x.beginPath();
  x.arc(0, 0, 43, 0, Math.PI * 2);
  x.fill();
  x.lineWidth = 0.7;
  for (let i = 0; i < 100; i++) {
    const a = (i / 100) * Math.PI * 2,
      r = 17 + rand(i) * 6;
    x.strokeStyle = i % 3 ? 'rgba(172,129,76,.23)' : 'rgba(18,17,12,.3)';
    x.beginPath();
    x.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    x.lineTo(Math.cos(a + 0.025) * 39, Math.sin(a + 0.025) * 39);
    x.stroke();
  }
  x.fillStyle = '#0d1110';
  x.beginPath();
  x.arc(0, 0, 17, 0, Math.PI * 2);
  x.fill();
  x.restore();
  const lid = x.createLinearGradient(0, 0, 0, 55);
  lid.addColorStop(0, 'rgba(35,22,19,.65)');
  lid.addColorStop(1, 'rgba(35,22,19,0)');
  x.fillStyle = lid;
  x.fillRect(0, 0, 256, 55);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function makeAthleteEyes(head, skeleton, center, size, features, seed = 0) {
  const bone = skeleton.bones.findIndex(b => b.name === 'head');
  if (bone < 0) return null;
  const mesh = new THREE.SkinnedMesh(
    eyeGeometry(head.geometry, center, size, features, bone),
    new THREE.MeshPhysicalMaterial({
      map: eyeTexture(seed),
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0,
      ior: 1.38,
      clearcoat: 0.12,
      clearcoatRoughness: 0.2,
      specularIntensity: 0.65,
      envMapIntensity: 0.35,
      name: 'eye',
    }),
  );
  mesh.name = 'eyes_mesh';
  mesh.bind(skeleton, head.bindMatrix);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.userData.ownedGeometry = true;
  // Child of the head mesh so Player camera's head hiding also hides the eyes; skinning follows the same head bone.
  head.add(mesh);
  mesh.frustumCulled = false;
  return mesh;
}
