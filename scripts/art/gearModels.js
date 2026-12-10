// The Gear page's pieces as 3D models (shoes, sleeves, headbands), built from Three.js shapes. gear.html renders each
// one round a turntable into a strip of frames (public/images/gear/<key>.webp) that the page steps through; see README.md.
// Nothing here ships with the game: the game shows the strips (src/gear3d.js).
import * as THREE from 'three';

const C = {
  purple: '#4c2a85',
  purpleLight: '#6c48ad',
  gold: '#eaa21a',
  white: '#f3f1ec',
  charcoal: '#3b3e4a',
  grey: '#a6acb6',
  greyDark: '#6f7580',
  green: '#2e9e62',
};
const mat = (color, o = {}) =>
  new THREE.MeshPhysicalMaterial({
    color,
    roughness: o.rough ?? 0.55,
    metalness: o.metal ?? 0,
    clearcoat: o.coat ?? 0,
    clearcoatRoughness: 0.35,
    sheen: o.sheen ?? 0,
    sheenColor: new THREE.Color(o.sheenColor ?? '#ffffff'),
    side: o.side ?? THREE.FrontSide,
  });

// ---- shoes: a side profile extruded across the foot, then pinched at the toe and heel so it reads as a shoe ----
function taper(geo, toe = 0.42, heel = 0.16) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      front = Math.max(0, (x - 0.25) / 0.8),
      back = Math.max(0, (-x - 0.35) / 0.45);
    p.setZ(i, p.getZ(i) * (1 - toe * front * front - heel * back * back));
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}
function extrude(shape, depth, bevel) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.85,
    bevelSegments: 5,
    curveSegments: 18,
  });
  geo.translate(0, 0, -depth / 2);
  return geo;
}
function shoe({ high, upper, trim, sole, heelTab }) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  if (high) {
    s.moveTo(1.0, 0.14);
    s.quadraticCurveTo(1.04, 0.36, 0.82, 0.44);
    s.lineTo(0.36, 0.6);
    s.quadraticCurveTo(0.08, 0.78, 0.02, 1.12);
    s.lineTo(-0.02, 1.3);
    s.quadraticCurveTo(-0.3, 1.34, -0.56, 1.24);
    s.quadraticCurveTo(-0.62, 0.8, -0.74, 0.5);
    s.quadraticCurveTo(-0.78, 0.22, -0.66, 0.14);
  } else {
    s.moveTo(1.0, 0.14);
    s.quadraticCurveTo(1.04, 0.34, 0.8, 0.42);
    s.lineTo(0.3, 0.56);
    s.quadraticCurveTo(0.08, 0.66, -0.02, 0.74);
    s.quadraticCurveTo(-0.3, 0.68, -0.56, 0.74);
    s.quadraticCurveTo(-0.76, 0.6, -0.76, 0.36);
    s.quadraticCurveTo(-0.76, 0.18, -0.66, 0.14);
  }
  s.closePath();
  const body = new THREE.Mesh(taper(extrude(s, 0.5, 0.13)), mat(upper, { rough: 0.5, coat: 0.6 }));
  g.add(body);
  // the sole: a rounded slab a little wider than the upper, white with a coloured heel
  const so = new THREE.Shape();
  so.moveTo(-0.7, 0);
  so.lineTo(0.98, 0);
  so.quadraticCurveTo(1.14, 0.02, 1.1, 0.18);
  so.lineTo(-0.76, 0.2);
  so.quadraticCurveTo(-0.86, 0.06, -0.7, 0);
  const soleMesh = new THREE.Mesh(taper(extrude(so, 0.62, 0.09), 0.28, 0.1), mat(sole, { rough: 0.7 }));
  g.add(soleMesh);
  // a stripe along each side, from the heel towards the toe
  const st = new THREE.Shape();
  st.moveTo(-0.62, high ? 0.62 : 0.4);
  st.quadraticCurveTo(0.1, high ? 0.52 : 0.36, 0.64, 0.3);
  st.lineTo(0.6, 0.22);
  st.quadraticCurveTo(0.05, high ? 0.36 : 0.26, -0.66, high ? 0.44 : 0.28);
  st.closePath();
  const stripeGeo = new THREE.ExtrudeGeometry(st, { depth: 0.03, bevelEnabled: false, curveSegments: 16 });
  for (const side of [1, -1]) {
    const m = new THREE.Mesh(stripeGeo, mat(trim, { rough: 0.35, coat: 0.8 }));
    m.position.z = side > 0 ? 0.37 : -0.4;
    g.add(m);
  }
  // laces up the throat, and the tongue
  const throatA = high ? new THREE.Vector2(0.34, 0.64) : new THREE.Vector2(0.3, 0.6),
    throatB = high ? new THREE.Vector2(0.06, 1.06) : new THREE.Vector2(0.04, 0.76),
    n = high ? 5 : 3,
    lace = mat(C.white, { rough: 0.8, sheen: 1 }),
    slope = Math.atan2(throatB.y - throatA.y, throatB.x - throatA.x);
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n,
      m = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.035, 0.5), lace);
    m.position.set(
      throatA.x + (throatB.x - throatA.x) * f - 0.02,
      throatA.y + (throatB.y - throatA.y) * f + 0.11,
      0,
    );
    m.rotation.z = slope;
    g.add(m);
  }
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.34), mat(trim, { rough: 0.6 }));
  tongue.position.set(high ? 0.02 : -0.02, high ? 1.3 : 0.84, 0);
  tongue.rotation.z = -0.35;
  g.add(tongue);
  // the opening at the top, and a tab on the heel
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.2, 0.05, 32),
    mat(C.charcoal, { rough: 0.9 }),
  );
  collar.scale.set(1.25, 1, 0.95);
  collar.position.set(high ? -0.27 : -0.28, high ? 1.38 : 0.83, 0);
  collar.rotation.z = high ? 0.08 : -0.02;
  g.add(collar);
  const tab = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.2), mat(heelTab, { rough: 0.4, coat: 0.6 }));
  tab.position.set(high ? -0.73 : -0.86, high ? 1.12 : 0.62, 0);
  tab.rotation.z = high ? 0.12 : 0.3;
  g.add(tab);
  return g;
}

