// Frame sheets and videos of the mocap clips on the stage athlete (scripts/mocap/viewer.html), to look at.
//
//   node scripts/mocap/sheets.mjs --out=ui-shots/mocap                 every clip: <clip>.png, side over front
//   node scripts/mocap/sheets.mjs --only=run,kick --sport=football     some clips, the football player
//   node scripts/mocap/sheets.mjs --video                              also <clip>.webm, played at its own speed
//   node scripts/mocap/sheets.mjs --mirror --plain --box               mirrored; posed by setPose alone; the box figure
//   node scripts/mocap/sheets.mjs --only=sprint --count=16             more moments of a clip than the usual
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
    options = {
      mirror: has('mirror'),
      plain: has('plain'),
      source: !has('no-source'),
      count: flag('count') ? Number(flag('count')) : undefined,
    },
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
    // Chrome now and then gives a page no graphics: such a film is blank, so it is asked how much it drew, and
    // filmed again if that was nothing
    const film = async name => {
      const context = await browser.newContext({ viewport: VIDEO, recordVideo: { dir: out, size: VIDEO } }),
        page = await context.newPage(),
        said = [];
      page.on('pageerror', e => said.push(e.message));
      await page.goto(`${url}&clip=${name}`);
      await page.waitForFunction(() => window.__mocap, null, { timeout: 30000 });
      const before = await page.evaluate(() => window.__mocap.health().drawn);
      await page.evaluate(([n, o]) => window.__mocap.play(n, o), [name, { mirror: options.mirror }]);
      const { drawn, lost } = await page.evaluate(() => window.__mocap.health()),
        video = page.video();
      await context.close();
      return { file: await video.path(), good: drawn - before > 20 && !lost && !said.length, said };
    };
    for (const name of names) {
      let take = await film(name);
      for (let again = 0; !take.good && again < 3; again++) {
        fs.rmSync(take.file, { force: true });
        take = await film(name);
      }
      if (!take.good)
        errors.push(`${name}: the film is blank${take.said.length ? ` (${take.said.join('; ')})` : ''}`);
      fs.renameSync(take.file, path.join(out, `${name}${suffix}.webm`));
      console.log(`  ${name}${suffix}.webm${take.good ? '' : ' (blank)'}`);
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
