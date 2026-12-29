// The ground a stage scene stands in, whatever the sport: stepped stands along both sidelines (and behind the goals
// when asked) with a crowd in them, a press box over the home side, boards along the touchlines, four floodlight
// towers with their glow, a scoreboard, the night sky, and the lights that make the field bright and the shadows long.
// The sport lays its own field in the middle (football/stage/field.js, soccer/stage/pitch.js). Sizes are metres; x runs
// along the field, z across it, and the home stand is the far one (−z), the side the cameras look at.
import * as THREE from 'three';
import { KANGS } from './kit.js';
import { DISPLAY_FONT, paintedTexture, paintGlow, seeded } from './textures.js';

const ROW = { depth: 0.85, rise: 0.44, seat: 0.62 };
const WALL = 1.25; // the stand's front wall
const CONCRETE = '#343a4e';
const NEUTRAL = ['#2c3040', '#3c4258', '#59607a', '#7d2f3a', '#2f5f7d', '#8c8f9c', '#d8d8de', '#1c1e27'];
const HOME_CROWD = [
  KANGS.purple,
  KANGS.purple,
  KANGS.purple,
  KANGS.gold,
  KANGS.white,
  '#3a2466',
  ...NEUTRAL.slice(0, 3),
];

/** The stand's profile as [depth, height] corners, front wall first: the steps the rows sit on. */
export function standProfile(rows) {
  const points = [
    [0, 0],
    [0, WALL],
  ];
  for (let i = 0; i < rows; i++) {
    points.push([i * ROW.depth, WALL + (i + 1) * ROW.rise], [(i + 1) * ROW.depth, WALL + (i + 1) * ROW.rise]);
  }
  points.push([rows * ROW.depth, 0]);
  return points;
}

/** Where a stand's fans sit, in the stand's own frame (x along it, y up, z back from its front): one per seat that is
 *  taken. The same seats are taken on every visit (`seed`). */
export function standSeats({ length, rows, fill = 0.8, seed = 1 }) {
  const rnd = seeded(seed),
    perRow = Math.floor(length / ROW.seat),
    seats = [];
  for (let row = 0; row < rows; row++)
    for (let i = 0; i < perRow; i++) {
      const taken = rnd() < fill,
        tint = rnd(),
        jitter = rnd();
      if (!taken) continue;
      seats.push({
        x: (i - (perRow - 1) / 2) * ROW.seat,
        y: WALL + (row + 1) * ROW.rise,
        z: (row + 0.5) * ROW.depth,
        tint,
        tall: 0.9 + jitter * 0.25,
      });
    }
  return seats;
}

const crowdColor = (palette, tint) => palette[Math.floor(tint * palette.length) % palette.length];
// The fans of one stand as two instanced meshes (bodies and heads), coloured per fan from `palette`.
function crowd(seats, palette) {
  const body = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.44, 0.52, 0.3),
      new THREE.MeshLambertMaterial(),
      seats.length,
    ),
    head = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.115, 7, 5),
      new THREE.MeshLambertMaterial(),
      seats.length,
    ),
    m = new THREE.Matrix4(),
    skin = ['#e9c09c', '#c8946c', '#9a6642', '#6b4128'];
  body.name = 'crowdBodies';
  head.name = 'crowdHeads';
  const paint = colors => {
    const c = new THREE.Color();
    seats.forEach((s, i) => {
      body.setColorAt(i, c.set(crowdColor(colors, s.tint)));
      head.setColorAt(i, c.set(crowdColor(skin, (s.tint * 7.3) % 1)));
    });
    body.instanceColor.needsUpdate = true;
    head.instanceColor.needsUpdate = true;
  };
  seats.forEach((s, i) => {
    m.makeScale(1, s.tall, 1).setPosition(s.x, s.y + 0.26 * s.tall, s.z);
    body.setMatrixAt(i, m);
    m.makeScale(1, 1, 1).setPosition(s.x, s.y + 0.52 * s.tall + 0.1, s.z);
    head.setMatrixAt(i, m);
  });
  paint(palette);
  const group = new THREE.Group();
  group.add(body, head);
  return { group, paint };
}

