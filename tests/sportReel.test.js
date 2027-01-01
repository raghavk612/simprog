// The title reel of football's and soccer's stage (src/sports/stage/reel.js, reelScene.js, reelOverlay.js and each
// sport's stage/tricks.js): every signature move of the skill tree has a sound trick, a run prefers the moves the team
// has learned and always ends on a finish, the clock ramps round each beat, and the scene shows the reel on the title
// only, with one still frame when it is held. Also where the reel stands him in a laptop's window and a phone's, that
// no defender stands in front of him on the beat, that a ball played with a foot or a hand is where the modelled
// athlete has that foot or hand, and that soccer's finishes go into the goal's net and bounce there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  reelOrder,
  reelAt,
  warp,
  speedAt,
  shotCamera,
  inPicture,
  trickProblems,
  footOf,
  handOf,
  fromPlayer,
  facingOf,
  FOOT,
  FRAME,
  ARM,
  shape,
  poseAt,
  placeAt,
  arc,
  toField,
  EDIT,
} from '../src/sports/stage/reel.js';
import { analyse, newFrame, sampleScene } from '../src/sports/motion/index.js';
import { withReel, reelStar } from '../src/sports/stage/reelScene.js';
import { reelWords } from '../src/sports/stage/reelOverlay.js';
import { legReach } from '../src/sports/stage/poses.js';
import { fitFov } from '../src/sports/stage/camera.js';
import { buildAthlete } from '../src/sports/stage/athlete.js';
import { setAthleteModel } from '../src/sports/stage/model.js';
import { footballLook, soccerLook, teamPalettes } from '../src/sports/stage/kit.js';
import { GOAL, BALL_RADIUS } from '../src/sports/soccer/goalNet.js';
import { PITCH } from '../src/sports/soccer/stage/pitch.js';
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
  assert.ok(tall.focus[1] < wide.focus[1] + 1 && tall.focus.every(Number.isFinite));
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
  assert.ok(Math.abs(y) < 1e-3 && Math.abs(f) < 0.1 && s > 0.05);
  const lifted = shape({ rLeg: { hip: 1.0, knee: 0.4 } }),
    [rf, ry, rs] = footOf(lifted, 'r');
  assert.ok(rf > 0.5 && ry > 0.15 && rs < 0, `${[rf, ry, rs]}`);
  assert.ok(Math.abs(footOf(lifted, 'l')[1]) < 1e-3, 'he stands on the other');
  // the parts of a foot: the toe ahead of the heel, the laces over the sole; a player placed, lifted and tipped
  assert.ok(footOf(shape(), 'r', 'toe')[0] > footOf(shape(), 'r', 'heel')[0] + 0.2);
  assert.ok(footOf(shape(), 'r', 'laces')[1] > footOf(shape(), 'r', 'sole')[1]);
  assert.deepEqual(fromPlayer({ f: 2, s: 1, yaw: 0 }, [0.5, 0.3, 0.1]), [2.5, 0.3, 1.1]);
  const flat = fromPlayer({ f: 0, s: 0, yaw: 0, rise: 0.4, pitch: Math.PI / 2 }, [0, 1, 0]);
  assert.ok(
    Math.abs(flat[0] - 1) < 1e-9 && Math.abs(flat[1] - 0.4) < 1e-9,
    'tipped forward, his head is ahead',
  );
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
      dented = [],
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
        dent: dents => dented.push(dents),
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
    // the field is told what the ball does to it every frame: nothing, until a finish is in soccer's net
    assert.ok(dented.length > 1600);
    assert.equal(
      dented.some(d => d?.back?.depth > 0.01),
      id === 'soccer',
      `${id}: a finish pushes the net out`,
    );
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

/* ---- Where he stands in the picture ---- */

