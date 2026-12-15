// node scripts/art/kit-room.mjs [--check[=dir]] ['{"bloom":0.5}']  → renders kit-room.html (the Jerseys page's kit
// wall) with the installed Google Chrome through playwright-core, and writes the plate as WebP (Chrome encodes it)
// to public/images/ui/kit-room.webp. With --check nothing in the repo is written: the plate goes to dir (default the
// working folder) as kit-room.png, to look at. Options go as JSON over the defaults at the top of the page. The repo
// is served over http so the page can read the Kangs mark and the game's own jerseys (src/jerseys.js) into its
// textures.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { SCENE_W, SCENE_H } from '../../src/ui/views/kitScene.js';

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
  ew = opt.ew ?? SCENE_W, // the page's own defaults (ew, eh), which tests/kitScene.test.js holds to these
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
  await page.goto(`http://127.0.0.1:${port}/scripts/art/kit-room.html#${encodeURIComponent(opts)}`);
  await page.waitForFunction(() => window.done, null, { timeout: 180000 });
  const out = await page.evaluate(() => window.out);
  const file = check
      ? path.join(check.split('=')[1] || '.', 'kit-room.png')
      : path.join(root, 'public/images/ui/kit-room.webp'),
    data = bytes(check ? out.png : out.plate);
  fs.writeFileSync(file, data);
  console.log('wrote', file, `${(data.length / 1024).toFixed(1)} KB`);
} catch (e) {
  failed = true;
  console.error(e.message);
} finally {
  await browser.close();
  server.close();
}
if (failed) process.exit(1);
