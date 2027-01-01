// The turf under the stage's athletes (src/sports/stage/ground.js): whoever a reel tips onto it lies on it. Every role
// of every trick of both sports is put where the reel puts him (src/sports/stage/reelScene.js), through the modelled
// athlete's own skin, and nothing of him is under the field; a man on his feet or in the air is left as his pose has
// him; the box figure is kept up as well; and the next pose starts clean.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildAthlete } from '../src/sports/stage/athlete.js';
import { grounding } from '../src/sports/stage/ground.js';
import { setAthleteModel } from '../src/sports/stage/model.js';
import { footballLook, soccerLook, teamPalettes } from '../src/sports/stage/kit.js';
import { withReel } from '../src/sports/stage/reelScene.js';
import { ready, rest, run } from '../src/sports/stage/poses.js';
import { placeAt, poseAt, shape } from '../src/sports/stage/reel.js';
import * as FOOTBALL from '../src/sports/football/stage/tricks.js';
import * as SOCCER from '../src/sports/soccer/stage/tricks.js';

const SPORTS = [
  { id: 'football', T: FOOTBALL, look: footballLook },
  { id: 'soccer', T: SOCCER, look: soccerLook },
];
const UNDER_M = 0.012; // how far into the turf the skin may be: the grass is deeper than this
const STEPS = 50; // moments of each trick that are looked at
const v = new THREE.Vector3();

// A tackler as a reel used to key one: a place tipped onto his face and a drawn lunge, with nothing in it about the
// turf. It is what the turf's last say (ground.js) is for, and it is kept here as the thing to be mended: the
// reels' own moves are compiled scenes now, one by one, and a man who falls in one of those is laid on the turf
// by the scene itself.
const TIPPED = (() => {
  const TURNED = Math.PI,
    [from, to, bite, beat] = [6.5, 1.9, 1.1, 0.5],
    down = { rise: 0.2, pitch: 1.4 },
    lunge = shape({
      lean: 0.5,
      head: -0.4,
      lArm: { swing: 1.5, out: 0.5, elbow: 0.3 },
      rArm: { swing: 1.5, out: 0.5, elbow: 0.3 },
      lLeg: { hip: 0.6, out: 0.2, knee: 0.7 },
      rLeg: { hip: -0.3, out: 0.2, knee: 0.5 },
    }),
    d1 = {
      role: 'd1',
      place: u =>
        placeAt(
          [
            [0, { f: from, s: 0, yaw: TURNED }],
            [beat - 0.08, { f: to, s: 0, yaw: TURNED }],
            [beat + 0.06, { f: to - 0.7, s: bite, yaw: TURNED, rise: 0.15, pitch: 0.7 }],
            [beat + 0.2, { f: to - 1.3, s: bite * 1.2, yaw: TURNED, ...down }],
            [1, { f: to - 1.3, s: bite * 1.2, yaw: TURNED, ...down }],
          ],
          u,
        ),
      pose: (u, t) =>
        poseAt(
          [
            [0, run(t * 13, 1)],
            [beat - 0.14, ready(t, 0.9)],
            [beat, lunge],
            [1, lunge],
          ],
          u,
        ),
    };
  return { key: 'tipped', seconds: 3.1, d1 };
})();

async function model(sport) {
  const bytes = fs.readFileSync(new URL(`../public/models/athletes/${sport}.glb`, import.meta.url));
  setAthleteModel(
    sport,
    await new GLTFLoader().parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    ),
  );
}
function athlete({ look }, options = {}) {
  const rig = buildAthlete(look(teamPalettes().kangs, { number: 10, skin: 1, hair: 1, ...options }));
  rig.root.rotation.order = 'YXZ'; // as the reel's
  return rig;
}
// Where the reel puts a role at `u` of a trick, before the turf has its say.
function put(rig, trick, who, u) {
  const p = { rise: 0, pitch: 0, roll: 0, ...who.place(u) };
  rig.root.position.set(0, p.rise, 0);
  rig.root.rotation.set(p.pitch, 0, p.roll);
  rig.setPose(who.pose(u, u * trick.seconds));
  return p;
}
// The lowest point of his skin (or, for the box figure, of his shapes).
function lowest(rig) {
  rig.root.updateMatrixWorld(true);
  let min = Infinity;
  rig.root.traverse(o => {
    const position = o.geometry?.getAttribute('position');
    if (!position || o.name === 'blob' || o.name === 'number') return;
    if (o.isSkinnedMesh) o.skeleton.update();
    for (let i = 0; i < position.count; i++) {
      if (o.isSkinnedMesh) o.getVertexPosition(i, v);
      else v.fromBufferAttribute(position, i);
      min = Math.min(min, v.applyMatrix4(o.matrixWorld).y);
    }
  });
  return min;
}
const rolesOf = trick => [{ role: 'hero', ...trick.hero }, ...(trick.others ?? [])];

