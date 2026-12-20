// Player bodies for the gym. A player is a stable outer group (moved, turned and identified by the Arena) holding one swappable
// body. Every body, whatever it is made of, hands the Arena the same parts:
//   jersey (material, recoloured per team), head and hair (hidden in Player view), number and nameplate (meshes whose
//   material.map is replaced), capBadge (shown for the captain), legs (hip pivots, each with userData.knee) and
//   arms (shoulder pivots, each with userData.elbow). Pivots rest with no rotation; the Arena swings them around x (and z for arms).
// "classic" is the original primitive figure, unchanged. Imported (skinned glTF) bodies plug in through attachBody.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KITS, homeFeet } from './kits.js';
import {
  skinMaterial,
  clothMaterial,
  shoeMaterial,
  soleMaterial,
  hairMaterial,
  fabricMaterial,
  letteringTexture,
  bentPlane,
  decalMaterial,
  faceTexture,
  faceFeatures,
  shoeUniforms,
  setShoeZones,
  setShoeColours,
  KIT_INFLATE,
  TRIM_INFLATE,
  rimFor,
  RIM_OFF,
} from './materials.js';
import { AthleteMaps, ATLAS_OF, mapsOn, setMaterialMaps } from './playerMaps.js';
import { prepareCloth, PANEL_WIDTH } from './clothFit.js';
import { prepareAnatomy, makeAthleteEyes } from './playerAppearance.js';

export const BODY_PARTS = ['jersey', 'head', 'hair', 'number', 'nameplate', 'capBadge', 'legs', 'arms'];
// Which body variant a roster position wears (realistic style). Unknown positions fall back to forward.
export const variantFor = position => {
  const p = String(position || '').toLowerCase();
  return p.includes('guard') ? 'guard' : p.includes('center') ? 'center' : 'forward';
};

/* The sock lines on the classic figure's shin (heights of its limb's own geometry, -0.17 to 0.195; the shoe's top is at
   -0.11): crew, mid and ankle. */
const CLASSIC_SOCKS = { crew: 0.03, mid: -0.03, ankle: -0.075 };
/* The classic figure's shapes (Low, and the Classic players setting), each in its part's own frame, so the parts keep the
   places, pivots and sizes they had (the Arena poses the same pivots; the Low batch draws one instanced mesh per part).
   A limb: a capsule turned on a lathe, wider at the top (r0) than at the bottom (r1), `length` between the caps' centres. */
function limbShape(r0, r1, length, radial = 10) {
  const pts = [];
  for (let k = 0; k <= 4; k++) {
    const a = -Math.PI / 2 + (k / 4) * (Math.PI / 2);
    pts.push(new THREE.Vector2(r1 * Math.cos(a), -length / 2 + r1 * Math.sin(a)));
  }
  for (let k = 0; k <= 4; k++) {
    const a = (k / 4) * (Math.PI / 2);
    pts.push(new THREE.Vector2(r0 * Math.cos(a), length / 2 + r0 * Math.sin(a)));
  }
  pts[0].x = pts[pts.length - 1].x = 0;
  return new THREE.LatheGeometry(pts, radial);
}
/* A profile [radius, height] turned on a lathe, then scaled (sx, sz) across. */
const turned = (profile, radial, sx = 1, sz = 1) =>
  new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    radial,
  ).scale(sx, 1, sz);
const CLASSIC_SHAPES = {
  // chest broader than the waist, the shoulders rounded off, a little flare at the hips (the number sits on the chest
  // at its old depth)
  torso: () =>
    turned(
      [
        [0, -0.33],
        [0.205, -0.33],
        [0.228, -0.29],
        [0.214, -0.17],
        [0.228, -0.05],
        [0.252, 0.06],
        [0.27, 0.17],
        [0.266, 0.245],
        [0.236, 0.3],
        [0.17, 0.332],
        [0.085, 0.345],
        [0, 0.345],
      ],
      16,
    ),
  // the head a little longer than wide, with the neck down into the torso (the neck hides with the head in Player view)
  head: () =>
    mergeGeometries([
      new THREE.SphereGeometry(0.205, 14, 12).scale(0.93, 1.06, 0.98),
      new THREE.CylinderGeometry(0.078, 0.09, 0.2, 10, 1, true).translate(0, -0.19, -0.01),
    ]),
  hair: () => new THREE.SphereGeometry(0.21, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.95, 1.04, 1.0),
  // a leg of the shorts: round, a little deeper than wide, narrowing to the hem
  shorts: () =>
    turned(
      [
        [0, 0.135],
        [0.128, 0.135],
        [0.14, 0.105],
        [0.142, -0.08],
        [0.134, -0.135],
        [0, -0.135],
      ],
      12,
      0.9,
      1.07,
    ),
  // a shoe: a rounded box along the foot with a flat sole (the sole band below -0.035 of its own height)
  shoe: () => {
    const g = new THREE.CapsuleGeometry(0.095, 0.17, 4, 10).rotateX(Math.PI / 2).scale(1, 0.74, 1),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, Math.max(p.getY(i), -0.062));
    g.computeVertexNormals();
    return g;
  },
  // a hand: flatter across the palm than the old ball, longer down the fingers
  hand: () => new THREE.SphereGeometry(0.075, 10, 8).scale(0.62, 1.3, 0.95).translate(0, -0.02, 0),
};
/* The classic figure's hair cap in the person's hair colour: its plain material has no sheen or environment light, so a
   near-black is lifted a little (as CLASSIC_SKIN lifts the skin). */
export const classicHair = hex => new THREE.Color(hex).lerp(new THREE.Color(0x3a3230), 0.25).getHex();
/* The original figure (moved here from arena.js), shaped (CLASSIC_SHAPES), with a sock band and shoe colours (setFeet),
   the person's skin (setSkin) and hair colour (setHair). kit = {mat(color,extra), textTexture(...), capMat}. */
