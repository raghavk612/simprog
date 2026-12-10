/* Pure helpers for the title screen (no DOM, no Three): which game the scoreboard previews, and the title/fly-in camera shots. */
import { teamFor } from './engine.js';

/** The title menu's way forward. With a save, Continue is the purple plate; once New season has opened the start form,
 *  its "Take over the Kangs" is the one purple button and Continue turns secondary. Without a save there is no
 *  Continue: New season leads (src/ui/views/title.js titlePlates lays the whole menu out). */
export function titleMenu(hasSave, formOpen) {
  return { continue: hasSave ? (formOpen ? 'secondary' : 'primary') : null };
}
/** The game the title screen is about: the save's next game (or last, once finished), else the chosen difficulty's first game at 0-0. */
export function titleMatchup(state, data, difficulty = 'standard') {
  if (state?.schedule?.length) {
    const games = state.schedule.length,
      over = !!state.finished,
      game = over ? games : Math.min(games, (state.week || 0) + 1),
      row = state.schedule[game - 1];
    return {
      opponent: (over ? state.results?.at(-1)?.opponent : null) ?? row?.opponent ?? null,
      game,
      games,
      wins: state.wins || 0,
      losses: state.losses || 0,
      date: row?.date ?? null,
      continuing: true,
    };
  }
  const list = teamFor(data, difficulty)?.games || [];
  return {
    opponent: list[0]?.opponent ?? null,
    game: 1,
    games: list.length,
    wins: 0,
    losses: 0,
    date: list[0]?.date ?? null,
    continuing: false,
  };
}

export const SWEEP = 60;
export const HERO = { x: -4.2, z: 2.6 };
export const END = { position: [0, 7.5, 15.5], target: [0, 1, 0] };

/** The title jib: it stands on the near sideline a little to the hero's right (azimuth `az` +- `swing` degrees about
 *  +z, seen from its pivot) and trucks two thirds of a metre either way, `dist` from the pivot, `y` +- `bob` up: highest at the two
 *  ends of its travel, over the heads of the fans in the rows in front of it. The pivot is on the far wall, in the
 *  scoreboard's plane, left of the board: so the board holds its place in the frame while the camera moves, and only
 *  the court slides under it. */
export const JIB = { az: 8.5, swing: 1.5, dist: 25.3, y: 4.1, bob: 0.3, target: [-8.3, 2.75, -11] };

/** Slow broadcast-jib drift along the near sideline, periodic every SWEEP seconds, between 3.8 and 4.4 m up.
 *  With the title lens (titleFov) the whole scoreboard, with the real next game, stays right of the menu column's
 *  panel and its gold rule (past 55% of a laptop's or a desktop's width) and inside the frame, and the dribbler
 *  stays right of the menu and left of the lower third's corner, in front of the board's near end
 *  (tests/title.test.js holds these for the whole sweep). */
export function titleCamera(time) {
  const p = (2 * Math.PI * time) / SWEEP,
    az = ((JIB.az + JIB.swing * Math.sin(p)) * Math.PI) / 180,
    target = [...JIB.target];
  return {
    position: [
      target[0] + JIB.dist * Math.sin(az),
      JIB.y - JIB.bob * Math.cos(2 * p),
      target[2] + JIB.dist * Math.cos(az),
    ],
    target,
  };
}

/** The reduced-motion still: the sweep moment (the jib furthest left, and at its highest) that holds the hero furthest right of the menu. */
export const STILL = 45;

/** The broadcast lens the fly-in lands on (65deg when tall, aspect < .8, like the other views). */
const landLens = aspect => (aspect < 0.8 ? 65 : 43);
/** The jib's own lens on a wide screen: wide enough to hold the whole scoreboard right of the menu's panel. */
export const JIB_FOV = 46;
/** Vertical FOV for the title shot: the jib's 46deg lens on wide screens (65deg when tall, aspect < .8, like the other views), eased to the broadcast 43deg as the fly-in (progress u) lands.
 *  `from` is the lens the fly-in leaves (a reel shot's own, see reelCamera); without it, the jib's. */
export function titleFov(aspect, u = 0, from = aspect < 0.8 ? 65 : JIB_FOV) {
  const k = Math.min(1, Math.max(0, +u || 0));
  return from + (landLens(aspect) - from) * k * k * (3 - 2 * k);
}

/** Smoothstep move from a title shot (u=0) to the broadcast end shot (u=1); u is clamped to [0,1]. */
export function flyIn(u, from) {
  const k = Math.min(1, Math.max(0, +u || 0)),
    e = k * k * (3 - 2 * k),
    mix = (a, b) => a.map((v, i) => v + (b[i] - v) * e);
  return { position: mix(from.position, END.position), target: mix(from.target, END.target) };
}

