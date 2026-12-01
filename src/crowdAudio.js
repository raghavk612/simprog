// The live game's crowd sound on Web Audio (the seated fans you see are src/crowd.js): a bed that follows the game's
// intensity through six pre-rendered levels, and reactions to plays, both decided by src/crowdAudioLogic.js and made by
// src/crowdAudioSynth.js (rendered in a worker, so the main thread never waits on them). src/audio.js owns the
// AudioContext and the settings and calls this; nothing else should.
//
// Graph: bed loops -> bed duck -> bed trim -+-> mix -> volume -> limiter -> speakers
//        reactions (each with its own gain and pan) -> fx trim -+   (and both send to one shared gym reverb, into mix)
// The limiter (a DynamicsCompressorNode at -6 dB, ratio 20) catches stacked cheers so nothing peaks suddenly. At most
// MAX_VOICES buffers play at once (the bed's two loops count, four during a crossfade).
//
// Time is the AudioContext's: tick(now) and event(..., when) take explicit times, so scripts/crowd-samples.mjs can drive
// the same engine on an OfflineAudioContext.
import {
  BED_LEVELS,
  GAME_POSSESSIONS,
  crowdTarget,
  nextLevel,
  smoothIntensity,
  updateRun,
  decaySpike,
  crowdReaction,
  allowedAtSpeed,
  bedAtSpeed,
  reactionGainDb,
  ReactionPicker,
  layerPlan,
  rngFrom,
} from './crowdAudioLogic.js';
import { SYNTH_RATE, LIMITER_THRESHOLD_DB, renderJob } from './crowdAudioSynth.js';
import { CROWD_RECORDINGS } from './crowdAudioRecordings.js';

// The worker, bundled into the page as a blob (Vite's ?worker&inline): no file of its own to download. Vite replaces this
// call when it builds; node (the tests) has no import.meta.env, skips it, and renders on its own thread.
const INLINE_WORKER = import.meta.env
  ? import.meta.glob('./crowdAudioWorker.js', { query: '?worker&inline', import: 'default', eager: true })
  : {};

export const MAX_VOICES = 12;
const POOL = 6, // pre-rendered variants per reaction; each is re-rendered with a new seed after REUSE plays
  REUSE = 3,
  BED_TRIM_DB = -7, // the bed sits under the reactions
  FX_TRIM_DB = -17, // a late-game roar peaks about 10 dB over the old cheer (-28 dBFS) at the default volumes
  DIALOG_DUCK_DB = -8, // a timeout huddle or a quarter break open over the game
  BED_FADE = 1.5, // seconds of equal-power crossfade between bed levels (longer with reduced dynamics)
  RELEASE = 0.35, // seconds a reaction fades when its planned length is up
  FAIL_LIMIT = 3;
// At the default volumes (master 35 %, crowd 60 %) the crowd plays at unity; the other volumes scale from there.
export const CROWD_MAKEUP = 1 / (0.35 * 0.6);
const POSITIVE = new Set(['cheer', 'roar', 'applause']);
// Which per-sound switch governs a reaction: the good ones follow "Crowd cheer", the sighs follow "Crowd groan".
export const reactionSwitch = key => (POSITIVE.has(key) ? 'cheer' : 'groan');
const dbToGain = db => 10 ** (db / 20);
const curve = (n, f) => Float32Array.from({ length: n }, (_, i) => f(i / (n - 1)));
const FADE_IN = curve(32, u => Math.sin((u * Math.PI) / 2)),
  FADE_OUT = curve(32, u => Math.cos((u * Math.PI) / 2));

