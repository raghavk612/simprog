import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const theme = read('../src/theme.css');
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
  for (const file of ['../src/style.css', '../src/a11y.css', '../src/theme.css'])
    for (const m of read(file).matchAll(/var\((--[a-z0-9-]+)/g))
      if (names.some(n => m[1].startsWith(n))) assert.ok(defined.has(m[1]), `${file}: ${m[1]}`);
});
test('no fading gradients: only flat colour blocks on jerseys, the whiteboard tray, the timing ruler, the high-contrast stripes, the navigation’s empty stretches and the page header’s band', () => {
  // .bar-fill / .band-fill: the nav design's stripes, faded at their ends, in stretches with no text (decoration only);
  // .page-head / .ph-hero: the header band's purple tint and the render's fade into it
  const allowed =
    /\.shirt|\.mb-|\.timing-bar|a11y-high-contrast|\.bar-fill|\.band-fill|\.page-head|\.ph-hero/;
  for (const file of ['../src/style.css', '../src/a11y.css', '../src/theme.css']) {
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
  for (const file of ['../src/style.css', '../src/a11y.css', '../src/theme.css']) {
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
test('italic or uppercase type in theme.css is upright and in its own case for ja, zh, hi and the Modern and Readable fonts', () => {
  const a11y = read('../src/a11y.css');
  const list =
    /:is\(:lang\(ja\), :lang\(zh\), :lang\(hi\), \.a11y-font-modern, \.a11y-font-readable\)\s*:is\(([^{]*?)\)\s*\{/
      .exec(a11y)[1]
      .split(',')
      .map(x => x.trim().replace(/\s+/g, ' '));
  // the wordmark is a logotype, which keeps its own lettering
  const exempt = ['.topbar .brand'];
  const missing = [];
  for (const m of theme.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g))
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
