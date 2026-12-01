// The crowd's sound, filled sample by sample (src/crowdAudioSynth.js), the same code in node and in the browser's worker:
// nothing peaks above the limiter's threshold, loops have no seam, a seed always gives the same sound, levels and
// reactions are different from one another, and nothing sounds like speech (no vowel formants, no voiced harmonics).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SYNTH_RATE,
  LIMITER_THRESHOLD_DB,
  BED_LOOPS,
  renderBedLoop,
  renderReaction,
  renderImpulse,
  rms,
  peak,
} from '../src/crowdAudioSynth.js';
import { BED_LEVELS, REACTION_KEYS } from '../src/crowdAudioLogic.js';

const ceiling = 10 ** (LIMITER_THRESHOLD_DB / 20);
const db = v => 20 * Math.log10(v);
// Short renders keep the test quick; the game's loops are longer but made by the same code.
const RATE = 12000;

test('bed loops: under the limiter threshold, louder level by level, deterministic per seed', () => {
  assert.equal(BED_LOOPS.length, 2);
  assert.notEqual(BED_LOOPS[0], BED_LOOPS[1], 'two loop lengths so the pair never lines up');
  const loops = [];
  for (let level = 0; level < BED_LEVELS; level++) {
    const a = renderBedLoop({ level, seed: 11, seconds: 1.5, rate: RATE, part: 0 });
    assert.equal(a.length, Math.round(1.5 * RATE));
    assert.ok(peak(a) <= ceiling, `level ${level} peak ${db(peak(a)).toFixed(1)} dB`);
    assert.ok(a.every(Number.isFinite));
    loops.push(a);
  }
  for (let level = 1; level < BED_LEVELS; level++)
    assert.ok(rms(loops[level]) > rms(loops[level - 1]) * 1.2, `level ${level} louder than ${level - 1}`);
  const again = renderBedLoop({ level: 2, seed: 11, seconds: 1.5, rate: RATE, part: 0 }),
    other = renderBedLoop({ level: 2, seed: 12, seconds: 1.5, rate: RATE, part: 0 });
  assert.deepEqual(again, loops[2]);
  assert.notDeepEqual(other, loops[2]);
});

test('bed loops join seamlessly: the jump from the last sample to the first is an ordinary step', () => {
  for (const level of [0, 3, 5]) {
    const a = renderBedLoop({ level, seed: 5, seconds: 1.5, rate: RATE, part: 1 });
    const steps = [];
    for (let i = 1; i < a.length; i++) steps.push(Math.abs(a[i] - a[i - 1]));
    steps.sort((x, y) => x - y);
    const typical = steps[Math.floor(steps.length * 0.99)],
      seam = Math.abs(a[0] - a[a.length - 1]);
    assert.ok(seam <= typical, `level ${level}: seam ${seam} vs 99th percentile step ${typical}`);
    // the loudness around the seam is like the loudness anywhere else in the loop (no dip or bump from the crossfade)
    const n = Math.round(0.4 * RATE),
      ring = Float32Array.from([...a, ...a]),
      windows = [];
    for (let i = 0; i < a.length; i += Math.round(n / 4)) windows.push(rms(ring.subarray(i, i + n)));
    windows.sort((x, y) => x - y);
    const seamRms = rms(ring.subarray(a.length - n / 2, a.length + n / 2)),
      lo = windows[Math.floor(windows.length * 0.05)],
      hi = windows[Math.floor(windows.length * 0.95)];
    assert.ok(
      seamRms >= lo * 0.9 && seamRms <= hi * 1.1,
      `level ${level}: seam ${seamRms} outside ${lo}..${hi}`,
    );
  }
});

test('reactions: every kind renders, under the threshold, starts and ends quietly, and seeds differ', () => {
  for (const key of REACTION_KEYS) {
    const a = renderReaction(key, 3, RATE),
      b = renderReaction(key, 4, RATE);
    assert.ok(a.length > 0.5 * RATE && a.length < 9 * RATE, `${key} length ${a.length / RATE}s`);
    assert.ok(peak(a) <= ceiling, `${key} peak ${db(peak(a)).toFixed(1)} dB`);
    assert.ok(rms(a) > ceiling / 40, `${key} is not silent`);
    assert.ok(a.every(Number.isFinite));
    assert.ok(Math.abs(a[0]) < 1e-3 && Math.abs(a.at(-1)) < 1e-3, `${key} starts and ends at rest`);
    assert.deepEqual(renderReaction(key, 3, RATE), a, `${key} deterministic`);
    assert.notDeepEqual(b.subarray(0, 2000), a.subarray(0, 2000), `${key} varies by seed`);
  }
});

test('the kinds sound different: a roar is longer and louder than an aww, a groan darker than a cheer', () => {
  const roar = renderReaction('roar', 9, RATE),
    aww = renderReaction('aww', 9, RATE);
  assert.ok(roar.length > aww.length * 1.5);
  assert.ok(rms(roar) > rms(aww));
  // brightness: the share of energy in sample-to-sample change
  const bright = a => {
    let d = 0;
    for (let i = 1; i < a.length; i++) d += (a[i] - a[i - 1]) ** 2;
    return d / (rms(a) ** 2 * a.length);
  };
  const avg = (key, f) => [1, 2, 3].reduce((s, seed) => s + f(renderReaction(key, seed, RATE)), 0) / 3;
  assert.ok(avg('groan', bright) < avg('cheer', bright), 'groan darker than cheer');
});

