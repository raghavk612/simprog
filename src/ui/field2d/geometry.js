// The 2D field's measurements and its yards-to-pixels arithmetic. No DOM, so node's tests read it
// (tests/field2d.test.js).
//
// Which way a side attacks: the field never turns round. Home defends the left goal and attacks left to right; away
// attacks right to left. An event's yards are counted from the acting side's own goal line (the engine contract), so
// toFieldX turns them into yards from the left goal line: the same number for home, 100 minus it for away. A punt
// therefore lands where the next drive starts, and each end zone keeps its team's name all game.
// Across the field (y, 0 to 53.3) is not turned: 0 is the sideline at the top of the drawing for both sides.

/* A high-school football field in yards (NFHS rule book; rule numbers as best known, the measurements are the rules').
   hash: the hash marks cut the field into thirds, 53 ft 4 in from each sideline (Rule 1-2). tryLine: the try is snapped
   at the 3 (8-3-1). kickoffLine: the kicking side's own 40 (6-1-1). touchback: the ball comes out to the 20 (8-5).
   posts: 23 ft 4 in apart, on the end line (Rule 1-5). */
export const FOOTBALL_FIELD = Object.freeze({
  length: 100,
  endZone: 10,
  width: 53.3,
  hash: 17.78,
  tryLine: 97,
  kickoffLine: 40,
  touchback: 20,
  posts: 7.78,
});
/* A soccer pitch in the engine's units (0 to 100 both ways), drawn in the proportions of a 105 by 68 m pitch. The
   markings are in metres (IFAB Law 1) and are scaled by the drawing. */
export const SOCCER_PITCH = Object.freeze({
  length: 100,
  width: 100,
  metres: Object.freeze({ length: 105, width: 68, box: 16.5, boxWidth: 40.32, six: 5.5, sixWidth: 18.32 }),
  spot: 11,
  circle: 9.15,
  goal: 7.32,
});

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const otherSide = side => (side === 'home' ? 'away' : 'home');

/** Yards from the left goal line, for a yard line counted from `side`'s own goal. */
export const toFieldX = (side, x, length = FOOTBALL_FIELD.length) => (side === 'away' ? length - x : x);
/** The other way round (the same arithmetic: turning the field twice puts it back). */
export const fromFieldX = toFieldX;

/** The largest rectangle `aspect` wide for each unit high that fits in `box`, centred in it. */
export function fitRect(box, aspect) {
  const w = Math.min(box.w, box.h * aspect),
    h = w / aspect;
  return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
}

/**
 * Field units to pixels inside `rect`: along the field from `min` to `max`, across it from 0 to `width`.
 * @param {{x: number, y: number, w: number, h: number}} rect
 * @param {{min: number, max: number, width: number}} span
 */
export function fieldScale(rect, { min, max, width }) {
  const kx = rect.w / (max - min),
    ky = rect.h / width,
    x = v => rect.x + (v - min) * kx,
    y = v => rect.y + v * ky;
  return Object.freeze({
    rect,
    x,
    y,
    px: p => ({ x: x(p.x), y: y(p.y) }),
    yardsX: px => (px - rect.x) / kx + min,
    yardsY: px => (px - rect.y) / ky,
    len: v => v * kx,
    lenY: v => v * ky,
  });
}

const FOOTBALL_SPAN = Object.freeze({
  min: -FOOTBALL_FIELD.endZone,
  max: FOOTBALL_FIELD.length + FOOTBALL_FIELD.endZone,
  width: FOOTBALL_FIELD.width,
});
const FOOTBALL_SHAPE = (FOOTBALL_SPAN.max - FOOTBALL_SPAN.min) / FOOTBALL_FIELD.width;
// The canvas's own margins and the drive chart's height, from the canvas's width (CSS px). The chart is never shorter
// than CHART_MIN_PX, so a phone has rows for ten plays at footballDraw.js's smallest row, each with room for its mark.
const CHART_MIN_PX = 72;
const padOf = width => clamp(Math.round(width * 0.012), 6, 14);
const gapOf = width => clamp(Math.round(width * 0.008), 4, 10);
const chartOf = innerWidth => clamp(Math.round(innerWidth * 0.1), CHART_MIN_PX, 104);

/** The height a football canvas `width` px wide wants: the field at its true shape and the drive chart under it. */
export function footballHeight(width) {
  const pad = padOf(width),
    inner = Math.max(0, width - 2 * pad);
  return Math.round(2 * pad + inner / FOOTBALL_SHAPE + gapOf(width) + chartOf(inner));
}

/**
 * Where the field (end zones included) and the drive chart go in a canvas of this size. The chart is under the field
 * on the same yards, so a bar sits under the grass its play covered. A canvas too short for its width gets a smaller
 * field, centred.
 */
export function footballLayout(width, height) {
  const pad = padOf(width),
    gap = gapOf(width),
    inner = Math.max(0, width - 2 * pad),
    chartH = chartOf(inner),
    room = Math.max(0, height - 2 * pad - gap - chartH),
    fieldW = Math.min(inner, room * FOOTBALL_SHAPE),
    fieldH = fieldW / FOOTBALL_SHAPE,
    x = (width - fieldW) / 2,
    field = { x, y: pad, w: fieldW, h: fieldH },
    chart = { x, y: pad + fieldH + gap, w: fieldW, h: chartH };
  return Object.freeze({ pad, gap, field, chart, scale: fieldScale(field, FOOTBALL_SPAN) });
}

const PITCH_SHAPE = SOCCER_PITCH.metres.length / SOCCER_PITCH.metres.width;

/** The height a soccer canvas `width` px wide wants. */
export function soccerHeight(width) {
  const pad = padOf(width);
  return Math.round(2 * pad + Math.max(0, width - 2 * pad) / PITCH_SHAPE);
}

/** Where the pitch goes in a canvas of this size, and its units-to-pixels scale. */
export function soccerLayout(width, height) {
  const pad = padOf(width),
    pitch = fitRect(
      { x: pad, y: pad, w: Math.max(0, width - 2 * pad), h: Math.max(0, height - 2 * pad) },
      PITCH_SHAPE,
    );
  return Object.freeze({
    pad,
    pitch,
    scale: fieldScale(pitch, { min: 0, max: SOCCER_PITCH.length, width: SOCCER_PITCH.width }),
  });
}
