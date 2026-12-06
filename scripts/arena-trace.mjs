// A trace of what the 3D gym shows, frame by frame, to prove a refactor of src/arena.js (or anything it calls) changes
// nothing. Rendered pixels are no proof (they differ a little run to run on the GPU), so this records the state the pixels
// are drawn from: every object under each player (position, rotation, scale, visibility: the bones and parts), the ball,
// the shot trail, the nets, the camera and its target, the director's shot, the crowd's and the classic batch's instance
// matrices. Each frame is stepped at a fixed 1/60 s (scripts/gym-harness.mjs) and reduced to a hash.
//   node scripts/arena-trace.mjs --out ui-shots/trace-before.json
//   node scripts/arena-trace.mjs --out ui-shots/trace-after.json --compare ui-shots/trace-before.json
//   node scripts/arena-trace.mjs --v 2 --compare ui-shots/trace-v2.json   # plays stamped with a motion version
//   node scripts/arena-trace.mjs --size 480x300 --frames 0.5 --fixture ui-shots/trace-fixture.json --out a.json
// Scenes: the title (the hero's show), a live possession in each camera mode, a replay, and plays covering every finish,
// pass, steal, block and reaction; at High with the athletes and at Low with the classic figures. Then plays with the
// rules' fields (free throws, a non-steal turnover, a foul without free throws: src/freeThrows.js), last: each scene
// starts from where the one before left the gym, so the plays every version of the gym has come first and a change in
// the new ones cannot move them. Options:
//   --size WxH    the window (default 1440x900; a small one runs much faster on a software renderer)
//   --frames k    every scene's frame count times k (default 1); the rules' scenes always run to the end of the
//                 possession (its free throws included), then 120 x k frames
//   --fixture f   the save and possession to restage, kept in a file: read when it exists, else made and written, so a
//                 trace of an older commit restages the same plays even if the season simulation has changed since
// The page hides the gym (#scene) when a replay ends, and a hidden gym draws nothing (Arena.frame), so the trace keeps
// it shown: every scene after the replay really runs.
import fs from 'node:fs';
import path from 'node:path';
import {
  serve,
  launch,
  fixture,
  restage,
  openGym,
  takeOver,
  toGame,
  stagePlay,
  fullFrame,
} from './gym-harness.mjs';

const root = new URL('..', import.meta.url).pathname,
  argv = process.argv.slice(2),
  opt = (k, d) => {
    const i = argv.indexOf(`--${k}`);
    return i < 0 ? d : argv[i + 1];
  },
  out = path.resolve(root, opt('out', 'ui-shots/trace.json')),
  size = (opt('size', '1440x900').match(/^(\d+)x(\d+)$/) || [0, 1440, 900]).slice(1).map(Number),
  K = +opt('frames', '1') || 1,
  n = frames => Math.max(1, Math.round(frames * K)),
  fixtureFile = opt('fixture') && path.resolve(root, opt('fixture'));

/* Before the page loads: the gym never runs a frame on its own (it would run on the wall clock while assets load, so
   each run would start from a different state); the harness steps every frame. */
const holdLoop = page =>
  page.addInitScript(() => {
    let arena;
    Object.defineProperty(window, '__kangsArena', {
      configurable: true,
      get: () => arena,
      set(a) {
        arena = a;
        a.renderer?.setAnimationLoop(null);
      },
    });
  });
/* In the page: one hash of everything drawn from the gym's state this frame. The random numbers restart here (loading
   draws an uneven number of them: three.js ids). */
function installDigest() {
  const a = window.__kangsArena;
  let seed = 12345;
  Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  let h = 2166136261 >>> 0;
  const buf = new Float64Array(1),
    bytes = new Uint8Array(buf.buffer),
    num = v => {
      buf[0] = typeof v === 'number' ? v : v ? 1 : 0;
      for (let i = 0; i < 8; i++) h = Math.imul(h ^ bytes[i], 16777619) >>> 0;
    },
    obj = o => {
      (num(o.position.x), num(o.position.y), num(o.position.z));
      (num(o.quaternion.x), num(o.quaternion.y), num(o.quaternion.z), num(o.quaternion.w));
      (num(o.scale.x), num(o.scale.y), num(o.scale.z), num(o.visible));
    },
    arr = x => {
      for (let i = 0; i < x.length; i++) num(x[i]);
    };
  window.__digest = () => {
    h = 2166136261 >>> 0;
    for (const p of a.people) p.traverse(obj);
    if (a.ball) obj(a.ball);
    for (const d of a.trail || []) obj(d);
    for (const n of a.nets || []) obj(n.mesh);
    if (a.focusRing) obj(a.focusRing);
    obj(a.camera);
    num(a.camera.fov);
    const t = a.controls.target;
    (num(t.x), num(t.y), num(t.z));
    for (const c of (a.director?.shot || '') + (a.mode || '')) num(c.charCodeAt(0));
    a.scene.traverse(o => {
      if (o.isInstancedMesh && o.visible) {
        num(o.count);
        arr(o.instanceMatrix.array.subarray(0, o.count * 16));
      }
    });
    (num(a.playTime), num(a.gait), num(a.shake), num(a.cheer || 0));
    return h.toString(16);
  };
}
const steps = (page, n) =>
  page.evaluate(n => {
    const out = [];
    for (let i = 0; i < n; i++) {
      __gym.step(1);
      out.push(__digest());
    }
    return out;
  }, n);
/* Every frame of a possession to its end (the gym no longer playing: its free throws and the hold after the last of
   them included), then `tail` frames more; at most `max`. */
