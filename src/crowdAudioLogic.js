// What the crowd's sound does (the seated fans you see are src/crowd.js), as pure functions (no Web Audio here;
// tests/crowdAudioLogic.test.js covers them): how loud the gym is (crowdTarget, smoothed and held to six bed levels
// with hysteresis), which reaction a play gets (crowdReaction), what each playback speed lets through, and the variety
// rules (ReactionPicker, layerPlan) that keep two reactions in a row from sounding the same. src/crowdAudio.js plays
// what these decide. The numbers are tuning starting points set by ear
// (docs/superpowers/reports/2026-11-30-crowd-audio-research.md), not measurements.
//
// "Fans" are the crowd's own team: the venue's. At home that is the Kangs ('home' in the clips); at an away game it is the
// opponents ('away'), with a few travelling Kangs fans. margin is always the Kangs' (home minus away).

export const BED_LEVELS = 6; // hush, murmur, buzz, loud, roar, frenzy
export const LEVEL_NAMES = ['hush', 'murmur', 'buzz', 'loud', 'roar', 'frenzy'];
export const REACTION_KEYS = ['cheer', 'roar', 'groan', 'oooh', 'aww', 'applause', 'chant'];
export const GAME_POSSESSIONS = 64; // engine.js possession(): the game ends after possession 64 (more if tied)

