// Keeps NaN and Inf out of the broadcast look's blurs. Safari compiles shaders through Metal with fast math and can run
// mediump as 16-bit floats, so a value that is fine in Chrome (a normalize of a zero vector, a pow of a negative base, a
// divide by about 0, a value over 65504) can come out NaN or Inf there. One such pixel in the HDR scene image is spread by
// bloom's mip chain (and ambient occlusion, depth of field, the floor mirror's blur) into black squares and rectangles, or
// the whole picture. scripts/nan-blocks.mjs reproduces it in Chrome with a mesh that writes 0/0.
//
// The test is on the bits (exponent all ones), because isnan()/isinf() and x != x are optimised away under fast math.
// SanitizePass costs one texel fetch per pixel; only a bad pixel (rare) reads its nearest finite neighbours and takes their
// mean, so it shows as its surroundings and never reaches a blur. Every value is also clamped to [0, CEILING]: well over the
// brightest normal pixel (about 4.4 measured on High; bloom's threshold is 2.2) and low enough that the squares later
// passes take of it (ACES tone mapping) stay finite at 16 bits. Presentation only.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const CEILING = 64;

/* GLSL ES 3.00 (WebGL 2): bad(x) is true for NaN and +-Inf in any component; okW(c) is 1.0 for a finite colour, else 0.0. */
export const FINITE_GLSL = `
bool bad(vec4 c){ return any(equal(floatBitsToUint(c) & uvec4(0x7f800000u), uvec4(0x7f800000u))); }
bool bad(vec3 c){ return any(equal(floatBitsToUint(c) & uvec3(0x7f800000u), uvec3(0x7f800000u))); }
float okW(vec3 c){ return bad(c) ? 0.0 : 1.0; }
vec3 okC(vec3 c){ return bad(c) ? vec3(0.0) : c; }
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
 if (bad(c)) {
  // the mean of the nearest finite pixels: one away, else four, else sixteen (a NaN speck, or a whole bad triangle)
  vec4 acc = vec4(0.0); float n = 0.0;
  for (int r = 1; r <= 16 && n == 0.0; r *= 4) {
   vec4 s = at(p + ivec2(r, 0)); if (!bad(s)) { acc += clamp(s, 0.0, ceiling); n += 1.0; }
   s = at(p - ivec2(r, 0)); if (!bad(s)) { acc += clamp(s, 0.0, ceiling); n += 1.0; }
   s = at(p + ivec2(0, r)); if (!bad(s)) { acc += clamp(s, 0.0, ceiling); n += 1.0; }
   s = at(p - ivec2(0, r)); if (!bad(s)) { acc += clamp(s, 0.0, ceiling); n += 1.0; }
  }
  c = n > 0.0 ? acc / n : vec4(0.0, 0.0, 0.0, 1.0);
 }
 gl_FragColor = clamp(c, 0.0, ceiling);
}`;

/* A composer pass that replaces every non-finite pixel with its neighbours' mean and clamps the rest to [0, CEILING]. */
export class SanitizePass extends Pass {
  constructor() {
    super();
    this.material = new THREE.ShaderMaterial({
      name: 'Sanitize',
      uniforms: {
        tDiffuse: { value: null },
        ceiling: { value: CEILING },
      },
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
