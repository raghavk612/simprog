// Soccer's pitch for the 3D stage: the grass as one painted texture (the mower's bands, the touchlines and goal lines,
// the halfway line and centre circle, both penalty areas with their arcs and spots, the goal areas, the corner arcs),
// and the two goals with their nets. The painter works in metres on any 2D context, so node's tests count what it
// draws. x runs along the pitch, z across it.
import * as THREE from 'three';
import { paintedTexture, paintGrain } from '../../stage/textures.js';

/** The pitch in metres (the laws' own sizes). */
export const PITCH = Object.freeze({
  long: 105,
  wide: 68,
  apron: 5,
  circle: 9.15,
  box: { deep: 16.5, wide: 40.32 },
  six: { deep: 5.5, wide: 18.32 },
  spot: 11,
  corner: 1,
  band: 5.25, // one pass of the mower
});
export const GOAL = Object.freeze({ wide: 7.32, high: 2.44, deep: 2 });
const TOTAL = { long: PITCH.long + PITCH.apron * 2, wide: PITCH.wide + PITCH.apron * 2 };
/** Half the grass with its apron: where the stands begin. */
export const HALF = Object.freeze({ length: TOTAL.long / 2, width: TOTAL.wide / 2 });
const GRASS = { apron: '#1a4525', dark: '#24702f', light: '#2e8139', line: 'rgba(250,250,244,0.95)' };
const LINE_M = 0.14;
const NET_CORNERS_PER_M = 4;

/** Paints the pitch, apron included, over a canvas of `width` x `height`. */
export function paintPitch(ctx, width, height) {
  const { long, wide, apron, circle, box, six, spot, corner, band } = PITCH,
    s = width / TOTAL.long;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = GRASS.apron;
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(s, 0, 0, s, apron * s, apron * s); // metres from the pitch's far left corner
  for (let i = 0; i < long / band; i++) {
    ctx.fillStyle = i % 2 ? GRASS.light : GRASS.dark;
    ctx.fillRect(i * band, 0, band, wide);
  }
  ctx.strokeStyle = GRASS.line;
  ctx.fillStyle = GRASS.line;
  ctx.lineWidth = LINE_M;
  const arc = (x, z, r, from, to) => {
    ctx.beginPath();
    ctx.arc(x, z, r, from, to);
    ctx.stroke();
  };
  const dot = (x, z) => {
    ctx.beginPath();
    ctx.arc(x, z, 0.22, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.strokeRect(0, 0, long, wide);
  ctx.beginPath();
  ctx.moveTo(long / 2, 0);
  ctx.lineTo(long / 2, wide);
  ctx.stroke();
  arc(long / 2, wide / 2, circle, 0, Math.PI * 2);
  dot(long / 2, wide / 2);
  // each end: the penalty area, the goal area, the spot and the arc outside the area
  const reach = Math.acos((box.deep - spot) / circle);
  for (const end of [0, 1]) {
    const x = end ? long : 0,
      into = end ? -1 : 1;
    ctx.strokeRect(end ? long - box.deep : 0, (wide - box.wide) / 2, box.deep, box.wide);
    ctx.strokeRect(end ? long - six.deep : 0, (wide - six.wide) / 2, six.deep, six.wide);
    dot(x + into * spot, wide / 2);
    arc(x + into * spot, wide / 2, circle, end ? Math.PI - reach : -reach, end ? Math.PI + reach : reach);
  }
  // a quarter circle at each corner
  arc(0, 0, corner, 0, Math.PI / 2);
  arc(long, 0, corner, Math.PI / 2, Math.PI);
  arc(long, wide, corner, Math.PI, Math.PI * 1.5);
  arc(0, wide, corner, Math.PI * 1.5, Math.PI * 2);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  paintGrain(ctx, width, height, { count: Math.round((width * height) / 240) });
}

/** The net's mesh: white cords on a clear ground. */
export function paintNet(ctx, width, height) {
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = Math.max(1, width / 64);
  const cells = 8,
    step = width / cells;
  ctx.beginPath();
  for (let i = 0; i <= cells; i++) {
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, height);
    ctx.moveTo(0, (i * height) / cells);
    ctx.lineTo(width, (i * height) / cells);
  }
  ctx.stroke();
}

// One goal, for the +x end: two posts, the bar, and the net behind them (back, roof and two sides).
function goal() {
  const group = new THREE.Group(),
    white = new THREE.MeshStandardMaterial({ color: '#f6f6f6', roughness: 0.4 }),
    { wide, high, deep } = GOAL,
    netMap = paintedTexture(64, 64, paintNet, { anisotropy: 4 });
  if (netMap) netMap.wrapS = netMap.wrapT = THREE.RepeatWrapping;
  const cords = (w, h) => {
    const map = netMap?.clone() ?? null;
    if (map) {
      map.repeat.set(Math.max(1, Math.round(w * 0.8)), Math.max(1, Math.round(h * 0.8)));
      map.needsUpdate = true;
    }
    return new THREE.MeshBasicMaterial({
      map,
      color: '#ffffff',
      transparent: true,
      opacity: map ? 1 : 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
  };
  const post = (len, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, len, 10), white);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = true;
    m.name = 'goalFrame';
    group.add(m);
  };
  post(high, 0, high / 2, -wide / 2);
  post(high, 0, high / 2, wide / 2);
  post(wide + 0.13, 0, high, 0, Math.PI / 2);
  // each sheet has corners enough to be pushed out where a ball hits it (./net.js dentSheet, by its `userData.net`)
  const sheet = (which, w, h, position, rotation) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h, Math.ceil(w * NET_CORNERS_PER_M), Math.ceil(h * NET_CORNERS_PER_M)),
      cords(w, h),
    );
    m.position.set(...position);
    m.rotation.set(...rotation);
    m.name = 'net';
    m.userData.net = which;
    group.add(m);
  };
  sheet('back', wide, high, [deep, high / 2, 0], [0, -Math.PI / 2, 0]);
  sheet('roof', deep, wide, [deep / 2, high, 0], [-Math.PI / 2, 0, 0]);
  sheet('left', deep, high, [deep / 2, high / 2, -wide / 2], [0, 0, 0]);
  sheet('right', deep, high, [deep / 2, high / 2, wide / 2], [0, 0, 0]);
  group.name = 'goal';
  return group;
}

