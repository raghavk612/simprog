import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prepareCloth } from '../src/clothFit.js';
import { cpuMs, raised, slowdown } from './slowdown.js';

const REF_UNITS = 3; // the reference work timed beside each fit (tests/slowdown.js)
const BUDGET_MS = 600; // one template's fit on the idle dev machine
const CI_ALLOWANCE = 1.5; // GitHub's shared runners (CI=true): see below

const load = v => {
  const buf = fs.readFileSync(new URL(`../public/models/players/${v}.glb`, import.meta.url));
  return new Promise((res, rej) =>
    new GLTFLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej),
  );
};
test('cloth fit: skin under the kit and sleeves is marked, skin at the openings and on the face and hands is not', async () => {
  for (const v of ['guard', 'forward', 'center']) {
    // its own CPU time, not the wall clock (the suite runs files in parallel: a busy machine is not a slow fit), against
    // the budget raised by as much as the machine is slowed right now (tests/slowdown.js; the less of two measures, just
    // before and just after the fit): on a loaded Mac the same fit took 680-790 ms of CPU, its cores and caches shared
    const g = await load(v),
      before = slowdown(REF_UNITS),
      t0 = cpuMs(),
      r = prepareCloth(g),
      ms = cpuMs() - t0,
      busy = Math.min(before, slowdown(REF_UNITS));
    // GitHub's shared runners (CI=true) run this fit about 1.7x slower than a dev machine, so they get 1.5x the
    // budget at least: that allowance and the measured slowdown both say how much slower the machine is, so the larger
    // counts, not both (raised). A real regression still fails both. The players-look kit (binding, sleeves, socks) made
    // the first, cold fit slower: 350-520 ms here against 200-270 before, 680-700 ms on the runners
    const budget = raised(BUDGET_MS, busy, process.env.CI ? CI_ALLOWANCE : 1);
    assert.ok(
      ms < budget,
      `${v}: worked out at load in ${ms.toFixed(0)} ms of CPU (budget ${budget.toFixed(0)}: ${BUDGET_MS} raised for this machine, measured ×${busy.toFixed(2)})`,
    );
    assert.equal(prepareCloth(g), r, 'once per template');
    const named = {};
    g.scene.traverse(o => o.isMesh && (named[o.name] = o));
    const cover = named.body_mesh.geometry.attributes.kCover,
      pos = named.body_mesh.geometry.attributes.position,
      skin = named.body_mesh.geometry.attributes.skinIndex,
      bones = named.body_mesh.skeleton.bones.map(b => b.name),
      at = (i, s) => cover.getComponent(i, s);
    let kit = 0,
      wrongly = 0;
    for (let i = 0; i < cover.count; i++) {
      if (at(i, 0)) kit++;
      // a hand or a forearm (skinned to the wrist or elbow) is never under the kit
      const b = bones[skin.getX(i)];
      if (at(i, 0) && /wrist|elbow|head|neck/.test(b)) wrongly++;
    }
    // (the build drops the skin wholly under the kit, so what is left to mark is the skin near its openings: 250-550)
    assert.ok(kit > 200, `${v}: the torso and hips under the kit (${kit})`);
    assert.equal(wrongly, 0, `${v}: no arm, hand or head skin is hidden by the kit`);
    void pos;
    assert.ok(named.body_mesh_lod1.geometry.attributes.kCover, 'the far mesh has it too');
  }
});
test('hand fit: each wrist, its knuckle line part-way down the hand, and the fingers below it', async () => {
  const { handFit } = await import('../src/clothFit.js');
  for (const v of ['guard', 'center']) {
    const g = await load(v),
      named = {};
    g.scene.traverse(o => o.isMesh && (named[o.name] = o));
    const h = handFit(named.body_mesh),
      bones = named.body_mesh.skeleton.bones;
    assert.equal(bones[h.R.wrist].name, 'wrist_R');
    assert.equal(bones[h.L.wrist].name, 'wrist_L');
    assert.ok(h.R.knuckle[0] < 0 && h.L.knuckle[0] > 0, 'right hand on his right (-x)');
    assert.ok(h.R.length > 0.08 && h.R.length < 0.18, `${v}: finger length ${h.R.length.toFixed(3)}`);
  }
});

