// Soccer's 3D stage (src/sports/stage): the pitch in the stadium behind the title, Home and Overview, with a goal
// scored on it; a Kang on the turntable, a foot on the ball, on the Shop's Gear panel; and the huddle on the Team's
// Locker room panel.
import { createStage } from '../../stage/controller.js';
import { loadAthleteModel } from '../../stage/model.js';
import { buildMatchScene } from '../../stage/match.js';
import { buildGearScene, buildHuddleScene } from '../../stage/showcase.js';
import { soccerLook, teamPalettes } from '../../stage/kit.js';
import { heroFootOnBall } from '../../stage/poses.js';
import { orbit } from '../../stage/camera.js';
import { buildPitch, buildSoccerBall, HALF, PITCH } from './pitch.js';
import { soccerPlay, BEATS } from './play.js';
import { dentGoal } from './net.js';
import { withReel } from '../../stage/reelScene.js';
import { TRICK_KEYS, SHOWCASE, FINISHERS, STILL, trick } from './tricks.js';

const lookOf = (actor, palettes, i) =>
  soccerLook(palettes[actor.team], {
    number: actor.number,
    skin: i * 5 + 2,
    hair: i * 3 + 1,
    keeper: actor.keeper,
  });

// The shots, one per run of the move. `focus` is where the ball is (eased); a tall picture is taken from further back.
const SHOTS = [
  // the main stand's gantry: high on the near side
  ({ focus, tall }) => ({
    eye: [focus.x * 0.8, tall ? 28 : 20, tall ? 78 : 58],
    look: [focus.x, 0.5, focus.z * 0.5 - 2],
    v: 24,
    h: tall ? 46 : 40,
  }),
  // behind the goal the Kangs attack, low: the move comes at the lens
  ({ focus, local }) => ({
    eye: [PITCH.long / 2 + 13 - local * 0.2, 5.2, focus.z * 0.3 - 9],
    look: [focus.x * 0.55 + 14, 1.2, focus.z * 0.75],
    v: 26,
    h: 40,
  }),
  // a crane swinging round the ball
  ({ focus, local, tall }) => ({
    eye: orbit([focus.x, 0, focus.z * 0.6], tall ? 50 : 38, 0.6 + local * 0.05, 12),
    look: [focus.x, 1, focus.z * 0.6],
    v: 28,
    h: 42,
  }),
];

function matchScene(pitch = buildPitch()) {
  const play = soccerPlay();
  return buildMatchScene({
    ground: {
      halfLength: HALF.length + 1,
      halfWidth: HALF.width + 1,
      rows: 18,
      endStands: true,
      scoreboardAt: -1,
    },
    // the net of the goal the Kangs attack gives where the ball hits it
    field: { ...pitch, frame: local => dentGoal(pitch.goals[1], play.netAt(local)) },
    play,
    lookOf,
    makeBall: buildSoccerBall,
    shots: SHOTS,
    stillAt: BEATS.cross + 0.55, // the cross in the air
  });
}

const kangs = () => teamPalettes().kangs;
function gearScene() {
  return buildGearScene({
    look: soccerLook(kangs(), { number: 10, skin: 3, hair: 2 }),
    pose: heroFootOnBall,
    prop(rig, table) {
      const ball = buildSoccerBall();
      ball.mesh.position.set(-0.17, ball.radius, 0.24);
      table.add(ball.mesh);
    },
  });
}
const huddleScene = () =>
  buildHuddleScene({ lookOf: (i, number) => soccerLook(kangs(), { number, skin: i * 5 + 1, hair: i * 3 }) });

// On the title the pitch shows the reel: one of ours doing the skill tree's signature moves (./tricks.js).
const reelScene = () => {
  const pitch = buildPitch();
  return withReel(matchScene(pitch), {
    sport: 'soccer',
    keys: TRICK_KEYS,
    trick,
    showcase: SHOWCASE,
    finishers: FINISHERS,
    still: STILL,
    lookOf,
    makeBall: buildSoccerBall,
    positions: ['W', 'AM', 'ST', 'CM'],
    // a finish pushes out the net of the goal the Kangs attack, as the play's own goal does
    dent: dents => dentGoal(pitch.goals[1], dents),
  });
};

const SCENES = { field: reelScene, gear: gearScene, huddle: huddleScene };
export const stage = createStage({
  sport: 'soccer',
  build: kind => SCENES[kind]?.() ?? null,
  prepare: () => loadAthleteModel('soccer'),
});
