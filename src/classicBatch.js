// The classic (Low) figures drawn as one instanced mesh per body part for all ten players (presentation only): about 200
// draw calls become 17 (plus the textured number, nameplate and captain badge each player keeps). On Low, where the device
// is weakest, the figures' draw calls were 44% of the frame.
// The figures themselves are untouched (src/players.js classicBody: the same parts and pivots the Arena poses, the same
// body interface); their own meshes leave the main camera's layer, and every frame each part's world matrix and colour are
// copied into its instance. A part that is hidden (the head in Player view, a player who is not drawn) is drawn at zero
// scale. Shadows and the court mirror see the instances.
// A part with a band (userData.band: the sock on the shin, the sole on the shoe, src/players.js classicBody) is drawn in
// its band colour below a height of its own geometry, per instance (attribute kBand: rgb and the height), on the same
// instanced mesh: no extra draw.
// Each instance also carries its player's near fade (attribute kFade: Player view fades a figure right at the lens,
// src/nearFade.js; 1, drawn in full, everywhere else).
import * as THREE from 'three';
import { DITHER_GLSL, nearFadeTest } from './nearFade.js';

export const HIDDEN_LAYER = 31; // where a batched figure's own meshes go (no camera renders it)
const keep = m => !!m.material?.map; // textured parts (number, nameplate, badge) stay as they are

/* The batched meshes of a classic body, in a fixed order. */
const partsOf = body => {
  const out = [];
  body.root.traverse(o => {
    if (o.isMesh && !keep(o)) out.push(o);
  });
  return out;
};
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0),
  _frustum = new THREE.Frustum(),
  _pv = new THREE.Matrix4(),
  _sphere = new THREE.Sphere(new THREE.Vector3(), 1.4); // round a standing figure (about 2 units tall)

/* The per-instance near fade (attribute kFade) on a batch material, after whatever it compiles before. */
function fadedInstances(m, key) {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float kFade; varying float vKFade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKFade = kFade;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vKFade;\n${DITHER_GLSL}`)
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>\n${nearFadeTest('vKFade')}`,
      );
  };
  m.customProgramCacheKey = () => key;
  return m;
}

/* The batch's material for parts with a band: below kBand.w (the part's own y) the band colour replaces the part's. */
function bandedMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68 });
  m.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec4 kBand; varying vec4 vKBand; varying float vKY;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKBand = kBand; vKY = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vKBand; varying float vKY;')
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n if (vKY < vKBand.w) diffuseColor.rgb = vKBand.rgb;',
      );
  };
  return fadedInstances(m, 'kangs-classic-band');
}

export class ClassicBatch {
  constructor(scene, size = 10) {
    this.scene = scene;
    this.size = size;
    this.meshes = null;
    this.bodies = new WeakSet();
    this.material = fadedInstances(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.68 }),
      'kangs-classic-part',
    );
    this.banded = bandedMaterial();
  }
  /* Builds the instanced meshes from the first classic body seen (every classic body has the same part shapes). */
  build(body) {
    this.meshes = partsOf(body).map(m => {
      const band = !!m.userData.band,
        geo = m.geometry.clone(); // its own: the instance attributes stay off the figures' meshes
      if (band)
        geo.setAttribute('kBand', new THREE.InstancedBufferAttribute(new Float32Array(this.size * 4), 4));
      geo.setAttribute('kFade', new THREE.InstancedBufferAttribute(new Float32Array(this.size).fill(1), 1));
      const im = new THREE.InstancedMesh(geo, band ? this.banded : this.material, this.size);
      im.frustumCulled = false; // the players move every frame: bounds from the instances would go stale
      im.castShadow = true;
      im.receiveShadow = false;
      im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.size * 3), 3);
      for (let i = 0; i < this.size; i++) im.setMatrixAt(i, ZERO);
      this.scene.add(im);
      return im;
    });
  }
  /* Copies the classic players' parts into the instances; players with another body take no slot. Given a camera, a
     player outside its view takes none either (each figure used to be culled on its own); the caller passes none when
     the figures cast shadows, since one out of view can still shadow what is in it. */
  update(people, camera = null) {
    if (camera) {
      camera.updateMatrixWorld();
      _frustum.setFromProjectionMatrix(
        _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
    }
    let any = false;
    for (const p of people) if (p.userData.body?.style === 'classic') any = true;
    if (!any) {
      if (this.meshes) for (const im of this.meshes) im.visible = false;
      return;
    }
    // only the figures in view are written, one after another, and the meshes draw just that many instances (a figure
    // out of view costs nothing, as when each was culled on its own)
    let n = 0;
    for (const p of people) {
      const body = p.userData.body;
      if (body?.style !== 'classic') continue;
      if (!this.meshes) this.build(body);
      if (!this.bodies.has(body)) {
        this.bodies.add(body);
        body.root.traverse(o => o.isMesh && !keep(o) && o.layers.set(HIDDEN_LAYER));
      }
      if (!p.visible) continue;
      if (
        camera &&
        !_frustum.intersectsSphere(
          _sphere.set(_sphere.center.set(p.position.x, p.position.y + 1, p.position.z), 1.4),
        )
      )
        continue;
      p.updateWorldMatrix(true, true);
      const parts = (body.batchParts ??= partsOf(body));
      parts.forEach((m, k) => {
        const im = this.meshes[k];
        if (!im) return;
        let shown = true;
        for (let o = m; shown && o && o !== p; o = o.parent) shown = o.visible; // the head in Player view
        im.setMatrixAt(n, shown ? m.matrixWorld : ZERO);
        im.setColorAt(n, m.material.color);
        const b = m.userData.band,
          kb = im.geometry.attributes.kBand;
        if (b && kb) kb.setXYZW(n, b.color.r, b.color.g, b.color.b, b.y);
        im.geometry.attributes.kFade.setX(n, p.userData.nearFade ?? 1);
      });
      n++;
    }
    for (const im of this.meshes || []) {
      im.count = n;
      im.visible = n > 0;
      im.instanceMatrix.needsUpdate = true;
      im.instanceColor.needsUpdate = true;
      if (im.geometry.attributes.kBand) im.geometry.attributes.kBand.needsUpdate = true;
      im.geometry.attributes.kFade.needsUpdate = true;
    }
  }
  /* The court mirror (src/broadcast.js) renders one layer; the instances join it when it is on. */
  enableLayer(n) {
    for (const im of this.meshes || []) im.layers.enable(n);
  }
}
