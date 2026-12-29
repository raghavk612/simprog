// A player's portrait: head and shoulders of the sport's athlete (./model.js, or the box figure where it has not
// loaded) in the Kangs' kit, with his own number, skin and hair, as a picture for a lineup card.
//
//   import { renderPortrait } from '../stage/portrait.js';
//   img.src = (await renderPortrait('soccer', player)) ?? fallbackPicture;
//
// `player` is a roster's player ({ id, name, number, pos }); `skin`, `hair` and `keeper` on it say those outright,
// else they follow from his id, the same every time. A picture is drawn once and kept (PORTRAIT_CACHE of them); it is a
// PNG data URL on a clear ground, or null where WebGL is refused. The pictures share one small renderer, made when
// first asked and given back a few seconds after the last one, so the page never holds two 3D contexts for long.
import * as THREE from 'three';
import { buildAthlete } from './athlete.js';
import { footballLook, soccerLook, teamPalettes } from './kit.js';
import { athleteModel, loadAthleteModel } from './model.js';
import * as P from './poses.js';

export const PORTRAIT_CACHE = 160;
const IDLE_MS = 4000;
const SIZE = 192; // CSS pixels a side; drawn at twice that
const FRAME = { eye: [0.3, 1.7, 1.3], look: [0, 1.615, 0], fov: 20 };
const KEEPER_POSITIONS = ['GK'];

/** A whole number from a text, the same on every run (FNV-1a). */
export function seedOf(text) {
  let h = 2166136261;
  for (const ch of String(text)) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

/** What makes two portraits the same picture: the sport, the kit and the player's own number, skin and hair. */
export function portraitTraits(sport, player = {}, { team = 'kangs', opponent = '' } = {}) {
  const seed = seedOf(player.id ?? player.name ?? player.number ?? 0);
  return {
    sport,
    team,
    opponent,
    number: Number.isFinite(player.number) ? player.number : (seed % 98) + 1,
    skin: player.skin ?? seed % 6,
    hair: player.hair ?? (seed >>> 5) % 24,
    keeper: sport === 'soccer' && (player.keeper ?? KEEPER_POSITIONS.includes(player.pos)),
    modelled: !!athleteModel(sport),
  };
}
const keyOf = traits => Object.values(traits).join('|');

/** The look (kit.js) of a portrait's athlete. */
export function portraitLook(traits) {
  const palette = teamPalettes(traits.opponent)[traits.team];
  return traits.sport === 'football'
    ? footballLook(palette, { number: traits.number, skin: traits.skin })
    : soccerLook(palette, {
        number: traits.number,
        skin: traits.skin,
        hair: traits.hair,
        keeper: traits.keeper,
      });
}

/** The scene a portrait is taken of: the athlete at ease, lit from the front with an edge of the team's colours. */
export function buildPortraitScene(traits) {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(FRAME.fov, 1, 0.1, 20),
    rig = buildAthlete(portraitLook(traits)),
    key = new THREE.DirectionalLight('#fff3e2', 2.6),
    fill = new THREE.DirectionalLight('#cdd6ff', 0.9),
    edge = new THREE.DirectionalLight('#b79bff', 1.6);
  key.position.set(1.6, 2.6, 3);
  fill.position.set(-3, 1.2, 2);
  edge.position.set(-1.5, 2.4, -3);
  rig.setPose({ ...P.stand(0, 0), headTurn: 0.16, twist: 0.1 });
  camera.position.set(...FRAME.eye);
  camera.lookAt(...FRAME.look);
  scene.add(new THREE.HemisphereLight('#e6e9ff', '#3a3350', 0.9), key, fill, edge, rig.root);
  return { scene, camera };
}

const kept = new Map(); // key -> data URL, oldest first
let renderer = null,
  refused = false,
  idle = 0;

function studio(pixels) {
  if (refused || typeof document === 'undefined') return null;
  if (!renderer) {
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      refused = true;
      return null;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setClearColor(0x000000, 0);
  }
  renderer.setPixelRatio(1);
  renderer.setSize(pixels, pixels, false);
  clearTimeout(idle);
  idle = setTimeout(releasePortraitRenderer, IDLE_MS);
  return renderer;
}
/** Gives the portraits' renderer back now (it goes by itself a few seconds after the last portrait). */
export function releasePortraitRenderer() {
  clearTimeout(idle);
  renderer?.dispose();
  renderer?.forceContextLoss();
  renderer = null;
}
/** Forgets every portrait drawn so far. */
export function forgetPortraits() {
  kept.clear();
}

/**
 * A player's portrait as a PNG data URL (clear ground), or null where it cannot be drawn. Never rejects.
 * @param {'football' | 'soccer'} sport
 * @param {{ id?: string, name?: string, number?: number, pos?: string, skin?: number, hair?: number, keeper?: boolean }} [player]
 * @param {{ size?: number, team?: 'kangs' | 'opponent', opponent?: string }} [options] `size` in CSS pixels a side
 * @returns {Promise<string | null>}
 */
export async function renderPortrait(sport, player = {}, { size = SIZE, ...kit } = {}) {
  if (sport !== 'football' && sport !== 'soccer') return null;
  await loadAthleteModel(sport);
  const traits = portraitTraits(sport, player, kit),
    key = `${keyOf(traits)}|${size}`;
  if (kept.has(key)) return kept.get(key);
  const gl = studio(Math.round(size * 2));
  if (!gl) return null;
  const { scene, camera } = buildPortraitScene(traits);
  try {
    gl.render(scene, camera);
    const url = gl.domElement.toDataURL('image/png');
    kept.set(key, url);
    if (kept.size > PORTRAIT_CACHE) kept.delete(kept.keys().next().value);
    return url;
  } catch (error) {
    console.warn('[stage] a portrait could not be drawn', error);
    return null;
  } finally {
    // his own bones' texture goes; the kit's shapes and colours are shared with the next portrait and the stage
    scene.traverse(o => o.skeleton?.dispose());
  }
}
