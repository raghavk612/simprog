// Player view: how much of the screen is covered by something right in front of the eye. Plays possessions on the 'player'
// camera (the replay page, the gym stepped at a fixed 1/60 s, so every run sees the same frames), and every few frames
// renders the scene again at a quarter of the canvas's size through a copy of the camera whose far plane is --near metres
// (0.7) away: what is drawn there is closer than that (view depth). Two numbers per measured frame: bodies (the other
// players only) and all (anything: players, the ball, the rim). The pass draws the bodies with their own materials, so a
// player faded out near the lens counts only as much as he still shows.
// Per measured frame also: the cover by kind (ball; hoop: ring, net, board, arm, stanchion; other) and the camera's pitch.
// Saves every measured frame where the bodies or everything cover more than --keep (0.08) or the view looks up past 25
// degrees, and any frame listed with --moments (the summary.json of an earlier run: its saved frames, for before/after).
//
//   node scripts/pview-lens.mjs --out ui-shots/pview/lens-before
//   node scripts/pview-lens.mjs --out ui-shots/pview/lens-after --moments ui-shots/pview/lens-before/summary.json
//   options: --levels high  --sizes desktop,phone  --plays 2  --measure 3 (every Nth frame)  --seconds 12  --near 0.7
//            --keep 0.08  --dof 8 (depth of field forced on in Player view, focused 8 m ahead: a check)
import fs from 'node:fs';
import { serve, launch, fixture, restage, openGym, takeOver, forceLevel } from './gym-harness.mjs';

const argv = process.argv.slice(2),
  opt = (k, d) => {
    const i = argv.indexOf(`--${k}`);
    return i < 0 ? d : argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true;
  };
const out = opt('out', 'ui-shots/pview/lens'),
  levels = String(opt('levels', 'high')).split(','),
  sizes = String(opt('sizes', 'desktop,phone')).split(','),
  measureEvery = +opt('measure', 3),
  seconds = +opt('seconds', 12),
  nPlays = +opt('plays', 2),
  near = +opt('near', 0.7),
  dof = opt('dof') ? +opt('dof') : 0, // --dof 8: the depth of field forced on in Player view, focused 8 m ahead (a check)
  keepAbove = +opt('keep', 0.08),
  moments = opt('moments') ? JSON.parse(fs.readFileSync(opt('moments'), 'utf8')).saved || [] : [];
const SIZES = { desktop: [1280, 800], phone: [390, 844] };
const PLAYS = [
  [
    { kind: 'drive', outcome: 'made', points: 2, contest: 'contested' },
    { kind: 'pullup', outcome: 'miss', points: 0 },
  ],
  [
    { kind: 'pullup', outcome: 'made', points: 2 },
    { kind: 'drive', outcome: 'made', points: 2 },
  ],
].slice(0, nPlays);

fs.mkdirSync(out, { recursive: true });
const srv = await serve('dev'),
  browser = await launch(),
  { save, event } = fixture(),
  frames = [],
  saved = [];
try {
  for (const sz of sizes)
    for (const level of levels) {
      const { page, context, errors } = await openGym(browser, srv.url, {
        level,
        save,
        size: SIZES[sz],
        before: holdLoop,
      });
      await toReplay(page);
      await forceLevel(page, level);
      await page.evaluate(() => document.querySelector('[data-camera="player"]')?.click());
      await takeOver(page);
      await page.evaluate(installLens, [near, dof]);
      for (let pi = 0; pi < PLAYS.length; pi++) {
        const tag = `${sz}-${level}-p${pi}`,
          want = new Set(moments.filter(m => m.tag === tag).map(m => m.f));
        await page.evaluate(
          e => {
            const a = window.__kangsArena;
            // the same random numbers from the start of every possession (loading draws an uneven number of them), so two
            // runs, before and after a change, see the same frames
            let seed = 12345;
            Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
            a.setView('player');
            a.play(e, {});
            a.speed = 1;
          },
          restage(event, ...PLAYS[pi]),
        );
        const total = Math.round(seconds * 60),
          rows = [];
        for (let f0 = 0; f0 < total; f0 += 60) {
          const res = await page.evaluate(
            ([f0, n, k, want, keep]) => __pviewLens(f0, n, k, want, keep),
            [f0, Math.min(60, total - f0), measureEvery, [...want], moments.length ? 2 : keepAbove],
          );
          for (const r of res) {
            if (r.png) {
              const file = `${out}/${tag}-f${String(r.f).padStart(4, '0')}.png`;
              fs.writeFileSync(file, Buffer.from(r.png.split(',')[1], 'base64'));
              saved.push({ tag, f: r.f, file, bodies: r.bodies, all: r.all, pitch: r.pitch });
              delete r.png;
            }
            rows.push({ tag, ...r });
          }
        }
        frames.push(...rows);
        const w = rows.reduce((m, r) => (r.bodies > m.bodies ? r : m), rows[0]),
          over = rows.filter(r => r.bodies > 0.15).length;
        console.log(
          `${tag}: ${rows.length} frames measured; bodies worst ${(w.bodies * 100).toFixed(1)}% (f${w.f}, nearest ${w.nearest} m), over 15%: ${over} (${((over / rows.length) * 100).toFixed(1)}%); all worst ${(Math.max(...rows.map(r => r.all)) * 100).toFixed(1)}% (ball ${(Math.max(...rows.map(r => r.ball)) * 100).toFixed(1)}, hoop ${(Math.max(...rows.map(r => r.hoop)) * 100).toFixed(1)}, other ${(Math.max(...rows.map(r => r.other)) * 100).toFixed(1)}); pitch max ${Math.max(...rows.map(r => r.pitch)).toFixed(1)} deg, over 25: ${rows.filter(r => r.pitch > 25).length}`,
        );
      }
      if (errors.length) console.warn(`${sz}/${level}: page errors\n  ${errors.join('\n  ')}`);
      await context.close();
    }
} finally {
  await browser.close();
  await srv.close();
}
const worst = frames.reduce((m, r) => (r.bodies > m.bodies ? r : m), frames[0]),
  over = frames.filter(r => r.bodies > 0.15).length,
  over8 = frames.filter(r => r.bodies > 0.08).length;
