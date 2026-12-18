// Looks at the shooting drill (src/drillscenes.js shot3d) the way a player does: opens it through the game (title ->
// Continue -> Prep -> a Shooting card -> Run the week) in Google Chrome, then stops its clock and steps it by hand, so every
// picture is of an exact moment. Three modes:
//
//   node scripts/drill-sheet.mjs --mode sheet [--kind shooting|bond] [--level medium] [--out ui-shots/drill-shot/x.png]
//        a contact sheet of one shot: rows are moments (idle, dip, gather, rise, set point, release, follow-through,
//        landing), columns the drill camera and a side camera
//   node scripts/drill-sheet.mjs --mode shots [--out ui-shots/drill-shot] [--label after]
//        the drill at 1280x800 and 390x844, dark and light, Low and Medium graphics (and the free throw)
//   node scripts/drill-sheet.mjs --mode play [--kind shooting|bond]
//        a make and a miss, each from the release to the end of the flight in frames, with the hand-to-ball gap measured
//        every frame before the release, and the time to the first frame
//
// The close-out drill (src/drillscenes.js closeout3d, the Defense card: --kind defense):
//   node scripts/drill-sheet.mjs --mode cosheet [--press late|hit|early|none] [--level medium] [--spot top] [--size WxH]
//        a contact sheet of one round: the pass, the catch, the jab, the dip, let go, the set point, the release, the
//        follow-through, the landing, the ball rising and at the rim, and the result, from the drill camera and the side;
//        --press says when the defender closes out (on time is a contest, early lets the shooter wait him out); --zoom N
//        swaps the side column for the drill camera's own view through a lens N times narrower, on the shooter
//   node scripts/drill-sheet.mjs --mode coshots [--label after]
//        the drill at 1280x800 and 390x844, dark and light, Low and Medium graphics, as the ball goes up
//   node scripts/drill-sheet.mjs --mode coresult [--size 390x844] [--theme light] [--level low] [--spot top]
//        the result of an on-time, an early and a late close-out with its banner (page screenshots on the stopped
//        clock), and whether the banner covers the board, the rim or the net
//   node scripts/drill-sheet.mjs --mode colive [--level medium] [--size 390x844] [--theme light] [--reduced]
//        the whole drill on its own clock: an on-time close-out, an early one and a late one, pressed with Space (the
//        last with a click on the button), the banners (a screenshot of each, and whether it covers the board, the rim
//        or the net), the result and the console errors (--reduced: reduced motion)
//
// Needs Google Chrome (playwright-core, channel "chrome"); starts its own Vite server and builds its own save
// (scripts/fixtures.mjs). The dev build's window.__kangsStage (src/drills3d.js createStage) is the drill's stage.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { buildSaves } from './fixtures.mjs';
import * as P from '../src/shotphysics.js';
import { RISE, TAKEOFF, LAND } from '../src/drillshot.js';

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .reduce(
      (a, v, i, all) =>
        v.startsWith('--')
          ? [...a, [v.slice(2), all[i + 1]?.startsWith('--') || all[i + 1] == null ? true : all[i + 1]]]
          : a,
      [],
    ),
);
const root = new URL('..', import.meta.url).pathname,
  mode = args.mode || 'sheet',
  kind = args.kind || 'shooting',
  label = args.label || 'now',
  outDir = path.join(
    root,
    'ui-shots',
    args.dir || (kind === 'defense' || /^co/.test(mode) ? 'closeout' : 'drill-shot'),
  );
fs.mkdirSync(outDir, { recursive: true });
const saves = buildSaves(root);

const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});

