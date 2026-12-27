// The Gear page's pieces in 3D: each is a strip of FRAMES turntable frames (public/images/gear/<key>.webp), rendered
// ahead of time from the models in scripts/art/gearModels.js (scripts/art/README.md says how). A card shows the first
// frame, a three-quarter view, and src/ui/css/gear.css turns it once through the strip when the card is pointed at. The strips
// are plain images, so the page needs no WebGL and render() can rebuild the cards freely.
export const FRAMES = 24; // angles round the turntable, 15° apart
export const FRAME_PX = 240; // each frame's size in the strip (24 × 240 = 5760 px wide)

const BASE = import.meta.env?.BASE_URL ?? '/';
// The strip's whole address. It reaches gear.css through a custom property, and a url() in a custom property is read
// against the stylesheet that uses it (assets/ in a build), not the page; a build's base is './' (vite.config.js), so a
// relative address would point into assets/ and no picture would show. Without a page (the tests) it stays relative.
export const gearStrip = (key, { base = BASE, page = globalThis.document?.baseURI } = {}) => {
  const path = `${base}images/gear/${key}.webp`;
  return page ? new URL(path, page).href : path;
};

// The piece's picture for a card. `flat` (the line drawing) stays inside for high contrast and forced colours, which
// show it instead (gear.css). `strip` is the frames' address, this piece's own unless a sport draws it (gearView.js).
export const gearArt = (item, flat, strip = gearStrip(item.key)) =>
  `<span class="gear-art gear-3d ${item.key}" style="--gear-strip:url('${strip}')" aria-hidden="true"><i class="gear-strip"></i>${flat}</span>`;
