// The Staff page's scene: the coaches' office behind the page. The environment is a still plate
// (public/images/ui/staff-office.webp), modelled and rendered with the game's own Three.js by
// scripts/art/staff-office.html: the glass onto the practice court along the top, with the study shelf, the film
// screens, the drinks fridge and a cup standing before it and the training rig under its sign across the court (the
// page head's button can lie over the fridge or the rig, by its label and the window's width, so css/staff.css stands
// it on an opaque plate); walnut under the sill
// where the cards lie; the coach's desk at the foot. Each program upgrade the save owns lights its prop: the same
// camera's render of that prop lit, cut to its box (LIT, in the plate's pixels) and laid over the plate. An upgrade not
// owned has no layer, so its prop stays as the plate shows it: there, and dark (the film screens on standby).
// render() (shell.js) draws the page again after every Hire and Buy, so the layers load eagerly: a lazy picture waits
// for a pass of the viewport's observer before it paints, and an owned prop would blink off for a frame.
//
// The plate is drawn at its own size on a laptop, never scaled to the window, and centred on the page's column, so the
// props keep their places in the header's band at any width; css/staff.css lays it behind the page (its width and
// height there, --so-w and --so-h, are SCENE_W and SCENE_H, times the phone's scale), and high contrast and forced
// colours hide it. SCENE_W and SCENE_H are the plate's size for everything: scripts/art/staff-office.mjs renders at
// them, and tests/staffScene.test.js holds the sheet and the art page's defaults to them.
// Decoration only (aria-hidden): the cards say what is owned in words. Markup only, no DOM, so node's tests render
// it. `base` is the app's base URL.
export const SCENE_W = 2559;
export const SCENE_H = 1250;
// Where each upgrade's lit layer lies in the plate; scripts/art/staff-office.mjs prints these when it renders.
export const LIT = {
  film: { x: 1059, y: 38, w: 295, h: 202 },
  facility: { x: 1237, y: 0, w: 392, h: 236 },
  nutrition: { x: 1431, y: 0, w: 407, h: 419 },
  tutor: { x: 732, y: 0, w: 391, h: 289 },
};

const pct = (n, of) => `${Number(((n / of) * 100).toFixed(3))}%`;

// `owned` is the save's upgrades (state.upgrades); a key with no prop in the room is passed over.
export function staffSceneHtml(owned = [], base = '/') {
  const lit = Object.keys(LIT).filter(key => owned.includes(key));
  const layers = lit
    .map(key => {
      const { x, y, w, h } = LIT[key];
      const box = `left:${pct(x, SCENE_W)};top:${pct(y, SCENE_H)};width:${pct(w, SCENE_W)};height:${pct(h, SCENE_H)}`;
      return `<img class="so-lit" data-prop="${key}" src="${base}images/ui/staff-office-${key}.webp" alt="" width="${w}" height="${h}" style="${box}" loading="eager" decoding="async">`;
    })
    .join('');
  return `<div class="so-scene" aria-hidden="true" data-lit="${lit.join(' ')}"><div class="so-room"><img class="so-plate" src="${base}images/ui/staff-office.webp" alt="" width="${SCENE_W}" height="${SCENE_H}" decoding="async">${layers}</div></div>`;
}