test('binding: one tube per opening (neck, armholes, waist, legs), lifted off the body along the skin (not fattened)', async () => {
  for (const v of ['guard', 'forward', 'center']) {
    const g = await load(v),
      named = {};
    g.scene.traverse(o => o.isMesh && (named[o.name] = o));
    {
      // the binding's pieces (welded at 2 mm): one closed tube per opening, each 0.2 units across or more (no scraps)
      const a = named.trim_mesh.geometry.attributes.position,
        idx = named.trim_mesh.geometry.index.array,
        id = new Map(),
        up = [],
        root = x => (up[x] === x ? x : (up[x] = root(up[x]))),
        vid = i => {
          const k = [0, 1, 2].map(c => Math.round(a.getComponent(i, c) / 0.002)).join();
          if (!id.has(k)) id.set(k, up.push(up.length) - 1);
          return id.get(k);
        };
      for (let t = 0; t < idx.length; t += 3) {
        const r = root(vid(idx[t]));
        up[root(vid(idx[t + 1]))] = r;
        up[root(vid(idx[t + 2]))] = r;
      }
      const box = new Map();
      for (let i = 0; i < a.count; i++) {
        const r = root(vid(i));
        if (!box.has(r)) box.set(r, new THREE.Box3());
        box.get(r).expandByPoint(new THREE.Vector3().fromBufferAttribute(a, i));
      }
      const sizes = [...box.values()].map(b => Math.max(...b.getSize(new THREE.Vector3()).toArray()));
      assert.equal(sizes.length, 6, `${v}: binding pieces ${sizes.map(s => s.toFixed(2)).join(', ')}`);
      assert.ok(Math.min(...sizes) >= 0.2, `${v}: no scrap of binding (${Math.min(...sizes).toFixed(3)})`);
    }
    prepareCloth(g);
    const trim = named.trim_mesh,
      push = trim.geometry.attributes.kPush,
      pos = trim.geometry.attributes.position,
      skin = named.body_mesh.geometry.attributes.position,
      used = new Set(trim.geometry.index.array);
    assert.ok(push, `${v}: kPush on the binding`);
    assert.equal(named.trim_mesh_lod1.geometry.attributes.kPush, push, `${v}: the far mesh shares it`);
    // the push agrees with the outward normal of the nearest skin the kit lies on (torso and thighs; a hand hangs beside
    // the shorts in the rest pose, palm in, and would push the binding into the body)
    const body = named.body_mesh,
      bones = body.skeleton.bones.map(b => b.name),
      si = body.geometry.attributes.skinIndex,
      sw = body.geometry.attributes.skinWeight,
      sn = body.geometry.attributes.normal,
      main = i => [0, 1, 2, 3].reduce((b, k) => (sw.getComponent(i, k) > sw.getComponent(i, b) ? k : b), 0),
      onTorso = i =>
        ['pelvis', 'spine', 'chest', 'hip_L', 'hip_R'].includes(bones[si.getComponent(i, main(i))]),
      S = Array.from({ length: skin.count }, (_, i) => i).filter(onTorso),
      at = i => new THREE.Vector3().fromBufferAttribute(skin, i);
    let away = 0,
      n = 0;
    for (const i of used) {
      if (n >= 200 || i % 3) continue; // a sample is enough
      const p = new THREE.Vector3().fromBufferAttribute(pos, i),
        d = new THREE.Vector3().fromBufferAttribute(push, i),
        q = S.reduce((b, j) => (at(j).distanceTo(p) < at(b).distanceTo(p) ? j : b), S[0]);
      assert.ok(Math.abs(d.length() - 1) < 1e-3);
      if (d.dot(new THREE.Vector3().fromBufferAttribute(sn, q)) > 0.5) away++;
      n++;
    }
    assert.ok(
      away / n > 0.95,
      `${v}: ${((100 * away) / n).toFixed(0)}% of the binding lifted out from the body`,
    );
  }
});