// The windows the title is looked at in: a laptop's, and a phone's held upright. `head` is how far down the window
// the title's words end over the picture (a phone's "Championship"), `left` how far across its plates reach (a laptop's
// menu), `plate` the top of the move's name in its corner and of the bar under it.
const WINDOWS = [
  { name: 'laptop', size: [1366, 768], tall: false, head: 0.03, left: 0.5, plate: 0.68 },
  { name: 'phone', size: [390, 844], tall: true, head: 0.245, left: 0, plate: 0.52 },
];
const MAN = 1.85;
const everyTrick = () =>
  SPORTS.flatMap(({ id, T }) => T.TRICK_KEYS.map(key => ({ id, trick: T.trick(key) })));
const settled = (trick, u, window) => {
  const p = trick.hero.place(u),
    hero = toField(trick, [p.f, 0, p.s]),
    aspect = window.size[0] / window.size[1];
  return { p, hero, aspect, camera: shotCamera(trick, { hero, since: 9, r: u, tall: window.tall, aspect }) };
};

test('the reel stands him clear of the title: right of a laptop’s plates and over its corner, under a phone’s words', () => {
  for (const window of WINDOWS)
    for (const { id, trick } of everyTrick())
      for (let i = 0; i <= 50; i++) {
        const u = i / 50,
          { p, hero, aspect, camera } = settled(trick, u, window),
          where = `${id} ${trick.key} at ${u} on a ${window.name}`,
          frame = window.tall ? FRAME.tall : FRAME.wide,
          [fx, fy, depth] = inPicture(camera, hero, aspect),
          [, hy] = inPicture(camera, [hero[0], MAN, hero[2]], aspect);
        assert.ok(depth > 2, where);
        // the spot he stands on is on its mark, whatever the shot
        assert.ok(Math.abs(fx - (trick.shot.lead ? frame.lead : frame.feet[0])) < 1e-6, where);
        assert.ok(Math.abs(fy - frame.feet[1]) < 1e-6, where);
        assert.ok(fx > window.left + 0.05 && fx < 0.9, `${where}: across at ${fx}`);
        assert.ok(fy < window.plate, `${where}: his feet at ${fy} are over the move’s name`);
        // standing, his head is under the title's words (a leap goes up through them, as a leap should)
        if (!p.rise && !p.pitch) assert.ok(hy > window.head, `${where}: his head at ${hy}`);
        assert.ok(fy - hy <= frame.most + 0.02, `${where}: he fills ${fy - hy} of the window`);
        // a catch over his head is in a laptop's window: the hand that makes it, at the top of his leap
        if (trick.shot.reach && !window.tall) {
          const [, top] = inPicture(camera, [hero[0], trick.shot.reach, hero[2]], aspect),
            hand = fromPlayer(p, handOf(trick.hero.pose(u, 0), 'r'))[1];
          assert.ok(
            top > 0.02 && hand < trick.shot.reach,
            `${where}: his hand at ${hand} m is out of the window`,
          );
        }
      }
  // and a window of another shape keeps him on the same mark
  const { trick } = everyTrick()[1],
    hero = toField(trick, [0, 0, 0]),
    square = shotCamera(trick, { hero, since: 9, r: 0.5, aspect: 1 });
  assert.ok(Math.abs(inPicture(square, hero, 1)[0] - FRAME.wide.feet[0]) < 1e-6);
});

// The moves that go over a man or between two: there he is in front of him in the picture, which is the move.
const THROUGH = { hurdle: 'over the tackler', croqueta: 'between two' };
const CLEAR_M = 0.7; // how far apart two players' middles are across the picture when neither covers the other

