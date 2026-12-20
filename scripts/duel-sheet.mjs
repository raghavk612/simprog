// Deterministic 1v1 pose review, through the real Prep page and the application renderer.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import { buildSaves } from './fixtures.mjs';
import * as E from '../src/engine.js';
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
  kind = 'duel',
  label = args.label || 'now',
  outDir = path.join(root, 'ui-shots', 'drill-duel');
fs.mkdirSync(outDir, { recursive: true });
const saves = buildSaves(root);
E.endBreak(saves.pre);

const server = await createServer({ root, logLevel: 'error', server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await chromium.launch({
  channel: 'chrome',
  timeout: 60000,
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
      { lightTheme: theme === 'light', graphics: level, players: 'athletes', reducedMotion: !!args.reduced },
      seed,
      spot,
    ],
  );
  await page.goto(url, { timeout: 60000 });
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

const save = async (page, name, full = false) => {
  const file = path.join(outDir, `${label}-${name}.png`);
  if (full) await page.screenshot({ path: file });
  else
    fs.writeFileSync(
      file,
      Buffer.from((await page.evaluate(() => window.__d.snap())).split(',')[1], 'base64'),
    );
  console.log(file);
};
try {
  const { page, errors } = await openDrill({ w: 1280, h: 900, level: args.level || 'medium' });
  await page.evaluate(async () => {
    const D = await import('/src/drillduel.js'),
      S = window.__kangsStage;
    window.__duelReview = {
      reset() {
        Object.assign(S.duel, D.createDuel());
        S.cast.defender.root.visible = true;
      },
      move(name) {
        this.reset();
        D.useSkill(S.duel, name, 1);
        this.step(0);
      },
      step(sec) {
        const n = Math.round(sec * 240);
        if (!n) for (const f of S.ticks) f(window.__d.t, 0);
        for (let i = 0; i < n; i++) for (const f of S.ticks) f(window.__d.t + i / 240, 1 / 240);
        S.renderer.render(S.scene, S.camera);
      },
      close() {
        const p = S.cast.shooter.root.position;
        S.cast.defender.root.visible = false;
        S.camera.fov = 36;
        S.camera.updateProjectionMatrix();
        S.camera.position.set(p.x + 7, 4.3, p.z - 9);
        S.camera.lookAt(p.x, 3.35, p.z);
      },
      court() {
        S.camera.fov = 46;
        S.camera.updateProjectionMatrix();
        S.camera.position.set(0, 26, 44);
        S.camera.lookAt(0, 3.2, 12);
      },
      dunk() {
        this.reset();
        S.duel.player.x = 2;
        S.duel.player.z = 3;
        S.duel.defender.x = -12;
        D.tryDunk(S.duel);
      },
      block() {
        this.reset();
        D.startCharge(S.duel);
        this.step(0.845);
        D.releaseShot(S.duel);
      },
    };
  });
  await save(page, 'court', true);
  for (const move of ['crossover', 'spin', 'stepback', 'between', 'behind', 'hesitation', 'pumpfake']) {
    await page.evaluate(name => window.__duelReview.move(name), move);
    for (let i = 0; i < 5; i++) {
      await page.evaluate(
        ([name, i]) => {
          const review = window.__duelReview,
            S = window.__kangsStage;
          if (i > 0) review.step(S.duel.skill.duration * 0.235);
          review.close();
          S.renderer.render(S.scene, S.camera);
        },
        [move, i],
      );
      await save(page, `${move}-${i}`);
    }
  }
  await page.evaluate(() => {
    window.__duelReview.block();
    window.__duelReview.court();
  });
  for (let i = 0; i < 5; i++) {
    await page.evaluate(i => {
      const r = window.__duelReview;
      r.step(i ? 0.06 : 0.32);
      r.court();
    }, i);
    await save(page, `block-${i}`);
  }
  await page.evaluate(() => window.__duelReview.dunk());
  for (let i = 0; i < 6; i++) {
    await page.evaluate(i => {
      const r = window.__duelReview,
        S = window.__kangsStage;
      r.step(i ? 0.13 : 0.01);
      const p = S.cast.shooter.root.position;
      S.camera.position.set(p.x + 10, 5.5, p.z + 10);
      S.camera.fov = 46;
      S.camera.updateProjectionMatrix();
      S.camera.lookAt(0, 6, 0);
    }, i);
    await save(page, `dunk-${i}`);
  }
  console.log(
    JSON.stringify(
      await page.evaluate(() => ({
        block: window.__kangsStage.duel.attempt?.block,
        reach: window.__kangsStage.cast.defenderReach,
        phase: window.__kangsStage.duel.phase,
      })),
      null,
      2,
    ),
  );
  if (errors.length) throw Error(errors.join('\n'));
  await page.close();
} finally {
  await browser.close();
  await server.close();
}
