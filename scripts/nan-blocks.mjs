// Safari's black blocks, reproduced in Chrome: a NaN pixel in the broadcast look's HDR scene image is spread by the post
// passes (bloom's mip chain, ambient occlusion, depth of field, the floor mirror's blur) into black squares and rectangles.
// Safari's Metal shaders make such NaNs on their own (fast math, 16-bit mediump); here a tiny mesh writes one on purpose
// (0/0 from a uniform, so the compiler cannot fold it). Renders High (or --level medium) and measures, per case, the area
// that goes dark against the same frame without the NaN:
//   title    - the title screen (the dribbler, the jib camera)
//   title-ao - a box the ambient occlusion pass sees with zero normals (the NaN is made inside the AO pass; High only)
//   game     - a live possession;  game-ao - the box there
//   dof      - the live frame with depth of field switched on through the look's setDof
//
//   node scripts/nan-blocks.mjs --out ui-shots/safari/before
//   node scripts/nan-blocks.mjs --out ui-shots/safari/after --compare ui-shots/safari/before
//   node scripts/nan-blocks.mjs --out ui-shots/safari/bypass --bypass   (the sanitize passes off; --compare against it
//   shows what they alone change in a normal frame: loading draws one random number more per material, so a run of the
//   code before the change starts the gym's random sway phases elsewhere and is no pixel-exact reference)
//   --show: ?nan=show (every caught value painted magenta)
//   --time 30: frame cost with the passes and guards on and off (?nan=off), in alternating blocks of 30 frames
//   options: --level high|medium  --size 960x600  --look '{"f":{"bloom":false}}' (window.__kangsLook overrides, src/broadcast.js)
// --compare also reports the largest per-pixel difference of the clean frames (a fix must not change a normal frame) and
// writes <out>/../nan-compare.png: before (left) and after (right), one row per case.
import fs from 'node:fs';
import path from 'node:path';
import {
  serve,
  launch,
  fixture,
  restage,
  openGym,
  takeOver,
  fullFrame,
  toGame,
  stagePlay,
} from './gym-harness.mjs';

const argv = process.argv.slice(2),
  opt = (k, d) => {
    const i = argv.indexOf(`--${k}`);
    return i < 0 ? d : argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : true;
  };
const out = opt('out', 'ui-shots/safari/run'),
  compare = opt('compare', null),
  size = String(opt('size', '960x600')).split('x').map(Number),
  level = opt('level', 'high'); // high: AO, DoF, bloom; medium: DoF only (the second sanitize pass only while DoF is on)
fs.mkdirSync(out, { recursive: true });

const srv = await serve('dev'),
  browser = await launch(),
  { save, event } = fixture(),
  result = { size, level, cases: {} };
