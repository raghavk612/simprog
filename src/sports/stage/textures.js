// Canvas-painted textures for the stage. Each painter is a function of a 2D context and nothing else, so node's tests
// run it on a recording context; here a painter becomes a Three.js texture, or none where there is no canvas (node).
import * as THREE from 'three';

export const DISPLAY_FONT = '"Barlow Condensed", "Arial Narrow", Impact, sans-serif';

/** A canvas of `width` x `height`, or null without a page (node). */
export function makeCanvas(width, height) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/**
 * A colour texture painted by `paint(ctx, width, height)`. `repaint()` on the result paints it again (a webfont or a
 * picture that has loaded since). null without a page.
 */
export function paintedTexture(width, height, paint, { anisotropy = 8 } = {}) {
  const canvas = makeCanvas(width, height);
  if (!canvas) return null;
  const ctx = canvas.getContext('2d');
  paint(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.repaint = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    paint(ctx, width, height);
    texture.needsUpdate = true;
  };
  return texture;
}

/** A picture from the app's own files, or null if it does not come (or without a page). Never rejects. */
export function loadPicture(url) {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise(done => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = url;
  });
}

/** Resolves once the display face is in (or at once where there are no webfonts), so text is painted in it. */
export function displayFontReady() {
  const fonts = typeof document === 'undefined' ? null : document.fonts;
  if (!fonts?.load) return Promise.resolve();
  return Promise.all([
    fonts.load(`italic 800 64px ${DISPLAY_FONT}`),
    fonts.load(`800 64px ${DISPLAY_FONT}`),
  ]).then(
    () => {},
    () => {},
  );
}

// A small repeatable random stream, so a texture's grain is the same on every visit.
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Turf grain over the whole canvas: short light and dark flecks, so the grass is not a flat fill up close. */
export function paintGrain(ctx, width, height, { count = 9000, seed = 7 } = {}) {
  const rnd = seeded(seed);
  for (let i = 0; i < count; i++) {
    const light = rnd() > 0.5;
    ctx.fillStyle = light ? 'rgba(190,255,170,0.05)' : 'rgba(0,20,0,0.07)';
    ctx.fillRect(rnd() * width, rnd() * height, 1 + rnd() * 2.5, 1 + rnd() * 5);
  }
}

/** A soft round glow, white at the middle to clear at the rim: a floodlight's bloom, a spotlight's pool. */
export function paintGlow(ctx, width, height, color = '255,255,255') {
  const g = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width / 2);
  g.addColorStop(0, `rgba(${color},1)`);
  g.addColorStop(0.18, `rgba(${color},0.55)`);
  g.addColorStop(0.5, `rgba(${color},0.12)`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
}

/** A jersey number, centred, in `ink` with an outline in `edge`, on a clear ground. */
export function paintNumber(ctx, width, height, number, ink, edge) {
  ctx.clearRect(0, 0, width, height);
  ctx.font = `800 ${Math.round(height * 0.92)}px ${DISPLAY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = height * 0.09;
  ctx.strokeStyle = edge;
  ctx.strokeText(String(number), width / 2, height * 0.54);
  ctx.fillStyle = ink;
  ctx.fillText(String(number), width / 2, height * 0.54);
}
