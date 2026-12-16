// The arena surrounding the regulation court. Static structure is batched by material; seats are instanced.
// The four scoreboard faces share Arena.boardTex, so this building never invents a score or game clock.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { upperSeatLayout, UPPER_SECTIONS } from '../seating.js';

export const STADIUM = { halfX: 28, halfZ: 24, roof: 20.5, boardY: 12.7, boardWidth: 9.6, boardHeight: 3.6 };

// A broadcast camera outside the bowl sees through its near upper deck, exactly like the room's one-sided walls.
// Geometry on the far side is retained. This also handles instanced seat backs and fans without splitting batches.
export function applyBowlCutaway(material, { preserveLowerCrowd = false } = {}) {
  if (material.userData.arenaBowlCutaway) return material;
  material.userData.arenaBowlCutaway = true;
  const previous = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    // Three can reuse a shader source through shared materials/derived passes. Guard the source as well as the
    // material so the same declarations are never injected twice by a composed compile hook.
    if (shader.vertexShader.includes('varying vec3 vBowlPosition;')) return;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBowlPosition;')
      .replace(
        '#include <project_vertex>',
        `
vec4 bowlLocal = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
bowlLocal = instanceMatrix * bowlLocal;
#endif
vBowlPosition = (modelMatrix * bowlLocal).xyz;
#include <project_vertex>`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBowlPosition;')
      .replace(
        'void main() {',
        `void main() {
${preserveLowerCrowd ? 'if (vBowlPosition.y > 6.0) {' : ''}
if (abs(cameraPosition.z) > 16.3 && vBowlPosition.z * sign(cameraPosition.z) > 10.0) discard;
if (abs(cameraPosition.x) > 20.3 && vBowlPosition.x * sign(cameraPosition.x) > 16.0) discard;
${preserveLowerCrowd ? '}' : ''}`,
      );
  };
  material.customProgramCacheKey = () => `${key}|bowl-cutaway-v2|${preserveLowerCrowd}`;
  return material;
}

function batch(parent) {
  const buckets = new Map();
  const add = (key, geometry, material) => {
    if (!buckets.has(key)) buckets.set(key, { geometries: [], material });
    buckets.get(key).geometries.push(geometry);
  };
  return {
    box(key, material, w, h, d, x, y, z, ry = 0) {
      const g = new THREE.BoxGeometry(w, h, d);
      g.rotateY(ry);
      g.translate(x, y, z);
      add(key, g, material);
    },
    beam(key, material, a, b, width = 0.1) {
      const from = new THREE.Vector3(...a),
        to = new THREE.Vector3(...b),
        delta = to.clone().sub(from);
      const g = new THREE.BoxGeometry(width, delta.length(), width);
      g.applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()),
      );
      g.translate(...from.add(to).multiplyScalar(0.5).toArray());
      add(key, g, material);
    },
    flush() {
      for (const { geometries, material } of buckets.values()) {
        const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
        mesh.receiveShadow = true;
        parent.add(mesh);
        geometries.forEach(g => g.dispose());
      }
    },
  };
}
const standard = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });
const unlit = (color, map) => new THREE.MeshBasicMaterial({ color, map, toneMapped: false });

function plane(parent, material, w, h, x, y, z, ry = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  parent.add(mesh);
  return mesh;
}

