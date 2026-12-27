import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PREP } from '../src/prepPlan.js';
import { BASIC_MOVES, SKILL_TREE } from '../src/skills.js';
import {
  DRAWING_KEYS,
  EXTRAS,
  FLASHES,
  TWINKLES,
  drawing,
  drawingCss,
  installDrawings,
  syncDrawings,
} from '../src/ui/drawings/index.js';

const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');

const ids = s => [...s.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
const refs = s => [...s.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)].map(m => m[1] || m[2]);
test('45 drawings: 4 sections, 14 pages, 8 sessions, 13 moves and 6 game plans, keyed like the game', () => {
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
  assert.equal(Object.values(DRAWING_KEYS).flat().length, 45);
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
test('Fewer flashes removes every burst, flash and glint and holds every twinkle steady; Simplified interface hides the sheens and particles', () => {
  const rules = [...drawingCss().matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(m => ({
    sels: m[1].split(',').map(s => s.trim()),
    decl: m[2],
  }));
  const ruled = (sel, decl) => rules.some(r => r.sels.includes(sel) && r.decl.includes(decl));
  for (const p of FLASHES) assert.ok(ruled(`.a11y-no-flash ${p}`, 'display:none'), p);
  for (const p of TWINKLES) assert.ok(ruled(`.a11y-no-flash ${p}`, 'animation:none!important'), p);
  for (const p of EXTRAS) assert.ok(ruled(`.a11y-simple ${p}`, 'display:none'), p);
  // every listed part is drawn somewhere, so a list cannot name a class the art no longer has
  const art = Object.entries(DRAWING_KEYS)
    .flatMap(([g, keys]) => keys.map(k => drawing(g, k)))
    .join('');
  for (const p of [...FLASHES, ...TWINKLES, ...EXTRAS]) {
    const cls = /\.([\w-]+)/.exec(p)[1];
    assert.match(art, new RegExp(`class="([^"]* )?${cls}( [^"]*)?"`), p);
  }
  // what the review found still moving: each badge's star burst, the shooting rim's flash, the badge sheen, the sparkles
  for (const k of DRAWING_KEYS.moves) assert.ok(FLASHES.includes(`.ka-mv-${k}-bu`), k);
  for (const p of ['.ka-se-sh-fl', '.ka-mv-sh']) assert.ok(FLASHES.includes(p), p);
  for (const p of ['.ka-sc-tw', '.ka-mv-tw']) assert.ok(TWINKLES.includes(p) && EXTRAS.includes(p), p);
  assert.ok(EXTRAS.includes('.ka-mv-sh'));
});
test('Low graphics holds the drawings still wherever Auto steps down: the class follows the setting and the gym on every settings change, render and 100 ms tick, and never changes the gym', () => {
  const shell = read('../src/ui/shell.js'),
    main = read('../src/main.js');
  const body = (src, head) => {
    const at = src.indexOf(head);
    assert.ok(at >= 0, head);
    return src.slice(at, src.indexOf('\n}\n', at));
  };
  const sync = body(shell, 'export function syncGfxClass()');
  assert.match(
    sync,
    /classList\.toggle\('gfx-low', getA11y\(\)\.graphics === 'low' \|\| arena\.level === 'low'\)/,
  );
  assert.doesNotMatch(sync, /arena\.\w+\s*=(?!=)|arena\.\w+\(/, 'the gym is read, never changed');
  for (const f of ['export function applyArena()', 'export function render()'])
    assert.match(body(shell, f), /\bsyncGfxClass\(\);/, f);
  assert.match(/setInterval\(\(\) => \{([\s\S]*?)\}, 100\);/.exec(main)[1], /\bsyncGfxClass\(\);/);
});

test('another sport’s section scenes are basketball’s with its own pieces: none given draws basketball’s, byte for byte', async () => {
  // Arrange
  const { sectionScenes, sections } = await import('../src/ui/drawings/scenes.js');
  // Act
  const same = sectionScenes(),
    other = sectionScenes({ key: 'x', ball: () => '<i-ball/>', board: '<i-board/>' });
  // Assert
  for (const k of ['week', 'team', 'shop']) assert.equal(same[k], sections[k], k);
  assert.match(other.week, /class="ka ka-g-sc ka-key-sections-week-x"/);
  assert.match(other.week, /id="ka-week-x-bg"/);
  assert.ok(other.week.includes('<i-board/>') && other.week.includes('<i-ball/>'));
  assert.ok(!other.week.includes('<circle cx="200" cy="140" r="6"'), 'no hoop on the board');
  assert.equal(other.shop.split('<i-ball/>').length - 1, 6, 'the crate holds six of its balls');
});
