// The crowd's sound, filled sample by sample into Float32Arrays: no Web Audio here, so the same code runs in node (tests,
// the listening samples in scripts/crowd-samples.mjs) and in the browser's worker (src/crowdAudioWorker.js), off the main
// thread. Every sound is a seeded recipe, so a seed always gives the same buffer.
//
// Nothing here is a voice. An earlier version built voices (a sawtooth through vowel formants with syllable envelopes),
// and they were heard as single people saying "ay", "say", "us". A gym full of people is made instead of what never
// resolves into one person: hundreds of very short, heavily overlapped noise grains a second, each through its own broad
// band-pass somewhere between about 200 Hz and 3 kHz (no two-peak formant pattern, no pitch), over a pink-noise mass
// whose band drifts slowly, and a low room rumble. Reactions are broadband swells of the same material: a cheer or a roar
// is pink noise whose band-pass rises and whose top end lifts as it swells (with a few finger whistles), a groan, "oooh"
// or "aww" is a swell whose band falls or bends, darker. Applause is a population of independent clappers (each clap a
// short noise burst through its own resonance, after the ClaPD model). tests/crowdAudioSynth.test.js checks that every
// window is smooth noise (no harmonics, no formants). Buffers are normalised to a loudness per kind and softly held under
// the crowd limiter's threshold, so no single buffer can make it act.
import { rngFrom, BED_LEVELS } from './crowdAudioLogic.js';

export const SYNTH_RATE = 24000; // the crowd lives between about 100 Hz and 6 kHz; 24 kHz keeps the fill cheap
export const LIMITER_THRESHOLD_DB = -6; // src/crowdAudio.js's limiter (a DynamicsCompressorNode) starts here
export const BED_LOOPS = [6.3, 8.9]; // seconds: two loops of different lengths play together, so the pair never repeats
const XFADE = 1.2; // seconds of the loop's tail crossfaded into its head
const KNEE = 10 ** (-9 / 20),
  CEIL = 10 ** (LIMITER_THRESHOLD_DB / 20) * 0.98,
  BLOCK = 32,
  TAU = Math.PI * 2;

export const rms = a => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * a[i];
  return Math.sqrt(s / Math.max(1, a.length));
};
export const peak = a => {
  let p = 0;
  for (let i = 0; i < a.length; i++) p = Math.max(p, Math.abs(a[i]));
  return p;
};
// Roughly normal random numbers (the sum of four uniforms), mean 0, deviation 1.
const gauss = rng => (rng() + rng() + rng() + rng() - 2) * Math.sqrt(3);
const between = (rng, lo, hi) => lo + (hi - lo) * rng();

