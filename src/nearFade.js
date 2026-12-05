// Player view's near fade (presentation only): another player's body passing right in front of the eye would fill the lens
// with a flat dark slab (a defender's raised arms, a shoulder, a dark jersey half a metre away), so a body that close fades
// out, by a screen-door dither (whole fragments dropped in an ordered 8x8 pattern: no transparency, so nothing has to be
// sorted and nothing is recompiled; the fade is one uniform per body). Fully drawn from NEAR_FADE.full metres between the
// eye and the nearest part of his body, gone at NEAR_FADE.gone and closer, eased over a few frames so nothing pops.
// Every other camera leaves the fade at 1, where the shader test is never true: nothing changes there.
// The Arena side: cameras.js nearFade (who is how near, each frame of Player view), classicBatch.js (the Low figures, a
// per-instance fade), broadcast.js (the contact shadow and the ambient occlusion pass follow the fade).

export const NEAR_FADE = {
  gone: 0.5, // metres from the eye to his nearest part: not drawn at all
  full: 1.0, // and fully drawn from here
  out: 30, // per second: how fast a body fades out as it comes at the lens (about 3 frames to two thirds)
  in: 10, // and back in once it has passed
};

/* How much of a body to draw (0 to 1) with its nearest part d metres from the eye. */
export function fadeFor(d, { gone = NEAR_FADE.gone, full = NEAR_FADE.full } = NEAR_FADE) {
  if (!(d > gone)) return Number.isNaN(d) ? 1 : 0;
  if (d >= full) return 1;
  const t = (d - gone) / (full - gone);
  return t * t * (3 - 2 * t);
}

/* One frame's step of the shown fade toward the wanted one (dt seconds; quicker out than back in). */
export function easeFade(cur, want, dt, { out = NEAR_FADE.out, in: back = NEAR_FADE.in } = NEAR_FADE) {
  if (!(dt > 0)) return cur;
  const k = 1 - Math.exp(-dt * (want < cur ? out : back)),
    next = cur + (want - cur) * k;
  return Math.abs(next - want) < 0.01 ? want : next;
}

/* Distance from point p to the segment a-b (plain {x, y, z} objects). */
export function segmentDistance(p, a, b) {
  const abx = b.x - a.x,
    aby = b.y - a.y,
    abz = b.z - a.z,
    len = abx * abx + aby * aby + abz * abz,
    t =
      len > 0
        ? Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / len))
        : 0,
    dx = p.x - (a.x + abx * t),
    dy = p.y - (a.y + aby * t),
    dz = p.z - (a.z + abz * t);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/* An athlete as capsules between his joints (bone names as in the GLBs), each with its radius in metres; the hands reach
   past the wrists along the forearm (HAND). */
export const BODY_CAPSULES = [
  ['pelvis', 'chest', 0.2],
  ['chest', 'neck', 0.17],
  ['neck', 'head', 0.13],
  ['head', 'head', 0.14],
  ['shoulder_L', 'shoulder_R', 0.12],
  ['shoulder_L', 'elbow_L', 0.07],
  ['elbow_L', 'wrist_L', 0.06],
  ['shoulder_R', 'elbow_R', 0.07],
  ['elbow_R', 'wrist_R', 0.06],
  ['hip_L', 'knee_L', 0.09],
  ['knee_L', 'ankle_L', 0.07],
  ['hip_R', 'knee_R', 0.09],
  ['knee_R', 'ankle_R', 0.07],
];
export const HAND = { length: 0.2, radius: 0.06 };

/* The nearest part of a body to the eye, in metres: joints maps bone name -> {x, y, z} (world). Null without joints. */
export function nearestPart(eye, joints) {
  let d = Infinity;
  for (const [a, b, r] of BODY_CAPSULES) {
    const A = joints[a],
      B = joints[b];
    if (A && B) d = Math.min(d, segmentDistance(eye, A, B) - r);
  }
  for (const s of ['L', 'R']) {
    const e = joints[`elbow_${s}`],
      w = joints[`wrist_${s}`];
    if (!e || !w) continue;
    const fx = w.x - e.x,
      fy = w.y - e.y,
      fz = w.z - e.z,
      l = Math.hypot(fx, fy, fz) || 1,
      tip = {
        x: w.x + (fx / l) * HAND.length,
        y: w.y + (fy / l) * HAND.length,
        z: w.z + (fz / l) * HAND.length,
      };
    d = Math.min(d, segmentDistance(eye, w, tip) - HAND.radius);
  }
  return Number.isFinite(d) ? Math.max(0, d) : null;
}

// GLSL: an ordered 8x8 (Bayer) threshold per pixel, and the test that drops a fragment of a faded body
export const DITHER_GLSL = `
float kNearBayer(vec2 p) {
 // an ordered 8x8 (Bayer) threshold, built from the 2x2 one at three scales: 64 levels, a fine even screen
 vec2 q = mod(floor(p), 8.0);
 float v = 0.0, s = 1.0;
 for (int k = 0; k < 3; k++) {
  vec2 b = mod(floor(q / s), 2.0);
  v += (2.0 * b.x * (1.0 - b.y) + 3.0 * b.y * (1.0 - b.x) + b.x * b.y) * pow(4.0, float(2 - k));
  s *= 2.0;
 }
 return (v + 0.5) / 64.0;
}`;
export const nearFadeTest = fade =>
  ` if (${fade} < 0.999 && kNearBayer(gl_FragCoord.xy) >= ${fade}) discard;`;

