// Keeps NaN and Inf out of the broadcast look's blurs. Safari compiles shaders through Metal with fast math and can run
// mediump as 16-bit floats, so a value that is fine in Chrome (a normalize of a zero vector, a pow of a negative base, a
// divide by about 0, a value over 65504) can come out NaN or Inf there. One such pixel in the HDR scene image is spread by
// bloom's mip chain (and ambient occlusion, depth of field, the floor mirror's blur) into black squares and rectangles, or
// the whole picture. scripts/nan-blocks.mjs reproduces it in Chrome with a mesh that writes 0/0.
//
// The test is on the bits (exponent all ones), because isnan()/isinf() and x != x are optimised away under fast math. The
// bits are XORed with those of a uniform that is 0 at run time (kNanKey) first: a compiler can recognise
// "(bits & 0x7f800000) == 0x7f800000" as a float-class test and fold it away too, but not once it no longer sees the bits.
// SanitizePass costs one texel fetch per pixel; only a bad pixel (rare) reads its nearest finite neighbours and takes their
// mean, so it shows as its surroundings and never reaches a blur. Every value is also clamped to [0, CEILING]: well over the
// brightest normal pixel (about 4.4 measured on High; bloom's threshold is 2.2) and low enough that the squares later
// passes take of it (ACES tone mapping) stay finite at 16 bits. guardGtao does the same inside the ambient occlusion pass.
//
// For testing on a device (production builds too), the page's URL switches it, at run time and with no shader recompile
// (the uniform kNanMode, shared by every guarded shader):
//   ?nan=off   the sanitize passes off and every guard passes values through (the picture as before the fix)
//   ?nan=show  every caught value painted bright magenta instead of repaired (where the NaNs come from)
// Presentation only.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const CEILING = 64;
export const NAN_MODES = { on: 0, show: 1, off: 2 };

/* The uniforms every guarded shader shares (the same objects, so one write switches them all). */
export const NAN_UNIFORMS = { kNanKey: { value: 0 }, kNanMode: { value: 0 } };
export const shareNanUniforms = uniforms => Object.assign(uniforms, NAN_UNIFORMS);

/* The mode the page's URL asks for (?nan=off|show), else 'on'. */
export function nanModeFromUrl(search = globalThis.location?.search || '') {
  const m = new URLSearchParams(search).get('nan');
  return Object.hasOwn(NAN_MODES, m) ? m : 'on';
}
export function setNanMode(mode) {
  NAN_UNIFORMS.kNanMode.value = Object.hasOwn(NAN_MODES, mode) ? NAN_MODES[mode] : 0;
}
setNanMode(nanModeFromUrl());

/* GLSL ES 3.00 (WebGL 2): bad(x) is true for NaN and +-Inf in any component (never with ?nan=off); okW(c) is 1.0 for a
   finite colour, else 0.0; okC(c) is the colour, else black (magenta with ?nan=show, kept in the blur so it shows). */
export const FINITE_GLSL = `
uniform float kNanKey; uniform float kNanMode;
bool bad(vec4 c){ uvec4 m = uvec4(0x7f800000u); return kNanMode < 1.5 && any(equal((floatBitsToUint(c) ^ uvec4(floatBitsToUint(kNanKey))) & m, m)); }
bool bad(vec3 c){ uvec3 m = uvec3(0x7f800000u); return kNanMode < 1.5 && any(equal((floatBitsToUint(c) ^ uvec3(floatBitsToUint(kNanKey))) & m, m)); }
bool bad(float c){ return bad(vec3(c)); }
const vec3 kNanShow = vec3(16.0, 0.0, 16.0); // bright enough to bloom: even one pixel shows
bool nanShow(){ return kNanMode > 0.5; }
float okW(vec3 c){ return bad(c) && !nanShow() ? 0.0 : 1.0; }
vec3 okC(vec3 c){ return bad(c) ? (nanShow() ? kNanShow : vec3(0.0)) : c; }
`;

const VERT =
  'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
export const SANITIZE_FRAG = `precision highp float;
uniform sampler2D tDiffuse; uniform float ceiling;
${FINITE_GLSL}
// texelFetch, not a filtered read: a bilinear copy at not-quite-centred coordinates would soften every edge a little
vec4 at(ivec2 p){ return texelFetch(tDiffuse, clamp(p, ivec2(0), textureSize(tDiffuse, 0) - 1), 0); }
void main(){
 ivec2 p = ivec2(gl_FragCoord.xy);
 vec4 c = at(p);
 if (bad(c) && nanShow()) c = vec4(kNanShow, 1.0);
 else if (bad(c)) {
  // the mean of the nearest finite pixels along the axes: 1 px away, else 4, 16, 64, 256 (a speck, a triangle, a large
  // bad region); a dim grey, not black, if even that finds none
  vec4 acc = vec4(0.0); float n = 0.0;
  for (int r = 1; r <= 256 && n == 0.0; r *= 4) {
   vec4 s = at(p + ivec2(r, 0)); if (!bad(s)) { acc += clamp(s, 0.0, ceiling); n += 1.0; }
   s = at(p - ivec2(r, 0)); if (!bad(s)) { acc += clamp(s, 0.0, ceiling); n += 1.0; }
   s = at(p + ivec2(0, r)); if (!bad(s)) { acc += clamp(s, 0.0, ceiling); n += 1.0; }
   s = at(p - ivec2(0, r)); if (!bad(s)) { acc += clamp(s, 0.0, ceiling); n += 1.0; }
  }
  c = n > 0.0 ? acc / n : vec4(0.18, 0.18, 0.18, 1.0);
 }
 gl_FragColor = clamp(c, 0.0, ceiling);
}`;

