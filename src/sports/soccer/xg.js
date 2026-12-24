// Expected goals: the chance an average shot from a place goes in, a logistic model on the distance to the goal,
// the angle the goal fills from there and the body part. The method is the public one (the soccer_xg project,
// Apache-2.0, fits the same three features); the coefficients are this engine's own, set so that a shot with the
// foot from the penalty mark in open play scores about 18%, one from six metres 45% and one from 25 metres under 3%.
import { RULES } from './rules.js';

export const XG = { intercept: -1.56, distance: -0.102, angle: 1.8, header: -0.9, penalty: 0.76 };
const { length, width, goal } = RULES.pitch;

/** A shot from (x, y) in the attacking team's frame: metres to the middle of the goal, and the angle (radians)
    between the two posts as the shooter sees them. */
export function shotGeometry(x, y) {
  const dx = ((100 - x) / 100) * length,
    dy = ((y - 50) / 100) * width;
  return {
    distance: Math.hypot(dx, dy),
    angle: Math.atan2(goal * dx, dx * dx + dy * dy - (goal / 2) ** 2),
  };
}
export function xg(x, y, header = false) {
  const { distance, angle } = shotGeometry(x, y),
    z = XG.intercept + XG.distance * distance + XG.angle * angle + (header ? XG.header : 0);
  return 1 / (1 + Math.exp(-z));
}
