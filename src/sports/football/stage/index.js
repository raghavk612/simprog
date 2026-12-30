// Football's 3D stage (src/sports/stage): the field in the stadium behind the title, Home and Overview, with a pass
// play run on it; a Kang on the turntable on the Shop's Gear panel; and the huddle on the Team's Locker room panel.
import { createStage } from '../../stage/controller.js';
import { loadAthleteModel } from '../../stage/model.js';
import { buildMatchScene, picture } from '../../stage/match.js';
import { buildGearScene, buildHuddleScene } from '../../stage/showcase.js';
import { footballLook, teamPalettes } from '../../stage/kit.js';
import { heroCarry } from '../../stage/poses.js';
import { orbit } from '../../stage/camera.js';
import { loadPicture } from '../../stage/textures.js';
import { buildFootballField, buildFootball, HALF, YD } from './field.js';
import { footballPlay, sidelines, BEATS } from './play.js';
import { withReel } from '../../stage/reelScene.js';
import { TRICK_KEYS, SHOWCASE, FINISHERS, STILL, trick } from './tricks.js';

const lookOf = (actor, palettes, i) =>
  footballLook(palettes[actor.team], { number: actor.number, skin: i * 5 + 2 });

// The shots, one per run of the play. `focus` is where the ball is (eased); a tall picture is taken from further back.
const SHOTS = [
  // the press box: high on the near side, the whole formation and the far stand
  ({ focus, tall }) => ({
    eye: [focus.x * 0.82 - 3, tall ? 26 : 19, tall ? 70 : 52],
    look: [focus.x, 0.5, focus.z * 0.45 - 2],
    v: 24,
    h: tall ? 46 : 40,
  }),
  // behind the offense, low: the play goes away from the lens, to the posts and the scoreboard
  ({ focus, local }) => ({
    eye: [Math.min(focus.x - 20, 2 * YD - 14) - local * 0.25, 4.6, focus.z * 0.25 + 7],
    look: [focus.x + 10, 1.6, focus.z * 0.7],
    v: 30,
    h: 44,
  }),
  // a crane swinging round the ball from the far corner
  ({ focus, local, tall }) => ({
    eye: orbit([focus.x, 0, focus.z * 0.5], tall ? 48 : 36, 0.55 + local * 0.05, 11),
    look: [focus.x, 1, focus.z * 0.5],
    v: 28,
    h: 42,
  }),
];

function matchScene() {
  const field = buildFootballField();
  loadPicture(picture('kangs-logo-white.png')).then(logo => logo && field.setLogo(logo));
  return buildMatchScene({
    ground: {
      halfLength: HALF.length + 2,
      halfWidth: HALF.width + 1.5,
      rows: 18,
      endStands: true,
      scoreboardAt: 1,
    },
    field,
    play: footballPlay(),
    lookOf,
    makeBall: buildFootball,
    shots: SHOTS,
    stillAt: BEATS.release + 0.75, // the ball in the air
    bystanders: sidelines(),
  });
}

const kangs = () => teamPalettes().kangs;
function gearScene() {
  return buildGearScene({
    look: footballLook(kangs(), { number: 8, skin: 3 }),
    pose: heroCarry,
    prop(rig) {
      const ball = buildFootball();
      ball.mesh.position.set(0.02, -0.33, 0.07);
      ball.mesh.rotation.set(-0.3, 0.2, 0);
      rig.joints.rArm.elbow.add(ball.mesh);
    },
  });
}
const huddleScene = () =>
  buildHuddleScene({ lookOf: (i, number) => footballLook(kangs(), { number, skin: i * 5 + 1 }) });

// On the title the field shows the reel: one of ours doing the skill tree's signature moves (./tricks.js).
const reelScene = () =>
  withReel(matchScene(), {
    sport: 'football',
    keys: TRICK_KEYS,
    trick,
    showcase: SHOWCASE,
    finishers: FINISHERS,
    still: STILL,
    lookOf,
    makeBall: buildFootball,
    positions: ['RB', 'WR', 'TE', 'QB'],
  });

const SCENES = { field: reelScene, gear: gearScene, huddle: huddleScene };
export const stage = createStage({
  sport: 'football',
  build: kind => SCENES[kind]?.() ?? null,
  prepare: () => loadAthleteModel('football'),
});
