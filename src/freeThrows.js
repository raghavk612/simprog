// Stoppages in the gym, presentation only (the engine decided everything; src/engine.js): the free throws after a foul,
// and the dead ball after a turnover that is not a steal (a travel, a bad pass out of bounds, a shot-clock violation, a
// charge). Pure: a scene is worked out from the play, and a frame from the scene, the moment and where everyone stood
// as it began, so a play draws the same way every time. src/arena/playback.js draws them after the play that earned them
// (sceneFrame); plays from before the rules carry neither `ft` nor a turnover, so they have no scene and replay exactly.
//   freeThrowScene  the attempts in order: each one the ball to the shooter, two bounces, the set, the shot, its result
//   freeThrowSpots  the lineup (NFHS 8-1): the shooter behind the line, the marked lane spaces (defense nearest the
//                   basket, the shooting team in the second ones, the defense again in the third), everyone else
//                   behind the arc and the free-throw line extended
//   freeThrowFrame  everyone and the ball at a moment: the walk to the spots, the routine, the flight on the ball's own
//                   physics (basketball.js fly), through the net or off the iron, a rebound off the last miss
//   deadBallScene / deadBallFrame  the whistle: everyone pulls up, the ball goes to the other team (or out of bounds)
//   shownScore      the score the board shows while a possession is drawn: a free throw counts once its ball is through
import { CLIP_SECONDS, BALL, SHOT, makeDribble, fly, launch, shotHands } from './basketball.js';

const F = 12.15 / 36.75; // one foot in game units (src/arena/gym.js court: the rims at x = +-12.15)
/* The court as src/arena/gym.js paints it (game units, for the home end, +x; the visitors' end is mirrored). */
export const COURT = {
  rimX: 12.15,
  baseline: 42 * F,
  sideline: 25 * F,
  line: 23 * F, // the free-throw line, 15 ft from the backboard (19 ft from the baseline)
  laneHalf: 6 * F, // the 12 ft lane
  arc: 19.75 * F, // the three-point arc's radius about the basket
  // the centres of the three marked lane spaces on each side, from the baseline: 8-11 ft, 11'2"-14'2", 14'4"-17'4"
  spaces: [9.5, 12 + 8 / 12, 15 + 10 / 12].map(ft => (42 - ft) * F),
};
/* The routine's timing (seconds) and the lineup's offsets (units). walk: to the spots before the first attempt (the
   ball to the shooter); pass: the ball back to him before each later one; two bounces (DRIBBLE's rhythm); set: the
   ball up into the pocket; rise: up to the release; apex: how far over the rim the shot peaks; after: the ball through
   or off the rim before the next attempt, last: before the possession goes on. toe: the shooter's feet behind the line;
   off: a lane player's feet outside the lane line; boxOut: how far into the lane they step as the last shot goes up. */
export const FT = {
  walk: 0.65,
  pass: 0.5,
  bounces: 2,
  set: 0.15,
  rise: 0.13,
  apex: 0.65, // (a launch of about 48 degrees from his release)
  after: 0.45,
  last: 0.25,
  toe: 0.32,
  off: 0.4,
  boxOut: 0.45,
  catch: 0.25, // the rebound off the last miss, from the iron to the rebounder's hands
  rebound: 0.35, // after a missed last one: the rebound, before the possession goes on
};
/* The free-throw bounce: lower and firmer than the game's dribble (basketball.js DRIBBLE), about two a second. */
export const BOUNCE_DRIBBLE = makeDribble({ top: 0.95, arrive: 0.8 });
const dribbleAt = phase => BOUNCE_DRIBBLE.at(phase);
const smooth = x => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x));
const hashOf = c =>
  [...`${c.player}|${c.kind}|${c.jersey}|${c.lane}`].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
/* The shot's flight time: from the release (SHOT.release, no jump) up to FT.apex over the rim and down into it. */
const FLIGHT =
  Math.sqrt((2 * (BALL.rim + FT.apex - SHOT.release[1])) / BALL.g) + Math.sqrt((2 * FT.apex) / BALL.g);

