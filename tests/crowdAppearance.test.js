import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildCrowd, fanAppearance, fanParts } from '../src/crowd.js';
import { hash } from '../src/seating.js';

const seat = (n, x = 1, tier = 'lower') => ({ n, x, y: 1, z: -12, ry: 0, h: 0, axis: 'z', tier });
const dispose = crowd =>
  crowd.meshes.forEach(mesh => {
    mesh.geometry.dispose();
    mesh.material.dispose();
  });

test('crowd pose targets share topology and keep arms within an individual seat', () => {
  const poses = ['seated', 'clapping', 'raised'].map(fanParts);
  for (const name of ['clothes', 'skin', 'hair', 'legs']) {
    for (const pose of poses) {
      const g = pose[name];
      assert.equal(g.attributes.position.count, poses[0][name].attributes.position.count);
      assert.equal(g.attributes.normal.count, g.attributes.position.count);
      for (const attribute of Object.values(g.attributes)) {
        assert.ok(Array.from(attribute.array).every(Number.isFinite));
      }
      g.computeBoundingBox();
      assert.ok(g.boundingBox.min.x > -0.3 && g.boundingBox.max.x < 0.3, 'arms fit inside a 0.64m seat');
      assert.ok(g.boundingBox.min.y >= -0.501 && g.boundingBox.max.y <= 1.15);
    }
  }
  assert.ok(
    poses[2].skin.boundingBox.max.y > poses[0].skin.boundingBox.max.y + 0.18,
    'hands rise above the head',
  );
  assert.notDeepEqual(poses[0].skin.attributes.position.array, poses[1].skin.attributes.position.array);
  assert.deepEqual(
    poses[0].legs.attributes.position.array,
    poses[2].legs.attributes.position.array,
    'feet remain seated',
  );
  poses.forEach(parts => Object.values(parts).forEach(g => g.dispose()));
});

test('student blocks have purple/gold identity while people vary deterministically', () => {
  const gold = new Set([0xe9b858, 0xd4a13f, 0xf0cb72]),
    purple = new Set([0x51278b, 0x6330a6, 0x7541b0, 0x3d1d66]),
    people = Array.from({ length: 500 }, (_, n) => fanAppearance(seat(n), hash)),
    nextBlock = Array.from({ length: 500 }, (_, n) => fanAppearance(seat(n, 4), hash)),
    upper = Array.from({ length: 500 }, (_, n) => fanAppearance(seat(n, 1, 'upper'), hash));
  assert.ok(people.filter(p => gold.has(p.shirt)).length > 375);
  assert.ok(nextBlock.filter(p => purple.has(p.shirt)).length > 375);
  assert.ok(upper.filter(p => purple.has(p.shirt)).length > 300);
  assert.equal(new Set(people.map(p => p.hairHeight)).size, 3);
  assert.ok(
    new Set(people.map(p => p.width / p.height)).size > 400,
    'independent proportions, not uniform scaling',
  );
  assert.ok(people.some(p => p.bald) && people.some(p => !p.bald));
  assert.deepEqual(fanAppearance(seat(85), hash), fanAppearance(seat(85), hash));
});

test('a mixed-tier crowd keeps four instanced draws and frozen time for reduced motion', () => {
  const seats = Array.from({ length: 80 }, (_, n) => seat(n, n * 0.64, n % 2 ? 'upper' : 'lower')),
    crowd = buildCrowd(seats, hash),
    again = buildCrowd(seats, hash);
  assert.equal(crowd.meshes.length, 4);
  for (let i = 0; i < crowd.meshes.length; i++) {
    const mesh = crowd.meshes[i];
    assert.equal(mesh.count, seats.length);
    assert.deepEqual(mesh.instanceMatrix.array, again.meshes[i].instanceMatrix.array);
    assert.deepEqual(mesh.instanceColor.array, again.meshes[i].instanceColor.array);
    assert.ok(Number.isFinite(mesh.boundingSphere.radius) && mesh.boundingSphere.radius > 0);
    const look = mesh.geometry.attributes.kFanLook;
    assert.ok(look instanceof THREE.InstancedBufferAttribute);
    assert.equal(look.count, seats.length);
  }
  const material = crowd.meshes[0].material,
    shader = {
      uniforms: {},
      vertexShader: '#include <common>\n#include <beginnormal_vertex>\n#include <begin_vertex>',
    };
  material.onBeforeCompile(shader);
  crowd.update(1 / 60, 1.3);
  assert.equal(shader.uniforms.kCheer.value, 1.3);
  const time = shader.uniforms.kTime.value;
  crowd.update(0, 0); // Arena's reduced-motion contract.
  assert.equal(shader.uniforms.kTime.value, time);
  assert.equal(shader.uniforms.kCheer.value, 0);
  assert.ok(shader.vertexShader.includes('kRaisedPosition'));
  dispose(crowd);
  dispose(again);
});