/* A composer pass that replaces every non-finite pixel with its neighbours' mean and clamps the rest to [0, CEILING]. */
export class SanitizePass extends Pass {
  constructor() {
    super();
    this.material = new THREE.ShaderMaterial({
      name: 'Sanitize',
      uniforms: shareNanUniforms({
        tDiffuse: { value: null },
        ceiling: { value: CEILING },
      }),
      vertexShader: VERT,
      fragmentShader: SANITIZE_FRAG,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.material);
  }
  render(renderer, writeBuffer, readBuffer) {
    this.material.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    if (this.clear) renderer.clear();
    this.quad.render(renderer);
  }
  dispose() {
    this.material.dispose();
    this.quad.dispose();
  }
}

/* Guards three's GTAOPass (ambient occlusion, High) inside: its normal render (a zero normal normalises to NaN), the AO
   and the denoise outputs, the denoise's samples, and the blend, where an AO value that is still not finite reads as 1.0
   (no darkening), so a NaN in the AO buffers never multiplies a square into the picture. Returns the patch points found. */
export function guardGtao(ao) {
  const found = [];
  const patch = (m, from, to, key) => {
    if (!m.fragmentShader.includes(from)) return;
    m.fragmentShader = m.fragmentShader.replace(from, to);
    found.push(key);
  };
  for (const [m, key] of [
    [ao.gtaoMaterial, 'gtao'],
    [ao.pdMaterial, 'denoise'],
    [ao.blendMaterial, 'blend'],
  ]) {
    shareNanUniforms(m.uniforms);
    m.fragmentShader = FINITE_GLSL + m.fragmentShader;
    if (key !== 'blend')
      patch(
        m,
        'gl_FragColor = FRAGMENT_OUTPUT;',
        'gl_FragColor = FRAGMENT_OUTPUT; if (bad(gl_FragColor)) gl_FragColor = nanShow() ? vec4(kNanShow, 1.0) : vec4(1.0);',
        `${key} output`,
      );
    m.needsUpdate = true;
  }
  // inside the AO estimate: a horizon cosine that sums past 1 (sqrt and acos of it are NaN), or any NaN direction, which
  // a clamp (Metal: fmax(NaN, 0) = 0) would otherwise turn into full occlusion, a black square: that direction counts
  // as unoccluded
  patch(
    ao.gtaoMaterial,
    'vec2 sinHorizons = sqrt(1. - cosHorizons * cosHorizons);',
    'if (kNanMode < 1.5) cosHorizons = clamp(cosHorizons, -1., 1.); vec2 sinHorizons = sqrt(1. - cosHorizons * cosHorizons);',
    'gtao horizons',
  );
  patch(ao.gtaoMaterial, 'float ao = 0.0;', 'float ao = 0.0; bool kAoBad = false;', 'gtao flag');
  patch(
    ao.gtaoMaterial,
    'ao += occlusion;',
    'if (bad(occlusion)) { kAoBad = true; occlusion = 1.0; } ao += occlusion;',
    'gtao directions',
  );
  patch(
    ao.gtaoMaterial,
    'ao = clamp(ao / float(DIRECTIONS), 0., 1.);',
    'if (bad(ao)) { kAoBad = true; ao = float(DIRECTIONS); } ao = clamp(ao / float(DIRECTIONS), 0., 1.);',
    'gtao sum',
  );
  patch(
    ao.gtaoMaterial,
    'gl_FragColor = FRAGMENT_OUTPUT;',
    'gl_FragColor = FRAGMENT_OUTPUT; if (kAoBad && nanShow()) gl_FragColor = vec4(kNanShow, 1.0);',
    'gtao show',
  );
  // a NaN normal that still gets through (Chrome's clamp turns it into full occlusion: a black square) reads as no AO
  patch(
    ao.gtaoMaterial,
    'vec3 viewNormal = getViewNormal(vUv);',
    'vec3 viewNormal = getViewNormal(vUv); if (bad(viewNormal)) { gl_FragColor = nanShow() ? vec4(kNanShow, 1.0) : vec4(1.0); return; }',
    'gtao normal',
  );
  patch(
    ao.pdMaterial,
    'float w = lumaSimilarity * depthSimilarity * normalSimilarity;',
    'float w = lumaSimilarity * depthSimilarity * normalSimilarity; if (bad(vec4(neighborColor, w))) { w = 0.0; neighborColor = vec3(1.0); }',
    'denoise samples',
  );
  patch(
    ao.blendMaterial,
    'vec4 texel = texture2D( tDiffuse, vUv );',
    'vec4 texel = texture2D( tDiffuse, vUv ); if (bad(texel)) texel = nanShow() ? vec4(kNanShow, 1.0) : vec4(1.0);',
    'blend',
  );
  // the normals: MeshNormalMaterial normalises the interpolated normal, NaN where it is zero
  const nm = ao.normalMaterial;
  nm.onBeforeCompile = sh => {
    shareNanUniforms(sh.uniforms);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <packing>', '#include <packing>\n' + FINITE_GLSL)
      .replace(
        '#include <normal_fragment_maps>',
        // (with ?nan=show the NaN goes on, so the AO guards after it paint it)
        '#include <normal_fragment_maps>\n if (bad(normal) && !nanShow()) normal = vec3(0.0, 0.0, 1.0);',
      );
  };
  nm.customProgramCacheKey = () => 'kNanGuard';
  found.push('normals');
  return found;
}