const total = {
  measured: frames.length,
  worst,
  over15: over,
  over15Pct: +((over / frames.length) * 100).toFixed(2),
  over8,
  over8Pct: +((over8 / frames.length) * 100).toFixed(2),
  meanBodies: +(frames.reduce((s, r) => s + r.bodies, 0) / frames.length).toFixed(4),
  // everything within --near (players, ball, hoop, the rest), by kind, and how far the view looks up
  worstAll: frames.reduce((m, r) => (r.all > m.all ? r : m), frames[0]),
  allOver8: frames.filter(r => r.all > 0.08).length,
  allOver15: frames.filter(r => r.all > 0.15).length,
  worstBall: Math.max(...frames.map(r => r.ball)),
  worstHoop: Math.max(...frames.map(r => r.hoop)),
  worstOther: Math.max(...frames.map(r => r.other)),
  pitchMax: Math.max(...frames.map(r => r.pitch)),
  pitchOver25: frames.filter(r => r.pitch > 25).length,
  pitchOver20: frames.filter(r => r.pitch > 20.5).length,
};
console.log(JSON.stringify(total));
fs.writeFileSync(`${out}/summary.json`, JSON.stringify({ total, saved, frames }, null, 1) + '\n');

/* Before the page loads: the gym never runs a frame on its own (as scripts/arena-trace.mjs: on the wall clock while the
   page loads, each run would start from a different state); this script steps every frame. */
function holdLoop(page) {
  return page.addInitScript(() => {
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
}

/* Continue the season, then replay its first recorded possession (Game day's gym and its camera buttons). */
async function toReplay(page) {
  await page.waitForSelector('[data-action="continue"]');
  await page.click('[data-action="continue"]');
  await page.waitForFunction(() => !document.querySelector('[data-action="continue"]'), null, {
    timeout: 60000,
  });
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const b = document.createElement('button');
    b.dataset.action = 'replay';
    b.dataset.index = '0';
    b.dataset.event = '0';
    document.querySelector('#app').append(b);
    b.click();
    b.remove();
  });
  await page.waitForFunction(
    () => !!window.__kangsArena.event && !!document.querySelector('[data-camera]'),
    null,
    { timeout: 60000 },
  );
  await page.waitForTimeout(500);
}

/* In the page: __pviewLens(f0, n, k, want, keep) steps n frames (numbered from f0), draws and measures every kth, and
   returns the picture of any frame in want and of any measured frame whose bodies cover more than keep. */
