// node scripts/art/locker-room.mjs [out.png] ['{"pitch":22}']  → renders locker-room.html (the Locker room's
// environment) with the installed Google Chrome through playwright-core and writes the frame as a PNG. The repo is served
// over http so the page can read the Kangs mark into its textures. Then make the plate (public/images/ui/locker-room.webp)
// with: python3 -c "from PIL import Image; Image.open('out.png').convert('RGB').resize((2559, 1250), Image.LANCZOS).save('…/locker-room.webp', quality=80, method=6)"
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = new URL('../..', import.meta.url).pathname;
const out = process.argv[2] || 'locker-room.png';
const opts = process.argv[3] || '{}';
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
  ew = opt.ew ?? 2559, // keep these three in step with the page's defaults
  eh = opt.eh ?? 1250;
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
const p = await b.newPage({ viewport: { width: Math.round(ew * scale), height: Math.round(eh * scale) } });
p.on('console', m => console.log('page:', m.text()));
p.on('pageerror', e => console.log('ERR', e.message));
await p.goto(`http://127.0.0.1:${port}/scripts/art/locker-room.html#${encodeURIComponent(opts)}`);
p.on('pageerror', () => process.exit(1));
await p.waitForFunction(() => window.done, null, { timeout: 120000 });
const url = await p.evaluate(() => document.querySelector('canvas').toDataURL('image/png'));
fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
console.log('wrote', out);
await b.close();
server.close();
