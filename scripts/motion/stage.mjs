// The motion page's script (scripts/motion/stage.html; the dev server only, never in the build): any registered scene
// of football's or soccer's motion (`src/sports/**/*.motion.js`) on a plain lit field with lines every metre, on the
// modelled athlete or the box figure, from cameras that stay with one athlete. Time is set by hand, so a moment is
// the same picture on every run: scripts/sport-motion-sheet.mjs and sport-motion-video.mjs drive it through
// `window.__motion` to make the frame sheets and the films.
import * as THREE from 'three';
import { buildAthlete } from '../../src/sports/stage/athlete.js';
import { buildFootball } from '../../src/sports/football/stage/field.js';
import { footballLook, soccerLook, teamPalettes } from '../../src/sports/stage/kit.js';
import { athleteModel, loadAthleteModel, setAthleteModel } from '../../src/sports/stage/model.js';
import { buildPerformer } from '../../src/sports/stage/perform.js';
import { buildSoccerBall } from '../../src/sports/soccer/stage/pitch.js';
import { plantedAt } from '../../src/sports/motion/gait.js';

const query = new URLSearchParams(location.search),
  modules = import.meta.glob('/src/sports/**/*.motion.js'),
  HIPS_LINE = 0.9, // metres: a line across the picture to read the hips' rise and fall against
  CAMERAS = {
    // each: where the lens is from the athlete it stays with, in his own frame at the scene's start (x to his
    // left, y up, z ahead), what it looks at above the turf, and how tall the picture is there (metres)
    side: { eye: [-7, 1.0, 0], look: 0.95, tall: 2.5 },
    front: { eye: [0, 1.1, 7], look: 0.95, tall: 2.5 },
    back: { eye: [0, 1.1, -7], look: 0.95, tall: 2.5 },
    quarter: { eye: [-4.6, 1.7, 4.6], look: 0.9, tall: 2.6 },
    top: { eye: [0, 9, 0.01], look: 0, tall: 4.2 },
    low: { eye: [-2.2, 0.28, 0.9], look: 0.2, tall: 0.95, onBall: true },
    wide: { eye: [-13, 3.2, 3], look: 0.9, tall: 6.5 },
  };
if (query.has('bare')) document.body.classList.add('bare');
const loaded = {};
for (const sport of ['soccer', 'football']) {
  await loadAthleteModel(sport);
  loaded[sport] = athleteModel(sport);
}

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('stage').append(renderer.domElement);
const world = new THREE.Scene();
world.background = new THREE.Color(0xd5d8e0);
world.add(new THREE.HemisphereLight(0xffffff, 0x8a8f9c, 2.1));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(-2.5, 5, 3.5);
world.add(sun);
// the ground: a pale slab whose top is the turf, lines every metre and fainter ones every quarter
const slab = new THREE.Mesh(
  new THREE.BoxGeometry(240, 0.5, 240),
  new THREE.MeshBasicMaterial({ color: 0xb9bdc8 }),
);
slab.position.y = -0.25;
const fine = new THREE.GridHelper(240, 960, 0x9a9eab, 0xa9adb9),
  coarse = new THREE.GridHelper(240, 240, 0x4b4f5c, 0x6f7380);
fine.position.y = 0.001;
coarse.position.y = 0.002;
world.add(slab, fine, coarse);
const hipsLine = new THREE.Mesh(
  new THREE.BoxGeometry(0.012, 0.012, 12),
  new THREE.MeshBasicMaterial({ color: 0xb0263c, depthTest: false, transparent: true, opacity: 0.8 }),
);
hipsLine.renderOrder = 5;
world.add(hipsLine);
const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 400);

const registry = new Map();
for (const load of Object.values(modules))
  for (const [id, make] of Object.entries((await load()).scenes ?? {})) registry.set(id, make);

