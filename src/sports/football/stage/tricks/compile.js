// A trick's script made into a compiled scene (../../../motion compileScene) with the reel's own catalogue
// (./kinds.js). Always compile a trick with this: what the reel plays, what the checker holds and what the sheets
// are taken of is then one scene. A script may carry reactions of its own (`own: { reactions }`: a fall whose way
// is worked out for that one scene), which are added to the catalogue for it.
import { compileScene } from '../../../motion/index.js';
import { REEL } from './kinds.js';

/** Compiles a trick's script with the reel's catalogue (and the script's `own` additions to it). */
export function compileTrick({ own, ...script }) {
  return compileScene(
    script,
    own
      ? {
          ...REEL,
          reactions: { ...REEL.reactions, ...own.reactions },
          kinds: { ...REEL.kinds, ...own.kinds },
        }
      : REEL,
  );
}
