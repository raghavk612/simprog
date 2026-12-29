// Football's kicking drill (Prep's team session: the kick for dinner): a field goal on two meters. The first press
// reads the aim as its needle swings, the second the power as its bar fills and empties; the ball must carry to the
// posts and pass between the uprights. Pure (../../drills/run.js plays it). The kicker faces the posts (+x).

export const UPRIGHTS_M = 7.11; // between the uprights (a high-school goal, as the stage's field has it)
const BALL_R = 0.3, // the room the ball needs inside an upright
  DEV_MAX = 0.2, // radians off line with the needle at either end
  CARRY = Object.freeze({ least: 18, span: 44 }), // metres at no power, and what full power adds
  CLEAR_M = 4, // carry past the posts for the ball to still be over the bar
  WILD = Object.freeze({ from: 0.92, by: 1.7 }), // over this power the kick is harder to keep straight
  YD = 0.9144;

/* The five kicks: the distance in yards, the hash he kicks from (z, metres), and how fast the two meters move
   (seconds a full swing). */
const KICKS = Object.freeze([
  { yards: 22, z: 0, aimS: 1.5, powerS: 1.5 },
  { yards: 29, z: -5, aimS: 1.35, powerS: 1.4 },
  { yards: 35, z: 5, aimS: 1.2, powerS: 1.3 },
  { yards: 41, z: 0, aimS: 1.1, powerS: 1.2 },
  { yards: 46, z: -5, aimS: 1.0, powerS: 1.1 },
]);
const ASSIST_SLOW = 1.5;

/** The aim needle at `t`, -1 (left) to 1 (right). */
export const needleAt = (layout, t) => Math.sin((t / layout.aimS) * Math.PI * 2);
/** The power bar `t` seconds after the first press, 0 to 1 and back. */
export const powerAt = (layout, t) => 0.5 - 0.5 * Math.cos((Math.max(0, t) / layout.powerS) * Math.PI * 2);
/** The least power that carries this kick over the bar. */
export const powerNeeded = layout => (layout.dist + CLEAR_M - CARRY.least) / CARRY.span;
/** How far off line (needle units) a kick of this length may be, at a power below the wild end. */
export const aimRoom = layout => Math.atan((UPRIGHTS_M / 2 - BALL_R) / layout.dist) / DEV_MAX;

/** The meters as the page draws them: the needle, the power, and where each is good. */
export function meters(layout, steps, t) {
  const aim = steps.length ? needleAt(layout, steps[0]) : needleAt(layout, t),
    power =
      steps.length > 1
        ? powerAt(layout, steps[1] - steps[0])
        : steps.length
          ? powerAt(layout, t - steps[0])
          : 0,
    room = Math.min(1, aimRoom(layout));
  return [
    { id: 'aim', kind: 'needle', value: aim, zone: [-room, room], live: steps.length === 0 },
    {
      id: 'power',
      kind: 'fill',
      value: power,
      zone: [powerNeeded(layout), WILD.from],
      live: steps.length === 1,
    },
  ];
}

export const kick = Object.freeze({
  id: 'kick',
  reps: KICKS.length,
  need: 3,
  steps: 2,
  surface: 'ground',
  meters,
  rep(i, { assist = false } = {}) {
    const k = KICKS[i % KICKS.length],
      slow = assist ? ASSIST_SLOW : 1;
    return Object.freeze({
      yards: k.yards,
      dist: Math.round(k.yards * YD * 100) / 100,
      z: k.z,
      aimS: k.aimS * slow,
      powerS: k.powerS * slow,
      clock: 8,
    });
  },
  aim0: () => ({}),
  clamp: (layout, aim) => aim,
  aimFrom: () => null,
  moved: (layout, aim) => aim,
  resolve(layout, [t1, t2]) {
    const needle = needleAt(layout, t1),
      power = powerAt(layout, t2 - t1),
      dev = needle * DEV_MAX * (power > WILD.from ? WILD.by : 1),
      carry = CARRY.least + power * CARRY.span,
      wide = layout.dist * Math.tan(dev), // metres off the middle at the posts, to his right
      base = { t0: t2, flight: 1.3 + layout.dist / 45, needle, power, dev, carry, wide };
    if (carry < layout.dist + CLEAR_M) return { ...base, flight: 1.5, made: false, kind: 'short' };
    if (Math.abs(wide) > UPRIGHTS_M / 2 - BALL_R)
      return { ...base, made: false, kind: wide < 0 ? 'wideLeft' : 'wideRight' };
    return { ...base, made: true, kind: 'good' };
  },
  expire: layout => ({ t0: layout.clock, flight: 0, made: false, kind: 'late' }),
  solve(layout) {
    // the needle crosses the middle half a swing in; the power wanted is between what carries and the wild end
    const want = Math.min(WILD.from - 0.05, Math.max(powerNeeded(layout) + 0.08, 0.5)),
      t1 = layout.aimS / 2,
      rise = (Math.acos(1 - 2 * want) / (Math.PI * 2)) * layout.powerS;
    return { aim: {}, at: [t1, t1 + rise] };
  },
});
