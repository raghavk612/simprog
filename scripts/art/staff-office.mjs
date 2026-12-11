// node scripts/art/staff-office.mjs [--check[=dir]] ['{"pitch":22}']  → renders staff-office.html (the Staff page's
// office) with the installed Google Chrome through playwright-core, and writes the plate and each program upgrade's lit
// prop as WebP (Chrome encodes them) into public/images/ui/: staff-office.webp, staff-office-<key>.webp. Each lit
// layer is cut to its box in the plate's pixels, and the boxes are written into LIT in src/ui/views/staffScene.js,
// which places the layers. With --check nothing in the repo is written: the plate goes to dir (default the working
// folder) as staff-office.png, to look at, and the boxes are only printed.
// Options go as JSON over the defaults at the top of the page ('{"lit":"film,tutor"}' draws the check picture with
// those props lit). The repo is served over http so the page can read the Kangs mark into its textures.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { SCENE_W, SCENE_H } from '../../src/ui/views/staffScene.js';

const root = new URL('../..', import.meta.url).pathname;
const args = process.argv.slice(2);
const check = args.find(a => a.startsWith('--check'));
const opts = args.find(a => a.startsWith('{')) || '{}';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(root) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const { port } = server.address();
const opt = JSON.parse(opts),
  scale = opt.scale ?? 1.5,
  ew = opt.ew ?? SCENE_W, // the page's own defaults (ew, eh), which tests/staffScene.test.js holds to these
  eh = opt.eh ?? SCENE_H;
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({
  viewport: { width: Math.round(ew * scale), height: Math.round(eh * scale) },
});
let failed = false;
page.on('console', m => console.log('page:', m.text()));
page.on('pageerror', e => {
  failed = true;
  console.error('ERR', e.message);
});
const bytes = url => Buffer.from(url.split(',')[1], 'base64');
try {
  await page.goto(`http://127.0.0.1:${port}/scripts/art/staff-office.html#${encodeURIComponent(opts)}`);
  await page.waitForFunction(() => window.done, null, { timeout: 180000 });
  const out = await page.evaluate(() => window.out);
  if (check) {
    const file = path.join(check.split('=')[1] || '.', 'staff-office.png');
    fs.writeFileSync(file, bytes(out.png));
    console.log('wrote', file);
  } else {
    const dir = path.join(root, 'public/images/ui');
    const write = (name, url) => {
      const data = bytes(url);
      fs.writeFileSync(path.join(dir, name), data);
      console.log('wrote', name, `${(data.length / 1024).toFixed(1)} KB`);
    };
    write('staff-office.webp', out.plate);
    for (const [key, l] of Object.entries(out.lit)) write(`staff-office-${key}.webp`, l.url);
  }
  const boxes = Object.entries(out.lit)
    .map(([key, { x, y, w, h }]) => `  ${key}: { x: ${x}, y: ${y}, w: ${w}, h: ${h} },\n`)
    .join('');
  console.log(boxes);
  if (!check) {
    const view = path.join(root, 'src/ui/views/staffScene.js'),
      src = fs.readFileSync(view, 'utf8'),
      next = src.replace(/(export const LIT = \{\n)[\s\S]*?(\};)/, (_, a, b) => a + boxes + b);
    if (next === src && !src.includes(boxes)) throw Error('LIT not found in staffScene.js');
    fs.writeFileSync(view, next);
  }
} catch (e) {
  failed = true;
  console.error(e.message);
} finally {
  await browser.close();
  server.close();
}
if (failed) process.exit(1);