const clamp01 = v => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => {
  const k = clamp01((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};

// Seeded random numbers (mulberry32): the same seed always gives the same crowd.
export function rngFrom(seed = 1) {
  let a = seed >>> 0 || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* How excited the crowd should be, 0..1: a floor (higher in its own gym), closeness times time pressure (late and close
   is loudest; the last two minutes are steepest), a run by the fans' team, and a big-play spike. Blowouts go quiet.
   reduced (the reduced-motion setting) halves the swings around a calm middle and ignores spikes. */
export function crowdTarget({
  venueHome = true,
  margin = 0,
  played = 0,
  total = GAME_POSSESSIONS,
  run = 0,
  spike = 0,
  reduced = false,
} = {}) {
  const gap = Math.abs(margin),
    fanRun = venueHome ? run : -run,
    u = clamp01(played / total),
    close = clamp01(1 - gap / 12),
    pressure = 0.15 + 0.45 * u * u + 0.4 * smoothstep(0.85, 1, u),
    blowout = 0.12 * clamp01((gap - 15) / 10),
    momentum = 0.15 * clamp01(fanRun / 10) - 0.05 * clamp01(-fanRun / 10);
  let v = (venueHome ? 0.3 : 0.22) + 0.5 * close * pressure - blowout + momentum;
  if (reduced) return clamp01(0.3 + (v - 0.3) * 0.5);
  return clamp01(v + 0.3 * clamp01(spike));
}

// The bed level for an intensity, moving from the level it is at: it climbs a level only once clearly past the line
// (by the hysteresis h) and drops only once clearly under it, so it never flutters on a line.
export function nextLevel(value, level, h = 0.04) {
  let L = Math.max(0, Math.min(BED_LEVELS - 1, level | 0));
  while (L < BED_LEVELS - 1 && value >= (L + 1) / BED_LEVELS + h) L++;
  while (L > 0 && value < L / BED_LEVELS - h) L--;
  return L;
}

// One step of smoothing toward the target: fast attack (about 0.7 s), slow release (about 6 s).
export function smoothIntensity(prev, target, dt, { attack = 0.7, release = 6 } = {}) {
  if (target === prev) return prev;
  const tau = target > prev ? attack : release;
  return prev + (target - prev) * (1 - Math.exp(-Math.max(0, dt) / tau));
}

// A run: the Kangs' unanswered points (positive) or the visitors' (negative), fading a little with every play.
export function updateRun(run, team, points) {
  const r = run * 0.85;
  if (!points) return r;
  const s = team === 'home' ? 1 : -1;
  return r * s >= 0 ? r + s * points : s * points;
}
export const decaySpike = (spike, dt, tau = 4) => spike * Math.exp(-Math.max(0, dt) / tau);

const layer = (key, gainDb, delay = 0) => ({ key, gainDb, delay });
const reaction = (size, layers, extra = {}) => ({ size, spike: 0, layers, ...extra });

/* What the crowd does for an event, or null for (near) silence. Gains are dB under a full roar (0). size gates it by
   playback speed (allowedAtSpeed); spike lifts the bed for a few seconds; bed.duckDb dips the bed (seconds 0: until the
   game resumes); buzzer marks the quarter and game ends, which play at any speed.
   Events: play {team (the offence), outcome made|miss|block|steal, three, dunk, andOne, putback, points},
   foul {team (who fouled)}, freeThrowStart {team}, freeThrow {team, made}, timeout, quarterEnd, final, defense (the
   visitors bring the ball up: the student section's moment).
   ctx: {venueHome, margin (Kangs' score minus visitors', after the event), played, total, level (bed level)}. */
export function crowdReaction(ev, ctx = {}) {
  const { venueHome = true, margin = 0, played = 0, total = GAME_POSSESSIONS, level = 0 } = ctx;
  const fanMargin = venueHome ? margin : -margin,
    ours = team => (team === 'home') === venueHome,
    lateClose = played / total >= 0.875 && Math.abs(margin) <= 3,
    kangs = team => team === 'home';
  switch (ev?.type) {
    case 'play': {
      const { team, outcome } = ev,
        big = !!(ev.three || ev.dunk || ev.andOne);
      if (outcome === 'made') {
        if (ours(team)) {
          const before = fanMargin - (ev.points || 0);
          if (lateClose && before <= 0 && fanMargin >= 0)
            return reaction('big', [layer('roar', 0), layer('applause', -3, 0.3)], { spike: 1 }); // go-ahead or tying
          if (big) return reaction('big', [layer('roar', -1), layer('applause', -6, 0.4)], { spike: 0.6 });
          return reaction('small', [layer('cheer', -8)], { spike: 0.15 });
        }
        if (big) {
          const r = reaction('medium', [layer('groan', -8)]);
          if (kangs(team)) r.layers.push(layer('cheer', -14, 0.1)); // the travelling fans
          return r;
        }
        return lateClose ? reaction('small', [layer('groan', -12)]) : null;
      }
      if (outcome === 'miss') {
        if (ours(team)) {
          if (lateClose) return reaction('medium', [layer('oooh', -6)]);
          return ev.three ? reaction('small', [layer('oooh', -10)]) : null;
        }
        return lateClose ? reaction('small', [layer('applause', -10)]) : null; // a stop
      }
      if (outcome === 'block') {
        // the offence's shot was blocked; a putback is the offence winning the loose ball back and scoring
        if (ours(team))
          return ev.putback === 'made'
            ? reaction('medium', [layer('cheer', -6)], { spike: 0.2 })
            : reaction('medium', [layer('oooh', -6)]);
        return ev.putback === 'made'
          ? reaction('small', [layer('groan', -10)])
          : reaction('medium', [layer('cheer', -3), layer('applause', -10, 0.35)], { spike: 0.4 });
      }
      if (outcome === 'steal')
        return ours(team)
          ? reaction('small', [layer('aww', -8)])
          : reaction('medium', [layer('cheer', -5)], { spike: 0.35 });
      return null;
    }
    case 'foul': // a call against the fans' team is jeered
      return ours(ev.team) ? reaction('small', [layer('aww', -8)]) : reaction('small', [layer('cheer', -10)]);
    case 'freeThrowStart': // the gym hushes for its own shooter
      return ours(ev.team) ? reaction('small', [], { bed: { duckDb: -8, seconds: 2.5 } }) : null;
    case 'freeThrow':
      if (ours(ev.team)) return reaction('small', [layer(ev.made ? 'cheer' : 'aww', -10)]);
      return ev.made ? null : reaction('small', [layer('cheer', -10)]);
    case 'timeout':
      return reaction('small', [], { bed: { duckDb: -6, seconds: 0 } });
    case 'quarterEnd':
      if (fanMargin < 0) return reaction('small', [layer('groan', -10)], { buzzer: true });
      return reaction(fanMargin > 0 ? 'medium' : 'small', [layer('applause', fanMargin > 0 ? -6 : -10)], {
        buzzer: true,
      });
    case 'final':
      return fanMargin > 0
        ? reaction('big', [layer('roar', -2), layer('applause', -3, 0.5)], { buzzer: true, spike: 1 })
        : reaction('big', [layer('groan', -4), layer('applause', -14, 1.2)], { buzzer: true });
    case 'defense':
      return venueHome && level >= 4 ? reaction('chant', [layer('chant', -8)]) : null;
    default:
      return null;
  }
}

/* Playback speed: at 1x (or slower) everything plays; at 2x medium and big reactions; at 4x big ones; above that none,
   only the buzzers. The student section is a 1x touch. Nothing is ever pitch-shifted or stretched to match a speed. */
export function allowedAtSpeed(size, speed = 1, buzzer = false) {
  if (buzzer) return true;
  if (speed <= 1) return true;
  if (size === 'chant') return false;
  if (speed <= 2) return size === 'medium' || size === 'big';
  if (speed <= 4) return size === 'big';
  return false;
}
// The bed follows the game up to 4x; faster, it holds a quiet, steady murmur.
export const bedAtSpeed = speed =>
  speed > 4 ? { follow: false, level: 1, gainDb: -12 } : { follow: true, level: null, gainDb: 0 };

// A reaction's gain: its table gain, a little louder in an excited gym (never above a full roar); reduced dynamics caps
// it at -6 dB and narrows the swing.
export function reactionGainDb(baseDb, intensity, reduced = false) {
  if (reduced) {
    const cap = Math.min(baseDb, -6);
    return Math.min(cap, cap + (intensity - 0.5) * 3);
  }
  return Math.min(0, baseDb + (intensity - 0.5) * 6);
}

const COOLDOWNS = { cheer: 0.9, roar: 2.5, groan: 1.2, oooh: 1.2, aww: 1.2, applause: 1.5, chant: 45 };
/* Which pre-rendered variants of a reaction play: never one of the last few used, and each kind waits its cooldown
   (seconds) before it plays again. */
export class ReactionPicker {
  constructor({ rng = Math.random, pool = 6, noRepeat = 3, cooldowns = COOLDOWNS } = {}) {
    Object.assign(this, { rng, pool, noRepeat, cooldowns });
    this.last = {};
    this.recent = {};
  }
  ready(key, now) {
    const t = this.last[key];
    return t === undefined || now - t >= (this.cooldowns[key] ?? 1);
  }
  take(key, now, count = 1) {
    const recent = (this.recent[key] ??= []),
      held = recent.slice(-this.noRepeat),
      free = [...Array(this.pool).keys()].filter(i => !held.includes(i));
    for (let i = free.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [free[i], free[j]] = [free[j], free[i]];
    }
    const got = free.slice(0, Math.max(1, count));
    recent.push(...got);
    if (recent.length > 16) recent.splice(0, recent.length - 16);
    this.last[key] = now;
    return got;
  }
}

const LENGTHS = { cheer: 1.6, roar: 3.2, groan: 1.4, oooh: 1.2, aww: 0.9, applause: 3, chant: 6.5 };
/* How one reaction is voiced: how many pre-rendered groups of voices (layers) sound together, each starting 0-250 ms
   apart, a little quieter or louder, and held for its own length before it fades. */
export function layerPlan(key, size, rng = Math.random) {
  const n =
    key === 'chant'
      ? 1
      : size === 'big'
        ? 2 + (rng() < 0.5 ? 1 : 0)
        : size === 'medium'
          ? 1 + (rng() < 0.7 ? 1 : 0)
          : 1 + (rng() < 0.35 ? 1 : 0);
  return Array.from({ length: n }, (_, i) => ({
    delay: i === 0 ? rng() * 0.08 : rng() * 0.25,
    gainDb: -(i === 0 ? rng() * 2 : 1 + rng() * 5),
    length: (LENGTHS[key] ?? 1.5) * (0.7 + rng() * 0.6),
  }));
}