export function classicBody(kit, i, color) {
  const g = new THREE.Group(),
    parts = { legs: [], arms: [] },
    feetParts = [];
  const skin = [0x9c6946, 0xe4b58b, 0x66432d, 0xb67e57, 0xd39871][i % 5];
  const jersey = kit.mat(color),
    skins = [];
  const limb = (geo, c) => {
    const m = new THREE.Mesh(geo, kit.mat(c));
    m.name = 'limb';
    if (c === skin) skins.push(m.material);
    return m;
  };
  const body = new THREE.Mesh(CLASSIC_SHAPES.torso(), jersey);
  body.position.y = 1.18;
  g.add(body);
  parts.jersey = jersey;
  const head = new THREE.Mesh(CLASSIC_SHAPES.head(), kit.mat(skin));
  skins.push(head.material);
  head.position.y = 1.78;
  g.add(head);
  parts.head = head;
  const hair = new THREE.Mesh(CLASSIC_SHAPES.hair(), kit.mat(classicHair(0x161210)));
  hair.position.y = 1.82;
  g.add(hair);
  parts.hair = hair;
  const numberGeo = new THREE.PlaneGeometry(0.35, 0.35),
    uv = numberGeo.attributes.uv;
  for (let k = 0; k < uv.count; k++)
    uv.setX(
      k,
      0.25 + uv.getX(k) * 0.5,
    ); /* number textures are 2:1: sample the centre square so digits keep their shape */
  const number = new THREE.Mesh(
    numberGeo,
    new THREE.MeshStandardMaterial({
      map: kit.textTexture(
        String([0, 2, 3, 11, 20][i % 5]),
        i < 5 ? '#6832ab' : '#f1e9df',
        i < 5 ? '#ffffff' : '#562494',
        128,
      ),
      roughness: 0.68,
      side: THREE.DoubleSide,
    }),
  );
  number.position.set(0, 1.23, 0.255);
  g.add(number);
  parts.number = number;
  const nameplate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.45, 0.23),
    new THREE.MeshStandardMaterial({
      map: kit.textTexture('KANGS', '#6832ab', '#ffffff', 256),
      roughness: 0.68,
    }),
  );
  nameplate.position.set(0, 1.3, -0.255);
  nameplate.rotation.y = Math.PI;
  g.add(nameplate);
  parts.nameplate = nameplate;
  /* small gold C beside the name on the captain's back plate; shown by setIdentity */
  const capBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11), kit.capMat);
  capBadge.position.set(-0.2, 1.4, -0.262);
  capBadge.rotation.y = Math.PI;
  capBadge.visible = false;
  g.add(capBadge);
  parts.capBadge = capBadge;
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.15, 0.86, 0);
    g.add(hip);
    const thigh = limb(limbShape(0.114, 0.086, 0.21), skin);
    thigh.position.y = -0.18;
    hip.add(thigh);
    const shorts = new THREE.Mesh(CLASSIC_SHAPES.shorts(), jersey);
    shorts.position.y = -0.06;
    hip.add(shorts);
    const knee = new THREE.Group();
    knee.position.y = -0.38;
    hip.add(knee);
    const shin = limb(limbShape(0.086, 0.058, 0.22), skin);
    shin.position.y = -0.16;
    knee.add(shin);
    const shoe = new THREE.Mesh(CLASSIC_SHAPES.shoe(), kit.mat(0xffffff));
    shoe.position.set(0, -0.34, 0.07);
    knee.add(shoe);
    // the sock and the sole: a band of colour below a height of the part's own geometry, drawn by the Low batch
    // (src/classicBatch.js) on the same instanced part; setFeet sets them
    shin.userData.band = { kind: 'sock', color: new THREE.Color(0xffffff), y: CLASSIC_SOCKS.crew };
    shoe.userData.band = { kind: 'sole', color: new THREE.Color(0xffffff), y: -0.035 };
    feetParts.push({ shin, shoe });
    hip.userData.knee = knee;
    parts.legs.push(hip);
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.3, 1.46, 0);
    g.add(shoulder);
    const upper = limb(limbShape(0.08, 0.06, 0.18), skin);
    upper.position.y = -0.14;
    shoulder.add(upper);
    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    shoulder.add(elbow);
    const forearm = limb(limbShape(0.063, 0.046, 0.17), skin);
    forearm.position.y = -0.12;
    elbow.add(forearm);
    const hand = new THREE.Mesh(CLASSIC_SHAPES.hand(), kit.mat(skin));
    hand.name = 'hand';
    skins.push(hand.material);
    hand.position.y = -0.27;
    elbow.add(hand);
    shoulder.userData.elbow = elbow;
    parts.arms.push(shoulder);
  }
  g.traverse(o => {
    if (o.isMesh) o.castShadow = true;
  });
  // the person's skin tone (the figure is not rebuilt when the player in it changes)
  const setSkin = hex => skins.forEach(m => m.color.setHex(hex));
  const setHair = hex => hair.material.color.setHex(classicHair(hex));
  // his socks (colour and height) and his shoes (the upper's colour, the midsole band's on the sole): see feetFor
  const setFeet = f => {
    for (const { shin, shoe } of feetParts) {
      shin.userData.band.color.set(f.sock);
      shin.userData.band.y = CLASSIC_SOCKS[f.socks] ?? CLASSIC_SOCKS.crew;
      shoe.material.color.set(f.shoe[0]);
      shoe.userData.band.color.set(f.shoe[2]);
    }
  };
  setFeet(feetFor(homeFeet(), { socks: 'crew', shoe: i }));
  return {
    root: g,
    parts,
    style: 'classic',
    variant: 'classic',
    key: 'classic',
    setSkin,
    setHair,
    classicHair,
    setFeet,
  };
}

/* Puts a body into a player's outer group, replacing the previous one, and points the player's userData at the new parts.
   The pose the Arena last applied is carried over (pivot rotations), so a swap mid-play does not snap. Returns the old body. */
export function attachBody(player, body) {
  const u = player.userData,
    old = u.body;
  if (old) {
    body.parts.legs.forEach((leg, j) => {
      const o = old.parts.legs[j];
      if (o) {
        leg.rotation.copy(o.rotation);
        leg.userData.knee.rotation.copy(o.userData.knee.rotation);
      }
    });
    body.parts.arms.forEach((arm, j) => {
      const o = old.parts.arms[j];
      if (o) {
        arm.rotation.copy(o.rotation);
        arm.userData.elbow.rotation.copy(o.userData.elbow.rotation);
      }
    });
    for (const k of ['head', 'hair'])
      if (old.parts[k] && body.parts[k]) body.parts[k].visible = old.parts[k].visible;
    player.remove(old.root);
  }
  player.add(body.root);
  u.body = body;
  for (const k of BODY_PARTS) u[k] = body.parts[k];
  return old || null;
}