test('applause is many separate claps: its envelope is spiky, unlike the swells', () => {
  const crest = a => {
    // the loudest 5 ms window against the average 5 ms window
    const w = Math.round(0.005 * RATE),
      e = [];
    for (let i = 0; i + w <= a.length; i += w) {
      let s = 0;
      for (let j = i; j < i + w; j++) s += a[j] * a[j];
      e.push(s);
    }
    const sorted = [...e].sort((x, y) => x - y);
    return sorted[Math.floor(sorted.length * 0.98)] / (e.reduce((x, y) => x + y, 0) / e.length);
  };
  const clap = renderReaction('applause', 2, RATE).subarray(0, RATE),
    groan = renderReaction('groan', 2, RATE).subarray(0, RATE);
  assert.ok(crest(clap) > crest(groan), `${crest(clap)} vs ${crest(groan)}`);
});

test('the gym reverb: two decorrelated channels that decay', () => {
  const [l, r] = renderImpulse(1, RATE, 1);
  assert.equal(l.length, RATE);
  const head = a => rms(a.subarray(0, RATE / 5)),
    tail = a => rms(a.subarray(RATE - RATE / 5));
  assert.ok(head(l) > tail(l) * 10, 'decays by at least 20 dB');
  let dot = 0;
  for (let i = 0; i < l.length; i++) dot += l[i] * r[i];
  assert.ok(Math.abs(dot) / (rms(l) * rms(r) * l.length) < 0.5, 'left and right differ');
  assert.deepEqual(renderImpulse(1, RATE, 1)[0], l);
});

test('the game renders at the synth rate', () => {
  assert.ok(SYNTH_RATE >= 16000 && SYNTH_RATE <= 48000);
});

// Speech shows in a spectrum as peaks: harmonics of a voice every 100-300 Hz, and vowel formants a few hundred Hz wide.
// Crowd noise is smooth. So, for every ~85 ms window, divide the power spectrum by its own average over +-470 Hz (which
// keeps any peak or formant narrower than that) and take the flatness (geometric over arithmetic mean) between 250 and
// 1400 Hz: about 0.55 for noise, 0.12-0.3 for the formant voices this replaced. Above 1400 Hz is left out (a finger
// whistle is a pure tone, but not a voice), and so is applause (each clap rings at its clapper's hand resonance).
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len,
      wr = Math.cos(a),
      wi = Math.sin(a);
    for (let i = 0; i < n; i += len)
      for (let k = 0, cr = 1, ci = 0; k < len / 2; k++) {
        const p = i + k,
          q = p + len / 2,
          vr = re[q] * cr - im[q] * ci,
          vi = re[q] * ci + im[q] * cr;
        [re[q], im[q]] = [re[p] - vr, im[p] - vi];
        re[p] += vr;
        im[p] += vi;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
  }
}
function flatness(a, N = 1024, lo = 250, hi = 1400, half = 40) {
  const out = [];
  for (let s = 0; s + N <= a.length; s += N / 2) {
    const re = new Float64Array(N),
      im = new Float64Array(N);
    let e = 0;
    for (let i = 0; i < N; i++) {
      re[i] = a[s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
      e += a[s + i] ** 2;
    }
    fft(re, im);
    const P = Array.from({ length: N / 2 }, (_, k) => re[k] ** 2 + im[k] ** 2 + 1e-20);
    let lg = 0,
      ar = 0,
      c = 0;
    for (let k = Math.ceil((lo * N) / RATE); k <= Math.floor((hi * N) / RATE); k++) {
      let m = 0,
        q = 0;
      for (let j = Math.max(1, k - half); j <= Math.min(N / 2 - 1, k + half); j++, q++) m += P[j];
      const w = P[k] / (m / q);
      lg += Math.log(w);
      ar += w;
      c++;
    }
    out.push({ flat: Math.exp(lg / c) / (ar / c), level: Math.sqrt(e / N) });
  }
  return out;
}
const FLAT_FLOOR = 0.38;
const worst = a => {
  const w = flatness(a),
    loud = Math.max(...w.map(x => x.level));
  return Math.min(...w.filter(x => x.level > loud * 0.1).map(x => x.flat));
};

test('no speech: every bed window and every swell is smooth noise, with no harmonics or vowel formants', () => {
  for (let level = 0; level < BED_LEVELS; level++)
    for (const part of [0, 1]) {
      const f = worst(renderBedLoop({ level, seed: 4, seconds: 2, rate: RATE, part }));
      assert.ok(f > FLAT_FLOOR, `bed level ${level} part ${part}: flatness ${f.toFixed(3)}`);
    }
  for (const key of REACTION_KEYS.filter(k => k !== 'applause'))
    for (const seed of [1, 2, 3]) {
      const f = worst(renderReaction(key, seed, RATE));
      assert.ok(f > FLAT_FLOOR, `${key} seed ${seed}: flatness ${f.toFixed(3)}`);
    }
});
