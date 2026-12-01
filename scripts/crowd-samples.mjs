// Listening samples of the crowd's sound, rendered in Chrome through the game's own engine (src/crowdAudio.js on an
// OfflineAudioContext: the same buffers, reverb, limiter and crossfades as a live game) to WAV files in ui-shots/crowd/:
//   bed-<n>-<name>.wav        each bed level, 10 s (0 hush ... 5 frenzy)
//   <reaction>-<1..3>.wav     each reaction three times, each from a different seed (a different crowd)
//   close-game-last-minute.wav   30 s: a tied game's last possessions, the bed rising, reactions to each play
//   midgame-1x.wav, midgame-4x.wav, midgame-64x.wav   20 s of the same mid-game plays at three playback speeds
//   old-bed.wav, old-cheer.wav, old-groan.wav   the sounds this replaced (src/audio.js as of eaa10af), to compare
// No one can judge these by reading numbers: listen on headphones and on phone speakers (the research's go/no-go gate).
//
//   node scripts/crowd-samples.mjs [--out ui-shots/crowd]
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { root, serve, launch } from './gym-harness.mjs';

const argv = process.argv.slice(2),
  outArg = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : 'ui-shots/crowd',
  OUT = outArg.startsWith('/') ? outArg : `${root}${outArg}`;
fs.mkdirSync(`${OUT}/.old`, { recursive: true });
// the old sounds come from the old file itself, served next to the samples
fs.writeFileSync(`${OUT}/.old/audio.js`, execSync('git show eaa10af:src/audio.js', { cwd: root }));
const oldUrl = `/${outArg.replace(/^\/+/, '')}/.old/audio.js`;

const server = await serve('dev'),
  browser = await launch(),
  page = await browser.newPage();
page.on('console', m => m.type() === 'error' && console.error('page:', m.text()));
page.on('pageerror', e => console.error('page error:', e.message));
await page.goto(`${server.url}src/crowdAudioLogic.js`);

function wav(name, b64) {
  fs.writeFileSync(`${OUT}/${name}.wav`, Buffer.from(b64, 'base64'));
  console.log(`  ${name}.wav`);
}

// In the page: helpers to render with the new engine and to encode WAV (16-bit stereo).
await page.evaluate(() => {
  window.encode = buf => {
    const n = buf.length,
      ch = [buf.getChannelData(0), buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0)],
      data = new DataView(new ArrayBuffer(44 + n * 4)),
      str = (o, s) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF');
    data.setUint32(4, 36 + n * 4, true);
    str(8, 'WAVEfmt ');
    data.setUint32(16, 16, true);
    data.setUint16(20, 1, true);
    data.setUint16(22, 2, true);
    data.setUint32(24, buf.sampleRate, true);
    data.setUint32(28, buf.sampleRate * 4, true);
    data.setUint16(32, 4, true);
    data.setUint16(34, 16, true);
    str(36, 'data');
    data.setUint32(40, n * 4, true);
    let peak = 0;
    for (let i = 0; i < n; i++)
      for (let c = 0; c < 2; c++) {
        const v = Math.max(-1, Math.min(1, ch[c][i]));
        peak = Math.max(peak, Math.abs(v));
        data.setInt16(44 + i * 4 + c * 2, v * 32767, true);
      }
    const bytes = new Uint8Array(data.buffer);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { b64: btoa(s), peak };
  };
  // A new engine on an offline context, everything pre-rendered; steps: [time, fn(crowd)] run at those render times,
  // with a tick every quarter second as the game's timer would.
  window.renderNew = async (seconds, seed, steps = [], setup = () => {}) => {
    const ctx = new OfflineAudioContext(2, Math.round(seconds * 48000), 48000),
      { createCrowd } = await import('/src/crowdAudio.js'),
      { renderJob } = await import('/src/crowdAudioSynth.js'),
      crowd = createCrowd(ctx, { run: async job => renderJob(job), autoTick: false, seed });
    setup(crowd);
    await crowd.ready();
    const at = new Map();
    for (let t = 0; t < seconds; t += 0.25) at.set(Math.round(t * 4), [c => c.tick(ctx.currentTime)]);
    for (const [t, fn] of steps) {
      const k = Math.round(t * 4);
      at.set(k, [...(at.get(k) || []), fn]);
    }
    for (const [k, fns] of at)
      if (k > 0)
        ctx.suspend(k / 4).then(() => {
          for (const fn of fns) fn(crowd);
          ctx.resume();
        });
    for (const fn of at.get(0) || []) fn(crowd);
    const buf = await ctx.startRendering();
    return { ...encode(buf), log: crowd.log };
  };
});

