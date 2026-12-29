// A ball that has been let go: it falls, bounces on the grass with less each time, rolls to a stop, pushes into any
// net it meets (the net gives, slows it and pushes it back out, then swings to rest) and comes off any post or bar.
// No Three.js, no DOM and no chance: the same start gives the same flight every time, so node's tests read it and a
// picture of it never changes between runs. Metres and seconds; y is up; the grass is y = 0.
//
//   simulateBall({ at, v, radius, nets, bars })  ->  { duration, settledAt, sample(t) }
//
//   nets  [{ id, axis, at, way, within? }]  a sheet of netting across `axis` (0 x, 1 y, 2 z) at coordinate `at`. It
//         stops a ball moving `way` (+1 or -1) along that axis. `within(p)` says where the sheet is (everywhere when
//         left out).
//   bars  [{ axis, at: [a, b], radius, from, to }]  a post or a bar: a rod along `axis` from `from` to `to`, standing
//         at `a`, `b` on the other two axes (in x, y, z order). The ball comes off it.
//
// sample(t) gives the ball `t` seconds after it was let go: { at: [x, y, z], dir: [x, y, z] (the way it last moved),
// speed, air (off the grass), turn (radians it has rolled or spun), dents: { [net id]: { depth, at: [a, b] } } }.
// A dent is how far the net is pushed out (metres, a little less than nothing as it swings back) and where, on the
// net's own two axes.

const GRAVITY = 9.81;
const STEP_S = 1 / 480; // the sum's own step: a net is stiff, so it is small
const KEEP_EVERY = 4; // one moment in four is kept: 120 a second
const MAX_S = 6;
/* The grass: `bounce` of its speed comes back up off it and `grip` of its speed along the ground is kept each time;
   slower than `rest` m/s into it, it stays down and rolls, losing `roll` m/s every second. */
export const GRASS = Object.freeze({ bounce: 0.6, grip: 0.8, rest: 0.55, roll: 2.4 });
/* Netting. On the way in it is a spring: `stiff` is its pull per metre pushed in (per kg of ball, so 1/s²), `damp`
   what it takes off the ball's speed (1/s) and `drag` how it holds the ball sliding along it (1/s): a ball at 18 m/s
   pushes it in about 0.3 m. A net is slack, so it does not throw the ball back: once it has stopped the ball it lets
   go of it with `giveBack` of the speed it came in at and `slide` of its speed along the net, and the ball drops by
   the net rather than flying back onto the pitch. Let go, the net keeps `fling` of its own speed and swings back `swing` times a second (radians), dying
   away by `calm` (the share of critical damping). */
export const NETTING = Object.freeze({
  stiff: 800,
  damp: 30,
  drag: 5,
  giveBack: 0.05,
  slide: 0.35,
  fling: 0.3,
  swing: 15,
  calm: 0.22,
});
const BAR_BOUNCE = 0.6;
const STILL = { speed: 0.04, dent: 0.004, dentSpeed: 0.03, forS: 0.12 }; // still for `forS` seconds is at rest
const TURNING = 0.2; // m/s: slower than this the ball keeps the way it was going

const OTHERS = [
  [1, 2],
  [0, 2],
  [0, 1],
];
const finite = v => typeof v === 'number' && Number.isFinite(v);
const lerp = (a, b, k) => a + (b - a) * k;

const APART = Object.freeze({ pen: 0, entry: 0, let: false });
// One net and the ball at `p` moving at `v`, after `touch` (how they stood a step ago: how far in the ball was, the
// speed it came in at and whether the net has let go of it). Adds the net's push to `a`, turns `v` round as the net
// lets go, and returns how they stand now.
function touchOf(net, touch, p, v, a, radius) {
  const pen = p[net.axis] * net.way - (net.at * net.way - radius);
  if (pen <= 0 || (net.within && !net.within(p))) return APART;
  const into = v[net.axis] * net.way,
    again = touch.let && into > 0, // let go, and pushed back into it: the net takes it up again
    entry = touch.pen > 0 && !again ? touch.entry : Math.max(0, into);
  if (touch.let && !again) return { pen, entry, let: true };
  if (into <= 0) {
    v[net.axis] = -entry * NETTING.giveBack * net.way;
    for (const k of OTHERS[net.axis]) v[k] *= NETTING.slide;
    return { pen, entry, let: true };
  }
  a[net.axis] -= (NETTING.stiff * pen + NETTING.damp * into) * net.way;
  for (const k of OTHERS[net.axis]) a[k] -= NETTING.drag * v[k];
  return { pen, entry, let: false };
}

// The ball comes off a rod it has run into.
function offBar(bar, p, v, radius) {
  if (p[bar.axis] < bar.from - radius || p[bar.axis] > bar.to + radius) return;
  const [i, j] = OTHERS[bar.axis],
    di = p[i] - bar.at[0],
    dj = p[j] - bar.at[1],
    gap = Math.hypot(di, dj),
    reach = radius + bar.radius;
  if (gap >= reach || gap === 0) return;
  const ni = di / gap,
    nj = dj / gap,
    into = v[i] * ni + v[j] * nj;
  p[i] = bar.at[0] + ni * reach;
  p[j] = bar.at[1] + nj * reach;
  if (into >= 0) return;
  v[i] -= (1 + BAR_BOUNCE) * into * ni;
  v[j] -= (1 + BAR_BOUNCE) * into * nj;
}