/** How far out (z) a camera must be before any fan could be within reach of it: the stands' nearest part to the court
 *  is at z 10.1 and a seat is left empty within 0.8 of a station (src/seating.js), so nothing nearer the court than
 *  this can cost a seat. The reel's shots all stay inside it, on the floor (tests/title.test.js holds both). */
export const STANDS_Z = 9.2;
/** Every camera position the title screen can pass through near the stands, which keep these clear: the jib sweep
 *  (every half second), the fly-in from twelve points along it, and the fly-in from three points along each reel shot
 *  from where it leaves the floor (STANDS_Z). The reel's shots themselves stand on the floor, out of any fan's reach,
 *  so they are no stations: a station there would only widen what the stands have to search. */
export function titlePath() {
  const sweep = Array.from({ length: 121 }, (_, i) => titleCamera((i * SWEEP) / 120).position),
    fly = from => Array.from({ length: 41 }, (_, i) => flyIn(i / 40, from).position),
    reel = Object.keys(SHOTS).flatMap(shot =>
      Array.from({ length: 3 }, (_, i) => reelCamera(shot, (i * REEL.maxShot) / 2)),
    );
  return [
    ...sweep,
    ...Array.from({ length: 12 }, (_, k) => titleCamera((k * SWEEP) / 12)).flatMap(fly),
    ...reel.flatMap(fly).filter(p => p[2] > STANDS_Z),
  ];
}

/** Yaw (0 = facing +z) the title dribbler plays to: a spot on the near sideline to his right (FACING, where the jib's
 *  sweep was centred when his routine, the ball's place in his hand and the reel's shots were set round this yaw; all
 *  of them still stand on it, so it stays where it was). The jib now stands a few degrees to his left of it. A
 *  constant: he never swivels with the sweep. */
const FACING = { az: (-10 * Math.PI) / 180, dist: 13, from: [HERO.x * 0.5 - 4, HERO.z * 0.5] };
const HERO_YAW = Math.atan2(
  FACING.from[0] + FACING.dist * Math.sin(FACING.az) - HERO.x,
  FACING.from[1] + FACING.dist * Math.cos(FACING.az) - HERO.z,
);
export function heroYaw() {
  return HERO_YAW;
}

/* ---- The highlight reel: the title cuts between real shots of the dribbler, timed to his moves (src/moves). Pure:
   src/arena/cameras.js plays it (aimTitle), the interface lays its wipes and the move's name over it. ---- */

/** Seconds: a shot plays at least minShot before a new move may cut away from it, a showpiece move (FEATURE) may cut
 *  in after showCut, and no shot outlasts maxShot. */
export const REEL = { minShot: 2.6, showCut: 1.2, maxShot: 7 };
/** The shots round the hero, each a move from its first value to its second over `over` seconds (then held):
 *  az, degrees round him from the way he faces (+ toward his left, the viewer's right); dist and y, the camera's
 *  distance and height in metres; aim, the height on him it looks at; fov, the lens on wide screens, and tall, on an
 *  upright phone. Every one stays on the floor in front of the benches (z under 8.6) and clear of where the others stand. */
export const SHOTS = {
  close: { az: [-15, -9], dist: [5.6, 4.9], y: [1.6, 1.5], aim: 1.2, fov: 27, tall: 38, over: REEL.maxShot },
  low: { az: [18, 27], dist: [3.7, 3.3], y: [0.55, 0.5], aim: 1.3, fov: 46, tall: 66, over: REEL.maxShot },
  dolly: { az: [-3, -3], dist: [6.3, 4.3], y: [2.3, 1.6], aim: 1.2, fov: 34, tall: 52, over: 1.4 },
  orbit: { az: [-44, 6], dist: [5.9, 5.9], y: [2.1, 1.7], aim: 1.15, fov: 31, tall: 48, over: REEL.maxShot },
  high: { az: [30, 18], dist: [5.2, 5.2], y: [4.6, 4.6], aim: 0.8, fov: 30, tall: 46, over: REEL.maxShot },
};
/** The shot a showpiece move gets: the finger spin up close, the jumper on the jib (the hoop is in it), the ball round
 *  the waist from a moving camera, the figure eight from above. */
export const FEATURE = { fingerSpin: 'close', stepbackJumper: 'wide', aroundWaist: 'orbit', figure8: 'high' };
/** The order the other moves' shots come in. */
export const CYCLE = ['close', 'low', 'wide', 'dolly', 'orbit', 'high'];
/** Moves that are no reason to cut: he is walking up, or between moves. */
const PLAIN = ['walkUp', 'dribble'];