async function installLens([near, dof]) {
  const a = window.__kangsArena,
    r = a.renderer,
    url = performance
      .getEntriesByType('resource')
      .map(e => e.name)
      .find(n => /\/three\.js(\?|$)/.test(n)),
    THREE = await import(url),
    cam = a.camera.clone(),
    size = new THREE.Vector2(),
    color = new THREE.Color();
  if (dof && a.look?.setDof) {
    const set = a.look.setDof.bind(a.look),
      ahead = new THREE.Vector3();
    a.look.setDof = (point, aperture, dt) =>
      a.fpActive
        ? set(a.camera.getWorldDirection(ahead).multiplyScalar(dof).add(a.camera.position), 2, 1)
        : set(point, aperture, dt);
  }
  const ahead2 = new THREE.Vector3();
  let rt = null,
    buf = null;
  // what each scene object counts as: the players, the ball, the hoop (ring, net, glass board and its painted lines, the arm,
  // the stanchion and its pad: everything small round x = +-12 to +-15 near the court's long axis), or other
  const kindOf = new Map(),
    box = new THREE.Box3(),
    bc = new THREE.Vector3(),
    bs = new THREE.Vector3();
  a.scene.updateMatrixWorld(true);
  for (const o of a.scene.children) {
    if (o.isLight) continue;
    if (a.people.includes(o)) kindOf.set(o, 'bodies');
    else if (o === a.ball) kindOf.set(o, 'ball');
    else {
      box.setFromObject(o);
      if (box.isEmpty()) continue;
      box.getCenter(bc);
      box.getSize(bs);
      if (Math.abs(bc.x) > 11 && Math.abs(bc.x) < 15.5 && Math.abs(bc.z) < 1.6 && bs.z < 2.2 && bs.x < 4)
        kindOf.set(o, 'hoop');
    }
  }
  const cover = kind => {
    r.getDrawingBufferSize(size);
    const w = Math.max(1, size.x >> 2),
      h = Math.max(1, size.y >> 2);
    if (!rt || rt.width !== w || rt.height !== h) {
      rt?.dispose();
      rt = new THREE.WebGLRenderTarget(w, h);
      buf = new Uint8Array(w * h * 4);
    }
    cam.copy(a.camera);
    cam.far = near;
    cam.updateProjectionMatrix();
    const s = a.scene,
      hidden = [],
      bg = s.background,
      cc = r.getClearColor(color).getHex(),
      ca = r.getClearAlpha(),
      sm = r.shadowMap.autoUpdate;
    if (kind !== 'all')
      for (const o of s.children)
        if (o.visible && !o.isLight && (kindOf.get(o) || 'other') !== kind) {
          o.visible = false;
          hidden.push(o);
        }
    s.background = null;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(rt);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(s, cam);
    r.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    r.setRenderTarget(null);
    r.setClearColor(cc, ca);
    r.shadowMap.autoUpdate = sm;
    s.background = bg;
    for (const o of hidden) o.visible = true;
    let n = 0;
    // (opaque enough to hide what is behind: the glass backboard, 16% opaque, does not count)
    for (let i = 3; i < buf.length; i += 4) if (buf[i] > 127) n++;
    return n / (w * h);
  };
  // the nearest other body to the eye (metres, from the bones a body has: head, neck, chest, arms, hands)
  const v = new THREE.Vector3(),
    nearest = () => {
      let d = Infinity;
      for (const p of a.people) {
        if (p === a.fpHidden || !p.visible) continue;
        const bones = p.userData.body?.bones || {};
        for (const b of Object.values(bones)) {
          if (!b?.getWorldPosition) continue;
          d = Math.min(d, b.getWorldPosition(v).distanceTo(a.camera.position));
        }
      }
      return Number.isFinite(d) ? +d.toFixed(3) : null;
    };
  window.__pviewLens = (f0, n, k, want, keep) => {
    const rows = [],
      wanted = new Set(want);
    for (let i = 0; i < n; i++) {
      const f = f0 + i,
        measure = f % k === k - 1,
        pic = wanted.has(f);
      if (!measure && !pic) {
        window.__gym.step(1, true);
        continue;
      }
      a.frame();
      const row = {
        f,
        t: +a.playTime.toFixed(3),
        transit: !!a.transit,
        who: a.fpSubject?.number ?? null,
        fp: !!a.fpActive,
        nearest: nearest(),
        bodies: +cover('bodies').toFixed(4),
        ball: +cover('ball').toFixed(4),
        hoop: +cover('hoop').toFixed(4),
        other: +cover('other').toFixed(4),
        all: +cover('all').toFixed(4),
        // how far the view looks up (degrees above level)
        pitch: +(
          (Math.asin(Math.max(-1, Math.min(1, a.camera.getWorldDirection(ahead2).y))) * 180) /
          Math.PI
        ).toFixed(2),
      };
      // (the canvas still holds the frame: the measure draws into its own target, and nothing is shown until this returns)
      if (pic || row.bodies > keep || row.all > keep || row.pitch > 25)
        row.png = r.domElement.toDataURL('image/png');
      rows.push(row);
    }
    return rows;
  };
}
