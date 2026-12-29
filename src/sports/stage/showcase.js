// The two small scenes of a sport's stage, shown on the hubs' panels where the sport has no drawing: Gear, one player
// turning on a lit turntable in the team's kit, and the Locker room, the team in its huddle, which breaks with a hand
// in the middle. Both have a clear background (the panel's own plate shows behind them) and need only a look and a
// ball from the sport.
import * as THREE from 'three';
import { buildAthlete } from './athlete.js';
import { KANGS } from './kit.js';
import { aim, orbit } from './camera.js';
import * as P from './poses.js';
import { paintedTexture, paintGlow } from './textures.js';

const TURN_S = 14; // one turn of the turntable
const HUDDLE = { players: 8, radius: 1.12, every: 7, call: 1.6 };
const numbers = [12, 7, 24, 88, 5, 33, 9, 51, 3, 77];

// The lights of a small scene: a key from the front, a purple and a gold rim from behind, a soft sky.
function studio(scene, reach) {
  const key = new THREE.SpotLight('#fff1dd', 210, 30, 0.5, 0.6, 1.6),
    purple = new THREE.PointLight(KANGS.purple, 70, 24),
    gold = new THREE.PointLight(KANGS.gold, 45, 24);
  key.position.set(2.5, 7.5, 5);
  key.target.position.set(0, 0.9, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0006;
  key.shadow.camera.far = 20;
  purple.position.set(-reach, 2.6, -reach);
  gold.position.set(reach, 2.2, -reach);
  scene.add(new THREE.HemisphereLight('#b8b4ff', '#1a1326', 0.45), key, key.target, purple, gold);
}
// The glow behind a small scene's players: it rides with the camera, so it stays behind them as the view turns.
function backdrop(camera, color) {
  const map = paintedTexture(128, 128, (ctx, w, h) => paintGlow(ctx, w, h, color));
  if (!map) return;
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  glow.name = 'backdrop';
  glow.position.set(0, 0.4, -16);
  glow.scale.setScalar(11);
  camera.add(glow);
}
// The floor of a small scene: a dark disc with a gold ring, and the light's pool on it.
function plinth(radius) {
  const group = new THREE.Group(),
    disc = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius * 1.04, 0.12, 40),
      new THREE.MeshStandardMaterial({ color: '#15121f', roughness: 0.35, metalness: 0.5 }),
    ),
    ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.985, 0.028, 6, 56).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: KANGS.gold }),
    ),
    inner = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.62, 0.012, 6, 48).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: KANGS.purple }),
    );
  disc.position.y = -0.06;
  disc.receiveShadow = true;
  ring.position.y = 0.005;
  inner.position.y = 0.004;
  group.add(disc, ring, inner);
  const glow = paintedTexture(128, 128, (ctx, w, h) => paintGlow(ctx, w, h, '160,120,255'));
  if (glow) {
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(radius * 3.4, radius * 3.4).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        map: glow,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    pool.position.y = 0.01;
    group.add(pool);
  }
  group.name = 'plinth';
  return group;
}

/**
 * Gear: one of ours on the turntable. `look` is his kit, `pose(t)` how he stands, and `prop(rig)` puts the sport's
 * ball with him (in his hand, under his foot).
 */
export function buildGearScene({ look, pose, prop }) {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60),
    table = new THREE.Group(),
    rig = buildAthlete(look);
  scene.add(camera);
  backdrop(camera, '70,200,140');
  studio(scene, 3);
  table.add(rig.root);
  prop?.(rig, table);
  scene.add(plinth(1.05), table);
  return {
    scene,
    camera,
    stillAt: TURN_S * 0.07,
    frame({ t, width, height }) {
      rig.setPose(pose(t));
      table.rotation.y = (t / TURN_S) * Math.PI * 2;
      const tall = height > width * 1.15;
      aim(camera, {
        // a tall panel shows him head to foot; a wide one keeps him to its right, clear of the panel's words
        eye: orbit([0, 0, 0], tall ? 6.6 : 5.4, 0.25, tall ? 1.7 : 1.5),
        look: [0, 0.95, 0],
        v: tall ? 30 : 26,
        h: 24,
        width,
        height,
        focus: tall ? [0.5, 0.42] : [0.68, 0.5],
      });
    },
  };
}

/** How far the huddle's break has come at moment `t`: 0 in the huddle, up to 1 with the hands in, and back. */
export function huddleCall(t) {
  const into = (t % HUDDLE.every) - (HUDDLE.every - HUDDLE.call);
  return into <= 0 ? 0 : Math.sin((into / HUDDLE.call) * Math.PI);
}

/** The Locker room: the team in its huddle. `lookOf(i)` is each player's kit. */
export function buildHuddleScene({ lookOf }) {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  scene.add(camera);
  backdrop(camera, '245,184,46');
  studio(scene, 4);
  scene.add(plinth(2.3));
  const rigs = Array.from({ length: HUDDLE.players }, (_, i) => {
    const rig = buildAthlete(lookOf(i, numbers[i % numbers.length])),
      a = (i / HUDDLE.players) * Math.PI * 2;
    rig.root.position.set(Math.sin(a) * HUDDLE.radius, 0, Math.cos(a) * HUDDLE.radius);
    rig.root.rotation.y = a + Math.PI; // facing the middle
    scene.add(rig.root);
    return rig;
  });
  return {
    scene,
    camera,
    stillAt: 2.2,
    frame({ t, width, height }) {
      const call = huddleCall(t);
      rigs.forEach((rig, i) => rig.setPose(P.huddle(t, i * 0.71, call)));
      const tall = height > width * 1.15;
      aim(camera, {
        eye: orbit([0, 0, 0], tall ? 10.5 : 8.2, t * 0.16 + 0.5, tall ? 3.3 : 2.5),
        look: [0, 0.9, 0],
        v: tall ? 30 : 26,
        h: 34,
        width,
        height,
        focus: tall ? [0.5, 0.4] : [0.66, 0.42],
      });
    },
  };
}
