// The crowd engine (src/crowdAudio.js) on a stand-in AudioContext: what plays at each speed, the voice cap, the
// per-sound switches, the timeout dip, and recordings replacing synthesized reactions without a pitch change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCrowd, MAX_VOICES, reactionSwitch } from '../src/crowdAudio.js';

class Param {
  constructor(v = 1) {
    this.value = v;
    this.calls = [];
  }
}
for (const m of [
  'setValueAtTime',
  'linearRampToValueAtTime',
  'setTargetAtTime',
  'setValueCurveAtTime',
  'cancelScheduledValues',
  'exponentialRampToValueAtTime',
])
  Param.prototype[m] = function (...a) {
    this.calls.push([m, ...a]);
    if (m === 'setValueAtTime' || m === 'setTargetAtTime' || m === 'linearRampToValueAtTime')
      this.value = a[0];
    return this;
  };
class Node {
  constructor(ctx) {
    this.ctx = ctx;
  }
  connect(n) {
    return n;
  }
  disconnect() {}
}
class FakeBuffer {
  constructor(ch, length, rate) {
    Object.assign(this, { numberOfChannels: ch, length, sampleRate: rate, duration: length / rate });
  }
  copyToChannel() {}
}
globalThis.AudioBuffer ??= FakeBuffer;
class Source extends Node {
  constructor(ctx) {
    super(ctx);
    this.playbackRate = new Param(1);
    ctx.sources.push(this);
  }
  start(at = 0) {
    this.startAt = at;
  }
  stop(at) {
    this.stopAt = at;
  }
}
function fakeContext() {
  const ctx = {
    currentTime: 0,
    sampleRate: 48000,
    sources: [],
    destination: {},
    createGain: () => Object.assign(new Node(ctx), { gain: new Param(1) }),
    createStereoPanner: () => Object.assign(new Node(ctx), { pan: new Param(0) }),
    createConvolver: () => new Node(ctx),
    createDynamicsCompressor: () =>
      Object.assign(new Node(ctx), {
        threshold: new Param(),
        knee: new Param(),
        ratio: new Param(),
        attack: new Param(),
        release: new Param(),
      }),
    createBufferSource: () => new Source(ctx),
    createBuffer: (ch, n, rate) => new FakeBuffer(ch, n, rate),
    decodeAudioData: async () => Object.assign(new FakeBuffer(1, 96000, 48000), { recorded: true }),
  };
  return ctx;
}
// Synth jobs answer at once with short silent buffers: this is about what plays, not how it sounds.
const run = async job =>
  job.kind === 'impulse' ? [new Float32Array(64), new Float32Array(64)] : [new Float32Array(72000)];
async function engine(opts = {}) {
  const ctx = fakeContext(),
    crowd = createCrowd(ctx, { run, autoTick: false, seed: 5, ...opts });
  await crowd.ready();
  return { ctx, crowd };
}
const live = (ctx, at) => ctx.sources.filter(s => s.startAt !== undefined && (s.stopAt ?? Infinity) > at);
const homeThree = { type: 'play', team: 'home', outcome: 'made', three: true, points: 3 };

test('at 1x a Kangs three gets a roar and applause; at 64x nothing but the buzzer', async () => {
  const { ctx, crowd } = await engine();
  crowd.start({ venueHome: true, speed: 1, played: 10 });
  assert.deepEqual(
    crowd.event(homeThree, { margin: 3 }).played.map(p => p.split('×')[0]),
    ['roar', 'applause'],
  );
  ctx.currentTime = 10;
  crowd.update({ speed: 64 });
  const fast = crowd.event(homeThree, { margin: 6 });
  assert.deepEqual(fast.played, []);
  assert.match(fast.gated, /64x/);
  const buzzer = crowd.event({ type: 'quarterEnd' }, { margin: 6 });
  assert.ok(buzzer.played.some(p => p.startsWith('applause')));
  crowd.tick(10.5);
  assert.equal(crowd.state.bedLevel, 1, 'a steady murmur at 64x');
});