/* Opens the drill through the game's own pages and returns the page with the drill's clock stopped (window.__d). */
async function openDrill({
  w = 1280,
  h = 800,
  theme = 'dark',
  level = 'medium',
  plan = kind,
  seed = 7,
  spot = args.spot || 'slotR',
  freeze = true,
} = {}) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on(
    'console',
    m => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()),
  );
  page.on('response', r => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
  await page.addInitScript(
    ([s, settings, seed, spot]) => {
      window.__kangsDrillSpot = spot;
      localStorage.setItem('kangs-three-season-v2', s);
      localStorage.setItem('kangs_accessibility', JSON.stringify(settings));
      localStorage.setItem('kangs_prefs', JSON.stringify({ tips: 'off' }));
      // the same spots and the same aim every run
      let x = seed >>> 0;
      Math.random = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
    },
    [
      JSON.stringify(saves.pre),
      { lightTheme: theme === 'light', graphics: level, modelsVersion: 2, reducedMotion: !!args.reduced },
      seed,
      spot,
    ],
  );
  await page.goto(url);
  await page.waitForSelector('[data-action="continue"]');
  await page.click('[data-action="continue"]');
  // open Prep the way a data-view button does (again until it shows: the first click can land before the app is ready)
  for (let i = 0; i < 40; i++) {
    const shown = await page.evaluate(() => {
      if (document.body.dataset.view === 'practice') return true;
      const b = document.createElement('button');
      b.dataset.view = 'practice';
      document.querySelector('#app').append(b);
      b.click();
      return false;
    });
    if (shown) break;
    await page.waitForTimeout(500);
  }
  await page.waitForSelector(`[data-plan="${plan}"]`, { timeout: 90000 }).catch(async e => {
    await page.screenshot({ path: path.join(outDir, 'failed-open.png') });
    throw e;
  });
  await page.click(`[data-plan="${plan}"]`);
  // time to the first frame: from the click on Run the week to the drill's first drawn frame
  await page.evaluate(() => {
    const b = document.querySelector('[data-action="practice-start"]');
    window.__clickAt = performance.now();
    b.click();
  });
  await page.waitForFunction(() => window.__kangsStage?.firstFrameAt);
  const firstFrame = Math.round(
    await page.evaluate(() => window.__kangsStage.firstFrameAt - window.__clickAt),
  );
  // the athletes (Medium and High) swap in when their models have loaded
  if (level !== 'low')
    await page
      .waitForFunction(
        () => {
          let n = 0;
          window.__kangsStage.scene.traverse(o => (n += o.isSkinnedMesh ? 1 : 0));
          return n > 0;
        },
        null,
        { timeout: 20000 },
      )
      .catch(() => errors.push('no athlete after 20 s'));
  await page.waitForTimeout(600);
  if (!freeze) return { page, errors, firstFrame };
  await page.evaluate(() => {
    const S = window.__kangsStage;
    S.renderer.setAnimationLoop(null);
    let T = S.now();
    S.now = () => T;
    window.__d = {
      S,
      get t() {
        return T;
      },
      // steps the drill's ticks on its own clock at 60 frames a second, then draws
      step(sec) {
        const n = Math.round(sec * 60);
        for (let i = 0; i < n; i++) {
          T += 1 / 60;
          for (const f of S.ticks) f(T, 1 / 60);
        }
        S.renderer.render(S.scene, S.camera);
      },
      key(type, key) {
        window.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true }));
      },
      snap() {
        S.renderer.render(S.scene, S.camera);
        return S.canvas.toDataURL('image/png');
      },
      // a side camera: square on to the shooter's right at his chest (his left when the right is off the court)
      side() {
        const sh = window.__d.shooter();
        const yaw = sh.rotation.y,
          p = sh.position;
        let s = 1,
          x = p.x - Math.cos(yaw) * 15,
          z = p.z + Math.sin(yaw) * 15;
        if (Math.abs(x) > 26 || z < -4 || z > 40) {
          s = -1;
          x = p.x + Math.cos(yaw) * 15;
          z = p.z - Math.sin(yaw) * 15;
        }
        S.camera.fov = 36;
        S.camera.updateProjectionMatrix();
        S.camera.position.set(x, 4.3, z);
        S.camera.lookAt(p.x + Math.sin(yaw) * 0.8, 4.3, p.z + Math.cos(yaw) * 0.8);
        return s;
      },
      shooter() {
        return S.cast.shooter.root;
      },
      // the close-out: seconds into the round, and stepping to a moment of it
      rt() {
        return T - S.cast.round().t0;
      },
      to(rt) {
        const st = S.cast.round();
        while (T - st.t0 < rt - 1e-6) this.step(1 / 60);
      },
    };
  });
  return { page, errors, firstFrame };
}
const writeData = (file, dataUrl) => fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
const spotHold = async page => {
  // hold time that puts the meter on the sweet spot: the ideal power for this spot at the shown arc (55 degrees)
  const txt = await page.evaluate(() => document.querySelector('.d3-spot')?.textContent || '');
  const d = +(txt.match(/([\d.]+)\s*ft/)?.[1] || txt.match(/([\d.]+)/g)?.at(-1) || 20.6);
  return (P.idealPower(d, 55) / 100) * 1.3;
};
/* Brings the aim onto the line (the screen reader's aim sentence says where it is). */
async function centreAim(page) {
  const s = await page.evaluate(() => document.querySelector('.d3-sr')?.textContent || '');
  const m = s.match(/([\d.]+)\s+degrees\s+(left|right)/);
  if (!m) return;
  const n = Math.round(+m[1] / 0.25),
    k = m[2] === 'left' ? 'ArrowRight' : 'ArrowLeft';
  for (let i = 0; i < n; i++)
    await page.evaluate(k => {
      window.__d.key('keydown', k);
      window.__d.key('keyup', k);
    }, k);
}