/* Puts the near fade into a material (once): the uniform kNearFade (1, drawn in full, until Player view sets it) and the
   dither test at the top of its fragment shader, after whatever it compiled before. Returns the uniform. */
export function addNearFade(material) {
  if (material.userData.kNearFade) return material.userData.kNearFade;
  const u = { value: 1 },
    before = material.onBeforeCompile,
    ownKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey')
      ? material.customProgramCacheKey
      : null,
    base = ownKey
      ? () => ownKey.call(material)
      : (
          k => () =>
            k
        )(before.toString());
  material.userData.kNearFade = u;
  material.needsUpdate = true; // a material already drawn (the ball's, from the first frame) is made again with the fade
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    shader.uniforms.kNearFade = u;
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform float kNearFade;\n${DITHER_GLSL}\nvoid main() {`)
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>\n${nearFadeTest('kNearFade')}`,
      );
  };
  material.customProgramCacheKey = () => `${base()}|near-fade`;
  return u;
}

// ---- the rest of Player view's lens: the hoop and the ball (cameras.js firstPerson) ----

/* How the view may look: at most `up` degrees above level and `down` below, at a point at least `across` metres away
   across the floor (straight up at the ring from under it, the view would spin round with every step). */
export const PITCH = { up: 20, down: 35, across: 1.2 };

/* The point to look at (plain {x, y, z}) moved within PITCH from the eye: the same heading across the floor (or `heading`,
   {x, z}, when it is straight above or below), at least PITCH.across away, its height inside the up and down limits.
   Returns look itself when it is already inside, else the moved point (written into out when given: look may be out). */
export function clampLook(
  eye,
  look,
  heading = null,
  { up = PITCH.up, down = PITCH.down, across = PITCH.across } = PITCH,
  out = null,
) {
  let hx = look.x - eye.x,
    hz = look.z - eye.z,
    h = Math.hypot(hx, hz);
  const dy = look.y - eye.y,
    tanUp = Math.tan((up * Math.PI) / 180),
    tanDown = Math.tan((down * Math.PI) / 180);
  if (h >= across && dy <= tanUp * h && dy >= -tanDown * h) return look;
  if (h < 1e-6) {
    const l = heading ? Math.hypot(heading.x, heading.z) : 0;
    [hx, hz, h] = l > 1e-6 ? [heading.x / l, heading.z / l, 1] : [1, 0, 1];
  }
  const d = Math.max(h, across),
    k = d / h,
    o = out || {};
  o.x = eye.x + hx * k;
  o.y = eye.y + Math.max(-tanDown * d, Math.min(tanUp * d, dy));
  o.z = eye.z + hz * k;
  return o;
}

/* The hoop's room (metres, from its centre at x = +-12.15, y = 3.28) for a hoop scaled {x, y} (the real one 1; the classic
   toy ball's 1.94 wide and 1.2 tall, src/arena/ball.js styleBall): above `low` (where the net ends, and a little more) the
   eye keeps `ring` from the ring's vertical axis (the ring is 18 in across, 0.248 m round, and the margin 0.2 m), and
   stays on the court side of `board`, a hand in front of the glass (its face at about 12.56, not scaled). */
export const RING_RADIUS = 0.75 * 0.3306,
  NET_DROP = 0.73; // from the ring down to `low` on the real hoop: the net (about 0.4 m) and a jumping head under it
export function hoopClear({ x = 1, y = 1 } = {}) {
  return { low: 3.28 - NET_DROP * y, ring: RING_RADIUS * x + 0.2, board: 12.35, top: 4.4, wide: 1.1 };
}
export const HOOP_CLEAR = hoopClear();

/* The eye (plain {x, y, z}) moved out of the hoop at x = side * 12.15: back from the glass, then out from under the ring
   toward the court (along the line from the ring's axis to the eye, or straight out from the baseline when it is on it).
   Returns eye itself when it is clear, else the moved point (written into out when given). */
export function clearHoop(eye, side, c = HOOP_CLEAR, out = null) {
  if (eye.y < c.low || eye.y > c.top) return eye;
  let { x, z } = eye;
  const y = eye.y;
  if (side * x > c.board && Math.abs(z) < c.wide) x = side * c.board;
  const cx = side * 12.15,
    dx = x - cx,
    dz = z - 0,
    r = Math.hypot(dx, dz);
  if (r < c.ring) {
    const [ux, uz] =
      r > 1e-6 && side * dx < 0
        ? [dx / r, dz / r]
        : r > 1e-6
          ? [-side * 0.6, Math.sign(dz) * 0.8]
          : [-side, 0];
    const l = Math.hypot(ux, uz);
    x = cx + (ux / l) * c.ring;
    z = 0 + (uz / l) * c.ring;
  }
  if (x === eye.x && z === eye.z) return eye;
  const o = out || {};
  o.x = x;
  o.y = y;
  o.z = z;
  return o;
}

/* The ball near the eye, by how near its surface is, in ball radii (metres from the eye to its centre, less its radius,
   over its radius: the real ball 0.13 m, the classic toy ball 0.28): so it fades at the same size on screen whichever ball
   is drawn. Drawn in full from BALL_FADE.full radii, gone at BALL_FADE.gone and closer. The real ball 0.6 m from the eye
   (3.6 radii from its surface) covers about a tenth of the frame (Player view's 62 degrees), so it fades from there and is
   gone at 0.3 m; a shot leaving the hands (6-8 m/s) is back in full within about three frames. */
export const BALL_FADE = { gone: 1.35, full: 3.6 };
export const ballFade = (d, radius = 0.13) => fadeFor((d - radius) / radius, BALL_FADE);