// One stand: its steps as a single extruded shape, and its crowd. Built facing +z (the field is at −z of its front).
function stand({ length, rows, palette, seed, fill }) {
  const outline = new THREE.Shape(standProfile(rows).map(([d, h]) => new THREE.Vector2(d, h))),
    steps = new THREE.Mesh(
      new THREE.ExtrudeGeometry(outline, { depth: length, bevelEnabled: false })
        .translate(0, 0, -length / 2)
        .rotateY(-Math.PI / 2), // depth runs back along +z, the length along x
      new THREE.MeshStandardMaterial({ color: CONCRETE, roughness: 0.95 }),
    ),
    fans = crowd(standSeats({ length, rows, fill, seed }), palette),
    group = new THREE.Group();
  steps.name = 'standSteps';
  steps.receiveShadow = true;
  group.add(steps, fans.group);
  return { group, paint: fans.paint, depth: rows * ROW.depth, height: WALL + rows * ROW.rise };
}

/** The boards along the stand's wall: the school's name and colours, repeated. */
export function paintBoards(ctx, width, height) {
  const panels = 4,
    w = width / panels;
  for (let i = 0; i < panels; i++) {
    ctx.fillStyle = i % 2 ? KANGS.gold : KANGS.purple;
    ctx.fillRect(i * w, 0, w, height);
    ctx.fillStyle = i % 2 ? KANGS.deep : '#ffffff';
    ctx.font = `italic 800 ${Math.round(height * 0.66)}px ${DISPLAY_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(i % 2 ? 'LAKE WASHINGTON' : 'KANGS', (i + 0.5) * w, height * 0.54, w * 0.86);
  }
}

/** The scoreboard's face: both teams' names over their scores, the home side in purple. */
export function paintScoreboard(
  ctx,
  width,
  height,
  { home = 'KANGS', away = 'GUEST', score = [0, 0], accent = '#b7102e' } = {},
) {
  ctx.fillStyle = '#0a0a12';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = KANGS.purple;
  ctx.fillRect(0, 0, width, height * 0.2);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `italic 800 ${Math.round(height * 0.14)}px ${DISPLAY_FONT}`;
  ctx.fillText('LAKE WASHINGTON KANGS', width / 2, height * 0.11, width * 0.9);
  [
    [home, score[0], KANGS.purple, 0.27],
    [away, score[1], accent, 0.73],
  ].forEach(([name, points, color, at]) => {
    ctx.fillStyle = color;
    ctx.fillRect(width * (at - 0.2), height * 0.27, width * 0.4, height * 0.17);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(height * 0.12)}px ${DISPLAY_FONT}`;
    ctx.fillText(String(name).toUpperCase(), width * at, height * 0.36, width * 0.36);
    ctx.fillStyle = '#ffd27a';
    ctx.font = `800 ${Math.round(height * 0.42)}px ${DISPLAY_FONT}`;
    ctx.fillText(String(points), width * at, height * 0.72);
  });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(width / 2 - 2, height * 0.3, 4, height * 0.62);
}

const emissive = (map, intensity = 1) =>
  new THREE.MeshStandardMaterial({
    color: map ? '#000000' : '#30324a',
    emissive: '#ffffff',
    emissiveMap: map,
    emissiveIntensity: map ? intensity : 0.15,
    roughness: 0.6,
  });

