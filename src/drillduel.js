// The half-court 1v1 drill. No DOM, rendering, random numbers or season state: inputs change a small local match.
// Positions and speeds use the same feet/seconds as shotphysics.js.
import { idealPower, meterAt, simulateShot, BALL_R, G } from './shotphysics.js';
import { RISE } from './drillshot.js';

export const DUEL = Object.freeze({
  total: 4,
  need: 2,
  seconds: 20,
  speed: 9.2,
  defenderSpeed: 7.8,
  x: 20,
  zMin: 1.75,
  zMax: 27,
  spacing: 2.2,
  dunkRange: 4.4,
  target: 65,
  sweet: 8,
  dunkRelease: 0.53,
});
export const SKILLS = Object.freeze({
  crossover: { duration: 0.4, cooldown: 2.4, reaction: 0.52 },
  spin: { duration: 0.58, cooldown: 3.2, reaction: 0.65 },
  stepback: { duration: 0.4, cooldown: 3.0, reaction: 0.75 },
});
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = t => ((t = clamp(t, 0, 1)), t * t * (3 - 2 * t));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const unit = (x, z) => {
  const n = Math.hypot(x, z);
  return n > 1e-8 ? { x: x / n, z: z / n } : { x: 0, z: -1 };
};
const bound = p => {
  p.x = clamp(p.x, -DUEL.x, DUEL.x);
  p.z = clamp(p.z, DUEL.zMin, DUEL.zMax);
};

export function createDuel({ assist = false } = {}) {
  const s = {
    phase: 'result',
    possession: -1,
    made: 0,
    outcomes: [],
    clock: DUEL.seconds,
    elapsed: 0,
    started: false,
    assist,
    player: { x: 0, z: 19, vx: 0, vz: 0, hand: -1 },
    defender: { x: 0, z: 15.5, vx: 0, vz: 0, reaction: 0 },
    cooldowns: { crossover: 0, spin: 0, stepback: 0 },
    skill: null,
    charge: 0,
    attempt: null,
    result: null,
  };
  nextPossession(s);
  return s;
}

export function nextPossession(s) {
  if (s.phase !== 'result' || s.outcomes.length >= DUEL.total) return false;
  s.possession++;
  const starts = [0, -7, 7, 0],
    x = starts[s.possession],
    z = s.possession === 3 ? 22 : 19,
    toward = unit(-x, -z);
  Object.assign(s.player, { x, z, vx: 0, vz: 0, hand: -1 });
  Object.assign(s.defender, { x: x + toward.x * 3.5, z: z + toward.z * 3.5, vx: 0, vz: 0, reaction: 0 });
  s.phase = 'play';
  s.started = false;
  s.clock = DUEL.seconds;
  s.charge = 0;
  s.skill = s.attempt = s.result = null;
  for (const key of Object.keys(SKILLS)) s.cooldowns[key] = 0;
  return true;
}

// A defender behind the ball handler cannot contest as if they were guarding the shot from the front.
export function pressure(s) {
  const p = s.player,
    d = s.defender,
    toRim = unit(-p.x, -p.z),
    toDefender = unit(d.x - p.x, d.z - p.z),
    front = clamp((toRim.x * toDefender.x + toRim.z * toDefender.z + 0.15) / 1.15, 0, 1),
    recovery = d.reaction > 0 ? 0.28 : 1;
  return clamp((5.7 - distance(p, d)) / 3.2, 0, 1) * front * recovery;
}

export function useSkill(s, name, direction = 0) {
  const def = SKILLS[name];
  if (!def || s.phase !== 'play' || s.skill || s.cooldowns[name] > 0) return false;
  const p = s.player,
    f = unit(-p.x, -p.z),
    side = direction ? Math.sign(direction) : -p.hand,
    right = { x: -f.z, z: f.x };
  let dx, dz;
  if (name === 'stepback') {
    dx = -f.x * 4.7;
    dz = -f.z * 4.7;
  } else {
    const lateral = name === 'spin' ? 3.8 : 4.1,
      forward = name === 'spin' ? 2.4 : 0.45;
    dx = right.x * side * lateral + f.x * forward;
    dz = right.z * side * lateral + f.z * forward;
    p.hand = side;
  }
  s.skill = { name, age: 0, duration: def.duration, side, dx, dz };
  s.cooldowns[name] = def.cooldown;
  s.started = true;
  // A move has to be sold close enough for the defender to react; spamming it on the far sideline does not stun them.
  if (distance(p, s.defender) < 6.5) s.defender.reaction = def.reaction;
  return true;
}