/* Frees what only this body owns (geometry, materials and their canvas textures). Shared materials are listed in keep. */
export function disposeBody(body, keep = new Set()) {
  if (!body) return;
  body.disposed = true; // a detail map arriving later is not put on its (freed) materials
  const mats = new Set();
  body.root.traverse(o => {
    if (o.isMesh) {
      if (!body.sharedGeometry || !o.isSkinnedMesh || o.userData.ownedGeometry) o.geometry?.dispose();
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m && !keep.has(m) && mats.add(m));
    }
  });
  mats.forEach(m => {
    m.map?.dispose();
    m.userData?.face?.map?.dispose();
    const P = m.userData?.print;
    if (P)
      for (const k of ['kPrintF', 'kPrintB']) {
        P[k].value?.dispose();
        P[k].value = null;
      }
    m.dispose();
  }); // the painted face and jersey print live in uniforms
}

/* True when a body offers every part the Arena drives (used to reject a broken imported model and stay on classic). */
export function validBody(body) {
  const p = body?.parts;
  if (!p || !body.root?.isObject3D) return false;
  return !!(
    p.jersey?.color &&
    p.head?.isObject3D &&
    p.hair?.isObject3D &&
    p.number?.material &&
    p.nameplate?.material &&
    p.capBadge?.isObject3D &&
    p.legs?.length === 2 &&
    p.arms?.length === 2 &&
    p.legs.every(l => l.userData?.knee?.isObject3D) &&
    p.arms.every(a => a.userData?.elbow?.isObject3D)
  );
}

/* ---- Athletes: the rigged bodies built in Houdini (assets-src/players) and rigged by scripts/build_players.py ---- */
export const BODY_VARIANTS = ['guard', 'forward', 'center'];
/* Seven skin tones, deep to light. Hue 25-31 deg and HSL saturation about .3 (measured skin sits at hue 20-35 deg, less
   saturated than the red-brown these were before); the lightness of each is as it was, so the range is the same. */
export const SKIN_TONES = [0x836143, 0xc1a282, 0x543d2b, 0xa17a56, 0xb5916d, 0x3c2c21, 0xd5bca2];
/* The same seven tones for the classic figure's plain material (no skin shading or environment light on Low, so it needs
   lighter values to read as the same person): each the hue of its athlete tone, at the lightness it had before. */
export const CLASSIC_SKIN = [0x946f4e, 0xdbb894, 0x604633, 0xae855f, 0xc9a27b, 0x503d2f, 0xe9d0b5];
/* The hair styles (one mesh each in the GLB; a player keeps one). The fade (a high top) and the twists are the cloud-meshed
   short styles (assets-src/players/cloudmesh/hair.py). */
export const HAIR_STYLES = ['buzz', 'crop', 'afro', 'rows', 'fade', 'twists'];
/* Facial hair, painted on the face (materials.js faceFeatures): about one player in four wears one. */
export const FACIAL_HAIR = ['stubble', 'goatee', 'moustache'];
const HAIR_COLORS = [0x161210, 0x161210, 0x221813, 0x2e2118, 0x161210, 0x4a3424];
const hash = s => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
export const SOCK_HEIGHTS = ['crew', 'mid', 'ankle'];
/* A player's look (hair style and colour, headband, arm and leg sleeves, skin tone and the face's small differences and
   facial hair, how high his socks reach and which of his team's shoe colourways he wears), the same every time for the
   same player, whichever body slot he is drawn in. A hash of who he is: never a random stream the simulation draws from. */
export function lookFor(seed) {
  const h = hash(seed),
    h2 = hash(`${seed}|face`),
    h3 = hash(`${seed}|feet`), // its own hash, so the older parts of the look stay as they were
    h4 = hash(`${seed}|hair`),
    h5 = hash(`${seed}|beard`);
  return {
    // one in three moves to the two newer styles (so each of the six is about one in six); the rest keep the one they had
    hair: h4 % 3 === 0 ? HAIR_STYLES[4 + ((h4 >>> 2) % 2)] : HAIR_STYLES[h % 4],
    hairColor: HAIR_COLORS[(h >>> 4) % HAIR_COLORS.length],
    headband: (h >>> 8) % 5 === 0,
    armSleeve: (h >>> 11) % 4 === 0,
    legSleeve: (h >>> 14) % 6 === 0,
    skin: h2 % SKIN_TONES.length,
    face: (h2 >>> 4) % 997,
    socks: SOCK_HEIGHTS[h3 % 3],
    shoe: (h3 >>> 5) % 3, // which of his team's colourways (src/kits.js)
    facialHair: h5 % 100 < 25 ? FACIAL_HAIR[(h5 >>> 8) % 3] : null,
  };
}
/* What a player wears on his feet: his team's socks (src/kits.js homeFeet / visitorFeet) at his height, and his pick of
   the team's shoe colourways: {sock, socks, shoe: [upper, accent, midsole band, outsole]}. */
export const feetFor = (team, look) => ({
  sock: team.sock,
  socks: SOCK_HEIGHTS.includes(look?.socks) ? look.socks : 'crew',
  shoe: team.colourways[(look?.shoe ?? 0) % team.colourways.length],
});
/* The colourways the five of one team on the floor wear: each his own pick (lookFor), except that if all five picked the
   same one, the one of them whose hash of who he is comes first wears the team's next colourway: so a team on the floor
   always shows two (of its three) and a floor of ten at least three. By who is on the floor, never by slot or order.
   seeds: personSeed of each; picks: lookFor(seed).shoe of each; n: how many colourways the team has. */
