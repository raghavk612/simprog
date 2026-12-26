// The backdrop another sport's pages stand on where basketball's 3D gym would be (shell.js stage): its field at night,
// seen from the stands, as markup only (no DOM). The field is drawn flat, top down, in its own units (a tenth of a
// yard, a tenth of a metre), and css/sport.css lays it back in perspective under a dark sky with the floodlights'
// glow; its colours are classes there, from theme tokens. Decoration: hidden from screen readers.
import { esc } from '../html.js';

const r = n => +n.toFixed(1);
const line = (x1, y1, x2, y2) => `<path d="M${r(x1)} ${r(y1)}L${r(x2)} ${r(y2)}"/>`;

/* ---- Football: 120 yards by 53 1/3 between the sidelines, ten units a yard ---- */
const YD = 10;
const FB = {
  long: 120 * YD,
  wide: (160 / 3) * YD,
  endZone: 10 * YD,
  hash: (53 + 1 / 3) * (YD / 3), // the high-school hashes: 53 ft 4 in from each sideline
  tick: 0.9 * YD,
  numberIn: 12 * YD, // the yard numbers' foot, from the sideline
  numberSize: 2.4 * YD,
  stripe: 5 * YD, // the mower's passes
};
const WORD_SIZE = 5 * YD; // the end zones' lettering, in the field's units
function footballField() {
  const { long, wide, endZone, hash, tick, numberIn, numberSize, stripe } = FB,
    play = long - 2 * endZone,
    stripes = Array.from({ length: play / stripe }, (_, i) =>
      i % 2 ? '' : `<rect x="${endZone + i * stripe}" y="0" width="${stripe}" height="${r(wide)}"/>`,
    ).join(''),
    yardLines = Array.from({ length: play / (5 * YD) - 1 }, (_, i) => endZone + (i + 1) * 5 * YD)
      .map(x => line(x, 0, x, wide))
      .join(''),
    ticks = Array.from({ length: play / YD - 1 }, (_, i) => endZone + (i + 1) * YD)
      .filter(x => (x - endZone) % (5 * YD))
      .map(x =>
        [
          [0, tick],
          [hash - tick / 2, hash + tick / 2],
          [wide - hash - tick / 2, wide - hash + tick / 2],
          [wide - tick, wide],
        ]
          .map(([a, b]) => line(x, a, x, b))
          .join(''),
      )
      .join(''),
    // 10 to 50 and back, under each yard line ten yards apart; the far side's read from the far sideline
    numbers = [10, 20, 30, 40, 50, 40, 30, 20, 10]
      .map((n, i) => {
        const x = endZone + (i + 1) * 10 * YD;
        return `<text x="${x}" y="${r(wide - numberIn)}">${n}</text><text x="${x}" y="${r(wide - numberIn)}" transform="rotate(180 ${x} ${r(wide / 2)})">${n}</text>`;
      })
      .join(''),
    word = (x, turn) =>
      `<text class="sf-word" x="${x}" y="${r(wide / 2)}" font-size="${WORD_SIZE}" font-style="italic" transform="rotate(${turn} ${x} ${r(wide / 2)})">KANGS</text>`;
  return `<svg class="sf-plane" viewBox="${-YD} ${-YD} ${long + 2 * YD} ${r(wide + 2 * YD)}" focusable="false">
    <rect class="sf-turf" x="${-YD}" y="${-YD}" width="${long + 2 * YD}" height="${r(wide + 2 * YD)}"/>
    <g class="sf-stripe">${stripes}</g>
    <rect class="sf-zone sf-home" x="0" y="0" width="${endZone}" height="${r(wide)}"/>
    <rect class="sf-zone sf-away" x="${long - endZone}" y="0" width="${endZone}" height="${r(wide)}"/>
    ${word(endZone / 2, -90)}${word(long - endZone / 2, 90)}
    <g class="sf-lines">${yardLines}${ticks}<rect x="0" y="0" width="${long}" height="${r(wide)}"/></g>
    <g class="sf-lines sf-goal">${line(endZone, 0, endZone, wide)}${line(long - endZone, 0, long - endZone, wide)}</g>
    <g class="sf-num" font-size="${numberSize}">${numbers}</g>
    <circle class="sf-mid" cx="${long / 2}" cy="${r(wide / 2)}" r="${3 * YD}"/>
    <text class="sf-word" x="${long / 2}" y="${r(wide / 2)}" font-size="${4 * YD}" font-style="italic">K</text>
  </svg>`;
}