// A floodlight tower: the mast, the bank of lamps turned to the field's middle, and the bloom round it.
function tower(x, z, height, glowMap) {
  const group = new THREE.Group(),
    steel = new THREE.MeshStandardMaterial({ color: '#3b3f4d', roughness: 0.7, metalness: 0.4 }),
    mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.5, height, 8), steel),
    bank = new THREE.Mesh(
      new THREE.BoxGeometry(7.5, 3.6, 0.5),
      new THREE.MeshBasicMaterial({ color: '#fff6dc' }),
    ),
    frame = new THREE.Mesh(new THREE.BoxGeometry(8.1, 4.2, 0.35), steel);
  mast.position.y = height / 2;
  bank.position.z = 0.2;
  const head = new THREE.Group();
  head.add(bank, frame);
  head.position.y = height + 1.2;
  head.rotation.order = 'YXZ';
  head.rotation.set(0.38, Math.atan2(-x, -z), 0); // turned to the field's middle and tipped down at it
  group.add(mast, head);
  if (glowMap) {
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowMap,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.85,
        fog: false,
      }),
    );
    glow.name = 'towerGlow';
    glow.scale.setScalar(34);
    glow.position.set(0, height + 1.2, 0);
    group.add(glow);
  }
  group.name = 'tower';
  group.position.set(x, 0, z);
  return group;
}

/** The night sky behind everything: near black overhead, a purple haze at the horizon. */
export function paintSky(ctx, width, height) {
  const g = ctx.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, '#05060e');
  g.addColorStop(0.55, '#11102a');
  g.addColorStop(1, '#2f2260');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
}
export const HAZE = '#1d1840';
/** How bright the floodlit field is: the sky's bounce, the main bank, the second bank and the one behind. */
export const LIGHTS = Object.freeze({
  sky: '#d3dbff',
  grass: '#2f6a37',
  hemi: 0.92,
  key: 2.7,
  fill: 1.3,
  rim: 0.9,
});

/**
 * Builds the ground round a field of `halfLength` x `halfWidth` (its playing surface and apron).
 * @returns {{ group: THREE.Group, setOpponent: (accent: string) => void, setScore: (board: object) => void,
 *   repaint: () => void, sun: THREE.DirectionalLight }}
 */
