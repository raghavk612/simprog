// The dev viewer's script (scripts/mocap/viewer.html): every mocap clip on the stage athlete, beside the capture's own
// skeleton, to look at. scripts/mocap/sheets.mjs drives it through window.__mocap to make frame sheets and videos.
import * as THREE from 'three';
import { buildAthlete } from '../../src/sports/stage/athlete.js';
import { footballLook, soccerLook, teamPalettes } from '../../src/sports/stage/kit.js';
import { loadAthleteModel } from '../../src/sports/stage/model.js';
import { CLIPS } from '../../src/sports/stage/mocap/clips.js';
import {
  clipInfo,
  clipNames,
  installClips,
  sampleClip,
  sampleCycle,
} from '../../src/sports/stage/mocap/sample.js';
import { placeRig } from '../../src/sports/stage/mocap/rig.js';
import { clearance, jointsOf } from '../../src/sports/stage/mocap/skeleton.js';

const query = new URLSearchParams(location.search),
  sport = query.get('sport') === 'football' ? 'football' : 'soccer',
  SOURCE_URL = '/ui-shots/mocap/source/', // assets-src/mocap/build_clips.py --debug writes the capture's skeleton here
  LEFT = 0xe5484d,
  RIGHT = 0x2f7bf6,
  MID = 0x1c1c1c,
  HALF_HEIGHT = 1.25, // metres a view shows above and below its middle
  MIDDLE = 0.98,
  BONES = [
    [MID, ['hips', 'upperBack', 'thorax', 'neck', 'neck1', 'head', 'headTop']],
    [LEFT, ['hips', 'lHip', 'lKnee', 'lAnkle', 'lToe', 'lToeTip']],
    [RIGHT, ['hips', 'rHip', 'rKnee', 'rAnkle', 'rToe', 'rToeTip']],
    [LEFT, ['thorax', 'lShoulder', 'lElbow', 'lWrist', 'lFingerTip']],
    [RIGHT, ['thorax', 'rShoulder', 'rElbow', 'rWrist', 'rFingerTip']],
  ];

installClips(CLIPS);
if (query.get('figure') !== 'box') await loadAthleteModel(sport);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('stage').append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd5d8e0);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f9c, 2.1));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(-2.5, 5, 3.5);
scene.add(sun);
// the ground: a pale slab whose top is y = 0, lines every metre and fainter ones every quarter
const slab = new THREE.Mesh(
  new THREE.BoxGeometry(60, 0.5, 60),
  new THREE.MeshBasicMaterial({ color: 0xb9bdc8 }),
);
slab.position.y = -0.25;
const fine = new THREE.GridHelper(60, 240, 0x9a9eab, 0xa9adb9),
  coarse = new THREE.GridHelper(60, 60, 0x4b4f5c, 0x6f7380);
fine.position.y = 0.001;
coarse.position.y = 0.002;
scene.add(slab, fine, coarse);

const team = teamPalettes('Juanita').kangs,
  look = sport === 'football' ? footballLook(team, { number: 12 }) : soccerLook(team, { number: 9, hair: 1 }),
  rig = buildAthlete(look);
scene.add(rig.root);
// a red dot on his left hand and foot and a blue one on his right, so a swapped side shows
const dot = colour =>
  new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshBasicMaterial({ color: colour }));
for (const [side, colour] of [
  ['l', LEFT],
  ['r', RIGHT],
]) {
  const hand = dot(colour),
    foot = dot(colour);
  hand.position.set(0, -0.36, 0);
  foot.position.set(0, -0.04, 0.2);
  rig.joints[`${side}Arm`].elbow.add(hand);
  rig.joints[`${side}Leg`].ankle.add(foot);
}

// the capture's skeleton as lines, drawn over everything
const sourceLines = BONES.map(([colour, chain]) => {
  const line = new THREE.Line(
    new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(chain.length * 3), 3),
    ),
    new THREE.LineBasicMaterial({ color: colour, depthTest: false, transparent: true }),
  );
  line.renderOrder = 10;
  line.frustumCulled = false;
  scene.add(line);
  return { line, chain };
});
const sources = new Map();
async function sourceOf(name) {
  if (!sources.has(name)) {
    const data = await fetch(`${SOURCE_URL}${name}.json`)
      .then(r => (r.ok ? r.json() : null))
      .catch(() => null);
    sources.set(name, data && { ...data, index: Object.fromEntries(data.joints.map((j, i) => [j, i])) });
  }
  return sources.get(name);
}

