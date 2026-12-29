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
import { TIERS } from '../src/tiers.js';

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

// ---- What the tests read ----

// Every stylesheet of the game's own that a page loads, as a URL: those a module imports (src/main.js, or a sport's
// code wherever it is put) and those a page in the project's root links from src. public/fonts/fonts.css only declares
// the faces (@font-face), so it is not one.
const ROOT = new URL('../', import.meta.url);
function loadedStylesheets(modules, pages) {
  const urls = [
    ...modules.flatMap(([url, js]) =>
      [...js.matchAll(/^\s*import\s+['"](\.{1,2}\/[^'"]+\.css)['"]/gm)].map(m => new URL(m[1], url).href),
    ),
    ...pages.flatMap(html =>
      [...html.matchAll(/<link\b[^>]*\bhref="\/(src\/[^"]+\.css)"/g)].map(m => new URL(m[1], ROOT).href),
    ),
  ];
  return [...new Set(urls)];
}
const SRC_MODULES = fs
  .readdirSync(new URL('../src/', import.meta.url), { recursive: true })
  .filter(f => f.endsWith('.js'))
  .map(f => new URL(`../src/${f}`, import.meta.url))
  .map(url => [url.href, fs.readFileSync(url, 'utf8')]);
const PAGES = fs
  .readdirSync(ROOT)
  .filter(f => f.endsWith('.html'))
  .map(f => fs.readFileSync(new URL(f, ROOT), 'utf8'));

test('the tests read every stylesheet a page loads, the sports’ wherever they are put', () => {
  const checked = new Set(CSS_FILES.map(f => new URL(f, import.meta.url).href)),
    loaded = loadedStylesheets(SRC_MODULES, PAGES);
  assert.ok(
    loaded.includes(new URL('../src/a11y.css', import.meta.url).href),
    'src/main.js’s imports are found',
  );
  assert.deepEqual(
    loaded.filter(u => !checked.has(u)).map(u => u.slice(ROOT.href.length)),
    [],
  );
});
test('the stylesheet check reads imports beside any module and links from src', () => {
  const at = f => new URL(f, ROOT).href;
  assert.deepEqual(
    loadedStylesheets(
      [
        [at('src/sports/soccer/ui/live.js'), "import './live.css';\nimport { x } from '../y.js';"],
        [at('src/main.js'), "import './ui/css/card.css';\n// import './gone.css';"],
      ],
      [
        '<link rel="stylesheet" href="/fonts/fonts.css" /><link rel="stylesheet" href="/src/ui/css/field2d.css" />',
      ],
    ),
    [at('src/sports/soccer/ui/live.css'), at('src/ui/css/card.css'), at('src/ui/css/field2d.css')],
  );
});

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

