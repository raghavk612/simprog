// The pitch's markings, drawn once for every picture of it (the eleven before the kick-off, the results' shot map, the
// Roster's formation board): in the laws' metres (rules.js RULES.pitch, 105 by 68), attacking left to right, as SVG
// elements for an <svg> or a <g> whose viewBox leaves room around the pitch for the lines' width (PITCH_VIEW). Each
// picture styles them with its own CSS. No DOM, and outside ui/: the shared formation board reads it through the
// registry (screens.js `pitch`), so a basketball session never loads it (tests/sportChunks.test.js).
import { RULES } from './rules.js';

const { length: L, width: W, box, boxWidth, goal, spot } = RULES.pitch;
const GOAL_AREA = { depth: 5.5, width: 18.32 }; // the laws' goal area, in metres
const CIRCLE_R = 9.15; // the centre circle's radius, in metres
const GOAL_DEPTH = 1.6; // how far behind its line a goal is drawn
const SPOT_R = 0.6;
const m = v => +v.toFixed(2);

/** A viewBox of the whole pitch with half a metre around it, so the touchlines and goal lines are drawn whole. */
export const PITCH_VIEW = `-0.5 -0.5 ${L + 1} ${W + 1}`;

// An area at each end (the penalty area, the goal area): `depth` from the goal line, `width` across, centred.
const areas = (depth, width) =>
  [0, L - depth]
    .map(x => `<rect x="${m(x)}" y="${m((W - width) / 2)}" width="${depth}" height="${width}"/>`)
    .join('');

/** The touchlines and goal lines, the halfway line and the centre circle, both penalty areas and goal areas. `goals`
    adds the two goals behind the goal lines; `spots` (a class name) the penalty marks and the centre spot. */
export function pitchMarks({ goals = false, spots = '' } = {}) {
  return [
    `<rect x="0" y="0" width="${L}" height="${W}"/>`,
    `<line x1="${L / 2}" y1="0" x2="${L / 2}" y2="${W}"/>`,
    `<circle cx="${L / 2}" cy="${W / 2}" r="${CIRCLE_R}"/>`,
    areas(box, boxWidth),
    areas(GOAL_AREA.depth, GOAL_AREA.width),
    goals
      ? [-GOAL_DEPTH, L]
          .map(x => `<rect x="${x}" y="${m((W - goal) / 2)}" width="${GOAL_DEPTH}" height="${goal}"/>`)
          .join('')
      : '',
    spots
      ? [spot, L / 2, L - spot]
          .map(x => `<circle class="${spots}" cx="${x}" cy="${W / 2}" r="${SPOT_R}"/>`)
          .join('')
      : '',
  ].join('');
}
