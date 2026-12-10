// The Staff page's scene: the coaches' office behind the page. The environment is a still plate
// (public/images/ui/staff-office.webp), modelled and rendered with the game's own Three.js by
// scripts/art/staff-office.html: the glass onto the practice court along the top, with the study shelf, the film
// screens, a cup and the drinks fridge standing before it and the training rack across the court; walnut under the sill
// where the cards lie; the coach's desk at the foot. Each program upgrade the save owns lights its prop: the same
// camera's render of that prop lit, cut to its box (LIT, in the plate's pixels) and laid over the plate. An upgrade not
// owned has no layer, so its prop stays as the plate shows it: there, and dark.
//
// The plate is drawn at its own size on a laptop, never scaled to the window, and centred on the page's column, so the
// props keep their places in the header's band at any width; css/staff.css lays it behind the page (its width and
// height there match SCENE_W and SCENE_H, times the phone's scale), and high contrast and forced colours hide it.
// Decoration only (aria-hidden): the cards say what is owned in words. Markup only, no DOM, so node's tests render
// it. `base` is the app's base URL.
export const SCENE_W = 2559;
export const SCENE_H = 1250;
// Where each upgrade's lit layer lies in the plate; scripts/art/staff-office.mjs prints these when it renders.
export const LIT = {
  film: { x: 1055, y: 37, w: 301, h: 206 },
  facility: { x: 1470, y: 0, w: 269, h: 219 },
  nutrition: { x: 1653, y: 0, w: 447, h: 424 },
  tutor: { x: 732, y: 0, w: 410, h: 289 },
};

const pct = (n, of) => `${Number(((n / of) * 100).toFixed(3))}%`;

// `owned` is the save's upgrades (state.upgrades); a key with no prop in the room is passed over.
export function staffSceneHtml(owned = [], base = '/') {
  const lit = Object.keys(LIT).filter(key => owned.includes(key));
  const layers = lit
    .map(key => {
      const { x, y, w, h } = LIT[key];
      const box = `left:${pct(x, SCENE_W)};top:${pct(y, SCENE_H)};width:${pct(w, SCENE_W)};height:${pct(h, SCENE_H)}`;
      return `<img class="so-lit" data-prop="${key}" src="${base}images/ui/staff-office-${key}.webp" alt="" width="${w}" height="${h}" style="${box}" loading="lazy" decoding="async">`;
    })
    .join('');
  return `<div class="so-scene" aria-hidden="true" data-lit="${lit.join(' ')}"><div class="so-room"><img class="so-plate" src="${base}images/ui/staff-office.webp" alt="" width="${SCENE_W}" height="${SCENE_H}" decoding="async">${layers}</div></div>`;
}
