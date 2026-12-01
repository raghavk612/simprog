// The crowd's sound, filled sample by sample into Float32Arrays: no Web Audio here, so the same code runs in node (tests,
// the listening samples in scripts/crowd-samples.mjs) and in the browser's worker (src/crowdAudioWorker.js), off the main
// thread. Every sound is a seeded recipe, so a seed always gives the same buffer.
//
// A "voice" is a sawtooth (the vocal folds) mixed with breath noise, through three band-pass filters at vowel formants
// (F1-F3, from a standard formant table), with a syllable envelope and a drifting pitch. The bed is a dozen or more such
// voices babbling (most of them distant: quiet and low-passed), a broad "walla" of noise for the mass of the crowd, and a
// low room rumble, folded into a seamless loop. Reactions are short groups of voices shouting together (cheer, roar,
// groan, "oooh", "aww"), a population of independent clappers (applause: each clap a short noise burst through its own
// resonance, after the ClaPD model), and the student section's "DE-FENSE" with claps. Buffers are normalised to a
// loudness per kind and softly held under the crowd limiter's threshold, so no single buffer can make it act.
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
const pickOne = (rng, list) => list[Math.floor(rng() * list.length)];

// Vowel formants (Hz, F1-F3) for an adult male voice; higher voices scale them up.
const VOWELS = {
  a: [730, 1090, 2440],
  e: [530, 1840, 2480],
  i: [300, 2200, 2950],
  o: [570, 840, 2410],
  u: [320, 870, 2240],
  ae: [660, 1720, 2410],
  uh: [640, 1190, 2390],
};
const BABBLE_VOWELS = ['a', 'e', 'i', 'o', 'u', 'ae', 'uh', 'uh', 'e', 'a'];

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
function polyblep(t, dt) {
  if (t < dt) {
    t /= dt;
    return t + t - t * t - 1;
  }
  if (t > 1 - dt) {
    t = (t - 1) / dt;
    return t * t + t + t + 1;
  }
  return 0;
}

/* One voice added into out from sample `at` for n samples. ctl(t) (seconds from the voice's start, called once per 32
   samples) gives {f0, f: [F1, F2, F3], amp, fric}: pitch, formant targets, loudness and a fricative hiss (f, s, h).
   opt: breath (0 voiced .. 1 whispered), tilt (Hz: the source's low-pass, darker below), lp (Hz: distance), scale
   (formant scale for the voice's size), bw (formant bandwidth scale: shouting voices are wider), gain. */
function voice(out, at, n, ctl, rng, rate, opt) {
  const fa = new Biquad(),
    fb = new Biquad(),
    fc = new Biquad(),
    tiltK = onePole(opt.tilt, rate),
    lpK = onePole(opt.lp, rate),
    hissK = onePole(Math.min(rate * 0.4, opt.lp * 1.4), rate),
    bw = opt.bw || 1,
    voiced = (1 - opt.breath) * 2.2,
    breath = opt.breath * 2.4,
    gain = opt.gain;
  let phase = rng(),
    tiltY = 0,
    lpY = 0,
    lp2 = 0,
    lastNoise = 0,
    hiss = 0,
    amp0 = 0,
    fric0 = 0,
    F = null;
  const end = Math.min(n, out.length - at);
  for (let b = 0; b < end; b += BLOCK) {
    const c = ctl(b / rate),
      target = c.f;
    if (!F) F = target.map(v => v * opt.scale);
    else for (let k = 0; k < 3; k++) F[k] += (target[k] * opt.scale - F[k]) * 0.18;
    fa.bandpass(F[0], F[0] / (85 * bw), rate);
    fb.bandpass(F[1], F[1] / (115 * bw), rate);
    fc.bandpass(F[2], F[2] / (165 * bw), rate);
    const dt = Math.min(0.45, c.f0 / rate),
      stop = Math.min(end, b + BLOCK),
      amp1 = c.amp,
      fric1 = c.fric || 0;
    for (let i = b; i < stop; i++) {
      const k = (i - b) / BLOCK,
        a = amp0 + (amp1 - amp0) * k,
        fr = fric0 + (fric1 - fric0) * k;
      phase += dt;
      if (phase >= 1) phase -= 1;
      tiltY += tiltK * (2 * phase - 1 - polyblep(phase, dt) - tiltY);
      const noise = rng() * 2 - 1,
        src = voiced * tiltY + breath * noise,
        y = fa.run(src) + 0.55 * fb.run(src) + 0.28 * fc.run(src);
      lpY += lpK * (y - lpY);
      lp2 += lpK * (lpY - lp2);
      // the hiss is high-passed noise (a first difference), low-passed by the voice's distance like the rest of it
      hiss += hissK * (noise - lastNoise - hiss);
      out[at + i] += gain * (lp2 * a + fr * 0.07 * hiss);
      lastNoise = noise;
    }
    amp0 = amp1;
    fric0 = fric1;
  }
}

