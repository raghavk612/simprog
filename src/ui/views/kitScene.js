// The Jerseys page's scene: the team store's kit wall behind the page. The environment is a still plate
// (public/images/ui/kit-room.webp), modelled and rendered with the game's own Three.js by scripts/art/kit-room.html:
// the six kits on a chrome rail under a neon line along the top, either side of a lightbox with the Kangs mark; a tall
// slat wall of lit shelves where the page's plates lie; a glass case at each end, for a wide window; and a polished
// floor at the foot.
//
// It is laid out as the Staff page's office is, and by the same rules (css/staff.css .so-scene, .so-room, .so-plate):
// a window as wide as the screen clips the plate, drawn at its own size and centred on the page's column, so the
// plate is the office's size, SCENE_W by SCENE_H. scripts/art/kit-room.mjs renders at them, and
// tests/kitScene.test.js holds the art page's defaults and the picture itself to them. What follows the scene in the
// page is dark in both themes (theme.css), and high contrast and forced colours hide it (a11y.css).
// Decoration only (aria-hidden): the kits' plates say everything in words. Markup only, no DOM, so node's tests render
// it. `base` is the app's base URL.
import { SCENE_W, SCENE_H } from './staffScene.js';
export { SCENE_W, SCENE_H };

export const kitSceneHtml = (base = '/') =>
  `<div class="so-scene kr-scene" aria-hidden="true"><div class="so-room"><img class="so-plate" src="${base}images/ui/kit-room.webp" alt="" width="${SCENE_W}" height="${SCENE_H}" decoding="async"></div></div>`;
