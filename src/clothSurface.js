// Sewn athletic cloth over the existing skinned garment. All coordinates are in the bind pose, so knit, seams and
// pinstripes follow the player's movement without a second mesh, texture atlas, or per-frame geometry update.
import * as THREE from 'three';

export const CLOTH = Object.freeze({ roughness: 0.9, sheen: 0.16, seamInset: 0.011, stitchPitch: 0.005 });

export function clothConstruction(material) {
  const compile = material.onBeforeCompile,
    key = material.customProgramCacheKey.bind(material),
    uniforms = {
      kClothStripe: { value: new THREE.Vector4(0, 0, 0, 0) },
      kClothTrim: { value: new THREE.Color(0xffffff) },
    };
  material.userData.construction = uniforms;
  material.onBeforeCompile = shader => {
    compile(shader);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float kClothSeam; varying float vClothSeam;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClothSeam = kClothSeam;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vClothSeam; uniform vec4 kClothStripe; uniform vec3 kClothTrim;',
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
 float kClothInk = 0.0;
 float kSeamAA = max(fwidth(vClothSeam), 0.0007);
 float kSeam = 1.0 - smoothstep(0.0012, 0.0012 + kSeamAA, abs(vClothSeam - ${CLOTH.seamInset}));
 float kSecondSeam = 1.0 - smoothstep(0.0008, 0.0008 + kSeamAA, abs(vClothSeam - 0.018));
 float kThreadPhase = (vKRest.x + vKRest.y + vKRest.z) / ${CLOTH.stitchPitch};
 float kThreadAA = max(fwidth(kThreadPhase), 0.001);
 float kThread = (1.0 - smoothstep(0.28, 0.28 + kThreadAA, abs(fract(kThreadPhase) - 0.5))) *
                 (1.0 - smoothstep(0.35, 0.85, kThreadAA));
 // The seam has a shallow recessed channel, with individual stitches visible only when their pixels can resolve.
 diffuseColor.rgb *= 1.0 - 0.09 * kSeam - 0.035 * kSecondSeam;
 diffuseColor.rgb = mix(diffuseColor.rgb, kClothTrim, (kSeam + kSecondSeam * 0.5) * kThread * 0.13);
 if (kClothStripe.w > 0.0) {
  float stripe = (vKRest.x + vKRest.y * 0.7) / 0.043;
  float aa = max(fwidth(stripe), 0.001);
  float line = 1.0 - smoothstep(0.022, 0.022 + aa, abs(fract(stripe) - 0.5));
  diffuseColor.rgb = mix(diffuseColor.rgb, kClothStripe.rgb, line * kClothStripe.w);
 }`,
      )
      .replace(
        'diffuseColor.rgb = mix(diffuseColor.rgb, f.rgb, f.a * fm);',
        'diffuseColor.rgb = mix(diffuseColor.rgb, f.rgb, f.a * fm); kClothInk = max(kClothInk, f.a * fm);',
      )
      .replace(
        'diffuseColor.rgb = mix(diffuseColor.rgb, f.rgb, f.a * bm);',
        'diffuseColor.rgb = mix(diffuseColor.rgb, f.rgb, f.a * bm); kClothInk = max(kClothInk, f.a * bm);',
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
 // Heat-transfer lettering is smoother than the open mesh, but remains matte under a hard court light.
 roughnessFactor = mix(roughnessFactor, 0.79, kClothInk);
 roughnessFactor = min(1.0, roughnessFactor + 0.035 * kSeam);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
 {
  float seamHeight = kSeam * (0.4 + 0.6 * kThread) + kSecondSeam * 0.35;
  float fade = 1.0 - smoothstep(3.0, 9.0, length(vViewPosition) / vKWorldScale);
  normal = kPerturb(-vViewPosition, normal, vec2(dFdx(seamHeight), dFdy(seamHeight)) * 0.09 * fade, faceDirection);
 }`,
      );
  };
  material.customProgramCacheKey = () => `${key()}-sewn-cloth-v1`;
  return material;
}
