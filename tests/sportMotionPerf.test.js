// What the motion core costs (src/sports/motion): a pitch of twenty-two athletes (core.play.crowd: the size of the
// match preview) compiled in a few milliseconds and sampled in a fraction of one, keeping nothing from one frame to
// the next. The budgets are the design's (15 ms to compile, 1.0 ms a frame), which on the machine this was written
// on are met about three and fifteen times over; what a frame throws away is held to what it is today.
import test from 'node:test';
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import vm from 'node:vm';
import { newFrame, sampleScene } from '../src/sports/motion/index.js';
import { scenes } from '../src/sports/soccer/motion/proof.motion.js';
import { cpuMs, raised, slowdown } from './slowdown.js';

const COMPILE_MS = 15,
  FRAME_MS = 1.0,
  FRAMES = 1000,
  KEPT_KB = 128, // what 1,000 frames may leave behind them once the rubbish is collected: nothing, and some slack
  THROWN_KB_A_FRAME = 40; // what a frame of 22 athletes may throw away (today 15: numbers boxed on their way through)
const REF_UNITS = 3, // the reference work timed beside the compiling (tests/slowdown.js)
  CI_ALLOWANCE = 1.5; // GitHub's shared runners (CI=true), the same allowance tests/clothFit.test.js gives them
const make = scenes['core.play.crowd'];
const median = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
// the collector, asked for by hand (node's tests are not started with --expose-gc)
v8.setFlagsFromString('--expose-gc');
const collect = vm.runInNewContext('gc');
const heapKb = () => process.memoryUsage().heapUsed / 1024;

test('the crowd is the size of a match: twenty-two athletes, two of them playing the ball', () => {
  const { perf } = make();
  assert.equal(perf.actors.length, 22);
  assert.equal(perf.touches.length, 5);
  assert.ok(perf.duration >= 6);
});

// Its own CPU time, not the wall clock, against the budget raised by as much as this machine runs slower right now
// (tests/slowdown.js: the less of two measures, just before and just after) or by the runners' standing allowance,
// whichever is larger: on GitHub's runner the wall clock read 20.8 ms (2027-01-01) with the suite's other files
// running beside it. A slower compile on an idle dev machine still fails at 15.
test(`a pitch of twenty-two compiles in under ${COMPILE_MS} ms`, () => {
  make(); // (the first is the engine reading the code)
  make();
  const before = slowdown(REF_UNITS),
    took = [];
  for (let i = 0; i < 9; i++) {
    const t0 = cpuMs();
    make();
    took.push(cpuMs() - t0);
  }
  const busy = Math.min(before, slowdown(REF_UNITS)),
    budget = raised(COMPILE_MS, busy, process.env.CI ? CI_ALLOWANCE : 1);
  assert.ok(
    median(took) < budget,
    `compiling took ${median(took).toFixed(1)} ms of CPU, the middle of nine (budget ${budget.toFixed(1)}: ${COMPILE_MS} raised for this machine, measured x${busy.toFixed(2)})`,
  );
});

test(`and is sampled in under ${FRAME_MS} ms a frame`, () => {
  const { perf } = make(),
    frame = newFrame(perf),
    step = 1 / 60,
    took = [];
  for (let i = 0; i < 400; i++) sampleScene(perf, (i * step) % perf.duration, step, frame);
  for (let run = 0; run < 7; run++) {
    const before = performance.now();
    for (let i = 0; i < FRAMES; i++) sampleScene(perf, (i * step) % perf.duration, step, frame);
    took.push((performance.now() - before) / FRAMES);
  }
  assert.ok(
    median(took) < FRAME_MS,
    `a frame took ${median(took).toFixed(3)} ms (the middle of seven thousands)`,
  );
});

test('sampling keeps nothing: a thousand frames leave the heap where it was, and throw little away', () => {
  const { perf } = make(),
    frame = newFrame(perf),
    step = 1 / 60;
  for (let i = 0; i < 400; i++) sampleScene(perf, (i * step) % perf.duration, step, frame);
  collect();
  const before = heapKb();
  for (let i = 0; i < FRAMES; i++) sampleScene(perf, (i * step) % perf.duration, step, frame);
  const thrown = heapKb() - before;
  collect();
  const kept = heapKb() - before;
  assert.ok(kept < KEPT_KB, `a thousand frames left ${kept.toFixed(0)} kB behind`);
  // (a collection in the middle of the thousand makes this read low, never high)
  assert.ok(
    thrown / FRAMES < THROWN_KB_A_FRAME,
    `a frame throws away ${(thrown / FRAMES).toFixed(1)} kB (${THROWN_KB_A_FRAME} allowed)`,
  );
});

test('a frame is made once and filled in place: the same objects every time', () => {
  const { perf } = make(),
    frame = newFrame(perf),
    poses = frame.actors.map(fa => fa.pose),
    arms = frame.actors.map(fa => fa.pose.lArm),
    place = frame.ball.p;
  for (const t of [0.5, 2.2, 5, 6.9]) {
    assert.equal(sampleScene(perf, t, 1 / 60, frame), frame);
    frame.actors.forEach((fa, i) => {
      assert.equal(fa.pose, poses[i]);
      assert.equal(fa.pose.lArm, arms[i]);
    });
    assert.equal(frame.ball.p, place);
  }
});
