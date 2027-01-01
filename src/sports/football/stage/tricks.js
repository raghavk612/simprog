// Football's title reel: the signature moves of the skill tree (../skills.js, the `flair` skills) as tricks one of the
// Kangs does on the field (src/sports/stage/reel.js says what a trick is). Every one is a scene of the motion core
// (src/sports/motion), written as a script in ./tricks/<key>.js: the runner's moves are done on a tackler in the
// open field; the catches are made downfield, the last one with a foot down and a toe dragged inside the sideline
// of the end zone: a touchdown. The ball is in a grip, in a hand or in the air the whole way through each, and a
// man who goes down lies on the turf by the scene's own doing. No Three.js: node's tests sample every trick.
import { legacyTrick } from '../../motion/index.js';
import { YD, FIELD } from './field.js';
import { compileTrick } from './tricks/compile.js';
import { hailmaryScript, HAILMARY_SHOT } from './tricks/hailmary.js';
import { hesitationScript, HESITATION_SHOT } from './tricks/hesitation.js';
import { hurdleScript, HURDLE_SHOT } from './tricks/hurdle.js';
import { jukeScript, JUKE_SHOT } from './tricks/juke.js';
import { onehandScript, ONEHAND_SHOT } from './tricks/onehand.js';
import { spinScript, SPIN_SHOT } from './tricks/spin.js';
import { stiffarmScript, STIFFARM_AT, STIFFARM_SHOT } from './tricks/stiffarm.js';
import { toetapScript, TOETAP_LINE, TOETAP_SHOT } from './tricks/toetap.js';

const AHEAD = Math.PI / 2; // the trick's forward is +x: the end zone the Kangs go for
const GOAL_X = (FIELD.long / 2 - FIELD.endZone) * YD,
  SIDELINE_Z = (FIELD.wide / 2) * YD;
const OPEN = [16, 3], // the open field, past midfield
  DEEP = [30, -2];
const TOUCH_RAMP = 1.6; // how hard the clock ramps round the beat of a move whose contact is held (reel.js RAMP: 2.1)
const THROW_RAMP = 1.3; // and round a throw that is caught a long way off: the catch is not hurried past

// A move is a compiled scene: it is the same scene every time it is compiled, and reading it keeps nothing, so
// each is compiled once, the first time its trick is asked for (a trick itself is built fresh every time: it holds
// the reel's own readers).
const compiled = new Map();
const sceneOf = (key, script) => compiled.get(key) ?? compiled.set(key, compileTrick(script())).get(key);
// A trick of a script: where it is done, how long its shot lasts, its camera, and how hard its clock ramps.
const trickOf = (key, script, { seconds, at = OPEN, shot, ramp = TOUCH_RAMP }) => ({
  ...legacyTrick(sceneOf(key, script), { key, seconds, at, facing: AHEAD, shot }),
  ramp,
});

const BUILD = {
  // a hard step one way, and gone the other (its beat is the push off the planted foot: the sell before it and the
  // tackler going for it are seen slowed)
  juke: () => trickOf('juke', jukeScript, { seconds: 3.9, shot: JUKE_SHOT }),
  // a full turn off the tackler's shoulder (its beat is the moment he is off the man: the turn before it and the
  // tackler's arms closing on nothing after it are both seen slowed)
  spin: () => trickOf('spin', spinScript, { seconds: 3.9, shot: SPIN_SHOT }),
  // over the tackler who dives at his legs (its beat is the top of the leap, over the man)
  hurdle: () => trickOf('hurdle', hurdleScript, { seconds: 4.0, shot: HURDLE_SHOT }),
  // a straight arm to the tackler's shoulder pad (its beat is the hand landing: the punch before it and the press
  // after it are both seen slowed)
  stiffarm: () => trickOf('stiffarm', stiffarmScript, { seconds: 3.9, shot: STIFFARM_SHOT }),
  // a half stop that freezes him, then full speed (its beat is the reload, the hard step he bursts from)
  hesitation: () => trickOf('hesitation', hesitationScript, { seconds: 3.8, shot: HESITATION_SHOT }),
  // everything the quarterback has, as far as the end zone, in one shot (its beat is the ball leaving his hand:
  // the draw is seen slowed, the flight is not, and the catch thirty metres off is not hurried past). He sets
  // twenty-six metres short of the goal line, so it comes down five metres into the end zone
  hailmary: () =>
    trickOf('hailmary', hailmaryScript, {
      seconds: 4.5,
      at: [GOAL_X - 26, 2],
      shot: HAILMARY_SHOT,
      ramp: THROW_RAMP,
    }),
  // one arm up over the defender, and it sticks (its beat is the catch: the reach before it and the ball brought
  // down onto his chest after it are seen slowed)
  onehand: () => trickOf('onehand', onehandScript, { seconds: 4.2, at: DEEP, shot: ONEHAND_SHOT }),
  // caught going out at the sideline of the end zone, one foot down inside the line and the other dragged (its
  // beat is the drag: the catch before it and the step out after it are seen slowed). It is in the corner of the
  // end zone, at the sideline on his left: the line and the turf beyond it are on the side of the picture the
  // title leaves clear
  toetap: () =>
    trickOf('toetap', toetapScript, {
      seconds: 4.4,
      at: [GOAL_X + 5 * YD, TOETAP_LINE - SIDELINE_Z],
      shot: TOETAP_SHOT,
    }),
};
/** Every trick football's reel can show, by its skill's key. */
export const TRICK_KEYS = Object.freeze(Object.keys(BUILD));
/** What the reel shows a team that has learned none of them, and how a run ends: the toe-tap in the end zone. */
export const SHOWCASE = Object.freeze(['juke', 'spin', 'hurdle', 'stiffarm', 'onehand', 'toetap']);
export const FINISHERS = Object.freeze(['toetap']);
/** The moment a still frame shows: the stiff arm as the heel of the hand lands on the pad. */
export const STILL = Object.freeze({ key: 'stiffarm', r: STIFFARM_AT.hit / STIFFARM_AT.end });
/** A trick by its key (built fresh: a trick holds no state). */
export const trick = key => BUILD[key]?.() ?? null;
/** The field's half sizes with its end zones, in metres: a trick's bounds (a step past the sideline is the apron). */
export const BOUNDS = Object.freeze([(FIELD.long / 2) * YD, SIDELINE_Z + 3]);
