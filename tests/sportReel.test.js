// The title reel of football's and soccer's stage (src/sports/stage/reel.js, reelScene.js, reelOverlay.js and each
// sport's stage/tricks.js): every signature move of the skill tree has a sound trick, a run prefers the moves the team
// has learned and always ends on a finish, the clock ramps round each beat, and the scene shows the reel on the title
// only, with one still frame when it is held.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  reelOrder,
  reelAt,
  warp,
  speedAt,
  shotCamera,
  trickProblems,
  footOf,
  shape,
  poseAt,
  placeAt,
  arc,
  toField,
  EDIT,
} from '../src/sports/stage/reel.js';
import { withReel, reelStar } from '../src/sports/stage/reelScene.js';
import { reelWords } from '../src/sports/stage/reelOverlay.js';
import { legReach } from '../src/sports/stage/poses.js';
import * as SOCCER from '../src/sports/soccer/stage/tricks.js';
import * as FOOTBALL from '../src/sports/football/stage/tricks.js';
import { SKILLS as SOCCER_TREE } from '../src/sports/soccer/skills.js';
import { SKILLS as FOOTBALL_TREE } from '../src/sports/football/skills.js';
import { treeNodes } from '../src/sports/skills.js';
import { setLanguage, LANGUAGES, has } from '../src/i18n/index.js';

const SPORTS = [
  { id: 'soccer', T: SOCCER, tree: SOCCER_TREE },
  { id: 'football', T: FOOTBALL, tree: FOOTBALL_TREE },
];
const flair = tree =>
  treeNodes(tree)
    .filter(n => n.flair)
    .map(n => n.key);
test.beforeEach(() => setLanguage('en', { persist: false }));

test('every signature move of each tree has a trick, and every trick is sound from its first moment to its last', () => {
  for (const { id, T, tree } of SPORTS) {
    assert.deepEqual([...T.TRICK_KEYS].sort(), flair(tree).sort(), `${id}: a trick a move`);
    for (const key of T.TRICK_KEYS) {
      const trick = T.trick(key);
      assert.equal(trick.key, key);
      assert.deepEqual(trickProblems(trick, T.BOUNDS), [], `${id} ${key}`);
      assert.ok(trick.seconds >= 2.5 && trick.seconds <= 4.5, `${key} lasts ${trick.seconds}s`);
      assert.notEqual(T.trick(key), trick, 'built fresh');
    }
    assert.equal(T.trick('nope'), null);
    for (const key of [...T.SHOWCASE, ...T.FINISHERS, T.STILL.key])
      assert.ok(T.TRICK_KEYS.includes(key), key);
    assert.ok(T.FINISHERS.includes(T.SHOWCASE.at(-1)), `${id}: the showcase ends on a finish`);
    assert.ok(T.SHOWCASE.includes(T.STILL.key), 'the still frame is of a move everyone is shown');
    // the name on the lower third is the skill's own, in every language
    for (const { code } of LANGUAGES) {
      setLanguage(code, { persist: false });
      for (const key of T.TRICK_KEYS) assert.ok(has(`${id}.skills.name.${key}`), `${code} ${key}`);
    }
    setLanguage('en', { persist: false });
  }
  // what the user asked to see in soccer's reel, and in football's
  for (const key of ['aroundworld', 'rainbow', 'roulette', 'sombrero', 'elastico', 'panenka'])
    assert.ok(SOCCER.SHOWCASE.includes(key), key);
  for (const key of ['juke', 'spin', 'hurdle', 'stiffarm', 'onehand', 'toetap'])
    assert.ok(FOOTBALL.SHOWCASE.includes(key), key);
});

test('a run shows the learned moves first, fills up from the showcase, and ends on the finish learned last', () => {
  const o = {
    all: SOCCER.TRICK_KEYS,
    showcase: SOCCER.SHOWCASE,
    finishers: SOCCER.FINISHERS,
  };
  assert.deepEqual(reelOrder(o), SOCCER.SHOWCASE, 'nothing learned: the showcase');
  assert.deepEqual(
    reelOrder({ ...o, learned: ['finishing', 'tackling'] }),
    SOCCER.SHOWCASE,
    'no move among them',
  );
  const some = reelOrder({ ...o, learned: ['stepover', 'croqueta', 'panenka', 'rabona'] });
  assert.equal(some.length, SOCCER.SHOWCASE.length);
  assert.ok(some.includes('stepover') && some.includes('croqueta'), `${some}`);
  assert.equal(some.at(-1), 'rabona', 'the finish learned last');
  assert.equal(some.filter(k => SOCCER.FINISHERS.includes(k)).length, 1, 'one finish, at the end');
  assert.equal(new Set(some).size, some.length);
  assert.equal(reelOrder({ ...o, learned: ['scorpion'] }).at(-1), 'scorpion');
  const all = reelOrder({ ...o, learned: flair(SOCCER_TREE) });
  assert.equal(all.length, SOCCER.SHOWCASE.length);
  assert.ok(all.every(k => SOCCER.TRICK_KEYS.includes(k)));
  const f = reelOrder({
    all: FOOTBALL.TRICK_KEYS,
    showcase: FOOTBALL.SHOWCASE,
    finishers: FOOTBALL.FINISHERS,
    learned: ['hailmary', 'hesitation'],
  });
  assert.ok(f.includes('hailmary') && f.includes('hesitation'));
  assert.equal(f.at(-1), 'toetap', 'football’s reel ends in the end zone');
});