/* Broad noise for the mass of a crowd: noise through two wide band-passes whose centres drift, under an envelope env(t).
   Also the room's rumble (a low-passed brown noise) when low is set. */
function wash(
  out,
  at,
  n,
  env,
  rng,
  rate,
  { centres = [650, 1500], q = 1.2, drift = 0.15, gain = 1, low = 0, top = 3500 } = {},
) {
  const f1 = new Biquad(),
    f2 = new Biquad(),
    lowK = onePole(260, rate),
    topK = onePole(top, rate);
  let brown = 0,
    lowY = 0,
    t1 = 0,
    t2 = 0,
    e0 = 0;
  const p1 = rng() * TAU,
    p2 = rng() * TAU,
    r1 = between(rng, 0.07, 0.2),
    r2 = between(rng, 0.05, 0.17),
    end = Math.min(n, out.length - at);
  for (let b = 0; b < end; b += BLOCK) {
    const t = b / rate,
      e1 = env(t);
    f1.bandpass(centres[0] * (1 + drift * Math.sin(p1 + TAU * r1 * t)), q, rate);
    f2.bandpass(centres[1] * (1 + drift * Math.sin(p2 + TAU * r2 * t)), q, rate);
    const stop = Math.min(end, b + BLOCK);
    for (let i = b; i < stop; i++) {
      const e = e0 + ((e1 - e0) * (i - b)) / BLOCK,
        x = rng() * 2 - 1;
      t1 += topK * (f1.run(x) + 0.7 * f2.run(x) - t1);
      t2 += topK * (t1 - t2); // a crowd's mass rolls off above a few kHz
      let y = t2 * 1.4;
      if (low) {
        brown = (brown + 0.02 * x) / 1.02;
        lowY += lowK * (brown - lowY);
        y += low * 14 * lowY;
      }
      out[at + i] += gain * e * y;
    }
    e0 = e1;
  }
}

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

/* A babbling voice: syllables at about rate per second in phrases, with pauses, falling pitch over each phrase, random
   vowels and a consonant hiss at some onsets. Excited levels hold vowels longer and throw in shouts. */