/* ---- Soccer: 105 metres by 68, ten units a metre ---- */
const M = 10;
const SC = {
  long: 105 * M,
  wide: 68 * M,
  box: [16.5 * M, 40.32 * M], // the penalty area: deep, wide
  goalArea: [5.5 * M, 18.32 * M],
  spot: 11 * M,
  circle: 9.15 * M,
  corner: 1 * M,
  goal: [2 * M, 7.32 * M], // drawn behind the goal line: deep, wide
  stripes: 14,
};
function soccerPitch() {
  const { long, wide, box, goalArea, spot, circle, corner, goal, stripes } = SC,
    mid = wide / 2,
    band = long / stripes,
    mown = Array.from({ length: stripes }, (_, i) =>
      i % 2 ? '' : `<rect x="${r(i * band)}" y="0" width="${r(band)}" height="${wide}"/>`,
    ).join(''),
    area = ([deep, across]) =>
      [0, long - deep]
        .map(x => `<rect x="${x}" y="${r(mid - across / 2)}" width="${deep}" height="${across}"/>`)
        .join(''),
    // the penalty arc: the part of the circle round the spot outside the area
    half = Math.sqrt(circle ** 2 - (box[0] - spot) ** 2),
    arcs = `<path d="M${box[0]} ${r(mid - half)}A${circle} ${circle} 0 0 1 ${box[0]} ${r(mid + half)}M${long - box[0]} ${r(mid - half)}A${circle} ${circle} 0 0 0 ${long - box[0]} ${r(mid + half)}"/>`,
    corners = `<path d="M${corner} 0A${corner} ${corner} 0 0 1 0 ${corner}M${long - corner} 0A${corner} ${corner} 0 0 0 ${long} ${corner}M0 ${wide - corner}A${corner} ${corner} 0 0 1 ${corner} ${wide}M${long} ${wide - corner}A${corner} ${corner} 0 0 0 ${long - corner} ${wide}"/>`,
    goals = [-goal[0], long]
      .map(x => `<rect x="${x}" y="${r(mid - goal[1] / 2)}" width="${goal[0]}" height="${goal[1]}"/>`)
      .join(''),
    spots = [spot, long / 2, long - spot].map(x => `<circle cx="${x}" cy="${mid}" r="${0.4 * M}"/>`).join('');
  return `<svg class="sf-plane" viewBox="${-4 * M} ${-4 * M} ${long + 8 * M} ${wide + 8 * M}" focusable="false">
    <rect class="sf-turf" x="${-4 * M}" y="${-4 * M}" width="${long + 8 * M}" height="${wide + 8 * M}"/>
    <g class="sf-stripe">${mown}</g>
    <g class="sf-lines"><rect x="0" y="0" width="${long}" height="${wide}"/>${line(long / 2, 0, long / 2, wide)}<circle cx="${long / 2}" cy="${mid}" r="${circle}"/>${area(box)}${area(goalArea)}${arcs}${corners}${goals}</g>
    <g class="sf-spots">${spots}</g>
  </svg>`;
}

const FIELDS = { football: footballField, soccer: soccerPitch };
/** The backdrop for `sport`'s pages, with `cls` (the page's stage class); a sport with no field drawn gets the plain
 *  night and turf alone. */
export function sportFieldHtml(sport, cls = '') {
  const field = FIELDS[sport]?.() ?? '';
  return `<div class="sport-field ${esc(cls)}" data-sport="${esc(sport)}" aria-hidden="true"><div class="sf-ground">${field}</div></div>`;
}
