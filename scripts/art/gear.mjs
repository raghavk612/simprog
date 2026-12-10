// node scripts/art/gear.mjs [outDir]  → renders gear.html (the Gear page's 3D pieces) with the installed Google Chrome
// through playwright-core and writes each piece's turntable strip as <outDir>/<key>.webp (default public/images/gear).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = new URL('../..', import.meta.url).pathname;
const outDir = process.argv[2] || path.join(root, 'public/images/gear');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(root) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const { port } = server.address();
const b = await chromium.launch({
  channel: 'chrome',
  args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : [],
});
const p = await b.newPage();
p.on('console', m => /GL Driver/.test(m.text()) || console.log('page:', m.text()));
p.on('pageerror', e => {
  console.log('ERR', e.message);
  process.exit(1);
});
await p.goto(`http://127.0.0.1:${port}/scripts/art/gear.html`);
await p.waitForFunction(() => window.done, null, { timeout: 300000 });
const strips = await p.evaluate(() => window.strips);
fs.mkdirSync(outDir, { recursive: true });
for (const [key, url] of Object.entries(strips)) {
  const file = path.join(outDir, `${key}.webp`);
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  console.log('wrote', path.relative(root, file), `${Math.round(fs.statSync(file).size / 1024)} KB`);
}
await b.close();
server.close();
