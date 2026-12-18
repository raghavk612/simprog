// The practice hall around the drill's unchanged court and basket. Static pieces are merged by material; the
// posters, school sign and pennants share one canvas atlas. Everything belongs to the stage's normal disposal pass.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { t } from './i18n/index.js';

const ROOM = { half: 48, back: -18, front: 68, roof: 35 };
const C = {
  wall: 0xb9b7ae,
  pad: 0x42354e,
  padEdge: 0x302a36,
  steel: 0x3c4143,
  roof: 0x585a58,
  wood: 0xa4784d,
  gold: 0xb9975a,
  white: 0xe1e1d6,
  dark: 0x22292b,
  ball: 0xb9632d,
};
const font = (size, weight = 800) => `${weight} ${size}px "Barlow Condensed","Arial Narrow",Arial,sans-serif`;

// One ball diagram, used by the framed technique illustrations and the equipment cart's spare balls.
function drawnBall(x, cx, cy, r) {
  x.fillStyle = '#c07b3e';
  x.strokeStyle = '#342e2d';
  x.lineWidth = 4;
  x.beginPath();
  x.arc(cx, cy, r, 0, Math.PI * 2);
  x.fill();
  x.stroke();
  x.beginPath();
  x.moveTo(cx - r, cy);
  x.lineTo(cx + r, cy);
  x.moveTo(cx, cy - r);
  x.lineTo(cx, cy + r);
  x.moveTo(cx - r * 0.6, cy - r * 0.8);
  x.bezierCurveTo(cx + r * 0.2, cy - r * 0.3, cx + r * 0.2, cy + r * 0.3, cx - r * 0.6, cy + r * 0.8);
  x.stroke();
}

function artwork(S, texture) {
  let crest = null;
  const atlas = texture(
    S,
    (x, w, h) => {
      x.scale(w / 2048, h / 1024);
      // Long school wall sign: actual branding, with no invented championship dates.
      x.fillStyle = '#342b40';
      x.fillRect(0, 0, 2048, 224);
      x.fillStyle = '#b9975a';
      x.fillRect(0, 210, 2048, 14);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillStyle = '#ece9df';
      x.font = font(122, 900);
      x.fillText('LAKE WASHINGTON', 1110, 87);
      x.font = font(52, 700);
      x.fillStyle = '#c4aa77';
      x.fillText('KANGS', 1110, 168);
      if (crest) x.drawImage(crest, 90, 22, 180, 180);
      else {
        x.font = font(142, 900);
        x.fillText('K', 180, 112);
      }
      const labels = [t('drill.power'), t('drill.release'), t('drill.arc')];
      for (let i = 0; i < 3; i++) {
        x.save();
        x.translate(i * 512, 256);
        x.fillStyle = '#e5dfd0';
        x.fillRect(0, 0, 512, 768);
        x.fillStyle = '#4d3d5e';
        x.fillRect(24, 24, 464, 92);
        x.fillStyle = '#f4eee2';
        x.font = font(46);
        x.fillText(`0${i + 1}`, 80, 70);
        x.font = font(34);
        x.fillText('KANGS', 363, 70);
        x.fillStyle = '#40364c';
        x.font = font(62, 900);
        x.fillText(labels[i].toUpperCase(), 256, 672, 442);
        x.fillStyle = '#b28f52';
        x.fillRect(36, 720, 440, 7);
        // A shooting figure in a different stage on each poster. The bold joints read from across the court.
        const head = i === 0 ? [239, 270] : [238, 300];
        x.fillStyle = '#40364c';
        x.beginPath();
        x.arc(...head, 29, 0, Math.PI * 2);
        x.fill();
        x.strokeStyle = '#40364c';
        x.lineWidth = 26;
        x.lineCap = 'round';
        const stroke = points => {
          x.beginPath();
          points.forEach(([a, b], j) => (j ? x.lineTo(a, b) : x.moveTo(a, b)));
          x.stroke();
        };
        stroke([
          [head[0], head[1] + 48],
          [231, 441],
        ]);
        stroke(
          i === 0
            ? [
                [230, 438],
                [178, 500],
                [167, 561],
              ]
            : [
                [230, 438],
                [204, 500],
                [195, 558],
              ],
        );
        stroke(
          i === 0
            ? [
                [235, 438],
                [298, 485],
                [327, 553],
              ]
            : [
                [235, 438],
                [280, 500],
                [303, 554],
              ],
        );
        stroke(
          i === 0
            ? [
                [234, 330],
                [290, 381],
                [332, 343],
              ]
            : [
                [237, 354],
                [292, 291],
                [298, 205],
              ],
        );
        x.lineWidth = 17;
        stroke(
          i === 0
            ? [
                [223, 331],
                [247, 380],
                [314, 346],
              ]
            : [
                [225, 352],
                [250, 290],
                [281, 225],
              ],
        );
        if (i < 2) drawnBall(x, i === 0 ? 338 : 298, i === 0 ? 312 : 172, 34);
        else {
          x.strokeStyle = '#ad8a4c';
          x.lineWidth = 7;
          x.setLineDash([10, 13]);
          x.beginPath();
          x.moveTo(302, 184);
          x.quadraticCurveTo(400, 92, 448, 285);
          x.stroke();
          x.setLineDash([]);
          drawnBall(x, 370, 141, 24);
          x.strokeStyle = '#40364c';
          x.lineWidth = 9;
          stroke([
            [416, 303],
            [478, 303],
            [478, 255],
          ]);
        }
        x.strokeStyle = '#b6ad9a';
        x.lineWidth = 3;
        stroke([
          [102, 580],
          [382, 580],
        ]);
        x.restore();
      }
      // Matching pennants, deliberately school identity rather than fictional trophy claims.
      x.fillStyle = '#45344f';
      x.fillRect(1536, 256, 512, 768);
      x.strokeStyle = '#b9975a';
      x.lineWidth = 14;
      x.strokeRect(1560, 280, 464, 710);
      if (crest) x.drawImage(crest, 1610, 370, 364, 364);
      else {
        x.fillStyle = '#eee7d7';
        x.font = font(340, 900);
        x.fillText('K', 1792, 570);
      }
      x.fillStyle = '#dbc18b';
      x.font = font(72, 900);
      x.fillText('KANGS', 1792, 850);
    },
    S.level === 'low' ? 1024 : 2048,
    S.level === 'low' ? 512 : 1024,
  );
  if (typeof Image !== 'undefined') {
    const image = new Image();
    image.onload = () => {
      if (S.dead) return;
      crest = image;
      atlas.userData.redraw();
    };
    image.src = `${import.meta.env?.BASE_URL || '/'}images/kangs-logo-white.png`;
  }
  return atlas;
}