try {
  if (mode === 'sheet') {
    const level = args.level || 'medium',
      [vw, vh] = String(args.size || '1280x800')
        .split('x')
        .map(Number),
      out =
        args.out ||
        path.join(outDir, `sheet-${kind}-${level}${args.size ? '-' + args.size : ''}-${label}.png`),
      tmp = fs.mkdtempSync(path.join(outDir, '.cells-'));
    const { page, errors } = await openDrill({ level, plan: kind, w: vw, h: vh });
    await centreAim(page);
    const hold = await spotHold(page);
    // moments: [name, seconds to step before the picture, key event before stepping]
    const afterRelease = [
      ['lift', TAKEOFF * 0.58],
      ['takeoff', TAKEOFF],
      ['set point', RISE * 0.72],
      ['release', RISE - 0.005],
      ['follow', RISE + 0.1],
      ['follow', LAND + 0.06],
      ['landing', LAND + 0.1],
      ['settled', LAND + 0.35],
      ['relax', LAND + 1],
    ];
    let previous = 1 / 60;
    const moments = [
      ['idle', 0.3, null],
      ['dip (hold 0.15 s)', 0.15, 'down'],
      ['gather (hold 0.5 s)', 0.35, null],
      ['held', hold - 0.5, null],
      ['let go', 1 / 60, 'up'],
      ...afterRelease.map(([name, at]) => {
        const step = at - previous;
        previous = at;
        return [`${name} ${at.toFixed(3)} s`, step, null];
      }),
    ];

    const cells = [];
    for (const [name, sec, ev] of moments) {
      if (ev === 'down') await page.evaluate(() => window.__d.key('keydown', ' '));
      if (ev === 'up') await page.evaluate(() => window.__d.key('keyup', ' '));
      await page.evaluate(s => window.__d.step(Math.max(0, s)), sec);
      const a = await page.evaluate(() => window.__d.snap());
      const b = await page.evaluate(() => {
        const S = window.__kangsStage,
          pos = S.camera.position.clone(),
          q = S.camera.quaternion.clone(),
          fov = S.camera.fov;
        window.__d.side();
        const u = window.__d.snap();
        S.camera.position.copy(pos);
        S.camera.quaternion.copy(q);
        S.camera.fov = fov;
        S.camera.updateProjectionMatrix();
        return u;
      });
      const i = cells.length;
      writeData(path.join(tmp, `${String(i).padStart(2, '0')}a.png`), a);
      writeData(path.join(tmp, `${String(i).padStart(2, '0')}b.png`), b);
      cells.push(name);
    }
    const files = cells.flatMap((n, i) => [
      '-label',
      `${n} (drill camera)`,
      path.join(tmp, `${String(i).padStart(2, '0')}a.png`),
      '-label',
      `${n} (side)`,
      path.join(tmp, `${String(i).padStart(2, '0')}b.png`),
    ]);
    execFileSync('montage', [
      ...files,
      '-tile',
      '4x',
      '-geometry',
      '480x300+4+4',
      '-background',
      '#222',
      '-fill',
      '#eee',
      '-pointsize',
      '14',
      out,
    ]);
    fs.rmSync(tmp, { recursive: true, force: true });
    if (errors.length) console.log('Page errors:\n' + errors.join('\n'));
    console.log(`Sheet: ${out}`);
  } else if (mode === 'shots') {
    const runs = [];
    for (const [w, h] of [
      [1280, 800],
      [390, 844],
    ])
      for (const theme of ['dark', 'light'])
        for (const level of ['low', 'medium']) runs.push({ w, h, theme, level, plan: 'shooting' });
    runs.push({ w: 1280, h: 800, theme: 'dark', level: 'medium', plan: 'bond' });
    runs.push({ w: 390, h: 844, theme: 'dark', level: 'medium', plan: 'bond' });
    for (const r of runs) {
      const name = `${r.plan}-${r.w}x${r.h}-${r.theme}-${r.level}`;
      if (
        args.only &&
        !String(args.only)
          .split(',')
          .some(o => name.includes(o))
      )
        continue;
      const { page, errors, firstFrame } = await openDrill(r);
      await page.evaluate(() => window.__d.step(0.5));
      const file = path.join(outDir, `${label}-${r.plan}-${r.w}x${r.h}-${r.theme}-${r.level}.png`);
      await page.evaluate(() => window.__d.snap()); // the canvas holds this frame for the page's screenshot
      await page.evaluate(
        () =>
          new Promise(res => {
            const S = window.__kangsStage;
            requestAnimationFrame(() => {
              S.renderer.render(S.scene, S.camera);
              res();
            });
          }),
      );
      await page.screenshot({ path: file });
      console.log(
        `${path.relative(root, file)}  first frame ${firstFrame} ms${errors.length ? '  ERRORS ' + errors.join(' | ') : ''}`,
      );
      await page.close();
    }
  } else if (mode === 'probe') {
    // one moment of the shot (--u seconds after letting go), close up from the drill camera's side and from his right,
    // with the shooting forearm's turn and wrist bend overridden (--variants '[{"pron":0.5,"flex":1},...]')
    const level = args.level || 'medium',
      u = +(args.u ?? 0.45),
      variants = JSON.parse(args.variants || '[{}]'),
      tmp = fs.mkdtempSync(path.join(outDir, '.cells-')),
      { page, errors } = await openDrill({ level, plan: kind });
    await centreAim(page);
    const hold = await spotHold(page);
    await page.evaluate(() => window.__d.key('keydown', ' '));
    await page.evaluate(s => window.__d.step(s), hold);
    await page.evaluate(() => window.__d.key('keyup', ' '));
    await page.evaluate(s => window.__d.step(s), u);
    const shots = await page.evaluate(variants => {
      const S = window.__kangsStage,
        rig = S.cast.shooter,
        A = rig.athlete,
        sh = rig.root,
        yaw = sh.rotation.y,
        p = sh.position,
        out = [],
        cam = S.camera,
        pos0 = cam.position.clone(),
        q0 = cam.quaternion.clone(),
        fov0 = cam.fov;
      const els = A ? [A.b.elbow_R, A.b.elbow_L] : rig.elbows,
        wrs = A ? [A.b.wrist_R, A.b.wrist_L] : [null, null],
        base = els.map((e, j) => [e.quaternion.clone(), wrs[j]?.quaternion.clone()]);
      for (const v of variants) {
        els.forEach((e, j) => {
          const k = j ? 'L' : 'R';
          e.quaternion.copy(base[j][0]);
          if (v['pron' + k] != null) e.rotation.y = v['pron' + k];
          if (wrs[j]) {
            wrs[j].quaternion.copy(base[j][1]);
            if (v['flex' + k] != null) wrs[j].rotation.z = v['flex' + k];
            if (v['flexX' + k] != null) wrs[j].rotation.x = v['flexX' + k];
          }
        });
        rig.root.updateMatrixWorld(true);
        // the drill camera, zoomed on him
        cam.position.copy(pos0);
        cam.fov = 9;
        cam.updateProjectionMatrix();
        cam.lookAt(p.x, 6.1, p.z);
        out.push([`drill cam ${JSON.stringify(v)}`, window.__d.snap()]);
        // from his right
        cam.fov = 30;
        cam.updateProjectionMatrix();
        cam.position.set(p.x - Math.cos(yaw) * 11, 6, p.z + Math.sin(yaw) * 11);
        cam.lookAt(p.x, 6, p.z);
        out.push([`right ${JSON.stringify(v)}`, window.__d.snap()]);
      }
      cam.position.copy(pos0);
      cam.quaternion.copy(q0);
      cam.fov = fov0;
      cam.updateProjectionMatrix();
      return out;
    }, variants);
    const files = [];
    shots.forEach(([n, d], i) => {
      const f = path.join(tmp, `${String(i).padStart(2, '0')}.png`);
      writeData(f, d);
      if (args.frames) fs.copyFileSync(f, path.join(outDir, `probe-${kind}-${level}-${label}-${i}.png`));
      files.push('-label', n, f);
    });
    const out = args.out || path.join(outDir, `probe-${kind}-${level}-${label}.png`);
    execFileSync('montage', [
      ...files,
      '-tile',
      '4x',
      '-geometry',
      '360x225+3+3',
      '-background',
      '#222',
      '-fill',
      '#eee',
      '-pointsize',
      '11',
      out,
    ]);
    fs.rmSync(tmp, { recursive: true, force: true });
    if (errors.length) console.log('Page errors:\n' + errors.join('\n'));
    console.log(`Probe: ${out}`);
  } else if (mode === 'closeup') {
    // the jersey's binding up close, from behind and from his right, with the shadows on and off (--level)
    const level = args.level || 'medium',
      tmp = fs.mkdtempSync(path.join(outDir, '.cells-')),
      { page, errors } = await openDrill({ level });
    await page.evaluate(() => window.__d.step(0.3));
    const shots = await page.evaluate(() => {
      const S = window.__kangsStage,
        sh = window.__d.shooter(),
        yaw = sh.rotation.y,
        p = sh.position,
        out = [];
      const view = (back, side, y, fov) => {
        S.camera.fov = fov;
        S.camera.updateProjectionMatrix();
        S.camera.position.set(
          p.x - Math.sin(yaw) * back - Math.cos(yaw) * side,
          y,
          p.z - Math.cos(yaw) * back + Math.sin(yaw) * side,
        );
        S.camera.lookAt(p.x, y - 0.3, p.z);
      };
      const sun = S.sun,
        nb = sun.shadow.normalBias;
      // the shadows as the drill has them, with more normal bias, and off
      for (const [name, on, bias] of [
        ['shadows', true, nb],
        ['normalBias 0.1', true, 0.1],
        ['normalBias 0.16', true, 0.16],
        ['no shadows', false, nb],
      ]) {
        sun.castShadow = on && S.profile.shadows;
        sun.shadow.normalBias = bias;
        for (const [n, b, sd] of [
          ['back', 7, 0],
          ['right', 1.5, 6],
        ]) {
          view(b, sd, 4.6, 30);
          out.push([`${n}: ${name}`, window.__d.snap()]);
        }
      }
      sun.shadow.normalBias = nb;
      return out;
    });
    const files = [];
    shots.forEach(([n, d], i) => {
      const f = path.join(tmp, `${i}.png`);
      writeData(f, d);
      files.push('-label', n, f);
    });
    const out = path.join(outDir, `closeup-${level}-${label}.png`);
    execFileSync('montage', [
      ...files,
      '-tile',
      '2x',
      '-geometry',
      '+4+4',
      '-background',
      '#222',
      '-fill',
      '#eee',
      out,
    ]);
    fs.rmSync(tmp, { recursive: true, force: true });
    if (errors.length) console.log('Page errors:\n' + errors.join('\n'));
    console.log(`Close-up: ${out}`);
  } else if (mode === 'live') {
    // played in real time with the keyboard, the drill's own clock running: a make, a miss, and the rest of the drill
    // until its result shows (--kind bond: the free throws)
    const { page, errors, firstFrame } = await openDrill({ level: args.level || 'medium', freeze: false });
    const lines = [`first frame ${firstFrame} ms`];
    for (let shot = 0; shot < 4; shot++) {
      const done = await page.evaluate(
        () => !document.querySelector('.d3-stage') || !!document.querySelector('.drill-result'),
      );
      if (done) break;
      await page.evaluate(() => document.querySelector('.drill-go')?.focus());
      // aim straight (the screen reader's sentence says where), then hold Space for the sweet spot, or too long
      const sr = await page.evaluate(() => document.querySelector('.d3-sr')?.textContent || '');
      const m = sr.match(/([\d.]+)\s+degrees\s+(left|right)/);
      if (m)
        for (let i = 0; i < Math.round(+m[1] / 0.25); i++)
          await page.keyboard.press(m[2] === 'left' ? 'ArrowRight' : 'ArrowLeft');
      const hold = (await spotHold(page)) + (shot % 2 ? 0.45 : 0);
      await page.keyboard.down(' ');
      await page.waitForTimeout(Math.round(hold * 1000));
      await page.keyboard.up(' ');
      // the result shows when the ball has finished its flight
      await page.waitForSelector('.d3-banner.show', { timeout: 8000 }).catch(() => {});
      const banner = await page.evaluate(() => document.querySelector('.d3-banner')?.textContent || '');
      await page.screenshot({ path: path.join(outDir, `live-${kind}-${shot}-${label}.png`) });
      lines.push(`shot ${shot + 1}: held ${hold.toFixed(2)} s -> "${banner}"`);
      // the next spot (or the drill's result)
      await page
        .waitForFunction(
          () => !document.querySelector('.d3-banner.show') || document.querySelector('.drill-result'),
          null,
          {
            timeout: 8000,
          },
        )
        .catch(() => {});
      await page.waitForTimeout(400);
    }
    await page.waitForSelector('.drill-result', { timeout: 8000 }).catch(() => {});
    const result = await page.evaluate(
      () => document.querySelector('.drill-result')?.textContent?.trim() || '(no result yet)',
    );
    lines.push(`result: ${result.replace(/\s+/g, ' ')}`);
    console.log(lines.join('\n'));
    console.log(errors.length ? 'Console errors:\n' + errors.join('\n') : 'No console errors.');
    await page.close();
  } else if (mode === 'perf') {
    // time to the first frame (5 openings, the first one with a cold module cache) and frame time on a level
    const level = args.level || 'medium',
      firsts = [];
    let frame = null;
    for (let i = 0; i < 5; i++) {
      const { page, errors, firstFrame } = await openDrill({ level, freeze: false });
      firsts.push(firstFrame);
      if (i === 4) {
        frame = await page.evaluate(
          () =>
            new Promise(res => {
              const S = window.__kangsStage,
                gl = S.renderer.getContext(),
                render = S.renderer.render.bind(S.renderer),
                cost = [],
                gaps = [];
              let last = 0;
              S.renderer.render = (sc, cam) => {
                const a = performance.now();
                render(sc, cam);
                gl.finish();
                cost.push(performance.now() - a);
                if (last) gaps.push(a - last);
                last = a;
              };
              setTimeout(() => {
                const med = v => [...v].sort((x, y) => x - y)[Math.floor(v.length / 2)];
                res({
                  frames: cost.length,
                  renderMs: med(cost),
                  frameMs: med(gaps),
                  calls: S.renderer.info.render.calls,
                });
              }, 4000);
            }),
        );
      }
      if (errors.length) console.log('Page errors: ' + errors.join(' | '));
      await page.close();
    }
    console.log(JSON.stringify({ level, firstFrameMs: firsts, ...frame }));
  } else if (mode === 'play') {
    const level = args.level || 'medium';
    for (const [name, powerErr] of [
      ['make', 0],
      ['miss', 0.5],
    ]) {
      const { page, errors, firstFrame } = await openDrill({ level, plan: kind });
      await centreAim(page);
      const hold = (await spotHold(page)) + powerErr; // half a second late: well past the sweet spot
      await page.evaluate(() => window.__d.key('keydown', ' '));
      await page.evaluate(s => window.__d.step(s), hold);
      await page.evaluate(() => window.__d.key('keyup', ' '));
      const tmp = fs.mkdtempSync(path.join(outDir, '.play-'));
      for (let i = 0; i < 30; i++) {
        await page.evaluate(() => window.__d.step(0.1));
        writeData(
          path.join(tmp, `${String(i).padStart(2, '0')}.png`),
          await page.evaluate(() => window.__d.snap()),
        );
      }
      const banner = await page.evaluate(() => document.querySelector('.d3-banner')?.textContent);
      const out = path.join(outDir, `play-${kind}-${level}-${name}-${label}.png`);
      execFileSync('montage', [
        ...fs.readdirSync(tmp).map(f => path.join(tmp, f)),
        '-tile',
        '6x',
        '-geometry',
        '320x200+2+2',
        '-background',
        '#222',
        out,
      ]);
      fs.rmSync(tmp, { recursive: true, force: true });
      console.log(`${name}: "${banner}"  first frame ${firstFrame} ms  ${path.relative(root, out)}`);
      if (errors.length) console.log('Page errors:\n' + errors.join('\n'));
      await page.close();
    }
  } else if (mode === 'cosheet') {
    // one close-out round, stepped on the drill's clock
    const level = args.level || 'medium',
      press = args.press || 'late',
      [vw, vh] = String(args.size || '1280x800')
        .split('x')
        .map(Number),
      out =
        args.out ||
        path.join(
          outDir,
          `cosheet-${level}-${press}${args.zoom ? '-zoom' : ''}${args.size ? '-' + args.size : ''}-${label}.png`,
        ),
      tmp = fs.mkdtempSync(path.join(outDir, '.cells-'));
    const { page, errors } = await openDrill({
      level,
      plan: 'defense',
      w: vw,
      h: vh,
      spot: args.spot || 'top',
    });
    // the round from its start (the drill's clock ran while the page and the athletes loaded)
    const rd = await page.evaluate(() => {
      window.__kangsStage.cast.replay();
      window.__d.step(0);
      const st = window.__kangsStage.cast.round();
      return { ...st.rd, TR: st.TR };
    });
    // when the defender is sent: on time (the window's middle), early (before the catch), late (after the window)
    const pressAt = { hit: rd.ideal, early: rd.catchT * 0.6, late: rd.ideal + rd.half + 0.05, none: null }[
      press
    ];
    const cells = [];
    let pressed = false;
    const shoot = async name => {
      const a = await page.evaluate(() => window.__d.snap());
      const b = await page.evaluate(zoom => {
        const S = window.__kangsStage,
          pos = S.camera.position.clone(),
          q = S.camera.quaternion.clone(),
          fov = S.camera.fov;
        // --zoom N: the drill camera from where it stands, its lens N times narrower on the shooter; else the side
        if (zoom) {
          const p = window.__d.shooter().position;
          S.camera.fov = fov / zoom;
          S.camera.updateProjectionMatrix();
          S.camera.lookAt(p.x, 6, p.z);
        } else window.__d.side();
        const u = window.__d.snap();
        S.camera.position.copy(pos);
        S.camera.quaternion.copy(q);
        S.camera.fov = fov;
        S.camera.updateProjectionMatrix();
        return u;
      }, +args.zoom || 0);
      const i = cells.length;
      writeData(path.join(tmp, `${String(i).padStart(2, '0')}a.png`), a);
      writeData(path.join(tmp, `${String(i).padStart(2, '0')}b.png`), b);
      cells.push(name);
    };
    const to = async rt => {
      if (!pressed && pressAt !== null && rt > pressAt) {
        await page.evaluate(r => window.__d.to(r), pressAt);
        await page.evaluate(() => {
          window.__d.key('keydown', ' ');
          window.__d.key('keyup', ' ');
        });
        pressed = true;
      }
      await page.evaluate(r => window.__d.to(r), rt);
    };
    // the release can move (an early press puts it off): read it again after the press
    const TR = async () => page.evaluate(() => window.__kangsStage.cast.round().TR);
    const steps = [
      ['pass', () => rd.catchT * 0.5],
      ['catch', () => rd.catchT],
      ['jab', () => rd.catchT + 0.35],
      ['dip', async () => (await TR()) - RISE - 0.2],
      ['let go', async () => (await TR()) - RISE],
      ['set point', async () => (await TR()) - RISE * 0.28],
      ['release', async () => (await TR()) + 0.005],
      ['follow-through', async () => (await TR()) + 0.12],
      ['landing', async () => (await TR()) + LAND - RISE + 0.1],
      ['ball rising', async () => (await TR()) + 0.45],
      ['ball at the rim', async () => (await TR()) + 0.95],
      ['result', async () => (await TR()) + 1.9],
    ];
    for (const [name, when] of steps) {
      // the release depends on the press: step to the press first if it comes before this moment
      let rt = await when();
      if (!pressed && pressAt !== null && rt > pressAt) {
        await to(rt);
        rt = await when();
      }
      await to(rt);
      await shoot(`${name} ${(await page.evaluate(() => window.__d.rt())).toFixed(2)} s`);
    }
    const banner = await page.evaluate(() => document.querySelector('.d3-banner')?.textContent || '');
    const files = cells.flatMap((n, i) => [
      '-label',
      `${n} (drill camera)`,
      path.join(tmp, `${String(i).padStart(2, '0')}a.png`),
      '-label',
      `${n} (${args.zoom ? `drill camera x${args.zoom}` : 'side'})`,
      path.join(tmp, `${String(i).padStart(2, '0')}b.png`),
    ]);
    execFileSync('montage', [
      ...files,
      '-tile',
      '4x',
      '-geometry',
      `${vw > vh ? '480x300' : '240x300'}+4+4`,
      '-background',
      '#222',
      '-fill',
      '#eee',
      '-pointsize',
      '14',
      out,
    ]);
    fs.rmSync(tmp, { recursive: true, force: true });
    if (errors.length) console.log('Page errors:\n' + errors.join('\n'));
    console.log(`Sheet: ${out}  (press ${press}, banner "${banner}")`);
  } else if (mode === 'coshots') {
    for (const [w, h] of [
      [1280, 800],
      [390, 844],
    ])
      for (const theme of ['dark', 'light'])
        for (const level of ['low', 'medium']) {
          const { page, errors, firstFrame } = await openDrill({
            w,
            h,
            theme,
            level,
            plan: 'defense',
            spot: args.spot || 'slotR',
          });
          // the ball on its way up, the defender closing out late
          const TR = await page.evaluate(() => window.__kangsStage.cast.round().TR);
          await page.evaluate(r => window.__d.to(r), TR + 0.4);
          await page.evaluate(() => window.__d.snap());
          await page.evaluate(
            () =>
              new Promise(res => {
                const S = window.__kangsStage;
                requestAnimationFrame(() => {
                  S.renderer.render(S.scene, S.camera);
                  res();
                });
              }),
          );
          const file = path.join(outDir, `${label}-defense-${w}x${h}-${theme}-${level}.png`);
          await page.screenshot({ path: file });
          console.log(
            `${path.relative(root, file)}  first frame ${firstFrame} ms${errors.length ? '  ERRORS ' + errors.join(' | ') : ''}`,
          );
          await page.close();
        }
  } else if (mode === 'coresult') {
    // the result of a round with its banner, on the drill's stopped clock: on time, early and late, each from the
    // round's start; the drill's own timers (the next round) are held back while it is looked at
    const [w, h] = String(args.size || '1280x800')
        .split('x')
        .map(Number),
      theme = args.theme || 'dark',
      level = args.level || 'medium';
    const { page, errors } = await openDrill({
      level,
      plan: 'defense',
      w,
      h,
      theme,
      spot: args.spot || 'slotR',
    });
    await page.evaluate(() => {
      const st = window.setTimeout;
      window.setTimeout = (f, ms, ...a) => st(f, (ms || 0) + 600000, ...a);
    });
    for (const how of ['hit', 'early', 'late']) {
      await page.evaluate(() => {
        window.__kangsStage.cast.replay();
        window.__d.step(0);
      });
      const rd = await page.evaluate(() => window.__kangsStage.cast.round().rd);
      const at = { hit: rd.ideal, early: rd.catchT + 0.1, late: rd.ideal + rd.half + 0.08 }[how];
      await page.evaluate(r => window.__d.to(r), at);
      await page.evaluate(() => {
        window.__d.key('keydown', ' ');
        window.__d.key('keyup', ' ');
      });
      // to the result, and a little into it
      await page.evaluate(() => {
        while (window.__kangsStage.cast.round().phase === 'play') window.__d.step(1 / 60);
        window.__d.step(0.3);
      });
      const clear = await page.evaluate(() => {
        const S = window.__kangsStage,
          st = S.canvas.getBoundingClientRect(),
          b = document.querySelector('.d3-banner.show')?.getBoundingClientRect(),
          V = S.camera.position.constructor;
        if (!b) return 'no banner showing';
        const pts = [
            [-3, 8.75, -1.25],
            [3, 8.75, -1.25],
            [-3, 12.25, -1.25],
            [3, 12.25, -1.25],
            [0, 10, 0.75],
            [0, 8.5, 0],
          ].map(q => S.project(new V(...q))),
          box = {
            l: Math.min(...pts.map(p => p.x)),
            r: Math.max(...pts.map(p => p.x)),
            t: Math.min(...pts.map(p => p.y)),
            b: Math.max(...pts.map(p => p.y)),
          },
          ban = { l: b.left - st.left, r: b.right - st.left, t: b.top - st.top, b: b.bottom - st.top },
          overlap = ban.l < box.r && ban.r > box.l && ban.t < box.b && ban.b > box.t;
        return `"${document.querySelector('.d3-banner').textContent}": banner ${Math.round(ban.t)}-${Math.round(ban.b)} px, board/rim/net ${Math.round(box.t)}-${Math.round(box.b)} px of ${Math.round(st.height)}: ${overlap ? 'OVERLAP' : 'clear'}`;
      });
      await page.evaluate(() => window.__d.snap());
      const file = path.join(outDir, `${label}-result-${w}x${h}-${theme}-${level}-${how}.png`);
      await page.screenshot({ path: file });
      console.log(`${path.relative(root, file)}  ${clear}`);
    }
    if (errors.length) console.log('Page errors:\n' + errors.join('\n'));
    await page.close();
  } else if (mode === 'colive') {
    // the drill's own clock: each round waits in the page for its moment and presses then (Space, or a click on the
    // button for the last), so the timing is the drill's and not the harness's
    const [w, h] = String(args.size || '1280x800')
        .split('x')
        .map(Number),
      theme = args.theme || 'dark',
      level = args.level || 'medium';
    const { page, errors, firstFrame } = await openDrill({
      level,
      plan: 'defense',
      freeze: false,
      w,
      h,
      theme,
    });
    const lines = [`${w}x${h} ${theme} ${level}: first frame ${firstFrame} ms`];
    for (const [r, how] of [
      [0, 'hit'],
      [1, 'early'],
      [2, 'late'],
    ]) {
      const done = await page.evaluate(() => !!document.querySelector('.drill-result'));
      if (done) break;
      await page.waitForFunction(
        () => {
          // a new round (not the one pressed last), still in play
          const st = window.__kangsStage.cast.round();
          return st && st !== window.__lastRound && st.phase === 'play';
        },
        null,
        { timeout: 15000 },
      );
      await page.evaluate(() => (window.__lastRound = window.__kangsStage.cast.round()));
      const at = await page.evaluate(
        how =>
          new Promise(res => {
            const S = window.__kangsStage,
              st = S.cast.round(),
              rd = st.rd,
              target = { hit: rd.ideal, early: rd.catchT + 0.1, late: rd.ideal + rd.half + 0.08 }[how];
            const tick = () => {
              const rt = S.now() - st.t0;
              if (rt < target) return requestAnimationFrame(tick);
              if (how === 'late')
                document
                  .querySelector('.drill-go')
                  .dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
              else
                window.dispatchEvent(
                  new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }),
                );
              window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true }));
              res({ rt, ideal: rd.ideal, half: rd.half });
            };
            tick();
          }),
        how,
      );
      await page.waitForSelector('.d3-banner.show', { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(250); // the banner's fade-in
      const banner = await page.evaluate(() => document.querySelector('.d3-banner')?.textContent || '');
      // the banner against the board, the rim and the net as the camera sees them now (stage px, y down)
      const clear = await page.evaluate(() => {
        const S = window.__kangsStage,
          st = S.canvas.getBoundingClientRect(),
          el = document.querySelector('.d3-banner.show'),
          b = el?.getBoundingClientRect(),
          V = window.__kangsStage.camera.position.constructor,
          pts = [
            [-3, 8.75, -1.25],
            [3, 8.75, -1.25],
            [-3, 12.25, -1.25],
            [3, 12.25, -1.25],
            [0, 10, 0.75],
            [0, 8.5, 0],
          ].map(q => S.project(new V(...q)));
        if (!b) return 'no banner showing';
        const box = {
            l: Math.min(...pts.map(p => p.x)),
            r: Math.max(...pts.map(p => p.x)),
            t: Math.min(...pts.map(p => p.y)),
            b: Math.max(...pts.map(p => p.y)),
          },
          ban = { l: b.left - st.left, r: b.right - st.left, t: b.top - st.top, b: b.bottom - st.top };
        const overlap = ban.l < box.r && ban.r > box.l && ban.t < box.b && ban.b > box.t;
        return `banner ${Math.round(ban.t)}-${Math.round(ban.b)} px, board/rim/net ${Math.round(box.t)}-${Math.round(box.b)} px of ${Math.round(st.height)}: ${overlap ? 'OVERLAP' : 'clear'}`;
      });
      // (the result shows for about 1.6 s; a screenshot on a busy machine can take most of that: say if it missed it)
      await page.screenshot({
        path: path.join(outDir, `${label}-colive-${w}x${h}-${theme}-${level}-${r}-${how}.png`),
      });
      const still = await page.evaluate(() => !!document.querySelector('.d3-banner.show'));
      lines.push(
        `round ${r + 1} (${how}): pressed at ${at.rt.toFixed(3)} s, window ${(at.ideal - at.half).toFixed(2)}-${(at.ideal + at.half).toFixed(2)} -> "${banner}"; ${clear}${still ? '' : ' (the screenshot came after the banner went)'}`,
      );
      await page
        .waitForFunction(
          () => !document.querySelector('.d3-banner.show') || document.querySelector('.drill-result'),
          null,
          { timeout: 8000 },
        )
        .catch(() => {});
      await page.waitForTimeout(300);
    }
    await page.waitForSelector('.drill-result', { timeout: 8000 }).catch(() => {});
    const result = await page.evaluate(
      () => document.querySelector('.drill-result')?.textContent?.trim() || '(no result yet)',
    );
    lines.push(`result: ${result.replace(/\s+/g, ' ')}`);
    console.log(lines.join('\n'));
    console.log(errors.length ? 'Console errors:\n' + errors.join('\n') : 'No console errors.');
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
