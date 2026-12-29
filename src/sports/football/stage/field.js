// Football's field for the 3D stage: the turf as one painted texture (mown stripes, a yard line every five yards, the
// hash marks and the sideline ticks at every yard, the numbers, both end zones in the team's colours with its name,
// the mark at midfield), and what stands on it: the goalposts, the pylons and the two benches. The painter works in
// yards on any 2D context, so node's tests count what it draws; metres everywhere else (x along the field, z across).
import * as THREE from 'three';
import { KANGS } from '../../stage/kit.js';
import { DISPLAY_FONT, paintedTexture, paintGrain } from '../../stage/textures.js';

export const YD = 0.9144; // metres
/** The field in yards. HASH is the high-school hash, a third of the way in. */
export const FIELD = Object.freeze({
  long: 120,
  wide: 160 / 3,
  endZone: 10,
  apron: 7, // turf outside the lines, each way
  hash: 160 / 9,
  numberIn: 9, // the numbers' tops from the sideline
  numberSize: 2.6,
});
const TOTAL = { long: FIELD.long + FIELD.apron * 2, wide: FIELD.wide + FIELD.apron * 2 };
/** Half the playing surface with its apron, in metres: where the stands begin. */
export const HALF = Object.freeze({ length: (TOTAL.long / 2) * YD, width: (TOTAL.wide / 2) * YD });
const TURF = { apron: '#173d22', dark: '#236b31', light: '#2c7c3a', line: 'rgba(250,250,244,0.94)' };
export const YARD_NUMBERS = [10, 20, 30, 40, 50, 40, 30, 20, 10];

