// Reactions after a play is decided (presentation only): short, tasteful, and carried into the run back to the other end.
//   fist   a quick fist pump (a basket, a stop)
//   three  the shooting arm raised high and held (a three)
//   flex   both fists up, elbows out, looking up (a dunk)
//   clap   a teammate claps twice (an assisted basket)
//   hips   hands on hips, eyes down (scored on, or blocked)
//   shake  a shake of the head, hands on hips (a miss)
// Motion version 4 (team reactions, big enough to read at the Auto camera):
//   five      after a make the nearest teammate within 4 units jogs over and the two high-five (right hands, up high)
//   bump      after a dunk, a chest bump instead (from within 4 units too): both hop and lean in
//   clap      the next teammate within 4 units comes over too and claps
//   hipsBig   the beaten defender's hands on hips: slumped, head down, held about 0.8 s
//   shakeBig  the miss: a bigger shake of the head, held about 0.8 s
// A reaction is a performance for animateAthlete (hands in world space, a look target), worked out each frame from where
// the player is now, so it plays over his jog (the legs keep their gait). reactionsFor() picks who reacts to a play. A
// two-player reaction (five, bump) also places the teammate: reactionPlace() takes him from his own spot to the scorer,
// stopping PAIR.gap from him (never closer than motion.js SPACE.contest), and back; both turn to face each other (face).
// They play in the time the play already has after it resolves (and the run back that follows): nothing waits for them.
import { SHOTS, isDunk } from './basketball.js';
import { SPACE } from './motion.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)),
  sm = x => ((x = clamp(x)), x * x * (3 - 2 * x));
export const REACTIONS = {
  fist: 0.9,
  three: 1.3,
  flex: 1.2,
  clap: 1.1,
  hips: 1.5,
  shake: 1.2,
  // version 4
  five: 0.9,
  bump: 1.0,
  hipsBig: 1.25,
  shakeBig: 1.25,
}; // seconds
/* The two-player reactions: the moment of contact (seconds into the reaction), how far apart they stand for it (centre
   to centre: at least SPACE.contest), and how high the hands meet (a five; units, scaled with the player). */
export const PAIR = {
  five: { contact: 0.38, gap: SPACE.min, hand: 2.0, side: 0.22 }, // hands meet 0.22 to one side of the line
  bump: { contact: 0.42, gap: SPACE.contest },
};
/* How far a teammate comes from to the scorer (units): from 4 at most, whatever he comes for (a dunk with nobody that close
   gets the flex alone). */
const MATES = 4;
/* How a teammate comes over and goes back: a jog, from a standstill up to `top` (units/s: 4.2 m/s) at `accel` (units/s^2:
   5 m/s^2), braking as hard into the spot. */
export const COME = { top: 4.5, accel: 5.4, limit: 5.2, brake: 6.2 }; // limit, brake: the drawn come-over's caps (4.8 m/s, 5.8 m/s^2)
/* One frame (dt seconds) of a come-over as the gym draws it: state s = {x, z, vx, vz} (his offset from where the play puts
   him, units, world; created by the caller as zeros) follows the offset reactionPlace wants (tx, tz) at no more than a
   jog: its speed at most COME.limit and its change of speed at most COME.brake a second, whatever the two players' own
   running does to the line between them. fresh: the wanted offset jumped (the come-over was called off): do not take its
   jump for a speed. Changes s in place. */
export function comeStep(s, tx, tz, dt, fresh = false) {
  if (!(dt > 0)) return s;
  const vtx = fresh || s.tx == null ? 0 : (tx - s.tx) / dt,
    vtz = fresh || s.tz == null ? 0 : (tz - s.tz) / dt;
  s.tx = tx;
  s.tz = tz;
  // the wanted offset's own pace, plus closing what he is behind it as fast as he can still stop on it (never past it)
  const ex = tx - s.x,
    ez = tz - s.z,
    e = Math.hypot(ex, ez),
    close = e > 1e-9 ? Math.min(COME.limit, Math.sqrt(1.6 * COME.brake * e), 8 * e) / e : 0;
  let wx = vtx + ex * close,
    wz = vtz + ez * close;
  const w = Math.hypot(wx, wz);
  if (w > COME.limit) [wx, wz] = [(wx / w) * COME.limit, (wz / w) * COME.limit];
  let ax = (wx - s.vx) / dt,
    az = (wz - s.vz) / dt;
  const a = Math.hypot(ax, az);
  if (a > COME.brake) [ax, az] = [(ax / a) * COME.brake, (az / a) * COME.brake];
  s.vx += ax * dt;
  s.vz += az * dt;
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  return s;
}
/* The longest trip he can jog in t seconds (comeTime's inverse). */
export function comeReach(t) {
  const { top: V, accel: A } = COME;
  return t <= 0 ? 0 : t <= (2 * V) / A ? A * (t / 2) ** 2 : V * (t - V / A);
}
/* Seconds a trip of L units takes at that jog. */
export function comeTime(L) {
  const { top: V, accel: A } = COME;
  return L <= 0 ? 0 : L < (V * V) / A ? 2 * Math.sqrt(L / A) : L / V + V / A;
}
/* How far into a trip of L units he is `tau` seconds after setting off: speeding up, at the jog, slowing down. */
function comeAt(L, tau) {
  const A = COME.accel,
    T = comeTime(L);
  if (tau <= 0 || L <= 0) return 0;
  if (tau >= T) return L;
  const t1 = Math.min(COME.top / A, T / 2),
    vp = A * t1;
  if (tau < t1) return 0.5 * A * tau * tau;
  if (tau < T - t1) return 0.5 * A * t1 * t1 + vp * (tau - t1);
  return L - 0.5 * A * (T - tau) ** 2;
}
const CLAP = { contact: 0.3, gap: 1.4 }; // a teammate who comes over to clap: from a step further off
const HOLD = 0.8; // seconds the version 4 defender's and missed shooter's reaction is held at full

