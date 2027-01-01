// Frame sheets of football's and soccer's motion, to be looked at: moments of a registered scene across, cameras
// down, one picture. Numbers say a boot is 1 cm from the ball; only a picture says it looks like a kick.
//
//   npm run sport:sheet -- --scene core.gait.sprint             # what the scene holds decides the sheets:
//                                                               #   a run: eight moments of one stride, side on,
//                                                               #     over the captured stride nearest its speed
//                                                               #   touches: a sheet per touch, around its contact,
//                                                               #     each picture with its gap and its angle
//                                                               #   reactions: twelve moments from the blow to the
//                                                               #     settle, six a sheet, with the lowest point of
//                                                               #     anybody's skin (red dots: under the turf)
//   npm run sport:sheet -- --scene core.touch.pass --touch 0 --cams low,side,front,top
//   npm run sport:sheet -- --scene reel.soccer.roulette --strip 16 --cams quarter
//   npm run sport:sheet -- --scene core.gait.stop --times 1.9,2.1,2.3,2.5,2.7 --cams side
//   ... --figure box (the box figure; the sport's model by default) --cell 420x420 --out dir
//   ... --across (the cameras across and the moments down: a pose from every side in one row)
//   ... --focus <actor id> (the athlete the cameras stay with; the scene's own by default)
//
// Everything lands in ui-shots/sport-motion/<scene id>/ (or --out). It drives the motion page (scripts/motion/
// stage.html) on a Vite server of its own, with time set by hand: the same sheet on every run.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, launchChrome, layOutSheet, readArgs, sizeOf, startServer } from './motion/lib.mjs';

const args = readArgs(),
  AROUND = [-0.12, -0.06, -0.02, 0, 0.02, 0.06, 0.15], // seconds either side of a contact
  // the captured strides a written one is set beside, and the speed each was run at (m/s)
  CAPTURED = [
    ['jog', 2.9],
    ['run', 3.6],
    ['runFast', 4.2],
    ['sprint', 7.2],
    ['backpedal', 1.2],
  ],
  cell = sizeOf(args.cell, [400, 400]);
if (!args.scene) {
  console.error('sport-motion-sheet: give --scene <id> (npm run sport:qa lists them)');
  process.exit(2);
}
const list = text =>
  String(text)
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

/** Takes the pictures of one sheet and lays them out: `rows` cameras, `times` moments. Returns the sheet's file. */
async function sheet(page, browser, out, name, title, cams, times, captions = t => `${t.toFixed(3)} s`) {
  const dir = path.join(out, 'cells', name);
  fs.mkdirSync(dir, { recursive: true });
  const rows = [];
  for (const cam of cams) {
    const cells = [];
    for (let i = 0; i < times.length; i++) {
      const file = path.join(dir, `${cam}-${String(i).padStart(2, '0')}.jpg`),
        seen = await page.evaluate(
          ([c, t]) => {
            window.__motion.camera(c);
            return window.__motion.seek(t, 0);
          },
          [cam, times[i]],
        );
      await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
      cells.push({ file, caption: await captions(times[i], i, cam, seen) });
    }
    rows.push({ label: cam, cells });
  }
  const to = path.join(out, `${name}.png`),
    // --across: the cameras across and the moments down (a single moment from every side is one row)
    turned = args.across
      ? times.map((t, i) => ({
          label: `${t.toFixed(2)} s`,
          cells: rows.map(r => ({ ...r.cells[i], caption: r.label })),
        }))
      : rows;
  await layOutSheet(browser, { title, rows: turned, cellPx: Math.min(cell[0], 360), to });
  return to;
}

const server = await startServer(),
  browser = await launchChrome();
