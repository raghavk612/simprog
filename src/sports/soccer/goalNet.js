// A ball in a soccer goal: what it does once it has crossed the line (src/sports/physics/bounce.js does the sum). It
// keeps its speed into the net, the net gives where it is hit and pushes it back, it drops, bounces and rolls on the
// grass inside the goal, and lies still. It comes off a post or the bar if it meets one on the way.
//
// The goal's own frame, in metres: [depth, height, across]. depth 0 is the goal line and grows into the goal (to
// GOAL.deep at the back net); across 0 is the middle of the goal. Whoever draws it turns that to its own picture: the
// 3D stage (soccer/stage) and the match's pitch seen from above (src/ui/field2d/soccerNet.js).
import { simulateBall } from '../physics/bounce.js';
import { RULES } from './rules.js';

/** The goal in metres: the laws' mouth, and a net 2 m deep. `post` is the frame's radius. */
export const GOAL = Object.freeze({ wide: RULES.pitch.goal, high: 2.44, deep: 2, post: 0.065 });
export const BALL_RADIUS = 0.11;
/** The nets' names, as sample(t).dents has them. Each dent's `at` is on the net's own axes: the back's
    [height, across], a side's [depth, height], the roof's [depth, across]. */
export const NETS = Object.freeze(['back', 'left', 'right', 'roof']);

const behindLine = p => p[0] > 0;
function netsOf({ wide, high, deep }) {
  return [
    { id: 'back', axis: 0, at: deep, way: 1 },
    { id: 'left', axis: 2, at: -wide / 2, way: -1, within: behindLine },
    { id: 'right', axis: 2, at: wide / 2, way: 1, within: behindLine },
    { id: 'roof', axis: 1, at: high, way: 1, within: behindLine },
  ];
}
function frameOf({ wide, high, post }) {
  return [
    { axis: 1, at: [0, -wide / 2], radius: post, from: 0, to: high },
    { axis: 1, at: [0, wide / 2], radius: post, from: 0, to: high },
    { axis: 2, at: [0, high], radius: post, from: -wide / 2, to: wide / 2 },
  ];
}

/**
 * The ball from the moment it is at `at` ([depth, height, across]) moving at `v` (m/s, the same axes).
 * @returns {{ duration: number, settledAt: number, sample: (t: number) => object }} bounce.js's flight
 */
export function netBall({ at, v, goal = GOAL, radius = BALL_RADIUS }) {
  return simulateBall({ at, v, radius, nets: netsOf(goal), bars: frameOf(goal) });
}

/** A whole number or a few of them as a share from 0 to 1: the same numbers give the same share (no chance). */
export function shareOf(...numbers) {
  let h = 2166136261;
  for (const n of numbers) {
    h ^= Math.round(Number.isFinite(n) ? n * 1000 : 0);
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
  }
  return ((h >>> 0) % 10007) / 10007;
}
