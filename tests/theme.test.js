import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const theme = read('../src/theme.css');
const UI_CSS = fs
  .readdirSync(new URL('../src/ui/css/', import.meta.url))
  .filter(f => f.endsWith('.css'))
  .map(f => `../src/ui/css/${f}`);
const CSS_FILES = ['../src/style.css', '../src/theme.css', ...UI_CSS, '../src/a11y.css'];
const rules = css => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@]+)\{([^{}]*)\}/g)];
const tokens = block => new Set([...block.matchAll(/(--[a-z0-9-]+):/g)].map(m => m[1]));

test('light mode defines every colour the dark theme defines, apart from the aliases that follow them', () => {
  const dark = tokens(/:root,\s*#arena[^{]*\{([^}]*)\}/.exec(theme)[1]),
    light = tokens(/html\.theme-light:not\(\.a11y-high-contrast\)\s*\{([^}]*)\}/.exec(theme)[1]);
  const missing = [...dark].filter(
    k => !light.has(k) && !['--purple', '--deep', '--muted', '--border', '--band'].includes(k),
  );
  assert.deepEqual(missing, []);
});
test('every theme colour used in the stylesheets is defined', () => {
  const defined = tokens(/:root,\s*#arena[^{]*\{([^}]*)\}/.exec(theme)[1]);
  const names = [
    '--page',
    '--panel',
    '--ink',
    '--line',
    '--accent',
    '--on',
    '--score',
    '--good',
    '--bad',
    '--warn',
    '--shade',
    '--focus',
  ];
  for (const file of CSS_FILES)
    for (const m of read(file).matchAll(/var\((--[a-z0-9-]+)/g))
      if (names.some(n => m[1].startsWith(n))) assert.ok(defined.has(m[1]), `${file}: ${m[1]}`);
});
test('no fading gradients: only flat colour blocks on jerseys, the whiteboard tray, the timing ruler, the high-contrast stripes, the navigation’s empty stretches, the page header’s band, the scrim under words on drawings and the player card’s metal', () => {
  // .bar-fill / .band-fill: the nav design's stripes, faded at their ends, in stretches with no text (decoration only);
  // .page-head / .ph-hero: the header band's purple tint and the render's fade into it;
  // .ka-scrim: the scrim that keeps a panel's words readable over its drawing (readability);
  // .pc-rim / .pc-face: the player card's metallic rim and face (the approved card look)
  const allowed =
    /\.shirt|\.mb-|\.timing-bar|a11y-high-contrast|\.bar-fill|\.band-fill|\.page-head|\.ph-hero|\.ka-scrim|\.pc-rim|\.pc-face/;
  for (const file of CSS_FILES) {
    const found = [...read(file).matchAll(/([^{}]*)\{([^{}]*gradient\([^{}]*)\}/g)].filter(
      m => !allowed.test(m[1]),
    );
    assert.deepEqual(
      found.map(m => m[1].trim().slice(-60)),
      [],
      file,
    );
  }
});
test('purple fill means the way forward only: a selected tab, filter, camera or speed uses the selected tokens', () => {
  const selected = /\[aria-(pressed|current|selected)=|\.(active|selected|picked)\b/;
  for (const k of ['--selected-bg', '--selected-ink', '--selected-line'])
    assert.ok(tokens(/:root,\s*#arena[^{]*\{([^}]*)\}/.exec(theme)[1]).has(k), k);
  for (const file of CSS_FILES) {
    const found = [...read(file).matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter(
      m => selected.test(m[1]) && /background(-color)?:\s*var\(--accent(-hover)?\)/.test(m[2]),
    );
    assert.deepEqual(
      found.map(m => m[1].trim().slice(-70)),
      [],
      file,
    );
  }
});
test('light mode is a palette, not a filter over the page', () => {
  assert.ok(!/invert\(/.test(read('../src/settings.js')));
  assert.ok(!/invert\(/.test(read('../src/a11y.css')));
});
test('italic or uppercase type in theme.css and the interface stylesheets is upright and in its own case for ja, zh, hi and the Modern and Readable fonts', () => {
  const a11y = read('../src/a11y.css');
  const list =
    /:is\(:lang\(ja\), :lang\(zh\), :lang\(hi\), \.a11y-font-modern, \.a11y-font-readable\)\s*:is\(([^{]*?)\)\s*\{/
      .exec(a11y)[1]
      .split(',')
      .map(x => x.trim().replace(/\s+/g, ' '));
  // the wordmark is a logotype, which keeps its own lettering
  const exempt = ['.topbar .brand'];
  const missing = [];
  for (const file of ['../src/theme.css', ...UI_CSS])
    for (const m of read(file)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .matchAll(/([^{}]+)\{([^{}]*)\}/g))
      if (/font(-style)?:\s*italic|text-transform:\s*uppercase/.test(m[2]))
        for (const sel of m[1].split(',').map(x => x.trim().replace(/\s+/g, ' ')))
          if (!list.includes(sel) && !exempt.includes(sel)) missing.push(sel);
  assert.deepEqual(missing, []);
});
test('Devanagari is never tracked: letter-spacing breaks its conjuncts, so Hindi turns it off everywhere', () => {
  const a11y = read('../src/a11y.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = /(^|\})\s*:lang\(hi\) \*\s*\{([^}]*)\}/.exec(a11y);
  assert.ok(rule, 'a :lang(hi) * rule');
  assert.match(rule[2], /letter-spacing:\s*normal\s*!important/);
  // the theme does track the navigation's type, which is what the rule undoes
  assert.ok(/letter-spacing:\s*0\.0[1-9]em/.test(theme));
});
test('the title menu column leaves with the menu: it fades out during the fly-in instead of vanishing when Home renders', () => {
  // Arrange: both stylesheets, as the page loads them
  const css = read('../src/style.css') + read('../src/theme.css');
  // Act: the leaving rule for the solid column and the keyframes it plays
  const rule = /\.landing\.leaving::before\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
  const name = /animation:\s*([\w-]+)/.exec(rule)?.[1];
  const frames = name ? (new RegExp(`@keyframes ${name}\\s*\\{([\\s\\S]*?)\\n\\}`).exec(css)?.[1] ?? '') : '';
  // Assert
  assert.ok(name, '.landing.leaving::before plays an exit animation');
  assert.match(frames, /opacity:\s*0\b/, `${name} ends transparent`);
  assert.match(rule, /\bforwards\b/, 'and stays gone until Home renders');
});
test('the new stylesheets load between theme.css and a11y.css', () => {
  const order = [...read('../src/main.js').matchAll(/import '\.\/([\w./-]+\.css)'/g)].map(m => m[1]);
  assert.deepEqual([order[0], order[1], order.at(-1)], ['style.css', 'theme.css', 'a11y.css']);
  assert.deepEqual(order.slice(2, -1).sort(), UI_CSS.map(f => f.slice(7)).sort());
});
test('interface keyframes move only transform and opacity', () => {
  for (const f of UI_CSS)
    for (const k of read(f).matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?)\n\}/g))
      for (const [, , body] of rules(k[2]))
        for (const p of body
          .split(';')
          .map(d => d.split(':')[0].trim())
          .filter(Boolean))
          assert.ok(['transform', 'opacity'].includes(p), `${f} ${k[1]}: ${p}`);
});
test('the interface plays once: no infinite animation outside the drawings', () => {
  for (const f of UI_CSS) assert.doesNotMatch(read(f), /\binfinite\b/, f);
});
// selectors split on top-level commas only, so `:is(.a, .b)` stays whole
const topLevelSelectors = sel => {
  const out = [];
  let depth = 0,
    cur = '';
  for (const ch of sel) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  return [...out, cur].map(x => x.trim()).filter(Boolean);
};
// selectors in `css` that do not start with the mode's prefix (either quote style: the formatter writes double)
const strayModeSelectors = (css, mode) =>
  rules(css)
    .flatMap(([, sel]) => topLevelSelectors(sel))
    .filter(x => !/^(from|to|[\d.]+%)$/.test(x))
    .filter(x => !new RegExp(`^:root\\[data-mode=(['"])${mode}\\1\\]`).test(x));
test('laptop and phone layouts stay in their own files', () => {
  for (const f of UI_CSS.filter(f => /\.(full|compact)\.css$/.test(f)))
    assert.deepEqual(strayModeSelectors(read(f), f.endsWith('.full.css') ? 'full' : 'compact'), [], f);
});
test('the layout-file check accepts either quote, grouped pseudo-classes and fractional keyframe stops', () => {
  assert.deepEqual(strayModeSelectors(`:root[data-mode="full"] .a { color: red; }`, 'full'), []);
  assert.deepEqual(strayModeSelectors(`:root[data-mode='full'] .a { color: red; }`, 'full'), []);
  assert.deepEqual(strayModeSelectors(`:root[data-mode='full'] :is(.a, .b) { color: red; }`, 'full'), []);
  assert.deepEqual(
    strayModeSelectors(`@keyframes k { 12.5% { opacity: 0; } to { opacity: 1; } }`, 'full'),
    [],
  );
  assert.deepEqual(strayModeSelectors(`:root[data-mode="full"] .a, .stray { color: red; }`, 'full'), [
    '.stray',
  ]);
  assert.deepEqual(strayModeSelectors(`:root[data-mode="compact"] .a { color: red; }`, 'full'), [
    ':root[data-mode="compact"] .a',
  ]);
});
test('motion limits are tokens with the design’s values', () => {
  const g = read('../src/ui/css/game.css');
  for (const [k, v] of Object.entries({
    hover: '120ms',
    screen: '260ms',
    flight: '460ms',
    feedback: '600ms',
    reveal: '900ms',
    celebrate: '2000ms',
    hold: '700ms',
  }))
    assert.match(g, new RegExp(`--t-${k}:\\s*${v};`), k);
  assert.match(g, /--ease-game:\s*cubic-bezier\(0?\.2,\s*0?\.8,\s*0?\.2,\s*1\);/);
});

const darkBlock = /:root,\s*#arena[^{]*\{([^}]*)\}/.exec(theme)[1];
const lightBlock = /html\.theme-light:not\(\.a11y-high-contrast\)\s*\{([^}]*)\}/.exec(theme)[1];
const a11y = read('../src/a11y.css');
const hcBlock = /\.a11y-high-contrast\s*\{([^}]*)\}/.exec(a11y)[1];
const hex = (block, name) => {
  const m = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\b`).exec(block);
  assert.ok(m, `${name} is a #rrggbb colour`);
  return m[1];
};
const luminance = h => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const INKED = ['sec-week', 'sec-team', 'sec-season', 'sec-shop', 'br-shooter', 'br-slasher', 'br-post'];
const SESSIONS = ['shooting', 'defense', 'recovery', 'study', 'bond', 'fundraise', 'film'];

test('each section and branch colour carries readable text in dark and light', () => {
  for (const block of [darkBlock, lightBlock])
    for (const g of INKED) assert.ok(contrast(hex(block, `--${g}-ink`), hex(block, `--${g}`)) >= 4.5, g);
});
test('dark section, branch, session and tier colours are the pinned values', () => {
  const pinned = {
    'sec-week': '#7c4dff',
    'sec-team': '#f5b82e',
    'sec-season': '#3d8bff',
    'sec-shop': '#2fd08a',
    'br-shooter': '#ff9f1c',
    'br-slasher': '#ff4d5e',
    'br-post': '#3d8bff',
    'ses-shooting': '#ff9f1c',
    'ses-defense': '#3d8bff',
    'ses-recovery': '#19c3a3',
    'ses-study': '#9b7bff',
    'ses-bond': '#ff5fa2',
    'ses-fundraise': '#7bd94a',
    'ses-film': '#ff4d5e',
    'tier-gold': '#f2b233',
    'tier-silver': '#c8b6ff',
    'tier-base': '#9aa0b0',
  };
  for (const [k, v] of Object.entries(pinned)) assert.equal(hex(darkBlock, `--${k}`), v, k);
});
test('light mode keeps the card tiers and redefines every section, branch and session colour', () => {
  for (const t of ['tier-gold', 'tier-silver', 'tier-base'])
    assert.equal(hex(lightBlock, `--${t}`), hex(darkBlock, `--${t}`), t);
  for (const g of [...INKED, ...SESSIONS.map(s => `ses-${s}`)]) hex(lightBlock, `--${g}`);
});
test('high contrast maps every section, branch and session colour to 7:1 on black', () => {
  for (const g of [...INKED, ...SESSIONS.map(s => `ses-${s}`)]) {
    assert.ok(contrast(hex(hcBlock, `--${g}`), '#000000') >= 7, g);
  }
  for (const g of INKED)
    assert.ok(contrast(hex(hcBlock, `--${g}-ink`), hex(hcBlock, `--${g}`)) >= 7, `${g}-ink`);
});
test('each section and branch text colour reads on the page in dark and light (4.5:1)', () => {
  for (const block of [darkBlock, lightBlock])
    for (const g of INKED) assert.ok(contrast(hex(block, `--${g}-text`), hex(block, '--page')) >= 4.5, g);
});
test('each section and branch text colour reads on the black page in high contrast (7:1)', () => {
  for (const g of INKED) assert.ok(contrast(hex(hcBlock, `--${g}-text`), '#000000') >= 7, g);
});