function babbler(rng, seconds, spec) {
  const segs = [],
    f0 = between(rng, spec.f0[0], spec.f0[1]);
  let t = -between(rng, 0, 2); // already mid-sentence when the loop starts
  while (t < seconds + 0.5) {
    const words = 2 + Math.floor(rng() * 7),
      shout = rng() < spec.shout;
    for (let w = 0; w < words; w++) {
      const dur = (between(rng, 0.6, 1.4) / spec.rate) * (shout ? spec.hold * 1.5 : spec.hold),
        decl = 1 - (0.15 * w) / words;
      segs.push({
        t,
        dur,
        vowel: VOWELS[shout ? pickOne(rng, ['a', 'e', 'o']) : pickOne(rng, BABBLE_VOWELS)],
        f0: f0 * decl * (shout ? between(rng, 1.25, 1.5) : between(rng, 0.92, 1.1)),
        amp: (shout ? 2 : 1) * between(rng, 0.55, 1),
        fric: rng() < 0.35 ? between(rng, 0.3, 1) : 0,
      });
      t += dur;
    }
    if (rng() < spec.pause) t += between(rng, 0.25, 1.4);
    else t += between(rng, 0.02, 0.12);
  }
  let k = 0;
  const vib = between(rng, 4.5, 6.5),
    vibPhase = rng() * TAU;
  return tt => {
    while (k < segs.length - 1 && segs[k + 1].t <= tt) k++;
    const s = segs[k];
    if (!s || tt < s.t || tt > s.t + s.dur) return { f0, f: (s || segs[0]).vowel, amp: 0, fric: 0 };
    const u = (tt - s.t) / s.dur,
      env =
        u < 0.25
          ? 0.5 - 0.5 * Math.cos((Math.PI * u) / 0.25)
          : u > 0.6
            ? 0.5 + 0.5 * Math.cos((Math.PI * (u - 0.6)) / 0.4)
            : 1;
    return {
      f0: s.f0 * (1 + 0.015 * Math.sin(vibPhase + TAU * vib * tt)) * (1 - 0.06 * u),
      f: s.vowel,
      amp: s.amp * env,
      fric: u < 0.14 ? s.fric * Math.sin((Math.PI * u) / 0.14) : 0,
    };
  };
}

// The six bed levels: hush, murmur, buzz, loud, roar, frenzy. n voices, their pitch range, syllables per second, chance of
// a pause after a phrase, breathiness, distance low-pass, chance of a shout, how long vowels are held, the mass of noise,
// the room's rumble, and the level's loudness (dBFS RMS).
const BED = [
  {
    n: 8,
    f0: [95, 190],
    rate: 3.6,
    pause: 0.5,
    breath: 0.55,
    lp: 1400,
    shout: 0,
    hold: 1,
    mass: 0.12,
    rumble: 0.5,
    db: -47,
  },
  {
    n: 10,
    f0: [100, 210],
    rate: 4,
    pause: 0.4,
    breath: 0.5,
    lp: 1900,
    shout: 0,
    hold: 1,
    mass: 0.2,
    rumble: 0.45,
    db: -42,
  },
  {
    n: 12,
    f0: [105, 235],
    rate: 4.3,
    pause: 0.3,
    breath: 0.45,
    lp: 2500,
    shout: 0.02,
    hold: 1.1,
    mass: 0.3,
    rumble: 0.4,
    db: -38,
  },
  {
    n: 14,
    f0: [115, 260],
    rate: 4.6,
    pause: 0.2,
    breath: 0.4,
    lp: 3200,
    shout: 0.05,
    hold: 1.25,
    mass: 0.45,
    rumble: 0.35,
    db: -34.5,
  },
  {
    n: 16,
    f0: [130, 300],
    rate: 4.4,
    pause: 0.12,
    breath: 0.35,
    lp: 4000,
    shout: 0.1,
    hold: 1.6,
    mass: 0.65,
    rumble: 0.3,
    db: -31.5,
  },
  {
    n: 18,
    f0: [150, 340],
    rate: 4,
    pause: 0.06,
    breath: 0.3,
    lp: 4800,
    shout: 0.16,
    hold: 2.2,
    mass: 0.85,
    rumble: 0.25,
    db: -29,
  },
];
const scaleFor = f0 => 1 + (0.2 * Math.max(0, f0 - 100)) / 220;

/* One of a bed level's two loops (part 0 or 1: different voices, different lengths), seconds long, seamless: the render
   runs XFADE seconds past the end, and that tail is crossfaded (equal power) into the head, so the last sample leads
   straight into the first. */
