// The stage's goal with a ball in it: the shot that crosses the line carries on into the net (../goalNet.js), and the
// net's sheets (./pitch.js) are pushed out where the ball hits them and swing back. No Three.js of its own: it reads a
// play's segment and moves a mesh's corners, so node's tests check both.
import { netBall, GOAL, NETS } from '../goalNet.js';

// the cast turns a ball this many radians for each `u`, in the air and on the ground (../../stage/cast.js)
const TURN_PER_U = { air: 22, ground: 30 };
const REACH_M = 0.55; // how far round the ball a dent spreads, and how much further for each metre of depth
const REACH_PER_M = 0.8;
const HEM_M = 0.3; // a sheet is tied along its edges: the dent fades out over this much before them
const FLAT = 1e-4;

/** How fast the ball is going as a thrown or kicked segment ({ from, to, t0, t1, apex }) ends, in m/s. */
export function speedAtEnd(seg) {
  const time = seg.t1 - seg.t0,
    v = seg.to.map((c, i) => (c - seg.from[i]) / time);
  return [v[0], v[1] - ((seg.apex ?? 0) * 4) / time, v[2]];
}

/**
 * The ball after `shot`, a segment that ends on the goal line at the +x end (`lineX`): where it is `since` seconds
 * later, as the cast reads a ball (track.js sampleBall), and the nets' dents then.
 * @returns {{ settledAt: number, ball: (since: number) => object, dents: (since: number) => object }}
 */
export function nettedShot(shot, lineX) {
  const flight = netBall({ at: [shot.to[0] - lineX, shot.to[1], shot.to[2]], v: speedAtEnd(shot) });
  return {
    settledAt: flight.settledAt,
    ball(since) {
      const s = flight.sample(since);
      return {
        at: [lineX + s.at[0], s.at[1], s.at[2]],
        dir: s.dir,
        air: s.air,
        u: s.turn / (s.air ? TURN_PER_U.air : TURN_PER_U.ground), // so it turns as far as it has rolled
      };
    },
    dents: since => flight.sample(since).dents,
  };
}

// Each sheet as ./pitch.js hangs it: a plane's own x and y as the net's two axes (a dent's `at`), and which way of
// the plane's z is out of the goal.
const SHEETS = {
  back: { out: -1, at: (x, y) => [y + GOAL.high / 2, x] },
  left: { out: -1, at: (x, y) => [x + GOAL.deep / 2, y + GOAL.high / 2] },
  right: { out: 1, at: (x, y) => [x + GOAL.deep / 2, y + GOAL.high / 2] },
  roof: { out: 1, at: (x, y) => [x + GOAL.deep / 2, -y] },
};
const hem = (v, half) => Math.min(1, Math.max(0, (half - Math.abs(v)) / HEM_M));

/** Pushes one sheet (a plane mesh named in `mesh.userData.net`) out by `dent` ({ depth, at }); flat when there is none. */
export function dentSheet(mesh, dent) {
  const sheet = SHEETS[mesh.userData.net],
    depth = dent?.depth ?? 0,
    flat = Math.abs(depth) < FLAT;
  if (!sheet || (flat && !mesh.userData.dented)) return;
  const spots = mesh.geometry.attributes.position,
    { width, height } = mesh.geometry.parameters,
    reach = REACH_M + Math.abs(depth) * REACH_PER_M;
  for (let i = 0; i < spots.count; i++) {
    const x = spots.getX(i),
      y = spots.getY(i),
      [a, b] = sheet.at(x, y),
      far = flat ? 0 : Math.hypot(a - dent.at[0], b - dent.at[1]) / reach;
    spots.setZ(
      i,
      flat ? 0 : sheet.out * depth * Math.exp(-far * far) * hem(x, width / 2) * hem(y, height / 2) + 0,
    );
  }
  spots.needsUpdate = true;
  mesh.userData.dented = !flat;
}

/** Every sheet of a goal (./pitch.js's group) as `dents` has them (goalNet.js sample(t).dents; null: all flat). */
export function dentGoal(goal, dents) {
  for (const mesh of goal.children)
    if (NETS.includes(mesh.userData.net)) dentSheet(mesh, dents?.[mesh.userData.net] ?? null);
}
