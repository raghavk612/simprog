// A hollow, open-hem basketball singlet. Front/back panels meet at the shoulder straps and below the armholes;
// neckline, armholes and hem are real boundaries, with raised sewn binding rather than an alpha-cut image.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const GARMENT = { width: 1.82, height: 2.5, neck: 0.45, underarm: 0.3, columns: 80, rows: 60 };
const mix = THREE.MathUtils.lerp;

export function garmentPoint(u, v, back = false) {
  const a = Math.abs(u),
    neck = a < GARMENT.neck ? Math.pow(1 - a / GARMENT.neck, back ? 1.7 : 0.82) : 0,
    top = 1.25 - (back ? 0.14 : 0.43) * neck - 0.035 * a * a,
    hem = -1.25 + 0.018 * Math.cos(u * Math.PI * 3) + 0.008 * u,
    // Narrow shoulders, scooped arm openings, a fitted waist and a softly flared hem.
    half =
      v < 0.3
        ? 0.65 + 0.21 * Math.pow(v / 0.3, 1.75) - 0.16 * Math.sin((v / 0.3) * Math.PI)
        : v < 0.68
          ? mix(0.86, 0.765, (v - 0.3) / 0.38)
          : mix(0.765, 0.815, (v - 0.68) / 0.32),
    // Tension travels down from the arm openings. Two unequal folds leave the chest print calm; the back has
    // its own drape rather than being a mirrored corrugated front panel.
    fold = (center, width) => Math.exp(-Math.pow((u - center) / width, 2)),
    shift = back ? 0.045 : 0,
    sideFold = Math.sin(u * 10 + v * 2.4 + (back ? 0.8 : 0)) * 0.018 * a * a * Math.sin(v * Math.PI),
    drape =
      (back ? 0.76 : 1) *
      THREE.MathUtils.smoothstep(v, 0.12, 0.8) *
      (0.12 * fold(-0.62 + v * 0.25 + shift, 0.072) -
        0.047 * fold(-0.47 + v * 0.23 + shift, 0.1) +
        0.087 * fold(0.61 - v * 0.14 - shift, 0.088) -
        0.039 * fold(0.44 - v * 0.12 - shift, 0.085)),
    hemCurl = 0.037 * Math.exp(-(1 - v) / 0.045) * (1 - u * u),
    chest = 0.075 + 0.145 * Math.pow(Math.max(0, 1 - u * u), 0.7),
    depth = chest * (0.8 + 0.2 * Math.sin(v * Math.PI)) + sideFold + drape + hemCurl;
  return new THREE.Vector3(u * half, mix(top, hem, v), (back ? -1 : 1) * depth);
}

function patch(cols, rows, point, reverse = false, backUV = false) {
  const positions = [],
    uv = [],
    indices = [];
  for (let y = 0; y <= rows; y++)
    for (let x = 0; x <= cols; x++) {
      const p = point(x / cols, y / rows);
      positions.push(...p.toArray());
      uv.push(0.5 + (backUV ? -p.x : p.x) / 2, (p.y + 1.25) / 2.5);
    }
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const a = y * (cols + 1) + x,
        b = a + cols + 1;
      indices.push(...(reverse ? [a, a + 1, b, b, a + 1, b + 1] : [a, b, a + 1, b, b + 1, a + 1]));
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
const path = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n));
function piping(points, radius, closed = false, flat = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal'),
    segments = Math.max(32, points.length * 2),
    geometry = new THREE.TubeGeometry(curve, segments, radius, 6, closed);
  if (flat) {
    // Rib-knit binding is a thin folded band, not a round cord. Keep its width along the garment and compress
    // its cross-section through the cloth; the remaining lip catches a narrow, sewn-edge highlight.
    const p = geometry.attributes.position,
      offset = new THREE.Vector3();
    for (let row = 0; row <= segments; row++) {
      const center = curve.getPointAt(row / segments),
        normal = new THREE.Vector3(center.x * 0.18, 0, center.z).normalize();
      for (let radial = 0; radial <= 6; radial++) {
        const i = row * 7 + radial;
        offset.fromBufferAttribute(p, i).sub(center);
        offset.addScaledVector(normal, -offset.dot(normal) * 0.82).add(center);
        p.setXYZ(i, offset.x, offset.y, offset.z);
      }
    }
    geometry.computeVertexNormals();
  }
  return geometry;
}
function merged(parts) {
  const result = mergeGeometries(parts);
  parts.forEach(g => g.dispose());
  return result;
}

export function createJerseyGeometry() {
  const { columns, rows, neck, underarm } = GARMENT,
    front = patch(columns, rows, (u, v) => garmentPoint(u * 2 - 1, v)),
    back = patch(columns, rows, (u, v) => garmentPoint(u * 2 - 1, v, true), true, true),
    panels = [],
    seams = [];
  for (const side of [-1, 1]) {
    panels.push(
      patch(
        8,
        rows * (1 - underarm),
        (u, v) => {
          const at = mix(underarm, 1, v),
            p = garmentPoint(side, at).lerp(garmentPoint(side, at, true), u);
          // A rounded side panel, not a slab joining the two faces.
          p.x += side * 0.018 * Math.sin(u * Math.PI);
          return p;
        },
        side < 0,
      ),
    );
    panels.push(
      patch(
        (columns * (1 - neck)) / 2,
        8,
        (u, v) => {
          const x = side * mix(neck, 1, u),
            f = garmentPoint(x, 0),
            b = garmentPoint(x, 0, true);
          return f.lerp(b, v).add(new THREE.Vector3(0, 0.014 * Math.sin(v * Math.PI), 0));
        },
        side > 0,
      ),
    );
    for (const reverse of [false, true]) {
      seams.push(
        piping(
          path(32, v => garmentPoint(side * 0.97, mix(underarm, 1, v), reverse)),
          0.0045,
        ),
      );
    }
  }
  const neckLoop = [
      ...path(24, t => garmentPoint(mix(-neck, neck, t), 0)),
      ...path(24, t => garmentPoint(mix(neck, -neck, t), 0, true)),
    ],
    bindings = [piping(neckLoop, 0.036, true, true)];
  for (const side of [-1, 1]) {
    const loop = [
      ...path(18, v => garmentPoint(side, underarm * v)),
      ...path(18, v => garmentPoint(side, underarm * (1 - v), true)),
    ];
    bindings.push(piping(loop, 0.035, true, true));
  }
  const hem = [
    ...path(40, t => garmentPoint(mix(-1, 1, t), 1)),
    ...path(40, t => garmentPoint(mix(1, -1, t), 1, true)),
  ];
  seams.push(piping(hem, 0.011, true));
  return { front, back, panels: merged(panels), binding: merged(bindings), seams: merged(seams) };
}
