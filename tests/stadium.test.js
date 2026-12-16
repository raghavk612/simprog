import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { upperSeatLayout, fanBoxes } from '../src/seating.js';
import { STADIUM, applyBowlCutaway } from '../src/arena/stadium.js';

test('upper bowl surrounds all four sides without entering the original court/program-room footprint', () => {
  const layout = upperSeatLayout();
  assert.deepEqual(layout, upperSeatLayout(), 'seat positions and occupancy are deterministic');
  assert.ok(layout.seats.length > 800, 'a full upper tier, rather than a decorative extra row');
  for (const s of layout.seats) {
    assert.equal(s.tier, 'upper');
    assert.ok(!s.aisle);
    assert.ok(s.y >= 7 && s.y <= 10);
    for (const [w, h, d, x, y, z] of fanBoxes(s)) {
      assert.ok(
        Math.abs(x) - w / 2 > 19.5 || Math.abs(z) - d / 2 > 16,
        'clear of all lower seating and props',
      );
      assert.ok(
        Math.abs(x) + w / 2 < STADIUM.halfX && Math.abs(z) + d / 2 < STADIUM.halfZ,
        'inside the outer shell',
      );
      assert.ok(y + h / 2 < STADIUM.roof, 'well below roof and light banks');
    }
    assert.ok(Math.sin(s.ry) * -s.x + Math.cos(s.ry) * -s.z > 0, 'faces the court');
  }
  for (const axis of ['x', 'z'])
    for (const side of [-1, 1])
      assert.ok(layout.seats.filter(s => s.axis === axis && s[axis] * side > 0).length > 180);
  assert.ok(layout.slots.some(s => s.aisle) && layout.slots.filter(s => s.aisle).every(s => !s.taken));
});

test('bowl cutaway composes with crowd shaders and is applied once to shared materials', () => {
  const mat = new THREE.MeshStandardMaterial();
  mat.onBeforeCompile = shader => {
    shader.uniforms.crowdTime = { value: 5 };
  };
  applyBowlCutaway(mat);
  applyBowlCutaway(mat);
  const shader = {
    uniforms: {},
    vertexShader: '#include <common>\n#include <project_vertex>',
    fragmentShader: '#include <common>\nvoid main() {\n}',
  };
  mat.onBeforeCompile(shader, null);
  mat.onBeforeCompile(shader, null);
  assert.equal(shader.uniforms.crowdTime.value, 5, 'crowd GPU animation hook is preserved');
  assert.equal(shader.vertexShader.match(/varying vec3 vBowlPosition;/g).length, 1);
  assert.match(
    shader.vertexShader,
    /instanceMatrix \* bowlLocal/,
    'instanced spectators use their world position',
  );
  assert.match(shader.fragmentShader, /cameraPosition.z/);
  assert.match(shader.fragmentShader, /cameraPosition.x/);
  assert.match(mat.customProgramCacheKey(), /bowl-cutaway-v2/);
});