const toEnd = (page, tail, max = 6000) =>
  page.evaluate(
    ([tail, max]) => {
      const a = window.__kangsArena,
        out = [];
      let after = 0;
      for (let i = 0; i < max && after < tail; i++) {
        __gym.step(1);
        out.push(__digest());
        if (!a.isPlaying()) after++;
      }
      return out;
    },
    [tail, max],
  );

/* The save and the possession: from --fixture when it exists (written there the first time). */
function loadFixture() {
  if (fixtureFile && fs.existsSync(fixtureFile)) return JSON.parse(fs.readFileSync(fixtureFile, 'utf8'));
  const f = fixture();
  if (fixtureFile) {
    fs.mkdirSync(path.dirname(fixtureFile), { recursive: true });
    fs.writeFileSync(fixtureFile, JSON.stringify(f));
  }
  return f;
}
const { save, event } = loadFixture(),
  // --v N: every staged play at motion version N (the engine stamps the current one): --v 2 checks old plays still
  // replay exactly as before
  V = opt('v') ? { v: +opt('v') } : {},
  play = (home, away = { kind: 'pullup', outcome: 'miss', points: 0 }) =>
    restage(event, { ...home, ...V }, { ...away, ...V }),
  PLAYS = {
    drive: play({ kind: 'drive', outcome: 'made', points: 2, contest: 'contested' }),
    dunk: play(
      { kind: 'dunk', outcome: 'made', points: 2 },
      { kind: 'catch', outcome: 'made', points: 3, assisted: true },
    ),
    block: play(
      { kind: 'pullup', outcome: 'block', points: 0 },
      { kind: 'euro', outcome: 'made', points: 2 },
    ),
    steal: play({ kind: 'spin', outcome: 'steal', points: 0 }, { kind: 'alley', outcome: 'made', points: 2 }),
    hook: play({ kind: 'hook', outcome: 'miss', points: 0 }, { kind: 'floater', outcome: 'made', points: 2 }),
  },
  // plays with the rules' fields (src/engine.js): traced after everything else (see the header)
  foul = (team, kind = 'shooting') => ({ kind, by: null, name: 'Fouler', team }),
  RULES = {
    'rules ft2': play({
      kind: 'drive',
      outcome: 'miss',
      points: 1,
      foul: foul('away'),
      ft: { att: 2, made: 1 },
    }),
    'rules and-one': play(
      { kind: 'drive', outcome: 'made', points: 3, foul: foul('away'), ft: { att: 1, made: 1 } },
      { kind: 'catch', outcome: 'miss', points: 0, foul: foul('home'), ft: { att: 3, made: 1 } },
    ),
    'rules travel': play({ kind: 'pullup', outcome: 'turnover', to: 'travel', points: 0 }),
    'rules bad pass': play(
      { kind: 'drive', outcome: 'turnover', to: 'pass', points: 0 },
      { kind: 'pullup', outcome: 'turnover', to: 'shotclock', points: 0 },
    ),
    'rules foul no ft': play({ kind: 'hook', outcome: 'miss', points: 0, foul: foul('away', 'common') }),
  },
  CONFIGS = [
    { level: 'high', players: 'athletes' },
    { level: 'low', players: 'classic' },
  ];

const srv = await serve('dev'),
  browser = await launch(),
  trace = {};
try {
  for (const cfg of CONFIGS) {
    const { page, context, errors } = await openGym(browser, srv.url, {
      ...cfg,
      save,
      before: holdLoop,
      size,
    });
    await fullFrame(page);
    await takeOver(page);
    await page.evaluate(installDigest);
    const key = `${cfg.level}/${cfg.players}`;
    trace[`${key} title`] = await steps(page, n(240));
    await toGame(page, null);
    await fullFrame(page);
    // the page hides the gym when the replay that opened it ends: keep it shown, so every scene below is drawn
    await page.evaluate(() => {
      const h = window.__kangsArena.host; // (#scene: the gym's own element)
      Object.defineProperty(h, 'hidden', { configurable: true, get: () => false, set() {} });
    });
    for (const [name, e] of Object.entries(PLAYS)) {
      await stagePlay(page, e, { mode: 'auto' });
      trace[`${key} ${name}`] = await steps(page, n(560));
    }
    for (const mode of ['follow', 'court', 'player', 'broadcast']) {
      await stagePlay(page, PLAYS.drive, { mode });
      trace[`${key} drive ${mode}`] = await steps(page, n(300));
    }
    await stagePlay(page, PLAYS.dunk, { replay: true, mode: 'auto' });
    trace[`${key} dunk replay`] = await steps(page, n(400));
    for (const [name, e] of Object.entries(RULES)) {
      await stagePlay(page, e, { mode: 'auto' });
      trace[`${key} ${name}`] = await toEnd(page, n(120));
    }
    if (errors.length) trace[`${key} errors`] = errors;
    await context.close();
  }
} finally {
  await browser.close();
  await srv.close();
}
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(trace));
const frames = Object.values(trace).reduce((n, v) => n + v.length, 0);
console.log(`${out}: ${Object.keys(trace).length} scenes, ${frames} frames`);

const against = opt('compare');
if (against) {
  const ref = JSON.parse(fs.readFileSync(path.resolve(root, against), 'utf8'));
  let bad = 0;
  for (const [scene, list] of Object.entries(ref)) {
    const mine = trace[scene] || [],
      i = list.findIndex((h, k) => mine[k] !== h);
    if (i >= 0 || mine.length !== list.length) {
      bad++;
      console.log(`${scene}: differs from frame ${i < 0 ? mine.length : i}`);
    }
  }
  console.log(bad ? `${bad} scenes differ` : 'identical: every frame of every scene');
  process.exitCode = bad ? 1 : 0;
}
