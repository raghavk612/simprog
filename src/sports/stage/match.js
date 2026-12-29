// A sport's big scene: its field in the stadium at night, the play run by its cast again and again, and a camera that
// takes a different shot each time, dipping to black between them. The sport brings the field, the play, the kit and
// the shots; this puts them together and keeps them in step with the season (the next opponent's colours and name).
import * as THREE from 'three';
import { buildAthlete, blobShadow } from './athlete.js';
import { buildCast } from './cast.js';
import { aim, fader, dip } from './camera.js';
import { opponentAccent, opponentColors, teamPalettes } from './kit.js';
import * as P from './poses.js';
import { buildStadium, skyBackground, HAZE } from './stadium.js';

const AIM_MARGIN_M = 24;
const clampTo = (v, limit) => Math.max(-limit, Math.min(limit, v));
const FOLLOW_PER_S = 2.4; // how fast the camera's aim catches up with the ball
const BASE = import.meta.env?.BASE_URL ?? '/';
/** The address of one of the app's own pictures. */
export const picture = name => `${BASE}images/${name}`;

/** The season's next opponent by name, or '' (the title before a season, a finished season). */
export const nextOpponent = state => state?.schedule?.[state.week]?.opponent ?? '';

/**
 * @param {object} o
 * @param {object} o.ground buildStadium's options
 * @param {{ group: THREE.Group, repaint?: () => void, frame?: (local: number) => void }} o.field the sport's field
 * @param {object} o.play the play (track.js)
 * @param {(actor: object, palettes: object, index: number) => object} o.lookOf an actor's kit
 * @param {() => object} o.makeBall the sport's ball
 * @param {Array<(view: object) => object>} o.shots each gives { eye, look, v, h } for { focus, local, t, place }
 * @param {number} o.stillAt the moment of the play a still frame shows
 * @param {Array<object>} [o.bystanders] players standing by: { x, z, team, face }
 */
export function buildMatchScene({ ground, field, play, lookOf, makeBall, shots, stillAt, bystanders = [] }) {
  // the camera's aim stays inside the field: a ball in the net or the end zone does not pull it to the stands
  const reach = [ground.halfLength - AIM_MARGIN_M, ground.halfWidth - AIM_MARGIN_M],
    seen = new THREE.Vector3(),
    onField = v => seen.set(clampTo(v.x, reach[0]), v.y, clampTo(v.z, reach[1]));
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(30, 1, 0.5, 900),
    stadium = buildStadium(ground),
    black = fader(camera),
    aimAt = new THREE.Vector3();
  scene.background = skyBackground();
  scene.fog = new THREE.Fog(HAZE, 180, 640);
  scene.add(camera, stadium.group, field.group);
  let cast = null,
    extras = null,
    opponent = null,
    lastShot = -1;

  // The cast in the two teams' colours: built again when the opponent changes.
  function dress(name) {
    if (cast) scene.remove(cast.group, extras);
    const palettes = teamPalettes(name),
      ball = makeBall();
    cast = buildCast(play, (actor, i) => lookOf(actor, palettes, i), ball);
    extras = new THREE.Group();
    extras.name = 'bystanders';
    extras.userData.rigs = bystanders.map((b, i) => {
      const rig = buildAthlete(lookOf({ team: b.team, number: 30 + i * 3, id: `by${i}` }, palettes, i + 40));
      rig.root.position.set(b.x, 0, b.z);
      rig.root.rotation.y = b.face;
      // by the bench they cast no shadow: a disc under each is enough at that distance
      rig.root.traverse(o => {
        o.castShadow = false;
      });
      rig.root.add(blobShadow());
      extras.add(rig.root);
      return rig;
    });
    scene.add(cast.group, extras);
    stadium.setOpponent(opponentAccent(opponentColors(name)));
    stadium.setScore({ away: name || 'GUEST', accent: opponentAccent(opponentColors(name)) });
  }

  return {
    scene,
    camera,
    stillAt,
    setContext({ state } = {}) {
      const name = nextOpponent(state);
      if (name !== opponent || !cast) dress(name);
      opponent = name;
    },
    repaint() {
      stadium.repaint();
      field.repaint?.();
    },
    frame({ t, dt, width, height, shot, still, low }) {
      const turn = Math.floor(t / play.duration),
        local = t - turn * play.duration;
      cast.pose(t, { dt, blobs: low });
      field.frame?.(local); // what on the field moves with the play (a goal's net)
      extras.userData.rigs.forEach((rig, i) => rig.setPose(P.stand(t, i * 1.3)));
      const pick = still ? 0 : turn % shots.length;
      // a new shot starts on the ball; within one the aim follows it
      if (pick !== lastShot || dt === 0) aimAt.copy(onField(cast.focus));
      else aimAt.lerp(onField(cast.focus), Math.min(1, dt * FOLLOW_PER_S));
      lastShot = pick;
      aim(camera, {
        ...shots[pick]({ focus: aimAt, local, t, place: shot.place, tall: height > width }),
        width,
        height,
        focus: shot.focus,
      });
      black.set(still ? 0 : dip(local, play.duration));
      // the shadows' light follows the action, so its map covers the players wherever they are
      stadium.sun.target.position.set(aimAt.x, 0, aimAt.z * 0.5);
      stadium.sun.position.set(aimAt.x - 38, 62, aimAt.z * 0.5 + 40);
    },
  };
}