/* The free throws after a play, or null (no `ft`: every play from before the rules, and most after). Returns {kind:
   'ft', team, dir, o (the shooter's slot), att, madeTotal, at (the play's clip seconds it follows), attempts: [{k, made, t0, bounce, set, release, arrive, end,
   last, side, long}] (scene seconds), duration}. Which attempts go in is not recorded by the engine: they are spread
   by the play itself, the same every time. A miss hits the front or the back of the rim, to one side. */
export function freeThrowScene(play) {
  const att = play?.ft?.att;
  if (!Number.isInteger(att) || att < 1) return null;
  const made = Math.max(0, Math.min(att, play.ft.made | 0)),
    team = play.team === 'away' ? 'away' : 'home',
    h = hashOf(play),
    // which ones go in: `made` of them, rotated by the play
    pattern = Array.from({ length: att }, (_, k) => (k - (h % att) + att) % att < made);
  let t = 0;
  const attempts = pattern.map((m, k) => {
    const last = k === att - 1,
      t0 = t,
      bounce = t0 + (k ? FT.pass : FT.walk),
      set = bounce + FT.bounces * BOUNCE_DRIBBLE.period,
      release = set + FT.set + FT.rise,
      arrive = release + FLIGHT,
      end = arrive + (!last ? FT.after : m ? FT.last : FT.rebound);
    t = end;
    return {
      k,
      made: m,
      t0,
      bounce,
      set,
      release,
      arrive,
      end,
      last,
      side: ((h >> 3) + k) % 2 ? 1 : -1,
      long: ((h >> 5) + k) % 2 === 1,
    };
  });
  return {
    kind: 'ft',
    team,
    dir: team === 'home' ? 1 : -1,
    o: team === 'home' ? 0 : 5,
    att,
    madeTotal: made,
    attempts,
    duration: t,
    at: CLIP_SECONDS - 1e-6, // (they follow the play's last moment: the play clock holds just inside it)
  };
}

/* The lineup's places for a scene's end: the shooter, the six marked lane spaces and three places behind the arc. */
function places(dir) {
  const z = COURT.laneHalf + FT.off,
    R = COURT.arc + 0.75,
    face = (x, zz, tx, tz) => Math.atan2(tx - x, tz - zz),
    at = (role, x, zz, extra = {}) => ({ role, x: dir * x, z: zz, ...extra }),
    lane = (s, side, offense) => {
      const p = at('lane', COURT.spaces[s], side * z, { offense, space: s, side });
      // facing across the lane, toward the middle of it between the line and the rim
      return { ...p, yaw: face(p.x, p.z, dir * (COURT.spaces[1] - 0.4), 0) };
    },
    arc = (deg, offense) => {
      const a = (deg * Math.PI) / 180,
        p = at('arc', COURT.rimX - R * Math.cos(a), R * Math.sin(a), { offense });
      return { ...p, yaw: face(p.x, p.z, dir * COURT.rimX, 0) };
    },
    shooter = at('shooter', COURT.line - FT.toe, 0, { offense: true });
  shooter.yaw = face(shooter.x, 0, dir * COURT.rimX, 0);
  return {
    shooter,
    // NFHS: the first space on each side to the defense, the second to the shooting team, the third to the defense
    defense: [lane(0, 1, false), lane(0, -1, false), lane(2, 1, false), lane(2, -1, false), arc(0, false)],
    offense: [lane(1, 1, true), lane(1, -1, true), arc(45, true), arc(-45, true)],
  };
}
/* Who takes which place: with `start` (where everyone stood as the scene began), the nearest first, so nobody runs
   across the lane for a spot a teammate is next to; without it, in slot order. */