const state = {
  clip: query.get('clip') ?? clipNames()[0],
  t: 0,
  playing: true,
  speed: 1,
  mirror: false,
  travel: true,
  source: true,
  plain: false,
  view: 'both',
};
const cameras = {
  side: new THREE.OrthographicCamera(),
  front: new THREE.OrthographicCamera(),
  quarter: new THREE.OrthographicCamera(),
  top: new THREE.OrthographicCamera(),
};
const EYE = { side: [-8, 0, 0], front: [0, 0, 8], quarter: [-5.5, 2.2, 5.5], top: [0, 9, 0.001] };

// Where the athlete is at the state's moment: his pose, and how far his anchor has run (a cycle, travelling).
function moment() {
  const info = clipInfo(state.clip),
    options = { mirror: state.mirror },
    phase = state.t / info.duration,
    pose = info.loop ? sampleCycle(state.clip, phase, options) : sampleClip(state.clip, state.t, options),
    run = info.loop && state.travel ? (info.back ? -1 : 1) * info.stride * phase : 0;
  return { info, pose, run, phase };
}
function place() {
  const { info, pose, run, phase } = moment();
  if (state.plain) {
    rig.root.position.set(0, 0, run);
    rig.root.rotation.y = 0;
    rig.setPose(pose);
  } else placeRig(rig, pose, { x: 0, z: run, facing: 0 });
  const data = state.source && !state.mirror ? sources.get(state.clip) : null;
  for (const { line, chain } of sourceLines) {
    line.visible = !!data;
    if (!data) continue;
    const at = info.loop
        ? ((((phase + data.zero) % 1) + 1) % 1) * data.frames.length
        : Math.min(data.frames.length - 1, state.t * data.fps),
      a = data.frames[Math.floor(at) % data.frames.length],
      b = data.frames[Math.min(Math.floor(at) + 1, data.frames.length - 1)] ?? a,
      k = info.loop ? 0 : at - Math.floor(at),
      positions = line.geometry.attributes.position;
    chain.forEach((joint, i) => {
      const p = a[data.index[joint]],
        q = b[data.index[joint]];
      positions.setXYZ(i, p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k + run);
    });
    positions.needsUpdate = true;
  }
  return { pose, run };
}
function aim(name, aspect, centre) {
  const camera = cameras[name],
    [x, y, z] = EYE[name];
  camera.left = -HALF_HEIGHT * aspect;
  camera.right = HALF_HEIGHT * aspect;
  camera.top = HALF_HEIGHT;
  camera.bottom = -HALF_HEIGHT;
  camera.near = 0.1;
  camera.far = 40;
  camera.position.set(centre[0] + x, MIDDLE + y, centre[2] + z);
  camera.lookAt(centre[0], MIDDLE, centre[2]);
  camera.updateProjectionMatrix();
  return camera;
}
// Draws the state's moment into the rectangle [x, y, w, h] of the canvas (pixels from its top left).
function draw(view, [x, y, w, h], total) {
  const { pose, run } = place(),
    centre = [pose.moveX ?? 0, 0, (pose.moveZ ?? 0) + run];
  renderer.setViewport(x, total - y - h, w, h);
  renderer.setScissor(x, total - y - h, w, h);
  renderer.setScissorTest(true);
  renderer.render(scene, aim(view, w / h, centre));
}
function frame() {
  const w = innerWidth,
    h = innerHeight;
  if (renderer.domElement.width !== w || renderer.domElement.height !== h) renderer.setSize(w, h);
  if (state.view === 'both') {
    draw('side', [0, 0, w / 2, h], h);
    draw('front', [w / 2, 0, w / 2, h], h);
  } else draw(state.view, [0, 0, w, h], h);
}

/* ---- the page's controls ---- */
const $ = id => document.getElementById(id),
  note = $('note');