const state = {
    id: null,
    scene: null,
    performer: null,
    group: null,
    rigs: [],
    t: 0,
    camera: 'side',
    figure: 'model',
  },
  pinShape = new THREE.CircleGeometry(0.06, 16).rotateX(-Math.PI / 2),
  pinLook = [0xe5484d, 0x2f7bf6].map(
    color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, depthTest: false }),
  );
const lookOf = (sport, actor, i) => {
  const team = teamPalettes('Juanita')[actor.team === 'opponent' ? 'opponent' : 'kangs'];
  return sport === 'football'
    ? footballLook(team, { number: actor.number ?? 10 + i, skin: i * 5 + 2 })
    : soccerLook(team, {
        number: actor.number ?? 10 + i,
        skin: i * 5 + 2,
        hair: i * 3 + 1,
        keeper: actor.keeper,
      });
};

function load(id, { figure = state.figure, camera: cam = state.camera, focus: who = null } = {}) {
  const make = registry.get(id);
  if (!make) return null;
  if (state.group) world.remove(state.group);
  const scene = make(),
    { perf } = scene,
    group = new THREE.Group();
  for (const sport of ['soccer', 'football']) setAthleteModel(sport, figure === 'box' ? null : loaded[sport]);
  const rigs = perf.actors.map((actor, i) => {
    const rig = buildAthlete(lookOf(perf.sport, actor, i)),
      pins = ['l', 'r'].map((side, k) => {
        const pin = new THREE.Mesh(pinShape, pinLook[k]);
        pin.renderOrder = 4;
        group.add(pin);
        return pin;
      });
    group.add(rig.root);
    return Object.assign(rig, { pins });
  });
  const ball = perf.sport === 'football' ? buildFootball() : buildSoccerBall();
  group.add(ball.mesh);
  world.add(group);
  Object.assign(state, { id, scene, group, rigs, figure, camera: cam, ball });
  state.performer = buildPerformer({ perf, rigs, ball });
  // the cameras' frame: the athlete they stay with, as he faces when the scene begins
  const first = state.performer.frame(0, 0),
    focus = Math.max(
      0,
      perf.actors.findIndex(a => a.id === (who ?? scene.focus)),
    );
  state.focus = focus;
  state.basis = scene.facing ?? first.actors[focus].yaw;
  seek(0, 0);
  return info();
}
const info = () => {
  const { perf } = state.scene;
  return {
    id: state.id,
    sport: perf.sport,
    duration: perf.duration,
    actors: perf.actors.map(a => a.id),
    focus: perf.actors[state.focus].id,
    touches: perf.touches.map(c => ({
      t: c.t,
      who: c.who,
      kind: c.kind,
      side: c.side,
      surface: c.surface,
      span: c.span ?? 0,
      id: c.id ?? null,
    })),
    marks: perf.marks,
    problems: perf.problems.map(p => `${p.who ?? ''} ${p.code ?? ''} ${p.text ?? ''}`.trim()),
    notes: state.scene.notes ?? '',
    cameras: Object.keys(CAMERAS),
  };
};

const at = new THREE.Vector3(),
  eye = new THREE.Vector3();