export function floorShoes(seeds, picks, n = 3) {
  if (n < 2 || picks.length < 2 || new Set(picks.map(p => p % n)).size > 1) return [...picks];
  let first = 0;
  seeds.forEach((s, k) => {
    if (hash(`${s}|shoe2`) < hash(`${seeds[first]}|shoe2`)) first = k;
  });
  return picks.map((p, k) => (k === first ? (p + 1) % n : p));
}
/* Builds: shoulder and arm girth (the deltoid and upper arm; the forearm), each within 4%, per person from his own hash
   (never a random stream the simulation draws from). Drawn in the skinned meshes' vertex shader about each arm's bone
   axis (materials.js girth): the bones keep their lengths and the IK its targets. Three builds on three variants: about
   nine. */
export const BUILDS = [
  { shoulder: 0.965, arm: 0.97 },
  { shoulder: 1, arm: 1 },
  { shoulder: 1.04, arm: 1.035 },
];
export const buildFor = seed => BUILDS[hash(`${seed}|build`) % BUILDS.length];
/* A body's key (the Arena keeps a body while the person it is drawn for has the same key): the variant, the look and,
   unless it is the regular one, the build. */
export const bodyKey = (variant, look, build = BUILDS[1]) =>
  `${variant}|${lookKey(look)}${build === BUILDS[1] ? '' : `|b${BUILDS.indexOf(build)}`}`;
export const lookKey = l =>
  l
    ? `${l.hair}${l.facialHair ? `.${l.facialHair}` : ''}${l.headband ? '+band' : ''}${l.armSleeve ? '+arm' : ''}${l.legSleeve ? '+leg' : ''}${l.socks ? `|${l.socks}${l.shoe ?? 0}` : ''}${l.skin != null ? `|s${l.skin}f${l.face ?? 0}` : ''}`
    : '';
/* Who a player is, for his look: the Kangs by roster id; visitors by name (their ids are only their slot on the floor). */
export const personSeed = (person, slot = 0) =>
  person?.home === false && person.name && person.name !== 'Visitors'
    ? `v:${person.name}`
    : (person?.id ?? person?.name ?? slot);

/* ---- Height: the body variant nearest the player's real height, scaled to it ---- */
// the models' heights in inches (glTF extras height, units of 1 ft = 0.3306): guard 6'3", forward 6'7", center 6'11";
// the classic figure stands 6'2"
export const VARIANT_INCHES = { guard: 75.2, forward: 79.1, center: 83.1, classic: 73.7 };
/* Scaling a body changes how far it reaches: at the jump shot's release a player more than 5% shorter than his model would
   not reach the ball the play puts above his head, so the scale stays within 5% and the variant takes up the rest. */
export const HEIGHT_SCALE = [0.95, 1.05];
/* "6' 3\"" -> 75 (inches); anything else (e.g. "Not listed") -> null. */
export function parseHeight(h) {
  const m = /^\s*(\d)\s*'\s*(\d{1,2})?/.exec(String(h ?? ''));
  return m ? +m[1] * 12 + +(m[2] || 0) : null;
}
/* The body for a person: {variant, scale, inches}. The variant follows his position unless his height is more than 3 in
   from that model, then the model nearest his height; visitors (no position or height on the rosters) get a variant and a
   height within 2 in of its model from their name. style 'classic' always uses the classic figure. */
export function bodyFor(person, seed = personSeed(person), style = 'athletes') {
  const h = hash(seed),
    inches = parseHeight(person?.height);
  let variant = person?.position
    ? variantFor(person.position)
    : ['guard', 'guard', 'forward', 'forward', 'center'][h % 5];
  if (inches && Math.abs(VARIANT_INCHES[variant] - inches) > 3)
    variant = BODY_VARIANTS.reduce((a, v) =>
      Math.abs(VARIANT_INCHES[v] - inches) < Math.abs(VARIANT_INCHES[a] - inches) ? v : a,
    );
  const model = VARIANT_INCHES[style === 'classic' ? 'classic' : variant],
    tall = inches ?? VARIANT_INCHES[variant] + (((h >>> 7) % 5) - 2),
    scale = Math.max(HEIGHT_SCALE[0], Math.min(HEIGHT_SCALE[1], tall / model));
  return { variant, scale: Math.round(scale * 1000) / 1000, inches: tall };
}
/* The three rigged bodies, loaded once and shared by the gym and the practice drills (about 3 MB), each with its baked
   detail maps (gltf.maps, src/playerMaps.js): the kit and gear atlases start loading with the bodies, the skin atlas in the
   size the first body asks for. Bodies do not wait for the maps; they put them on when they arrive. */
let athleteTemplates = null,
  athleteLoading = null;
export const loadedAthletes = () => athleteTemplates;
export function loadAthletes(level = 'high') {
  if (athleteTemplates) return Promise.resolve(athleteTemplates);
  return (athleteLoading ??= Promise.all(
    BODY_VARIANTS.map(v =>
      new GLTFLoader().loadAsync(`${import.meta.env?.BASE_URL ?? '/'}models/players/${v}.glb`).then(g => {
        g.maps = new AthleteMaps(v);
        // the kit and gear atlases start with the bodies, at the size the level shows (none without detail maps)
        if (mapsOn(level)) g.maps.prefetch(level, ['kit', 'gear']);
        return [v, g];
      }),
    ),
  )
    .then(list => (athleteTemplates = Object.fromEntries(list)))
    .catch(e => {
      athleteLoading = null;
      throw e;
    }));
}

/* The locker-room lettering for one side of the jersey, transparent round the letters, in the same layout and colours as
   the 3D jerseys in the locker room (jerseys.js): front "Lake" in script, "WASHINGTON", the number; back the name
   and a big number. The canvas is the lettering band of the locker jersey (from 20% down its height). */
const SCRIPT = '"Yellowtail","Brush Script MT","Segoe Script",cursive',
  BLOCK = '"Barlow Condensed","Arial Narrow",Arial,sans-serif';
export const KIT_DECAL = { w: 512, h: 460, top: 128, face: 640 };
/* The visitors' wordmark: the school's name across the chest, in capitals ("Mount Si" -> "MOUNT SI"); none without one. */
export const wordmarkFor = school =>
  String(school || '')
    .replace(/\s+(high school|high|hs)\s*$/i, '')
    .trim()
    .toUpperCase();
