// How dark the hair and how red the skin read in the face close-ups: the live captures face-handler and visitor-face of
// scripts/players-shots.mjs (the same plays, moments and cameras), drawn as a person sees them, then once more as a mask
// (every player mesh in a flat colour: hair, the head's skin and the rest apart, nothing else drawn). Per capture:
//   hairY    the mean relative luminance (0..1, linear) of the hair pixels of every player in the frame
//   skin     the mean colour of the head's skin pixels: CIE L*a*b*, chroma and hue angle (a lower hue is redder)
// Prints a table and writes JSON with --out.
//   node scripts/hair-luminance.mjs [--level medium] [--sizes desktop,phone] [--out ui-shots/hair-luminance.json]
// Use flock /tmp/kangs-browser.lock when another job shares the machine.
import fs from 'node:fs';
import { serve, launch, fixture, openGym, takeOver, toGame, forceLevel } from './gym-harness.mjs';
import { HOME, sideCam } from './sheet-cams.mjs';

const argv = process.argv.slice(2),
  opt = (k, d) => {
    const i = argv.indexOf(`--${k}`);
    return i < 0 ? d : argv[i + 1];
  },
  level = opt('level', 'medium'),
  sizes = opt('sizes', 'desktop,phone').split(','),
  out = opt('out');
const SIZES = { desktop: { size: [1440, 900], dpr: 1 }, phone: { size: [390, 844], dpr: 2 } };

/* The two face shots of players-shots.mjs closeShots. */
function shots(base) {
  const drive = HOME('drive'),
    at = (plays, ci) => ({ ...base.plays[ci], ...plays[ci] }),
    cam = (plays, ci, subject, m, o) => sideCam(at(plays, ci), subject, [m], o);
  return [
    {
      name: 'face-handler',
      plays: drive,
      clipIndex: 0,
      subject: 0,
      m: 1.2,
      camera: cam(drive, 0, 0, 1.2, { dist: 1.9, angle: 70, height: 1.6, aimY: 1.35 }),
    },
    {
      name: 'visitor-face',
      plays: drive,
      clipIndex: 1,
      subject: 5,
      m: 0.8,
      camera: cam(drive, 1, 5, 0.8, { dist: 1.9, angle: 60, height: 1.6, aimY: 1.4, face: true }),
    },
  ];
}

/* In the page: the frame, then the mask, then the numbers. */
function measure() {
  const a = window.__kangsArena,
    g = window.__gym,
    src = a.renderer.domElement,
    W = src.width,
    H = src.height,
    grab = () => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const x = c.getContext('2d');
      x.drawImage(src, 0, 0);
      return x.getImageData(0, 0, W, H).data;
    };
  g.setDt(0);
  a.frame();
  g.setDt(1 / 60);
  const frame = grab();
  const saved = [],
    inPlayer = new Set();
  a.people.forEach(p => p.traverse(o => inPlayer.add(o)));
  const flat = css => {
    const m = a.capMat.clone();
    m.map = null;
    m.color.setStyle(css);
    return m;
  };
  // hair red, the head's skin green, the rest of a player blue
  a.scene.traverse(o => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
    saved.push([o, o.visible, o.material]);
    if (!inPlayer.has(o)) o.visible = false;
    else {
      const hair = o.material?.name === 'hair',
        head = o.name === 'head_mesh';
      o.material = flat(hair ? 'rgb(255,0,0)' : head ? 'rgb(0,255,0)' : 'rgb(0,0,255)');
    }
  });
  const bg = a.scene.background,
    fog = a.scene.fog,
    clear = a.renderer.getClearColor(a.capMat.color.clone()),
    alpha = a.renderer.getClearAlpha();
  a.scene.background = null;
  a.scene.fog = null;
  a.renderer.setClearColor(0x000000, 1);
  a.renderer.setRenderTarget(null);
  a.renderer.render(a.scene, a.camera);
  const mask = grab();
  for (const [o, v, m] of saved) {
    if (o.material !== m) o.material.dispose();
    o.visible = v;
    o.material = m;
  }
  a.scene.background = bg;
  a.scene.fog = fog;
  a.renderer.setClearColor(clear, alpha);
  const lin = v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  let hn = 0,
    hy = 0,
    sn = 0,
    sr = 0,
    sg = 0,
    sb = 0;
  for (let i = 0; i < W * H; i++) {
    const r = mask[i * 4],
      gg = mask[i * 4 + 1],
      b = mask[i * 4 + 2];
    // only pixels clearly inside one class (edges blend with the black background)
    const R = lin(frame[i * 4]),
      G = lin(frame[i * 4 + 1]),
      B = lin(frame[i * 4 + 2]);
    if (r > 245 && gg < 10 && b < 10) (hn++, (hy += 0.2126 * R + 0.7152 * G + 0.0722 * B));
    else if (gg > 245 && r < 10 && b < 10) (sn++, (sr += R), (sg += G), (sb += B));
  }
  return {
    hairPixels: hn,
    hairY: hn ? hy / hn : NaN,
    skinPixels: sn,
    skinRgb: sn ? [sr / sn, sg / sn, sb / sn] : null,
  };
}