const LAYOUTS = new WeakMap();
function layout(sc, start) {
  const key = start || sc,
    had = LAYOUTS.get(key);
  if (had?.sc === sc) return had;
  const P = places(sc.dir),
    o = sc.o,
    d = 5 - o,
    spots = new Array(10);
  spots[o] = P.shooter;
  const assign = (slots, list) => {
    if (!start) return slots.forEach((s, k) => (spots[s] = list[k]));
    const pairs = [];
    for (const s of slots)
      for (const [k, p] of list.entries()) pairs.push([Math.hypot(start[s].x - p.x, start[s].z - p.z), s, k]);
    pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
    const used = new Set();
    for (const [, s, k] of pairs)
      if (!spots[s] && !used.has(k)) {
        spots[s] = list[k];
        used.add(k);
      }
  };
  assign([o + 1, o + 2, o + 3, o + 4], P.offense);
  assign([d, d + 1, d + 2, d + 3, d + 4], P.defense);
  // the rebounder off a last miss to either side: the defender on that side's first space
  const reb = side =>
    spots.findIndex(s => s.role === 'lane' && !s.offense && s.space === 0 && s.side === side);
  const L = { sc, spots, reb: { 1: reb(1), [-1]: reb(-1) } };
  LAYOUTS.set(key, L);
  return L;
}
/* Every player's place for a scene (in slot order: 0-4 home, 5-9 away), as freeThrowFrame puts them once they are
   there: {role: 'shooter' | 'lane' | 'arc', x, z, yaw, offense, space, side}. */
export const freeThrowSpots = (sc, start = null) => layout(sc, start).spots;

/* A point in a player's own frame (+x his left, +z the way he faces, y up) in the world. */
const local = (p, yaw, [lx, ly, lz]) => ({
  x: p.x + lx * Math.cos(yaw) + lz * Math.sin(yaw),
  y: ly,
  z: p.z - lx * Math.sin(yaw) + lz * Math.cos(yaw),
});
const HOLD = [0, 1.02, 0.4], // both hands on it at the waist
  BOUNCE = [-0.12, 0, 0.44], // where he bounces it: in front, a little to his right (its height: dribbleAt)
  CHEST = [0, 1.15, 0.38];
/* A walk from a (with its pace a.vx, a.vz) to b in T seconds: a cubic Hermite curve that sets off as he was moving and
   stops on the spot. Returns [x, z, speed]. */
function walk(a, b, T, t) {
  const w = Math.max(0, Math.min(1, t / T)),
    v = Math.hypot(a.vx || 0, a.vz || 0),
    k = v > 5 ? 5 / v : 1,
    vx = (a.vx || 0) * k * T,
    vz = (a.vz || 0) * k * T,
    w2 = w * w,
    w3 = w2 * w,
    h01 = 3 * w2 - 2 * w3,
    h10 = w3 - 2 * w2 + w,
    d01 = (6 * w - 6 * w2) / T,
    d10 = (3 * w2 - 4 * w + 1) / T;
  if (w >= 1) return [b.x, b.z, 0];
  return [
    a.x + (b.x - a.x) * h01 + vx * h10,
    a.z + (b.z - a.z) * h01 + vz * h10,
    Math.hypot((b.x - a.x) * d01 + vx * d10, (b.z - a.z) * d01 + vz * d10),
  ];
}
/* Where the ball is once an attempt has reached the rim (t: scene seconds, at or after its arrival), and the rebounder's
   catch: through the net (slowed by it, then bouncing under the basket), off the iron toward the floor, or, off the
   last miss, into the rebounder's hands. */
function afterRim(sc, A, t, release, rebAt) {
  const dir = sc.dir,
    rim = { x: dir * COURT.rimX, y: BALL.rim, z: 0 },
    tau = t - A.arrive;
  if (A.made) {
    const vy = (launch(release, rim, FLIGHT).y - BALL.g * FLIGHT) * 0.3;
    return fly(rim, { x: 0, y: vy, z: 0 }, tau);
  }
  const hit = missPoint(sc, A);
  if (A.last && rebAt) {
    const c = rebAt.catch;
    if (tau < FT.catch) return fly(hit, launch(hit, c, FT.catch), tau);
    return null; // in his hands (freeThrowFrame)
  }
  const land = {
    x: dir * (COURT.rimX - (A.long ? 1.2 : 2)),
    y: BALL.floor,
    z: A.side * (A.long ? 1.4 : 0.9),
  };
  return fly(hit, launch(hit, land, 0.6), tau);
}
/* Where a missed free throw meets the iron: the front or the back of the rim, a little to one side. */
const missPoint = (sc, A) => ({
  x: sc.dir * (COURT.rimX + (A.long ? 0.25 : -0.22)),
  y: BALL.rim + 0.04,
  z: A.side * 0.06,
});
/* How many of a scene's free throws are through the net at t, and how many have reached the rim. */
export const madeBy = (sc, t) => sc.attempts.filter(a => a.made && t >= a.arrive).length;
export const shotsBy = (sc, t) => sc.attempts.filter(a => t >= a.arrive).length;