/* Where the front lettering of a plain (visitor) kit goes, in the print's pixels (KIT_DECAL w x h): the wordmark (if the
   kit has one) across the chest in the plain block lettering, sized down to fit WORDMARK.w of the width, and the number
   below it. Each item: kind, text, size (px), baseline y, and its box (x0, y0, x1, y1). measure(text, px): the text's
   width at that size (the canvas's measureText in the game). The Kangs' own kits (script lettering) list their parts
   with no boxes. */
export const WORDMARK = {
  size: 66,
  min: 34,
  w: 0.8,
  base: 102,
  number: 228,
  numberBase: 318,
  plainNumber: 250,
};
export function frontLayout(kit, num, measure) {
  const { w: W, h: H, top, face: F } = KIT_DECAL,
    box = (text, px, base, cap) => {
      const w = measure(text, px);
      return { x0: (W - w) / 2, x1: (W + w) / 2, y0: base - cap * px, y1: Math.min(H, base + 0.08 * px) };
    };
  if (!kit.plain)
    return [
      { kind: 'script', text: 'Lake' },
      { kind: 'school', text: 'WASHINGTON' },
      { kind: 'number', text: num },
    ];
  const text = kit.wordmark || '';
  if (!text) {
    const size = WORDMARK.plainNumber,
      base = F * 0.66 - top;
    return [{ kind: 'number', text: num, size, base, ...box(num, size, base, 0.74) }];
  }
  let size = WORDMARK.size;
  const wide = measure(text, size);
  if (wide > W * WORDMARK.w) size = Math.max(WORDMARK.min, Math.floor((size * W * WORDMARK.w) / wide));
  return [
    { kind: 'wordmark', text, size, base: WORDMARK.base, ...box(text, size, WORDMARK.base, 0.74) },
    {
      kind: 'number',
      text: num,
      size: WORDMARK.number,
      base: WORDMARK.numberBase,
      ...box(num, WORDMARK.number, WORDMARK.numberBase, 0.74),
    },
  ];
}
export function kitLettering(kitKey, side, number, name) {
  if (typeof document === 'undefined') return new THREE.Texture(); // tests run without a page
  const kit = typeof kitKey === 'object' && kitKey ? kitKey : KITS[kitKey] || KITS.home,
    { w: W, h: H, top, face: F } = KIT_DECAL,
    c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d'),
    t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const num = String(number);
  let disposed = false;
  t.addEventListener('dispose', () => {
    disposed = true;
  });
  const draw = () => {
    if (disposed) return;
    x.clearRect(0, 0, W, H);
    x.save();
    x.translate(0, -top);
    x.textAlign = 'center';
    x.textBaseline = 'alphabetic';
    x.lineJoin = 'round';
    const letter = (text, px, y) => {
      if (kit.vintage) {
        x.strokeStyle = kit.accent;
        x.lineWidth = Math.max(5, px / 22);
        x.strokeText(text, W / 2, y);
      }
      x.fillStyle = kit.ink;
      x.fillText(text, W / 2, y);
    };
    if (side === 'front' && kit.plain) {
      // the visitors: the school across the chest (if they have a wordmark) and the number, in the block lettering
      const fontOf = (kind, px) => `italic ${kind === 'number' ? 900 : 800} ${px}px ${BLOCK}`;
      for (const it of frontLayout(
        kit,
        num,
        (text, px) => ((x.font = fontOf('wordmark', px)), x.measureText(text).width),
      )) {
        x.font = fontOf(it.kind, it.size);
        if ('letterSpacing' in x)
          x.letterSpacing = it.kind === 'wordmark' ? `${Math.round(it.size * 0.04)}px` : '0px';
        x.lineWidth = it.kind === 'number' ? 20 : Math.max(6, it.size * 0.12);
        x.strokeStyle = kit.numLine;
        x.strokeText(it.text, W / 2, it.base + top);
        x.fillStyle = kit.ink;
        x.fillText(it.text, W / 2, it.base + top);
      }
      if ('letterSpacing' in x) x.letterSpacing = '0px';
    } else if (side === 'front') {
      const script = (text, size, y, maxW, rot) => {
        x.save();
        x.translate(W / 2, y);
        x.rotate(rot);
        if ('letterSpacing' in x) x.letterSpacing = '3px';
        let s = size;
        x.font = `400 ${s}px ${SCRIPT}`;
        while (x.measureText(text).width > maxW && s > 40) {
          s -= 4;
          x.font = `400 ${s}px ${SCRIPT}`;
        }
        x.lineWidth = Math.max(2, s / 32);
        x.strokeStyle = kit.scriptLine || kit.trim;
        x.strokeText(text, 0, 0);
        x.fillStyle = kit.script || kit.ink;
        x.fillText(text, 0, 0);
        x.restore();
      };
      script('Lake', 110, F * 0.35, W * 0.46, -0.06);
      x.font = `700 43px ${BLOCK}`;
      x.fillStyle = kit.ink;
      x.fillText('WASHINGTON', W / 2, F * 0.43);
      x.font = `800 178px ${BLOCK}`;
      x.lineWidth = 7;
      x.strokeStyle = kit.numLine || kit.trim;
      x.strokeText(num, W / 2, F * 0.7);
      x.fillStyle = kit.num || kit.ink;
      x.fillText(num, W / 2, F * 0.7);
      // The same small chest monogram as the shop garment, leaving Lake / WASHINGTON and the number uncluttered.
      x.font = `italic 800 22px ${BLOCK}`;
      x.fillStyle = kit.ink;
      x.fillText('LW', W * 0.7, F * 0.235);
    } else {
      const plate = String(name || '').toUpperCase();
      let size = 92;
      do {
        x.font = `italic 800 ${size}px ${BLOCK}`;
        size -= 2;
      } while (x.measureText(plate).width > W * 0.5 && size > 34);
      letter(plate, 72, F * 0.33);
      x.font = `italic 900 300px ${BLOCK}`;
      letter(num, 300, F * 0.8);
      if (kit.star) {
        x.fillStyle = kit.accent;
        for (const [cx, cy, radius] of [
          [W / 2, F * 0.89, 19],
          [W / 2 - 52, F * 0.9, 11],
          [W / 2 + 52, F * 0.9, 11],
        ]) {
          x.beginPath();
          for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + (i * Math.PI) / 5,
              r = radius * (i % 2 ? 0.45 : 1);
            const px = cx + Math.cos(a) * r,
              py = cy + Math.sin(a) * r;
            if (i) x.lineTo(px, py);
            else x.moveTo(px, py);
          }
          x.closePath();
          x.fill();
        }
      }
    }
    x.restore();
    t.needsUpdate = true;
  };
  draw();
  document.fonts
    ?.load(`400 100px ${SCRIPT}`)
    .then(draw)
    .catch(() => {}); // repaint once the script font has loaded
  return t;
}

