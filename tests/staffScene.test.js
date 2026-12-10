import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { staffSceneHtml, LIT, SCENE_W, SCENE_H } from '../src/ui/views/staffScene.js';
// The Staff page's office (src/ui/views/staffScene.js): the plate, and one lit layer per program upgrade the save owns.
const layers = html => [...html.matchAll(/<img class="so-lit"[^>]*>/g)].map(m => m[0]);
const attr = (tag, name) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1];
const image = name => new URL(`../public/images/ui/${name}`, import.meta.url);

test('the office is decoration: hidden from assistive technology, its pictures without words', () => {
  // Act
  const html = staffSceneHtml(['film'], '/base/');
  // Assert
  assert.match(html, /^<div class="so-scene" aria-hidden="true"/);
  assert.match(html, /<img class="so-plate" src="\/base\/images\/ui\/staff-office\.webp" alt=""/);
  for (const img of html.match(/<img[^>]*>/g)) {
    assert.equal(attr(img, 'alt'), '', img);
    assert.equal(attr(img, 'decoding'), 'async', img);
  }
  assert.ok(!/<(button|a|input)\b|tabindex/.test(html), 'nothing in it takes focus');
});

test('with no upgrade owned the plate stands alone: every prop is there, and dark', () => {
  // Act
  const none = staffSceneHtml([]),
    byDefault = staffSceneHtml();
  // Assert
  assert.equal(layers(none).length, 0);
  assert.equal(layers(byDefault).length, 0);
  assert.match(none, / data-lit=""/);
  assert.match(none, /class="so-plate"/);
});

test('each owned upgrade lights its own prop, and only its own', () => {
  for (const key of Object.keys(LIT)) {
    // Act
    const lit = layers(staffSceneHtml([key]));
    // Assert
    assert.equal(lit.length, 1, key);
    assert.equal(attr(lit[0], 'data-prop'), key);
    assert.equal(attr(lit[0], 'src'), `/images/ui/staff-office-${key}.webp`);
    // render() draws the page again after every Hire and Buy: a lazy layer would blink off until it is observed
    assert.equal(attr(lit[0], 'loading'), 'eager');
  }
  // Act
  const all = staffSceneHtml(E.UPGRADES.map(u => u.key));
  // Assert
  assert.deepEqual(
    layers(all).map(l => attr(l, 'data-prop')),
    Object.keys(LIT),
  );
  assert.match(all, new RegExp(` data-lit="${Object.keys(LIT).join(' ')}"`));
});

test('every program upgrade has a prop in the room, and a key that is not an upgrade lights nothing', () => {
  // Assert
  assert.deepEqual(Object.keys(LIT).sort(), E.UPGRADES.map(u => u.key).sort());
  assert.equal(layers(staffSceneHtml(['"><script>', 'toString', 'constructor'])).length, 0);
  assert.ok(!staffSceneHtml(['"><script>']).includes('script'));
});

test('a bought upgrade in the save is the layer the page lights', () => {
  // Arrange
  const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
  const s = E.createGame(data, 'Office', 'elite', 21);
  s.tokens = 5000;
  // Act
  const before = layers(staffSceneHtml(s.upgrades));
  E.buyUpgrade(s, 'nutrition');
  const after = layers(staffSceneHtml(s.upgrades));
  // Assert
  assert.equal(before.length, 0);
  assert.deepEqual(
    after.map(l => attr(l, 'data-prop')),
    ['nutrition'],
  );
});

test('a lit layer lies inside the plate, at its box, and its picture is that size', () => {
  for (const [key, { x, y, w, h }] of Object.entries(LIT)) {
    // Arrange
    const tag = layers(staffSceneHtml([key]))[0],
      style = Object.fromEntries(
        attr(tag, 'style')
          .split(';')
          .map(d => d.split(':')),
      );
    const near = (pct, px, of) =>
      assert.ok(Math.abs((parseFloat(pct) / 100) * of - px) < 0.05, `${key} ${pct}`);
    // Assert
    assert.ok(x >= 0 && y >= 0 && x + w <= SCENE_W && y + h <= SCENE_H, `${key} is inside the plate`);
    near(style.left, x, SCENE_W);
    near(style.top, y, SCENE_H);
    near(style.width, w, SCENE_W);
    near(style.height, h, SCENE_H);
    assert.equal(attr(tag, 'width'), String(w));
    assert.equal(attr(tag, 'height'), String(h));
  }
});

test('the pictures are in public/images/ui and stay small: the plate under 150 KB, the lit layers under 100 KB together', () => {
  // Act
  const plate = fs.statSync(image('staff-office.webp')).size,
    lit = Object.keys(LIT).map(key => fs.statSync(image(`staff-office-${key}.webp`)).size);
  // Assert
  assert.ok(plate < 150 * 1024, `plate ${plate}`);
  assert.ok(lit.reduce((a, b) => a + b) < 100 * 1024, `layers ${lit}`);
});

test('the lit layers are the size their boxes say (WebP headers)', () => {
  for (const [key, { w, h }] of Object.entries(LIT)) {
    // Arrange: a lossy WebP with alpha is a VP8X file, its canvas size 24 bits each at bytes 24 and 27, less one
    const b = fs.readFileSync(image(`staff-office-${key}.webp`));
    // Assert
    assert.equal(b.toString('ascii', 12, 16), 'VP8X', key);
    assert.equal(b.readUIntLE(24, 3) + 1, w, `${key} width`);
    assert.equal(b.readUIntLE(27, 3) + 1, h, `${key} height`);
  }
});

test('the plate has one size: the sheet, the art script and the art page all take SCENE_W by SCENE_H', () => {
  // Arrange
  const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8'),
    bare = css => css.replace(/\/\*[\s\S]*?\*\//g, ''),
    sheets = ['staff.css', 'staff.full.css', 'staff.compact.css'].map(f => bare(read(`../src/ui/css/${f}`))),
    script = read('../scripts/art/staff-office.mjs'),
    page = read('../scripts/art/staff-office.html');
  const sizes = new RegExp(`\\b(${SCENE_W}|${SCENE_H}|${SCENE_W / 2})(\\.\\d+)?px`, 'g');
  // Assert: the sheet says the size once, as --so-w and --so-h, and draws everything from those
  assert.match(sheets[0], new RegExp(`--so-w: ${SCENE_W}px;\\s*--so-h: ${SCENE_H}px;`));
  assert.deepEqual(sheets.join('').match(sizes), [`${SCENE_W}px`, `${SCENE_H}px`]);
  // the script renders at the view's constants, and the page's own defaults are the same
  assert.match(script, /ew = opt\.ew \?\? SCENE_W,/);
  assert.match(script, /eh = opt\.eh \?\? SCENE_H;/);
  assert.match(page, new RegExp(`\\bew: ${SCENE_W}, eh: ${SCENE_H},`));
});