test('the clock ramps round the beat: the move runs fast into it, slow on it, and never backwards', () => {
  for (const beat of [0.3, 0.5, 0.66]) {
    assert.equal(warp(0, beat), 0);
    assert.equal(warp(1, beat), 1);
    assert.ok(Math.abs(warp(beat, beat) - beat) < 1e-9, 'the beat falls where it does in the move');
    let last = -1;
    for (let i = 0; i <= 200; i++) {
      const u = warp(i / 200, beat);
      assert.ok(u >= last, 'never backwards');
      last = u;
    }
    assert.ok(speedAt(beat, beat) < 0.2, 'slow motion on the beat');
    assert.ok(speedAt(0.02, beat) > 1.3 && speedAt(0.98, beat) > 1.3, 'quick at both ends');
  }
  assert.equal(warp(0.4, 0.5, 1), 0.4, 'no ramp at 1');
});

test('the reel plays its tricks one after the other, round and round, each a cut', () => {
  const run = SOCCER.SHOWCASE.map(SOCCER.trick),
    total = run.reduce((sum, t) => sum + t.seconds, 0);
  assert.ok(total > 15 && total < 26, `a run lasts ${total}s`);
  let at = reelAt(run, 0);
  assert.deepEqual([at.index, at.n, at.r, at.u], [0, 1, 0, 0]);
  at = reelAt(run, run[0].seconds + 0.5);
  assert.deepEqual([at.index, at.n], [1, 2]);
  assert.ok(Math.abs(at.since - 0.5) < 1e-9);
  at = reelAt(run, total + 0.1);
  assert.deepEqual([at.index, at.n], [0, run.length + 1], 'round again, and still a new cut');
  assert.equal(reelAt(run, -5).n, 1);
  // every cut whips the camera in and kicks the lens, and both are over well inside the shot
  const trick = run[1],
    hero = toField(trick, [0, 0, 0]),
    cut = shotCamera(trick, { hero, since: 0, r: 0, n: 2 }),
    other = shotCamera(trick, { hero, since: 0, r: 0, n: 3 }),
    settled = shotCamera(trick, { hero, since: 1, r: 0, n: 2 });
  assert.ok(cut.v > settled.v + EDIT.punch * 0.9, 'the lens kicks on the cut');
  assert.notDeepEqual(cut.eye, settled.eye, 'the camera whips in');
  assert.notDeepEqual(cut.eye, other.eye, 'from the other side on the next cut');
  assert.deepEqual(shotCamera(trick, { hero, since: 1, r: 0, n: 3 }).eye, settled.eye);
  const tall = shotCamera(trick, { hero, since: 9, r: 0.5, tall: true }),
    wide = shotCamera(trick, { hero, since: 9, r: 0.5 });
  assert.ok(
    Math.hypot(tall.eye[0] - hero[0], tall.eye[2] - hero[2]) >
      Math.hypot(wide.eye[0] - hero[0], wide.eye[2] - hero[2]),
  );
  assert.ok(tall.look[1] > wide.look[1], 'he stands lower on a phone, under the title');
});

test('the tricks’ tools: poses and places eased between keys, a foot where the rig puts it', () => {
  const a = shape({ lean: 0.2, rLeg: { hip: 1 } }),
    b = shape({ lean: 0.6 });
  assert.equal(a.rLeg.hip, 1);
  assert.equal(a.rLeg.knee, shape().rLeg.knee, 'a limb’s patch keeps its other joints');
  assert.equal(
    poseAt(
      [
        [0.2, a],
        [0.6, b],
      ],
      0,
    ),
    a,
  );
  assert.equal(
    poseAt(
      [
        [0.2, a],
        [0.6, b],
      ],
      1,
    ),
    b,
  );
  assert.ok(
    Math.abs(
      poseAt(
        [
          [0.2, a],
          [0.6, b],
        ],
        0.4,
      ).lean - 0.4,
    ) < 1e-9,
  );
  assert.deepEqual(
    placeAt(
      [
        [0, { f: 1 }],
        [1, { f: 3, yaw: 2 }],
      ],
      0.5,
    ),
    { f: 2, s: 0, yaw: 1, rise: 0, pitch: 0, roll: 0 },
  );
  assert.deepEqual(arc([0, 0, 0], [2, 0, 4], 0.5, 3), [1, 3, 2]);
  // standing, both soles are on the ground under the hips; a lifted leg's foot is off it, in front
  const [f, y, s] = footOf(shape(), 'l');
  assert.ok(Math.abs(y) < 1e-9 && Math.abs(f) < 0.1 && s > 0.05);
  const lifted = shape({ rLeg: { hip: 1.0, knee: 0.4 } }),
    [rf, ry, rs] = footOf(lifted, 'r');
  assert.ok(rf > 0.5 && ry > 0.15 && rs < 0, `${[rf, ry, rs]}`);
  assert.ok(Math.abs(footOf(lifted, 'l')[1]) < 1e-9, 'he stands on the other');
  assert.ok(legReach(lifted.lLeg) > legReach(lifted.rLeg));
});

