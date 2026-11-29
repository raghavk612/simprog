// How well the Kangs stand out from what is behind them at gym distance: the Auto camera (the broadcast view) at the fixed
// moments of scripts/players-shots.mjs, and the cameras of the contact sheet's `broadcast` row (scripts/sheet-cams.mjs),
// Game day opened through the UI. Each moment is drawn as the player sees it, then once more as a mask (each player in a
// flat colour of his own, nothing else drawn), and per Kangs player in the frame:
//   playerY   the mean relative luminance (linear, 0..1) of his pixels (his edge pixels included)
//   ringY     the mean relative luminance of a ring of RING pixels round him (desktop 6 px; on any player excluded)
//   contrast  |log2(playerY / ringY)|: how many stops apart he and his surroundings are (the same for a dark player on
//             a light floor and a light one on a dark wall)
//   edge      the same for the pixels within 2 px inside his outline against the ring (what the outline reads as)
// Prints the Kangs' mean per view and size, and writes JSON with --out.
//   node scripts/player-contrast.mjs [--level medium] [--sizes desktop,phone] [--views auto,broadcast] [--out file.json]
// Use flock /tmp/kangs-browser.lock when another job shares the machine.
import fs from 'node:fs';
import path from 'node:path';
import { root, serve, launch, fixture, openGym, takeOver, toGame, forceLevel } from './gym-harness.mjs';
import { HOME, even } from './sheet-cams.mjs';

const argv = process.argv.slice(2),
  opt = (k, d) => {
    const i = argv.indexOf(`--${k}`);
    return i < 0 ? d : argv[i + 1];
  },
  level = opt('level', 'medium'),
  sizes = opt('sizes', 'desktop,phone').split(','),
  views = opt('views', 'auto,broadcast').split(','),
  out = opt('out');
// the ring: 6 px on the desktop (1x); the phone draws at 1.5x (Medium's pixel ratio on a 2x screen), so 9 device pixels
const SIZES = {
    desktop: { size: [1440, 900], dpr: 1, ring: 6 },
    phone: { size: [390, 844], dpr: 2, ring: 9 },
  },
  AUTO = [0.8, 2.2, 3.6, 5.9, 7.6];

/* In the page: the frame, then the mask, then the numbers. */
function measure(ring) {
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
  // the mask: player k in rgb(255, 10 + 20k, 0), all else hidden (the classic figures are drawn by their instanced batch:
  // their own meshes are on a hidden layer, so the batch is coloured per instance instead)
  const saved = [],
    inPlayer = new Map();
  a.people.forEach((p, k) => p.traverse(o => inPlayer.set(o, k)));
  const flat = css => {
    const m = a.capMat.clone();
    m.map = null;
    m.color.setStyle(css);
    return m;
  };
  const batch = [];
  a.scene.traverse(o => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite)) return;
    const k = inPlayer.get(o);
    saved.push([o, o.visible, o.material]);
    if (o.isInstancedMesh && a.classicBatch?.meshes?.includes(o)) {
      batch.push(o);
      o.material = flat('#ffffff');
    } else if (k == null) o.visible = false;
    else o.material = flat(`rgb(255, ${10 + 20 * k}, 0)`);
  });
  // the batch's instances in the order its update wrote them: the classic players in view, in people order
  const colours = [];
  for (const im of batch) {
    colours.push(im.instanceColor.array.slice());
    const order = a.people.filter(p => p.userData.body?.style === 'classic' && p.visible);
    for (let n = 0; n < im.count; n++) {
      const k = a.people.indexOf(order[n]);
      im.instanceColor.setXYZ(n, 1, (10 + 20 * k) / 255, 0);
    }
    im.instanceColor.needsUpdate = true;
  }
  const bg = a.scene.background,
    fog = a.scene.fog,
    clear = a.renderer.getClearColor(a.capMat.color.clone()),
    alpha = a.renderer.getClearAlpha(),
    tone = a.renderer.toneMapping;
  a.scene.background = null;
  a.scene.fog = null;
  a.renderer.toneMapping = 0;
  a.renderer.setClearColor(0x000000, 1);
  a.renderer.setRenderTarget(null);
  a.renderer.render(a.scene, a.camera);
  const mask = grab();
  for (const [o, v, m] of saved) {
    if (o.material !== m) o.material.dispose();
    o.visible = v;
    o.material = m;
  }
  batch.forEach((im, j) => {
    im.instanceColor.array.set(colours[j]);
    im.instanceColor.needsUpdate = true;
  });
  a.renderer.toneMapping = tone;
  a.scene.background = bg;
  a.scene.fog = fog;
  a.renderer.setClearColor(clear, alpha);
  // who: -1 nothing, -2 a player's edge (blended), k player k (clearly inside)
  const who = new Int8Array(W * H).fill(-1);
  for (let i = 0; i < W * H; i++) {
    const r = mask[i * 4],
      gg = mask[i * 4 + 1],
      b = mask[i * 4 + 2];
    if (r < 8 && gg < 8 && b < 8) continue;
    const k = Math.round((gg - 10) / 20);
    who[i] = r > 235 && b < 20 && k >= 0 && k < 10 && Math.abs(gg - (10 + 20 * k)) <= 5 ? k : -2;
  }
  const lin = v => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4),
    Y = i => 0.2126 * lin(frame[i * 4]) + 0.7152 * lin(frame[i * 4 + 1]) + 0.0722 * lin(frame[i * 4 + 2]);
  const players = [];
  for (let k = 0; k < 5; k++) {
    let n = 0,
      sy = 0,
      en = 0,
      ey = 0,
      rn = 0,
      ry = 0,
      box = [W, H, 0, 0];
    const seen = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) {
      if (who[i] !== k) continue;
      n++;
      sy += Y(i);
      const x0 = i % W,
        y0 = (i / W) | 0;
      box = [Math.min(box[0], x0), Math.min(box[1], y0), Math.max(box[2], x0), Math.max(box[3], y0)];
      let edge = false;
      for (let dy = -ring; dy <= ring; dy++)
        for (let dx = -ring; dx <= ring; dx++) {
          const x = x0 + dx,
            y = y0 + dy;
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const d2 = dx * dx + dy * dy,
            j = y * W + x;
          if (who[j] === -1 && d2 <= 4) edge = true;
          if (d2 > ring * ring || who[j] !== -1 || seen[j]) continue;
          seen[j] = 1;
          rn++;
          ry += Y(j);
        }
      if (edge) (en++, (ey += Y(i)));
    }
    if (n < 20 || rn < 20 || en < 4) continue;
    players.push({
      k,
      box,
      lod: a.people[k].userData.body?.lodLevel || 0,
      pixels: n,
      playerY: sy / n,
      ringY: ry / rn,
      edgeY: ey / en,
    });
  }
  return players;
}

