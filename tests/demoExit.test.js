// Every way out of the judge demo is one function, src/ui/demo.js exitDemo: the guide's Exit, and whatever else opens
// the title while the demo is on (Settings' Back to title screen, the Season journal's Start a new season), which
// shell.js show hands to it. So the ways out cannot drift apart: whichever is taken, what the demo said goes with it, on
// screen or set aside for a live game's break (toast.js), and the title says only that the demo closed.
// scripts/e2e/demoClear.mjs takes each way in Chrome and WebKit.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
// A top-level function's source, from its head to its closing brace.
const body = (src, head) => {
  const at = src.indexOf(head);
  assert.ok(at >= 0, `${head} is there`);
  return src.slice(at, src.indexOf('\n}', at) + 2);
};
const UI = new URL('../src/ui/', import.meta.url);
const uiSources = () =>
  fs
    .readdirSync(UI, { recursive: true })
    .filter(f => f.endsWith('.js'))
    .map(f => [f, fs.readFileSync(new URL(f, UI), 'utf8')]);

test('the title opened while the demo is on is the demo’s Exit: shell.js show hands it to exitDemo first', () => {
  const show = body(read('../src/ui/shell.js'), 'function show(');
  assert.match(show, /^function show\(v\) \{\s*if \(v === 'landing' && demo\) return exitDemo\(\);/);
  assert.doesNotMatch(show, /leaveDemo|demo\.closed/, 'show leaves the demo through exitDemo only');
});

test('exitDemo leaves the demo, opens the title, clears what the demo said, then says it closed', () => {
  const exit = body(read('../src/ui/demo.js'), 'export function exitDemo(');
  const at = step => {
    const i = exit.indexOf(step);
    assert.ok(i > 0, `exitDemo calls ${step}`);
    return i;
  };
  const order = [
    'leaveDemo()', // first: the title is opened with the demo off, so show draws it instead of handing it back
    "go('landing')",
    'dropHeldToasts()', // what a live game set aside for its break, let out once the game is off screen
    'dismissToasts()', // what is on screen
    "notify(t('demo.closed')",
  ].map(at);
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
    'in that order',
  );
});

test('nothing else leaves the demo or says it closed', () => {
  const leaving = uiSources()
    .filter(([f, src]) => f !== 'demo.js' && /\bleaveDemo\b/.test(src))
    .map(([f]) => f);
  assert.deepEqual(leaving, [], 'leaveDemo is demo.js’s own');
  const closing = uiSources()
    .flatMap(([f, src]) => [...src.matchAll(/t\('demo\.closed'\)/g)].map(() => f))
    .sort();
  assert.deepEqual(closing, ['demo.js'], 'once, in exitDemo');
});