test('nobody a reel tips onto the turf is in it: every role of every trick, on the model’s own skin', async () => {
  for (const sport of SPORTS) {
    await model(sport.id);
    const rig = athlete(sport, { keeper: true }),
      settle = grounding(rig);
    assert.equal(rig.modelled, true, `${sport.id}: the modelled athlete`);
    let deepest = 0;
    // (every move of the reel; and the tackler a reel used to key, which is what the turf's last say is still for:
    // a move that is a compiled scene lays its own fallen men on the turf)
    const shown = [
      ...sport.T.TRICK_KEYS.map(key => ({ key, trick: sport.T.trick(key) })),
      { key: TIPPED.key, trick: TIPPED, roles: [TIPPED.d1] },
    ];
    for (const { key, trick, roles = rolesOf(trick) } of shown) {
      for (const who of roles)
        for (let i = 0; i <= STEPS; i++) {
          const u = i / STEPS,
            p = put(rig, trick, who, u);
          deepest = Math.min(deepest, lowest(rig));
          settle();
          const low = lowest(rig);
          assert.ok(
            low > -UNDER_M,
            `${sport.id} ${key} ${who.role} at ${u}: ${(-low * 100).toFixed(1)} cm under the turf`,
          );
          assert.ok(
            rig.root.position.y >= p.rise,
            `${sport.id} ${key} ${who.role} at ${u}: he is never lowered`,
          );
        }
    }
    // what it is for: without it a keyed man's arm, or a keeper's leg, is a long way under
    assert.ok(
      deepest < -0.2,
      `${sport.id}: a keyed fall does tip someone into the turf (${deepest.toFixed(2)} m)`,
    );
  }
});

test('a tackler who has gone to ground lies on it: his hands on the turf, his trunk lifted clear, by turns that do not snap', async () => {
  await model('football');
  const rig = athlete(SPORTS[0]),
    settle = grounding(rig),
    trick = TIPPED,
    who = TIPPED.d1,
    hands = ['l', 'r'].map(side => rig.joints[`${side}Arm`].elbow.getObjectByName(`${side}Hand`)),
    heights = () => {
      rig.root.updateMatrixWorld(true);
      return hands.map(hand => hand.getWorldPosition(v).y);
    };
  put(rig, trick, who, 1);
  assert.ok(Math.max(...heights()) < -0.3, 'as posed, both hands are deep under the field');
  settle();
  for (const y of heights()) assert.ok(y > 0 && y < 0.12, `a hand is on the turf (${y.toFixed(3)} m)`);
  // through the whole dive no hand, foot or head jumps: the turf only ever adds a little to how fast they move
  const ends = [...hands, rig.joints.lLeg.ankle, rig.joints.rLeg.ankle, rig.joints.neck],
    frames = Math.round(trick.seconds * 60),
    fastest = grounded => {
      let worst = 0,
        last = null;
      for (let i = 0; i <= frames; i++) {
        put(rig, trick, who, i / frames);
        if (grounded) settle();
        rig.root.updateMatrixWorld(true);
        const now = ends.map(end => end.getWorldPosition(new THREE.Vector3()));
        if (last) worst = Math.max(worst, ...now.map((p, n) => p.distanceTo(last[n])));
        last = now;
      }
      return worst;
    };
  assert.ok(fastest(true) < fastest(false) + 0.05, 'no part of him snaps from one frame to the next');
});