// A selector list's selectors (at ','), or a selector's compounds (at a combinator), split outside brackets.
const splitOutside = (s, at) => {
  const parts = [''];
  let depth = 0;
  for (const ch of s) {
    if ('(['.includes(ch)) depth++;
    if (')]'.includes(ch)) depth--;
    if (depth === 0 && at.test(ch)) parts.push('');
    else parts[parts.length - 1] += ch;
  }
  return parts.map(p => p.trim()).filter(Boolean);
};
// The classes of the element a selector styles (its last compound): none when it styles a pseudo-element, and not the
// ones under :not() or :has(), which leave this element out or name others.
const subjectClasses = sel => {
  const subject = splitOutside(sel, /[\s>+~]/).at(-1) ?? '';
  if (/::|:(?:before|after)\b/.test(subject)) return [];
  return [...subject.replace(/:(?:not|has)\((?:[^()]|\([^()]*\))*\)/g, '').matchAll(/\.([\w-]+)/g)].map(
    m => m[1],
  );
};
const one = (body, prop) => declarations(body, prop)[0]?.[1];
// The size container a rule declares, by the shorthand or the longhands: its names (none: only a query with no name
// asks it), its type and the classes of the element it is on.
const containersIn = ({ file, sel, body }) => {
  const short = one(body, 'container')
    ?.split('/')
    .map(s => s.trim());
  const type = short ? short[1] : one(body, 'container-type');
  if (!/^(size|inline-size)$/.test(type ?? '')) return [];
  const names = (short ? short[0] : (one(body, 'container-name') ?? ''))
    .split(' ')
    .filter(n => n && n !== 'none');
  return [{ file, sel, names, type, classes: [...new Set(splitOutside(sel, /,/).flatMap(subjectClasses))] }];
};
const ALL_CONTAINERS = ALL_RULES.flatMap(containersIn);
// The containers that may answer a query, on its axis (a height only a size container): those of its name, or for a
// query with no name (the nearest container) every container of its page's stylesheets (the file with its .full and
// .compact parts), as which one is nearest is the page's to say.
const page = f => f.replace(/\.(full|compact)\.css$/, '.css');
const answering = (q, containers) =>
  containers.filter(
    c =>
      (q.name ? c.names.includes(q.name) : page(c.file) === page(q.file)) &&
      (q.axis === 'w' || c.type === 'size'),
  );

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
// of its parent (a % in it makes it the layout's) and not a keyword. A custom property is the layout's only if every
// value it is given is a share; one no stylesheet gives a value (set from a script) counts as a size.
const FIXED = v => !/%|^(auto|fit-content|min-content|max-content|stretch|-webkit-fill-available)$/.test(v);
const AXIS_PROPS = { w: 'width|inline-size', h: 'height|block-size' };
const fixedOn = (body, axis, props = new Map()) =>
  declarations(body, AXIS_PROPS[axis])
    .filter(
      ([, v]) =>
        FIXED(v) && (!/^var\(--[\w-]+\)$/.test(v) || (props.get(/--[\w-]+/.exec(v)[0]) ?? [v]).some(FIXED)),
    )
    .map(d => d.join(': '));

