// The football and soccer motion core: the one place scene code imports it from (each sport's own catalogue aside:
// soccer/motion/kinds.js, keeper.js, defend.js; football/motion/grips.js, kinds.js, contact.js).
// README.md says how a touch, a grip, a reaction and a scene are written and checked.
export { validateScript, compileScene, newFrame, sampleScene, ballOf } from './compile.js';
export { SKIN_P99_LIMIT, analyse, contactOf } from './check.js';
export { strideNumbers } from './checkGait.js';
export { rules, runRules } from './rules.js';
export { legacyPlay, legacyTrick } from './legacy.js';
export {
  LIMITS,
  MASKS,
  PARTS,
  ankleOf,
  clampPoseInto,
  copyPoseInto,
  heightOf,
  mirrorPoseInto,
  mixPartInto,
  mixPoseInto,
  newPose,
  pelvisInto,
} from './pose.js';
export { applyPose } from './poser.js';
export {
  BONE,
  CAPSULES,
  SURFACES,
  TARGETS,
  bodyInto as skinInto,
  figureOf,
  fkInto,
  lowestOfPart,
  newFk,
  newSurfacePoint,
  solidsInto,
  surfacePointInto,
  targetPointInto,
} from './rig.js';
export {
  BALLS,
  GRASS,
  GRAVITY,
  STRIKE_S,
  demand,
  flightApex,
  flightOver,
  flightTo,
  flyFrom,
  newBallSample,
  rollFor,
  rollTo,
  sampleBallInto,
  samplesSeg,
  transfer,
} from './ball.js';
export { GAITS, stepAt } from './gait.js';
export { MOTION_NAMES, cycle, loadMotion, motion } from './library.js';
export { ACTS } from './acts.js';
export { BASE_KINDS } from './touch.js';
export { GET_UPS, MISSES, REACTIONS } from './react.js';
export { TURF_MU, arcHeight, slideFar, slideLasts, supportsInto } from './body.js';