// Runs synth jobs in the inline worker (bundled into the page: no extra download); on the main thread, one job per idle
// moment, if a worker cannot start.
export function workerRunner() {
  let worker = null,
    seq = 0;
  const waiting = new Map();
  const idle = () =>
    new Promise(r =>
      globalThis.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 500 }) : setTimeout(r, 30),
    );
  const local = async job => {
    await idle();
    return renderJob(job);
  };
  const boot = (async () => {
    try {
      if (typeof Worker !== 'function') return;
      const CrowdWorker = Object.values(INLINE_WORKER)[0];
      if (!CrowdWorker) return;
      worker = new CrowdWorker();
      worker.onmessage = e => {
        const w = waiting.get(e.data.id);
        if (!w) return;
        waiting.delete(e.data.id);
        if (e.data.error) w.reject(Error(e.data.error));
        else w.resolve(e.data.out);
      };
      worker.onerror = () => {
        worker = null;
        for (const w of waiting.values()) w.reject(Error('crowd worker failed'));
        waiting.clear();
      };
    } catch {
      worker = null;
    }
  })();
  return async job => {
    await boot;
    if (!worker) return local(job);
    return new Promise((resolve, reject) => {
      const id = ++seq;
      waiting.set(id, { resolve, reject });
      worker.postMessage({ id, job });
    });
  };
}

const fetchArrayBuffer = path =>
  fetch(path).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(Error(r.status))));