export function renderBedLoop({ level, seed = 1, seconds = BED_LOOPS[0], rate = SYNTH_RATE, part = 0 }) {
  const spec = BED[Math.max(0, Math.min(BED_LEVELS - 1, level))],
    rng = rngFrom(seed * 7919 + level * 104729 + part * 15485863),
    n = Math.round(seconds * rate),
    x = Math.min(Math.round(XFADE * rate), Math.floor(n / 2)),
    buf = new Float32Array(n + x),
    total = seconds + x / rate;
  const voices = Math.ceil(spec.n / 2);
  for (let v = 0; v < voices; v++) {
    const near = v < 1 + (level >= 3 ? 1 : 0), // a voice or two close by; the rest across the gym
      d = near ? between(rng, 0, 0.3) : between(rng, 0.45, 1),
      ctl = babbler(rng, total, spec),
      f0 = ctl(0).f0;
    voice(buf, 0, buf.length, ctl, rng, rate, {
      breath: Math.min(0.9, spec.breath + between(rng, -0.1, 0.15)),
      tilt: 500 + 900 * (level / 5) + between(rng, -100, 200),
      lp: spec.lp * (0.45 + 0.55 * (1 - d)),
      scale: scaleFor(f0) * between(rng, 0.95, 1.05),
      bw: 1.2 + 0.1 * level,
      gain: (0.25 + 0.75 * (1 - d) ** 2) * (near ? 1 : 0.8),
    });
  }
  // the mass: a broad walla that breathes slowly, louder and brighter as the level rises; and the room's rumble
  const swell = between(rng, 0.11, 0.2),
    ph = rng() * TAU,
    flutter = between(rng, 2.5, 4);
  wash(
    buf,
    0,
    buf.length,
    t => spec.mass * (0.8 + 0.2 * Math.sin(ph + TAU * swell * t)) * (0.9 + 0.1 * Math.sin(TAU * flutter * t)),
    rng,
    rate,
    {
      centres: [550 + 60 * level, 1300 + 120 * level],
      q: 0.9,
      gain: 0.05,
      low: spec.rumble,
    },
  );
  const out = buf.slice(0, n);
  for (let i = 0; i < x; i++) {
    const k = (i / x) * (Math.PI / 2);
    out[i] = buf[i] * Math.sin(k) + buf[n + i] * Math.cos(k);
  }
  return finish(out, spec.db);
}

/* A shouted voice in a reaction: it comes in at onset, follows a vowel path and a pitch contour (multipliers over its
   0..1 life), holds, and dies away. */