const lab = ([r, g, b]) => {
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116),
    x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047),
    y = f(0.2126 * r + 0.7152 * g + 0.0722 * b),
    z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
};

const srv = await serve('dev'),
  browser = await launch(),
  { save, event } = fixture(),
  list = shots(event),
  rows = [];
try {
  for (const sz of sizes) {
    const { size, dpr } = SIZES[sz];
    const { page, context, errors } = await openGym(browser, srv.url, {
      level,
      players: 'athletes',
      save,
      size,
      dpr,
    });
    await page.addStyleTag({ content: '.perf-hud{display:none!important}' });
    await takeOver(page);
    await toGame(page, null);
    await forceLevel(page, level);
    for (const c of list) {
      await page.evaluate(
        ([e, c]) => {
          const a = window.__kangsArena,
            g = window.__gym,
            ev = { ...e, plays: e.plays.map((p, i) => ({ ...p, ...c.plays[i] })) };
          a.clear();
          a.setView('court');
          a.userMoved = true;
          a.play(ev, { replay: false });
          a.speed = 1;
          g.setDt(1 / 60);
          a.controls.maxPolarAngle = Math.PI * 0.499;
          a.controls.minDistance = 0.5;
          const start = c.clipIndex * 4.4;
          g.until(x => !x.transit && x.playTime >= start && x.clipIndex === c.clipIndex, 3000, true);
          g.until(x => !x.transit && x.playTime >= start + c.m, 3000, true);
          if (c.camera.follow) {
            const p = a.people[c.subject].position,
              o = c.camera.offset;
            a.camera.position.set(p.x + o[0], c.camera.aimY + o[1], p.z + o[2]);
            a.controls.target.set(p.x, c.camera.aimY, p.z);
          } else {
            a.camera.position.set(...c.camera.position);
            a.controls.target.set(...c.camera.target);
          }
          a.controls.update();
        },
        [event, c],
      );
      const m = await page.evaluate(measure),
        L = m.skinRgb && lab(m.skinRgb);
      rows.push({
        size: sz,
        shot: c.name,
        hairPixels: m.hairPixels,
        hairY: +m.hairY.toFixed(4),
        skinPixels: m.skinPixels,
        skinLab: L && L.map(v => +v.toFixed(1)),
        skinChroma: L && +Math.hypot(L[1], L[2]).toFixed(1),
        skinHue: L && +((Math.atan2(L[2], L[1]) * 180) / Math.PI).toFixed(1),
      });
    }
    if (errors.length) console.warn(`${sz}: page errors\n  ${errors.join('\n  ')}`);
    await context.close();
  }
} finally {
  await browser.close();
  await srv.close();
}
const meanHair = rows.reduce((s, r) => s + r.hairY, 0) / rows.length;
for (const r of rows)
  console.log(
    `${level} ${r.size.padEnd(7)} ${r.shot.padEnd(13)} hair ${r.hairY.toFixed(4)} (${r.hairPixels} px)  skin L*a*b* ${r.skinLab?.join(', ')} chroma ${r.skinChroma} hue ${r.skinHue}`,
  );
console.log(`mean hair luminance ${meanHair.toFixed(4)}`);
if (out)
  fs.writeFileSync(out, JSON.stringify({ level, rows, meanHair: +meanHair.toFixed(4) }, null, 1) + '\n');
