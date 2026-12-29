// What the stage athletes wear: the two teams' colours and each sport's kit as a `look` for ./athlete.js. Football: a
// helmet with a facemask and a stripe, shoulder pads, pants to the knee, gloves, a number front and back. Soccer: a
// short-sleeved shirt with a collar, shorts, long socks, boots, hair, and a keeper in his own colours with gloves.
// The Kangs wear purple and gold; the opponent wears white with its school's colour (src/teamColors.js), as a visiting
// team does, so the two never look alike. No canvas is needed: without one (node) the numbers are left off.
import * as THREE from 'three';
import { KITS } from '../../kits.js';
import { TEAM_COLORS } from '../../teamColors.js';
import { logoSlug } from '../../logos.js';
import { cloth, part, shape } from './athlete.js';
import { paintedTexture, paintNumber } from './textures.js';

export const KANGS = Object.freeze({
  purple: KITS.home.body,
  deep: KITS.home.dark,
  gold: KITS.home.accent,
  white: '#f6f2ff',
});
const FALLBACK_OPPONENT = { primary: '#b7102e', secondary: '#111111' };
const SKIN = ['#f0c8a4', '#d9a37a', '#b97c52', '#8d5a3a', '#6b4128', '#4f2f1d'];
const HAIR = ['#17120f', '#2a1c12', '#4a2f1a', '#111111', '#6b4a24', '#c9a15a'];
const BLACK = '#15151a';
const KEEPER = { kangs: '#c6e23a', opponent: '#f0812a' };

/** The opponent's two colours by its school's name; a school with none gets a plain pair. */
export function opponentColors(name) {
  return TEAM_COLORS[logoSlug(name)] ?? FALLBACK_OPPONENT;
}
// How far apart two colours are, 0 to about 441 (RGB distance): enough to tell a clash.
const distance = (a, b) => {
  const [x, y] = [new THREE.Color(a), new THREE.Color(b)];
  return Math.hypot(x.r - y.r, x.g - y.g, x.b - y.b) * 255;
};
const CLASH = 70;
/** The opponent's colour for helmets, shorts and numbers: its primary, or its secondary when the primary is too near
 *  white to show on a white shirt; a pair that is all near white falls back to black. */
export function opponentAccent({ primary, secondary }) {
  const onWhite = c => distance(c, '#ffffff') > CLASH;
  return onWhite(primary) ? primary : onWhite(secondary) ? secondary : BLACK;
}

/**
 * The two teams' palettes for a sport's kit: { jersey, accent, pants, socks, ink, edge }.
 * @param {string} [opponent] the opponent's school, for its colours
 */
export function teamPalettes(opponent) {
  const accent = opponentAccent(opponentColors(opponent));
  return {
    kangs: {
      jersey: KANGS.purple,
      accent: KANGS.gold,
      pants: '#dfa32a',
      shorts: KANGS.white,
      socks: KANGS.purple,
      helmet: KANGS.purple,
      ink: '#ffffff',
      edge: KANGS.deep,
      keeper: KEEPER.kangs,
    },
    opponent: {
      jersey: '#f4f4f1',
      accent,
      pants: accent,
      shorts: accent,
      socks: accent,
      helmet: accent,
      ink: accent,
      edge: '#ffffff',
      keeper: KEEPER.opponent,
    },
  };
}

/* ---- Numbers ---- */