/* Who reacts to a resolved play, as [{role, kind}] with role 'shooter' | 'helper' | 'marker' | 'winner' (the putback's).
   Version 4 adds teammates ({role: 'mate', slot}) who come over to the scorer, given where everyone is drawn as the play
   resolves or where the play leaves them (at = {pos: [{x, z}] by slot, o: the offence's first slot, the scorer's}); a two-player reaction names its
   partner ({role} or {role: 'mate', slot}) and when it starts (delay, seconds after the play resolves: after the scorer's
   own moment). Pure, so it is tested without the gym. */
export function reactionsFor(clip, at = null) {
  if ((clip.v ?? 1) >= 4) return reactionsV4(clip, at);
  const made = clip.points > 0,
    out = [];
  if (clip.outcome === 'block') {
    if (clip.putback === 'made') out.push({ role: 'winner', kind: 'fist' }, { role: 'marker', kind: 'hips' });
    else out.push({ role: 'marker', kind: 'fist' }, { role: 'shooter', kind: 'hips' });
  } else if (clip.outcome === 'steal') out.push({ role: 'shooter', kind: 'hips' });
  else if (made) {
    out.push({
      role: 'shooter',
      kind: SHOTS[clip.kind]?.three ? 'three' : isDunk(clip.kind) ? 'flex' : 'fist',
    });
    if (clip.assisted) out.push({ role: 'helper', kind: 'clap' });
    out.push({ role: 'marker', kind: 'hips' });
  } else out.push({ role: 'shooter', kind: 'shake' });
  return out;
}

function reactionsV4(clip, at) {
  const made = clip.points > 0,
    out = [];
  if (clip.outcome === 'block') {
    if (clip.putback === 'made')
      out.push({ role: 'winner', kind: 'fist' }, { role: 'marker', kind: 'hipsBig' });
    else out.push({ role: 'marker', kind: 'fist' }, { role: 'shooter', kind: 'hipsBig' });
    return out;
  }
  if (clip.outcome === 'steal') return [{ role: 'shooter', kind: 'hipsBig' }];
  if (!made) return [{ role: 'shooter', kind: 'shakeBig' }];
  const own = SHOTS[clip.kind]?.three ? 'three' : isDunk(clip.kind) ? 'flex' : 'fist';
  out.push({ role: 'shooter', kind: own });
  // the teammates near the scorer, nearest first: the first for the five (a dunk's chest bump), the next claps
  const o = at?.o ?? 0,
    me = at?.pos?.[o],
    pair = own === 'flex' ? 'bump' : 'five',
    near = me
      ? [1, 2, 3, 4]
          .map(k => o + k)
          .map(slot => ({ slot, d: Math.hypot(at.pos[slot].x - me.x, at.pos[slot].z - me.z) }))
          .sort((a, b) => a.d - b.d)
      : [],
    mates = near.filter(m => m.d <= MATES).slice(0, 2),
    // how far each comes (to his reaction's distance from the scorer), and when the pair meets: after the scorer's own
    // moment, and once the teammate has had time to jog over (he sets off as the play resolves)
    reach = (m, kind) => Math.max(0, m.d - (PAIR[kind] || CLAP).gap),
    delay = mates[0]
      ? Math.max(REACTIONS[own], comeTime(reach(mates[0], pair)) - PAIR[pair].contact)
      : REACTIONS[own];
  if (mates[0]) {
    const slot = mates[0].slot;
    out.push(
      { role: 'shooter', kind: pair, delay, partner: { role: 'mate', slot } },
      { role: 'mate', slot, kind: pair, delay, partner: { role: 'shooter' }, reach: reach(mates[0], pair) },
    );
  }
  if (mates[1])
    out.push({
      role: 'mate',
      slot: mates[1].slot,
      kind: 'clap',
      delay: Math.max(delay, comeTime(reach(mates[1], 'clap')) - CLAP.contact),
      partner: { role: 'shooter' },
      reach: reach(mates[1], 'clap'),
    });
  // the passer claps where he is (unless he is one of those coming over)
  if (clip.assisted && !mates.some(m => m?.slot === o + 1)) out.push({ role: 'helper', kind: 'clap' });
  out.push({ role: 'marker', kind: 'hipsBig' });
  return out;
}

