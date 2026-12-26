// What picture a drawn panel (Home's sections, the hubs' pages) or a Prep card or day shows for the save's sport, as
// markup only. Basketball's is always the shared drawing (src/ui/drawings). Another sport's entry says which of
// those fit it (`art.shared`) and brings its own pictures: Home's This week, Team and Shop as the shared scenes with
// its own ball, field and kit (`art.scenes`, the pieces: drawings/scenes.js sectionScenes), and still boards (`art.own`: football's
// chalkboards for the two sessions it names in its words). Every other shared drawing shows basketball, so there the
// plate has no picture, only its own scrim and gradient, as another sport's page header has no render (pageHead.js).
// Decoration, hidden from screen readers.
import { otherSport } from '../../sports/screens.js';
import { drawing, framed } from '../drawings/index.js';
import { sectionScenes } from '../drawings/scenes.js';

// A sport's scenes, built once from its pieces (art.scenes) the first time a page draws one.
const built = new WeakMap();
const scenesOf = pieces => {
  if (!built.has(pieces)) built.set(pieces, sectionScenes(pieces));
  return built.get(pieces);
};

/** The picture for drawing `kind`/`key` (drawings DRAWING_KEYS) on save `s`: null where the shared drawing is the
    right one, the sport's own as markup, or '' for none. */
export function sportArt(s, kind, key) {
  const entry = otherSport(s);
  if (!entry) return null;
  const scene = kind === 'sections' && entry.art?.scenes ? scenesOf(entry.art.scenes)[key] : undefined;
  if (scene) return framed(kind, scene);
  const own = entry.art?.own?.[kind]?.[key];
  if (own) return `<span class="ka-art sa-art" aria-hidden="true">${own}</span>`;
  return entry.art?.shared?.[kind]?.includes(key) ? null : '';
}
/** What the plate draws: the sport's picture, or the shared drawing where that is the right one. */
export const artFor = (s, kind, key) => sportArt(s, kind, key) ?? drawing(kind, key);
