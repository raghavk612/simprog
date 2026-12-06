// Safari's black blocks: NaN/Inf pixels are caught before anything blurs the broadcast look's HDR image (src/sanitize.js).
// The picture itself is checked in Chrome by scripts/nan-blocks.mjs (a mesh that writes 0/0; before and after).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import {
  SanitizePass,
  SANITIZE_FRAG,
  FINITE_GLSL,
  CEILING,
  NAN_UNIFORMS,
  NAN_MODES,
  nanModeFromUrl,
  setNanMode,
  guardGtao,
} from '../src/sanitize.js';
import { postChain, GLOSS } from '../src/broadcast.js';
import { DofPass, DepthGrab } from '../src/dof.js';
import { lookFeatures } from '../src/graphics.js';

const noFastMathTests = src => {
  assert.doesNotMatch(
    src,
    /\bisnan\s*\(|\bisinf\s*\(/,
    'isnan/isinf are optimised away under Metal fast math',
  );
  assert.doesNotMatch(src, /\b(\w+)\s*!=\s*\1\b/, 'x != x is optimised away under fast math');
};

test('sanitize: tests the exponent bits (not isnan), one fetch for a good pixel, clamps to a safe ceiling', () => {
  assert.match(FINITE_GLSL, /floatBitsToUint/);
  assert.match(FINITE_GLSL, /0x7f800000u/);
  noFastMathTests(SANITIZE_FRAG);
  assert.match(SANITIZE_FRAG, /bad\(c\)/);
  // the neighbours are read only inside the bad-pixel branch
  const main = SANITIZE_FRAG.slice(SANITIZE_FRAG.indexOf('void main'));
  const head = main.slice(0, main.indexOf('if (bad(c))'));
  assert.equal((head.match(/\bat\(/g) || []).length, 1, 'one fetch before the branch');
  assert.match(SANITIZE_FRAG, /texelFetch/, 'an exact copy, not a filtered read');
  assert.doesNotMatch(SANITIZE_FRAG, /texture2D/);
  assert.match(SANITIZE_FRAG, /clamp\(c, 0\.0, ceiling\)/);
  // over the brightest normal pixel (about 4.4 on High) and bloom's threshold, and squares stay under half-float max
  assert.ok(CEILING > 10 && CEILING * CEILING * 2 < 65504, `ceiling ${CEILING}`);
  const p = new SanitizePass();
  assert.equal(p.material.uniforms.ceiling.value, CEILING);
  assert.equal(p.material.depthTest, false, 'a full-screen copy never depth-tests against a stale buffer');
  p.dispose();
});

test('sanitize: the exponent-bits test finds NaN and both infinities, and nothing finite', () => {
  const f = new Float32Array(1),
    u = new Uint32Array(f.buffer),
    bad = x => ((f[0] = x), (u[0] & 0x7f800000) === 0x7f800000);
  for (const x of [NaN, Infinity, -Infinity, 0 / 0]) assert.ok(bad(x), String(x));
  for (const x of [0, -0, 1, -1, 65504, 3.4e38, 1e-45, -2.2]) assert.ok(!bad(x), String(x));
});

test('sanitize: right after the scene render (behind the depth grab), and again after AO/DoF, before bloom', () => {
  for (const level of ['high', 'medium']) {
    const f = lookFeatures(level),
      chain = postChain(f, f.aa),
      at = n => chain.indexOf(n);
    assert.deepEqual(chain.slice(0, 3), ['render', 'grab', 'clean'], `${level}: ${chain}`);
    for (const blur of ['ao', 'dof', 'bloom'])
      if (at(blur) >= 0) assert.ok(at(blur) > at('clean'), `${level}: ${blur}`);
    if (f.ao || f.dof) {
      assert.ok(at('clean2') > Math.max(at('ao'), at('dof')), `${level}: second after AO and DoF`);
      if (f.bloom) assert.equal(at('bloom'), at('clean2') + 1, `${level}: second just before bloom`);
    }
    assert.ok(at('output') > at('clean2'));
  }
  // with nothing after the first that makes or spreads NaN, no second pass
  assert.deepEqual(postChain({ grade: true }, null), ['render', 'grab', 'clean', 'grade', 'output']);
});

test('sanitize: the floor mirror and depth of field leave non-finite samples out of their blurs', () => {
  assert.match(GLOSS.fragmentShader, /floatBitsToUint/);
  assert.match(GLOSS.fragmentShader, /okW\(c\)/);
  assert.match(GLOSS.fragmentShader, /max\(ws, 1e-4\)/);
  const d = new DofPass({ near: 0.1, far: 100 }, new DepthGrab());
  assert.match(d.blur.fragmentShader, /floatBitsToUint/);
  assert.match(d.blur.fragmentShader, /okW\(c\)/);
  assert.match(d.blur.fragmentShader, /okW\(c0\)/);
  for (const src of [GLOSS.fragmentShader, d.blur.fragmentShader]) noFastMathTests(src);
  d.dispose();
});

test('sanitize: the bit test goes through a run-time zero, so a compiler cannot fold it into a float-class test', () => {
  assert.match(FINITE_GLSL, /uniform float kNanKey/);
  assert.match(FINITE_GLSL, /\(floatBitsToUint\(c\) \^ uvec4\(floatBitsToUint\(kNanKey\)\)\) & m/);
  assert.match(FINITE_GLSL, /\(floatBitsToUint\(c\) \^ uvec3\(floatBitsToUint\(kNanKey\)\)\) & m/);
  assert.equal(NAN_UNIFORMS.kNanKey.value, 0);
  // the CPU twin: XOR with the bits of 0.0 changes nothing
  const f = new Float32Array(2),
    u = new Uint32Array(f.buffer);
  f[1] = 0;
  for (const x of [NaN, Infinity, -Infinity]) {
    f[0] = x;
    assert.equal(((u[0] ^ u[1]) & 0x7f800000) >>> 0, 0x7f800000);
  }
});

test('sanitize: ?nan=off|show switches every guarded shader through one shared uniform (no recompile)', () => {
  assert.equal(nanModeFromUrl('?nan=off'), 'off');
  assert.equal(nanModeFromUrl('?perf&nan=show'), 'show');
  assert.equal(nanModeFromUrl('?nan=bogus'), 'on');
  assert.equal(nanModeFromUrl(''), 'on');
  // names every object inherits are no modes
  for (const m of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
    assert.equal(nanModeFromUrl(`?nan=${m}`), 'on', m);
    setNanMode(m);
    assert.equal(NAN_UNIFORMS.kNanMode.value, 0, m);
  }
  const p = new SanitizePass(),
    d = new DofPass({ near: 0.1, far: 100 }, new DepthGrab());
  assert.equal(p.material.uniforms.kNanMode, NAN_UNIFORMS.kNanMode, 'the sanitize pass shares the object');
  assert.equal(d.blur.uniforms.kNanMode, NAN_UNIFORMS.kNanMode, 'the depth of field shares it');
  for (const [m, v] of Object.entries(NAN_MODES)) {
    setNanMode(m);
    assert.equal(p.material.uniforms.kNanMode.value, v);
  }
  setNanMode('on');
  // off: bad() is never true; show: caught values are painted (kNanShow), not repaired
  assert.match(FINITE_GLSL, /kNanMode < 1\.5 &&/);
  assert.match(SANITIZE_FRAG, /if \(bad\(c\) && nanShow\(\)\) c = vec4\(kNanShow, 1\.0\);/);
  p.dispose();
  d.dispose();
});

test('sanitize: ambient occlusion is guarded inside (normals, AO, denoise, and the blend reads a bad AO as 1.0)', () => {
  const ao = new GTAOPass(new THREE.Scene(), new THREE.PerspectiveCamera(), 64, 64);
  assert.deepEqual(guardGtao(ao), [
    'gtao output',
    'denoise output',
    'gtao horizons',
    'gtao flag',
    'gtao directions',
    'gtao sum',
    'gtao show',
    'gtao normal',
    'denoise samples',
    'blend',
    'normals',
  ]);
  assert.match(
    ao.blendMaterial.fragmentShader,
    /if \(bad\(texel\)\) texel = nanShow\(\) \? vec4\(kNanShow, 1\.0\) : vec4\(1\.0\);/,
  );
  for (const m of [ao.gtaoMaterial, ao.pdMaterial, ao.blendMaterial]) {
    assert.match(m.fragmentShader, /floatBitsToUint/);
    assert.equal(m.uniforms.kNanMode, NAN_UNIFORMS.kNanMode);
  }
  const sh = { uniforms: {}, fragmentShader: THREE.ShaderLib.normal.fragmentShader };
  ao.normalMaterial.onBeforeCompile(sh);
  assert.match(
    sh.fragmentShader,
    /#include <normal_fragment_maps>\n if \(bad\(normal\) && !nanShow\(\)\) normal = vec3\(0\.0, 0\.0, 1\.0\);/,
  );
  assert.match(sh.fragmentShader, /uniform float kNanKey/);
  assert.equal(sh.uniforms.kNanKey, NAN_UNIFORMS.kNanKey);
  // a bad AO direction or sum counts as unoccluded (1), never as the 0 a clamp of NaN gives on Metal
  assert.match(
    ao.gtaoMaterial.fragmentShader,
    /if \(bad\(occlusion\)\) \{ kAoBad = true; occlusion = 1\.0; \} ao \+= occlusion;/,
  );
  assert.match(ao.gtaoMaterial.fragmentShader, /cosHorizons = clamp\(cosHorizons, -1\., 1\.\);/);
  ao.dispose();
});

test('sanitize: a bad region reaches 256 px for finite neighbours, and is never repaired to black', () => {
  assert.match(SANITIZE_FRAG, /r <= 256 && n == 0\.0; r \*= 4/);
  assert.match(SANITIZE_FRAG, /: vec4\(0\.18, 0\.18, 0\.18, 1\.0\)/);
});
