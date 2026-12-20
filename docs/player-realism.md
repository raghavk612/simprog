# Shared athlete appearance

This pass improves the existing athletes used by live games and practice. It keeps their 17-bone rig, heights,
joint positions, hand reach, garment fit, UVs, skin weights and baked normal/AO atlases. The result remains an
original, lightweight game model; it is not a scanned or photorealistic human asset.

## Modeling and materials

- `src/playerAppearance.js` refines the bind-pose head, upper arms, forearms and calves. The heavy brow shelf and
  square cheek/jaw transitions are softened; the arm and calf volumes taper into their joints. Deformations stay
  below 0.02 model units. The vertex Jacobian transports the existing normal/tangent frame so the atlas still
  follows the refined surface. Indices, UVs, bone transforms and clothing positions do not change.
- Buzz, crop, fade and rows hair get restrained silhouette variation. The fade's high crown is compressed above
  the hairline. The hair material has a broader, weaker highlight so it reads as fibers rather than polished plastic.
- A single mesh contains both convex almond-shaped eye surfaces, fitted against the actual head triangles and
  rigidly weighted to the existing head bone. A small generated iris map and restrained physical clearcoat replace
  reliance on tiny painted white dots. The eye mesh is a child of the head mesh, so first-person head hiding also
  hides the eyes. There is no transparent cornea shell or extra skeleton.
- The existing face painting has lighter socket shadows and less heavy brows. Skin retains the baked fine detail,
  with subtle large-scale color variation, moderated pore bump and a soft surface highlight. The existing wrap-light
  approximation is retained; this does **not** implement full multi-layer subsurface scattering.
- The separate cloth pass in `clothSurface.js`/`clothFit.js` supplies the fitted jersey and shorts: knit response,
  opening seams, shaped fabric, team printing and the shop kit's colors. Anatomy preparation runs before cloth
  preparation and does not modify cloth vertices or its cached seam attributes.

## References and asset decision

- [NVIDIA, GPU Gems 3 chapter 14: realistic real-time skin](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-14-advanced-techniques-realistic-real-time-skin)
  explains the separate roles of surface reflection, fine detail and subsurface transport. It informed the material
  balance and the explicit limitation above; the chapter's multi-pass diffusion method is not copied into this game.
- [Three.js MeshPhysicalMaterial](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) documents clearcoat as
  a reflective surface layer and warns that optional physical effects increase per-pixel cost. The eyes use a single
  opaque surface with a small clearcoat value, without transmission or a second shell.
- [Khronos glTF PBR](https://www.khronos.org/gltf/pbr/) and the
  [glTF 2.0 specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.pdf) provide the material and tangent-frame
  basis. Existing atlas UVs and tangent handedness remain intact.
- [Blender Studio's base-mesh workflow](https://studio.blender.org/training/realistic-human-research/use-of-base-meshes/)
  and the [official Blender demo/asset downloads](https://www.blender.org/download/demo-files/) were reviewed as
  possible modeling resources. Blender's Human Base Meshes bundle is available under CC0. A wholesale replacement
  would require retargeting this game's custom skeleton, refitting every garment/accessory and regenerating all three
  atlases. No third-party model or texture was imported; all new geometry and maps in this pass are original code.

## Budget and verification

Both eyes add one skinned draw call and 360 triangles per near athlete on Medium/High. They are hidden on Low,
Lite and LOD1, use the same skeleton, and do not cast a separate shadow. The 256×96 generated map requires no network download.
Geometry and material/map ownership are explicit, and disposal frees the eyes without freeing shared GLB geometry.

The largest visible combinations (afro, headband, both sleeves and eyes) remain below the existing 15,000-triangle
per-athlete limit: guard **14,695**, forward **14,881**, center **14,983**. These are geometry counts, not a measured FPS
claim. Bind-pose refinement runs once per loaded template, not each frame.

The focused appearance/material/cloth/head suites pass 40 tests. New checks cover all three variants: unchanged rigs,
garment positions, topology, weights and UVs; bounded finite vertex displacement; unit orthogonal normal/tangent frames;
no collapsed or inverted triangles; idempotent refinement; eye winding, head attachment, quality/LOD switches and
resource disposal. Practice conversion also verifies owned eye geometry stays disposable, its shadow stays disabled,
and Auto downgrades hide it. Existing hand/ball-clearance and body-triangle-budget tests also pass.

## Visual evidence

Baseline live captures are in `ui-shots/player-realism-before/`: `medium-desktop-face-handler.png`,
`medium-desktop-body-handler.png` and `medium-desktop-visitor-face.png`. The matching fresh captures are in
`ui-shots/player-realism-after/`. All six images were visually inspected at the same 1440×812 canvas size.

The final capture guard verified different staged times and cameras: home face at 1.216 seconds, home body at
1.016 seconds, and visitor face at 5.213 seconds in clip 1. All were unpaused with a visible scene; none stalled.
This matters because an earlier capture harness could silently reuse a frame after the UI hid the canvas.

The closeups show the lower, softer fade crown, a less glossy crop, lighter brow/socket transitions and fitted eye
surfaces. The combined cloth pass has clearer neckline/hem definition and fabric shape. No floating eye surfaces,
texture tearing, new garment penetration or eye-shadow artifacts were visible in these views. Anatomy changes are
restrained at the wider camera; this remains a stylized game athlete rather than a scan-quality replacement.
An earlier intermediate capture revealed excessive white eye highlights and overly wavy hair; those were reduced
before this final comparison. The final images introduce no issue requiring another runtime edit.
