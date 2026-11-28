import test from 'node:test';
import assert from 'node:assert/strict';
import { PREP } from '../src/prepPlan.js';
import { BASIC_MOVES, SKILL_TREE } from '../src/skills.js';
import {
  DRAWING_KEYS,
  drawing,
  drawingCss,
  installDrawings,
  syncDrawings,
} from '../src/ui/drawings/index.js';

const ids = s => [...s.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
const refs = s => [...s.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)].map(m => m[1] || m[2]);
test('44 drawings: 4 sections, 14 pages, 7 sessions, 13 moves and 6 game plans, keyed like the game', () => {
  assert.deepEqual(DRAWING_KEYS.sessions, PREP);
  assert.deepEqual(
    [...DRAWING_KEYS.moves].sort(),
    [
      ...BASIC_MOVES,
      ...Object.values(SKILL_TREE)
        .flat()
        .map(n => n.key),
    ].sort(),
  );
  assert.deepEqual(DRAWING_KEYS.plans, ['balanced', 'zone', 'pressure', 'perimeter', 'steady', 'fast']);
  assert.equal(Object.values(DRAWING_KEYS).flat().length, 44);
  for (const [g, keys] of Object.entries(DRAWING_KEYS))
    for (const k of keys) assert.match(drawing(g, k), /^<span class="ka-art ka-art-/, `${g}.${k}`);
});
test('a drawing is decoration: hidden from screen readers, never focusable, digits only', () => {
  for (const [g, keys] of Object.entries(DRAWING_KEYS))
    for (const k of keys) {
      const d = drawing(g, k);
      assert.match(d, /^<span[^>]*aria-hidden="true"/);
      assert.match(d, /<svg[^>]*focusable="false"/);
      for (const m of d.matchAll(/<text[^>]*>([^<]*)</g)) assert.doesNotMatch(m[1], /\p{L}/u, `${g}.${k}`);
    }
});
test('two copies of one drawing share no id, and each copy points only at its own ids', () => {
  const a = drawing('moves', 'spin'),
    b = drawing('moves', 'spin');
  assert.deepEqual(
    ids(a).filter(x => ids(b).includes(x)),
    [],
  );
  for (const c of [a, b]) for (const r of refs(c)) assert.ok(ids(c).includes(r), r);
});
test('the merged stylesheet has no collisions: classes and keyframes namespaced by group, none twice', () => {
  const css = drawingCss(),
    frames = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]);
  assert.equal(new Set(frames).size, frames.length);
  for (const f of frames) assert.match(f, /^ka-(sc|se|mv|pl)-/);
  for (const c of new Set([...css.matchAll(/\.(ka[\w-]*)/g)].map(m => m[1])))
    assert.match(c, /^ka(-g-(sc|se|mv|pl)|-key-[\w-]+|-art(-\w+)?|-(sc|se|mv|pl)-[\w-]+)?$/, c);
});
test('no rule animates a drawing’s root, so the Spin badge stops spinning', () => {
  for (const m of drawingCss().matchAll(/([^{}]+)\{([^{}]*animation[^{}]*)\}/g))
    assert.doesNotMatch(m[1], /\.ka-(key|g)-[\w-]+\s*(,|$)/, m[1]);
});
test('reduced motion (the system’s or the game’s) and Low graphics stop every drawing, root included', () => {
  const css = drawingCss();
  assert.match(
    css,
    /prefers-reduced-motion: reduce\)\s*\{\s*\.ka,\s*\.ka \*\s*\{\s*animation:\s*none\s*!important/,
  );
  for (const c of ['a11y-reduced-motion', 'gfx-low'])
    assert.ok(css.includes(`.${c} .ka,`) && css.includes(`.${c} .ka *`), c);
});
test('an unknown drawing is empty, not an error', () => {
  assert.equal(drawing('moves', 'nope'), '');
  assert.equal(drawing('nope', 'week'), '');
});
test('the stylesheet goes into the page once, however often it is installed', () => {
  const added = [];
  const doc = {
    getElementById: id => added.find(s => s.id === id) ?? null,
    createElement: () => ({}),
    head: { append: el => added.push(el) },
  };
  installDrawings(doc);
  installDrawings(doc);
  assert.equal(added.length, 1);
  assert.equal(added[0].id, 'ka-css');
  assert.equal(added[0].textContent, drawingCss());
});
test('a redraw pins every loop to the timeline’s start, a drawing’s own too, and not one-off motion', () => {
  const anim = iterations => ({ effect: { getTiming: () => ({ iterations }) }, startTime: 900 });
  const page = anim(Infinity),
    once = anim(1),
    art = anim(Infinity); // a drawing that content-visibility skips: only the drawing itself reports its loops
  const svg = { getAnimations: () => [art] };
  syncDrawings({ getAnimations: () => [page, once], querySelectorAll: () => [svg] });
  assert.deepEqual([page.startTime, art.startTime, once.startTime], [0, 0, 900]);
  for (const root of [undefined, null, {}]) assert.doesNotThrow(() => syncDrawings(root));
});