test('on the beat no defender stands in front of him or behind him: the two are apart across the picture', () => {
  for (const window of WINDOWS)
    for (const { id, trick } of everyTrick()) {
      if (THROUGH[trick.key]) continue;
      for (const other of (trick.others ?? []).filter(o => ['d1', 'd2'].includes(o.role)))
        for (let i = -5; i <= 5; i++) {
          const u = trick.beat + i / 100,
            { hero, aspect, camera } = settled(trick, u, window),
            o = other.place(u),
            [ax, , depth] = inPicture(camera, [hero[0], 1, hero[2]], aspect),
            [bx] = inPicture(camera, [...toField(trick, [o.f, 1, o.s])], aspect),
            metres =
              Math.abs(ax - bx) *
              2 *
              depth *
              aspect *
              Math.tan((fitFov(aspect, camera.v, camera.h) * Math.PI) / 360);
          assert.ok(
            metres >= CLEAR_M,
            `${id} ${trick.key} on a ${window.name}: ${other.role} is ${metres.toFixed(2)} m from him at ${u.toFixed(2)}`,
          );
        }
    }
});

/* ---- The ball where the modelled athlete's foot or hand is ---- */

const parse = async sport => {
  const bytes = fs.readFileSync(new URL(`../public/models/athletes/${sport}.glb`, import.meta.url));
  return new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
};
// A sport's athlete as the stage builds him once its model has loaded, and a way to stand him as the reel's scene
// does (reelScene.js place) and ask where a joint's point is on the field.
async function modelled(sport) {
  setAthleteModel(sport, await parse(sport));
  const look = sport === 'soccer' ? soccerLook : footballLook,
    rig = buildAthlete(look(teamPalettes().kangs, { number: 10, skin: 1, hair: 1 }));
  assert.equal(rig.modelled, true, `${sport}: the modelled athlete`);
  rig.root.rotation.order = 'YXZ';
  return {
    rig,
    stand(trick, u) {
      const p = { rise: 0, pitch: 0, roll: 0, ...trick.hero.place(u) },
        [x, , z] = toField(trick, [p.f, 0, p.s]);
      rig.root.position.set(x, p.rise, z);
      rig.root.rotation.set(p.pitch, facingOf(trick, p.yaw), p.roll);
      rig.setPose(trick.hero.pose(u, 0));
      rig.root.updateMatrixWorld(true);
      return p;
    },
  };
}
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Each soccer move's touches: the moment, the foot and the part of it the ball is played with.
const TOUCHES = {
  aroundworld: [
    [0.055, 'r', 'laces'],
    [0.165, 'r', 'laces'],
    [0.275, 'r', 'laces'],
    [0.82, 'r', 'laces'],
  ],
  rainbow: [
    [0.42, 'l', 'heel'],
    [0.5, 'r', 'heel'],
  ],
  elastico: [
    [0.46, 'r', 'toe'],
    [0.54, 'r', 'toe'],
  ],
  croqueta: [
    [0.44, 'r', 'toe'],
    [0.54, 'l', 'toe'],
  ],
  panenka: [[0.48, 'r', 'toe']],
  rabona: [[0.5, 'r', 'toe']],
  scorpion: [
    [0.5, 'l', 'heel'],
    [0.5, 'r', 'heel'],
  ],
};
const TOUCH_M = BALL_RADIUS + 0.07; // the ball's middle from the part of the boot that plays it

