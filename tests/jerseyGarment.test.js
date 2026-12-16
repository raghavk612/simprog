import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createJerseyGeometry, garmentPoint } from '../src/jerseyGarment.js';

test('showcase jersey is a connected garment with exactly four real openings', () => {
  const parts = createJerseyGeometry(),
    edges = new Map(),
    vertices = new Map(),
    key = (p, i) => [p.getX(i), p.getY(i), p.getZ(i)].map(n => Math.round(n * 1e5)).join(',');
  for (const name of ['front', 'back', 'panels']) {
    const geometry = parts[name],
      p = geometry.attributes.position,
      index = geometry.index.array;
    for (let i = 0; i < index.length; i += 3) {
      const points = [0, 1, 2].map(j => new THREE.Vector3().fromBufferAttribute(p, index[i + j]));
      const area = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).length();
      assert.ok(area > 1e-8, `${name}: no collapsed triangle`);
      for (let j = 0; j < 3; j++) {
        const a = key(p, index[i + j]),
          b = key(p, index[i + ((j + 1) % 3)]),
          e = [a, b].sort().join('|');
        edges.set(e, (edges.get(e) || 0) + 1);
        for (const [x, y] of [
          [a, b],
          [b, a],
        ]) {
          const neighbors = vertices.get(x) || new Set();
          neighbors.add(y);
          vertices.set(x, neighbors);
        }
      }
    }
  }
  assert.ok(
    [...edges.values()].every(count => count <= 2),
    'no overlapping shells or non-manifold seams',
  );
  const visit = (graph, start, seen) => {
    const stack = [start],
      component = [];
    while (stack.length) {
      const at = stack.pop();
      if (seen.has(at)) continue;
      seen.add(at);
      component.push(at);
      stack.push(...graph.get(at));
    }
    return component;
  };
  assert.equal(
    visit(vertices, vertices.keys().next().value, new Set()).length,
    vertices.size,
    'front, back, sides and shoulder straps join into one garment',
  );
  const boundary = new Map();
  for (const [edge, count] of edges)
    if (count === 1) {
      const [a, b] = edge.split('|');
      for (const [x, y] of [
        [a, b],
        [b, a],
      ]) {
        const neighbors = boundary.get(x) || [];
        neighbors.push(y);
        boundary.set(x, neighbors);
      }
    }
  assert.ok(
    [...boundary.values()].every(neighbors => neighbors.length === 2),
    'every opening is a clean loop',
  );
  const seen = new Set(),
    openings = [];
  for (const start of boundary.keys()) if (!seen.has(start)) openings.push(visit(boundary, start, seen));
  assert.equal(openings.length, 4, 'neck, two armholes, and open hem; no accidental cracks');
  Object.values(parts).forEach(g => g.dispose());
});

test('the jersey has cloth depth, a lower front neckline, correct-facing normals and reversible print UVs', () => {
  const parts = createJerseyGeometry(),
    { front, back } = parts;
  assert.ok(garmentPoint(0, 0, true).y - garmentPoint(0, 0).y > 0.25, 'front V sits below the back collar');
  assert.ok(
    garmentPoint(0, 0.5).z - garmentPoint(0, 0.5, true).z > 0.3,
    'a hollow torso, not stacked planes',
  );
  for (let i = 0; i < front.attributes.position.count; i++) {
    assert.ok(front.attributes.normal.getZ(i) > 0);
    assert.ok(back.attributes.normal.getZ(i) < 0);
    assert.ok(
      Math.abs(front.attributes.uv.getX(i) + back.attributes.uv.getX(i) - 1) < 1e-6,
      'back names read normally after turning the garment',
    );
  }
  for (const geometry of Object.values(parts)) {
    for (const attribute of Object.values(geometry.attributes))
      assert.ok(Array.from(attribute.array).every(Number.isFinite));
    geometry.dispose();
  }
});