/* Everyone and the ball at t seconds into a free-throw scene. start: where everyone stood as it began ([{x, z, vx,
   vz}], slot order; without it everyone is on his spot). still: reduced motion, everyone on his spot at once. Returns
   {actors: [{x, y, z, yaw, run, arms}], ball: {x, y, z}, holder (slot, -1 for nobody), dribble (dribbleAt, while he
   bounces it), shotHands (the shooter's hands, basketball.js shotHands, or null), flying, net (the swish), made (through
   the net so far), shot (the attempt), phase}. */
export function freeThrowFrame(sc, t, start = null, { still = false, from = start } = {}) {
  const L = layout(sc, start),
    spots = L.spots,
    o = sc.o;
  t = Math.max(0, Math.min(sc.duration, t));
  let k = 0;
  while (k < sc.attempts.length - 1 && t >= sc.attempts[k + 1].t0) k++;
  const A = sc.attempts[k],
    LAST = sc.attempts.at(-1),
    // the rebound off the last miss: who, when, and where he catches it
    reb = !LAST.made && L.reb[LAST.side] >= 0 ? { slot: L.reb[LAST.side], at: LAST.arrive + FT.catch } : null;
  const actors = spots.map((s, i) => {
    const a = from?.[i] || s,
      T =
        i === o
          ? FT.walk
          : Math.max(0.7, Math.min(FT.walk + 1, Math.hypot(s.x - a.x, s.z - a.z) / 2.2 + 0.35)),
      [x, z, v] = still ? [s.x, s.z, 0] : walk(a, s, T, t);
    // as the last shot goes up the lane players step in to box out (NFHS: they may enter on the release)
    const box =
      s.role === 'lane' && t > LAST.release ? s.side * FT.boxOut * smooth((t - LAST.release) / 0.4) : 0;
    return { x, y: 0, z: z - box, yaw: s.yaw, run: Math.min(1, v / 5.9), arms: 'relax' };
  });
  if (reb) {
    const r = actors[reb.slot],
      u = (t - (reb.at - 0.22)) / 0.44;
    if (t > LAST.arrive - 0.1 && t < reb.at + 0.35) r.arms = 'rebound';
    if (u > 0 && u < 1) r.y = 0.32 * Math.sin(Math.PI * u);
    // (where his hands are as he catches it: on his spot, stepped in, up in the air, reaching to the middle)
    const sp = spots[reb.slot],
      cz = sp.z - sp.side * FT.boxOut * smooth((reb.at - LAST.release) / 0.4) - LAST.side * 0.35;
    reb.catch = { x: sp.x, y: 2.3 + 0.32, z: cz };
  }
  const sh = actors[o],
    shooterSpot = spots[o],
    yaw = shooterSpot.yaw,
    release = local(shooterSpot, yaw, SHOT.release);
  let ball,
    holder = -1,
    dribble = null,
    phase = 'Free throw',
    flying = false;
  if (t < A.bounce) {
    holder = o;
    if (!A.k) ball = local(sh, yaw, HOLD);
    else {
      // the ball comes back to him from under the basket on a bounce pass, as the official hands it back: picked up
      // where it fell and bounced once on the floor a little over halfway (bouncePass)
      const P = sc.attempts[A.k - 1],
        back = afterRim(sc, P, A.t0, release, null) || local(shooterSpot, yaw, HOLD),
        to = local(shooterSpot, yaw, HOLD);
      ball = t - A.t0 < FT.pass ? bouncePass(back, to, FT.pass, t - A.t0) : to;
      if (t - A.t0 < FT.pass * 0.85) holder = -1;
    }
  } else if (t < A.set) {
    holder = o;
    dribble = dribbleAt((t - A.bounce) / BOUNCE_DRIBBLE.period);
    ball = { ...local(sh, yaw, BOUNCE), y: dribble.ball };
    sh.arms = 'dribble';
  } else if (t < A.release) {
    holder = o;
    sh.arms = 'shoot';
    const top = { ...local(sh, yaw, BOUNCE), y: dribbleAt(0).ball },
      pocket = local(sh, yaw, SHOT.pocket);
    ball =
      t < A.set + FT.set
        ? lerp3(top, pocket, smooth((t - A.set) / FT.set))
        : lerp3(pocket, release, smooth((t - A.set - FT.set) / FT.rise));
  } else if (t < A.arrive) {
    flying = true;
    sh.arms = 'shoot';
    const target = A.made ? { x: sc.dir * COURT.rimX, y: BALL.rim, z: 0 } : missPoint(sc, A);
    ball = fly(release, launch(release, target, FLIGHT), t - A.release);
  } else {
    ball = afterRim(sc, A, t, release, A.last ? reb : null);
    if (!ball) {
      // the rebounder has it: from his hands down to his chest
      const r = actors[reb.slot],
        chest = local(r, spots[reb.slot].yaw, CHEST);
      ball = lerp3(reb.catch, chest, smooth((t - reb.at) / 0.08));
      holder = reb.slot;
    }
  }
  // the shooter's hands: on the ball from the set, the follow-through after the release (as the jump shot's)
  const T = {
      gather: A.set / CLIP_SECONDS,
      release: A.release / CLIP_SECONDS,
      land: (A.release + 0.1) / CLIP_SECONDS,
    },
    hands =
      t >= A.set
        ? shotHands(
            t / CLIP_SECONDS,
            T,
            { x: sh.x, z: sh.z, yaw, y: 0 },
            t < A.release ? [ball.x, ball.y, ball.z] : null,
          )
        : null;
  const swish = A.made && t > A.arrive ? (t - A.arrive) / CLIP_SECONDS : -1;
  return {
    actors,
    ball,
    holder,
    dribble,
    shotHands: hands,
    flying,
    net: swish >= 0 && swish < 0.14 ? Math.sin((swish * Math.PI) / 0.14) * 0.12 : 0,
    made: madeBy(sc, t),
    shot: k,
    phase,
  };
}
/* A bounce pass from a to b in T seconds, tau seconds in: down to the floor 55% of the way along, and up into his hands. */
export function bouncePass(a, b, T, tau) {
  const mid = { x: a.x + (b.x - a.x) * 0.55, y: BALL.floor, z: a.z + (b.z - a.z) * 0.55 },
    T1 = T * 0.5;
  return tau < T1 ? fly(a, launch(a, mid, T1), tau) : fly(mid, launch(mid, b, T - T1), tau - T1);
}
/* Where the walk to the lineup starts under a camera cut (the broadcast convention: the cut to the free-throw angle
   skips the walk): everyone no further than `near` from his place (the shooter 1.2 units, the rest 2), standing, on
   the line from where he was. Without a cut (a user's camera, reduced motion) the walk goes from where they were. */