test('soccer: at every touch the ball is on the foot that plays it, where the modelled athlete has that foot', async () => {
  const { rig, stand } = await modelled('soccer');
  // (a move that is a compiled scene is held to far more than this, at every moment of every touch: below)
  assert.deepEqual(
    Object.keys(TOUCHES).sort(),
    SOCCER.TRICK_KEYS.filter(key => key !== 'stepover' && !SOCCER.trick(key).perf).sort(),
    'every drawn move but the step-over, whose feet go round a ball they never touch',
  );
  for (const [key, touches] of Object.entries(TOUCHES)) {
    const trick = SOCCER.trick(key);
    for (const [u, side, part] of touches) {
      const p = stand(trick, u),
        [forward, up, left] = FOOT[part],
        // the part on the model's own ankle joint (its frame: x left, y up, z forward)
        onModel = rig.joints[`${side}Leg`].ankle.localToWorld(new THREE.Vector3(left, up, forward)).toArray(),
        worked = toField(trick, fromPlayer(p, footOf(trick.hero.pose(u, 0), side, part))),
        ball = toField(trick, trick.ball(u, { hero: p }));
      assert.ok(
        apart(onModel, worked) < 1e-6,
        `${key} at ${u}: footOf is ${apart(onModel, worked)} m off the model`,
      );
      assert.ok(
        apart(onModel, ball) <= TOUCH_M,
        `${key} at ${u}: the ball is ${apart(onModel, ball).toFixed(2)} m from his ${side} ${part}`,
      );
      assert.ok(apart(onModel, ball) >= BALL_RADIUS - 0.03, `${key} at ${u}: the ball is inside his boot`);
    }
  }
  // the step-over's ball is never under a boot
  const over = SOCCER.trick('stepover');
  for (let i = 16; i <= 58; i++) {
    const u = i / 100,
      p = stand(over, u),
      ball = toField(over, over.ball(u, { hero: p }));
    for (const side of ['l', 'r'])
      assert.ok(
        apart(
          rig.joints[`${side}Leg`].ankle.localToWorld(new THREE.Vector3(0, -0.04, 0.05)).toArray(),
          ball,
        ) > BALL_RADIUS,
        `stepover at ${u}: his ${side} foot is in the ball`,
      );
  }
});

/* ---- The moves that are compiled scenes ---- */

// The reel's moves are being rewritten as scenes of the motion core (src/sports/motion), each in its turn: these are.
const COMPILED = {
  soccer: ['roulette', 'sombrero'],
  football: ['juke', 'spin', 'hurdle', 'stiffarm', 'hesitation', 'onehand'],
};

test('a move that is a compiled scene holds everything the checker measures, and the reel plays that same scene', () => {
  for (const { id, T } of SPORTS) {
    assert.deepEqual(
      T.TRICK_KEYS.filter(key => T.trick(key).perf),
      COMPILED[id],
      `${id}: the moves that are compiled scenes`,
    );
    for (const key of COMPILED[id]) {
      const trick = T.trick(key),
        { perf } = trick,
        { problems } = analyse(perf, { hz: 240 });
      // every code, 240 times a second: touches on the ball, feet that stay put, nobody under the turf, limbs no
      // faster than limbs are, a ball that only changes its way when touched, and the move's own rules
      assert.deepEqual(
        problems.map(p => `${p.code} ${p.who} @${p.t}: ${p.text}`),
        [],
        `${id} ${key}`,
      );
      assert.ok(perf.rules.length >= 4, `${key} says what makes it that move`);
      assert.equal(
        T.trick(key).perf,
        perf,
        `${key}: compiled once, the same scene every time it is asked for`,
      );
      // its players are the reel's own roles, its hero among them
      assert.ok(perf.byId.has('hero'), `${key} has a hero`);
      for (const actor of perf.actors)
        assert.ok(['hero', 'mate', 'd1', 'd2', 'keeper'].includes(actor.id), `${key}: ${actor.id} is a role`);
      // what the reel's camera and its tests read is the scene itself, at the same moment
      const frame = newFrame(perf);
      for (const u of [0, 0.21, 0.5, 0.83, 1]) {
        const fa = sampleScene(perf, u * perf.duration, 0, frame).actors[perf.byId.get('hero').index],
          place = trick.hero.place(u),
          ball = trick.ball(u);
        assert.ok(
          Math.abs(place.f - fa.z) < 1e-9 && Math.abs(place.s - fa.x) < 1e-9,
          `${key} at ${u}: his place`,
        );
        assert.ok(Math.abs(place.yaw - fa.yaw) < 1e-9 && !place.rise && !place.pitch && !place.roll);
        assert.deepEqual(
          ball,
          [frame.ball.p[2], frame.ball.p[1], frame.ball.p[0]],
          `${key} at ${u}: the ball`,
        );
      }
      // the shot slows on a moment the scene names
      assert.ok(
        Math.abs(trick.beat - perf.marks.beat / perf.duration) < 1e-9,
        `${key}: its beat is the scene's`,
      );
    }
  }
});