export function buildTrainingHall(S, texture) {
  const root = new THREE.Group();
  root.name = 'practice-training-hall';
  S.scene.add(root);
  const materials = Object.fromEntries(
    Object.entries(C).map(([key, color]) => [
      key,
      new THREE.MeshStandardMaterial({
        color,
        roughness: key === 'steel' ? 0.52 : 0.82,
        metalness: key === 'steel' ? 0.45 : 0,
      }),
    ]),
  );
  materials.lamp = new THREE.MeshBasicMaterial({ color: 0xfff0d2, toneMapped: false });
  materials.art = new THREE.MeshStandardMaterial({ map: artwork(S, texture), roughness: 0.9 });
  const batches = new Map(),
    matrix = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    position = new THREE.Vector3(),
    scale = new THREE.Vector3(1, 1, 1);
  const add = (key, geometry, x, y, z, ry = 0, detail = false) => {
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    matrix.compose(position.set(x, y, z), q, scale);
    geometry.applyMatrix4(matrix);
    const id = `${key}:${detail}`;
    if (!batches.has(id)) batches.set(id, { key, detail, parts: [] });
    batches.get(id).parts.push(geometry);
  };
  const box = (key, w, h, d, x, y, z, ry = 0, detail = false) =>
    add(key, new THREE.BoxGeometry(w, h, d), x, y, z, ry, detail);
  const beam = (key, a, b, radius = 0.11, detail = false) => {
    const from = new THREE.Vector3(...a),
      to = new THREE.Vector3(...b),
      direction = to.clone().sub(from),
      geometry = new THREE.CylinderGeometry(radius, radius, direction.length(), 6);
    geometry.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()),
    );
    const mid = from.add(to).multiplyScalar(0.5);
    add(key, geometry, mid.x, mid.y, mid.z, 0, detail);
  };
  const art = (region, w, h, x, y, z, ry = 0) => {
    const g = new THREE.PlaneGeometry(w, h),
      uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++)
      uv.setXY(
        i,
        (region[0] + uv.getX(i) * region[2]) / 2048,
        1 - (region[1] + (1 - uv.getY(i)) * region[3]) / 1024,
      );
    add('art', g, x, y, z, ry);
  };
  // The room stays outside the camera envelope (drillshot.js CAMERA.room), including both corner shots.
  box('wall', 96, ROOM.roof, 0.8, 0, ROOM.roof / 2, ROOM.back - 0.4);
  for (const side of [-1, 1]) box('wall', 0.8, ROOM.roof, 86, side * (ROOM.half + 0.4), ROOM.roof / 2, 25);
  box('roof', 96, 0.4, 86, 0, ROOM.roof + 0.2, 25);
  box('dark', 96, 0.5, 86, 0, -0.3, 25);
  // Paint-block joints and a continuous skirting give the neutral wall a real scale at court level.
  for (let y = 9; y < 29; y += 2.4) box('white', 96, 0.035, 0.025, 0, y, ROOM.back + 0.015);
  for (let x = -46; x < 48; x += 4)
    for (let row = 0; row < 8; row++)
      box('white', 0.028, 2.4, 0.025, x + (row % 2) * 2, 10.2 + row * 2.4, ROOM.back + 0.02, 0, true);
  box('padEdge', 96, 7.5, 0.25, 0, 3.75, ROOM.back + 0.15);
  for (let x = -46.2; x < 48; x += 3.1) box('pad', 2.98, 7.05, 0.42, x, 3.85, ROOM.back + 0.38);
  box('gold', 96, 0.12, 0.12, 0, 7.72, ROOM.back + 0.56);
  for (const side of [-1, 1]) {
    box('padEdge', 0.3, 7.5, 86, side * 47.85, 3.75, 25);
    for (let z = -15.5; z < 68; z += 3.1) box('pad', 0.42, 7.05, 2.98, side * 47.63, 3.85, z);
    box('gold', 0.12, 0.12, 86, side * 47.4, 7.72, 25);
    // Structural pilasters, acoustic timber strips and door recesses break up the wall beyond the paint.
    for (const z of [-10, 14, 38, 62]) box('steel', 0.45, 27, 0.55, side * 47.45, 21.5, z);
    for (let z = 5; z < 44; z += 0.9) box('wood', 0.22, 9, 0.55, side * 47.38, 14, z, 0, true);
    box('steel', 6, 9, 0.7, side * 39, 4.5, -17.25);
    box('dark', 5.5, 8.5, 0.1, side * 39, 4.4, -16.84);
    box('gold', 4.9, 0.12, 0.14, side * 39, 3.65, -16.7);
    box('white', 1.2, 0.08, 0.2, side * 40.3, 4.3, -16.65);
  }
  // Low, separate teaching bays keep the identity in the shooting camera's field of view. A single huge sign
  // high over the hoop was cropped off; graphics directly behind the glass also disappeared on the slot shots.
  // The side-wall bays carry the same language into the corner cameras without moving any scenery with the view.
  const identity = (x, z, ry = 0, width = 19, y = 15.8) => {
    const height = (width * 224) / 2048;
    box('steel', width + 0.3, height + 0.27, 0.3, x, y, z, ry);
    art([0, 0, 2048, 224], width, height, x + Math.sin(ry) * 0.18, y, z + Math.cos(ry) * 0.18, ry);
  };
  const poster = (i, x, z, ry = 0) => {
    box('steel', 3.7, 5.4, 0.3, x, 10.7, z, ry);
    art([i * 512, 256, 512, 768], 3.35, 5.025, x + Math.sin(ry) * 0.18, 10.7, z + Math.cos(ry) * 0.18, ry);
  };
  for (const x of [-28, 24]) identity(x, -17.2);
  identity(-3, -17.2, 0, 16, 15.5);
  for (const [i, x] of [
    [0, -32],
    [1, -24],
    [2, -14],
    [1, -4],
    [0, 5],
    [1, 22],
    [2, 30],
  ])
    poster(i, x, -17.2);
  for (const side of [-1, 1]) {
    const ry = (-side * Math.PI) / 2;
    identity(side * 47.05, 10, ry, 24, 20);
    for (const [i, z] of [
      [0, -8],
      [1, 3],
      [2, 24],
    ])
      poster(i, side * 47.05, z, ry);
  }
  for (const side of [-1, 1]) {
    art([1536, 256, 512, 768], 4.6, 7.2, side * 32, 22.5, -17);
    beam('steel', [side * 32 - 2.5, 26.3, -17], [side * 32 + 2.5, 26.3, -17], 0.07);
    // Timber benches and their lower storage shelves sit well behind the baseline.
    for (const y of [1.05, 1.85]) box('wood', 12, 0.23, y === 1.05 ? 1.3 : 2, side * 13.5, y, -13.3);
    box('wood', 12, 0.6, 0.2, side * 13.5, 2.9, -14.15);
    for (const x of [side * 13.5 - 4.8, side * 13.5 + 4.8]) {
      box('steel', 0.2, 1.8, 1.9, x, 0.9, -13.3);
      box('steel', 0.16, 2.9, 0.16, x, 1.45, -14.15);
    }
  }
  // A parked ball cart and hydration trolley add everyday scale, instead of spectator bleachers in a training bay.
  for (const x of [-28, -23.8])
    for (const z of [-13.5, -11.7]) {
      beam('steel', [x, 0.35, z], [x, 4.2, z], 0.075);
      add('dark', new THREE.SphereGeometry(0.2, 8, 6), x, 0.25, z);
    }
  for (const y of [1.2, 2.5, 3.8]) {
    for (const z of [-13.5, -11.7]) beam('steel', [-28, y, z], [-23.8, y, z], 0.075);
    for (const x of [-27.3, -26, -24.7]) {
      add('ball', new THREE.SphereGeometry(0.47, 16, 10), x, y + 0.38, -12.6);
      for (const rotation of [0, Math.PI / 2]) {
        const seam = new THREE.TorusGeometry(0.474, 0.012, 4, 20);
        seam.rotateX(rotation);
        add('dark', seam, x, y + 0.38, -12.6, 0, true);
      }
    }
  }
  box('steel', 5.5, 0.2, 2.4, 29, 2.3, -13);
  for (const x of [26.6, 31.4]) box('steel', 0.18, 2.3, 2.2, x, 1.15, -13);
  add('white', new THREE.CylinderGeometry(0.68, 0.68, 1.6, 16), 27.5, 3.2, -13);
  add('gold', new THREE.CylinderGeometry(0.72, 0.72, 0.16, 16), 27.5, 4.08, -13);
  for (const x of [29.2, 30, 30.8]) {
    add('pad', new THREE.CylinderGeometry(0.17, 0.2, 0.8, 8), x, 2.8, -13);
    add('white', new THREE.CylinderGeometry(0.12, 0.12, 0.12, 8), x, 3.26, -13);
  }
  box('white', 2.2, 0.25, 1.4, 16, 2.1, -13.3, 0.12, true); // folded practice towels
  box('white', 1.9, 0.2, 1.3, 16.1, 2.32, -13.3, -0.06, true);
  // Connected roof trusses, hanging light boxes and visible warm wall washers. These are emissive surfaces;
  // the hall uses only the existing key/fill lights rather than one costly light per fixture.
  for (const z of [-12, 10, 32, 54]) {
    for (const y of [31.8, 34.1]) box('steel', 95, 0.22, 0.22, 0, y, z);
    for (let x = -46; x < 46; x += 7.7) {
      beam('steel', [x, 31.8, z], [x + 3.85, 34.1, z], 0.07, true);
      beam('steel', [x + 3.85, 34.1, z], [x + 7.7, 31.8, z], 0.07, true);
    }
    for (const x of [-26, 0, 26]) {
      for (const xx of [x - 3.3, x + 3.3]) beam('steel', [xx, 31.8, z], [xx, 29.3, z], 0.035);
      box('steel', 8, 0.4, 2.3, x, 29.1, z);
      box('lamp', 7.5, 0.035, 1.85, x, 28.88, z);
    }
  }
  for (const x of [-36, -12, 12, 36]) box('steel', 0.2, 0.25, 86, x, 34.3, 25);
  for (const x of [-28, -14, 0, 14, 28]) {
    box('steel', 4.2, 0.3, 1.2, x, 27.3, -16.8);
    box('lamp', 3.8, 0.05, 0.8, x, 27.12, -16.65);
  }
  const detailMeshes = [];
  for (const { key, detail, parts } of batches.values()) {
    const geometry = mergeGeometries(parts);
    parts.forEach(g => g.dispose());
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, materials[key]);
    mesh.name = `practice-${key}${detail ? '-detail' : ''}`;
    mesh.receiveShadow = key !== 'lamp';
    root.add(mesh);
    if (detail) detailMeshes.push(mesh);
  }
  const quality = () =>
    detailMeshes.forEach(m => {
      m.visible = S.level !== 'low';
    });
  S.onLevel.push(quality);
  quality();
  return root;
}