test('sleeves: one plane at each end, the sleeve whole between them; the skin of the sleeved limb is marked', async () => {
  const { sleeveRims } = await import('../src/clothFit.js');
  for (const v of ['guard', 'forward', 'center']) {
    const g = await load(v),
      named = {};
    g.scene.traverse(o => o.isMesh && (named[o.name] = o));
    const r = prepareCloth(g).sleeves;
    for (const [k, mesh] of [
      ['arm', named.sleeve_arm_mesh],
      ['leg', named.sleeve_leg_mesh],
    ]) {
      const p = mesh.geometry.attributes.position;
      let lo = Infinity,
        hi = -Infinity;
      for (let i = 0; i < p.count; i++) ((lo = Math.min(lo, p.getY(i))), (hi = Math.max(hi, p.getY(i))));
      assert.deepEqual(r[k], sleeveRims(mesh));
      assert.ok(r[k].top <= hi && r[k].top > hi - 0.1, `${v} ${k}: top plane at the top rim`);
      assert.ok(r[k].bottom >= lo && r[k].bottom < lo + 0.1, `${v} ${k}: bottom plane at the bottom rim`);
      assert.ok(r[k].top - r[k].bottom > 0.25, `${v} ${k}: most of the sleeve kept`);
    }
    // marked skin: on the right arm for the arm sleeve, the left leg for the leg sleeve (by position in the bind pose)
    const c = named.body_mesh.geometry.attributes.kCover,
      bp = named.body_mesh.geometry.attributes.position;
    let arm = 0,
      wrongArm = 0,
      leg = 0,
      wrongLeg = 0;
    for (let i = 0; i < c.count; i++) {
      if (c.getY(i)) (arm++, bp.getX(i) > -0.1 && wrongArm++); // his right is -x
      if (c.getZ(i)) (leg++, (bp.getX(i) < -0.02 || bp.getY(i) > 1.2) && wrongLeg++);
    }
    assert.ok(arm > 100 && wrongArm === 0, `${v}: arm skin marked (${arm}, ${wrongArm} elsewhere)`);
    assert.ok(leg > 100 && wrongLeg === 0, `${v}: leg skin marked (${leg}, ${wrongLeg} elsewhere)`);
  }
});
test('kit edges: the neck, armholes, waist and legs end inside their binding (no rim of kit beyond it), without folds', async () => {
  const { fitKitEdges } = await import('../src/clothFit.js');
  for (const v of ['guard', 'forward', 'center']) {
    const g = await load(v),
      named = {};
    g.scene.traverse(o => o.isMesh && (named[o.name] = o));
    const raw = named.jersey_mesh.geometry.attributes.position.array.slice(),
      { edges } = prepareCloth(g);
    // the GLB's cut edges run outside the tube in many places, up to about 4.5 cm (the shoulder straps' flaps)
    for (const k of ['jersey', 'shorts']) {
      assert.ok(edges[k].moved > 80, `${v} ${k}: ${edges[k].moved} edge vertices into the binding`);
      assert.ok(edges[k].worst < 0.05, `${v} ${k}: largest move ${edges[k].worst.toFixed(3)}`);
    }
    // the far kit shares the near one's vertices
    assert.equal(
      named.jersey_mesh_lod1.geometry.attributes.position,
      named.jersey_mesh.geometry.attributes.position,
    );
    // done: asked again, nothing is outside (at most a vertex or two by under a millimetre: an edge vertex already in
    // the tube moves with its neighbours)
    for (const k of ['jersey', 'shorts']) {
      const again = fitKitEdges(named[`${k}_mesh`], named.trim_mesh);
      assert.ok(
        again.moved <= 3 && again.worst < 0.001,
        `${v} ${k}: ${again.moved} outside, by ${again.worst}`,
      );
    }
    // the fabric followed without folding over: at most a few small triangles at the top of the shoulder straps,
    // squeezed between the neck's and the armhole's bindings, turn by more than about 80 degrees
    const J = named.jersey_mesh.geometry,
      idx = J.index.array,
      now = J.attributes.position.array,
      tri = (A, t) =>
        new THREE.Triangle(...[0, 1, 2].map(e => new THREE.Vector3().fromArray(A, idx[t + e] * 3))),
      n0 = new THREE.Vector3(),
      n1 = new THREE.Vector3();
    let folded = 0;
    for (let t = 0; t < idx.length; t += 3) {
      const a = tri(raw, t),
        b = tri(now, t);
      if (a.getArea() < 1e-9) continue;
      if (a.getNormal(n0).dot(b.getNormal(n1)) < 0.2) {
        folded++;
        assert.ok(a.getArea() < 2.5e-4, `${v}: a folded triangle of ${(a.getArea() * 1e4).toFixed(2)} cm2`);
        assert.ok(
          b.getMidpoint(n0).y > 0.8 * Math.max(...now.filter((_, i) => i % 3 === 1)),
          `${v}: fold at the shoulder`,
        );
      }
    }
    assert.ok(folded <= 12, `${v}: ${folded} triangles folded`);
  }
});