function aim(frame, name) {
  const view = CAMERAS[name] ?? CAMERAS.side,
    who = frame.actors[state.focus],
    sin = Math.sin(state.basis),
    cos = Math.cos(state.basis),
    [ex, ey, ez] = view.eye,
    width = renderer.domElement.width,
    height = renderer.domElement.height;
  // a close view stays with the ball while it is near him, else with him
  const near = Math.hypot(frame.ball.p[0] - who.x, frame.ball.p[2] - who.z) < 2.2;
  if (view.onBall && near) at.set(frame.ball.p[0], view.look, frame.ball.p[2]);
  else at.set(who.x, view.look, who.z);
  eye.set(at.x + cos * ex + sin * ez, ey, at.z - sin * ex + cos * ez);
  camera.position.copy(eye);
  camera.up.set(0, 1, 0);
  if (name === 'top') camera.up.set(sin, 0, cos);
  camera.lookAt(at);
  const far = eye.distanceTo(at);
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(view.tall / 2 / far));
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  hipsLine.position.set(who.x, HIPS_LINE, who.z);
  hipsLine.rotation.y = state.basis;
  hipsLine.visible = name === 'side';
}
function seek(t, dt = 0) {
  if (!state.performer) return null;
  const { perf } = state.scene,
    frame = state.performer.frame(t, dt);
  state.t = t;
  // a mark under each foot that is planted: it stays where the foot landed
  state.rigs.forEach((rig, i) => {
    ['l', 'r'].forEach((side, k) => {
      const stance = plantedAt(perf.actors[i].plan, side, frame.actors[i].t);
      rig.pins[k].visible = !!stance && !query.has('nopins');
      if (stance) rig.pins[k].position.set(stance.x, 0.004, stance.z);
    });
  });
  aim(frame, state.camera);
  renderer.render(world, camera);
  const who = frame.actors[state.focus];
  return {
    t,
    ball: [...frame.ball.p],
    heldBy: frame.ball.heldBy,
    hips: who.pose.height,
    at: [who.x, who.z],
    snapped: frame.snapped,
  };
}
function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  if (state.performer) seek(state.t, 0);
}
window.addEventListener('resize', resize);
resize();

// the bar: for looking at a scene by hand
const el = id => document.getElementById(id),
  option = (select, value) =>
    select.append(Object.assign(document.createElement('option'), { value, textContent: value }));
for (const id of [...registry.keys()].sort()) option(el('scene'), id);
for (const name of Object.keys(CAMERAS)) option(el('camera'), name);
const show = () => {
  const d = state.scene.perf.duration;
  el('time').value = state.t / d;
  el('clock').textContent = `${state.t.toFixed(3)} s of ${d.toFixed(2)}`;
};
el('scene').onchange = () => {
  load(el('scene').value);
  el('note').textContent = [state.scene.notes ?? '', ...info().problems].join('\n');
  show();
};
el('camera').onchange = () => {
  state.camera = el('camera').value;
  seek(state.t, 0);
};
el('figure').onchange = () => load(state.id, { figure: el('figure').value });
el('time').oninput = () => {
  seek(el('time').value * state.scene.perf.duration, 0);
  show();
};
let last = 0;
function tick(now) {
  requestAnimationFrame(tick);
  if (!el('play').checked || !state.performer) return void (last = now);
  const dt = Math.min(0.05, (now - last) / 1000) * Number(el('speed').value),
    d = state.scene.perf.duration;
  last = now;
  seek((state.t + dt) % d, dt);
  show();
}
requestAnimationFrame(tick);
const wanted = query.get('scene') ?? [...registry.keys()].sort()[0];
if (wanted && registry.has(wanted)) {
  el('scene').value = wanted;
  if (query.get('camera')) state.camera = query.get('camera');
  if (query.get('figure')) state.figure = query.get('figure');
  load(wanted);
  el('camera').value = state.camera;
  el('figure').value = state.figure;
  show();
}

// One whole stride of the athlete the cameras stay with, from the middle of the scene: [from, to] in seconds, a
// landing of his left foot to the next (null when he takes no two strides).
function stride() {
  const { perf } = state.scene,
    steps = perf.actors[state.focus].plan.feet.l.filter(s => !s.rest && s.t0 > 0),
    i = Math.max(
      0,
      steps.findIndex(s => s.t0 >= perf.duration * 0.4),
    );
  return steps[i + 1]
    ? [steps[i].t0, steps[i + 1].t0]
    : steps.length > 1
      ? [steps.at(-2).t0, steps.at(-1).t0]
      : null;
}

window.__motion = {
  ready: true,
  stride,
  scenes: () => [...registry.keys()].sort(),
  load,
  info,
  seek,
  camera(name) {
    state.camera = name;
    return seek(state.t, 0);
  },
  cameras: Object.keys(CAMERAS),
};