function brandTexture(arena, { banner = false, year = '', title = 'LAKE WASHINGTON KANGS' } = {}) {
  const c = document.createElement('canvas');
  c.width = banner ? 384 : 2048;
  c.height = banner ? 640 : 192;
  const ctx = c.getContext('2d'),
    tex = new THREE.CanvasTexture(c),
    logo = new Image();
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = arena.aniso || 8;
  const draw = () => {
    const w = c.width,
      h = c.height;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    if (banner) {
      ctx.beginPath();
      ctx.moveTo(8, 8);
      ctx.lineTo(w - 8, 8);
      ctx.lineTo(w - 8, h * 0.86);
      ctx.lineTo(w / 2, h - 8);
      ctx.lineTo(8, h * 0.86);
      ctx.closePath();
      ctx.clip();
    }
    const g = ctx.createLinearGradient(0, h, w, 0);
    g.addColorStop(0, '#24103f');
    g.addColorStop(0.45, '#552397');
    g.addColorStop(1, '#30114f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.09;
    for (let i = -1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo((i * w) / 5, h);
      ctx.lineTo((i * w) / 5 + h * 0.8, 0);
      ctx.lineTo((i * w) / 5 + h * 1.02, 0);
      ctx.lineTo((i * w) / 5 + h * 0.22, h);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f4efff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (banner) {
      ctx.strokeStyle = '#d6b570';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(16, 15);
      ctx.lineTo(w - 16, 15);
      ctx.lineTo(w - 16, h * 0.85);
      ctx.lineTo(w / 2, h - 20);
      ctx.lineTo(16, h * 0.85);
      ctx.closePath();
      ctx.stroke();
      if (logo.naturalWidth)
        ctx.drawImage(logo, w * 0.2, h * 0.12, w * 0.6, (w * 0.6 * logo.naturalHeight) / logo.naturalWidth);
      ctx.font = '900 74px "Barlow Condensed",Arial,sans-serif';
      ctx.fillText('KANGS', w / 2, h * 0.56);
      ctx.font = '900 78px "Barlow Condensed",Arial,sans-serif';
      ctx.fillStyle = '#e6c785';
      ctx.fillText(year, w / 2, h * 0.73, w * 0.82);
    } else {
      ctx.fillStyle = '#d6b570';
      ctx.fillRect(0, 0, w, 4);
      ctx.fillRect(0, h - 4, w, 4);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'italic 900 112px "Barlow Condensed",Arial,sans-serif';
      ctx.fillText(title, w / 2, h * 0.51, w * 0.74);
      if (logo.naturalWidth)
        for (const x of [40, w - 230])
          ctx.drawImage(logo, x, 25, 190, (190 * logo.naturalHeight) / logo.naturalWidth);
    }
    ctx.restore();
    tex.needsUpdate = true;
  };
  draw();
  logo.onload = draw;
  logo.src = `${import.meta.env.BASE_URL}images/kangs-logo.png`;
  if (!arena.fontsReady) {
    arena.texts.add(draw);
    tex.addEventListener('dispose', () => arena.texts.delete(draw));
  }
  return tex;
}

function suiteTexture() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#15151f';
  ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 12; i++) {
    const x = i * 172 + 12,
      w = 145;
    const g = ctx.createLinearGradient(0, 24, 0, 235);
    g.addColorStop(0, '#bd9160');
    g.addColorStop(0.28, '#705943');
    g.addColorStop(1, '#24202a');
    ctx.fillStyle = g;
    ctx.fillRect(x, 25, w, 205);
    ctx.fillStyle = '#e4c89c';
    ctx.fillRect(x + 7, 28, w - 14, 5);
    ctx.fillStyle = '#39303a';
    ctx.fillRect(x, 92, w, 6);
    ctx.fillStyle = '#11121b';
    ctx.fillRect(x + 70, 25, 5, 205);
    // Distant patrons, a counter and door jambs: texture detail, no extra meshes or point lights.
    for (let j = 0; j < 4; j++) {
      const sx = x + 20 + j * 31,
        sy = 165 + (j % 2) * 8;
      ctx.fillStyle = j % 3 ? '#251e2e' : '#4f345c';
      ctx.fillRect(sx - 5, sy, 12, 37);
      ctx.fillStyle = '#aa8768';
      ctx.beginPath();
      ctx.arc(sx + 1, sy - 4, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#13141d';
    ctx.fillRect(x, 205, w, 14);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildArenaBowl(arena) {
  const group = new THREE.Group();
  group.name = 'KangsArenaBowl';
  arena.scene.add(group);
  arena.arenaBowl = group;
  const b = batch(group),
    concrete = standard(0x22202b),
    trim = standard(0x736d7f, { metalness: 0.35 }),
    purple = standard(0x382050),
    dark = standard(0x10121b),
    warm = unlit(0xbdaa8f),
    walls = standard(0x262431),
    suite = unlit(0xffffff, suiteTexture()),
    ribbon = unlit(0xffffff, brandTexture(arena));
  // Four inward-facing walls: exterior orbit cameras still see through the near side of the building.
  for (const [w, x, z, ry] of [
    [56, 0, -24, 0],
    [56, 0, 24, Math.PI],
    [48, -28, 0, Math.PI / 2],
    [48, 28, 0, -Math.PI / 2],
  ]) {
    plane(group, walls, w, 20.5, x, 10.25, z, ry);
  }
  for (const { axis, side, front, from, to } of UPPER_SECTIONS) {
    const len = to - from,
      mid = (from + to) / 2,
      ry = axis === 'z' ? (side > 0 ? Math.PI : 0) : (-side * Math.PI) / 2,
      at = (across, along) => (axis === 'z' ? [across, along] : [along, across]),
      box = (key, mat, w, h, d, across, y, along) => {
        const [x, z] = at(across, along);
        b.box(key, mat, axis === 'z' ? w : d, h, axis === 'z' ? d : w, x, y, z);
      };
    // A recessed, warm concourse separates courtside bleachers from the upper seating deck.
    let [x, z] = at(mid, side * (front + 0.5));
    plane(group, suite, len, 2.3, x, 5.5, z, ry);
    box('concrete', concrete, len, 0.3, 3.2, mid, 6.72, side * (front + 0.6));
    box('concrete', concrete, len, 0.34, 2.7, mid, 4.15, side * (front + 0.8));
    box('warm', warm, len - 0.5, 0.035, 0.14, mid, 6.49, side * (front - 0.72));
    [x, z] = at(mid, side * (front - 0.84));
    plane(group, ribbon, len, 0.74, x, 6.78, z, ry);
    for (let cross = from + 0.3; cross < to; cross += 5) {
      box('concrete', concrete, 0.3, 17.5, 0.35, cross, 11.75, side * (front + 5.8));
      box('concrete', concrete, 0.22, 2.4, 0.3, cross, 5.4, side * (front - 0.8));
      box('trim', trim, 0.045, 0.86, 0.045, cross, 7.38, side * (front - 0.2));
    }
    box('trim', trim, len, 0.045, 0.045, mid, 7.4, side * (front - 0.2));
    box('trim', trim, len, 0.055, 0.055, mid, 7.8, side * (front - 0.2));
  }
  const upper = upperSeatLayout();
  arena.upperSeating = upper;
  for (const [w, h, d, x, y, z, odd] of upper.risers)
    b.box(odd ? 'upperPurple' : 'concrete', odd ? purple : concrete, w, h, d, x, y, z);
  // Slim aisle edges show the scale of the bowl even when a low-quality preset hides its crowd.
  for (const s of upper.slots.filter(s => s.aisle && (s.n % 100) % 17 === 0)) {
    const [fx, fz] = [Math.sin(s.ry), Math.cos(s.ry)];
    b.box(
      'warm',
      warm,
      s.axis === 'z' ? 0.54 : 0.04,
      0.025,
      s.axis === 'z' ? 0.04 : 0.54,
      s.x + fx * 0.58,
      s.y + 0.015,
      s.z + fz * 0.58,
    );
  }
  const seats = upper.slots.filter(s => !s.aisle),
    seatGeometry = new THREE.BoxGeometry(0.56, 0.44, 0.085),
    seatMaterial = standard(0x513073),
    chairBacks = new THREE.InstancedMesh(seatGeometry, seatMaterial, seats.length),
    chairBases = new THREE.InstancedMesh(new THREE.BoxGeometry(0.56, 0.08, 0.44), seatMaterial, seats.length),
    m = new THREE.Matrix4();
  for (let i = 0; i < seats.length; i++) {
    const s = seats[i];
    m.makeRotationY(s.ry).setPosition(s.x - Math.sin(s.ry) * 0.12, s.y + 0.3, s.z - Math.cos(s.ry) * 0.12);
    chairBacks.setMatrixAt(i, m);
    m.setPosition(s.x + Math.sin(s.ry) * 0.08, s.y + 0.05, s.z + Math.cos(s.ry) * 0.08);
    chairBases.setMatrixAt(i, m);
  }
  group.add(chairBacks, chairBases);
  // The near corners remain open at floor level for the existing program rooms; upper architecture ties the sides.
  for (const x of [-25, 25]) for (const z of [-21, 21]) b.box('dark', dark, 5.8, 0.4, 5.8, x, 6.7, z);
  b.flush();
  group.traverse(o => {
    if (o.isMesh) {
      applyBowlCutaway(o.material);
      o.userData.excludeCourtReflection = true;
    }
  });

  const roof = new THREE.Group();
  roof.name = 'ArenaRoofRig';
  arena.scene.add(roof);
  arena.roofRig = roof;
  const rb = batch(roof),
    steel = standard(0x34313b, { metalness: 0.65, roughness: 0.45 }),
    roofMat = standard(0x11131b),
    lamp = new THREE.MeshStandardMaterial({
      color: 0xfff7ea,
      emissive: 0xffedcf,
      emissiveIntensity: 2.2,
      roughness: 0.5,
    });
  const lid = plane(roof, roofMat, 56, 48, 0, 20.55, 0);
  lid.rotation.x = Math.PI / 2;
  for (const x of [-24, -16, -8, 0, 8, 16, 24]) {
    rb.beam('steel', steel, [x, 19.5, -23.8], [x, 19.5, 23.8], 0.22);
    rb.beam('steel', steel, [x, 20.35, -23.8], [x, 20.35, 23.8], 0.16);
    for (let z = -24; z < 24; z += 4) rb.beam('steel', steel, [x, 19.5, z], [x, 20.35, z + 4], 0.085);
  }
  for (const z of [-21, -13, -5, 5, 13, 21]) rb.beam('steel', steel, [-28, 19.8, z], [28, 19.8, z], 0.17);
  for (const z of [-22.6, 22.6]) rb.beam('steel', steel, [-27, 20.2, z], [27, 20.2, z], 0.3);
  for (const x of [-26.6, 26.6]) rb.beam('steel', steel, [x, 20.2, -24], [x, 20.2, 24], 0.3);
  for (const z of [-10.5, 10.5]) {
    rb.beam('steel', steel, [-23, 17.8, z], [23, 17.8, z], 0.19);
    for (const x of [-22, -14, -6, 6, 14, 22]) {
      rb.beam('steel', steel, [x, 17.8, z], [x, 19.5, z], 0.08);
      rb.box('dark', dark, 2.65, 0.25, 1.05, x, 17.65, z);
      for (let n = 0; n < 5; n++) rb.box('lamp', lamp, 0.34, 0.08, 0.68, x - 0.98 + n * 0.49, 17.48, z);
    }
  }
  rb.flush();
  roof.traverse(o => {
    if (o.isMesh) o.userData.excludeCourtReflection = true;
  });
  const bannerMaterial = year =>
    new THREE.MeshBasicMaterial({
      map: brandTexture(arena, { banner: true, year }),
      transparent: true,
      alphaTest: 0.2,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
  for (const [i, year] of ['2023', '2024', '2025', 'YOUR SEASON'].entries())
    plane(group, bannerMaterial(year), 2.8, 4.6, -13 + i * 3.4, 15.1, -22.8);
  plane(group, unlit(0xffffff, brandTexture(arena)), 15, 2.1, 11.4, 15.5, -23.8);
}

export function buildJumbotron(arena) {
  const group = new THREE.Group();
  group.name = 'LiveCenterJumbotron';
  arena.scene.add(group);
  arena.jumbotron = group;
  arena.jumbotronScreens = [];
  const b = batch(group),
    frame = standard(0x101119, { metalness: 0.55, roughness: 0.3 }),
    edge = standard(0x806ca8, { metalness: 0.65, roughness: 0.4 }),
    board = unlit(0xffffff, arena.boardTex),
    brand = unlit(0xffffff, brandTexture(arena, { title: 'LAKE WASHINGTON KANGS' })),
    { boardY: y, boardWidth: w, boardHeight: h } = STADIUM,
    half = w / 2 + 0.12;
  b.box('frame', frame, w + 0.5, h + 0.45, w + 0.5, 0, y, 0);
  for (const [x, z, ry] of [
    [0, half + 0.15, 0],
    [0, -half - 0.15, Math.PI],
    [half + 0.15, 0, Math.PI / 2],
    [-half - 0.15, 0, -Math.PI / 2],
  ]) {
    const face = plane(group, board, w, h, x, y, z, ry);
    arena.jumbotronScreens.push(face);
    if (!arena.scoreboard) arena.scoreboard = face;
    plane(group, brand, w, 0.64, x, y + h / 2 + 0.55, z, ry);
  }
  for (const yy of [y - h / 2 - 0.18, y + h / 2 + 0.18, y + h / 2 + 0.96]) {
    b.box('edge', edge, w + 0.68, 0.1, 0.12, 0, yy, half + 0.2);
    b.box('edge', edge, w + 0.68, 0.1, 0.12, 0, yy, -half - 0.2);
    b.box('edge', edge, 0.12, 0.1, w + 0.68, half + 0.2, yy, 0);
    b.box('edge', edge, 0.12, 0.1, w + 0.68, -half - 0.2, yy, 0);
  }
  for (const x of [-2.5, 2.5])
    for (const z of [-2.5, 2.5]) b.beam('frame', frame, [x, y + h / 2, z], [x, STADIUM.roof, z], 0.17);
  const underside = plane(
    group,
    unlit(0xffffff, brandTexture(arena, { title: 'KANGS' })),
    w * 0.83,
    w * 0.83,
    0,
    y - h / 2 - 0.25,
    0,
  );
  underside.rotation.x = Math.PI / 2;
  b.flush();
}