// A word along an end zone, read from the field: turned a quarter, its foot towards the goal line.
function endZoneWord(ctx, x, turn, fill, stroke) {
  ctx.save();
  ctx.translate(x, FIELD.wide / 2);
  ctx.rotate(turn);
  ctx.font = `italic 800 7px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.55;
  ctx.strokeStyle = stroke;
  ctx.strokeText('KANGS', 0, 0.3);
  ctx.fillStyle = fill;
  ctx.fillText('KANGS', 0, 0.3);
  ctx.restore();
}
// A yard number with its line between the digits, `turn` 0 for the near sideline, half a turn for the far one.
function yardNumber(ctx, x, z, n, turn) {
  ctx.save();
  ctx.translate(x, z);
  ctx.rotate(turn);
  ctx.font = `800 ${FIELD.numberSize}px ${DISPLAY_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = TURF.line;
  const [tens, units] = String(n);
  ctx.textAlign = 'right';
  ctx.fillText(tens, -0.35, 0);
  ctx.textAlign = 'left';
  ctx.fillText(units, 0.35, 0);
  ctx.restore();
}

/**
 * Paints the field, apron included, over a canvas of `width` x `height`. `logo` is the team's mark as a picture for
 * midfield (a plain purple disc with a K until it has loaded).
 */
export function paintFootballField(ctx, width, height, { logo = null } = {}) {
  const { long, wide, endZone, apron, hash } = FIELD,
    s = width / TOTAL.long;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = TURF.apron;
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(s, 0, 0, s, apron * s, apron * s); // yards from the field's far left corner
  // the mower's five-yard passes between the goal lines
  for (let i = 0; i < (long - endZone * 2) / 5; i++) {
    ctx.fillStyle = i % 2 ? TURF.light : TURF.dark;
    ctx.fillRect(endZone + i * 5, 0, 5, wide);
  }
  ctx.fillStyle = KANGS.purple;
  ctx.fillRect(0, 0, endZone, wide);
  ctx.fillStyle = '#c9952f';
  ctx.fillRect(long - endZone, 0, endZone, wide);
  endZoneWord(ctx, endZone / 2, -Math.PI / 2, '#ffffff', KANGS.gold);
  endZoneWord(ctx, long - endZone / 2, Math.PI / 2, KANGS.purple, '#ffffff');

  // the mark at midfield, under the lines
  if (logo) {
    const w = 15,
      h = (w * logo.height) / logo.width;
    ctx.globalAlpha = 0.92;
    ctx.drawImage(logo, long / 2 - w / 2, wide / 2 - h / 2, w, h);
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = KANGS.purple;
    ctx.beginPath();
    ctx.arc(long / 2, wide / 2, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `italic 800 6px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('K', long / 2 - 0.2, wide / 2 + 0.3);
  }

  ctx.strokeStyle = TURF.line;
  ctx.lineCap = 'butt';
  // the white border outside the lines
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-0.7, -0.7, long + 1.4, wide + 1.4);
  // a yard line every five yards, the goal lines heavier
  for (let x = endZone; x <= long - endZone; x += 5) {
    ctx.lineWidth = x === endZone || x === long - endZone ? 0.3 : 0.16;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, wide);
    ctx.stroke();
  }
  // every other yard: a tick at each sideline and at each hash
  ctx.lineWidth = 0.13;
  ctx.beginPath();
  for (let x = endZone + 1; x < long - endZone; x++) {
    if ((x - endZone) % 5 === 0) continue;
    for (const [a, b] of [
      [0, 0.7],
      [hash - 0.35, hash + 0.35],
      [wide - hash - 0.35, wide - hash + 0.35],
      [wide - 0.7, wide],
    ]) {
      ctx.moveTo(x, a);
      ctx.lineTo(x, b);
    }
  }
  ctx.stroke();
  YARD_NUMBERS.forEach((n, i) => {
    const x = endZone + (i + 1) * 10;
    yardNumber(ctx, x, wide - FIELD.numberIn - FIELD.numberSize / 2, n, 0);
    yardNumber(ctx, x, FIELD.numberIn + FIELD.numberSize / 2, n, Math.PI);
  });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  paintGrain(ctx, width, height, { count: Math.round((width * height) / 240) });
}

const POST = { bar: 3.05, wide: 7.11, tall: 6.1, back: 1.9 }; // a high-school goal: the bar 10 ft up, 23 ft 4 in wide
// One goal: the gooseneck from behind the end line, the bar over it and the two uprights. Built for the +x end.
function goalpost() {
  const group = new THREE.Group(),
    paint = new THREE.MeshStandardMaterial({
      color: '#f4c531',
      roughness: 0.45,
      emissive: '#5a4200',
      emissiveIntensity: 0.5,
    }),
    tube = (r, len) => new THREE.CylinderGeometry(r, r, len, 10),
    add = (geometry, x, y, z, rz = 0, rx = 0) => {
      const m = new THREE.Mesh(geometry, paint);
      m.position.set(x, y, z);
      m.rotation.set(rx, 0, rz);
      m.castShadow = true;
      group.add(m);
    };
  add(tube(0.11, POST.bar - 0.6), POST.back, (POST.bar - 0.6) / 2, 0);
  add(new THREE.TorusGeometry(0.6, 0.11, 8, 10, Math.PI / 2), POST.back - 0.6, POST.bar - 0.6, 0);
  add(tube(0.11, POST.back - 0.6), (POST.back - 0.6) / 2, POST.bar, 0, Math.PI / 2);
  add(tube(0.09, POST.wide), 0, POST.bar, 0, 0, Math.PI / 2);
  for (const z of [-POST.wide / 2, POST.wide / 2])
    add(tube(0.075, POST.tall), 0, POST.bar + POST.tall / 2, z);
  // the pad round the base
  const pad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 1.8, 12),
    new THREE.MeshStandardMaterial({ color: KANGS.purple, roughness: 0.8 }),
  );
  pad.position.set(POST.back, 0.9, 0);
  group.add(pad);
  group.name = 'goalpost';
  return group;
}

/** The field with what stands on it. `quality` 'low' paints the turf at half the size. */
export function buildFootballField({ quality = 'high' } = {}) {
  const group = new THREE.Group();
  group.name = 'footballField';
  const px = quality === 'low' ? 2048 : 4096;
  let logo = null;
  const map = paintedTexture(px, Math.round((px * TOTAL.wide) / TOTAL.long), (ctx, w, h) =>
      paintFootballField(ctx, w, h, { logo }),
    ),
    turf = new THREE.Mesh(
      new THREE.PlaneGeometry(HALF.length * 2, HALF.width * 2).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : TURF.dark, roughness: 0.93 }),
    );
  turf.name = 'turf';
  turf.receiveShadow = true;
  group.add(turf);

  const endLine = (FIELD.long / 2) * YD,
    goalLine = endLine - FIELD.endZone * YD,
    sideline = (FIELD.wide / 2) * YD;
  for (const side of [-1, 1]) {
    const post = goalpost();
    post.position.x = side * endLine;
    post.scale.x = side; // the gooseneck behind its own end line
    group.add(post);
  }
  const pylon = new THREE.BoxGeometry(0.12, 0.46, 0.12),
    orange = new THREE.MeshStandardMaterial({
      color: '#ff6a1a',
      roughness: 0.6,
      emissive: '#5a1c00',
      emissiveIntensity: 0.6,
    });
  for (const x of [-endLine, -goalLine, goalLine, endLine])
    for (const z of [-sideline, sideline]) {
      const m = new THREE.Mesh(pylon, orange);
      m.name = 'pylon';
      m.position.set(x, 0.23, z);
      m.castShadow = true;
      group.add(m);
    }
  for (const side of [-1, 1]) {
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(22, 0.45, 0.5),
      new THREE.MeshStandardMaterial({ color: side < 0 ? KANGS.deep : '#3a3d4a', roughness: 0.7 }),
    );
    bench.name = 'bench';
    bench.position.set(0, 0.225, side * (sideline + 4.6));
    bench.castShadow = true;
    group.add(bench);
  }
  return {
    group,
    /** Midfield's mark, once its picture has loaded. */
    setLogo(picture) {
      logo = picture;
      map?.repaint();
    },
    repaint: () => map?.repaint(),
  };
}

/** The football: a brown spheroid with its two white stripes. `fly(dir, spin)` points it along `dir`, spiralling. */
export function buildFootball() {
  const mesh = new THREE.Group(),
    radius = 0.09,
    body = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 14, 10).scale(1, 1, 1.62),
      new THREE.MeshStandardMaterial({ color: '#8a4a22', roughness: 0.6 }),
    ),
    white = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.6 });
  body.castShadow = true;
  mesh.add(body);
  for (const z of [-0.085, 0.085]) {
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.008, 4, 14), white);
    stripe.position.z = z;
    mesh.add(stripe);
  }
  const laces = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.085), white);
  laces.position.y = radius;
  mesh.add(laces);
  mesh.name = 'ball';
  const to = new THREE.Vector3();
  return {
    mesh,
    radius,
    fly([x, y, z], spin) {
      mesh.lookAt(to.set(x, y, z).add(mesh.position));
      mesh.rotateZ(spin);
    },
  };
}