function shouter(rng, { f0, path, contour, dur, attack, release, tremolo = 0 }) {
  const vib = between(rng, 4.5, 7),
    vph = rng() * TAU,
    h = rng() < 0.3 ? between(rng, 0.3, 0.8) : 0; // some start with a breathy h ("hey", "ha")
  return t => {
    const u = Math.min(1, Math.max(0, t / dur)),
      seg = u * (path.length - 1),
      j = Math.min(path.length - 2, Math.floor(seg)),
      w = seg - j,
      A = VOWELS[path[j]],
      B = VOWELS[path[j + 1]] || A,
      env =
        t < attack
          ? 0.5 - 0.5 * Math.cos((Math.PI * t) / attack)
          : t > dur - release
            ? Math.max(0, 0.5 + 0.5 * Math.cos((Math.PI * (t - dur + release)) / release))
            : 1;
    return {
      f0: f0 * contour(u) * (1 + 0.02 * Math.sin(vph + TAU * vib * t)),
      f: [0, 1, 2].map(i => A[i] + (B[i] - A[i]) * w),
      amp: t > dur ? 0 : env * (1 + tremolo * Math.sin(vph + TAU * 6 * t)),
      fric: h && t < 0.07 ? h * Math.sin((Math.PI * t) / 0.07) : 0,
    };
  };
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
const contours = {
  rise: (a, b) => u => (u < 0.3 ? 1 + (a * u) / 0.3 : 1 + a - b * ((u - 0.3) / 0.7)),
  fall: a => u => 1 - a * u,
  arch: (a, b) => u => (u < 0.4 ? 1 + (a * u) / 0.4 : 1 + a - (a + b) * ((u - 0.4) / 0.6)),
};

// The voiced reactions: how many voices, their onsets, length, vowel paths, pitch contours and colour.
const SHOUTS = {
  cheer: {
    voices: [4, 6],
    len: [0.8, 1.6],
    onset: 0.25,
    f0: [160, 380],
    paths: [
      ['e', 'a', 'a'],
      ['e', 'e'],
      ['u', 'o', 'o'],
      ['ae', 'a'],
    ],
    contour: rng => contours.rise(between(rng, 0.1, 0.25), between(rng, 0.1, 0.3)),
    attack: [0.04, 0.12],
    breath: 0.22,
    tilt: 1600,
    lp: 4500,
    mass: 0.6,
    massCentres: [900, 2100],
    top: 4000,
    whistles: 0.4,
    db: -24,
    tail: 0.6,
  },
  roar: {
    voices: [6, 8],
    len: [1.8, 3.4],
    onset: 0.3,
    f0: [170, 400],
    paths: [
      ['a', 'a', 'a'],
      ['e', 'a', 'a'],
      ['u', 'o', 'a'],
      ['ae', 'a', 'uh'],
    ],
    contour: rng => contours.rise(between(rng, 0.15, 0.3), between(rng, 0.15, 0.35)),
    attack: [0.06, 0.2],
    breath: 0.22,
    tilt: 1800,
    lp: 5000,
    mass: 1,
    massCentres: [800, 2000],
    top: 4500,
    whistles: 0.8,
    db: -22,
    tail: 1.2,
  },
  groan: {
    voices: [4, 6],
    len: [0.9, 1.5],
    onset: 0.35,
    f0: [130, 280],
    paths: [
      ['o', 'u'],
      ['a', 'o', 'u'],
      ['uh', 'o'],
    ],
    contour: rng => contours.fall(between(rng, 0.22, 0.4)),
    attack: [0.1, 0.3],
    breath: 0.3,
    tilt: 700,
    lp: 1900,
    mass: 0.6,
    massCentres: [450, 950],
    top: 1600,
    whistles: 0,
    db: -26,
    tail: 0.4,
  },
  oooh: {
    voices: [5, 7],
    len: [0.9, 1.3],
    onset: 0.15,
    f0: [140, 320],
    paths: [
      ['u', 'u', 'o'],
      ['u', 'o', 'o'],
    ],
    contour: rng => contours.arch(between(rng, 0.12, 0.22), between(rng, 0.25, 0.4)),
    attack: [0.08, 0.2],
    breath: 0.35,
    tilt: 900,
    lp: 2600,
    mass: 0.5,
    massCentres: [400, 900],
    top: 2000,
    whistles: 0,
    db: -25,
    tail: 0.4,
  },
  aww: {
    voices: [4, 6],
    len: [0.5, 0.9],
    onset: 0.2,
    f0: [140, 300],
    paths: [
      ['a', 'o', 'uh'],
      ['ae', 'a', 'o'],
    ],
    contour: rng => contours.fall(between(rng, 0.18, 0.32)),
    attack: [0.05, 0.15],
    breath: 0.4,
    tilt: 900,
    lp: 2400,
    mass: 0.5,
    massCentres: [600, 1200],
    top: 2200,
    whistles: 0,
    db: -26,
    tail: 0.3,
  },
};

function renderShout(key, rng, rate) {
  const s = SHOUTS[key],
    count = s.voices[0] + Math.floor(rng() * (s.voices[1] - s.voices[0] + 1)),
    longest = s.len[1] + s.onset + s.tail,
    out = new Float32Array(Math.round((longest + 0.3) * rate));
  let last = 0;
  for (let v = 0; v < count; v++) {
    const onset = v === 0 ? between(rng, 0, 0.05) : between(rng, 0, s.onset),
      dur = between(rng, s.len[0], s.len[1]),
      f0 = between(rng, s.f0[0], s.f0[1]),
      at = Math.round(onset * rate),
      n = Math.round(dur * rate);
    voice(
      out,
      at,
      n,
      shouter(rng, {
        f0,
        path: pickOne(rng, s.paths),
        contour: s.contour(rng),
        dur,
        attack: between(rng, s.attack[0], s.attack[1]),
        release: Math.min(dur * 0.5, between(rng, 0.25, 0.6)),
        tremolo: key === 'roar' ? 0.08 : 0,
      }),
      rng,
      rate,
      {
        breath: Math.min(0.85, s.breath + between(rng, -0.1, 0.15)),
        tilt: s.tilt * between(rng, 0.8, 1.25),
        lp: s.lp * between(rng, 0.6, 1),
        scale: scaleFor(f0),
        bw: between(rng, 1.5, 2.1),
        gain: between(rng, 0.45, 1),
      },
    );
    last = Math.max(last, onset + dur);
  }
  // the many voices behind the few: a swell of noise under them
  const swellIn = between(rng, 0.08, 0.25),
    hold = last * between(rng, 0.45, 0.7),
    fade = Math.max(0.3, last - hold + s.tail * 0.6);
  wash(
    out,
    0,
    out.length,
    t => s.mass * (t < swellIn ? t / swellIn : t < hold ? 1 : Math.max(0, 1 - (t - hold) / fade) ** 1.5),
    rng,
    rate,
    { centres: s.massCentres, q: 1, drift: key === 'groan' ? 0 : 0.1, gain: 0.16, top: s.top },
  );
  if (rng() < s.whistles)
    whistle(out, Math.round(between(rng, 0.1, 0.6) * rate), rate, rng, between(rng, 0.03, 0.06));
  const end = Math.min(out.length, Math.round((last + s.tail) * rate));
  return edges(finish(out.slice(0, end), s.db), rate);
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

/* The student section: "DE-FENSE" and two claps, three times, a dozen voices not quite together. DE is short and higher,
   FENSE starts with an f, sits lower and ends in an s. */
function renderChant(rng, rate) {
  const beat = between(rng, 0.46, 0.52),
    bars = 3,
    out = new Float32Array(Math.round((bars * 4 * beat + 0.8) * rate)),
    voices = 10 + Math.floor(rng() * 5),
    claps = [];
  for (let bar = 0; bar < bars; bar++) claps.push((bar * 4 + 2) * beat, (bar * 4 + 3) * beat);
  for (let v = 0; v < voices; v++) {
    const f0 = between(rng, 120, 300),
      lag = 0.03 * gauss(rng),
      gain = between(rng, 0.5, 1);
    for (let bar = 0; bar < bars; bar++) {
      const t0 = Math.max(0, bar * 4 * beat + lag + 0.05),
        de = beat * 0.42,
        fense = beat * 0.85;
      voice(
        out,
        Math.round(t0 * rate),
        Math.round(de * rate),
        shouter(rng, {
          f0: f0 * 1.12,
          path: ['e', 'i'],
          contour: () => 1,
          dur: de,
          attack: 0.02,
          release: 0.06,
        }),
        rng,
        rate,
        { breath: 0.3, tilt: 1500, lp: 4000, scale: scaleFor(f0), bw: 1.6, gain },
      );
      const t1 = t0 + beat,
        sing = shouter(rng, {
          f0: f0 * 0.92,
          path: ['e', 'e', 'uh'],
          contour: u => 1 - 0.05 * u,
          dur: fense,
          attack: 0.05,
          release: 0.12,
        });
      voice(
        out,
        Math.round(t1 * rate),
        Math.round((fense + 0.15) * rate),
        t => {
          const c = sing(Math.max(0, t - 0.06));
          // f at the start, s at the end
          return {
            ...c,
            amp: t < 0.06 ? 0 : c.amp,
            fric: t < 0.07 ? 0.9 : t > fense - 0.02 && t < fense + 0.12 ? 1.6 : 0,
          };
        },
        rng,
        rate,
        { breath: 0.3, tilt: 1400, lp: 4500, scale: scaleFor(f0), bw: 1.6, gain },
      );
    }
  }
  clappers(out, rate, rng, { count: 22, sync: claps });
  return edges(finish(out, -25), rate);
}

// One reaction's buffer (a group of voices), from its seed.
export function renderReaction(key, seed = 1, rate = SYNTH_RATE) {
  const rng = rngFrom(seed * 2654435761 + key.length * 97 + key.charCodeAt(0));
  if (key === 'applause') return renderApplause(rng, rate);
  if (key === 'chant') return renderChant(rng, rate);
  return renderShout(key, rng, rate);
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