test('at 2x a small cheer is skipped, a steal still cheers', async () => {
  const { crowd } = await engine();
  crowd.start({ speed: 2 });
  assert.deepEqual(
    crowd.event({ type: 'play', team: 'home', outcome: 'made', points: 2 }, { margin: 2 }).played,
    [],
  );
  assert.ok(
    crowd
      .event({ type: 'play', team: 'away', outcome: 'steal' }, { margin: 2 })
      .played[0].startsWith('cheer'),
  );
});

test('never more than MAX_VOICES buffers at once, however many plays pile up', async () => {
  const { ctx, crowd } = await engine();
  crowd.start({ speed: 1, played: 60, margin: 0 });
  for (let i = 0; i < 40; i++) {
    ctx.currentTime = i * 0.6;
    crowd.tick(ctx.currentTime);
    crowd.event(i % 2 ? homeThree : { type: 'play', team: 'away', outcome: 'block' }, {
      margin: 0,
      played: 60,
    });
    crowd.event({ type: 'final' }, { margin: 1 });
    if (i === 20) crowd.update({ played: 64, run: 0 }); // the bed changes level along the way too
  }
  // how many buffers sound together at any moment, from each one's start and stop
  let most = 0;
  for (let t = 0; t < 30; t += 0.005) {
    const n = ctx.sources.filter(
      s => s.startAt !== undefined && s.startAt <= t && t < (s.stopAt ?? Infinity),
    ).length;
    most = Math.max(most, n);
  }
  assert.ok(MAX_VOICES <= 12);
  assert.ok(most <= MAX_VOICES, `${most} voices`);
  assert.ok(most >= 8, `the test does pile them up (${most})`);
});

test('the per-sound switches: cheers follow "cheer", sighs follow "groan"', async () => {
  assert.equal(reactionSwitch('roar'), 'cheer');
  assert.equal(reactionSwitch('applause'), 'cheer');
  assert.equal(reactionSwitch('oooh'), 'groan');
  assert.equal(reactionSwitch('aww'), 'groan');
  const { crowd } = await engine();
  crowd.start({});
  const allow = key => reactionSwitch(key) !== 'cheer';
  assert.deepEqual(crowd.event(homeThree, { margin: 3 }, { allow }).played, []);
  assert.ok(
    crowd.event({ type: 'play', team: 'home', outcome: 'steal' }, { margin: 3 }, { allow }).played.length,
  );
});

test('a timeout dips the bed until the game resumes', async () => {
  const { ctx, crowd } = await engine();
  crowd.start({});
  crowd.event({ type: 'timeout' }, { dialog: true });
  assert.ok(crowd.state.hold < 0);
  ctx.currentTime = 5;
  crowd.update({ dialog: false });
  assert.equal(crowd.state.hold, 0);
});

test('reduced dynamics: no roar (a cheer instead), slower attacks, no spike', async () => {
  const { crowd } = await engine();
  crowd.start({ reduced: true });
  const r = crowd.event(homeThree, { margin: 3 });
  assert.ok(r.played.some(p => p.startsWith('cheer')));
  assert.ok(!r.played.some(p => p.startsWith('roar')));
  assert.equal(crowd.state.spike, 0);
});

test('no recordings listed: nothing is fetched; a listed recording replaces the synthesized reaction at speed 1', async () => {
  let fetched = 0;
  const load = async () => {
    fetched++;
    return new ArrayBuffer(8);
  };
  const plain = await engine({ load });
  plain.crowd.start({});
  plain.crowd.event(homeThree, { margin: 3 });
  assert.equal(fetched, 0);

  const { ctx, crowd } = await engine({ load, recordings: { roar: 'audio/crowd/roar.ogg' } });
  crowd.start({});
  crowd.event(homeThree, { margin: 3 }); // asks for the file; the synthesized roar plays meanwhile... or nothing
  await new Promise(r => setTimeout(r, 0));
  ctx.currentTime = 5;
  const before = ctx.sources.length;
  crowd.event(homeThree, { margin: 6 });
  const played = ctx.sources.slice(before).filter(s => s.buffer?.recorded);
  assert.equal(fetched, 1);
  assert.equal(played.length, 1, 'the recording plays');
  assert.equal(played[0].playbackRate.value, 1, 'at its own speed');
});
