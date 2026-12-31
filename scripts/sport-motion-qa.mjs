// Football's and soccer's motion, checked: every registered scene (src/sports/**/*.motion.js) is compiled and held
// to what src/sports/motion/check.js measures: every touch's surface on the ball, a planted foot staying put, nobody
// under the turf or over it, a blow travelling through a body the way one does, a stride with the numbers of a
// stride, the ball changing its way only when something touches it, and each move's own rules.
//
//   npm run sport:qa                          # every scene at 240 moments a second: a line each, 1 on any problem
//   npm run sport:qa -- --scene 'core.touch'  # only the scenes whose id has this text (a regular expression)
//   npm run sport:qa -- --glb                 # also on the two models' own skin, 30 times a second: the lowest
//                                             # point of the skin, what the turf's last say moves, how far it stretches
//   npm run sport:qa -- --list                # the scene ids
//   npm run sport:qa -- --json out.json       # the numbers and the problems as data
//   ... --hz 120 (what npm test uses)   --quiet (only the scenes with problems, and the count)
//
// Numbers are necessary and not enough: npm run sport:sheet and sport:video make what is looked at.
import fs from 'node:fs';
import path from 'node:path';
import { analyse } from '../src/sports/motion/index.js';
import { readArgs } from './motion/lib.mjs';
import { loadScenes } from './motion/scenes.mjs';

const args = readArgs(),
  hz = Number(args.hz) || 240,
  cm = metres => (metres * 100).toFixed(1).padStart(5),
  whole = (value, width) => value.toFixed(0).padStart(width);

let scenes;
try {
  scenes = await loadScenes(args.scene ? String(args.scene) : null);
} catch (error) {
  console.error(`sport-motion-qa: ${error.message}`);
  process.exit(2);
}
if (args.list) {
  for (const scene of scenes) console.log(`${scene.id.padEnd(32)} ${scene.file}`);
  process.exit(0);
}
if (!scenes.length) {
  console.error(`sport-motion-qa: no scene has ${args.scene} in its id (--list names them)`);
  process.exit(2);
}
// the models' own skin, when it is asked for (it loads Three.js and both models: not needed for the numbers)
const skin = args.glb ? await (await import('./motion/skin.mjs')).skinProbe() : null;

const report = [];
let wrong = 0;
for (const { id, file, make } of scenes) {
  const entry = { id, file, numbers: null, problems: [], compileMs: 0 };
  try {
    const before = performance.now(),
      scene = make();
    entry.compileMs = performance.now() - before;
    const { numbers, problems } = analyse(scene.perf, { hz, rig: skin?.for(scene.perf) ?? null });
    entry.numbers = numbers;
    entry.problems = problems;
  } catch (error) {
    entry.problems = [
      { code: 'scene.throws', who: '', t: 0, text: String(error.stack ?? error).split('\n')[0] },
    ];
  }
  report.push(entry);
  wrong += entry.problems.length;
  if (args.quiet && !entry.problems.length) continue;
  const n = entry.numbers;
  console.log(
    n
      ? `${id.padEnd(30)} touches ${whole(n.touches, 2)}  gap ${cm(n.gap)} cm  face ${whole(n.face, 3)}°  skate ${cm(n.skate)} cm  lowest ${cm(n.lowest)} cm  ik ${cm(n.ik ?? 0)} cm${
          skin
            ? `  skin ${cm(n.skinLow ?? 0)} cm  settle ${cm(n.settle ?? 0)} cm  stretch ${whole((n.stretch ?? 0) * 100, 3)} %`
            : ''
        }  problems ${entry.problems.length}`
      : `${id.padEnd(30)} could not be made`,
  );
  for (const p of entry.problems)
    console.log(`    ${p.code}${p.who ? ` ${p.who}` : ''} @${Number(p.t ?? 0).toFixed(3)}s: ${p.text}`);
}
const failing = report.filter(entry => entry.problems.length).length;
console.log(
  `${report.length} scenes at ${hz} Hz${skin ? ', and on the models’ skin' : ''}: ${
    wrong ? `${wrong} problems in ${failing} scenes` : 'no problems'
  }`,
);
if (args.json) {
  const to = path.resolve(String(args.json));
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, JSON.stringify({ hz, glb: !!skin, scenes: report }, null, 2));
}
process.exit(wrong ? 1 : 0);