class Biquad {
  constructor() {
    this.b0 = this.b2 = this.a1 = this.a2 = 0;
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }
  // Band-pass with a 0 dB peak (RBJ cookbook).
  bandpass(f, q, rate) {
    const w = (TAU * Math.min(f, rate * 0.45)) / rate,
      al = Math.sin(w) / (2 * q),
      a0 = 1 + al;
    this.b0 = al / a0;
    this.b2 = -al / a0;
    this.a1 = (-2 * Math.cos(w)) / a0;
    this.a2 = (1 - al) / a0;
  }
  run(x) {
    const y = this.b0 * x + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}
const onePole = (f, rate) => 1 - Math.exp((-TAU * f) / rate);
// Loudness: scale to an RMS (dBFS) or until the peaks reach -7.5 dBFS, whichever is quieter, then hold any peak softly under
// the limiter threshold (linear to -9 dBFS, then a tanh curve that never reaches the ceiling).
function finish(a, db) {
  const r = rms(a),
    p = peak(a);
  if (r > 0) {
    // to the loudness, unless that would push the peaks past -7.5 dBFS (then the peaks set it: no squashing)
    const g = Math.min(10 ** (db / 20) / r, 10 ** (-7.5 / 20) / p);
    for (let i = 0; i < a.length; i++) a[i] *= g;
  }
  const span = CEIL - KNEE;
  for (let i = 0; i < a.length; i++) {
    const x = a[i],
      m = Math.abs(x);
    if (m > KNEE) a[i] = Math.sign(x) * (KNEE + span * Math.tanh((m - KNEE) / span));
  }
  return a;
}
// Short fades so a one-shot starts and ends at rest.
function edges(a, rate, fadeIn = 0.01, fadeOut = 0.05) {
  const ni = Math.max(1, Math.round(fadeIn * rate)),
    no = Math.max(1, Math.round(fadeOut * rate));
  for (let i = 0; i < ni && i < a.length; i++) a[i] *= i / ni;
  for (let i = 0; i < no && i < a.length; i++) a[a.length - 1 - i] *= i / no;
  a[0] = 0;
  a[a.length - 1] = 0;
  return a;
}

// Pink noise (Paul Kellet's economy filter): equal energy per octave, as a crowd's mass roughly is.
function pinkSource(rng) {
  let b0 = 0,
    b1 = 0,
    b2 = 0;
  return () => {
    const w = rng() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.963 * b1 + w * 0.2965164;
    b2 = 0.57 * b2 + w * 1.0526913;
    return (b0 + b1 + b2 + w * 0.1848) * 0.25;
  };
}

/* Grains: from `from` to `to` seconds, a Poisson stream at density(t) a second; each grain is white noise through its own
   broad band-pass (centre spread evenly in octaves from lo to hi, Q from q), shaped by a Hann window len seconds long, at
   amp(t) with a random (lognormal) gain. Hundreds a second overlap into the hum of many people with nobody in it. */
function grains(
  out,
  rate,
  rng,
  { from = 0, to, density, lo = 220, hi = 2800, q = [0.7, 1.5], len = [0.03, 0.12], amp },
) {
  const f = new Biquad();
  let t = from;
  for (;;) {
    t += -Math.log(1 - rng() * 0.999999) / Math.max(1, density(t));
    if (t >= to) break;
    const n = Math.round(between(rng, len[0], len[1]) * rate),
      at = Math.round(t * rate),
      a = amp(t) * Math.exp(0.5 * gauss(rng));
    f.bandpass(lo * (hi / lo) ** rng(), between(rng, q[0], q[1]), rate);
    f.x1 = f.x2 = f.y1 = f.y2 = 0;
    for (let i = 0; i < n && at + i < out.length; i++)
      out[at + i] += a * (0.5 - 0.5 * Math.cos((TAU * i) / n)) * f.run(rng() * 2 - 1);
  }
}

/* A swell of pink noise from sample `at` for n samples under env(t): through a broad band-pass whose centre follows
   centre(t), low-passed at top, with a high-shelf lift (a share of its own top end, shelf(t) from 0 to 1) and, if low is
   set, the room's rumble (a low-passed brown noise) under it. */
function swell(
  out,
  at,
  n,
  env,
  rng,
  rate,
  { centre, q = 0.8, top = 3500, shelf = () => 0, low = 0, gain = 1 },
) {
  const bp = new Biquad(),
    pink = pinkSource(rng),
    topK = onePole(top, rate),
    hiK = onePole(1800, rate),
    lowK = onePole(260, rate);
  let t1 = 0,
    t2 = 0,
    hp = 0,
    brown = 0,
    lowY = 0,
    e0 = env(0),
    s0 = shelf(0);
  const end = Math.min(n, out.length - at);
  for (let b = 0; b < end; b += BLOCK) {
    const t = b / rate,
      e1 = env(t),
      s1 = shelf(t);
    bp.bandpass(centre(t), q, rate);
    const stop = Math.min(end, b + BLOCK);
    for (let i = b; i < stop; i++) {
      const k = (i - b) / BLOCK,
        x = pink();
      t1 += topK * (bp.run(x) - t1);
      t2 += topK * (t1 - t2);
      hp += hiK * (t2 - hp); // t2 - hp: the part above about 1.8 kHz
      let y = t2 + (s0 + (s1 - s0) * k) * 1.5 * (t2 - hp);
      if (low) {
        brown = (brown + 0.02 * (rng() * 2 - 1)) / 1.02;
        lowY += lowK * (brown - lowY);
        y += low * 14 * lowY;
      }
      out[at + i] += gain * (e0 + (e1 - e0) * k) * y;
    }
    e0 = e1;
    s0 = s1;
  }
}
// Slow random movement: a sum of three slow sines, about -1..1.
function drift(rng, rate = 0.15) {
  const w = [0, 1, 2].map(() => [between(rng, 0.4, 1.6) * rate * TAU, rng() * TAU]);
  return t =>
    (Math.sin(w[0][1] + w[0][0] * t) +
      0.6 * Math.sin(w[1][1] + w[1][0] * t) +
      0.4 * Math.sin(w[2][1] + w[2][0] * t)) /
    2;
}

// The six bed levels: hush, murmur, buzz, loud, roar, frenzy. Grains a second, their top band edge, the mass of pink noise
// (its share and how high its band sits), the room's rumble, and the level's loudness (dBFS RMS).
const BED = [
  { density: 160, hi: 1500, mass: 0.5, centre: 450, top: 1300, rumble: 0.5, db: -47 },
  { density: 240, hi: 1900, mass: 0.55, centre: 550, top: 1700, rumble: 0.45, db: -42 },
  { density: 340, hi: 2300, mass: 0.6, centre: 650, top: 2200, rumble: 0.4, db: -38 },
  { density: 460, hi: 2600, mass: 0.7, centre: 750, top: 2700, rumble: 0.35, db: -34.5 },
  { density: 620, hi: 2900, mass: 0.85, centre: 850, top: 3200, rumble: 0.3, db: -31.5 },
  { density: 820, hi: 3000, mass: 1, centre: 950, top: 3600, rumble: 0.25, db: -29 },
];

/* One of a bed level's two loops (part 0 or 1: different seeds, different lengths), seconds long, seamless: the render
   runs XFADE seconds past the end, and that tail is crossfaded (equal power) into the head, so the last sample leads
   straight into the first. */
export function renderBedLoop({ level, seed = 1, seconds = BED_LOOPS[0], rate = SYNTH_RATE, part = 0 }) {
  const spec = BED[Math.max(0, Math.min(BED_LEVELS - 1, level))],
    rng = rngFrom(seed * 7919 + level * 104729 + part * 15485863),
    n = Math.round(seconds * rate),
    x = Math.min(Math.round(XFADE * rate), Math.floor(n / 2)),
    buf = new Float32Array(n + x),
    total = (n + x) / rate,
    talk = drift(rng, 0.25), // the room's conversation rises and falls a little
    move = drift(rng, 0.08);
  grains(buf, rate, rng, {
    to: total,
    density: t => spec.density * (1 + 0.25 * talk(t)),
    hi: spec.hi,
    amp: t => 0.5 * (1 + 0.2 * talk(t)),
  });
  swell(buf, 0, buf.length, t => spec.mass * (0.85 + 0.15 * talk(t)), rng, rate, {
    centre: t => spec.centre * (1 + 0.25 * move(t)),
    q: 0.6,
    top: spec.top,
    low: spec.rumble,
    gain: 0.35,
  });
  const out = buf.slice(0, n);
  for (let i = 0; i < x; i++) {
    const k = (i / x) * (Math.PI / 2);
    out[i] = buf[i] * Math.sin(k) + buf[n + i] * Math.cos(k);
  }
  return finish(out, spec.db);
}

/* The swelling reactions. len: seconds the swell holds and fades over; attack: seconds to its peak; centre(u, rng): its
   band's centre over its life (u 0..1): rising for the good ones, falling or bending for the sighs; top: how bright it can
   get; shelf: the top end's lift at the peak; grains: the crowd's texture inside it (a second, band edges); flutter: a
   little amplitude wobble; whistles: the chance of a finger whistle; db: loudness. */
const rise = (from, to) => u =>
  from + (to - from) * Math.min(1, u / 0.35) - (to - from) * 0.25 * Math.max(0, (u - 0.35) / 0.65);
const fall = (from, to) => u => from * (to / from) ** Math.min(1, u * 1.2);
const bend = (from, peak, to) => u =>
  u < 0.35 ? from + (peak - from) * (u / 0.35) : peak * (to / peak) ** ((u - 0.35) / 0.65);
const SWELLS = {
  cheer: {
    len: [1.2, 2.2],
    attack: [0.12, 0.3],
    centre: rng => rise(between(rng, 550, 700), between(rng, 1300, 1700)),
    q: 0.8,
    top: 4200,
    shelf: 0.6,
    grains: [600, 500, 3200],
    flutter: 0.05,
    whistles: 0.4,
    db: -24,
    tail: 0.5,
  },
  roar: {
    len: [2.4, 3.6],
    attack: [0.2, 0.4],
    centre: rng => rise(between(rng, 500, 650), between(rng, 1400, 1800)),
    q: 0.7,
    top: 4800,
    shelf: 0.8,
    grains: [900, 450, 3400],
    flutter: 0.08,
    whistles: 0.8,
    db: -22,
    tail: 0.9,
  },
  groan: {
    len: [1, 1.6],
    attack: [0.2, 0.4],
    centre: rng => fall(between(rng, 800, 1000), between(rng, 300, 400)),
    q: 0.9,
    top: 1500,
    shelf: 0,
    grains: [300, 200, 1200],
    flutter: 0,
    whistles: 0,
    db: -26,
    tail: 0.4,
  },
  oooh: {
    len: [0.9, 1.4],
    attack: [0.15, 0.3],
    centre: rng => bend(between(rng, 400, 480), between(rng, 650, 780), between(rng, 340, 420)),
    q: 0.9,
    top: 1800,
    shelf: 0,
    grains: [350, 250, 1400],
    flutter: 0,
    whistles: 0,
    db: -25,
    tail: 0.4,
  },
  aww: {
    len: [0.6, 0.9],
    attack: [0.08, 0.15],
    centre: rng => fall(between(rng, 850, 1000), between(rng, 400, 500)),
    q: 0.9,
    top: 2000,
    shelf: 0,
    grains: [300, 250, 1600],
    flutter: 0,
    whistles: 0,
    db: -26,
    tail: 0.3,
  },
};
function renderSwell(key, rng, rate) {
  const s = SWELLS[key],
    len = between(rng, s.len[0], s.len[1]),
    attack = between(rng, s.attack[0], s.attack[1]),
    hold = len * between(rng, 0.3, 0.5),
    centre = s.centre(rng),
    wob = between(rng, 3.5, 6),
    ph = rng() * TAU,
    total = len + s.tail,
    out = new Float32Array(Math.round((total + 0.2) * rate)),
    env = t =>
      (t < attack
        ? 0.5 - 0.5 * Math.cos((Math.PI * t) / attack)
        : t < hold
          ? 1
          : Math.max(0, 1 - (t - hold) / (total - hold)) ** 1.6) *
      (1 + s.flutter * Math.sin(ph + TAU * wob * t));
  swell(out, 0, out.length, env, rng, rate, {
    centre: t => centre(Math.min(1, t / len)),
    q: s.q,
    top: s.top,
    shelf: t =>
      s.shelf * Math.min(1, t / (attack + 0.2)) * Math.max(0, 1 - Math.max(0, t - hold) / (total - hold)),
    gain: 1,
  });
  // the crowd's texture inside the swell, so it is people and not wind
  grains(out, rate, rng, {
    to: total,
    density: t => s.grains[0] * Math.max(0.05, env(t)),
    lo: s.grains[1],
    hi: s.grains[2],
    amp: t => 0.45 * env(t),
  });
  if (rng() < s.whistles)
    whistle(out, Math.round(between(rng, 0.1, 0.6) * rate), rate, rng, between(rng, 0.02, 0.04));
  return edges(finish(out, s.db), rate);
}

// A finger whistle: a quick upward glide then a held note, a second chirp sometimes.
function whistle(out, at, rate, rng, gain) {
  const f0 = between(rng, 1900, 2900),
    hold = between(rng, 0.25, 0.6),
    chirp = rng() < 0.5,
    len = Math.round((hold + (chirp ? 0.45 : 0.15)) * rate);
  let ph = 0;
  for (let i = 0; i < len && at + i < out.length; i++) {
    const t = i / rate,
      second = chirp && t > hold + 0.12,
      tt = second ? t - hold - 0.12 : t,
      glide = tt < 0.12 ? 0.82 + (0.18 * tt) / 0.12 : 1,
      f = f0 * glide * (second ? 1.06 : 1),
      span = second ? 0.28 : hold,
      env = tt < 0.02 ? tt / 0.02 : tt > span ? Math.max(0, 1 - (tt - span) / 0.05) : 1;
    if (!second && t > hold + 0.05) continue;
    ph += (TAU * f) / rate;
    out[at + i] += gain * env * (Math.sin(ph) + 0.08 * (rng() * 2 - 1));
  }
}
/* Applause: a population of clappers, each with its own hands (a resonance: centre 450-2600 Hz, Q 3-10, gain), its own
   tempo (3-5.5 claps a second, a little uneven) and its own moment to join and to stop. Each clap is a 5-30 ms noise
   burst through that clapper's resonance plus a little of the raw burst. */
function clap(out, at, rate, rng, hands, amp) {
  const len = Math.round(between(rng, 0.005, 0.03) * rate),
    ring = Math.round(0.025 * rate),
    tau = between(rng, 0.002, 0.006) * rate;
  hands.f.x1 = hands.f.x2 = hands.f.y1 = hands.f.y2 = 0;
  for (let i = 0; i < len + ring && at + i < out.length; i++) {
    const x = i < len ? (rng() * 2 - 1) * Math.exp(-i / tau) : 0;
    out[at + i] += amp * hands.g * (hands.f.run(x) * 2.2 + 0.25 * x);
  }
}
function clappers(out, rate, rng, { count, from, until, join, sync = null }) {
  for (let c = 0; c < count; c++) {
    const f = new Biquad();
    f.bandpass(Math.min(2600, Math.max(450, 1300 + 450 * gauss(rng))), between(rng, 3, 10), rate);
    const hands = { f, g: Math.exp(0.4 * gauss(rng)) };
    if (sync) {
      for (const t of sync)
        clap(out, Math.round((t + 0.025 * gauss(rng)) * rate), rate, rng, hands, between(rng, 0.7, 1));
      continue;
    }
    const period = 1 / between(rng, 3, 5.5),
      start = from + rng() * join,
      stop = start + (until - start) * (0.35 + 0.65 * Math.sqrt(rng()));
    for (let t = start; t < stop; t += period * (1 + 0.08 * gauss(rng)))
      clap(out, Math.round(t * rate), rate, rng, hands, between(rng, 0.75, 1) * (t > stop - 0.4 ? 0.7 : 1));
  }
}
function renderApplause(rng, rate) {
  const length = between(rng, 2.4, 3.6),
    out = new Float32Array(Math.round((length + 0.3) * rate));
  clappers(out, rate, rng, {
    count: 30 + Math.floor(rng() * 26),
    from: 0,
    until: length,
    join: between(rng, 0.2, 0.45),
  });
  return edges(finish(out, -25), rate, 0.005);
}

// One reaction's buffer, from its seed.
export function renderReaction(key, seed = 1, rate = SYNTH_RATE) {
  const rng = rngFrom(seed * 2654435761 + key.length * 97 + key.charCodeAt(0));
  if (key === 'applause') return renderApplause(rng, rate);
  if (SWELLS[key]) return renderSwell(key, rng, rate);
  throw Error(`unknown crowd reaction ${key}`);
}

/* The gym: a hard-walled room. A few early reflections (walls and floor, 11-70 ms), then a decaying noise tail (about
   1.1 s for the lows, 0.6 s for the highs). Two channels with different noise, so the crowd has width. */
export function renderImpulse(seed = 1, rate = SYNTH_RATE, seconds = 1) {
  const n = Math.round(seconds * rate);
  return [0, 1].map(ch => {
    const rng = rngFrom(seed * 31 + ch * 1009 + 5),
      a = new Float32Array(n),
      lowK = onePole(2200, rate);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate,
        x = rng() * 2 - 1;
      low += lowK * (x - low);
      const fadeIn = Math.min(1, t / 0.02);
      a[i] = fadeIn * (1.6 * low * Math.exp((-6.9 * t) / 1.1) + 0.5 * x * Math.exp((-6.9 * t) / 0.6));
    }
    for (const ms of [11, 19, 27, 41, 55, 68]) {
      const i = Math.round((ms / 1000 + between(rng, -0.002, 0.002)) * rate);
      if (i < n) a[i] += between(rng, 0.3, 0.6) * Math.exp(-ms / 60) * (rng() < 0.5 ? -1 : 1);
    }
    a[0] = 1; // the direct sound
    return a;
  });
}

// What the worker (or node) renders for a job from src/crowdAudio.js.
export function renderJob(job) {
  const rate = job.rate || SYNTH_RATE;
  if (job.kind === 'bed')
    return [
      renderBedLoop({ level: job.level, seed: job.seed, seconds: BED_LOOPS[job.part], rate, part: job.part }),
    ];
  if (job.kind === 'reaction') return [renderReaction(job.key, job.seed, rate)];
  if (job.kind === 'impulse') return renderImpulse(job.seed, rate, job.seconds || 1);
  throw Error(`unknown crowd job ${job.kind}`);
}
