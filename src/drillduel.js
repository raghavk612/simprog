// The half-court 1v1 drill. No DOM, rendering, random numbers or season state: inputs change a small local match.
// Positions and speeds use the same feet/seconds as shotphysics.js.
import { idealPower, meterAt, simulateShot, sampleAt, BALL_R, G } from './shotphysics.js';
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
  jumpWindup: 0.1,
  jumpFlight: 0.64,
  jumpRecovery: 0.42,
  jumpHeight: 1.55,
  handHeight: 6.82,
  handReach: 1.0,
  handRadius: 0.04,
});
export const SKILLS = Object.freeze({
  crossover: { duration: 0.4, cooldown: 2.4, reaction: 0.52 },
  spin: { duration: 0.58, cooldown: 3.2, reaction: 0.65 },
  stepback: { duration: 0.4, cooldown: 3.0, reaction: 0.75 },
  between: { duration: 0.44, cooldown: 2.1, reaction: 0.38 },
  behind: { duration: 0.56, cooldown: 3.4, reaction: 0.63 },
  hesitation: { duration: 0.68, cooldown: 3.6, reaction: 0.56 },
  pumpfake: { duration: 0.43, cooldown: 4.2, reaction: 0 },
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
    defender: { x: 0, z: 15.5, vx: 0, vz: 0, reaction: 0, jump: null },
    cooldowns: Object.fromEntries(Object.keys(SKILLS).map(key => [key, 0])),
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
  Object.assign(s.defender, {
    x: x + toward.x * 3.5,
    z: z + toward.z * 3.5,
    vx: 0,
    vz: 0,
    reaction: 0,
    jump: null,
  });
  s.phase = 'play';
  s.started = false;
  s.clock = DUEL.seconds;
  s.charge = 0;
  s.skill = s.attempt = s.result = null;
  for (const key of Object.keys(SKILLS)) s.cooldowns[key] = 0;
  return true;
}

const frontOfBall = s => {
  const p = s.player,
    d = s.defender,
    toRim = unit(-p.x, -p.z),
    toDefender = unit(d.x - p.x, d.z - p.z),
    front = clamp((toRim.x * toDefender.x + toRim.z * toDefender.z + 0.15) / 1.15, 0, 1);
  return front;
};

// The renderer uses this very same world palm point for the visible block reach. A jump has a planted gather,
// ballistic rise/fall, then a landing recovery; pressure alone is never enough to deflect a ball.
export function defenderReach(s) {
  const d = s.defender,
    j = d.jump,
    airborne = j ? (j.age - j.windup) / j.flight : -1,
    height = airborne > 0 && airborne < 1 ? 4 * DUEL.jumpHeight * airborne * (1 - airborne) : 0,
    phase = !j
      ? 'ground'
      : airborne < 0
        ? 'gather'
        : airborne < 0.5
          ? 'rise'
          : airborne < 1
            ? 'fall'
            : 'recovery',
    aim = j?.aim ?? unit(s.player.x - d.x, s.player.z - d.z);
  return {
    phase,
    height,
    progress: clamp(airborne, 0, 1),
    hand: { x: d.x + aim.x * DUEL.handReach, y: DUEL.handHeight + height, z: d.z + aim.z * DUEL.handReach },
    active: !!j && airborne > 0 && airborne < 1,
  };
}
export function defenderContact(s, ball) {
  const reach = defenderReach(s);
  return (
    reach.active &&
    frontOfBall(s) > 0.25 &&
    Math.hypot(ball.x - reach.hand.x, ball.y - reach.hand.y, ball.z - reach.hand.z) <=
      BALL_R + DUEL.handRadius
  );
}

// A trailing defender has no front contest. Landing after biting on a fake also leaves a real counter window.
export function pressure(s) {
  const p = s.player,
    d = s.defender,
    front = frontOfBall(s),
    recovery = defenderReach(s).phase === 'recovery' ? 0.18 : d.reaction > 0 ? 0.28 : 1;
  return clamp((5.7 - distance(p, d)) / 3.2, 0, 1) * front * recovery;
}

function beginJump(s, reason) {
  const d = s.defender;
  if (d.jump || d.reaction > 0 || frontOfBall(s) < 0.4 || distance(s.player, d) > 5.2) return false;
  const aim = unit(s.player.x - d.x, s.player.z - d.z);
  d.jump = {
    age: 0,
    windup: DUEL.jumpWindup,
    flight: DUEL.jumpFlight,
    recovery: DUEL.jumpRecovery,
    duration: DUEL.jumpWindup + DUEL.jumpFlight + DUEL.jumpRecovery,
    reason,
    aim,
    // Takeoff momentum is fixed; an airborne defender cannot swivel and chase a counter in midair.
    vx: aim.x * 0.75,
    vz: aim.z * 0.75,
  };
  d.vx = d.vz = 0;
  return true;
}

export function useSkill(s, name, direction = 0) {
  const def = SKILLS[name];
  if (!def || s.phase !== 'play' || s.skill || s.cooldowns[name] > 0) return false;
  const p = s.player,
    f = unit(-p.x, -p.z),
    side = direction ? Math.sign(direction) : -p.hand,
    right = { x: -f.z, z: f.x };
  let lateral = 0,
    forward = 0;
  if (name === 'stepback') {
    forward = -4.7;
  } else if (name === 'spin') [lateral, forward] = [3.8, 2.4];
  else if (name === 'crossover') [lateral, forward] = [4.1, 0.45];
  else if (name === 'between') [lateral, forward] = [2.55, 1.3];
  else if (name === 'behind') [lateral, forward] = [3.5, 0.85];
  else if (name === 'hesitation') [lateral, forward] = [0.8, 4.1];
  const fromHand = p.hand,
    toHand = ['crossover', 'between', 'behind'].includes(name) ? -fromHand : fromHand;
  s.skill = {
    name,
    age: 0,
    duration: def.duration,
    side,
    fromHand,
    toHand,
    dx: right.x * side * lateral + f.x * forward,
    dz: right.z * side * lateral + f.z * forward,
    back: name === 'behind' ? { x: -f.x * 1.15, z: -f.z * 1.15 } : null,
    read: false,
  };
  if (name === 'pumpfake') p.vx = p.vz = 0;
  s.cooldowns[name] = def.cooldown;
  s.started = true;
  // A move has to be sold close enough for the defender to react; spamming it on the far sideline does not stun them.
  if (!['hesitation', 'pumpfake'].includes(name) && distance(p, s.defender) < 6.5)
    s.defender.reaction = def.reaction;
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
  a.result = simulateShot({ spot: p, angle, power: ideal + error - a.contest * 0.7, aim });
}

function contactShot(s) {
  const a = s.attempt;
  if (!a.result || a.block || a.kind !== 'shot') return;
  // Keep the fixed 240Hz path spacing required by sampleAt, including where the deflected trajectory joins.
  const t = Math.max(0, Math.round((a.age - a.releaseAt) * 240) / 240);
  if (t > 0.35) return;
  const ball = sampleAt(a.result.path, t);
  if (!defenderContact(s, ball)) return;
  const hand = defenderReach(s).hand,
    away = unit(ball.x - s.defender.x, ball.z - s.defender.z),
    deflected = dropPath(ball, { x: away.x * 7, y: -4, z: away.z * 7 }),
    prefix = a.result.path.filter(p => p.t < t - 1e-7),
    events = a.result.events.filter(e => e.t < t);
  a.block = { t, ball: { x: ball.x, y: ball.y, z: ball.z }, hand: { ...hand } };
  a.result = {
    ...deflected,
    path: [...prefix, ...deflected.path.map(p => ({ ...p, t: p.t + t }))],
    events: [...events, { type: 'block', t }, ...deflected.events.map(e => ({ ...e, t: e.t + t }))],
    flight: t + deflected.flight,
  };
}
function resolve(s, result) {
  if (s.phase === 'result' || s.phase === 'complete') return;
  s.result = result;
  s.outcomes.push(!!result.made);
  if (result.made) s.made++;
  s.phase = s.outcomes.length === DUEL.total ? 'complete' : 'result';
  s.skill = null;
  s.player.vx = s.player.vz = 0;
  if (!s.defender.jump) s.defender.vx = s.defender.vz = 0;
}

function advanceJump(d, dt) {
  const j = d.jump;
  j.age += dt;
  const inAir = j.age > j.windup && j.age < j.windup + j.flight;
  d.vx = inAir ? j.vx : 0;
  d.vz = inAir ? j.vz : 0;
  if (j.age >= j.duration) d.jump = null;
}

function step(s, input, dt) {
  if (s.phase === 'result' || s.phase === 'complete') {
    // A buzzer can end a possession mid-jump. Finish only that landing; inputs, clock, cooldowns and scoring stay locked.
    const d = s.defender;
    if (d.jump) {
      advanceJump(d, dt);
      d.x += d.vx * dt;
      d.z += d.vz * dt;
      bound(d);
    }
    return;
  }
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
      speed = s.phase === 'charge' || s.skill?.name === 'pumpfake' ? 0 : DUEL.speed * (s.skill ? 0.25 : 1),
      blend = 1 - Math.exp(-12 * dt);
    p.vx += ((mx / len) * speed - p.vx) * blend;
    p.vz += ((mz / len) * speed - p.vz) * blend;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    if (s.skill) {
      const sk = s.skill,
        progress = age => {
          const u = clamp(age / sk.duration, 0, 1);
          return sk.name === 'hesitation' ? smooth((u - 0.35) / 0.65) : smooth(u);
        },
        before = progress(sk.age),
        beforeArc = Math.sin(Math.PI * clamp(sk.age / sk.duration, 0, 1));
      sk.age += dt;
      const moved = progress(sk.age) - before,
        arc = Math.sin(Math.PI * clamp(sk.age / sk.duration, 0, 1)) - beforeArc;
      p.x += sk.dx * moved + (sk.back?.x ?? 0) * arc;
      p.z += sk.dz * moved + (sk.back?.z ?? 0) * arc;
      if (!sk.read && sk.name === 'pumpfake' && sk.age >= 0.13) {
        sk.read = true;
        beginJump(s, 'pumpfake');
      } else if (!sk.read && sk.name === 'hesitation' && sk.age >= sk.duration * 0.35) {
        sk.read = true;
        if (distance(p, d) < 6.5) d.reaction = SKILLS.hesitation.reaction;
      }
      if (sk.age >= sk.duration) {
        p.hand = sk.toHand;
        s.skill = null;
      }
    }
    bound(p);
  }
  if (s.attempt && !s.attempt.jumpRead && s.attempt.age >= s.attempt.releaseAt - 0.16) {
    s.attempt.jumpRead = true;
    beginJump(s, s.attempt.kind);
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
    if (d.jump) {
      advanceJump(d, dt);
    } else {
      d.vx = len ? ((to.x / len) * step) / dt : 0;
      d.vz = len ? ((to.z / len) * step) / dt : 0;
    }
    d.x += d.vx * dt;
    d.z += d.vz * dt;
    bound(d);
    // A skill must go around the defender. Neither actor can walk straight through the other.
    const apart = distance(p, d),
      spacing = d.jump ? 1.9 : DUEL.spacing;
    if (apart < spacing) {
      const n = unit(p.x - d.x, p.z - d.z),
        shift = spacing - apart;
      if (s.phase === 'play') {
        p.x += n.x * shift * (d.jump ? 1 : 0.55);
        p.z += n.z * shift * (d.jump ? 1 : 0.55);
        d.x -= n.x * shift * (d.jump ? 0 : 0.45);
        d.z -= n.z * shift * (d.jump ? 0 : 0.45);
        bound(p);
      } else {
        d.x -= n.x * shift;
        d.z -= n.z * shift;
      }
      bound(d);
      // If a boundary stopped the defender's half of the separation, the ball handler takes the remainder.
      // Otherwise a sustained drive could squeeze both actors into the same baseline point.
      if (s.phase === 'play') {
        const remaining = spacing - distance(p, d);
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
      contactShot(s);
      const r = a.result,
        end = r.made ? r.scoreT + 0.65 : Math.min(r.flight, 2.6);
      if (a.age - a.releaseAt >= end) resolve(s, r);
    }
  }
}
export function updateDuel(s, input = {}, dt = 0) {
  if (!Number.isFinite(dt) || dt <= 0) return s;
  if ((s.phase === 'result' || s.phase === 'complete') && !s.defender.jump) return s;
  // Bounded substeps make AI/collisions stable on a slow phone, and a paused tab cannot consume a possession.
  let left = Math.min(dt, 0.1);
  while (left > 1e-8) {
    const part = Math.min(1 / 120, left);
    step(s, input, part);
    left -= part;
    if ((s.phase === 'result' || s.phase === 'complete') && !s.defender.jump) break;
  }
  return s;
}