// Football's passes: the moment the ball comes to (or leaves) his right hand.
const HANDS = { toetap: 0.52, hailmary: 0.44 };

test('football: a pass comes down on the hand that catches it and leaves the hand that throws it, on the model', async () => {
  const { rig, stand } = await modelled('football');
  for (const [key, u] of Object.entries(HANDS)) {
    const trick = FOOTBALL.trick(key),
      p = stand(trick, u),
      palm = rig.joints.rArm.elbow.getObjectByName('rHand').getWorldPosition(new THREE.Vector3()).toArray(),
      worked = toField(trick, fromPlayer(p, handOf(trick.hero.pose(u, 0), 'r', ARM.shoulder))),
      // the pass an instant before it is caught, or as it is let go
      flying = [u - 1e-4, u + 1e-4].map(v => trick.ball(v, { hero: p })).find(b => !b.held);
    assert.ok(apart(palm, worked) < 1e-6, `${key}: handOf is ${apart(palm, worked)} m off the model`);
    assert.ok(
      apart(palm, toField(trick, flying)) < 0.08,
      `${key}: the ball is ${apart(palm, toField(trick, flying)).toFixed(2)} m from his hand`,
    );
  }
});

/* ---- Soccer's finishes and the goal's net ---- */

test('soccer’s finishes cross the line inside the goal, push the net out, drop and bounce inside it', () => {
  for (const key of SOCCER.FINISHERS) {
    const trick = SOCCER.trick(key),
      line = PITCH.long / 2,
      samples = Array.from({ length: 401 }, (_, i) => i / 400).map(u => ({
        u,
        at: toField(trick, trick.ball(u, { hero: trick.hero.place(u) })),
        net: trick.net(u),
      })),
      inGoal = samples.filter(s => s.at[0] > line),
      first = inGoal[0];
    assert.ok(first && first.u > trick.beat, `${key}: it goes in after the beat`);
    assert.ok(Math.abs(first.at[2]) < GOAL.wide / 2 - BALL_RADIUS, `${key}: between the posts`);
    assert.ok(first.at[1] < GOAL.high - BALL_RADIUS && first.at[1] > BALL_RADIUS, `${key}: under the bar`);
    assert.equal(samples.find(s => s.at[0] <= line - 0.5).net, null, `${key}: the net hangs still before`);
    // once in it stays in: the net stops it a little past its own depth, and it does not come back out
    for (const s of inGoal) {
      assert.ok(s.u >= first.u, key);
      assert.ok(
        s.at[0] <= line + GOAL.deep + 0.3 && Math.abs(s.at[2]) <= GOAL.wide / 2 + 0.3,
        `${key} at ${s.u}`,
      );
      assert.ok(s.at[1] >= BALL_RADIUS - 0.02, `${key} at ${s.u}: under the grass`);
    }
    assert.equal(inGoal.length, samples.filter(s => s.u >= first.u).length, `${key}: it comes back out`);
    const deepest = Math.max(...inGoal.map(s => Math.max(...Object.values(s.net ?? {}).map(d => d.depth))));
    assert.ok(deepest > 0.05 && deepest < 0.8, `${key}: the net gives ${deepest} m`);
    // it comes down to the grass and up off it again before the shot is over
    const heights = inGoal.map(s => s.at[1]),
      landed = heights.findIndex(y => y < BALL_RADIUS + 0.03);
    assert.ok(landed > 0, `${key}: it never lands`);
    assert.ok(
      Math.max(...heights.slice(landed)) > BALL_RADIUS + 0.06,
      `${key}: it does not bounce (${Math.max(...heights.slice(landed))})`,
    );
    // and the flight has no jump where the net takes it over
    for (let i = 1; i < samples.length; i++)
      assert.ok(apart(samples[i].at, samples[i - 1].at) < 0.5, `${key} jumps at ${samples[i].u}`);
  }
});