try {
  const { page, context, errors } = await openGym(browser, srv.url, {
    level,
    save,
    size,
    before: holdLoop,
    look: opt('look') ? JSON.parse(opt('look')) : null, // broadcast-look overrides, e.g. '{"f":{"bloom":false}}'
  });
  await fullFrame(page);
  await takeOver(page);
  await page.evaluate(install);
  if (opt('bypass')) await page.evaluate(() => (window.__nanBypass = true));
  if (opt('show')) await page.evaluate(() => (window.__nanShow = true));
  await page.evaluate(reseed);
  // the title: one second in (the hero walks in), then the frame
  await page.evaluate(() => __gym.step(60, true));
  await shoot(page, 'title');
  await shoot(page, 'title-ao', { kind: 'ao' });
  // a live possession, 1.5 s in
  await toGame(page, null);
  await fullFrame(page);
  await page.evaluate(reseed);
  await stagePlay(page, restage(event, { kind: 'drive', outcome: 'made', points: 2 }), { mode: 'auto' });
  await page.evaluate(() => __gym.step(90, true));
  await shoot(page, 'game');
  await shoot(page, 'game-ao', { kind: 'ao' });
  await shoot(page, 'dof', { dof: true });
  // --time N: the cost of drawing the frame with the sanitize passes and guards on and off (?nan=off), alternating blocks of N frames in
  // the same page and the same live play, so the machine's drift falls on both alike
  if (opt('time')) {
    const n = +opt('time'),
      t = { on: [], off: [] };
    for (let k = 0; k < 4; k++)
      for (const m of k % 2 ? ['off', 'on'] : ['on', 'off']) {
        const r = await page.evaluate(
          ([m, n]) => {
            const a = window.__kangsArena,
              gl = a.renderer.getContext(),
              px = new Uint8Array(4),
              times = [];
            a.look.setNanMode(m);
            // the frame as drawn (all passes), synced with a 1-pixel read so the GPU's work is in the time
            for (let i = 0; i < n; i++) {
              const t0 = performance.now();
              a.look.render(a.camera);
              gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
              times.push(performance.now() - t0);
            }
            times.sort((x, y) => x - y);
            return { medianMs: times[n >> 1] };
          },
          [m, n],
        );
        t[m].push(r.medianMs);
      }
    await page.evaluate(() => window.__kangsArena.look.setNanMode('on'));
    const med = a => [...a].sort((x, y) => x - y)[a.length >> 1];
    result.time = { frames: n, on: t.on, off: t.off, medianOn: med(t.on), medianOff: med(t.off) };
    console.log(
      `frame time (${level}, ${size.join('x')}): on ${med(t.on).toFixed(1)} ms, off ${med(t.off).toFixed(1)} ms (block medians on ${t.on.map(v => v.toFixed(1))} / off ${t.off.map(v => v.toFixed(1))})`,
    );
  }
  if (errors.length) console.warn(`page errors\n  ${errors.join('\n  ')}`);
  if (compare) await compareWith(page, compare);
  await context.close();
} finally {
  await browser.close();
  await srv.close();
}
fs.writeFileSync(`${out}/summary.json`, JSON.stringify(result, null, 1) + '\n');
console.log(JSON.stringify(result, null, 1));

async function shoot(page, name, o = {}) {
  const r = await page.evaluate(o => __nan.shoot(o), o);
  for (const k of ['clean', 'nan'])
    fs.writeFileSync(`${out}/${name}-${k}.png`, Buffer.from(r[k].split(',')[1], 'base64'));
  delete r.clean;
  delete r.nan;
  result.cases[name] = r;
  console.log(
    `${name}: dark area ${r.dark} px (${((r.dark / (size[0] * size[1])) * 100).toFixed(3)}% of the frame, box ${r.box}), the mesh covers ${r.mesh} px; clean2 ${r.clean2}; scene image: max ${r.hdrMax}, non-finite ${r.hdrBadClean} clean / ${r.hdrBad} with the mesh, negative ${r.hdrNegClean}`,
  );
}

async function compareWith(page, dir) {
  const png = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  const names = Object.keys(result.cases);
  const res = await page.evaluate(
    async ([pairs]) => {
      const load = src =>
        new Promise((ok, no) => {
          const i = new Image();
          i.onload = () => ok(i);
          i.onerror = no;
          i.src = src;
        });
      const px = img => {
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0);
        return x.getImageData(0, 0, c.width, c.height).data;
      };
      const diffs = {},
        rows = [];
      for (const p of pairs) {
        const [bc, ac, bn, an] = await Promise.all(
          [p.beforeClean, p.afterClean, p.beforeNan, p.afterNan].map(load),
        );
        const a = px(bc),
          b = px(ac);
        let max = 0,
          n = 0,
          sum = 0;
        for (let i = 0; i < a.length; i += 4)
          for (let k = 0; k < 3; k++) {
            const d = Math.abs(a[i + k] - b[i + k]);
            if (d > max) max = d;
            if (d) n++;
            sum += d;
          }
        diffs[p.name] = {
          maxDiff: max,
          changedChannels: n,
          meanDiff: +(sum / ((a.length / 4) * 3)).toFixed(5),
        };
        rows.push([bn, an]);
      }
      const w = rows[0][0].width,
        h = rows[0][0].height,
        c = document.createElement('canvas');
      c.width = w * 2 + 8;
      c.height = rows.length * (h + 8) - 8;
      const x = c.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, c.width, c.height);
      rows.forEach(([b, a], i) => {
        x.drawImage(b, 0, i * (h + 8));
        x.drawImage(a, w + 8, i * (h + 8));
      });
      return { diffs, sheet: c.toDataURL('image/png') };
    },
    [
      names.map(n => ({
        name: n,
        beforeClean: png(`${dir}/${n}-clean.png`),
        afterClean: png(`${out}/${n}-clean.png`),
        beforeNan: png(`${dir}/${n}-nan.png`),
        afterNan: png(`${out}/${n}-nan.png`),
      })),
    ],
  );
  result.cleanVs = { dir, ...res.diffs };
  const sheet = path.join(path.dirname(out), 'nan-compare.png');
  fs.writeFileSync(sheet, Buffer.from(res.sheet.split(',')[1], 'base64'));
  console.log(`clean frames against ${dir}: ${JSON.stringify(res.diffs)}; wrote ${sheet}`);
}