export function cutStart(sc, start) {
  const spots = layout(sc, start).spots;
  return start.map((a, i) => {
    const s = spots[i],
      d = Math.hypot(a.x - s.x, a.z - s.z),
      near = i === sc.o ? 1.2 : 2,
      k = d > near ? near / d : 1;
    return { x: s.x + (a.x - s.x) * k, z: s.z + (a.z - s.z) * k, vx: 0, vz: 0, yaw: a.yaw };
  });
}
const lerp3 = (a, b, w) => ({ x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w, z: a.z + (b.z - a.z) * w });

/* ---- The whistle: a turnover that is not a steal ---- */
/* stop: how long everyone takes to pull up; toss and pass: when the ball goes to the other team, and how long it takes
   (a bounce pass, as a referee hands it over); throw: a bad pass's flight out of bounds. */
export const DEAD = { stop: 0.45, hold: 0.2, toss: 0.7, pass: 0.45, throw: 0.6, duration: 1.5 };
/* The dead ball after a play the gym shows stopped (basketball.js presentClip: `stop`, the clip seconds it stops at), or
   null. Returns {kind: 'whistle', team, dir, o, to, at, duration}. */
export function deadBallScene(clip) {
  if (clip?.stop == null) return null;
  const team = clip.team === 'away' ? 'away' : 'home';
  return {
    kind: 'whistle',
    team,
    dir: team === 'home' ? 1 : -1,
    o: team === 'home' ? 0 : 5,
    to: clip.source?.to ?? 'travel',
    at: clip.stop,
    duration: DEAD.duration,
  };
}
/* Everyone and the ball t seconds after the whistle. start: where everyone was and how he was moving ([{x, z, vx, vz,
   yaw}]); ball: where the ball was; holder: who had it (slot, or -1). Everyone pulls up; the ball is held, then bounced
   to the nearest player of the other team (or, after a bad pass, flies on out of bounds). Same shape as freeThrowFrame. */