for (const name of clipNames()) $('clip').append(new Option(name, name));
$('clip').value = state.clip;
function describe() {
  const { info, pose } = moment(),
    low = clearance(pose, { shoulderX: look.shoulder }),
    travel = info.loop
      ? `stride ${info.stride.toFixed(2)} m at ${info.speed.toFixed(2)} m/s${info.back ? ', backwards' : ''}`
      : `ends ${info.travel.x.toFixed(2)} m left, ${info.travel.z.toFixed(2)} m ahead, turned ${info.travel.turn.toFixed(2)}`;
  note.textContent =
    `${info.name}: ${info.about} (CMU ${info.source.trial}, frames ${info.source.from}-${info.source.to})\n` +
    `${state.t.toFixed(2)} / ${info.duration.toFixed(2)} s   ${travel}   lowest point ${(low * 100).toFixed(1)} cm`;
}
$('clip').onchange = async e => {
  state.clip = e.target.value;
  state.t = 0;
  await sourceOf(state.clip);
};
$('view').onchange = e => (state.view = e.target.value);
$('speed').onchange = e => (state.speed = Number(e.target.value));
$('mirror').onchange = e => (state.mirror = e.target.checked);
$('travel').onchange = e => (state.travel = e.target.checked);
$('source').onchange = e => (state.source = e.target.checked);
$('plain').onchange = e => (state.plain = e.target.checked);
$('play').onclick = () => {
  state.playing = !state.playing;
  $('play').textContent = state.playing ? 'Pause' : 'Play';
};
$('time').oninput = e => {
  state.t = Number(e.target.value) * clipInfo(state.clip).duration;
  state.playing = false;
  $('play').textContent = 'Play';
};
await sourceOf(state.clip);
let last = performance.now(),
  drawn = 0, // frames the loop has drawn, for sheets.mjs to tell a film from a blank
  driven = false; // scripts/mocap/sheets.mjs has taken the clock
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (driven) return;
  drawn += 1;
  const info = clipInfo(state.clip);
  if (state.playing) {
    state.t += dt * state.speed;
    // a one-shot holds its end for a moment, then starts again
    if (state.t > info.duration + (info.loop ? 0 : 0.6)) state.t = info.loop ? state.t - info.duration : 0;
    $('time').value = Math.min(1, state.t / info.duration);
  }
  frame();
  describe();
});

/* ---- for scripts/mocap/sheets.mjs ---- */
const TILE = [250, 300];
/** A frame sheet of a clip as a PNG data URL: `count` moments, each from the side (top) and the front (below). */
async function sheet(name, { count, cols = 8, mirror = false, source = true, plain = false } = {}) {
  driven = true;
  Object.assign(state, { clip: name, mirror, source, plain, travel: true });
  await sourceOf(name);
  const info = clipInfo(name),
    n = count ?? (info.loop ? 8 : Math.min(32, Math.max(8, Math.round(info.duration / 0.12)))),
    rows = Math.ceil(n / cols),
    [tw, th] = TILE,
    head = 26,
    canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d');
  canvas.width = cols * tw;
  canvas.height = head + rows * (th * 2 + 18);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#111';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText(
    `${name}${mirror ? ' (mirrored)' : ''}${plain ? ' (setPose only)' : ''}: ${info.about}. CMU ${info.source.trial}, ${info.duration.toFixed(2)} s` +
      (info.loop ? `, stride ${info.stride.toFixed(2)} m` : ''),
    6,
    18,
  );
  renderer.setSize(tw, th);
  ctx.font = '12px system-ui, sans-serif';
  for (let i = 0; i < n; i++) {
    state.t = info.loop ? (i / n) * info.duration : (i / (n - 1)) * info.duration;
    const x = (i % cols) * tw,
      y = head + Math.floor(i / cols) * (th * 2 + 18);
    for (const [k, view] of ['side', 'front'].entries()) {
      draw(view, [0, 0, tw, th], th);
      ctx.drawImage(renderer.domElement, x, y + k * th);
    }
    ctx.fillStyle = '#333';
    ctx.fillText(`${state.t.toFixed(2)} s`, x + 6, y + th * 2 + 13);
  }
  driven = false;
  return canvas.toDataURL('image/png');
}
/** Plays a clip from its start (a cycle twice round) for a recording; resolves when it has ended. */
function play(name, { mirror = false, speed = 1, view = 'both', source = true } = {}) {
  const info = clipInfo(name),
    length = info.loop ? info.duration * 4 : info.duration + 0.5;
  Object.assign(state, {
    clip: name,
    mirror,
    speed,
    view,
    source,
    plain: false,
    travel: true,
    t: 0,
    playing: true,
  });
  $('clip').value = name;
  return sourceOf(name).then(() => {
    state.t = 0;
    return new Promise(resolve => setTimeout(resolve, (length / speed) * 1000));
  });
}
/** Numbers of a clip at `steps` moments: the lowest point, and where the feet and hands are. */
function probe(name, steps = 20) {
  const info = clipInfo(name);
  return Array.from({ length: steps }, (_, i) => {
    const t = (i / steps) * info.duration,
      pose = info.loop ? sampleCycle(name, t / info.duration) : sampleClip(name, t),
      joints = jointsOf(pose);
    return {
      t,
      low: clearance(pose),
      lToe: joints.lToe,
      rToe: joints.rToe,
      lHand: joints.lHand,
      rHand: joints.rHand,
    };
  });
}
/** Whether the loop is drawing: how many frames so far, and whether the graphics context was lost. */
const health = () => ({ drawn, lost: renderer.getContext().isContextLost() });
window.__mocap = {
  names: clipNames(),
  info: clipInfo,
  sheet,
  play,
  probe,
  health,
  state,
  modelled: !!rig.modelled,
};