export function startCharge(s) {
  if (s.phase !== 'play' || s.skill) return false;
  s.phase = 'charge';
  s.started = true;
  s.charge = 0;
  s.player.vx = s.player.vz = 0;
  return true;
}
export function cancelCharge(s) {
  if (s.phase !== 'charge') return false;
  s.phase = 'play';
  s.charge = 0;
  return true;
}
export function releaseShot(s) {
  if (s.phase !== 'charge') return false;
  if (s.charge < 0.12) return cancelCharge(s) && false;
  s.phase = 'shot';
  s.attempt = {
    kind: 'shot',
    age: 0,
    releaseAt: RISE,
    meter: meterAt(s.charge),
    crouch: smooth(s.charge / 0.5),
    spot: { x: s.player.x, z: s.player.z },
    result: null,
  };
  return true;
}
export function tryDunk(s) {
  if (s.phase !== 'play' || s.skill) return 'busy';
  if (Math.hypot(s.player.x, s.player.z) > DUEL.dunkRange) return 'range';
  if (pressure(s) > 0.55) return 'guarded';
  s.started = true;
  s.phase = 'dunk';
  s.player.vx = s.player.vz = 0;
  s.attempt = {
    kind: 'dunk',
    age: 0,
    releaseAt: DUEL.dunkRelease,
    spot: { x: s.player.x, z: s.player.z },
    result: null,
  };
  return 'ok';
}

// A stopped/blocked ball still travels under gravity and bounces. No probability roll or invisible made/missed swap.
function dropPath(start, velocity, made = false) {
  const dt = 1 / 240,
    p = { ...start },
    v = { ...velocity },
    path = [{ ...p, t: 0 }],
    events = [];
  let scoreT = null,
    floorT = null;
  for (let t = dt; t <= 1.8; t += dt) {
    const before = p.y;
    v.y -= G * dt;
    for (const axis of ['x', 'y', 'z']) p[axis] += v[axis] * dt;
    if (made && scoreT === null && before >= 10 && p.y < 10 && Math.hypot(p.x, p.z) < 0.5) {
      scoreT = t;
      events.push({ type: 'net', t });
    }
    if (p.y < BALL_R) {
      p.y = BALL_R;
      v.y = Math.abs(v.y) * 0.35;
      v.x *= 0.7;
      v.z *= 0.7;
      if (floorT === null) {
        floorT = t;
        events.push({ type: 'floor', t });
      }
    }
    path.push({ ...p, t });
    if (floorT !== null && t > floorT + 0.5) break;
  }
  return {
    made: scoreT !== null,
    reason: made ? 'dunk' : 'blocked',
    path,
    events,
    scoreT,
    flight: path.at(-1).t,
  };
}
function launch(s) {
  const a = s.attempt;
  if (a.kind === 'dunk') {
    a.result = dropPath({ x: 0, y: 10.65, z: 0 }, { x: 0, y: -5, z: 0 }, true);
    return;
  }
  a.contest = pressure(s);
  const p = a.spot,
    dist = Math.hypot(p.x, p.z),
    angle = dist < 7 ? 75 : dist < 12 ? 62 : 55,
    ideal = idealPower(dist, angle),
    error = (a.meter - DUEL.target) * (s.assist ? 0.12 : 0.18),
    aim = a.contest * 2.4 * (s.defender.x >= p.x ? -1 : 1);
  if (a.contest > 0.91 && distance(p, s.defender) < 2.75) {
    a.result = dropPath({ x: p.x, y: 7.4, z: p.z - 0.5 }, { x: (p.x >= 0 ? 1 : -1) * 5, y: 1, z: 5 });
  } else {
    a.result = simulateShot({ spot: p, angle, power: ideal + error - a.contest * 0.7, aim });
  }
}
function resolve(s, result) {
  if (s.phase === 'result' || s.phase === 'complete') return;
  s.result = result;
  s.outcomes.push(!!result.made);
  if (result.made) s.made++;
  s.phase = s.outcomes.length === DUEL.total ? 'complete' : 'result';
  s.player.vx = s.player.vz = 0;
}

