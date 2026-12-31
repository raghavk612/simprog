// The football and soccer motion code is numbers only: src/sports/motion, each sport's own motion folder and every
// registered scene (`*.motion.js`) draw nothing, read no page and no clock and throw no dice, so node's tests sample
// them and a moment of a scene is the same picture every time. The shared core knows neither sport: each sport's
// chunk gets its own copy of it (scripts/sportCopies.mjs), and a core that reached into one would drag it into both.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SPORTS = new URL('../src/sports/', import.meta.url).pathname;
const FOLDERS = ['motion', 'soccer/motion', 'football/motion'];
const walk = dir =>
  fs.existsSync(dir)
    ? fs
        .readdirSync(dir, { recursive: true })
        .map(String)
        .filter(f => f.endsWith('.js'))
        .map(f => path.join(dir, f))
    : [];
const motionFiles = () => [
  ...FOLDERS.flatMap(folder => walk(path.join(SPORTS, folder))),
  ...walk(SPORTS).filter(f => f.endsWith('.motion.js')),
];
const named = file => path.relative(SPORTS, file);

test('the motion code reads no page, no clock and no dice, draws nothing and logs nothing', () => {
  const files = [...new Set(motionFiles())];
  assert.ok(files.length >= 6, `the motion files were read (${files.length})`);
  for (const file of files) {
    const code = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(
      code,
      /Math\.random|\bDate\b|performance\.now/,
      `${named(file)} uses dice or a clock`,
    );
    assert.doesNotMatch(
      code,
      /\b(document|window|localStorage|navigator)\b/,
      `${named(file)} names the page (a comment that says so counts: write "span", "frame", "page")`,
    );
    assert.doesNotMatch(code, /from 'three|from "three/, `${named(file)} imports Three.js`);
    assert.doesNotMatch(code, /console\./, `${named(file)} logs`);
  }
});

test('the shared motion core imports nothing of either sport', () => {
  const core = walk(path.join(SPORTS, 'motion'));
  assert.ok(core.length >= 6);
  for (const file of core) {
    const code = fs.readFileSync(file, 'utf8'),
      imports = [...code.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map(m => m[1]);
    for (const from of imports) {
      const target = path.resolve(path.dirname(file), from);
      assert.ok(
        !/\/sports\/(soccer|football)(\/|\.js$)/.test(target),
        `${named(file)} imports ${from}: the core must not know a sport`,
      );
    }
  }
});

test('a registered scene is built from numbers alone: it imports no scene builder', () => {
  // a *.motion.js is loaded by node (the QA script, the tests) and by the motion page: what it imports must load there
  for (const file of walk(SPORTS).filter(f => f.endsWith('.motion.js'))) {
    const code = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(
      code,
      /from '[^']*\/(athlete|model|match|cast|perform|showcase|stadium|controller|reelScene|kit|kit3d|scenes)\.js'/,
      `${named(file)} imports a scene builder`,
    );
  }
});