/* In the page: __nan.shoot({dof}) draws the current state twice, without and with a NaN-writing mesh, and measures. */
async function install() {
  const a = window.__kangsArena,
    r = a.renderer,
    url = performance
      .getEntriesByType('resource')
      .map(e => e.name)
      .find(n => /\/three\.js(\?|$)/.test(n)),
    THREE = await import(url);
  const nanMat = new THREE.ShaderMaterial({
    uniforms: { zero: { value: 0 } },
    vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float zero; void main(){ gl_FragColor = vec4(vec3(zero / zero), 1.0); }',
  });
  const flagMat = new THREE.MeshBasicMaterial({ color: 0xff00ff, toneMapped: false });
  // two specks: one in the air in front of the camera, one just over the court (it shows in the floor mirror on High)
  const geo = new THREE.SphereGeometry(1, 8, 6),
    specks = [new THREE.Mesh(geo, nanMat), new THREE.Mesh(geo, nanMat)];
  for (const m of specks) {
    m.layers.enable(2); // REFLECTED in src/broadcast.js
    m.frustumCulled = false;
  }
  const dir = new THREE.Vector3(),
    grab2d = () => {
      const c = document.createElement('canvas');
      c.width = r.domElement.width;
      c.height = r.domElement.height;
      const x = c.getContext('2d');
      x.drawImage(r.domElement, 0, 0);
      return x.getImageData(0, 0, c.width, c.height).data;
    };
  // the HDR scene image as the RenderPass left it (read when the depth grab runs, right after it)
  const hdr = () => {
    const grab = a.look.composer?.passes.find(p => p.constructor.name === 'DepthGrab');
    if (!grab) return { max: null, bad: null };
    const old = grab.render;
    let res = null;
    grab.render = function (rr, w, read) {
      old.call(this, rr, w, read);
      const W = read.width,
        H = read.height,
        buf = new Uint16Array(W * H * 4);
      rr.readRenderTargetPixels(read, 0, 0, W, H, buf);
      let max = 0,
        bad = 0,
        neg = 0;
      for (let i = 0; i < buf.length; i++) {
        if ((i & 3) === 3) continue;
        const v = THREE.DataUtils.fromHalfFloat(buf[i]);
        if (!Number.isFinite(v)) bad++;
        else if (v > max) max = v;
        else if (v < 0) neg++;
      }
      res = { max: +max.toFixed(3), bad, neg };
    };
    try {
      a.look.render(a.camera);
    } finally {
      grab.render = old;
    }
    return res;
  };
  // a box the AO pass sees with zero normals (its own material ignores normals, so only the AO path meets the NaN):
  // MeshNormalMaterial normalises a zero normal to NaN in the HalfFloat normal buffer, as Safari can on a crease
  const box = new THREE.BoxGeometry(1, 1, 1),
    flat = box.clone();
  flat.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute(new Float32Array(box.attributes.normal.count * 3), 3),
  );
  const aoMesh = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: 0x9a8f86 }));
  aoMesh.frustumCulled = false;
  const draw = () => a.look.render(a.camera);
  window.__nan = {
    /* kind 'speck': two specks that write 0/0; 'ao': the zero-normal box (the NaN is made inside the AO pass) */
    shoot({ dof = false, kind = 'speck' } = {}) {
      // --bypass: the sanitize passes and guards off (same build, same random draws): ?nan=off at run time
      if (window.__nanBypass) {
        if (a.look.setNanMode) a.look.setNanMode('off');
        else
          for (const p of a.look.composer?.passes || [])
            if (p.constructor.name === 'SanitizePass') p.enabled = false;
      }
      if (window.__nanShow) a.look.setNanMode('show');
      a.camera.updateMatrixWorld();
      a.camera.getWorldDirection(dir);
      const p0 = a.camera.position.clone().addScaledVector(dir, 4);
      specks[0].position.copy(p0);
      specks[0].scale.setScalar(0.012);
      // over the court, 6 m in front of the camera's foot (clamped to the court)
      const p1 = a.camera.position.clone().addScaledVector(dir, 7);
      p1.set(Math.max(-13, Math.min(13, p1.x)), 0.35, Math.max(-6, Math.min(6, p1.z)));
      specks[1].position.copy(p1);
      specks[1].scale.setScalar(0.02);
      aoMesh.position.copy(a.camera.position).addScaledVector(dir, 6);
      aoMesh.position.y = Math.max(0.3, aoMesh.position.y - 0.6);
      aoMesh.scale.setScalar(0.6);
      const mats = kind === 'ao' ? null : specks.map(m => m.material);
      const show = on => {
        if (kind === 'ao') {
          aoMesh.geometry = on ? flat : box;
          a.scene.add(aoMesh);
        } else for (const m of specks) on ? a.scene.add(m) : a.scene.remove(m);
      };
      const hide = () => {
        a.scene.remove(aoMesh);
        for (const m of specks) a.scene.remove(m);
      };
      // depth of field through the look's own setDof (focused 2 m ahead: the background and the specks blur), so the
      // second sanitize pass is switched by it as in play
      const ahead = a.camera.position.clone().addScaledVector(dir, 2);
      if (dof) for (let i = 0; i < 3; i++) a.look.setDof(ahead, 2, 10);
      const clean2 = a.look.clean2 ? a.look.clean2.enabled : null;
      show(false);
      const h = hdr();
      draw();
      const cleanPx = grab2d(),
        clean = r.domElement.toDataURL('image/png');
      show(true);
      const hb = hdr();
      draw();
      const nanPx = grab2d(),
        nan = r.domElement.toDataURL('image/png');
      // the mesh's own footprint: drawn in flat magenta, sharp (depth of field off for it)
      const d = a.look.dof,
        dofWas = d?.enabled;
      if (d) d.enabled = false;
      if (kind === 'ao') aoMesh.material.color.set(0xff00ff);
      else for (const m of specks) m.material = flagMat;
      draw();
      const flagPx = grab2d();
      if (d) d.enabled = dofWas;
      if (kind === 'ao') aoMesh.material.color.set(0x9a8f86);
      else specks.forEach((m, i) => (m.material = mats[i]));
      hide();
      if (dof) for (let i = 0; i < 3; i++) a.look.setDof(null, 0, 10);
      if (window.__nanBypass || window.__nanShow) a.look.setNanMode?.('on');
      draw();
      const W = r.domElement.width,
        lum = (p, i) => 0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2];
      let dark = 0,
        mesh = 0,
        x0 = 1e9,
        y0 = 1e9,
        x1 = -1,
        y1 = -1;
      for (let i = 0; i < nanPx.length; i += 4) {
        const isMesh = flagPx[i] > 200 && flagPx[i + 1] < 80 && flagPx[i + 2] > 200;
        if (isMesh) mesh++;
        // darkened: under a third of the clean frame's brightness, where the clean frame was not near black itself
        const lc = lum(cleanPx, i),
          ln = lum(nanPx, i);
        if (lc > 12 && ln < lc / 3) {
          dark++;
          const px = (i / 4) % W,
            py = Math.floor(i / 4 / W);
          x0 = Math.min(x0, px);
          y0 = Math.min(y0, py);
          x1 = Math.max(x1, px);
          y1 = Math.max(y1, py);
        }
      }
      return {
        dark,
        mesh,
        box: dark ? `${x1 - x0 + 1}x${y1 - y0 + 1} at ${x0},${y0}` : 'none',
        hdrMax: h.max,
        hdrBadClean: h.bad,
        hdrNegClean: h.neg,
        hdrBad: hb.bad,
        clean2,
        clean,
        nan,
      };
    },
  };
}

/* The random numbers restart (loading draws an uneven number of them: three.js ids, one more for every material a change
   adds), so two runs, before and after a change, see the same frames (as scripts/arena-trace.mjs). */
function reseed() {
  let seed = 12345;
  Math.random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
}

/* Before the page loads: the gym never runs a frame on its own; this script steps every frame (as scripts/pview-lens.mjs). */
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
