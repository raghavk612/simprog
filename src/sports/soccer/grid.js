// The pitch as attacks see it: 12 zones long by 8 wide, in the attacking team's own frame (x: 0 its own goal line,
// 100 the opponent's; y: 0 its left touchline, 100 its right), and the move model for two average teams: where the
// ball is likely to go next from a zone and how often it gets there. The expected-threat grid (xt.js) is this
// model's own value function, and the engine plays attacks with the same numbers, moved by the teams and tactics.
export const GRID = { cols: 12, rows: 8 };
const COL = 100 / GRID.cols,
  ROW = 100 / GRID.rows;
/* A zone is 8.75 m long and 8.5 m wide (rules.js pitch): a zone across counts as this much of a zone along. */
const ACROSS = 68 / GRID.rows / (105 / GRID.cols);

export const colOf = zone => Math.floor(zone / GRID.rows);
export const rowOf = zone => zone % GRID.rows;
export const zoneOf = (col, row) => col * GRID.rows + row;
export const zoneAt = (x, y) =>
  zoneOf(
    Math.max(0, Math.min(GRID.cols - 1, Math.floor(x / COL))),
    Math.max(0, Math.min(GRID.rows - 1, Math.floor(y / ROW))),
  );
export const centerOf = zone => ({ x: (colOf(zone) + 0.5) * COL, y: (rowOf(zone) + 0.5) * ROW });
export const ZONES = GRID.cols * GRID.rows;

/* The three lanes an attack goes down: the outer quarter of the pitch on each side, and the half between. */
export const LANES = ['left', 'center', 'right'];
export const LANE_EDGE = 25;
export const laneOf = y => (y < LANE_EDGE ? 'left' : y > 100 - LANE_EDGE ? 'right' : 'center');
/** The same zone seen by the other team. */
export const mirror = zone => zoneOf(GRID.cols - 1 - colOf(zone), GRID.rows - 1 - rowOf(zone));

/* The move model. Where the ball goes next: a bell around `forward` zones up the pitch (`cols` wide) and the same
   row (`rows` wide), no more than `back` zones back or `ahead` forward. How often it arrives: `base`, less
   `perZone` for every zone it travels, less up to `crowd` the nearer the opponent's goal it lands (by the cube of
   the way there: the last third is where the defenders are). When a player shoots: `perXg` × the zone's chance
   of scoring − `from`, at most `most`, so hardly ever from 30 metres and nearly always from six. */
export const MOVE = {
  forward: 1.2,
  cols: 1.3,
  rows: 1.8,
  back: 1,
  ahead: 4,
  success: { base: 0.96, perZone: 0.05, crowd: 0.35, power: 3, least: 0.12, most: 0.97 },
  shoot: { perXg: 10, from: 0.045, most: 0.9 },
};

/** The relative likelihood of a move from one zone to another; `forward` shifts how far up the pitch it looks. */
export function moveWeight(from, to, forward = 0) {
  const dc = colOf(to) - colOf(from),
    dr = rowOf(to) - rowOf(from);
  if (from === to || dc < -MOVE.back || dc > MOVE.ahead) return 0;
  const off = dc - MOVE.forward - forward;
  return Math.exp(-(off * off) / (2 * MOVE.cols * MOVE.cols) - (dr * dr) / (2 * MOVE.rows * MOVE.rows));
}
/* How far a move travels, and how often it arrives between two average teams. Both depend on the two zones alone and
   a match asks about a thousand times, so they are worked out once for every pair of zones (`byZones`: 96 × 96
   numbers each) and read from there. */
const lengthOf = (from, to) => Math.hypot(colOf(to) - colOf(from), (rowOf(to) - rowOf(from)) * ACROSS);
function successOf(from, to) {
  const s = MOVE.success,
    p = s.base - s.perZone * lengthOf(from, to) - s.crowd * (colOf(to) / (GRID.cols - 1)) ** s.power;
  return Math.max(s.least, Math.min(s.most, p));
}
const byZones = worth =>
  Array.from({ length: ZONES }, (_, from) => Array.from({ length: ZONES }, (_, to) => worth(from, to)));
const LENGTHS = byZones(lengthOf),
  SUCCESS = byZones(successOf);
/** How far a move travels, in zones. */
export const moveLength = (from, to) => LENGTHS[from]?.[to] ?? lengthOf(from, to);
/** The chance a move between two average teams arrives. */
export const moveSuccess = (from, to) => SUCCESS[from]?.[to] ?? successOf(from, to);
/** The chance a player with the ball where a shot is worth `chance` takes it on. */
export const shootShare = chance =>
  Math.max(0, Math.min(MOVE.shoot.most, MOVE.shoot.perXg * chance - MOVE.shoot.from));