/* Where a teammate coming over is drawn (two-player reactions and the teammate who claps; units, world), `since` seconds
   after the play resolved: from his own spot (me = {x, z}, where the play puts him) toward the scorer (partner = {x, z}),
   stopping `gap` from him at the contact (`delay + contact`), and back to his own spot after his reaction ends, at a jog
   (COME) both ways. reach: the length of the trip (reactionsFor works it out from where the play ends); the share of it
   he has covered is applied to the way between them now. Along the line from the scorer to him, so he is never nearer
   the scorer than `gap`. */
export function reactionPlace(kind, since, delay, me, partner, reach = null) {
  const P = PAIR[kind] || CLAP,
    dx = me.x - partner.x,
    dz = me.z - partner.z,
    d = Math.hypot(dx, dz);
  if (d <= P.gap) return { x: me.x, z: me.z };
  const L = reach ?? d - P.gap,
    T = comeTime(L),
    arrive = delay + P.contact,
    back = delay + (REACTIONS[kind] || 0), // he sets off back when his reaction ends
    w = L <= 0 ? 0 : (since < back ? comeAt(L, since - (arrive - T)) : L - comeAt(L, since - back)) / L;
  if (w <= 0) return { x: me.x, z: me.z };
  const k = 1 - (w * (d - P.gap)) / d;
  return { x: partner.x + dx * k, z: partner.z + dz * k };
}

/* One reaction at `since` seconds, for a player at me = {x, z, yaw, y} (and the partner of a two-player reaction, at
   {x, z, y}): {hands, body, look, weight, face, lift} or null when over. face: the yaw toward the partner; lift: a hop. */