function step(s, input, dt) {
  s.elapsed += dt;
  for (const key of Object.keys(SKILLS)) s.cooldowns[key] = Math.max(0, s.cooldowns[key] - dt);
  const p = s.player,
    d = s.defender,
    mx = Number.isFinite(input.x) ? clamp(input.x, -1, 1) : 0,
    mz = Number.isFinite(input.z) ? clamp(input.z, -1, 1) : 0;
  if ((mx || mz) && s.phase === 'play') s.started = true;
  d.reaction = Math.max(0, d.reaction - dt);
  if (s.phase === 'play' || s.phase === 'charge') {
    if (s.started) s.clock = Math.max(0, s.clock - dt);
    if (s.clock === 0) {
      resolve(s, { made: false, reason: 'timeout' });
      return;
    }
    if (s.phase === 'charge') s.charge += dt;
    const len = Math.max(1, Math.hypot(mx, mz)),
      speed = s.phase === 'charge' ? 0 : DUEL.speed * (s.skill ? 0.25 : 1),
      blend = 1 - Math.exp(-12 * dt);
    p.vx += ((mx / len) * speed - p.vx) * blend;
    p.vz += ((mz / len) * speed - p.vz) * blend;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    if (s.skill) {
      const sk = s.skill,
        before = smooth(sk.age / sk.duration);
      sk.age += dt;
      const moved = smooth(sk.age / sk.duration) - before;
      p.x += sk.dx * moved;
      p.z += sk.dz * moved;
      if (sk.age >= sk.duration) s.skill = null;
    }
    bound(p);
  }
  if (['play', 'charge', 'shot', 'dunk'].includes(s.phase) && s.started) {
    const f = unit(-p.x, -p.z),
      gap = s.phase === 'charge' || s.phase === 'shot' ? 1.9 : 3.0,
      target = { x: p.x + f.x * gap + p.vx * 0.1, z: p.z + f.z * gap + p.vz * 0.1 },
      to = { x: target.x - d.x, z: target.z - d.z },
      len = Math.hypot(to.x, to.z),
      // A controlled closeout is slower than chasing a drive. Recovering at full sprint during the whole charge
      // erased every stepback before the player could release even a perfectly timed shot.
      speed =
        d.reaction > 0 ? 1.4 : s.phase === 'charge' ? 3.4 : s.phase === 'shot' ? 1.2 : DUEL.defenderSpeed,
      step = Math.min(len, speed * dt);
    d.vx = len ? ((to.x / len) * step) / dt : 0;
    d.vz = len ? ((to.z / len) * step) / dt : 0;
    d.x += d.vx * dt;
    d.z += d.vz * dt;
    bound(d);
    // A skill must go around the defender. Neither actor can walk straight through the other.
    const apart = distance(p, d);
    if (apart < DUEL.spacing) {
      const n = unit(p.x - d.x, p.z - d.z),
        shift = DUEL.spacing - apart;
      if (s.phase === 'play') {
        p.x += n.x * shift * 0.55;
        p.z += n.z * shift * 0.55;
        d.x -= n.x * shift * 0.45;
        d.z -= n.z * shift * 0.45;
        bound(p);
      } else {
        d.x -= n.x * shift;
        d.z -= n.z * shift;
      }
      bound(d);
      // If a boundary stopped the defender's half of the separation, the ball handler takes the remainder.
      // Otherwise a sustained drive could squeeze both actors into the same baseline point.
      if (s.phase === 'play') {
        const remaining = DUEL.spacing - distance(p, d);
        if (remaining > 0) {
          p.x += n.x * remaining;
          p.z += n.z * remaining;
          bound(p);
        }
      }
    }
  }
  if (s.phase === 'shot' || s.phase === 'dunk') {
    const a = s.attempt;
    a.age += dt;
    if (a.age >= a.releaseAt && !a.result) launch(s);
    if (a.result) {
      const r = a.result,
        end = r.made ? r.scoreT + 0.65 : Math.min(r.flight, 2.6);
      if (a.age - a.releaseAt >= end) resolve(s, r);
    }
  }
}
export function updateDuel(s, input = {}, dt = 0) {
  if (s.phase === 'result' || s.phase === 'complete' || !Number.isFinite(dt) || dt <= 0) return s;
  // Bounded substeps make AI/collisions stable on a slow phone, and a paused tab cannot consume a possession.
  let left = Math.min(dt, 0.1);
  while (left > 1e-8) {
    const part = Math.min(1 / 120, left);
    step(s, input, part);
    left -= part;
    if (s.phase === 'result' || s.phase === 'complete') break;
  }
  return s;
}
