// The Gear page's pieces in 3D: each is a strip of FRAMES turntable frames (public/images/gear/<key>.webp), rendered
// ahead of time from the models in scripts/art/gearModels.js (scripts/art/README.md says how). A card shows the first
// frame, a three-quarter view, and src/ui/css/gear.css turns it once through the strip when the card is pointed at. The strips
// are plain images, so the page needs no WebGL and render() can rebuild the cards freely.
export const FRAMES = 24; // angles round the turntable, 15° apart
export const FRAME_PX = 240; // each frame's size in the strip (24 × 240 = 5760 px wide)

const base = import.meta.env?.BASE_URL ?? '/';
export const gearStrip = key => `${base}images/gear/${key}.webp`;

// The piece's picture for a card. `flat` (the line drawing) stays inside for high contrast and forced colours, which
// show it instead (gear.css).
export const gearArt = (item, flat) =>
  `<span class="gear-art gear-3d ${item.key}" style="--gear-strip:url('${gearStrip(item.key)}')" aria-hidden="true"><i class="gear-strip"></i>${flat}</span>`;
