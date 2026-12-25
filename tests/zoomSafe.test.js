// Safari (WebKit, so every browser on an iPhone or iPad) at a page zoom other than 100% (⌘− / ⌘+, or a page zoom set
// in its settings) gets three things in the stylesheets wrong that every other browser gets right. Measured in WebKit:
// - type built from viewport or container units (vw, cqw, cqh...) is shrunk or grown by the zoom a second time (at
//   85%, 12cqh came out 85% of 12cqh), where the same units anywhere else, and px everywhere, are right;
// - a container query's px threshold is compared with a box sized by its layout at the box's zoomed width (at 85% a
//   540px query wanted 636px), but an em threshold is right there;
// - and on a box given a width (or height) of its own the other way round: px right, em counted with the zoom.
// These tests keep the stylesheets to the forms that are right at any zoom (and exact at 100%).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SIZED, sizeProps, watchContainerSizes } from '../src/ui/containerSize.js';

const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const UI_CSS = fs
  .readdirSync(new URL('../src/ui/css/', import.meta.url))
  .filter(f => f.endsWith('.css'))
  .map(f => `../src/ui/css/${f}`);
const CSS_FILES = ['../src/style.css', '../src/theme.css', ...UI_CSS, '../src/a11y.css'];
const uncomment = css => css.replace(/\/\*[\s\S]*?\*\//g, '');
const tidy = v => v.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();
// Every rule with no block inside it: [selector, body]. An at-rule's own head is not a selector.
const rules = css => [...uncomment(css).matchAll(/([^{}@;]*)\{([^{}]*)\}/g)].map(m => [tidy(m[1]), m[2]]);
const declarations = (body, prop) =>
  [...body.matchAll(new RegExp(`(?:^|;)\\s*(${prop})\\s*:\\s*([^;]*)`, 'g'))].map(m => [m[1], tidy(m[2])]);
const customProps = css => {
  const props = new Map();
  for (const m of uncomment(css).matchAll(/(--[\w-]+)\s*:\s*([^;{}]*)/g))
    props.set(m[1], [...(props.get(m[1]) ?? []), tidy(m[2])]);
  return props;
};

// ---- Type ----

// Viewport and container units, as a length (5.4vw, 100cqh).
const UNITS = /\d(?:\.\d+)?(?:cq(?:w|h|i|b|min|max)|[dsl]?v(?:w|h|i|b|min|max))\b/;
// The measured sizes (containerSize.js): read as var(--pc-cw, 100cqw), the unit only until the first measure, and
// along the axis measured (a width in cqw or cqi, a height in cqh or cqb).
const MEASURED = new Map(
  SIZED.flatMap(({ w, h }) => [w && [w, /^100cq[wi]$/], h && [h, /^100cq[hb]$/]].filter(Boolean)),
);
const withoutMeasured = v =>
  v.replace(/var\((--[\w-]+),\s*([^()]*)\)/g, (all, name, fallback) =>
    MEASURED.get(name)?.test(fallback.trim()) ? '0px' : all,
  );
// The size in a font or font-size value: all of it, but for the shorthand's line height after a slash at the top level.
const sizePart = (prop, v) => {
  if (prop === 'font-size') return v;
  let depth = 0;
  for (let i = 0; i < v.length; i++) {
    if (v[i] === '(') depth++;
    if (v[i] === ')') depth--;
    if (v[i] === '/' && depth === 0) return v.slice(0, i);
  }
  return v;
};
// Does a size follow the zoomed units, itself or through a custom property it reads?
const followsUnits = (v, props, seen = new Set()) => {
  const rest = withoutMeasured(v);
  if (UNITS.test(rest)) return true;
  return [...rest.matchAll(/var\((--[\w-]+)/g)].some(
    ([, name]) =>
      !seen.has(name) && (props.get(name) ?? []).some(x => followsUnits(x, props, new Set([...seen, name]))),
  );
};
const unitTypeIn = (css, props) =>
  rules(css).flatMap(([sel, body]) =>
    declarations(body, 'font|font-size')
      .filter(([prop, v]) => followsUnits(sizePart(prop, v), props))
      .map(([, v]) => `${sel} { ${v} }`),
  );

// Type that may still follow viewport or container units, each with the reason.
const UNIT_TYPE_ALLOWED = [
  // The title screen and its menu: another session owns these files (title.css, title.full.css, title.compact.css).
  /^\.\.\/src\/ui\/css\/title(\.full|\.compact)?\.css$/,
  // The Locker room (lockers.css, lockers.full.css): its own page, left as it is by this fix.
  /^\.\.\/src\/ui\/css\/lockers(\.full|\.compact)?\.css$/,
];
// Titles that follow the window's width between two px sizes, left as they are: a page's (theme.css .page-head h1), the
// slim band's on Prep and the Skill tree (prep.full.css, skills.full.css) and a phone dialog's (dialogs.css). At the
// text size 1 the page's reaches its 56px cap from a window 1037px wide (1220px at 85%) and the slim band's is 44px at
// any width; at a larger text size or in a narrower window Safari at 85% sets them up to 15% small, never under their
// px floor. A phone dialog's 9vw is capped at 28px from a window 311px wide (366px at 85%).
const UNIT_TYPE_CAPPED = new Map([
  ['../src/theme.css', 1],
  ['../src/ui/css/prep.full.css', 1],
  ['../src/ui/css/skills.full.css', 1],
  ['../src/ui/css/dialogs.css', 1],
]);

test('no type is sized from viewport or container units, but from a measured size (Safari counts its page zoom twice there)', () => {
  const props = customProps(CSS_FILES.map(read).join('\n')),
    found = [];
  for (const f of CSS_FILES) {
    if (UNIT_TYPE_ALLOWED.some(r => r.test(f))) continue;
    const sizes = unitTypeIn(read(f), props);
    if (sizes.length !== (UNIT_TYPE_CAPPED.get(f) ?? 0)) found.push(`${f}: ${sizes.join(' | ')}`);
  }
  assert.deepEqual(found, []);
});
test('the type check reads shorthand, custom-property and measured sizes', () => {
  const props = customProps(
    '.a { --u: calc(var(--pc-cw, 100cqw) / 196); --v: calc(100cqw / 196); --w: calc(var(--pc-cw, 100cqh) / 196); }',
  );
  const caught = v => unitTypeIn(`.a { ${v} }`, props).length === 1;
  assert.equal(caught('font-size: 5.4vw'), true, 'a vw size is caught');
  assert.equal(
    caught('font: italic 800 clamp(12px, 9cqh, 16px) / 1 var(--display)'),
    true,
    'so is a shorthand one',
  );
  assert.equal(caught('font: 800 16px / 3dvh var(--display)'), false, 'a line height in units is not type');
  assert.equal(caught('font-size: calc(26 * var(--v))'), true, 'so is one through a custom property');
  assert.equal(caught('font-size: calc(26 * var(--u))'), false, 'a measured width passes');
  assert.equal(caught('font-size: calc(var(--gp-ch, 100cqh) / 100 * 9)'), false, 'and a measured height');
  assert.equal(
    caught('font-size: calc(26 * var(--w))'),
    true,
    'but not one that falls back along the other axis',
  );
  assert.equal(caught('font-size: calc(var(--nobody, 100cqw) / 2)'), true, 'nor a property nothing measures');
  assert.equal(caught('font-size: calc(15px * var(--ts, 1) * var(--ls, 1))'), false, 'a text size passes');
});

// ---- Container queries ----

const CONTAINER =
  /(?:^|;)\s*container\s*:\s*([\w-]+)\s*\/\s*(size|inline-size)|(?:^|;)\s*container-type\s*:\s*(size|inline-size)/;
// Each query: the file, the container's name ('' for the nearest container) and each size feature asked, with its
// axis (w or h) and the units of its thresholds.
const queries = (file, css) =>
  [...uncomment(css).matchAll(/@container\s+([\w-]*)\s*([^{]*)\{/g)].flatMap(([, name, cond]) =>
    [...cond.matchAll(/\(([^()]*)\)/g)]
      .map(([, f]) => [
        /\b(width|inline-size)\b/.test(f) ? 'w' : /\b(height|block-size)\b/.test(f) ? 'h' : '',
        f,
      ])
      .filter(([axis]) => axis)
      .map(([axis, f]) => ({
        file,
        name,
        axis,
        units: [...f.matchAll(/\d(?:\.\d+)?([a-z]+)/g)].map(m => m[1]),
      })),
  );
const ALL_QUERIES = CSS_FILES.flatMap(f => queries(f, read(f)));
const ALL_RULES = CSS_FILES.flatMap(file => rules(read(file)).map(([sel, body]) => ({ file, sel, body })));
const declaring = name => ALL_RULES.filter(({ body }) => CONTAINER.exec(body)?.[1] === name);

// Containers still asked in px, each with the reason. A box given a width or height of its own would belong here (px is
// right on it); none is asked in px now.
const PX_QUERIES_ALLOWED = new Map([
  // The Locker room's mood board (lockers.css), sized by its layout: at 85% Safari stands its columns two by two below
  // about 918px and one over another below 494px, not 780px and 420px. Its page is left as it is by this fix.
  ['lr-mood', '../src/ui/css/lockers.css'],
]);

test('a box sized by its layout is asked its width or height in em: Safari compares a px threshold with its zoomed size', () => {
  const px = ALL_QUERIES.filter(q => q.units.some(u => u !== 'em')).filter(
    q => PX_QUERIES_ALLOWED.get(q.name) !== q.file,
  );
  assert.deepEqual(
    px.map(q => `${q.file} @container ${q.name || '(nearest)'} ${q.axis}: ${q.units}`),
    [],
  );
});

// A width or height property that sizes the box itself on that axis: in px, a length or a custom property, not a share
// of its parent (a % in it makes it the layout's) and not a keyword.
const FIXED = v => !/%|^(auto|fit-content|min-content|max-content|stretch|-webkit-fill-available)$/.test(v);
const fixedAxes = body =>
  new Set(
    declarations(body, 'width|height|inline-size|block-size')
      .filter(([, v]) => FIXED(v))
      .map(([p]) => (/width|inline/.test(p) ? 'w' : 'h')),
  );
test('a box given a width or height of its own is not asked that size in em: Safari counts the zoom in the em there', () => {
  const props = customProps(CSS_FILES.map(read).join('\n'));
  const wrong = [];
  for (const q of ALL_QUERIES.filter(q => q.name && q.units.includes('em')))
    for (const { file, sel, body } of declaring(q.name)) {
      const own = [...declarations(body, 'width|height|inline-size|block-size')].filter(
        ([p, v]) => (/width|inline/.test(p) ? 'w' : 'h') === q.axis && FIXED(v),
      );
      // a custom property is the layout's if every value it is given is a share
      const fixed = own.filter(
        ([, v]) =>
          !/^var\((--[\w-]+)\)$/.test(v) || (props.get(/--[\w-]+/.exec(v)[0]) ?? []).some(x => FIXED(x)),
      );
      if (fixed.length)
        wrong.push(`${file} ${sel} (container ${q.name}, ${q.axis}): ${fixed.map(d => d.join(': '))}`);
    }
  assert.deepEqual([...new Set(wrong)], []);
});
test('the query checks read names, range syntax and the box’s own size', () => {
  const qs = queries('a.css', '@container pc (12.5em < height <= 14em) {} @container (max-width: 540px) {}');
  assert.deepEqual(qs, [
    { file: 'a.css', name: 'pc', axis: 'h', units: ['em', 'em'] },
    { file: 'a.css', name: '', axis: 'w', units: ['px'] },
  ]);
  assert.deepEqual(
    queries('a.css', '@container gp (aspect-ratio > 1.4) and (max-height: 8em) {}').map(q => q.axis),
    ['h'],
  );
  assert.deepEqual([...fixedAxes('width: var(--pc-w); max-width: 100%; aspect-ratio: 7 / 10')], ['w']);
  assert.deepEqual([...fixedAxes('inset: 0; width: 100%; height: calc(100% - 4px)')], []);
  assert.deepEqual(
    [...fixedAxes('min-width: 300px; max-height: 40vh')],
    [],
    'limits leave the size to the layout',
  );
});

// ---- The measured sizes ----

test('each card size sets its type unit with its unit: the same share of the card, measured in px', () => {
  // --pc-u is one px of the card at its 1× width, in cqw, for everything but type (right at any zoom there); --pc-tu
  // is the same share of the width ui/containerSize.js measures (--pc-cw), for type (card.css)
  const sets = ALL_RULES.filter(({ body }) => /(?:^|;)\s*--pc-u\s*:/.test(body)).map(
    ({ file, sel, body }) => {
      const [[, u]] = declarations(body, '--pc-u'),
        tu = declarations(body, '--pc-tu')[0]?.[1];
      return [`${file} ${sel}`, tu, u.replace('100cqw', 'var(--pc-cw, 100cqw)')];
    },
  );
  assert.ok(sets.length >= 5);
  for (const [where, tu, expected] of sets) assert.equal(tu, expected, where);
});

test('a measured size is a px string for each custom property its kind has', () => {
  assert.deepEqual(sizeProps({ w: '--a-cw' }, { inlineSize: 196.5, blockSize: 280 }), [
    ['--a-cw', '196.5px'],
  ]);
  assert.deepEqual(sizeProps({ w: '--a-cw', h: '--a-ch' }, { inlineSize: 521.75, blockSize: 799.5 }), [
    ['--a-cw', '521.75px'],
    ['--a-ch', '799.5px'],
  ]);
  assert.deepEqual(sizeProps({ h: '--a-ch' }, { inlineSize: 10, blockSize: 0 }), [['--a-ch', '0px']]);
});
test('every measured box is a container on the axes measured, and every measured size is read with its unit as the fallback', () => {
  const all = CSS_FILES.map(read).join('\n');
  for (const { sel, w, h } of SIZED) {
    const types = ALL_RULES.filter(r => r.sel.split(',').some(x => x.trim() === sel))
      .map(({ body }) => CONTAINER.exec(body))
      .filter(Boolean)
      .map(m => m[2] ?? m[3]);
    assert.ok(types.length, `${sel} is a container`);
    if (h) assert.ok(types.includes('size'), `${sel} is a size container: its height is measured`);
    for (const name of [w, h].filter(Boolean)) {
      const reads = [...uncomment(all).matchAll(new RegExp(`var\\(${name}\\b\\s*(,\\s*([^()]*))?\\)`, 'g'))];
      assert.ok(reads.length, `${name} is read`);
      for (const m of reads)
        assert.ok(MEASURED.get(name).test((m[2] ?? '').trim()), `${name} read as ${m[0]}`);
    }
  }
});

// A page with no layout: elements with classes, a ResizeObserver the test drives and a MutationObserver it calls.
function fakePage() {
  const observers = { sizes: null, boxes: null };
  const el = (cls, kids = []) => {
    const node = {
      nodeType: 1,
      cls,
      kids,
      isConnected: true,
      props: {},
      style: { setProperty: (k, v) => (node.props[k] = v) },
      matches: sel => sel.split(',').some(s => s.trim() === `.${cls}`),
      querySelectorAll: sel =>
        kids.flatMap(k => [...(k.matches(sel) ? [k] : []), ...k.querySelectorAll(sel)]),
    };
    return node;
  };
  const win = {
    ResizeObserver: class {
      constructor(cb) {
        this.cb = cb;
        this.watched = new Set();
        observers.sizes = this;
      }
      observe(t) {
        this.watched.add(t);
      }
      unobserve(t) {
        this.watched.delete(t);
      }
      disconnect() {
        this.watched.clear();
      }
    },
    MutationObserver: class {
      constructor(cb) {
        this.cb = cb;
        observers.boxes = this;
      }
      observe() {}
      disconnect() {
        this.cb = null;
      }
    },
  };
  const card = el('pc'),
    panel = el('gp-panel'),
    root = el('root', [el('page', [card, el('other')]), panel]);
  return { doc: { defaultView: win, documentElement: root }, observers, card, panel, el };
}

test('every measured box on the page is watched, and its size lands in its custom properties in px', () => {
  const { doc, observers, card, panel } = fakePage();
  const stop = watchContainerSizes(doc);
  assert.deepEqual([...observers.sizes.watched], [card, panel]);
  observers.sizes.cb([
    { target: card, contentBoxSize: [{ inlineSize: 143.4375, blockSize: 204.90625 }] },
    { target: panel, contentRect: { width: 521.75, height: 799.5 } },
  ]);
  assert.deepEqual(card.props, { '--pc-cw': '143.4375px' });
  assert.deepEqual(panel.props, { '--gp-cw': '521.75px', '--gp-ch': '799.5px' });
  stop();
  assert.equal(observers.sizes.watched.size, 0);
  assert.equal(observers.boxes.cb, null);
});
test('a box that comes is watched and one that goes is let go', () => {
  const { doc, observers, card, el } = fakePage();
  watchContainerSizes(doc);
  const later = el('pc'),
    dialog = el('modal', [el('pf-stage', [el('pf-hero')])]);
  observers.boxes.cb([{ addedNodes: [later, dialog, { nodeType: 3 }], removedNodes: [card] }]);
  const watched = [...observers.sizes.watched].map(n => n.cls);
  assert.deepEqual(watched, ['gp-panel', 'pc', 'pf-stage', 'pf-hero']);
});
test('without the observers (an old browser, or no window) nothing is watched and the stop does nothing', () => {
  assert.doesNotThrow(() => watchContainerSizes({ defaultView: {}, documentElement: null })());
  assert.doesNotThrow(() => watchContainerSizes({ defaultView: null, documentElement: null })());
});