const NUMBER_PX = [128, 96];
const decals = new Map();
// The number as a material on a clear ground, one per number and colours; null without a canvas.
function numberMaterial(number, ink, edge) {
  const key = `${number}-${ink}-${edge}`;
  if (!decals.has(key)) {
    const map = paintedTexture(...NUMBER_PX, (ctx, w, h) => paintNumber(ctx, w, h, number, ink, edge));
    decals.set(
      key,
      map &&
        new THREE.MeshStandardMaterial({
          map,
          transparent: true,
          alphaTest: 0.35,
          roughness: 0.8,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
    );
  }
  return decals.get(key);
}
/** Frees every number's texture and material (the stage is letting go); the next athlete paints his own. */
export function forgetNumbers() {
  decals.forEach(m => {
    m?.map.dispose();
    m?.dispose();
  });
  decals.clear();
}
/** Every number's texture, to paint again once the display face has loaded. */
export const repaintNumbers = () => decals.forEach(m => m?.map.repaint());

function addNumbers(spine, look, { height, y, front, back }) {
  const material = numberMaterial(look.number, look.ink, look.edge);
  if (!material) return;
  const plane = shape(`num-${height}`, () => new THREE.PlaneGeometry(height * 1.33, height));
  const chest = new THREE.Mesh(plane, material);
  chest.name = 'numberFront';
  chest.position.set(0, y, front);
  chest.rotation.x = -0.07;
  const spineBack = new THREE.Mesh(plane, material);
  spineBack.name = 'numberBack';
  spineBack.position.set(0, y + 0.02, -back);
  spineBack.rotation.set(0.06, Math.PI, 0);
  spine.add(chest, spineBack);
}

/* ---- The modelled athlete's colours ---- */

const FACE_COLORS = Object.freeze({
  eyeWhite: '#efeae2',
  eyeDark: '#1b1412',
  hair: '#17120f',
  boots: BLACK,
  sole: '#e9e9ee',
  strap: '#f2f2f2',
});
// Lips are the skin a little redder and darker.
const lipTone = skin => `#${new THREE.Color(skin).lerp(new THREE.Color('#8a3b34'), 0.42).getHexString()}`;

/* ---- The face ---- */

const HEAD_Y = 0.125;
function addEyes(neck) {
  const eye = shape('eye', () => new THREE.SphereGeometry(0.014, 6, 5));
  for (const x of [-0.043, 0.043]) {
    const m = new THREE.Mesh(eye, cloth('#1b1412', { rough: 0.4 }));
    m.name = 'eye';
    m.position.set(x, HEAD_Y + 0.018, 0.12);
    neck.add(m);
  }
}

/* ---- Football ---- */

const HELMET_R = 0.176;
const FACE_GAP = 0.78; // half the opening's width, radians round the head
function helmet(neck, look) {
  const shell = cloth(look.helmet, { rough: 0.28, metal: 0.25, key: 'helmet' });
  shell.side = THREE.DoubleSide;
  const crown = shape(
      'helmet-crown',
      () => new THREE.SphereGeometry(HELMET_R, 18, 6, 0, Math.PI * 2, 0, 1.22),
    ),
    sides = shape(
      'helmet-sides',
      () =>
        new THREE.SphereGeometry(
          HELMET_R,
          16,
          6,
          Math.PI / 2 + FACE_GAP,
          Math.PI * 2 - FACE_GAP * 2,
          1.22,
          1.2,
        ),
    ),
    stripe = shape('helmet-stripe', () =>
      new THREE.TorusGeometry(HELMET_R + 0.002, 0.016, 4, 16, Math.PI * 0.94)
        .rotateZ(0.09)
        .rotateY(Math.PI / 2),
    ),
    bar = shape('mask-bar', () => {
      const arc = FACE_GAP * 2 + 0.2;
      return new THREE.TorusGeometry(HELMET_R + 0.012, 0.0095, 4, 10, arc)
        .rotateZ(Math.PI / 2 - arc / 2)
        .rotateX(Math.PI / 2);
    }),
    post = shape('mask-post', () => new THREE.CylinderGeometry(0.009, 0.009, 0.1, 5)),
    steel = cloth(look.mask, { rough: 0.35, metal: 0.6, key: 'mask' });
  const at = [0, HEAD_Y + 0.012, 0];
  neck.add(
    part('helmet', crown, shell, at),
    part('helmetSides', sides, shell, at),
    part('helmetStripe', stripe, cloth(look.accent, { rough: 0.4 }), at),
    part('maskBar', bar, steel, [0, HEAD_Y - 0.03, 0]),
    part('maskBar', bar, steel, [0, HEAD_Y - 0.078, -0.006]),
    part('maskPost', post, steel, [0, HEAD_Y - 0.045, HELMET_R + 0.012]),
  );
}
/** A football player's look for team palette `team`: `skin` and `number` vary by player. */
export function footballLook(team, { number = 12, skin = 0 } = {}) {
  const tone = cloth(SKIN[skin % SKIN.length]),
    jersey = cloth(team.jersey),
    look = {
      sport: 'football',
      number,
      ink: team.ink,
      edge: team.edge,
      chest: 0.25,
      shoulder: 0.285,
      skin: tone,
      jersey,
      pelvis: cloth(team.pants),
      upperArm: tone,
      sleeve: jersey,
      forearm: tone,
      hand: cloth('#f2f2f2', { rough: 0.6 }),
      handSize: 0.06,
      thigh: cloth(team.pants),
      stripe: cloth(team.jersey === team.pants ? team.accent : team.jersey),
      trim: cloth(team.accent),
      shin: cloth(team.socks),
      sock: null,
      boot: cloth(BLACK, { rough: 0.5 }),
      helmet: team.helmet,
      accent: team.accent === team.helmet ? '#ffffff' : team.accent,
      mask: '#d7dae0',
    };
  const skinTone = SKIN[skin % SKIN.length],
    stripe = team.jersey === team.pants ? team.accent : team.jersey;
  // the modelled athlete's colours by region (model.js), and the number that lies on his shirt
  look.colors = {
    ...FACE_COLORS,
    skin: skinTone,
    arms: skinTone,
    lips: lipTone(skinTone),
    jersey: team.jersey,
    shorts: team.pants,
    socks: team.socks,
    trim: team.accent,
    cuff: team.accent,
    stripe,
    hands: '#f2f2f2',
    shell: team.helmet,
    shellStripe: look.accent,
    mask: look.mask,
  };
  look.decal = numberMaterial(number, team.ink, team.edge);
  look.dress = ({ spine, neck }) => {
    spine.add(
      part(
        'pads',
        shape('pads', () => new THREE.SphereGeometry(1, 16, 8).scale(0.37, 0.115, 0.2)),
        jersey,
        [0, 0.5, 0],
      ),
    );
    addEyes(neck);
    helmet(neck, look);
    addNumbers(spine, look, { height: 0.2, y: 0.3, front: 0.168, back: 0.166 });
  };
  return look;
}

/* ---- Soccer ---- */

/** A soccer player's look for team palette `team`; `keeper` wears the keeper's colours, long sleeves and gloves. */
export function soccerLook(team, { number = 9, skin = 0, hair = 0, keeper = false } = {}) {
  const tone = cloth(SKIN[skin % SKIN.length]),
    shirt = cloth(keeper ? team.keeper : team.jersey),
    shorts = cloth(keeper ? BLACK : team.shorts),
    socks = cloth(keeper ? team.keeper : team.socks),
    look = {
      sport: 'soccer',
      number,
      ink: keeper ? BLACK : team.ink,
      edge: keeper ? '#ffffff' : team.edge,
      chest: 0.215,
      shoulder: 0.235,
      skin: tone,
      jersey: shirt,
      pelvis: shorts,
      upperArm: keeper ? shirt : tone,
      sleeve: shirt,
      forearm: keeper ? shirt : tone,
      hand: keeper ? cloth('#f4f4f4', { rough: 0.6 }) : tone,
      handSize: keeper ? 0.07 : 0.052,
      trim: cloth(keeper ? BLACK : team.accent),
      thigh: tone,
      shortLeg: shorts,
      shin: tone,
      sock: socks,
      boot: cloth(keeper ? '#f4f4f4' : BLACK, { rough: 0.45 }),
    };
  const skinTone = SKIN[skin % SKIN.length],
    shirtColor = keeper ? team.keeper : team.jersey;
  look.hair = hair;
  look.keeper = keeper;
  look.colors = {
    ...FACE_COLORS,
    skin: skinTone,
    arms: keeper ? shirtColor : skinTone,
    lips: lipTone(skinTone),
    jersey: shirtColor,
    shorts: keeper ? BLACK : team.shorts,
    socks: keeper ? team.keeper : team.socks,
    trim: keeper ? BLACK : team.accent,
    cuff: keeper ? shirtColor : team.accent,
    hair: HAIR[hair % HAIR.length],
    hands: keeper ? '#f4f4f4' : skinTone,
    boots: keeper ? '#f4f4f4' : BLACK,
    sole: keeper ? BLACK : '#e9e9ee',
  };
  look.decal = numberMaterial(number, look.ink, look.edge);
  look.dress = ({ spine, neck }) => {
    spine.add(
      part(
        'collar',
        shape('collar', () => new THREE.TorusGeometry(0.068, 0.02, 4, 12).rotateX(Math.PI / 2)),
        cloth(keeper ? BLACK : team.accent),
        [0, 0.545, 0],
      ),
    );
    addEyes(neck);
    neck.add(
      part(
        'hair',
        shape('hair', () => new THREE.SphereGeometry(0.141, 14, 7, 0, Math.PI * 2, 0, 1.38).rotateX(-0.42)),
        cloth(HAIR[hair % HAIR.length], { rough: 0.95 }),
        [0, HEAD_Y, -0.004],
      ),
    );
    addNumbers(spine, look, { height: 0.17, y: 0.33, front: 0.15, back: 0.148 });
  };
  return look;
}