test('the lower third names the move and the player whose it is', () => {
  assert.equal(reelWords({ sport: 'soccer', key: 'rainbow' }).move.toUpperCase(), 'RAINBOW FLICK');
  assert.deepEqual(reelWords({ sport: 'soccer', key: 'rainbow', who: { name: 'Ada Kim', number: 7 } }), {
    move: reelWords({ sport: 'soccer', key: 'rainbow' }).move,
    who: '#7 Ada Kim',
  });
  assert.equal(reelWords({ sport: 'football', key: 'stiffarm', who: null }).who, '');
  const state = {
    players: [
      { name: 'Slow Wing', pos: 'W', ovr: 60, number: 11 },
      { name: 'Quick Wing', pos: 'W', ovr: 80, number: 7 },
      { name: 'Keeper', pos: 'GK', ovr: 99, number: 1 },
    ],
  };
  assert.deepEqual(reelStar(state, ['AM', 'W']), { name: 'Quick Wing', number: 7 });
  assert.equal(reelStar(state, ['ST']), null);
  assert.equal(reelStar(null, ['W']), null);
});

test('the scene shows the reel on the title only: there the play’s cast is hidden, the reel’s players move, and a held title is one still frame', () => {
  for (const { id, T } of SPORTS) {
    const calls = [],
      scene = new THREE.Scene(),
      camera = new THREE.PerspectiveCamera(),
      cast = new THREE.Group();
    cast.name = 'cast';
    scene.add(camera, cast);
    const base = {
        scene,
        camera,
        stillAt: 3,
        setContext: ctx => calls.push(['ctx', ctx]),
        frame: v => calls.push(['frame', v.shot.place]),
      },
      lookOf = () => ({ shoulder: 0.2, chest: 0.2, handSize: 0.05 }),
      ball = { mesh: new THREE.Group(), radius: 0.1, fly() {} },
      reel = withReel(base, {
        sport: id,
        keys: T.TRICK_KEYS,
        trick: T.trick,
        showcase: T.SHOWCASE,
        finishers: T.FINISHERS,
        still: T.STILL,
        lookOf,
        makeBall: () => ball,
        positions: ['W'],
      }),
      group = scene.getObjectByName('reel'),
      view = (place, extra = {}) => ({
        t: 0,
        dt: 0.016,
        width: 1280,
        height: 720,
        shot: { place, focus: [0.7, 0.5] },
        still: false,
        low: false,
        ...extra,
      });
    assert.equal(reel.stillAt, 3);
    assert.equal(group.visible, false);
    reel.setContext({ state: null });
    assert.equal(calls[0][0], 'ctx', 'the match scene keeps its own context');
    // off the title: the play as before
    reel.frame(view('page'));
    assert.equal(group.visible, false);
    assert.equal(cast.visible, true);
    // on the title: the reel
    reel.frame(view('title'));
    assert.equal(group.visible, true);
    assert.equal(cast.visible, false);
    const hero = scene.getObjectByName('reel-hero'),
      start = hero.position.clone(),
      eye = camera.position.clone();
    assert.ok(hero.visible && Number.isFinite(camera.position.x + camera.position.y + camera.position.z));
    for (let i = 0; i < 90; i++) reel.frame(view('title'));
    assert.ok(hero.position.distanceTo(start) > 0.05 || !camera.position.equals(eye), `${id}: it moves`);
    assert.ok(Number.isFinite(ball.mesh.position.length()));
    // every trick of a full run, frame by frame: nobody and nothing is ever nowhere
    for (let i = 0; i < 1600; i++) {
      reel.frame(view('title'));
      for (const part of group.children)
        assert.ok(
          Number.isFinite(part.position.length() + part.rotation.x + part.rotation.z),
          `${id} ${part.name}`,
        );
    }
    // held still (Reduce motion, Low graphics): the same frame every time, whatever the clock says
    reel.frame(view('title', { still: true, dt: 0, low: true }));
    const held = [camera.position.clone(), hero.position.clone(), ball.mesh.position.clone()];
    reel.frame(view('title', { still: true, dt: 0, low: true, t: 99 }));
    assert.ok(
      camera.position.equals(held[0]) && hero.position.equals(held[1]) && ball.mesh.position.equals(held[2]),
    );
    // back off the title, the play's cast returns
    reel.frame(view('strip'));
    assert.equal(group.visible, false);
    assert.equal(cast.visible, true);
    assert.deepEqual(calls.filter(c => c[0] === 'frame').at(-1), ['frame', 'strip']);
  }
});