// ---- sleeves: a tapered tube with a rim, bands near the top, a small badge ----
function tube(r0, r1, h, wall = 0.035) {
  const pts = [],
    steps = 14;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps,
      r = r0 + (r1 - r0) * f + Math.sin(f * Math.PI) * 0.04; // a little muscle in the middle
    pts.push(new THREE.Vector2(r, -h / 2 + h * f));
  }
  for (let i = steps; i >= 0; i--) pts.push(new THREE.Vector2(pts[i].x - wall, pts[i].y));
  pts.push(pts[0].clone());
  return new THREE.LatheGeometry(pts, 56);
}
const radiusAt = (r0, r1, h, y) => {
  const f = (y + h / 2) / h;
  return r0 + (r1 - r0) * f + Math.sin(f * Math.PI) * 0.04;
};
function band(r, y, height, material) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.012, r + 0.012, height, 56, 1, true), material);
  m.position.y = y;
  return m;
}
function sleeve({ length, r0, r1, body, bands, badge, seam }) {
  const g = new THREE.Group(),
    h = length;
  g.add(new THREE.Mesh(tube(r0, r1, h), mat(body, { rough: 0.6, sheen: 0.6, sheenColor: '#d9d2ff' })));
  const bandMat = mat(bands, { rough: 0.45, coat: 0.3, side: THREE.DoubleSide });
  for (const y of [h / 2 - 0.12, h / 2 - 0.26]) g.add(band(radiusAt(r0, r1, h, y), y, 0.07, bandMat));
  g.add(band(radiusAt(r0, r1, h, -h / 2 + 0.08), -h / 2 + 0.08, 0.06, bandMat));
  if (seam) {
    const seamMat = mat(seam, { rough: 0.4, coat: 0.5 });
    for (const a of [-0.5, 0.5]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.025, h * 0.86, 0.02), seamMat),
        r = (r0 + r1) / 2 + 0.03;
      m.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
      m.rotation.y = a;
      m.rotation.x = -Math.atan2(r1 - r0, h) * Math.cos(a) * 0.2;
      g.add(m);
    }
  }
  const b = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.02, 24),
      mat(badge, { rough: 0.3, coat: 1 }),
    ),
    by = h * 0.12;
  b.rotation.x = Math.PI / 2;
  b.position.set(0, by, radiusAt(r0, r1, h, by) + 0.01);
  g.add(b);
  return g;
}