export function buildStadium({ halfLength, halfWidth, rows = 16, endStands = false, scoreboardAt = 1 }) {
  const group = new THREE.Group();
  group.name = 'stadium';
  const length = halfLength * 2 + 6;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#11181a', roughness: 1 }),
  );
  ground.position.y = -0.03;
  ground.receiveShadow = true;
  group.add(ground);

  const home = stand({ length, rows, palette: HOME_CROWD, seed: 11, fill: 0.86 }),
    away = stand({ length, rows: Math.round(rows * 0.7), palette: NEUTRAL, seed: 23, fill: 0.7 });
  home.group.rotation.y = Math.PI;
  home.group.position.z = -halfWidth;
  away.group.position.z = halfWidth;
  group.add(home.group, away.group);
  const awayStands = [away];
  if (endStands) {
    for (const side of [-1, 1]) {
      const end = stand({
        length: halfWidth * 2,
        rows: Math.round(rows * 0.6),
        palette: side < 0 ? HOME_CROWD : NEUTRAL,
        seed: 31 + side,
        fill: 0.75,
      });
      end.group.rotation.y = (side * Math.PI) / 2;
      end.group.position.x = side * (halfLength + 1.5);
      group.add(end.group);
      if (side > 0) awayStands.push(end);
    }
  }

  // the boards on the home stand's wall, and its press box
  const boardMap = paintedTexture(2048, 128, paintBoards);
  if (boardMap) {
    boardMap.wrapS = THREE.RepeatWrapping;
    boardMap.repeat.x = Math.max(1, Math.round(length / 60));
  }
  for (const side of [-1, 1]) {
    const boards = new THREE.Mesh(
      new THREE.PlaneGeometry(length, WALL - 0.15),
      new THREE.MeshStandardMaterial({
        map: boardMap,
        color: boardMap ? '#ffffff' : KANGS.purple,
        roughness: 0.7,
      }),
    );
    boards.name = 'boards';
    boards.position.set(0, WALL / 2, side * (halfWidth - 0.02));
    boards.rotation.y = side > 0 ? Math.PI : 0;
    group.add(boards);
  }
  const box = new THREE.Mesh(
      new THREE.BoxGeometry(length * 0.42, 4.2, 4.5),
      new THREE.MeshStandardMaterial({ color: '#1d2030', roughness: 0.8 }),
    ),
    windows = new THREE.Mesh(
      new THREE.PlaneGeometry(length * 0.4, 1.5),
      new THREE.MeshBasicMaterial({ color: '#ffe9b8' }),
    );
  box.position.set(0, home.height + 2.6, -halfWidth - home.depth - 1.4);
  windows.position.set(0, home.height + 2.9, -halfWidth - home.depth + 0.87);
  box.name = 'pressBox';
  group.add(box, windows);

  // the towers, at the four corners behind the stands
  const glowMap = paintedTexture(128, 128, (ctx, w, h) => paintGlow(ctx, w, h, '255,244,214'));
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      group.add(
        tower(
          sx * (halfLength * 0.96),
          sz * (halfWidth + (sz < 0 ? home.depth : away.depth) + 9),
          31,
          glowMap,
        ),
      );

  // the scoreboard, behind one end
  let board = { home: 'KANGS', away: 'GUEST', score: [0, 0], accent: '#b7102e' };
  const scoreMap = paintedTexture(1024, 512, (ctx, w, h) => paintScoreboard(ctx, w, h, board)),
    scoreboard = new THREE.Group(),
    face = new THREE.Mesh(
      new THREE.PlaneGeometry(17, 8.5),
      scoreMap
        ? new THREE.MeshBasicMaterial({ map: scoreMap })
        : new THREE.MeshBasicMaterial({ color: '#0a0a12' }),
    ),
    casing = new THREE.Mesh(
      new THREE.BoxGeometry(18, 9.5, 0.8),
      new THREE.MeshStandardMaterial({ color: '#151722', roughness: 0.7 }),
    );
  face.position.z = 0.42;
  scoreboard.add(casing, face);
  for (const x of [-6, 6]) {
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.3, 9, 8),
      new THREE.MeshStandardMaterial({ color: '#3b3f4d', roughness: 0.7 }),
    );
    post.position.set(x, -9, 0);
    scoreboard.add(post);
  }
  scoreboard.name = 'scoreboard';
  scoreboard.position.set(scoreboardAt * (halfLength + (endStands ? 20 : 14)), endStands ? 16.5 : 13.5, 0);
  scoreboard.rotation.y = (-scoreboardAt * Math.PI) / 2;
  group.add(scoreboard);

  // the lights of a floodlit night: a bright sky bounce off the grass, the main bank (it casts the shadows), a second
  // from the other corner so no side of a player is black, and one from behind the far stand that rims them
  const hemi = new THREE.HemisphereLight(LIGHTS.sky, LIGHTS.grass, LIGHTS.hemi),
    sun = new THREE.DirectionalLight('#fff6e6', LIGHTS.key),
    fill = new THREE.DirectionalLight('#d6e0ff', LIGHTS.fill),
    rim = new THREE.DirectionalLight('#e4ecff', LIGHTS.rim);
  rim.name = 'rimLight';
  rim.position.set(-12, 24, -90);
  sun.position.set(-38, 62, 40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 10, far: 160 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  fill.position.set(44, 50, -36);
  group.add(hemi, sun, sun.target, fill, rim);

  return {
    group,
    sun,
    /** The away fans wear the opponent's colour. */
    setOpponent(accent) {
      const colors = [accent, accent, '#f4f4f1', ...NEUTRAL];
      for (const s of awayStands) s.paint(colors);
    },
    /** The scoreboard's names and score. */
    setScore(next) {
      board = { ...board, ...next };
      scoreMap?.repaint();
    },
    /** Every painted surface again, once the display face has loaded. */
    repaint() {
      boardMap?.repaint();
      scoreMap?.repaint();
    },
  };
}

/** The sky as a scene's background (a plain colour without a canvas). */
export function skyBackground() {
  return paintedTexture(8, 256, paintSky) ?? new THREE.Color('#0a0a16');
}
