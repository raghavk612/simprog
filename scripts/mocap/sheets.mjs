// Frame sheets and videos of the mocap clips on the stage athlete (scripts/mocap/viewer.html), to look at.
//
//   node scripts/mocap/sheets.mjs --out=ui-shots/mocap                 every clip: <clip>.png, side over front
//   node scripts/mocap/sheets.mjs --only=run,kick --sport=football     some clips, the football player
//   node scripts/mocap/sheets.mjs --video                              also <clip>.webm, played at its own speed
//   node scripts/mocap/sheets.mjs --mirror --plain --box               mirrored; posed by setPose alone; the box figure
//
// It starts its own Vite server (a port of its own) and Chrome, and stops both. The capture's skeleton is drawn over
// the athlete when assets-src/mocap/build_clips.py --debug ui-shots/mocap/source has written it.
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { chromium } from 'playwright-core';

const root = new URL('../..', import.meta.url).pathname,
  args = process.argv.slice(2),
  flag = (name, fallback) => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback,
  has = name => args.includes(`--${name}`),
  out = path.resolve(flag('out', `${root}ui-shots/mocap`)),
  sport = flag('sport', 'soccer'),
  only = flag('only', ''),
  PORT = 5236,
  VIDEO = { width: 1100, height: 620 };

const server = await createServer({
  root,
  logLevel: 'error',
  server: { port: Number(flag('port', PORT)), host: '127.0.0.1' },
});
await server.listen();
const url = `${server.resolvedUrls.local[0]}scripts/mocap/viewer.html?sport=${sport}${has('box') ? '&figure=box' : ''}`;
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
// Chrome now and then never opens a page: stop, rather than wait for ever, when a clip takes this long
const STALL_MS = 90000;
let stalled = null;
const alive = () => {
  clearTimeout(stalled);
  stalled = setTimeout(() => {
    console.error(`nothing for ${STALL_MS / 1000} s: stopping`);
    process.exit(2);
  }, STALL_MS);
};
alive();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(`console: ${m.text()}`));
  await page.goto(url);
  await page.waitForFunction(() => window.__mocap, null, { timeout: 30000 });
  const names = (await page.evaluate(() => window.__mocap.names)).filter(
      n => !only || only.split(',').includes(n),
    ),
    options = { mirror: has('mirror'), plain: has('plain'), source: !has('no-source') },
    suffix = `${sport === 'soccer' ? '' : `-${sport}`}${options.mirror ? '-mirror' : ''}${options.plain ? '-plain' : ''}${has('box') ? '-box' : ''}`;
  console.log(
    `${names.length} clips on the ${(await page.evaluate(() => window.__mocap.modelled)) ? 'modelled' : 'box'} ${sport} athlete`,
  );
  for (const name of names) {
    const data = await page.evaluate(([n, o]) => window.__mocap.sheet(n, o), [name, options]);
    fs.writeFileSync(path.join(out, `${name}${suffix}.png`), Buffer.from(data.split(',')[1], 'base64'));
    console.log(`  ${name}${suffix}.png`);
    alive();
  }
  await page.close();
  if (has('video')) {
    for (const name of names) {
      const context = await browser.newContext({ viewport: VIDEO, recordVideo: { dir: out, size: VIDEO } }),
        film = await context.newPage();
      await film.goto(`${url}&clip=${name}`);
      await film.waitForFunction(() => window.__mocap, null, { timeout: 30000 });
      await film.evaluate(([n, o]) => window.__mocap.play(n, o), [name, { mirror: options.mirror }]);
      const video = film.video();
      await context.close();
      fs.renameSync(await video.path(), path.join(out, `${name}${suffix}.webm`));
      console.log(`  ${name}${suffix}.webm`);
      alive();
    }
  }
} finally {
  clearTimeout(stalled);
  await browser.close();
  await server.close();
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
