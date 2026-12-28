// For the tests that time work against a budget (tests/clothFit.test.js, tests/playsim.test.js): the process's CPU time,
// and how much slower than an idle dev machine this one runs at this moment. A fixed piece of reference work (arithmetic
// over 2 MB, in a fresh array each round, as the timed work allocates) is timed with the same clock as the work, right
// beside it, against its best time on an idle dev machine (REF_MS). What slows the work slows it too: other processes on
// the cores and in the caches, a thread moved to an efficiency core, a lower clock. So a busy machine raises a budget by
// about as much as it slows this work, while a slowdown of the timed code itself, which this work does not share, still
// fails. Never under 1: an idle or a faster machine keeps the budget as written.
// CPU time rather than the wall clock: a process waiting for a core is not slow, and the suite runs files in parallel.
// Not a test file (node --test runs tests/*.test.js).

const ROUNDS = 4,
  LENGTH = 1 << 18; // doubles: 2 MB
// One unit's best CPU time on the dev Mac (Apple M-series, 4 performance and 6 efficiency cores) at its quietest, the
// process's (its helper threads count too)
export const REF_MS = 2.4;

// The process's CPU time so far, in ms.
export function cpuMs() {
  const c = process.cpuUsage();
  return (c.user + c.system) / 1000;
}
// The CPU time `work` takes, in ms.
export function cpuTime(work) {
  const t0 = cpuMs();
  work();
  return cpuMs() - t0;
}

let sink = 0; // what the work adds up, kept so the engine cannot skip it
function unit() {
  for (let round = 0; round < ROUNDS; round++) {
    const a = new Float64Array(LENGTH);
    for (let i = 0; i < LENGTH; i++) a[i] = Math.sqrt(i + round) * 1.0001;
    for (let i = 1; i < LENGTH; i++) a[i] += a[i - 1] * 0.5;
    sink += a[LENGTH - 1];
  }
}

// The reference work's CPU time now, per unit, over `units` units in a row (ms).
export function referenceMs(units = 1) {
  unit(); // compiled before it is timed, as it was for REF_MS
  return (
    cpuTime(() => {
      for (let k = 0; k < units; k++) unit();
    }) / units
  );
}

// How many times slower than the idle dev machine the reference work runs now (at least 1).
export function slowdown(units = 1) {
  return Math.max(1, referenceMs(units) / REF_MS);
}

// A budget written for the idle dev machine, raised for this one: by `busy` (slowdown()), or by `standing` (an
// allowance a kind of machine always gets, such as a CI runner's) when that is larger. Both say how much slower this
// machine runs than the dev machine, so they are never multiplied. Tested in tests/slowdown.test.js.
export const raised = (budgetMs, busy, standing = 1) => budgetMs * Math.max(busy, standing);