export function deadBallFrame(sc, t, start, { ball: b0, holder: h0 = -1, still = false } = {}) {
  t = Math.max(0, Math.min(sc.duration, t));
  const T = DEAD.stop,
    at = (s, tau) => {
      const v = Math.hypot(s.vx || 0, s.vz || 0),
        k = v > 7 ? 7 / v : 1,
        u = still ? 0 : Math.min(tau, T),
        d = u - (u * u) / (2 * T);
      return {
        x: s.x + (s.vx || 0) * k * d,
        z: s.z + (s.vz || 0) * k * d,
        run: Math.min(1, (v * k * (1 - u / T)) / 5.9),
      };
    };
  const actors = start.map(s => {
    const p = at(s, t);
    return { x: p.x, y: 0, z: p.z, yaw: s.yaw || 0, run: still ? 0 : p.run, arms: 'relax' };
  });
  const h = h0 >= 0 ? h0 : sc.o,
    other = h < 5 ? [5, 6, 7, 8, 9] : [0, 1, 2, 3, 4],
    end = start.map(s => at(s, T)),
    r = other.reduce((a, i) =>
      Math.hypot(end[i].x - end[h].x, end[i].z - end[h].z) <
      Math.hypot(end[a].x - end[h].x, end[a].z - end[h].z)
        ? i
        : a,
    ),
    holdAt = (i, tau) => {
      const p = at(start[i], tau);
      return local(p, start[i].yaw || 0, HOLD);
    };
  let ball,
    holder = -1;
  if (sc.to === 'pass') {
    // the pass goes on out of bounds, over the nearest sideline
    const side = (b0.z || 0) >= 0 ? 1 : -1,
      land = { x: b0.x + sc.dir * 1.5, y: BALL.floor, z: side * (COURT.sideline + 1.3) };
    ball = fly(b0, launch(b0, land, DEAD.throw), t);
  } else if (t < DEAD.toss) {
    holder = h;
    ball = lerp3(b0, holdAt(h, t), smooth(t / DEAD.hold));
  } else if (t < DEAD.toss + DEAD.pass) {
    // a bounce pass to the other team: down to the floor a little over halfway, and up into his hands
    ball = bouncePass(holdAt(h, DEAD.toss), holdAt(r, T), DEAD.pass, t - DEAD.toss);
  } else {
    holder = r;
    ball = holdAt(r, t);
  }
  return {
    actors,
    ball,
    holder,
    dribble: null,
    shotHands: null,
    flying: false,
    net: 0,
    made: 0,
    shot: 0,
    phase: 'Dead ball',
  };
}

/* The score the board shows while a possession is drawn (Arena.presentation): e is the possession ({home, points,
   visitor, away}: the score after it, and each play's points), index the play being drawn, resolved whether its outcome
   is out, pending[i] the free-throw points of play i not drawn yet (0 without any: the arithmetic of every play before
   the rules, unchanged). */
export function shownScore(e, index, resolved, pending = [0, 0]) {
  return {
    home: e.home - e.points + (index > 0 || resolved ? e.points - (pending[0] || 0) : 0),
    away: e.visitor - e.away + (index === 1 && resolved ? e.away - (pending[1] || 0) : 0),
  };
}
