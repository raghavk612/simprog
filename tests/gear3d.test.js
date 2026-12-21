import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GEAR } from '../src/gear.js';
import { FRAMES, FRAME_PX, gearArt, gearStrip } from '../src/gear3d.js';
import { GEAR_MODEL_KEYS, buildGearModel } from '../scripts/art/gearModels.js';
import { gearBody } from '../src/gearView.js';

const root = new URL('..', import.meta.url).pathname;

// The size of a WebP image from its header (VP8X: 24-bit width-1 and height-1 at bytes 24 and 27).
function webpSize(file) {
  const b = fs.readFileSync(file);
  assert.equal(b.toString('ascii', 0, 4), 'RIFF');
  assert.equal(b.toString('ascii', 8, 12), 'WEBP');
  assert.equal(b.toString('ascii', 12, 16), 'VP8X', 'a strip keeps its transparency (VP8X with alpha)');
  assert.ok(b[20] & 0x10, 'the alpha flag is set');
  return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
}

test('every piece of gear has a model and a turntable strip of FRAMES frames', () => {
  assert.deepEqual([...GEAR_MODEL_KEYS].sort(), GEAR.map(g => g.key).sort());
  for (const { key } of GEAR) {
    const file = `${root}public/images/gear/${key}.webp`;
    assert.ok(fs.existsSync(file), `${key}.webp exists (node scripts/art/gear.mjs)`);
    assert.deepEqual(webpSize(file), { w: FRAMES * FRAME_PX, h: FRAME_PX }, key);
  }
});

test('each model is a real, finite mesh centred on its spin axis', () => {
  for (const key of GEAR_MODEL_KEYS) {
    const { root: r, spin } = buildGearModel(key);
    let meshes = 0;
    r.traverse(o => o.isMesh && meshes++);
    assert.ok(meshes >= 3, `${key} has its parts`);
    const box = new THREE.Box3().setFromObject(spin.children[0]),
      size = box.getSize(new THREE.Vector3()),
      centre = box.getCenter(new THREE.Vector3());
    for (const v of [size.x, size.y, size.z])
      assert.ok(Number.isFinite(v) && v > 0.05 && v < 4, `${key} size`);
    assert.ok(centre.length() < 1e-6, `${key} is centred`);
  }
  assert.equal(buildGearModel('nope'), null);
});

test('a strip is addressed from the page, not from the stylesheet that draws it', () => {
  // A build's base is './' (vite.config.js), and a url() inside a custom property is read against the stylesheet
  // that uses it (assets/), so the address has to be whole before it goes into the style.
  const page = 'https://example.test/simprog/index.html';
  assert.equal(
    gearStrip('headband', { base: './', page }),
    'https://example.test/simprog/images/gear/headband.webp',
  );
  assert.equal(gearStrip('headband', { base: '/', page }), 'https://example.test/images/gear/headband.webp');
  assert.equal(gearStrip('headband', { base: './', page: undefined }), './images/gear/headband.webp');
});

test('a card shows the strip and keeps the line drawing for high contrast', () => {
  const html = gearArt({ key: 'headband' }, '<svg class="gear-art headband"></svg>');
  assert.match(html, /class="gear-art gear-3d headband"/);
  assert.ok(html.includes(`--gear-strip:url('${gearStrip('headband')}')`));
  assert.match(
    html,
    /aria-hidden="true"><i class="gear-strip"><\/i><svg class="gear-art headband"><\/svg><\/span>$/,
  );
  const s = {
    players: [{ id: 1, name: 'A', number: 3, skill: 50, energy: 80, morale: 60 }],
    gear: { owned: ['courtshoes'], equipped: { 1: { feet: 'courtshoes' } } },
    tokens: 0,
  };
  const page = gearBody(s, 1);
  assert.equal((page.match(/gear-3d /g) || []).length, GEAR.length + 1, 'every shop card and the worn shoes');
  // a boost reads as a number and its stat's name, as on the Staff page
  assert.match(page, /<span class="gear-stat"><b>\+2<\/b> <span class="gear-unit">[^<]+<\/span><\/span>/);
});
