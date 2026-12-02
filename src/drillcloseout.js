// The close-out drill's pure parts (drillscenes.js closeout3d puts them on the stage): its rules, the spots it is played
// from, when the shooter does what, and its camera. No Three.js, no DOM, so they can be tested (tests/closeout.test.js).
//
// The rules are the drill's own, moved here unchanged (tests/closeout.test.js pins them to the inline code they came from):
// a press is judged against the round's window (drilltiming.js closeoutRound); an early press lets the shooter see the
// defender coming, so he waits for him to go by and shoots later; a press on time is a contest (blocked in the first and
// third rounds, short off the iron in the second); late or never, the shot goes in. Only a press on time scores.
import * as P from './shotphysics.js';
import * as TM from './drilltiming.js';
import { RISE } from './drillshot.js';

/* ---- The rules ---- */
/* A press `rt` seconds into the round: null while the round is still setting up, else its verdict ('early', 'hit',
   'late') and the release time it leaves (an early press puts the shot off until the defender has gone by). */
export function pressVerdict(rt, rd) {
  if (rt < 0.1) return null;
  const verdict = rt < rd.catchT ? 'early' : TM.judge(rt, rd.ideal, rd.half);
  const TR = verdict === 'early' ? Math.max(rd.catchT + 0.85, rt + rd.arrive + 0.75) : rd.release;
  return { verdict, TR };
}
/* What the shot does at the release, from the verdict so far (null: no press yet): contested on time, it is blocked
   (rounds 0 and 2) or falls short (round 1); otherwise it goes in. */
export const launchKind = (verdict, round) =>
  verdict === 'hit' ? (round % 2 === 0 ? 'block' : 'miss') : 'made';
/* The shot's flight for a 'miss' (short and off the iron) or a 'made' shot from a spot (shotphysics.js simulateShot). A
   block is drawn by the scene (drillscenes.js toss). */
export function shotResult(kind, spot) {
  const ideal = P.idealPower(spot.dist, 55);
  if (kind === 'miss') {
    let r = null;
    for (const d of [-9, -11, -14, -17]) {
      r = P.simulateShot({ spot, angle: 55, aim: 0.8, power: ideal + d });
      if (!r.made) break;
    }
    return r;
  }
  return P.simulateShot({ spot, angle: 55, aim: 0, power: ideal });
}
/* The end of a round: no press counts as late; a hit scores. done: the drill is over (all rounds played, or two can no
   longer be reached). */
export function endRound(verdict, round, made, total = 3, need = 2) {
  const v = verdict || 'late',
    hit = v === 'hit';
  if (hit) made++;
  return { verdict: v, hit, made, done: round + 1 >= total || total - (round + 1) + made < need };
}

/* ---- The spots ----
   Top and the two slots: from behind the shooter the backboard is then within 20 degrees of straight on. (The wings are 62
   degrees round, where a camera behind him sees the board from the side.) The drill used to shuffle all five three-point
   spots and take three; it still shuffles the five, so it makes the same random draws as before, and keeps these three in
   the order they came. */
export const SPOTS = ['top', 'slotL', 'slotR'];
export const closeoutSpots = (shuffle, total = 3) =>
  shuffle(['top', 'slotL', 'slotR', 'wingL', 'wingR'])
    .filter(id => SPOTS.includes(id))
    .slice(0, total);

/* ---- The shooter ----
   The shooting drill's one-motion jump shot (drillshot.js shotFrame), timed to this drill's release TR (seconds into the
   round, drilltiming.js closeoutRound's release, later after an early press):
     pass   (before the catch)  his hands show a target in front of him; the pass comes into them (pass: 0..1 of the way)
     hold   (the catch to the dip)  ready, the ball at his waist, bobbing (the jab before the shot)
     dip    (DIP before letting go)  he sinks into the dip and the ball comes up into the shooting pocket
     rise   (let go RISE before TR)  the jump shot: set point, the release at TR, then the follow-through and the landing
   u is shotFrame's time (seconds from letting go; negative before), crouch how deep into the dip he is, bob how much of
   the jab's bob shows (it fades out through the dip). */