const mean = a => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN),
  stops = (p, r) => Math.abs(Math.log2(Math.max(p, 1e-4) / Math.max(r, 1e-4))),
  sum = list => ({
    samples: list.length,
    pixels: Math.round(mean(list.map(r => r.pixels))),
    playerY: +mean(list.map(r => r.playerY)).toFixed(4),
    ringY: +mean(list.map(r => r.ringY)).toFixed(4),
    edgeY: +mean(list.map(r => r.edgeY)).toFixed(4),
    contrast: +mean(list.map(r => stops(r.playerY, r.ringY))).toFixed(4),
    edge: +mean(list.map(r => stops(r.edgeY, r.ringY))).toFixed(4),
  });
const srv = await serve('dev'),
  browser = await launch(),
  { save, event } = fixture(),
  result = { level, ring: SIZES, moments: AUTO, runs: {} };
// one page: the live Auto camera at the fixed moments, or the contact sheet's broadcast rows (scripts/contact-sheet.mjs:
// the Auto camera on the drive possession, each play at even(0.3, 4.3) of its clip, drawn at 640 x 480)
async function run(name, { size, dpr, ring }, stage) {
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
  const rows = await stage(page, ring);
  if (errors.length) console.warn(`${name}: page errors\n  ${errors.join('\n  ')}`);
  await context.close();
  const s = sum(rows);
  result.runs[name] = { ...s, rows };
  console.log(`${level} ${name.padEnd(17)} ${JSON.stringify(s)}`);
}
try {
  if (views.includes('auto'))
    for (const sz of sizes)
      await run(`auto-${sz}`, SIZES[sz], async (page, ring) => {
        await page.evaluate(e => {
          const a = window.__kangsArena;
          a.clear();
          a.setView('auto');
          a.play(e, { replay: false });
          a.speed = 1;
          window.__gym.setDt(1 / 60);
        }, event);
        const rows = [];
        for (const t of AUTO) {
          await page.evaluate(t => window.__gym.until(x => x.playTime >= t, 3000, true), t);
          for (const p of await page.evaluate(measure, ring)) rows.push({ t, ...p });
        }
        return rows;
      });
  if (views.includes('broadcast'))
    await run('broadcast-sheet', { size: [640, 480], dpr: 1, ring: 6 }, async (page, ring) => {
      const rows = [];
      for (const clipIndex of [0, 1])
        for (const m of even(0.3, 4.3)) {
          await page.evaluate(
            ([e, plays, clipIndex, m, first]) => {
              const a = window.__kangsArena,
                g = window.__gym,
                start = clipIndex * 4.4;
              if (first) {
                a.clear();
                a.setView('auto');
                a.userMoved = true;
                a.play({ ...e, plays: e.plays.map((p, i) => ({ ...p, ...plays[i] })) }, { replay: false });
                a.speed = 1;
                g.setDt(1 / 60);
                g.until(x => !x.transit && x.playTime >= start && x.clipIndex === clipIndex, 3000, true);
              }
              g.until(x => !x.transit && x.playTime >= start + m, 3000, true);
            },
            [event, HOME('drive'), clipIndex, m, m === even(0.3, 4.3)[0]],
          );
          for (const p of await page.evaluate(measure, ring)) rows.push({ clipIndex, t: m, ...p });
        }
      return rows;
    });
} finally {
  await browser.close();
  await srv.close();
}
if (out) {
  fs.mkdirSync(path.dirname(path.resolve(root, out)), { recursive: true });
  fs.writeFileSync(path.resolve(root, out), JSON.stringify(result, null, 1));
  console.log(`-> ${out}`);
}
