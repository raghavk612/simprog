// The modelled athletes: public/models/athletes/<sport>.glb (assets-src/players/sports/build_athletes.py), one skinned
// figure per sport with the stage rig's own joints, so ./athlete.js poses it exactly as it posed the box figure. The
// model carries no colour: every vertex names its region (skin, jersey, shorts, helmet...) and a baked shade, and a
// look (./kit.js) says what colour each region is, so one download dresses both teams, every skin and the keeper.
//
// A look's colours are baked once into a colour attribute on a geometry that shares the model's other buffers; athletes
// in the same kit and skin share it. One matte material draws every athlete's body and one glossy one every helmet.
// Until a sport's model has loaded (or if it never does: offline without a cache, a refused download) athleteModel()
// is null and ./athlete.js builds the box figure instead.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const BASE = import.meta.env?.BASE_URL ?? '/';
const LOAD_MS = 6000; // a download slower than this is not waited for: the box figures play instead
const RIM = 0.22; // the floodlights behind: how bright an athlete's edge is against the dark
const HAIR_STYLES = ['hairCrop', 'hairQuiff', 'hairBuzz', 'hairCurls'];
const EXTRAS = [...HAIR_STYLES, 'gloves', 'gloss', 'number'];
// an athlete in any pose stays inside this, whatever his rest pose's own bounds are
const REACH = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5);

const models = new Map(); // sport -> { scene, regions } | null (it failed)
const loading = new Map();

/** Keeps a parsed glTF as a sport's model (the loader's own result; node's tests give one they parsed). */
export function setAthleteModel(sport, gltf) {
  if (!gltf) return void models.set(sport, null);
  const regions = gltf.scene.userData.regions ?? gltf.scenes?.[0]?.userData.regions;
  models.set(sport, regions && gltf.scene.getObjectByName('figure') ? { scene: gltf.scene, regions } : null);
}
/** A sport's model, or null while it has not loaded. */
export const athleteModel = sport => models.get(sport) ?? null;

/** Loads a sport's model once. Resolves true when athletes can be built from it, false when they cannot (the box
 *  figure stands in); it never rejects and never waits longer than LOAD_MS. */
export function loadAthleteModel(sport, url = `${BASE}models/athletes/${sport}.glb`) {
  if (models.has(sport)) return Promise.resolve(!!models.get(sport));
  if (!loading.has(sport)) {
    const fetched = new GLTFLoader()
      .loadAsync(url)
      .then(gltf => setAthleteModel(sport, gltf))
      .catch(error => {
        console.warn(`[stage] ${sport} athlete model did not load; using the built-in figure`, error);
        models.set(sport, null);
      });
    const waited = new Promise(resolve => setTimeout(resolve, LOAD_MS));
    loading.set(
      sport,
      Promise.race([fetched, waited]).then(() => !!models.get(sport)),
    );
  }
  return loading.get(sport);
}

/* ---- Colours ---- */

const dressed = new Map(); // look's colours -> geometry
const tint = new THREE.Color();
// The source geometry with a colour per vertex: its region's colour in `colors`, darkened by the baked shade.
function dress(source, regions, colors, key) {
  const id = `${source.uuid}|${key}`;
  if (dressed.has(id)) return dressed.get(id);
  const geometry = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
  geometry.setIndex(source.index);
  const region = source.getAttribute('_region'),
    shade = source.getAttribute('_ao'),
    rgb = regions.map(name => tint.set(colors[name] ?? '#808080').clone()),
    out = new Uint8Array(region.count * 3);
  for (let i = 0; i < region.count; i++) {
    const c = rgb[region.getX(i)] ?? rgb[0],
      k = (shade ? 0.45 + 0.55 * shade.getX(i) : 1) * 255;
    // vertex colours are read as linear: three's Color is linear already
    out[i * 3] = c.r * k;
    out[i * 3 + 1] = c.g * k;
    out[i * 3 + 2] = c.b * k;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(out, 3, true));
  geometry.boundingSphere = REACH;
  dressed.set(id, geometry);
  return geometry;
}

const shared = {};
// A material lit as the scene is, plus a soft edge light: the glow of the floodlights behind a player.
function material(name, options) {
  if (!shared[name]) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...options });
    m.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float rimEdge = pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 );
        outgoingLight += diffuseColor.rgb * rimEdge * ${RIM.toFixed(2)} + vec3( rimEdge * ${(RIM * 0.22).toFixed(3)} );
        #include <opaque_fragment>`,
      );
    };
    m.customProgramCacheKey = () => `athlete-rim-${RIM}`;
    shared[name] = m;
  }
  return shared[name];
}

/** Forgets the dressed geometries and the materials (their GPU copies are freed by the stage as it lets go). */
export function forgetAthletes() {
  dressed.forEach(g => g.dispose());
  dressed.clear();
  for (const name of Object.keys(shared)) {
    shared[name].dispose();
    delete shared[name];
  }
}

/**
 * A modelled athlete for `look` (kit.js: look.colors by region, look.hair, look.keeper, look.decal).
 * @returns {{ root: THREE.Group, bones: Record<string, THREE.Object3D>, modelled: true }}
 */
export function buildModelAthlete(model, look) {
  const root = cloneSkinned(model.scene),
    bones = {},
    key = model.regions.map(name => look.colors[name] ?? '').join(',');
  root.name = 'athlete';
  const hair = look.sport === 'soccer' ? HAIR_STYLES[look.hair % HAIR_STYLES.length] : null;
  const meshes = [];
  root.traverse(o => {
    if (o.isBone) bones[o.name] = o;
    else if (o.isSkinnedMesh) meshes.push(o);
  });
  for (const mesh of meshes) {
    const wanted =
      !EXTRAS.includes(mesh.name) ||
      mesh.name === hair ||
      mesh.name === 'gloss' ||
      (mesh.name === 'gloves' && look.keeper) ||
      (mesh.name === 'number' && look.decal);
    if (!wanted) {
      mesh.removeFromParent();
      continue;
    }
    mesh.frustumCulled = true;
    mesh.boundingSphere = REACH;
    if (mesh.name === 'number') {
      mesh.material = look.decal;
      mesh.geometry.boundingSphere = REACH;
      continue;
    }
    mesh.geometry = dress(mesh.geometry, model.regions, look.colors, key);
    mesh.material =
      mesh.name === 'gloss'
        ? material('gloss', { roughness: 0.3, metalness: 0.22 })
        : material('matte', { roughness: 0.8 });
    mesh.castShadow = mesh.name === 'figure' || mesh.name === 'gloss';
  }
  return { root, bones, modelled: true };
}