let code = 0;
try {
  const page = await browser.newPage({ viewport: { width: cell[0], height: cell[1] } }),
    errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`${server.url}scripts/motion/stage.html?bare=1`);
  await page.waitForFunction(() => window.__motion?.ready, null, { timeout: 60000 });
  const figure = args.figure ?? 'model',
    info = await page.evaluate(
      ([id, fig, who]) => window.__motion.load(id, { figure: fig, focus: who }),
      [args.scene, figure, args.focus ?? null],
    );
  if (!info) throw new Error(`no scene ${args.scene}`);
  const out = path.resolve(args.out ?? `${ROOT}ui-shots/sport-motion/${args.scene}`),
    tag = figure === 'model' ? '' : `-${figure}`,
    made = [];
  fs.mkdirSync(out, { recursive: true });
  const title = what => `${info.id} · ${what}${tag ? ` · ${figure} figure` : ''}`;
  if (args.times) {
    const times = list(args.times).map(Number);
    made.push(
      await sheet(page, browser, out, `times${tag}`, title('moments'), list(args.cams ?? 'side'), times),
    );
  }
  if (args.strip) {
    const n = Number(args.strip) || 16,
      from = Number(args.from ?? 0),
      to = Number(args.to ?? info.duration),
      times = Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1));
    made.push(
      await sheet(
        page,
        browser,
        out,
        `strip${tag}`,
        title(`${n} moments`),
        list(args.cams ?? 'quarter'),
        times,
      ),
    );
  }
  const speedOf = async () => {
    const s = await page.evaluate(() => {
      const d = window.__motion.info().duration,
        a = window.__motion.seek(d * 0.5 - 0.1, 0).at,
        b = window.__motion.seek(d * 0.5 + 0.1, 0).at;
      return Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2;
    });
    return s;
  };
  // reactions: twelve moments from the blow (from its first key, where that is earlier) to the settle, six a sheet
  if (!args.times && !args.strip && args.touch === undefined)
    for (const react of info.reacts.filter(r => r.down !== null && (!args.focus || r.who === args.focus))) {
      const after = [0, 0.08, 0.16, 0.26, 0.36, 0.46, 0.56, 0.68, 0.82, 1.1, 1.4, 1.9],
        lead = react.from < react.t - 0.05 ? [react.from - react.t, (react.from - react.t) / 2] : [-0.08],
        times = [...lead, ...after]
          .map(d => react.t + d)
          .filter(t => t >= 0 && t <= info.duration)
          .slice(0, 12);
      await page.evaluate(
        ([id, fig, who]) => window.__motion.load(id, { figure: fig, focus: who }),
        [args.scene, figure, react.who],
      );
      for (const [part, some] of [
        ['a', times.slice(0, 6)],
        ['b', times.slice(6)],
      ])
        if (some.length)
          made.push(
            await sheet(
              page,
              browser,
              out,
              `react-${react.who}-${part}${tag}`,
              title(`${react.kind} · ${react.who} · the blow at ${react.t.toFixed(2)} s`),
              list(args.cams ?? 'side,quarter'),
              some,
              (t, i, cam, seen) =>
                `${t - react.t >= 0 ? '+' : ''}${(t - react.t).toFixed(2)} s · ${seen.mode} · lowest ${(seen.lowest * 100).toFixed(1)} cm`,
            ),
          );
    }
  const touches = args.touch !== undefined ? [Number(args.touch)] : info.touches.map((_, i) => i);
  if (!args.times && !args.strip && info.touches.length)
    for (const i of touches) {
      const touch = info.touches[i],
        times = [...AROUND.map(d => touch.t + d), ...(touch.span > 0.03 ? [touch.t + touch.span] : [])]
          .filter(t => t >= 0 && t <= info.duration)
          .sort((a, b) => a - b);
      made.push(
        await sheet(
          page,
          browser,
          out,
          `touch-${String(i).padStart(2, '0')}-${touch.kind.replace(/\W+/g, '_')}${tag}`,
          title(
            `${touch.kind} (${touch.side ?? ''} ${touch.surface ?? ''}) by ${touch.who} at ${touch.t.toFixed(3)} s`,
          ),
          list(args.cams ?? 'low,side,front,top'),
          times,
          // (each picture with how far the named surface is from the ball and how squarely it faces it)
          async t => {
            const c = await page.evaluate(n => window.__motion.contact(n), i);
            return `${t - touch.t >= 0 ? '+' : ''}${(t - touch.t).toFixed(2)} s${c ? ` · gap ${(c.gap * 100).toFixed(1)} cm · ${c.face.toFixed(0)}°` : ''}`;
          },
        ),
      );
    }
  if (!args.times && !args.strip && !info.touches.length && !info.reacts.length) {
    // a run: eight moments of one stride, side on (and from the front), the hips' line drawn across; and under it
    // the captured stride nearest its speed, on the same athlete from the same camera, at the same eight moments
    const stride = await page.evaluate(() => window.__motion.stride());
    if (stride) {
      const times = Array.from({ length: 8 }, (_, i) => stride[0] + ((stride[1] - stride[0]) * i) / 8),
        speed = await speedOf(),
        name = `stride${tag}`,
        to = await sheet(
          page,
          browser,
          out,
          name,
          title(`one stride, ${(stride[1] - stride[0]).toFixed(3)} s, at ${speed.toFixed(1)} m/s`),
          list(args.cams ?? 'side,front'),
          times,
          (t, i) => `${i}/8 of the stride · ${t.toFixed(3)} s`,
        );
      made.push(to);
      const clip =
        args.clip ?? CAPTURED.reduce((a, b) => (Math.abs(b[1] - speed) < Math.abs(a[1] - speed) ? b : a))[0];
      if (clip !== 'none') {
        const dir = path.join(out, 'cells', `${name}-${clip}`),
          cells = [];
        fs.mkdirSync(dir, { recursive: true });
        let about = null;
        for (let i = 0; i < 8; i++) {
          const file = path.join(dir, `side-${i}.jpg`);
          about = await page.evaluate(
            ([n, phase]) => {
              window.__motion.camera('side');
              return window.__motion.clip(n, phase);
            },
            [clip, i / 8],
          );
          await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
          cells.push({ file, caption: `${i}/8 of the stride` });
        }
        // the two strides one over the other
        const own = Array.from({ length: 8 }, (_, i) => ({
          file: path.join(out, 'cells', name, `side-${String(i).padStart(2, '0')}.jpg`),
          caption: `${i}/8 · ${times[i].toFixed(3)} s`,
        }));
        made.push(
          await layOutSheet(browser, {
            title: title(
              `one stride at ${speed.toFixed(1)} m/s, over the captured “${clip}” (${about.speed.toFixed(1)} m/s, ${about.duration.toFixed(3)} s a stride)`,
            ),
            rows: [
              { label: 'written', cells: own },
              { label: `captured ${clip}`, cells },
            ],
            cellPx: Math.min(cell[0], 300),
            to: path.join(out, `${name}-vs-${clip}.png`),
          }),
        );
      }
    }
  }
  await page.close();
  console.log(
    JSON.stringify({ scene: info.id, figure, sheets: made, problems: info.problems, errors }, null, 1),
  );
  if (errors.length) code = 1;
} catch (error) {
  console.error(`sport-motion-sheet: ${error.message.split('\n')[0]}`);
  code = 1;
} finally {
  await browser.close();
  await server.close();
}
process.exit(code);