// ---- headbands: a thick ring with a stripe and a mark on the front ----
function ring(rIn, rOut, half) {
  const pts = [],
    k = 0.03;
  pts.push(new THREE.Vector2(rIn, -half), new THREE.Vector2(rOut - k, -half));
  pts.push(new THREE.Vector2(rOut, -half + k), new THREE.Vector2(rOut, half - k));
  pts.push(new THREE.Vector2(rOut - k, half), new THREE.Vector2(rIn, half), new THREE.Vector2(rIn, -half));
  return new THREE.LatheGeometry(pts, 72);
}
function headband({ color, stripe, mark, half, wide }) {
  const g = new THREE.Group(),
    rIn = 0.86,
    rOut = 0.98;
  g.add(new THREE.Mesh(ring(rIn, rOut, half), mat(color, { rough: 0.75, sheen: 1, sheenColor: '#ffffff' })));
  const st = new THREE.Mesh(
    new THREE.CylinderGeometry(rOut + 0.006, rOut + 0.006, wide ? 0.08 : 0.05, 72, 1, true),
    mat(stripe, { rough: 0.5, side: THREE.DoubleSide }),
  );
  g.add(st);
  g.add(mark);
  mark.position.z = rOut + 0.02;
  return g;
}
function letterC(color) {
  const m = new THREE.Mesh(
    new THREE.TorusGeometry(0.17, 0.05, 12, 32, Math.PI * 1.5),
    mat(color, { rough: 0.35, coat: 1 }),
  );
  m.rotation.z = Math.PI / 4;
  return m;
}
function chevron(color) {
  const s = new THREE.Shape();
  s.moveTo(-0.16, -0.07);
  s.lineTo(0, 0.1);
  s.lineTo(0.16, -0.07);
  s.lineTo(0.1, -0.11);
  s.lineTo(0, 0);
  s.lineTo(-0.1, -0.11);
  s.closePath();
  const m = new THREE.Mesh(
    new THREE.ExtrudeGeometry(s, {
      depth: 0.03,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    }),
    mat(color, { rough: 0.35, coat: 1 }),
  );
  m.scale.setScalar(1.45);
  return m;
}

// Each piece of gear (gear.js keys): how to build it, how it rests on the turntable (`tilt`, radians about x and z) and
// which way it faces in the first frame (`yaw`). The turntable spins each piece about its own axis: a shoe about the
// vertical, a sleeve about its length, a headband about its middle, so it never turns edge-on to the camera.
const MODELS = {
  courtshoes: {
    make: () => shoe({ high: true, upper: C.purple, trim: C.gold, sole: C.white, heelTab: C.gold }),
    yaw: -Math.PI / 5,
  },
  speedshoes: {
    make: () => shoe({ high: false, upper: C.grey, trim: C.green, sole: C.white, heelTab: C.green }),
    yaw: -Math.PI / 5,
  },
  shootingsleeve: {
    make: () => sleeve({ length: 1.5, r0: 0.3, r1: 0.38, body: C.purple, bands: C.white, badge: C.gold }),
    tilt: [0.1, 0.42],
  },
  compression: {
    make: () =>
      sleeve({
        length: 2.0,
        r0: 0.28,
        r1: 0.4,
        body: C.charcoal,
        bands: C.gold,
        badge: C.purpleLight,
        seam: C.gold,
      }),
    tilt: [0.1, 0.42],
  },
  headband: {
    make: () =>
      headband({ color: C.gold, stripe: C.purple, mark: letterC(C.purple), half: 0.26, wide: true }),
    tilt: [0.5, 0],
  },
  focusband: {
    make: () => headband({ color: C.greyDark, stripe: C.green, mark: chevron(C.green), half: 0.17 }),
    tilt: [0.5, 0],
  },
};
export const GEAR_MODEL_KEYS = Object.keys(MODELS);
// The piece ready for the turntable: `root` holds its resting tilt, `spin` turns it (spin.rotation.y = yaw + angle);
// the model is centred on the spin axis.
export function buildGearModel(key) {
  const def = MODELS[key];
  if (!def) return null;
  const model = def.make(),
    spin = new THREE.Group(),
    root = new THREE.Group();
  spin.add(model);
  root.add(spin);
  const box = new THREE.Box3().setFromObject(model);
  model.position.sub(box.getCenter(new THREE.Vector3()));
  root.rotation.set(def.tilt?.[0] ?? 0, 0, def.tilt?.[1] ?? 0);
  return { root, spin, yaw: def.yaw ?? 0 };
}
