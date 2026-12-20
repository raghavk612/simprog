// Exercise the actual live director and skinned finishes. Uses the game's render loop at fixed time steps;
// a failed camera selection, hidden shooter, grip or landing fails the run. Captures are actual rendered frames.
// node scripts/dunk-shots.mjs [--out ui-shots/live-dunks]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {
  root,
  serve,
  launch,
  fixture,
  openGym,
  takeOver,
  toGame,
  restage,
  stagePlay,
  fullFrame,
} from './gym-harness.mjs';
import { shotTiming, CLIP_SECONDS } from '../src/basketball.js';

const index = process.argv.indexOf('--out'),
  out = path.resolve(root, index >= 0 ? process.argv[index + 1] : 'ui-shots/live-dunks');
fs.mkdirSync(out, { recursive: true });
const srv = await serve(),
  browser = await launch(),
  { save, event } = fixture();
let captures = 0;
try {
  for (const [label, size] of [
    ['desktop', [1440, 900]],
    ['phone', [390, 844]],
  ]) {
    const { page, context, errors } = await openGym(browser, srv.url, { save, size, level: 'medium' });
    try {
      await takeOver(page);
      await toGame(page, event);
      await fullFrame(page);
      for (const team of ['home', 'away']) {
        const ci = team === 'home' ? 0 : 1,
          patch = {
            v: 5,
            kind: ci ? 'alley' : 'dunk',
            outcome: 'made',
            points: 2,
            team,
            lane: 1,
            foul: undefined,
          },
          staged = restage(event, ci ? { kind: 'pullup' } : patch, ci ? patch : {}),
          release = ci * CLIP_SECONDS + shotTiming(patch.kind).release * CLIP_SECONDS;
        await page.evaluate(() => window.__kangsArena.clear());
        await stagePlay(page, staged);
        for (const [beat, offset, expected] of [
          ['gather', -0.48, 'dunkClose'],
          ['grip', 0.28, 'dunkClose'],
          ['return', 0.97, 'track'],
        ]) {
          const data = await page.evaluate(
            ([target, ci]) => {
              const a = window.__kangsArena,
                g = window.__gym;
              a.host.hidden = false;
              a.paused = false;
              g.setDt(1 / 120);
              const frames = g.until(
                x => !x.transit && x.clipIndex === ci && x.playTime >= target,
                5000,
                true,
              );
              if (frames >= 5000)
                throw Error(
                  `Live frame did not advance: ${JSON.stringify({ target, time: a.playTime, ci: a.clipIndex, paused: a.paused, hidden: a.host.hidden })}`,
                );
              g.setDt(0);
              a.frame();
              const p = a.people[ci * 5],
                c = document.createElement('canvas'),
                src = a.renderer.domElement;
              c.width = src.width;
              c.height = src.height;
              c.getContext('2d').drawImage(src, 0, 0);
              const nodes = [];
              p.traverse(n => {
                if (n.name.toLowerCase().includes('head')) nodes.push({ name: n.name, visible: n.visible });
              });
              return {
                shot: a.director.shot,
                image: c.toDataURL('image/png'),
                y: p.position.y,
                grip: a.finish?.hands,
                nodes,
                fov: a.camera.fov,
                time: a.playTime,
                paused: a.paused,
                frames,
                transit: !!a.transit,
                clip: a.clipIndex,
              };
            },
            [release + offset, ci],
          );
          assert.equal(
            data.shot,
            expected,
            `${label} ${team} ${beat}: camera (${JSON.stringify({ ...data, image: undefined, grip: undefined })})`,
          );
          assert.ok(
            data.nodes.every(n => n.visible),
            `${label} ${team}: head visible in third person`,
          );
          if (beat === 'grip') {
            assert.equal(Object.keys(data.grip || {}).length, 2, 'two hands at the ring');
            assert.ok(
              Object.values(data.grip).every(h => Math.abs(h.p[1] - 3.28) < 0.08 && h.w > 0.99),
              'full grip during hang',
            );
            assert.ok(data.y > 0.95, 'body suspended at rim');
          }
          if (beat === 'return') assert.ok(data.y < 0.05, 'landed before normal camera resumes');
          const file = path.join(out, `${label}-${team}-${beat}.png`);
          fs.writeFileSync(file, Buffer.from(data.image.split(',')[1], 'base64'));
          console.log(
            `${label} ${team} ${beat}: ${data.shot}, fov ${data.fov.toFixed(1)}, y ${data.y.toFixed(2)}`,
          );
          captures++;
        }
      }
      assert.deepEqual(errors, [], 'no browser errors');
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  await srv.close();
}
console.log(`${captures} live dunk frames verified and saved to ${out}`);