// The grass under the ball: a bounce, or down for good and rolling. Returns whether it is on the ground.
function onGrass(p, v, radius, dt) {
  if (p[1] > radius) return false;
  p[1] = radius;
  if (v[1] < -GRASS.rest) {
    v[1] *= -GRASS.bounce;
    v[0] *= GRASS.grip;
    v[2] *= GRASS.grip;
    return false;
  }
  if (v[1] > 0) return false; // on its way up off the ground
  v[1] = 0;
  const speed = Math.hypot(v[0], v[2]),
    kept = speed > 0 ? Math.max(0, speed - GRASS.roll * dt) / speed : 0;
  v[0] *= kept;
  v[2] *= kept;
  return true;
}

// A net's dent this step: the ball's own push while the net holds it, then the net swinging back on its own (never
// through a ball still lying against it).
function dentAfter(dent, net, touch, p, dt) {
  const [i, j] = OTHERS[net.axis];
  if (touch.pen > 0 && !touch.let)
    return { depth: touch.pen, speed: (touch.pen - dent.depth) / dt, at: [p[i], p[j]], held: true };
  const was = dent.held ? dent.speed * NETTING.fling : dent.speed,
    speed = was + (-(NETTING.swing ** 2) * dent.depth - 2 * NETTING.calm * NETTING.swing * was) * dt,
    depth = dent.depth + speed * dt;
  if (touch.pen > depth) return { depth: touch.pen, speed: 0, at: [p[i], p[j]], held: false };
  return { depth, speed, at: dent.at, held: false };
}

function checked({ at, v, radius }) {
  if (![at, v].every(a => Array.isArray(a) && a.length === 3 && a.every(finite)) || !(radius > 0))
    throw new TypeError('simulateBall: at and v are [x, y, z] in numbers, and radius is more than nothing');
}

/**
 * The ball's whole flight from `at` at speed `v` until it lies still and the nets hang still.
 * @param {{ at: number[], v: number[], radius?: number, nets?: object[], bars?: object[] }} start
 */
export function simulateBall({ at, v: v0, radius = 0.11, nets = [], bars = [] }) {
  checked({ at, v: v0, radius });
  const p = [at[0], Math.max(radius, at[1]), at[2]],
    v = [...v0],
    kept = [];
  let dents = nets.map(() => ({ depth: 0, speed: 0, at: [0, 0], held: false })),
    dir = Math.hypot(...v) > TURNING ? [...v] : [1, 0, 0],
    touches = nets.map(() => APART),
    turn = 0,
    settledAt = null;
  const keep = (t, air) =>
    kept.push({
      t,
      at: [...p],
      dir,
      speed: Math.hypot(...v),
      air,
      turn,
      dents: dents.map(d => ({ depth: d.depth, at: d.at })),
    });
  keep(0, p[1] > radius + 1e-6);
  const steps = Math.round(MAX_S / STEP_S);
  for (let n = 1; n <= steps; n++) {
    const a = [0, -GRAVITY, 0];
    touches = nets.map((net, i) => touchOf(net, touches[i], p, v, a, radius));
    for (let k = 0; k < 3; k++) {
      v[k] += a[k] * STEP_S;
      p[k] += v[k] * STEP_S;
    }
    for (const bar of bars) offBar(bar, p, v, radius);
    const down = onGrass(p, v, radius, STEP_S),
      speed = Math.hypot(...v);
    dents = dents.map((d, i) => dentAfter(d, nets[i], touches[i], p, STEP_S));
    if (speed > TURNING) dir = [...v];
    turn += (speed * STEP_S) / radius;
    const t = n * STEP_S,
      lying = down && speed < STILL.speed,
      // a ball lying against a net holds it out a little: that net is still too
      hanging = dents.every(
        (d, i) =>
          (touches[i].pen > 0 || Math.abs(d.depth) < STILL.dent) && Math.abs(d.speed) < STILL.dentSpeed,
      );
    if (lying && settledAt === null) settledAt = t;
    if (!lying) settledAt = null;
    const done = lying && hanging && t - settledAt >= STILL.forS;
    if (n % KEEP_EVERY === 0 || done) keep(t, !down);
    if (done) break;
  }
  const last = kept.at(-1),
    dentsOf = (from, to = from, k = 0) =>
      Object.fromEntries(
        nets.map((net, i) => [
          net.id,
          { depth: lerp(from.dents[i].depth, to.dents[i].depth, k), at: from.dents[i].at },
        ]),
      );
  /** The ball `t` seconds after it was let go; after the end, as it lies. */
  function sample(t) {
    if (!(t > 0)) return { ...kept[0], dents: dentsOf(kept[0]) };
    if (t >= last.t) return { ...last, dents: dentsOf(last) };
    let lo = 0,
      hi = kept.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (kept[mid].t <= t) lo = mid;
      else hi = mid;
    }
    const from = kept[lo],
      to = kept[hi],
      k = (t - from.t) / (to.t - from.t);
    return {
      t,
      at: from.at.map((c, i) => lerp(c, to.at[i], k)),
      dir: from.dir,
      speed: lerp(from.speed, to.speed, k),
      air: from.air,
      turn: lerp(from.turn, to.turn, k),
      dents: dentsOf(from, to, k),
    };
  }
  return Object.freeze({ duration: last.t, settledAt: settledAt ?? last.t, sample });
}
