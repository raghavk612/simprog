// The Locker room's scene: the room behind the page. The environment is a still plate (public/images/ui/locker-room.webp),
// modelled and rendered with the game's own Three.js by scripts/art/locker-room.html: lockers down both walls and across
// the back, the trophy case, two benches with a towel, purple light over the lockers, the hardwood floor, and the team's
// rug with the Kangs mark (images/kangs-logo.png) printed on it in perspective. Over the plate, one SVG in the plate's
// own coordinates hangs the same mark on the back wall, between the purple bars.
//
// The plate is drawn at its own size, never scaled to the window: the page over it (the header, the mood board, the
// cards) is a column of fixed size in the middle, so the room keeps its place beside it at any width. Its middle
// FRAME_W × FRAME_H, at FRAME_X across and at the top, is the view the page was laid out against (the trophy case left
// of the cards, the mark over the board, the rug under the cards' right end); the rest is more of the same room for
// wider and taller windows. Markup only, no DOM, so node's tests render it; css/lockers.css lays it behind the page
// (its width and height there match SCENE_W and SCENE_H), and high contrast and forced colours hide it. `base` is the
// app's base URL. `plate` is the picture's name in images/ui: basketball's by default, or another sport's own render
// of the same room with its ball in the trophy case (its registry entry's art.lockerRoom), since the case shows on a
// wide window.
export const SCENE_W = 2559;
export const SCENE_H = 1250;
export const FRAME_W = 1671;
export const FRAME_H = 867;
export const FRAME_X = (SCENE_W - FRAME_W) / 2;

export function lockerSceneHtml(base = '/', plate = 'locker-room') {
  const logo = `${base}images/kangs-logo.png`;
  return `<div class="lr-scene" aria-hidden="true"><div class="lr-room"><img class="lr-plate" src="${base}images/ui/${plate}.webp" alt="" width="${SCENE_W}" height="${SCENE_H}" decoding="async"><svg class="lr-marks" viewBox="0 0 ${SCENE_W} ${SCENE_H}" focusable="false">
  <defs>
    <filter id="lrs-halo" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur in="SourceAlpha" stdDeviation="5" result="b"/><feFlood flood-color="#c9a8ff" flood-opacity=".35"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <image href="${logo}" x="${FRAME_X + 924}" y="40" width="182" height="136" filter="url(#lrs-halo)"/>
</svg></div></div>`;
}