/** The pitch with its goals and corner flags. `goals` are the two goals' groups: the -x end's, then the +x end's. */
export function buildPitch() {
  const group = new THREE.Group();
  group.name = 'soccerPitch';
  const map = paintedTexture(4096, Math.round((4096 * TOTAL.wide) / TOTAL.long), paintPitch),
    grass = new THREE.Mesh(
      new THREE.PlaneGeometry(TOTAL.long, TOTAL.wide).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : GRASS.dark, roughness: 0.93 }),
    );
  grass.name = 'grass';
  grass.receiveShadow = true;
  group.add(grass);
  const goals = [-1, 1].map(side => {
    const g = goal();
    g.position.x = (side * PITCH.long) / 2;
    g.scale.x = side;
    group.add(g);
    return g;
  });
  const pole = new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6),
    cloth = new THREE.PlaneGeometry(0.4, 0.28),
    yellow = new THREE.MeshStandardMaterial({ color: '#ffd43a', roughness: 0.6, side: THREE.DoubleSide });
  for (const x of [-PITCH.long / 2, PITCH.long / 2])
    for (const z of [-PITCH.wide / 2, PITCH.wide / 2]) {
      const stick = new THREE.Mesh(pole, yellow),
        flag = new THREE.Mesh(cloth, yellow);
      stick.name = 'cornerFlag';
      stick.position.set(x, 0.75, z);
      stick.castShadow = true;
      flag.position.set(x + 0.2, 1.34, z);
      group.add(stick, flag);
    }
  return { group, goals, repaint: () => map?.repaint() };
}

/** A ball's patches: dark spots on white, wrapped round the sphere. */
export function paintBall(ctx, width, height) {
  ctx.fillStyle = '#f7f7f4';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#1c1c22';
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(
        ((i + (row % 2) / 2 + 0.25) * width) / 6,
        ((row + 0.5) * height) / 4,
        height * 0.075,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
}
/** The soccer ball. `fly(dir, spin)` rolls it along `dir`. */
export function buildSoccerBall() {
  const radius = 0.11,
    map = paintedTexture(128, 64, paintBall, { anisotropy: 2 }),
    skin = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 18, 12),
      new THREE.MeshStandardMaterial({ map, color: '#ffffff', roughness: 0.5 }),
    ),
    mesh = new THREE.Group(),
    to = new THREE.Vector3();
  skin.castShadow = true;
  mesh.add(skin);
  mesh.name = 'ball';
  return {
    mesh,
    radius,
    fly([x, y, z], spin) {
      mesh.lookAt(to.set(x, y, z).add(mesh.position));
      skin.rotation.x = spin;
    },
  };
}
