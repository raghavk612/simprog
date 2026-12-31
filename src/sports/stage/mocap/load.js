// Loads the mocap clips when they are first wanted (./clips.js is about 180 KB) and gives them to the sampler.
// Where the athletes are always shown, import ./clips.js statically instead and call installClips(CLIPS): this file is
// then not needed, and nothing downloads apart.
import { installClips, clipsReady } from './sample.js';

let loading = null;
/** Resolves true once ./sample.js can sample, false if the clips did not load (the caller keeps its drawn poses). It
 *  asks once, and never rejects. */
export function loadClips() {
  if (clipsReady()) return Promise.resolve(true);
  loading ??= import('./clips.js')
    .then(({ CLIPS }) => {
      installClips(CLIPS);
      return true;
    })
    .catch(error => {
      console.warn('[stage] the mocap clips did not load; the drawn poses play instead', error);
      loading = null; // the next call asks again
      return false;
    });
  return loading;
}