export function createCrowd(
  ctx,
  {
    run,
    recordings = CROWD_RECORDINGS,
    load = fetchArrayBuffer,
    seed = (Math.random() * 1e9) | 0,
    autoTick = true,
  } = {},
) {
  run ??= workerRunner();
  const rng = rngFrom(seed),
    picker = new ReactionPicker({ rng, pool: POOL, noRepeat: 3 });
  let jobSeed = seed % 100000;
  // the graph, built once and kept: reactions ring out after the bed stops
  const node = () => ctx.createGain(),
    bedDuck = node(),
    bedTrim = node(),
    fxTrim = node(),
    mix = node(),
    bedSend = node(),
    fxSend = node(),
    volume = node(),
    verb = ctx.createConvolver(),
    limiter = ctx.createDynamicsCompressor();
  bedTrim.gain.value = dbToGain(BED_TRIM_DB);
  fxTrim.gain.value = dbToGain(FX_TRIM_DB);
  bedSend.gain.value = 0.12;
  fxSend.gain.value = 0.3;
  volume.gain.value = 0.35 * 0.6 * CROWD_MAKEUP;
  limiter.threshold.value = LIMITER_THRESHOLD_DB;
  limiter.knee.value = 2;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.25;
  bedDuck.connect(bedTrim);
  bedTrim.connect(mix);
  bedTrim.connect(bedSend);
  fxTrim.connect(mix);
  fxTrim.connect(fxSend);
  bedSend.connect(verb);
  fxSend.connect(verb);
  verb.connect(mix);
  mix.connect(volume).connect(limiter).connect(ctx.destination);

  const S = {
    running: false,
    info: {
      venueHome: true,
      margin: 0,
      played: 0,
      total: GAME_POSSESSIONS,
      speed: 1,
      reduced: false,
      dialog: false,
    },
    intensity: 0.35,
    level: 1,
    run: 0,
    spike: 0,
    hold: 0, // a timeout's dip, until the game resumes
    forced: null,
    timed: { db: 0, until: 0 }, // a free throw's hush
    lastTick: 0,
    duckDb: 0,
  };
  const beds = {},
    pools = {},
    recorded = {},
    voices = new Set(), // every playing buffer: {src, gain, start, end, bed}
    log = [];
  let bed = null, // the playing level: {level, gain, sources, until}
    timer = 0,
    impulse = null;

  // A stereo pan, or a plain gain where the browser has no StereoPannerNode (Safari before 14.1): centred, but playing.
  const panner = value => {
    if (!ctx.createStereoPanner) return ctx.createGain();
    const p = ctx.createStereoPanner();
    p.pan.value = value;
    return p;
  };
  const toBuffer = (arrays, rate = SYNTH_RATE) => {
    const b = ctx.createBuffer(arrays.length, arrays[0].length, rate);
    arrays.forEach((a, i) => b.copyToChannel(a, i));
    return b;
  };
  // A recording for a key, decoded once (null if none or if it fails: the synthesized sound plays instead).
  function recording(key) {
    const paths = [recordings[key]].flat().filter(Boolean);
    if (!paths.length) return null;
    const path = paths[Math.floor(rng() * paths.length)];
    if (!(path in recorded))
      recorded[path] = load(path)
        .then(data => ctx.decodeAudioData(data))
        .then(b => (recorded[path] = b))
        .catch(() => (recorded[path] = null));
    return recorded[path] instanceof AudioBuffer ? recorded[path] : null;
  }
  const hasRecording = key => [recordings[key]].flat().filter(Boolean).length > 0;

  function ensureImpulse() {
    impulse ??= run({ kind: 'impulse', seed: 3, rate: ctx.sampleRate, seconds: 0.9 })
      .then(chs => (verb.buffer = toBuffer(chs, ctx.sampleRate)))
      .catch(() => {});
    return impulse;
  }
  // A render that keeps failing is not asked for again (FAIL_LIMIT tries): the crowd plays what it has.
  const failed = {},
    giveUp = key => (failed[key] || 0) >= FAIL_LIMIT,
    fail = key => (failed[key] = (failed[key] || 0) + 1);
  function ensureBed(level) {
    if (beds[level]) return beds[level].promise;
    if (giveUp(`bed.${level}`)) return Promise.resolve();
    const entry = (beds[level] = { buffers: null });
    if (hasRecording(`bed.${level}`)) recording(`bed.${level}`);
    entry.promise = Promise.all(
      [0, 1].map(part => run({ kind: 'bed', level, part, seed: seed + level * 13 + part })),
    )
      .then(parts => (entry.buffers = parts.map(p => toBuffer(p))))
      .catch(() => {
        beds[level] = null;
        fail(`bed.${level}`);
      });
    return entry.promise;
  }
  function ensureVariant(key, i) {
    const pool = (pools[key] ??= []);
    if (pool[i]?.pending || giveUp(key)) return;
    const slot = (pool[i] ??= { buffer: null, uses: 0 });
    slot.pending = true;
    run({ kind: 'reaction', key, seed: ++jobSeed * 7 + i })
      .then(([a]) => Object.assign(slot, { buffer: toBuffer([a]), uses: 0, pending: false }))
      .catch(() => {
        slot.pending = false;
        fail(key);
      });
  }
  const ensurePool = (key, count = POOL) => {
    for (let i = 0; i < count; i++) if (!pools[key]?.[i]?.buffer) ensureVariant(key, i);
  };
  // What to render first: the reverb, the level the game starts at, a few of the common reactions, then everything else.
  function prepare() {
    ensureImpulse();
    ensureBed(S.level);
    for (const k of ['cheer', 'groan', 'aww', 'oooh', 'roar', 'applause']) ensurePool(k, 3);
    for (const l of [S.level + 1, S.level - 1]) if (l >= 0 && l < BED_LEVELS) ensureBed(l);
    for (const k of ['cheer', 'groan', 'aww', 'oooh', 'roar', 'applause']) ensurePool(k);
    for (let l = 0; l < BED_LEVELS; l++) ensureBed(l);
  }

  function bedSources(level) {
    const rec = recording(`bed.${level}`);
    if (rec) return [rec];
    return beds[level]?.buffers || null;
  }
  // Crossfade to a level (equal power). Not while a crossfade is still running: the next tick tries again.
  function setBed(level, now) {
    if (bed?.level === level || (bed && now < bed.until)) return;
    const buffers = bedSources(level);
    if (!buffers) {
      ensureBed(level);
      return;
    }
    const fade = S.info.reduced ? BED_FADE * 1.7 : BED_FADE,
      g = ctx.createGain(),
      sources = buffers.map((buf, i) => {
        const src = ctx.createBufferSource(),
          pan = panner(buffers.length > 1 ? (i ? 0.35 : -0.35) : 0);
        src.buffer = buf;
        src.loop = true;
        src.connect(pan).connect(g);
        src.start(now, rng() * buf.duration);
        return src;
      }),
      entries = sources.map(src => register({ src, gain: g, start: now, end: Infinity, bed: true }));
    g.gain.value = 0;
    g.gain.setValueCurveAtTime(FADE_IN, now, fade);
    g.connect(bedDuck);
    if (bed) retire(bed, now, fade);
    bed = { level, gain: g, sources, entries, until: now + fade };
  }
  function register(v) {
    voices.add(v);
    v.src.onended = () => voices.delete(v);
    return v;
  }
  function retire(player, now, fade) {
    for (const e of player.entries) e.end = now + fade + 0.05;
    try {
      player.gain.gain.cancelScheduledValues(now);
      player.gain.gain.setValueCurveAtTime(FADE_OUT, now, fade);
      for (const s of player.sources) s.stop(now + fade + 0.05);
      player.sources[0].addEventListener?.('ended', () => player.gain.disconnect());
    } catch {
      player.gain.disconnect();
    }
  }
  function applyDuck(now) {
    const mode = bedAtSpeed(S.info.speed),
      db =
        mode.gainDb +
        Math.min(S.hold, S.info.dialog ? DIALOG_DUCK_DB : 0) +
        (now < S.timed.until ? S.timed.db : 0);
    if (db === S.duckDb) return; // only a change is scheduled, not one event per tick
    S.duckDb = db;
    bedDuck.gain.cancelScheduledValues(now);
    bedDuck.gain.setTargetAtTime(dbToGain(db), now, 0.3);
  }

  // Every quarter second: follow the game's intensity, pick the bed level, keep the ducks current.
  function tick(now = ctx.currentTime) {
    if (!S.running) return;
    const dt = Math.min(1, Math.max(0, now - S.lastTick));
    S.lastTick = now;
    S.spike = decaySpike(S.spike, dt);
    S.intensity = smoothIntensity(S.intensity, crowdTarget({ ...S.info, run: S.run, spike: S.spike }), dt);
    const mode = bedAtSpeed(S.info.speed);
    S.level = S.forced ?? (mode.follow ? nextLevel(S.intensity, S.level) : mode.level);
    setBed(S.level, now);
    for (const l of [S.level - 1, S.level + 1]) if (l >= 0 && l < BED_LEVELS) ensureBed(l);
    applyDuck(now);
  }

  function update(info = {}) {
    const wasDialog = S.info.dialog;
    for (const [k, v] of Object.entries(info)) if (v !== undefined) S.info[k] = v;
    if (wasDialog && !S.info.dialog) S.hold = 0;
  }

  const liveCount = (at = ctx.currentTime) => [...voices].filter(v => v.end > at).length;
  /* Room for n more voices (the cap counts everything sounding, the bed's loops too): the oldest reactions fade out in
     65 ms if needed, and the new ones start once they have. Returns how many may start, and from when. */
  function makeRoom(n, now) {
    const soon = now + 0.07;
    for (const v of voices) if (v.end <= now) voices.delete(v);
    const sounding = [...voices].filter(v => v.end > soon),
      evictable = sounding.filter(v => !v.bed).sort((a, b) => a.start - b.start);
    let count = sounding.length,
      after = now;
    while (count + n > MAX_VOICES && evictable.length) {
      const v = evictable.shift();
      count--;
      after = soon;
      v.end = now + 0.065; // five time constants of the fade below: silent when it stops
      try {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setTargetAtTime(0, now, 0.012);
        v.src.stop(v.end);
      } catch {}
    }
    return { n: Math.max(0, Math.min(n, MAX_VOICES - count)), after };
  }
  function voice(buffer, at, gainDb, length, attack) {
    const src = ctx.createBufferSource(),
      g = ctx.createGain(),
      pan = panner((rng() * 2 - 1) * 0.45),
      peak = dbToGain(gainDb),
      cut = length < buffer.duration - RELEASE,
      end = at + (cut ? length + RELEASE : buffer.duration);
    src.buffer = buffer;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + attack);
    if (cut) {
      g.gain.setValueAtTime(peak, at + length);
      g.gain.linearRampToValueAtTime(0, at + length + RELEASE);
    }
    src.connect(g).connect(pan).connect(fxTrim);
    src.start(at);
    src.stop(end + 0.02);
    const v = register({ src, gain: g, start: at, end: end + 0.02 });
    src.onended = () => {
      voices.delete(v);
      g.disconnect();
      pan.disconnect();
    };
  }
  // One layer of a reaction: its plan (voice groups, onsets, lengths), the variants it may use, the voices it gets.
  function playLayer(key, size, baseDb, when, attack) {
    const now = ctx.currentTime,
      rec = hasRecording(key) ? recording(key) : null,
      plan = layerPlan(key, size, rng),
      gainDb = reactionGainDb(baseDb, S.intensity, S.info.reduced);
    if (rec) {
      const room = makeRoom(1, now);
      if (!room.n) return 0;
      picker.take(key, now, 1);
      voice(
        rec,
        Math.max(room.after, when + plan[0].delay),
        gainDb + (rng() * 3 - 1.5),
        Math.max(rec.duration, plan[0].length),
        attack,
      );
      return 1;
    }
    const ready = (pools[key] || []).map((s, i) => (s?.buffer ? i : -1)).filter(i => i >= 0);
    if (!ready.length) {
      ensurePool(key);
      return 0;
    }
    const picked = picker.take(key, now, plan.length).filter(i => ready.includes(i)),
      variants = picked.length ? picked : [ready[Math.floor(rng() * ready.length)]],
      { n, after } = makeRoom(Math.min(variants.length, plan.length), now);
    for (let i = 0; i < n; i++) {
      const slot = pools[key][variants[i]],
        p = plan[i];
      voice(slot.buffer, Math.max(after, when + p.delay), gainDb + p.gainDb, p.length, attack);
      if (++slot.uses >= REUSE) ensureVariant(key, variants[i]); // a fresh take replaces it when ready
    }
    return n;
  }

  /* A game event (crowdAudioLogic.js crowdReaction lists them) with the game's state after it. allow(key) says whether a
     reaction may play (the per-sound switches). Returns what it did, for the log. */
  function event(ev, info = {}, { allow = () => true, when } = {}) {
    if (!S.running) return null;
    update(info);
    const now = ctx.currentTime;
    when ??= now;
    if (ev.type === 'play') S.run = updateRun(S.run, ev.team, ev.points || 0);
    const r = crowdReaction(ev, { ...S.info, level: S.level });
    const done = {
      t: +now.toFixed(2),
      ev: ev.type === 'play' ? `${ev.team} ${ev.outcome}` : ev.type,
      played: [],
    };
    if (r?.bed) {
      if (r.bed.seconds) S.timed = { db: r.bed.duckDb, until: now + r.bed.seconds };
      else S.hold = r.bed.duckDb;
      applyDuck(now);
    }
    if (r && allowedAtSpeed(r.size, S.info.speed, r.buzzer)) {
      const reduced = S.info.reduced,
        size = reduced && r.size === 'big' ? 'medium' : r.size,
        attack = reduced ? 0.25 : 0.015;
      if (!reduced) S.spike = Math.max(S.spike, r.spike || 0);
      for (const l of r.layers) {
        const key = reduced && l.key === 'roar' ? 'cheer' : l.key; // no sudden roars with reduced dynamics
        if (!allow(key) || !picker.ready(key, now)) continue;
        const n = playLayer(key, size, l.gainDb, when + l.delay, attack);
        if (n) done.played.push(`${key}×${n}`);
      }
    } else if (r) done.gated = `${r.size} at ${S.info.speed}x`;
    if (r) log.push(done); // what the crowd did (or was held back from) for each event it reacts to
    if (log.length > 200) log.shift();
    if (S.running) tick(now);
    return done;
  }

  function start(info = {}) {
    update(info);
    if (S.running) return tick();
    S.running = true;
    const now = ctx.currentTime;
    S.lastTick = now;
    S.spike = 0;
    S.intensity = crowdTarget({ ...S.info, run: S.run });
    const mode = bedAtSpeed(S.info.speed);
    S.level = mode.follow ? nextLevel(S.intensity, 0) : mode.level;
    prepare();
    tick(now);
    if (autoTick)
      timer = setInterval(() => {
        try {
          tick(ctx.currentTime);
        } catch {} // the game goes on without the crowd rather than throwing four times a second
      }, 250);
  }
  // The bed fades out (as the old ambience did); reactions already playing ring out unless hard (the sound was muted).
  function stop({ hard = false } = {}) {
    const now = ctx.currentTime;
    if (S.running) {
      S.running = false;
      clearInterval(timer);
      S.run = 0;
      S.hold = 0;
    }
    if (bed) {
      const b = bed;
      bed = null;
      try {
        b.gain.gain.cancelScheduledValues(now);
        b.gain.gain.setTargetAtTime(0.0001, now, hard ? 0.03 : 0.12);
        for (const e of b.entries) e.end = now + (hard ? 0.2 : 0.9);
        for (const s of b.sources) s.stop(now + (hard ? 0.2 : 0.9));
        b.sources[0].addEventListener?.('ended', () => b.gain.disconnect());
      } catch {}
    }
    if (hard) makeRoom(MAX_VOICES, now);
  }
  // A reaction on its own (the Crowd volume slider's test), when its buffers are ready, running or not.
  async function preview(key = 'cheer') {
    ensureImpulse();
    ensurePool(key, 2);
    for (let i = 0; i < 40 && !(pools[key] || []).some(s => s?.buffer); i++)
      await new Promise(r => setTimeout(r, 50));
    const ready = (pools[key] || []).filter(s => s?.buffer);
    if (!ready.length) return false;
    const { n, after } = makeRoom(1, ctx.currentTime);
    if (!n) return false;
    voice(ready[Math.floor(rng() * ready.length)].buffer, after, -4, 2, 0.015);
    return true;
  }
  return {
    start,
    stop,
    update,
    tick,
    event,
    preview,
    prepare,
    // Resolves once everything prepare() asked for is rendered (the samples script waits on it).
    ready: async () => {
      prepare();
      for (let i = 0; i < 400; i++) {
        const beds_ = Array.from({ length: BED_LEVELS }, (_, l) => beds[l]?.buffers),
          pooled = ['cheer', 'groan', 'aww', 'oooh', 'roar', 'applause'].every(k =>
            Array.from({ length: POOL }, (_, j) => pools[k]?.[j]?.buffer).every(Boolean),
          );
        if (beds_.every(Boolean) && pooled) return;
        await new Promise(r => setTimeout(r, 25));
      }
    },
    // For the listening samples and checking by hand: hold the bed at a level (null: follow the game again), and play one
    // reaction kind as a game event would.
    forceLevel(level) {
      S.forced = level;
    },
    playReaction(key, { size = 'big', gainDb = 0, when = ctx.currentTime } = {}) {
      return playLayer(key, size, gainDb, when, 0.015);
    },
    setVolume(v, now = ctx.currentTime) {
      volume.gain.setTargetAtTime(Math.max(0, v) * CROWD_MAKEUP, now, 0.05);
    },
    get running() {
      return S.running;
    },
    get audioState() {
      return ctx.state;
    },
    get state() {
      return { ...S, info: { ...S.info }, voices: liveCount(), bedLevel: bed?.level ?? null };
    },
    log,
  };
}