// The card's own element carries its size, its tier and its states as classes besides .pc (views/playerCard.js
// `classes`), and a rule on any of them sizes the card as one on .pc does: the phone's bench card is
// .pc-small[data-role='bench']. Read from the markup, so a class the card gains is covered.
const CARD_JS = read('../src/ui/views/playerCard.js');
const CARD_VALUES = {
  size: [...(/const PORTRAIT_PX = \{([^}]*)\}/.exec(CARD_JS)?.[1] ?? '').matchAll(/(\w+):/g)].map(m => m[1]),
  tier: TIERS.map(x => x.key),
};
const cardClasses = js => {
  const list = /const classes = \[([^\]]*)\]/.exec(js)?.[1] ?? '';
  return [
    ...[...list.matchAll(/'([\w-]+)'/g)].map(m => m[1]),
    ...[...list.matchAll(/`([\w-]*)\$\{(\w+)\}`/g)].flatMap(([, pre, k]) =>
      (CARD_VALUES[k] ?? [`{${k}}`]).map(v => pre + v),
    ),
  ];
};
// The soccer score bug's element is football's bug as well (sports/soccer/ui/views/bug.js), so a rule on .fbg-bug
// (footballgame.css) sizes it as one on .scg-bug does. Read from the markup.
const bugClasses = js => /class="([^"]*\bscg-bug\b[^"]*)"/.exec(js)?.[1].split(/\s+/) ?? [];
const BUG_JS = read('../src/sports/soccer/ui/views/bug.js');
// The other classes a rule may name the element of a container by (a container's own classes come from the rule that
// declares it). A container queried in em whose element takes a size from a class of its own belongs here too.
const SAME_BOX = new Map([
  ['pc', cardClasses(CARD_JS)],
  ['scg-bug', bugClasses(BUG_JS)],
]);

// Every size of its own that a rule gives a box on an axis it is asked in em (any rule whose element is the container's:
// it names one of its classes), and what the check could not follow: a query no container answers, or a container
// with no class to find its rules by.
function fixedEmSizes(qs, all, props) {
  const containers = all.flatMap(containersIn),
    named = all.map(r => ({ ...r, classes: splitOutside(r.sel, /,/).flatMap(subjectClasses) })),
    found = [],
    lost = [];
  for (const q of qs.filter(q => q.units.includes('em'))) {
    const asked = answering(q, containers);
    if (!asked.length)
      lost.push(`${q.file} @container ${q.name || '(nearest)'} ${q.axis}: no container answers it`);
    for (const c of asked) {
      const own = new Set(c.classes.flatMap(k => [k, ...(SAME_BOX.get(k) ?? [])]));
      if (!own.size) lost.push(`${c.file} ${c.sel}: no class names the container's element`);
      for (const { file, sel, body, classes } of named)
        if (classes.some(k => own.has(k)))
          for (const d of fixedOn(body, q.axis, props))
            found.push(`${file} ${sel} (container ${q.name || '(nearest)'}, ${q.axis}): ${d}`);
    }
  }
  return { found: [...new Set(found)], lost: [...new Set(lost)] };
}

// Sizes of its own on an axis asked in em, each with the reason, as written: a changed one is argued again. Safari counts
// the zoom into the em there (at 85%, 12.5em acts as 10.6em), so such a size must lie clear of every threshold.
const FIXED_EM_ALLOWED = [
  // The phone's bench card, upright and sideways (roster.compact.css): 102px and 100px tall in the card's em of 16px,
  // both at the text size, so 6.375 and 6.25 lines at any text size. The card's least height threshold is 12.5em
  // (card.css), which Safari takes as 12.5em × the zoom: still over both at any zoom over 51%, so every height query
  // answers as at 100%.
  "../src/ui/css/roster.compact.css :root[data-mode='compact'] body[data-view='roster'] .pc-small[data-role='bench'] (container pc, h): height: calc(102px * var(--ts, 1) * var(--ls, 1))",
  "../src/ui/css/roster.compact.css :root[data-mode='compact'] body[data-view='roster'] .pc-small[data-role='bench'] (container pc, h): height: calc(100px * var(--ts, 1) * var(--ls, 1))",
];

test('a box given a width or height of its own is not asked that size in em: Safari counts the zoom in the em there', () => {
  const { found, lost } = fixedEmSizes(ALL_QUERIES, ALL_RULES, customProps(CSS_FILES.map(read).join('\n')));
  assert.deepEqual(lost, []);
  assert.deepEqual(
    found.filter(f => !FIXED_EM_ALLOWED.includes(f)),
    [],
  );
  assert.deepEqual(
    FIXED_EM_ALLOWED.filter(f => !found.includes(f)),
    [],
    'an allowed size that is gone comes off the list',
  );
});
test('the size check finds a size set by any rule on the box, by the card’s own classes, longhands and no name', () => {
  const check = css =>
    fixedEmSizes(
      queries('a.css', css),
      rules(css).map(([sel, body]) => ({ file: 'a.css', sel, body })),
      customProps(css),
    );
  assert.deepEqual(
    check(
      '.sf-card { container: sf-card / inline-size; } @container sf-card (min-width: 18.75em) { .x { top: 0; } } .page .sf-card:hover { width: 320px; }',
    ).found,
    ['a.css .page .sf-card:hover (container sf-card, w): width: 320px'],
    'a size outside the rule that declares the container',
  );
  assert.deepEqual(
    check(
      ".pc { container: pc / size; } @container pc (max-height: 14em) { .x { top: 0; } } .bn .pc-small[data-role='bench'] { height: calc(208px * var(--ts, 1)); }",
    ).found,
    ["a.css .bn .pc-small[data-role='bench'] (container pc, h): height: calc(208px * var(--ts, 1))"],
    'a size on one of the card’s own classes',
  );
  assert.deepEqual(
    check(
      '.a { container-name: a; container-type: inline-size; } .a { inline-size: 300px; } @container a (max-width: 20em) { .x { top: 0; } }',
    ).found,
    ['a.css .a (container a, w): inline-size: 300px'],
    'a container declared by its longhands',
  );
  assert.deepEqual(
    check(
      '.b { container-type: inline-size; width: var(--b); } .c { --b: 30px; } @container (max-width: 20em) { .x { top: 0; } }',
    ).found,
    ['a.css .b (container (nearest), w): width: var(--b)'],
    'a query with no name asks the containers of its page',
  );
  assert.deepEqual(
    check(
      '.d { container: d / inline-size; width: calc(100% - 4px); max-width: 300px; height: 40px; } .d::before, .d > .e, .d:not(.f) .g { width: 9px; } @container d (min-width: 20em) { .x { top: 0; } }',
    ).found,
    [],
    'not a share, a limit, another axis, a pseudo-element or a descendant',
  );
  assert.deepEqual(
    check(
      '@container nobody (min-width: 20em) { .x { top: 0; } } .h { container: h / inline-size; } @container h (min-height: 2em) { .x { top: 0; } } [data-k] { container: k / inline-size; } @container k (min-width: 2em) { .x { top: 0; } }',
    ).lost,
    [
      'a.css @container nobody w: no container answers it',
      'a.css @container h h: no container answers it',
      "a.css [data-k]: no class names the container's element",
    ],
    'what it cannot follow fails',
  );
});
test('the card’s own classes are read from its markup', () => {
  const own = SAME_BOX.get('pc');
  for (const c of [
    'pc',
    'pc-big',
    'pc-small',
    'pc-mini',
    'pc-gold',
    'pc-legend',
    'pc-lit',
    'pc-picked',
    'pc-out',
  ])
    assert.ok(own.includes(c), c);
  assert.deepEqual(
    own.filter(c => !/^pc(-[a-z]+)?$/.test(c)),
    [],
    'every class built from a value the check knows',
  );
  assert.deepEqual(cardClasses("const classes = ['pc', `pc-${mood}`, out && 'pc-out'];"), [
    'pc',
    'pc-out',
    'pc-{mood}',
  ]);
});
test('the soccer score bug’s own classes are read from its markup', () => {
  assert.deepEqual(SAME_BOX.get('scg-bug').toSorted(), ['fbg-bug', 'scg-bug']);
  assert.deepEqual(bugClasses('<div class="a scg-bug b" id="x">'), ['a', 'scg-bug', 'b']);
  assert.deepEqual(bugClasses('<div class="scg-bugs">'), []);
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
  const card = 'width: var(--pc-w); max-width: 100%; aspect-ratio: 7 / 10';
  assert.deepEqual(fixedOn(card, 'w'), ['width: var(--pc-w)']);
  assert.deepEqual(fixedOn(card, 'h'), []);
  assert.deepEqual(
    fixedOn(card, 'w', new Map([['--pc-w', ['100%', 'calc(50% - 2px)']]])),
    [],
    'a share by a property',
  );
  for (const axis of ['w', 'h']) {
    assert.deepEqual(fixedOn('inset: 0; width: 100%; height: calc(100% - 4px)', axis), []);
    assert.deepEqual(
      fixedOn('min-width: 300px; max-height: 40vh', axis),
      [],
      'limits leave the size to the layout',
    );
  }
  assert.deepEqual(
    containersIn({
      file: 'a.css',
      sel: '#modal.full > .modal-content, :is(.x, .y)::before',
      body: 'container: pf q / inline-size',
    }),
    [
      {
        file: 'a.css',
        sel: '#modal.full > .modal-content, :is(.x, .y)::before',
        names: ['pf', 'q'],
        type: 'inline-size',
        classes: ['modal-content'],
      },
    ],
  );
  assert.deepEqual(
    subjectClasses(
      ":root[data-mode='compact'] body[data-view='roster'] .pc-small[data-role='bench']:not(.pc-out)",
    ),
    ['pc-small'],
  );
});

// ---- Query boxes ----

// A box asked its width in em where the page's breakpoints were px has type of its own at 16px, at any text size, so
// each em breakpoint is its px one (540px is 33.75em) at any text size and at any Safari zoom (live.css .post-board
// says why). These are the one font size in src/ui/css written in px without the text size (CLAUDE.md asks for
// calc(Npx * var(--ts, 1) * var(--ls, 1))), on purpose: they set no words, as what is in each box takes back the page's
// size, and in the text size's form they would move every breakpoint with the text size at 100% too. Each box, its
// file and the rule that gives its contents back the page's size:
const QUERY_BOXES = [
  ['../src/ui/css/live.css', '.post-board', '.post-in'],
  ['../src/ui/css/live.css', '.keys', '.keys-table'],
  [
    '../src/ui/css/roster-profile.css',
    '#modal.full > .modal-content',
    ':where(#modal.full > .modal-content) > *',
  ],
  ['../src/ui/css/gameday.css', '.gd-mu', ':where(.gd-mu) > *'],
  ['../src/ui/css/data.css', '.dk-hero', ':where(.dk-hero, .dk-season) > *'],
  ['../src/ui/css/data.css', '.dk-season', ':where(.dk-hero, .dk-season) > *'],
  ['../src/ui/css/roster.css', '.ct-court', ':where(.ct-court) > *'],
  ['../src/ui/css/staff.css', '.sf-card', '.sf-card > .sf-in'],
  // the soccer score bug (references/multi-sport), its team names hidden under 600px
  ['../src/ui/css/soccergame.css', '.scg-bug', ':where(.scg-bug) > *'],
  // the eleven's pitch before the kick-off (the desktop session's soccer), its names smaller under 420px
  ['../src/ui/css/soccergame.css', '.scp-pitch', ':where(.scp-pitch) > *'],
];
const fontSizesOf = (file, sel) =>
  rules(read(file))
    .filter(([s]) => s === sel)
    .flatMap(([, body]) => declarations(body, 'font-size').map(d => d[1]));
// A font size given as a bare px length (in the shorthand, its size, before the line height).
const barePx = (prop, v) => splitOutside(sizePart(prop, v), /\s/).some(x => /^\d+(?:\.\d+)?px$/.test(x));

test('a query box keeps 16px type at any text size, so its em breakpoints are its px ones, and gives what is in it the page’s size', () => {
  const [pageSize] = fontSizesOf('../src/style.css', ':root');
  assert.equal(pageSize, 'calc(15px * var(--ts, 1) * var(--ls, 1))');
  for (const [file, box, contents] of QUERY_BOXES) {
    assert.deepEqual(
      fontSizesOf(file, box),
      ['16px'],
      `${file} ${box}: 16px at any text size, or its em breakpoints move with the text size`,
    );
    assert.deepEqual(
      fontSizesOf(file, contents),
      [pageSize],
      `${file} ${contents}: the page's size, as on :root`,
    );
    assert.ok(
      ALL_QUERIES.some(
        q =>
          q.units.includes('em') && answering(q, ALL_CONTAINERS).some(c => c.file === file && c.sel === box),
      ),
      `${file} ${box} is asked in em`,
    );
  }
  const bare = UI_CSS.flatMap(f =>
    rules(read(f)).flatMap(([sel, body]) =>
      declarations(body, 'font|font-size')
        .filter(([p, v]) => barePx(p, v))
        .map(([, v]) => `${f} ${sel}: ${v}`),
    ),
  );
  assert.deepEqual(
    bare.toSorted(),
    QUERY_BOXES.map(([f, box]) => `${f} ${box}: 16px`).toSorted(),
    'no other type is in px without the text size',
  );
});
test('the bare px check reads the shorthand’s size and leaves the text size’s form', () => {
  assert.equal(barePx('font-size', '16px'), true);
  assert.equal(barePx('font', '700 14px / 1 var(--display)'), true);
  assert.equal(barePx('font', '700 14px var(--display)'), true);
  assert.equal(barePx('font-size', 'calc(16px * var(--ts, 1) * var(--ls, 1))'), false);
  assert.equal(barePx('font', '800 calc(12px * var(--ls, 1)) / 1 var(--display)'), false);
  assert.equal(
    barePx('font', 'italic 800 1rem / 20px var(--display)'),
    false,
    'a line height in px is not type',
  );
});

// Every breakpoint a query box was asked on main (b7e6bac), in px, and the sports' boxes' on references/multi-sport (the
// soccer score bug's 600px, a1e54cc; the eleven's pitch's 420px, cc50b1f). At the box's 16px each em breakpoint must
// be its px one exactly, so nothing moves at 100%: 33.75em is 540px, and 36em would still be in em but ask 576px.
const QUERY_BOX_PX = [
  '../src/ui/css/live.css @container post-board (min-width: 540px)',
  '../src/ui/css/live.css @container post-board (max-width: 539.98px)',
  '../src/ui/css/live.css @container keys (max-width: 379.98px)',
  '../src/ui/css/roster-profile.css @container pf (min-width: 700px)',
  '../src/ui/css/roster-profile.css @container pf (min-width: 960px)',
  '../src/ui/css/roster-profile.css @container pf (min-width: 1200px)',
  '../src/ui/css/gameday.css @container gd-mu (min-width: 720px)',
  '../src/ui/css/data.css @container (nearest) (max-width: 620px)', // the hero (.dk-hero)
  '../src/ui/css/data.css @container (nearest) (max-width: 470px)', // the season (.dk-season)
  '../src/ui/css/roster.css @container ct-court (min-width: 1120px)',
  '../src/ui/css/roster.css @container ct-court (min-width: 1120px)',
  '../src/ui/css/staff.css @container sf-card (min-width: 300px)',
  '../src/ui/css/soccergame.css @container scg-bug (max-width: 600px)',
  '../src/ui/css/soccergame.css @container scp-pitch (max-width: 420px)', // cc50b1f
  // new with the shield cards: under 600px Game day's pitch stands up (squad.css; the box is soccergame.css's)
  '../src/ui/css/squad.css @container scp-pitch (max-width: 600px)',
];
// Queries with no name in a query box's page that a nearer container of its own answers, each with the reason.
const NOT_QUERY_BOX = [
  // The Data page's roster table (.dk-roster): asked in its own type, so it narrows with large text, as on main.
  '../src/ui/css/data.css @container (nearest) (max-width: 34em)',
];
// Each feature a query asks, with its axis (as queries() reads it), written `file @container name (feature: value)`.
const asked = (file, css) =>
  [...uncomment(css).matchAll(/@container\s+([\w-]*)\s*([^{]*)\{/g)].flatMap(([, name, cond]) =>
    [...cond.matchAll(/\(([^()]*)\)/g)].map(([, f]) => ({
      file,
      name,
      axis: /\b(height|block-size)\b/.test(f) ? 'h' : 'w',
      feature: tidy(f),
    })),
  );
const askedText = ({ file, name, feature }) => `${file} @container ${name || '(nearest)'} (${feature})`;
// An em threshold at a query box's 16px, in px; anything else is left as it is written, marked.
const atBoxPx = feature => {
  const m = /^([\w-]+): (\d+(?:\.\d+)?)em$/.exec(feature);
  return m ? `${m[1]}: ${+(m[2] * 16).toFixed(4)}px` : `${feature} (not in em)`;
};

test('each query box’s em breakpoints, at its 16px, are the px ones it had before', () => {
  const boxes = QUERY_BOXES.map(([file, box]) => ALL_CONTAINERS.find(c => c.file === file && c.sel === box));
  assert.ok(boxes.every(Boolean), 'every query box is a container');
  const found = CSS_FILES.flatMap(f => asked(f, read(f)))
    .filter(q => answering(q, boxes).length && !NOT_QUERY_BOX.includes(askedText(q)))
    .map(q => askedText({ ...q, feature: atBoxPx(q.feature) }));
  assert.deepEqual(found.toSorted(), QUERY_BOX_PX.toSorted());
  assert.deepEqual(
    NOT_QUERY_BOX.filter(n => !CSS_FILES.some(f => asked(f, read(f)).some(q => askedText(q) === n))),
    [],
    'a query that is gone comes off the list',
  );
});
test('the breakpoint check turns em at 16px into px and marks any other unit', () => {
  assert.equal(atBoxPx('min-width: 33.75em'), 'min-width: 540px');
  assert.equal(atBoxPx('max-width: 33.74875em'), 'max-width: 539.98px');
  assert.equal(atBoxPx('max-width: 23.74875em'), 'max-width: 379.98px');
  assert.equal(atBoxPx('min-width: 36em'), 'min-width: 576px');
  assert.equal(atBoxPx('min-width: 540px'), 'min-width: 540px (not in em)');
  assert.deepEqual(
    asked('a.css', '@container keys (max-width: 1em) and (min-height: 2em) {}').map(askedText),
    ['a.css @container keys (max-width: 1em)', 'a.css @container keys (min-height: 2em)'],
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
    const types = ALL_CONTAINERS.filter(c => splitOutside(c.sel, /,/).includes(sel)).map(c => c.type);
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