export function reactionFrame(kind, since, me, partner = null) {
  const dur = REACTIONS[kind];
  if (!dur || since < 0 || since > dur) return null;
  const c = Math.cos(me.yaw),
    s = Math.sin(me.yaw),
    W = p => [me.x + p[0] * c + p[2] * s, (me.y || 0) + p[1], me.z - p[0] * s + p[2] * c],
    D = p => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c],
    weight = sm(since / 0.15) * (1 - sm((since - (dur - 0.3)) / 0.3)),
    hand = (p, pole, flex = 0, pron = 0.3, grip = 0.35) => ({
      p: W(p),
      pole: pole ? D(pole) : null,
      flex,
      pron,
      grip,
      w: weight,
    }),
    hips = {
      R: hand([-0.27, 1.0, 0.0], [-1, 0, -0.2], -0.6, 1.2, 0.55),
      L: hand([0.27, 1.0, 0.0], [1, 0, -0.2], -0.6, 1.2, 0.55),
    };
  let hands = {},
    body = {},
    look = null;
  if (kind === 'fist') {
    // two quick pumps of the right fist, elbow bent
    const pump = Math.abs(Math.sin(clamp(since / 0.55) * Math.PI * 2));
    hands = { R: hand([-0.24, 1.22 + 0.5 * pump, 0.28], [-0.6, -0.8, 0.1], 0.6, 0.3, 1) };
    body = { lean: 0.06 * pump };
  } else if (kind === 'three') {
    hands = { R: hand([-0.14, 2.45, 0.12], [-0.8, 0, -0.3], -0.2, 0.3, 0.9) };
    look = W([0, 3.2, 3]);
  } else if (kind === 'flex') {
    hands = {
      R: hand([-0.42, 1.58, 0.06], [-0.4, -1, 0], 0.8, 0.3, 1),
      L: hand([0.42, 1.58, 0.06], [0.4, -1, 0], 0.8, 0.3, 1),
    };
    body = { lean: -0.1 * sm(since / 0.3) };
    look = W([0, 3.4, 2]);
  } else if (kind === 'clap') {
    const k = 0.5 + 0.5 * Math.cos(clamp((since - 0.15) / 0.7) * Math.PI * 4); // twice
    hands = {
      R: hand([-0.04 - 0.16 * k, 1.32, 0.34], [-1, -0.4, -0.3], 0, 1.4, 0.05),
      L: hand([0.04 + 0.16 * k, 1.32, 0.34], [1, -0.4, -0.3], 0, 1.4, 0.05),
    };
  } else if (kind === 'hips' || kind === 'shake') {
    hands = hips;
    const turn = kind === 'shake' ? Math.sin(clamp((since - 0.15) / 0.8) * Math.PI * 3) * 0.6 : 0;
    look = W([turn, 0.4, 2.2]); // eyes down at the floor, shaking his head on a miss
    body = { lean: 0.05 };
  } else if (kind === 'hipsBig' || kind === 'shakeBig') {
    // version 4: held HOLD at full; elbows out wide, shoulders slumped, the head right down (and shaken hard on a miss)
    const k = sm(since / 0.15) * (1 - sm((since - 0.15 - HOLD) / 0.3)),
      big = (p, pole) => ({ p: W(p), pole: D(pole), flex: -0.7, pron: 1.2, grip: 0.55, w: k });
    hands = { R: big([-0.3, 0.98, -0.03], [-1, 0.1, -0.35]), L: big([0.3, 0.98, -0.03], [1, 0.1, -0.35]) };
    const turn = kind === 'shakeBig' ? Math.sin(clamp((since - 0.15) / HOLD) * Math.PI * 3) * 1.0 : 0;
    look = W([turn, 0.05, 1.5]);
    body = { lean: 0.22, drop: 0.04 };
    return { hands, body, look, weight: k };
  } else if (kind === 'five' || kind === 'bump') {
    // two players: the partner (or, without one, a man a step ahead) and the way to him
    const q = partner || W([0, 0, PAIR[kind].gap]),
      px = q.x ?? q[0],
      pz = q.z ?? q[2],
      face = Math.atan2(px - me.x, pz - me.z),
      tc = PAIR[kind].contact;
    if (kind === 'five') {
      // one hand each, up high: both reach for the same point, beside the line between them (the side of the pair
      // nearer -x first, whichever of the two works it out), each with the hand on that side: his right and the other's
      // left, so both arms go up the same side and straight up between them
      const k = sm(since / 0.3) * (1 - sm((since - tc - 0.1) / (dur - tc - 0.1))),
        sc = ((me.scale || 1) + (q.scale || me.scale || 1)) / 2,
        first = me.x < px || (me.x === px && me.z <= pz),
        [ax, az, bx, bz] = first ? [me.x, me.z, px, pz] : [px, pz, me.x, me.z],
        d = Math.hypot(bx - ax, bz - az) || 1,
        n = [-(bz - az) / d, (bx - ax) / d],
        C = [
          (ax + bx) / 2 + n[0] * PAIR.five.side,
          (me.y || 0) + PAIR.five.hand * sc,
          (az + bz) / 2 + n[1] * PAIR.five.side,
        ],
        // his left, facing the partner: (cos face, -sin face)
        h = (C[0] - me.x) * Math.cos(face) - (C[2] - me.z) * Math.sin(face) > 0 ? 'L' : 'R',
        out = h === 'L' ? 1 : -1;
      hands = {
        [h]: {
          p: C,
          pole: D([out, -0.3, -0.3]),
          flex: -0.25,
          pron: 0.1,
          grip: 0.05,
          spread: 0.7,
          w: k,
        },
      };
      look = [C[0], C[1], C[2]];
      return { hands, body: { lean: -0.06 * k }, look, weight: k, face, lift: 0, hand: h };
    }
    // the chest bump: a hop into each other at the contact, chests out, arms back and out
    const k = sm(since / 0.25) * (1 - sm((since - (dur - 0.3)) / 0.3)),
      hop = Math.max(0, Math.sin(clamp((since - tc + 0.2) / 0.4) * Math.PI)),
      back = (p, pole) => ({ p: W(p), pole: D(pole), flex: -0.3, pron: 0.4, grip: 0.9, w: k });
    hands = { R: back([-0.42, 1.0, -0.34], [-1, 0, -0.6]), L: back([0.42, 1.0, -0.34], [1, 0, -0.6]) };
    look = [px, (me.y || 0) + 1.8, pz];
    return { hands, body: { lean: 0.36 * hop * k }, look, weight: k, face, lift: 0.22 * hop * k };
  }
  // a teammate who came over (the clap) turns to the scorer
  if (partner) return { hands, body, look, weight, face: Math.atan2(partner.x - me.x, partner.z - me.z) };
  return { hands, body, look, weight };
}