test('tailored kit: shallower armholes and tapered hems preserve the rig, seams and tangent frames', async () => {
  const { boundaryLoops } = await import('../scripts/kit-topology.mjs');
  for (const variant of ['guard', 'forward', 'center']) {
    const g = await load(variant),
      named = {},
      bones = {};
    g.scene.updateMatrixWorld(true);
    g.scene.traverse(o => {
      if (o.isMesh) named[o.name] = o;
      if (o.isBone) bones[o.name] = o;
    });
    const shoulder = bones.shoulder_L.getWorldPosition(new THREE.Vector3()),
      scale = shoulder.y / 1.65734,
      jersey = named.jersey_mesh.geometry,
      shorts = named.shorts_mesh.geometry,
      jp = jersey.attributes.position,
      sp = shorts.attributes.position,
      lowerArmhole = [],
      rawShorts = sp.array.slice(),
      minY = Math.min(...Array.from({ length: sp.count }, (_, i) => sp.getY(i))),
      hems = Array.from({ length: sp.count }, (_, i) => i).filter(i => sp.getY(i) < minY + 0.025 * scale),
      rig = Object.fromEntries(Object.entries(bones).map(([name, b]) => [name, b.position.toArray()])),
      attributes = Object.fromEntries(
        ['jersey_mesh', 'shorts_mesh', 'trim_mesh'].map(name => [
          name,
          Object.fromEntries(
            ['uv', 'skinIndex', 'skinWeight'].map(key => [
              key,
              named[name].geometry.attributes[key].array.slice(),
            ]),
          ),
        ]),
      );
    for (let i = 0; i < jp.count; i++)
      if (
        Math.abs(jp.getX(i)) > shoulder.x * 0.65 &&
        jp.getY(i) > shoulder.y - 0.24 * scale &&
        jp.getY(i) < shoulder.y - 0.19 * scale
      )
        lowerArmhole.push([i, jp.getY(i)]);
    assert.ok(lowerArmhole.length > 5, `${variant}: sampled the bottom of each armhole`);
    prepareCloth(g);
    const lift = lowerArmhole.reduce((sum, [i, y]) => sum + jp.getY(i) - y, 0) / lowerArmhole.length;
    assert.ok(lift > 0.02 * scale, `${variant}: underarms rise ${(lift * 100).toFixed(1)} cm`);
    const width = array => Math.max(...hems.map(i => Math.abs(array[i * 3]))),
      taper = width(sp.array) / width(rawShorts);
    assert.ok(taper < 0.96 && taper > 0.86, `${variant}: hem width ratio ${taper.toFixed(3)}`);
    for (const [name, values] of Object.entries(attributes)) {
      const mesh = named[name],
        geometry = mesh.geometry;
      for (const [key, raw] of Object.entries(values))
        assert.deepEqual(geometry.attributes[key].array, raw, `${variant} ${name}: ${key} unchanged`);
      const normal = geometry.attributes.normal,
        tangent = geometry.attributes.tangent;
      for (let i = 0; i < normal.count; i++) {
        const n = new THREE.Vector3().fromBufferAttribute(normal, i),
          t = new THREE.Vector3().fromBufferAttribute(tangent, i);
        assert.ok(Math.abs(n.length() - 1) < 1e-4 && Math.abs(t.length() - 1) < 1e-4);
        assert.ok(Math.abs(n.dot(t)) < 1e-4, `${variant} ${name}: valid normal-map tangent frame`);
      }
    }
    for (const [name, position] of Object.entries(rig))
      assert.deepEqual(bones[name].position.toArray(), position);
    for (const [mesh, count] of [
      [jersey, 4],
      [shorts, 3],
    ]) {
      const loops = boundaryLoops(mesh.attributes.position.array, mesh.index.array, 0.001);
      assert.equal(loops.loops.length, count, `${variant}: every garment opening stays whole`);
    }
  }
});
