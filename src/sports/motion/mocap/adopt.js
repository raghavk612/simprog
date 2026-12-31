// Which motions are played from recorded clips (../../stage/mocap) instead of being worked out. None yet: every name
// in ../library.js MOTION_NAMES is procedural until it is given an entry here.
//
//   ADOPTED['cycle.run'] = {
//     clip: 'run',                      // the recorded clip's name
//     mark: 'contact',                  // the moment of it that is put on the touch's or the reaction's own moment
//     bodyInto(phase, speed, pose) {},  // a cycle: lays the clip's trunk, head and arms over the gait's (the feet
//                                       // stay the footstep plan's, the hips' height the stride's own)
//     keys: [...],                      // a one-off: the clip as keys about its mark (../clips.js makeTrack)
//   }
//
// An adopted motion keeps the stage's rules: the stance pins and the contact are solved on top of it, a held ball's
// arm is the grip's, and what the clip travels is the root's.

/** The adoption table: a motion's name to what plays it. */
export const ADOPTED = Object.freeze({});
/**
 * Loads what the adopted motions play from: a function returning a promise of the clips being in, or null when
 * nothing here needs loading. (The clips are fetched by a dynamic import, so a sport's chunk stays what it is.)
 */
export const loadAdopted = null;