/* template = a loaded glTF (public/models/players/<variant>.glb). Bones rest unrotated, so the Arena's hip/knee/shoulder/elbow
   swings work exactly as on the classic figure; legs and arms are listed in the same order (x<0 side first).
   Geometry stays shared with the template (only materials and decals belong to the body).
   level: the graphics level the body starts at ('medium' / 'high' put the baked detail maps on; setDetail changes it).
   build: his build (buildFor). rim: false keeps the rim (materials.js rimFor) off at every level: it reads the gym's
   court layout in the gym's units, which a scene of another size (the drills) does not have. */
export function athleteBody(
  template,
  kit,
  i,
  color,
  variant,
  look = lookFor(i),
  { level = null, build = BUILDS[1], rim = true } = {},
) {
  prepareAnatomy(template);
  prepareCloth(template); // the flat bindings and the skin under the clothes (src/clothFit.js), once per variant
  const root = cloneSkinned(template.scene),
    bones = {},
    objs = {};
  let info = {},
    holder = null;
  root.traverse(o => {
    if (o.isBone) bones[o.name] = o;
    else if (o.name) objs[o.name] ??= o;
    if (o.userData && o.userData.number) {
      info = o.userData;
      holder = o;
    }
  }); /* bones and meshes share names (head): parts take the mesh */
  // one skeleton per body: cloning gives every skinned mesh its own copy of the same bones, which means 8 bone-matrix updates
  // and 8 bone textures per player per frame instead of one
  let skeleton = null;
  root.traverse(o => {
    if (!o.isSkinnedMesh) return;
    if (!skeleton) skeleton = o.skeleton;
    else if (
      o.skeleton !== skeleton &&
      o.skeleton.bones.length === skeleton.bones.length &&
      o.skeleton.bones.every((b, k) => b.name === skeleton.bones[k].name)
    ) {
      o.skeleton.dispose?.();
      o.bind(skeleton, o.bindMatrix);
    }
  });
  // far-distance meshes (<name>_lod1, made by scripts/player_lods.mjs): kept as a second geometry on the full mesh and
  // swapped in by setLod, so visibility (Player view hides the head) and materials are untouched
  const lodMeshes = [];
  for (const [name, o] of Object.entries(objs)) {
    const m = name.match(/^(.*)_lod1$/);
    if (!m) continue;
    const base = objs[m[1]];
    o.parent?.remove(o);
    delete objs[name];
    if (base?.isMesh) {
      base.userData.lods = [base.geometry, o.geometry];
      lodMeshes.push(base);
    }
  }
  // skin: one material for the head and body, with the face painted on (see materials.js faceTexture): it is lit like the
  // rest of the skin, hides with the head, and its painted shadow under the jaw carries onto the throat
  const tone = SKIN_TONES[(look.skin ?? i) % SKIN_TONES.length];
  let face = null;
  if (info.face && bones.head) {
    root.updateMatrixWorld(true);
    const c = bones.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3().fromArray(info.face));
    const [fw, fh] = info.faceSize || [0.156, 0.2];
    face = {
      map: faceTexture(
        tone,
        look.face ?? i,
        { ...(info.faceMarks || {}), aspect: fw / fh },
        { facialHair: look.facialHair, hairColor: look.hairColor },
      ),
      center: c,
      size: new THREE.Vector2(fw, fh),
    };
  }
  const jersey = clothMaterial(color),
    skin = skinMaterial(tone, face),
    shoeU = shoeUniforms(),
    shoes = shoeMaterial(shoeU),
    sole = soleMaterial(shoeU),
    hairMat = hairMaterial(look.hairColor ?? 0x161210, { skin: tone, style: look.hair }),
    band = fabricMaterial(0xffffff),
    sleeve = fabricMaterial(0x111114, 0.01, { cut: true, girth: true }),
    legSleeve = fabricMaterial(0x111114, 0.01, { cut: true, girth: true }),
    trim = fabricMaterial(0xe9b858, TRIM_INFLATE, { push: true, sway: true, girth: true });
  // his build (buildFor): the shoulder and arm girth, about each arm's axis (materials.js girth); the bones are not touched
  {
    const names = (objs.body_mesh?.skeleton?.bones || []).map(b => b.name),
      at = n => names.indexOf(n);
    root.updateMatrixWorld(true);
    const R = bones.shoulder_R?.getWorldPosition(new THREE.Vector3()) || new THREE.Vector3(),
      L = bones.shoulder_L?.getWorldPosition(new THREE.Vector3()) || new THREE.Vector3();
    for (const m of [skin, jersey, sleeve, legSleeve, trim]) {
      const G = m.userData.girth;
      G.kGirth.value.set(build.shoulder, build.arm);
      G.kGirthIdx.value.set(at('shoulder_R'), at('shoulder_L'), at('elbow_R'), at('elbow_L'));
      G.kGirthAxis.value.set(R.x, R.z, L.x, L.z);
    }
  }
  // the hair's head-local heights (the fade): the head origin, midway between the ear canals, is 35 mm above the head
  // joint (scripts/build_players.py HEAD_JOINT), in the bind pose
  if (bones.head && hairMat.userData.hair) {
    root.updateMatrixWorld(true);
    hairMat.userData.hair.kHeadY.value =
      bones.head.getWorldPosition(new THREE.Vector3()).y + 0.035 * (0.3306 / 0.3048);
  }
  const pick = { kit: jersey, skin, shoes, sole, hair: hairMat, band, sleeve, trim }; // trim: the binding round the neck, armholes and hems
  // keep one hair style and the chosen options; drop the rest
  const keep = new Set(
    [
      `hair_${look.hair}_mesh`,
      look.headband && 'headband_mesh',
      look.armSleeve && 'sleeve_arm_mesh',
      look.legSleeve && 'sleeve_leg_mesh',
    ].filter(Boolean),
  );
  for (const [name, o] of Object.entries(objs))
    if (/^(hair_|headband_|sleeve_)/.test(name) && !keep.has(name)) o.parent?.remove(o);
  const tall = info.height || 2.2,
    cullSphere = new THREE.Sphere(new THREE.Vector3(0, tall * 0.55, 0), tall * 0.85);
  root.traverse(o => {
    if (o.isMesh) {
      const name = o.material?.name;
      o.material = name === 'sleeve' && /^sleeve_leg/.test(o.name) ? legSleeve : pick[name] || skin;
      o.castShadow = true;
      o.receiveShadow = true;
      // culled against a fixed sphere round the whole body (standing, arms up, a jump's tucked legs): a skinned mesh's own
      // bounds are the bind pose's, and working them out from the pose every frame would cost more than it saves
      o.frustumCulled = true;
      o.boundingSphere = cullSphere;
    }
  });
  const eyes =
    face && objs.head_mesh && skeleton
      ? makeAthleteEyes(
          objs.head_mesh,
          skeleton,
          face.center,
          face.size,
          faceFeatures(look.face ?? i, { ...(info.faceMarks || {}), aspect: face.size.x / face.size.y }),
          look.face ?? i,
        )
      : null;
  if (eyes) {
    eyes.frustumCulled = true;
    eyes.boundingSphere = cullSphere;
  }
  // the finger curl (materials.js hands): which bones are the wrists, where the knuckles are
  const hands = template.userData?.clothFit?.hands,
    H = skin.userData.hands;
  if (hands && H) {
    H.kWrist.value.set(hands.R.wrist, hands.L.wrist);
    H.kKnR.value.set(...hands.R.knuckle, hands.R.length);
    H.kKnL.value.set(...hands.L.knuckle, hands.L.length);
  }
  // socks (the skin shader, materials.js sock) and the shoe's zones (materials.js shoeMaterial), this variant's lines
  const feetFit = template.userData?.clothFit?.feet,
    sockU = skin.userData.sock;
  setShoeZones(shoeU, feetFit, PANEL_WIDTH);
  const setFeet = f => {
    setShoeColours(shoeU, f.shoe);
    if (!sockU || !feetFit) return;
    const c = new THREE.Color(f.sock),
      top = feetFit.socks[f.socks] ?? feetFit.socks.crew;
    sockU.kSockC.value.set(c.r, c.g, c.b, 1);
    // the cuff: about 2 cm, or half of what shows of an ankle sock above the shoe's collar
    sockU.kSockY.value.set(top, Math.min(0.02, (top - feetFit.collar) * 0.5));
  };
  setFeet(feetFor(homeFeet(), look)); // the Kangs' until the Arena dresses him (the drills keep these)
  // the shorts sway between their waistband and hem (materials.js sway). Jersey and shorts share the kit material: the
  // jersey's lower edge sits inside that range and is tucked in, so it moves with them
  const sh = template.userData?.clothFit?.shorts;
  if (sh && jersey.userData.sway) jersey.userData.sway.kSwayRange.value.set(sh.top - 0.06, sh.bottom);
  trim.userData.sway = jersey.userData.sway; // the hem's binding sways with the shorts (the same spring and range)
  // the skin under the clothes he wears is not drawn (src/clothFit.js)
  if (skin.userData.coverOn)
    skin.userData.coverOn.value.set(1, look.armSleeve ? 1 : 0, look.legSleeve ? 1 : 0);
  // each sleeve is drawn between its two planes and the skin under it hidden between them, 3 mm inside, so the edge is
  // straight and no skin shows at it (src/clothFit.js sleeveRims)
  const rims = template.userData?.clothFit?.sleeves || {};
  for (const [r, mat, uni] of [
    [rims.arm, sleeve, 'kArmRim'],
    [rims.leg, legSleeve, 'kLegRim'],
  ])
    if (r) {
      mat.userData.cut?.value.set(r.top, r.bottom);
      skin.userData.coverOn?.[uni].value.set(r.top - 0.003, r.bottom + 0.003);
    }
  // head and hair (with the headband) hide together in Player view
  const hair = new THREE.Group();
  hair.name = 'hair';
  (holder || root).add(hair);
  for (const n of [`hair_${look.hair}_mesh`, 'headband_mesh']) if (keep.has(n) && objs[n]) hair.add(objs[n]);
  const ds = info.decalScale || 1,
    chest = bones.chest;
  const number = new THREE.Mesh(
    bentPlane(0.3 * ds, 0.3 * ds, info.chestRadius || 0),
    decalMaterial(letteringTexture(String([0, 2, 3, 11, 20][i % 5]), '#ffffff', '#2a1050')),
  );
  const nameplate = new THREE.Mesh(
    bentPlane(0.42 * ds, 0.11 * ds, info.backRadius || 0),
    decalMaterial(letteringTexture('KANGS', '#ffffff', '#2a1050', { w: 512, h: 128, weight: 800 })),
  );
  nameplate.rotation.y = Math.PI;
  const capBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.09 * ds, 0.09 * ds), kit.capMat);
  capBadge.rotation.y = Math.PI;
  capBadge.visible = false;
  for (const m of [number, nameplate, capBadge]) m.castShadow = false;
  for (const [m, at, dir] of [
    [number, info.number, 1],
    [nameplate, info.nameplate, -1],
    [capBadge, info.capBadge, -1],
  ]) {
    if (at) m.position.fromArray(at);
    m.position.z += dir * KIT_INFLATE;
    chest?.add(m);
  }
  const legs = [bones.hip_R, bones.hip_L],
    arms = [bones.shoulder_R, bones.shoulder_L];
  legs.forEach((b, j) => b && (b.userData.knee = bones[j ? 'knee_L' : 'knee_R']));
  arms.forEach((b, j) => b && (b.userData.elbow = bones[j ? 'elbow_L' : 'elbow_R']));
  /* Real jersey lettering: the number in the text colour with an outline, the name across the back, both on the fabric. */
  const shade = (hex, f) => {
      const c = new THREE.Color(hex);
      return '#' + c.multiplyScalar(f).getHexString();
    },
    lum = hex => {
      const c = new THREE.Color(hex);
      return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    };
  // baked detail maps (src/playerMaps.js), shared with every body of this variant: on Medium and High, off on the far mesh
  const store = template.maps || null,
    detail = { level, lod: 0 },
    body = {};
  const applyMaps = () => {
    if (eyes) eyes.visible = detail.lod === 0 && mapsOn(detail.level);
    // the rim on the kit and the skin (materials.js rimFor): Medium and High, near and far; never on a body made with
    // rim: false (the practice drills, whose scenes are not the gym's court)
    const r = rim ? rimFor(detail.level) : RIM_OFF;
    for (const m of [jersey, skin]) m.userData.rim?.kRim.value.set(...r);
    store?.use(detail.level);
    const on = !!store && mapsOn(detail.level) && detail.lod === 0;
    for (const [key, m] of [...Object.entries(pick), ['sleeve', legSleeve]]) {
      const atlas = ATLAS_OF[key];
      let tex = on ? store.get(atlas, detail.level) : null;
      if (on && !tex) {
        const want = detail.level;
        store.request(atlas, want).then(t => {
          if (t && !body.disposed && detail.level === want && detail.lod === 0)
            setMaterialMaps(m, t, want, atlas);
        });
        tex = m.normalMap; // keep what it has (the other size) until the new one lands
      }
      setMaterialMaps(m, tex, detail.level, atlas);
    }
  };
  const setDetail = lvl => {
    detail.level = lvl;
    applyMaps();
  };
  const setLod = level => {
    for (const m of lodMeshes) if (m.parent) m.geometry = m.userData.lods[level ? 1 : 0];
    if (detail.lod !== (level ? 1 : 0)) {
      detail.lod = level ? 1 : 0;
      applyMaps();
    }
  };
  applyMaps();
  // the team's locker-room design (kit lettering front and back), made on first use; visitors keep the plain number and name
  // Lettering is printed into the jersey fabric (projected in the rest pose by the jersey's shader), so it moves and folds
  // with the jersey and never sinks into the chest. The Kangs wear their locker-room design; visitors a plain number and name.
  root.updateMatrixWorld(true);
  const C = chest ? chest.getWorldPosition(new THREE.Vector3()) : new THREE.Vector3(),
    pw = 0.5 * ds,
    ph = (pw * KIT_DECAL.h) / KIT_DECAL.w,
    U = jersey.userData.print,
    HT = info.height || 2;
  if (U) {
    const f = info.number || [0, 0, 0],
      bk = info.nameplate || [0, 0, 0];
    // front: lowered so "Lake" sits below the V-neck; back: the name where the old nameplate sat
    U.kPrintFC.value.set(C.x + f[0], C.y + f[1] + 0.104 * ph - 0.015 * ds - 0.05 * HT);
    U.kPrintBC.value.set(C.x + bk[0], C.y + bk[1] - 0.32 * ph - 0.035 * ds);
    U.kPrintSize.value.set(pw, ph);
    U.kPrintMinY.value = HT * 0.588;
    // the side panel runs up to the armpit (a little below the shoulder joint)
    if (bones.shoulder_R)
      U.kPanelAt.value.y = bones.shoulder_R.getWorldPosition(new THREE.Vector3()).y - 0.06 * HT;
  } // above the shorts' waistband (jersey and shorts share the kit material)
  for (const m of [number, nameplate]) m.visible = false;
  // the visitors (no kitKey): their school's wordmark across the chest and a side panel in their second colour
  // (extra: {wordmark, panel}); the Kangs wear their locker-room design
  const setLettering = (num, name, bg, fg, kitKey = null, { wordmark = '', panel = null } = {}) => {
    let kit;
    if (kitKey) {
      kit = KITS[kitKey] || KITS.home;
      trim.color.set(kit.trim);
    } else {
      const stroke = lum(fg) > 0.45 ? shade(bg, lum(bg) > 0.6 ? 0.55 : 0.45) : '#ffffff';
      kit = { ink: fg, trim: stroke, numLine: stroke, plain: true, wordmark };
      trim.color.set(fg);
    }
    if (!U) return;
    const pc = new THREE.Color(kitKey ? kit.dark : panel || 0xffffff);
    U.kPanel.value.set(pc.r, pc.g, pc.b, kitKey || panel ? 1 : 0);
    const cloth = jersey.userData.construction;
    if (cloth) {
      const stripe = new THREE.Color(kit.stripe || (kit.vintage ? kit.accent : kit.body || bg));
      cloth.kClothStripe.value.set(stripe.r, stripe.g, stripe.b, kit.stripe ? 0.42 : kit.vintage ? 0.08 : 0);
      cloth.kClothTrim.value.set(kit.trim);
    }
    for (const [k, side] of [
      ['kPrintF', 'front'],
      ['kPrintB', 'back'],
    ]) {
      U[k].value?.dispose();
      U[k].value = kitLettering(kit, side, num, name);
    }
    U.kPrintOn.value = 1;
  };
  return Object.assign(body, {
    root,
    bones,
    parts: { jersey, head: objs.head_mesh, hair, number, nameplate, capBadge, legs, arms },
    style: 'athletes',
    variant,
    key: bodyKey(variant, look, build),
    build,
    look,
    feet: feetFit || null, // the shoe's zones (src/clothFit.js shoeZones): motion.js rolls the foot on its toe box
    height: info.height,
    sharedGeometry: true,
    setLettering,
    setFeet,
    setLod,
    setDetail,
    lodMeshes,
    // how far each hand's fingers curl (0 open, about 0.45 round the ball, 1 a fist): motion.js sets it every frame
    setGrip: (r, l) => H?.kGrip.value.set(r, l),
    // how far each hand's fingers fan apart (0 together, 1 spread wide): motion.js sets it every frame
    setSpread: (r, l) => H?.kSpread.value.set(r, l),
    // the shorts' lag (body units, his own frame: x his left, y up, z forward): motion.js sets it every frame
    setSway: (x, y, z) => jersey.userData.sway?.kSway.value.set(x, y, z),
  });
}