/** Whether the reel cuts now: `since` seconds into the shot, `changed` when the hero has just begun `move`. */
export function cutDue({ since, changed, move }) {
  if (!move || move === 'walkUp') return false; // the walk-up plays whole on the jib
  if (since >= REEL.maxShot) return true;
  if (!changed || PLAIN.includes(move)) return false;
  return since >= (FEATURE[move] ? REEL.showCut : REEL.minShot);
}
/** The shot the reel cuts to for `move`, its nth cut: the move's own if it has one, else the next in the cycle; never
 *  the shot it leaves (`from`), so every cut changes the angle. */
export function reelShot(n, move, from = 'wide') {
  const want = FEATURE[move] ?? CYCLE[n % CYCLE.length];
  return want === from ? CYCLE[(CYCLE.indexOf(want) + 1) % CYCLE.length] : want;
}
/** One frame of the reel's state: `prev` ({ shot, n, t0, move }; null starts it on the jib) at `clock` seconds with the
 *  hero in `move`. A new object when it cuts or the move changes, else `prev`. */
export function reelStep(prev, { clock, move }) {
  const was = prev ?? { shot: 'wide', n: 0, t0: clock, move: null },
    changed = move !== was.move;
  if (cutDue({ since: clock - was.t0, changed, move }))
    return { shot: reelShot(was.n + 1, move, was.shot), n: was.n + 1, t0: clock, move };
  return changed || !prev ? { ...was, move } : prev;
}

const warned = new Set();
/** In development only (a production build drops it), says once per `what` that a guard against NaN in the title
 *  camera caught a value that was not a number and stood a good one in, so a new NaN is seen, not quietly masked. */
export function warnNaN(what, value) {
  if (!import.meta.env?.DEV || warned.has(what)) return;
  warned.add(what);
  console.warn(`title camera: ${what} was not a number (${value}); a good value stood in`);
}

const DEG = Math.PI / 180,
  mix = ([a, b], k) => a + (b - a) * k,
  easeOut = k => 1 - (1 - k) ** 3;
/** Where the camera points from `position` so that `point` sits at (nx, ny) of the frame (-1..1 from its centre, x to
 *  the right, y up) through a lens of vertical field `fov` at `aspect`: the line to the point, leaned the other way by
 *  those shares of the frame (exact for a small lean, within a few hundredths of the frame for the reel's). */
export function aimOff(position, point, [nx, ny], fov, aspect) {
  const d = point.map((v, i) => v - position[i]),
    len = Math.hypot(...d),
    f = d.map(v => v / len),
    flat = Math.hypot(f[0], f[2]) || 1,
    right = [-f[2] / flat, 0, f[0] / flat], // f x up
    up = [(-f[0] * f[1]) / flat, flat, (-f[2] * f[1]) / flat], // right x f
    k = Math.tan((fov * DEG) / 2),
    lean = f.map((v, i) => v - nx * k * aspect * right[i] - ny * k * up[i]),
    n = Math.hypot(...lean);
  return position.map((v, i) => v + (len * lean[i]) / n);
}
/** Where the hero sits in the frame when the interface has not said (frame): right of centre on a wide screen, where
 *  the menu is a column on the left; in the middle, a little above centre, on a tall one, between the title and the menu. */
export const heroFrame = aspect => (aspect < 0.8 ? [0, 0.1] : [0.34, -0.04]);

/** The camera of reel shot `shot`, t seconds in: { position, target, fov }. hero: where he is now ([x, y, z] of his
 *  feet; the shot's camera never moves with him, only its aim); frame: where he sits in the frame (heroFrame);
 *  clock: the jib's clock, for the wide shot. On a wide screen the jib is the title's own shot (titleCamera) untouched;
 *  on a tall one it is re-aimed to hold him in the frame's free band. */
export function reelCamera(
  shot,
  t = 0,
  { hero = [HERO.x, 0, HERO.z], aspect = 16 / 9, frame = heroFrame(aspect), clock = 0 } = {},
) {
  const s = SHOTS[shot],
    tall = aspect < 0.8;
  if (!s) {
    const jib = titleCamera(clock),
      fov = titleFov(aspect);
    return tall
      ? { ...jib, target: aimOff(jib.position, [hero[0], 1.2, hero[2]], frame, fov, aspect), fov }
      : { ...jib, fov };
  }
  if (!Number.isFinite(+t)) warnNaN('reelCamera: the seconds into the shot', t);
  const k = Math.min(1, Math.max(0, +t / s.over || 0)), // a shot with no time yet (NaN, undefined) is at its start, as flyIn and titleFov read theirs
    e = s.over < REEL.maxShot ? easeOut(k) : k,
    az = heroYaw() + mix(s.az, e) * DEG,
    dist = mix(s.dist, e),
    fov = tall ? s.tall : s.fov,
    position = [HERO.x + dist * Math.sin(az), mix(s.y, e), HERO.z + dist * Math.cos(az)];
  return { position, target: aimOff(position, [hero[0], hero[1] + s.aim, hero[2]], frame, fov, aspect), fov };
}