const report = [];
async function render(name, fnSrc) {
  const r = await page.evaluate(fnSrc);
  wav(name, r.b64);
  report.push({ name, peakDb: +(20 * Math.log10(r.peak || 1e-9)).toFixed(1), log: r.log });
}

const LEVELS = ['hush', 'murmur', 'buzz', 'loud', 'roar', 'frenzy'];
console.log(`Rendering to ${OUT}`);
for (let level = 0; level < 6; level++)
  await render(
    `bed-${level}-${LEVELS[level]}`,
    `renderNew(10, 11, [], c => { c.forceLevel(${level}); c.start({ venueHome: true }); })`,
  );

for (const key of ['cheer', 'roar', 'groan', 'oooh', 'aww', 'applause', 'chant'])
  for (const seed of [1, 2, 3]) {
    const seconds = key === 'chant' ? 8 : key === 'roar' || key === 'applause' ? 6 : 4;
    // on silence (the bed muted by forcing nothing), with the gym reverb, as a big reaction at full gain
    await render(
      `${key}-${seed}`,
      `renderNew(${seconds}, ${seed * 101}, [[0.25, c => c.playReaction('${key}', { size: 'big', gainDb: 0 })]], c => {})`,
    );
  }

// A tied game's last possessions at home: [seconds, event, Kangs margin after it, possessions played].
const lastMinute = [
  [1.5, { type: 'play', team: 'away', outcome: 'made', points: 2 }, -2, 58],
  [5, { type: 'play', team: 'home', outcome: 'made', points: 2 }, 0, 59],
  [9, { type: 'play', team: 'away', outcome: 'steal' }, 0, 59],
  [12.5, { type: 'play', team: 'home', outcome: 'miss', three: true }, 0, 60],
  [16, { type: 'play', team: 'away', outcome: 'block' }, 0, 61],
  [19, { type: 'play', team: 'home', outcome: 'made', three: true, points: 3 }, 3, 62],
  [22.5, { type: 'play', team: 'away', outcome: 'miss' }, 3, 63],
  [25.5, { type: 'final' }, 3, 64],
];
const steps = events =>
  `[${events.map(([t, ev, margin, played]) => `[${t}, c => c.event(${JSON.stringify(ev)}, { margin: ${margin}, played: ${played} })]`).join(',')}]`;
await render(
  'close-game-last-minute',
  `renderNew(30, 7, ${steps(lastMinute)}, c => c.start({ venueHome: true, margin: 0, played: 57, speed: 1 }))`,
);

// The same mid-game stretch at 1x, 4x and 64x (at 64x the plays come 16 times as often in a real game; here the same
// events show what each speed lets through).
const mid = [
  [1, { type: 'play', team: 'home', outcome: 'made', points: 2 }, 2, 30],
  [3.5, { type: 'play', team: 'away', outcome: 'made', points: 2 }, 0, 30],
  [6, { type: 'play', team: 'home', outcome: 'made', three: true, points: 3 }, 3, 31],
  [9, { type: 'play', team: 'away', outcome: 'steal' }, 3, 31],
  [11.5, { type: 'play', team: 'home', outcome: 'steal' }, 3, 32],
  [13, { type: 'quarterEnd' }, 3, 32],
  [15.5, { type: 'play', team: 'home', outcome: 'made', dunk: true, points: 2 }, 5, 33],
  [18, { type: 'play', team: 'away', outcome: 'made', three: true, points: 3 }, 2, 33],
];
for (const speed of [1, 4, 64])
  await render(
    `midgame-${speed}x`,
    `renderNew(20, 5, ${steps(mid)}, c => c.start({ venueHome: true, margin: 0, played: 29, speed: ${speed} }))`,
  );

// The old sounds, from the old file: its AudioContext is an offline one here.
for (const [name, seconds, call] of [
  ['old-bed', 10, 'm.startCrowd()'],
  ['old-cheer', 3, "m.play('cheer')"],
  ['old-groan', 3, "m.play('groan')"],
])
  await render(
    name,
    `(async () => {
      const off = new OfflineAudioContext(2, ${seconds} * 48000, 48000);
      window.AudioContext = function () { return off; };
      const m = await import('${oldUrl}?${name}');
      m.configureAudio({ muted: false });
      ${call};
      return { ...encode(await off.startRendering()), log: [] };
    })()`,
  );

fs.writeFileSync(`${OUT}/samples.json`, JSON.stringify(report, null, 1));
await browser.close();
await server.close();
console.log(`${report.length} samples; peaks and the engine's log of each in ${OUT}/samples.json`);