export const DIP = 0.4,
  CATCH_CROUCH = 0.35,
  HOLD_CROUCH = 0.15;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  sm = k => ((k = clamp(k)), k * k * (3 - 2 * k)),
  mix = (a, b, k) => a + (b - a) * k;
/* The drawn dip follows shooterAt's with a lag (CROUCH_EASE per second), so that when an early close-out puts the shot
   off mid-dip he comes back up out of it rather than jumping (dt: seconds since the last frame). */
export const CROUCH_EASE = 18;
export const easeCrouch = (cur, target, dt) => cur + (target - cur) * (1 - Math.exp(-dt * CROUCH_EASE));
export function shooterAt(rt, { catchT, TR }) {
  // (at TR and after it, at least RISE: the ball has gone, whatever the rounding)
  const u = rt >= TR ? Math.max(RISE, rt - TR + RISE) : rt - (TR - RISE);
  if (rt < catchT) return { phase: 'pass', u: -1, crouch: CATCH_CROUCH, pass: clamp(rt / catchT), bob: 0 };
  const hold = mix(CATCH_CROUCH, HOLD_CROUCH, sm((rt - catchT) / 0.25));
  if (u < -DIP) return { phase: 'hold', u: -1, crouch: hold, pass: 1, bob: 1 };
  if (u < 0) {
    const k = sm((u + DIP) / DIP);
    return { phase: 'dip', u, crouch: mix(hold, 1, k), pass: 1, bob: 1 - sm((u + DIP) / (DIP * 0.5)) };
  }
  return { phase: u < RISE ? 'rise' : 'after', u, crouch: 1, pass: 1, bob: 0 };
}

/* ---- The camera ----
   Behind the shooter, looking down his line to the rim, with the backboard straight on: the net, the rim and the board are
   seen square, never from the side. At the top of the key that is straight behind him. At a slot (32 degrees round) a
   camera on his line would see the board 32 degrees from the side, so it stands between his line and the board's centre
   line, `bearing` degrees round: about 15 degrees off his line, 18 off the board's square. It is high enough that the
   defender closing out toward the camera stays below the rim, and its lens takes in the floor ring round the shooter's feet
   and the backboard's top. It does not move during the round, except to tilt up a little after the ball (closeoutView).
   Pure: spot {x, z} (shotphysics.js); returns {pos, look, fov (vertical degrees on a stage at least minAspect wide)}. */
export const CAMERA = {
  back: 32, // feet behind the shooter (farther from the rim than he is by this much)
  up: 10, // camera height
  bearing: 19, // at most this many degrees round from the board's centre line
  lookAt: 0.7, // it looks at this fraction of the way from him to the rim...
  lookY: 3.5, // ...at this height
  fov: 30,
  minAspect: 1.0, // a narrower stage (a phone) widens the lens (drills3d.js createStage)
  follow: 0.12, // after the release the view tilts up this fraction of the ball's height over the look point
};
export function closeoutCamera(spot) {
  const C = CAMERA,
    p = P.placeShooter({ spot }),
    b = Math.atan2(p.x, p.z),
    cb = Math.sign(b) * Math.min(Math.abs(b), (C.bearing * Math.PI) / 180),
    R = p.dist + C.back;
  return {
    pos: [R * Math.sin(cb), C.up, R * Math.cos(cb)],
    look: [p.x * (1 - C.lookAt), C.lookY, p.z * (1 - C.lookAt)],
    fov: C.fov,
  };
}
/* The view while the ball is in the air: the camera stays where it is and only tilts up toward the ball (k: 0..1, how far
   into the follow), so it never turns to the side. */
export function closeoutView(cam, ball, k) {
  const look = [...cam.look];
  look[1] += Math.max(0, ball[1] - cam.look[1]) * CAMERA.follow * clamp(k);
  return { pos: cam.pos, look, fov: cam.fov };
}