test('a man on his feet or in the air is left as his pose has him, and the next pose starts clean', async () => {
  for (const sport of SPORTS) {
    await model(sport.id);
    const rig = athlete(sport),
      settle = grounding(rig),
      turns = () => {
        const out = [];
        rig.root.traverse(o => o.isBone && out.push(o.quaternion.toArray()));
        return out;
      };
    // in the air: nothing is under, nothing is done
    rig.root.position.set(0, 0.6, 0);
    rig.root.rotation.set(1.2, 0, 0.3);
    rig.setPose(rest());
    const flying = turns();
    settle();
    assert.equal(rig.root.position.y, 0.6);
    assert.deepEqual(turns(), flying, `${sport.id}: a man in the air is not touched`);
    // standing: he stays where he stands
    rig.root.position.set(0, 0, 0);
    rig.root.rotation.set(0, 0, 0);
    rig.setPose(rest());
    settle();
    assert.ok(
      rig.root.position.y < 0.01,
      `${sport.id}: a standing man is not lifted (${rig.root.position.y})`,
    );
    assert.ok(lowest(rig) > -UNDER_M);
    // laid on his side his limbs are turned; the next pose undoes every turn
    rig.root.rotation.set(0, 0, 1.4);
    settle();
    rig.root.rotation.set(0, 0, 0);
    rig.setPose(rest());
    for (const side of ['l', 'r']) {
      const { elbow } = rig.joints[`${side}Arm`],
        { knee, ankle } = rig.joints[`${side}Leg`];
      for (const joint of [elbow, knee, ankle])
        assert.ok(
          Math.abs(joint.rotation.y) + Math.abs(joint.rotation.z) < 1e-9,
          `${sport.id}: ${joint.name} is posed afresh`,
        );
    }
  }
});

test('the box figure is kept out of the turf as the model is', () => {
  setAthleteModel('football', null);
  const rig = athlete(SPORTS[0]),
    settle = grounding(rig),
    trick = TIPPED,
    who = TIPPED.d1;
  assert.ok(!rig.modelled, 'the box figure');
  put(rig, trick, who, 1);
  assert.ok(lowest(rig) < -0.2, 'as posed he is deep in the field');
  settle();
  assert.ok(lowest(rig) > -0.03, `the box figure lies on the turf (${lowest(rig).toFixed(3)} m)`);
});

test('the reel’s scene keeps its players on the turf: through a whole run no hand or foot is under it', async () => {
  for (const sport of SPORTS) {
    await model(sport.id);
    const scene = new THREE.Scene(),
      camera = new THREE.PerspectiveCamera();
    scene.add(camera);
    const palettes = teamPalettes(),
      reel = withReel(
        { scene, camera, stillAt: 3, setContext() {}, frame() {} },
        {
          sport: sport.id,
          keys: sport.T.TRICK_KEYS,
          trick: sport.T.trick,
          showcase: sport.T.SHOWCASE,
          finishers: sport.T.FINISHERS,
          still: sport.T.STILL,
          lookOf: (actor, _palettes, index) =>
            sport.look(palettes[actor.team === 'kangs' ? 'kangs' : 'opponent'], {
              number: actor.number,
              skin: index % 4,
              hair: index,
              keeper: actor.keeper,
            }),
          makeBall: () => ({ mesh: new THREE.Group(), radius: 0.11, fly() {} }),
          positions: ['W'],
        },
      ),
      view = {
        t: 0,
        dt: 1 / 30,
        width: 1366,
        height: 768,
        shot: { place: 'title' },
        still: false,
        low: false,
      };
    reel.setContext({ state: null });
    const group = scene.getObjectByName('reel'),
      ends = [];
    reel.frame(view);
    group.traverse(o => /Hand$|Ankle$/.test(o.name) && o.isBone && ends.push(o));
    assert.ok(
      ends.length >= 20,
      `${sport.id}: the reel's players are the model (${ends.length} hands and feet)`,
    );
    for (let i = 0; i < 1500; i++) {
      reel.frame(view);
      group.updateMatrixWorld(true);
      for (const end of ends)
        assert.ok(
          end.getWorldPosition(v).y > -0.005,
          `${sport.id} frame ${i}: ${end.name} is under the turf`,
        );
    }
  }
});
