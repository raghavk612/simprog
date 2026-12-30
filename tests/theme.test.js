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
  // --tt-*: the title screen's own colours; it stays dark in light mode (.landing is in the dark block's selector)
  const missing = [...dark].filter(
    k =>
      !light.has(k) &&
      !k.startsWith('--tt-') &&
      !['--purple', '--deep', '--muted', '--border', '--band'].includes(k),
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
test('fading gradients stay scoped to approved art, readability, progress fills and the reference title and kit shop', () => {
  // .page-head / .ph-hero: the header band's purple tint and the render's fade into it;
  // .ka-scrim: the scrim that keeps a panel's words readable over its drawing (readability);
  // .pc-rim / .pc-face: the player card's metallic rim and face (the approved card look);
  // .lr-locker: a locker's rim, the same tier metal as the player card's (lockers.css);
  // .st-hold: the hold-to-unlock button's fill and its ring, which show how far the press has come (progress);
  // .lr-room: the Locker room's still plate, faded at its sides and foot into the floor, for a window wider or taller
  // than it; .so-room: the same for the Staff page's office (staff.css), whose header's scrim is a .page-head rule
  // the title screen's dress, as the owner's mockup draws it (.references/2026-12-09-title-mockup), and no more of the
  //   title than that: .tt-w-a / .tt-w-b / .tt-brand .gb-word / .tt-lead.primary .tt-lead-name, its silver and gold
  //   words from top to foot; .tt-plate.primary and .tt-alt::after, the purple of its plates; .tt-brand::before and
  //   ::after, the panel's edge and its rule fading out (.ka-scrim covers the panel and its mesh). The start form, the
  //   tools bar, the lower third and the Back button are flat;
  // .sport-field: another sport's field at night in the gym's place (views/sportField.js), art like the gym, its far
  //   end fading into the stands under the floodlights
  const allowed =
    /\.shirt|\.timing-bar|a11y-high-contrast|\.page-head|\.ph-hero|\.ka-scrim|\.pc-rim|\.pc-face|\.lr-locker|\.st-hold|\.lr-room|\.so-room|\.tt-w-[ab]|\.tt-brand|\.tt-(lead|plate)\.primary|\.tt-alt::after|\.sport-field/;
  // The supplied kit-shop reference uses lit purple merchandise frames, a dark showroom and a fabric crest panel.
  // Keep this exception to these five art surfaces in the jersey sheet; other controls retain the flat-colour rule.
  const kitShop = new Set([
    ".jk-rail > button[aria-current='page']",
    '.jk-wall',
    '.jk-card::before',
    '.jk-card.is-worn::before',
    '.jk-equipped-art',
  ]);
  // Soccer's squad pictures (squad.css), asked for as a modern football game's squad screen: the lit, striped pitch
  // under Game day's eleven and the Roster's board with the light that crosses it (.sq-turf, .sq-field, .sq-glow,
  // .pt-sq .pt-pitch, and .scp / .pt-sq where the stripes are named), a starter's shield card in its tier's metal
  // with its sheen and the portrait's fade into it (the player card's approved look, as .pc-rim / .pc-face:
  // .sq-card, .pt-sq .pt-p, .sq-sheen, .sq-port, .pt-sq .pt-port), and the matchup's lit banner with its shield
  // crests (.sq-hero). Art surfaces in that one sheet; its chips, readout and meters are flat.
  const squadArt =
    /^(\.scp|\.pt-sq|\.sq-turf|\.sq-glow|\.sq-field|\.sq-port|\.sq-sheen::before|\.fbp-matchup\.sq-hero|\.sq-hero \.fbp-team \.fbg-crest|\.pt-sq \.pt-(pitch|port)|:is\(\.sq-card, \.pt-sq \.pt-p\)::(before|after))$/;
  const squadSurface = sel => topLevelSelectors(sel.split('*/').at(-1)).every(part => squadArt.test(part));
  // The training court has a shallow scrim at its top and foot, keeping the shot HUD legible over pale wood.
  const drillReadability = '.shot-drill .d3-hud::before';
  for (const file of CSS_FILES) {
    const found = [...read(file).matchAll(/([^{}]*)\{([^{}]*gradient\([^{}]*)\}/g)].filter(
      m =>
        !allowed.test(m[1]) &&
        !(file === '../src/ui/css/drills.css' && m[1].split('*/').at(-1).trim() === drillReadability) &&
        !(file === '../src/ui/css/squad.css' && squadSurface(m[1])) &&
        !(file === '../src/ui/css/jerseys.css' && kitShop.has(m[1].split('*/').at(-1).trim())),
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
  const exempt = ['.gb-word'];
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
test('the title’s scrim leaves with the menu: it fades out during the fly-in instead of vanishing when Home renders', () => {
  // Arrange: the title's stylesheet
  const css = read('../src/ui/css/title.css');
  // Act: the leaving rule for the scrim and the keyframes it plays
  const rule = /\.landing\.leaving > \.ka-scrim\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
  const name = /animation:\s*([\w-]+)/.exec(rule)?.[1];
  const frames = name ? (new RegExp(`@keyframes ${name}\\s*\\{([\\s\\S]*?)\\n\\}`).exec(css)?.[1] ?? '') : '';
  // Assert
  assert.ok(name, '.landing.leaving > .ka-scrim plays an exit animation');
  assert.match(frames, /opacity:\s*0\b/, `${name} ends transparent`);
  assert.match(rule, /\bforwards\b/, 'and stays gone until Home renders');
});
test('the title screen has no side panel: no solid column is drawn beside the gym, and the gym fills the window', () => {
  const css = ['../src/style.css', '../src/theme.css', '../src/ui/css/title.css'].map(read).join('\n');
  assert.doesNotMatch(
    css,
    /\.landing::before|\.landing-(copy|content|visual)/,
    'the old column and its markup are gone',
  );
  assert.match(css, /\.tt-stage\s*\{[^}]*position:\s*fixed;[^}]*inset:\s*0;/, 'the gym is the whole window');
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
test('the interface plays once: no infinite animation outside the drawings, but for the headline ticker', () => {
  // Ruling R79: the bar's headline ticker (.gt-track in shell.css) is the one motion that does not end. It is ambient
  // and can be paused (the pointer, focus, its button, a hidden tab), and it is still under reduced motion and Fewer
  // flashes (src/ui/ticker.js). Nothing else may loop: the allow-list is this one selector, in this one file.
  const ALLOWED = { file: '../src/ui/css/shell.css', selector: '.gt-track' };
  const looping = f =>
    rules(read(f))
      .filter(([, , body]) => /\binfinite\b/.test(body))
      .map(([, sel]) => sel.trim());
  for (const f of UI_CSS) assert.deepEqual(looping(f), f === ALLOWED.file ? [ALLOWED.selector] : [], f);
  // and the ticker's rule is the roll itself, which its own stylesheet stops when motion is off
  const shell = read(ALLOWED.file).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(shell, /\.gt-still \.gt-track\s*\{[^}]*animation:\s*none/);
  assert.match(shell, /prefers-reduced-motion: reduce\)\s*\{\s*\.gt-track\s*\{[^}]*animation:\s*none/);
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
test('only --safe-b is registered as a length: Safari at page zoom scales a registered length again where var() reads it', () => {
  // At 85% zoom a registered 100px laid out as 85px, so the Skill tree's moves and names fell short of their lanes'
  // lean. --safe-b is read by script in px (tutorial.js) and is 0 on a laptop.
  const registered = CSS_FILES.flatMap(f =>
    [
      ...read(f)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .matchAll(/@property\s+(--[\w-]+)\s*\{[^}]*syntax:\s*['"]<length/g),
    ].map(m => m[1]),
  );
  assert.deepEqual(registered, ['--safe-b']);
});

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
// The high-contrast token blocks: on <html> and on each scope that keeps dark tokens of its own .
const HC_HEAD = /html\.a11y-high-contrast,\s*html\.a11y-high-contrast\s+:is\(([^)]*)\)\s*\{([^}]*)\}/;
const hcBlock = HC_HEAD.exec(a11y)?.[2] ?? '';
test('high contrast reaches every scope that keeps the dark tokens of its own, past its own declaration', () => {
  const scopes = /(:root,\s*#arena[^{]*)\{/
    .exec(theme)[1]
    .split(',')
    .map(x => x.trim())
    .filter(x => x !== ':root');
  assert.ok(scopes.includes('.landing') && scopes.includes('body.live-match .content'), scopes.join());
  for (const [file, css] of [
    ['theme.css', theme],
    ['a11y.css', a11y],
  ]) {
    const m = HC_HEAD.exec(css);
    assert.ok(m, `${file} sets its high-contrast tokens on <html> and inside the dark scopes`);
    assert.deepEqual(
      m[1].split(',').map(x => x.trim()),
      scopes,
      `${file}: the high-contrast scopes are the dark ones`,
    );
  }
  assert.match(HC_HEAD.exec(theme)[2], /--ink-3:\s*#fff;/);
});
const hex = (block, name) => {
  const m = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\b`).exec(block);
  assert.ok(m, `${name} is a #rrggbb colour`);
  return m[1];
};
// The same for a token that may be written short (#fff).
const hexAny = (block, name) => {
  const m = new RegExp(`${name}:\\s*#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\\b`).exec(block);
  assert.ok(m, `${name} is a colour`);
  return `#${m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1]}`;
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
// The cards' frames by tier (src/tiers.js TIERS) and a single rating's three colours (RATING_BANDS).
const FRAMES = ['bronze', 'silver', 'gold', 'elite', 'legend'],
  RATES = ['low', 'mid', 'high'],
  SURFACES = ['page', 'panel', 'panel-2', 'panel-3', 'selected-bg']; // what a rating's number stands on
test('every tier has a frame colour of its own, the same in both themes, and the chip’s dark words read on it at 7:1', () => {
  const frames = FRAMES.map(k => hex(darkBlock, `--frame-${k}`));
  assert.equal(new Set(frames).size, FRAMES.length);
  assert.equal(hex(darkBlock, '--frame-gold'), hex(darkBlock, '--tier-gold'), 'Gold is the game’s gold');
  for (const k of FRAMES) {
    assert.equal(hex(lightBlock, `--frame-${k}`), hex(darkBlock, `--frame-${k}`), k);
    assert.ok(contrast(hex(darkBlock, '--art-dark'), hex(darkBlock, `--frame-${k}`)) >= 7, k);
  }
});
test('a single rating’s red, amber and green read on the page and its panels: 4.5:1 dark and light, 7:1 in high contrast', () => {
  for (const [name, block] of [
    ['dark', darkBlock],
    ['light', lightBlock],
  ])
    for (const r of RATES)
      for (const on of SURFACES)
        assert.ok(
          contrast(hex(block, `--rate-${r}`), hexAny(block, `--${on}`)) >= 4.5,
          `${name}: ${r} on ${on}`,
        );
  for (const r of RATES)
    assert.ok(contrast(hex(hcBlock, `--rate-${r}`), '#000000') >= 7, `high contrast: ${r}`);
  for (const block of [darkBlock, lightBlock, hcBlock])
    assert.equal(new Set(RATES.map(r => hex(block, `--rate-${r}`))).size, RATES.length);
});
test('the trend’s green and red read on the card’s dark tab, in both themes', () => {
  for (const block of [darkBlock, lightBlock])
    for (const k of ['up', 'down'])
      assert.ok(contrast(hex(block, `--art-${k}`), hex(block, '--art-dark')) >= 7, k);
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

// The shared components (game.css, card.css): type that follows its box, focus on drawn surfaces, and forced colours.
// Every font size as written in a stylesheet: each font-size and font value, plus the values of the custom properties
// (from every interface stylesheet) that it reads, with whitespace closed up after "(" and before ")", so a formatted
// clamp() reads the same as a one-line one.
const tidy = v => v.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();
const customProps = css => {
  const props = new Map();
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:\s*([^;{}]*)/g))
    props.set(m[1], [...(props.get(m[1]) ?? []), tidy(m[2])]);
  return props;
};
const sizeValues = css =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:^|[;{])\s*font(?:-size)?\s*:\s*([^;{}]*)/g)].map(m =>
    tidy(m[1]),
  );
// A size with the 12px floor is clamp(calc(12px * var(--ts, 1) * var(--ls, 1)), …, …). Each one is removed whole (its
// brackets balanced), and so is the font shorthand's line height; whatever is left must not follow the box (min(),
// container units, the card's unit --pc-u), the window (vw, vh) or the parent (em), here or in a custom property it reads.
const FLOOR = 'clamp(calc(12px * var(--ts, 1) * var(--ls, 1)),';
const withoutFloors = v => {
  let out = v;
  for (let i = out.indexOf(FLOOR); i >= 0; i = out.indexOf(FLOOR)) {
    let depth = 0,
      j = i;
    for (; j < out.length; j++) {
      if (out[j] === '(') depth++;
      if (out[j] === ')' && --depth === 0) break;
    }
    out = out.slice(0, i) + out.slice(j + 1);
  }
  return out.replace(/\/\s*[\d.]+[a-z%]*/g, '');
};
const FOLLOWS = /\bmin\(|\d(?:\.\d+)?(?:cq(?:w|h|i|b|min|max)|v(?:w|h|min|max)|em)\b|--pc-u/;
const unfloored = (v, props = new Map(), seen = new Set()) => {
  const rest = withoutFloors(v);
  if (FOLLOWS.test(rest)) return true;
  return [...rest.matchAll(/var\((--[\w-]+)/g)].some(
    ([, name]) =>
      !seen.has(name) && (props.get(name) ?? []).some(x => unfloored(x, props, new Set([...seen, name]))),
  );
};
test('type that follows its box never drops under 12 px: every such size is a floored clamp(), here or in a custom property', () => {
  const props = customProps(UI_CSS.map(read).join('\n')),
    missing = [];
  for (const f of UI_CSS)
    for (const v of sizeValues(read(f))) if (unfloored(v, props)) missing.push(`${f}: ${v}`);
  assert.deepEqual(missing, []);
});
test('the floor check reads formatted, shorthand and custom-property sizes, and catches a floor hidden in min() or a vw size', () => {
  const floored =
    'clamp(calc(12px * var(--ts, 1) * var(--ls, 1)), 9cqh, calc(16px * var(--ts, 1) * var(--ls, 1)))';
  assert.deepEqual(
    sizeValues('.a { font: italic 800 min(calc(20px * var(--ts, 1)), 9cqh) / 1 var(--display); }'),
    ['italic 800 min(calc(20px * var(--ts, 1)), 9cqh) / 1 var(--display)'],
  );
  assert.deepEqual(sizeValues('.a { font-family: var(--body); font-weight: 700; }'), []);
  const wrapped = sizeValues(
    `.a {\n  font-size: clamp(\n    calc(12px * var(--ts, 1) * var(--ls, 1)),\n    9cqh,\n    calc(16px * var(--ts, 1) * var(--ls, 1))\n  );\n}`,
  );
  assert.equal(unfloored(wrapped[0]), false, 'a formatted floored clamp passes');
  assert.equal(unfloored(`italic 800 ${floored} / 0.88 var(--display)`), false, 'so does a shorthand one');
  assert.equal(unfloored('calc(16px * var(--ts, 1) * var(--ls, 1))'), false, 'a plain text size passes');
  assert.equal(unfloored(`min(${floored}, 4cqh)`), true, 'a floor wrapped in min() is caught');
  assert.equal(unfloored('5vw'), true, 'a vw size is caught');
  assert.equal(unfloored('calc(2vw + 4px)'), true, 'so is one inside calc()');
  assert.equal(unfloored('1.2em'), true, 'an em size is caught');
  assert.equal(unfloored('min(calc(26px * var(--ts, 1) * var(--ls, 1)), calc(26 * var(--pc-u)))'), true);
  const viaProp = customProps(`.a { --s: min(9cqh, 20px); font-size: var(--s); } .b { --t: ${floored}; }`);
  assert.equal(unfloored('var(--s)', viaProp), true, 'a size passed through a custom property is caught');
  assert.equal(unfloored('var(--t)', viaProp), false, 'a floored one passes');
});
// R28, R32: the rings on drawn art (the panel and the card's two buttons), as a set: a combined selector or a second rule
// for one of them counts too. A later screen may ring a light surface with --focus, which reads there.
const ART_RING = /\.(gp-panel|pc-main|pc-open)\b[^,{]*:focus-visible/g;
const artRings = css =>
  [...css.matchAll(/([^{}]*:focus-visible[^{}]*)\{([^{}]*outline:[^{}]*)\}/g)].flatMap(([, sel, body]) =>
    [...sel.matchAll(ART_RING)].map(m => [m[1], body, sel.trim()]),
  );
test('a focus ring on a drawn surface is gold in both themes, and high contrast keeps its own', () => {
  const ui = UI_CSS.map(f => read(f).replace(/\/\*[\s\S]*?\*\//g, '')).join('\n');
  assert.equal(hex(darkBlock, '--art-focus'), hex(lightBlock, '--art-focus'));
  assert.ok(contrast(hex(darkBlock, '--art-focus'), hex(darkBlock, '--art-dark')) >= 3);
  assert.match(HC_HEAD.exec(theme)[2], /--art-focus:\s*var\(--focus\)/);
  const rings = artRings(ui);
  assert.deepEqual(new Set(rings.map(([c]) => c)), new Set(['gp-panel', 'pc-main', 'pc-open']));
  for (const [, body, sel] of rings) assert.match(body, /outline:[^;]*var\(--art-focus\)/, sel);
});
test('the ring check counts a combined selector and a second rule for one component', () => {
  const rings = artRings(
    '.pc-main:focus-visible, .pc-open:focus-visible { outline: 3px solid var(--art-focus); } ' +
      '.gp-panel:focus-visible { outline: 3px solid var(--art-focus); } ' +
      ':root[data-mode="full"] .gp-panel:focus-visible { outline: 4px solid var(--art-focus); } ' +
      '.gp-panel:focus-visible { outline-offset: 5px; }',
  );
  assert.deepEqual(new Set(rings.map(([c]) => c)), new Set(['gp-panel', 'pc-main', 'pc-open']));
  assert.equal(rings.length, 4, 'an outline-offset rule alone is not a ring');
});
test('forced colours keep the panel’s colour edge, in a system colour', () => {
  const forced = [...a11y.matchAll(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/g)]
    .map(m => m[1])
    .join('\n');
  const hidden = [...forced.matchAll(/([^{}]*)\{\s*display:\s*none;?\s*\}/g)].flatMap(m =>
    m[1].split(',').map(s => s.trim()),
  );
  assert.ok(!hidden.includes('.gp-panel > .gp-bar'), 'the bar is not hidden');
  assert.match(forced, /\.gp-panel > \.gp-bar\s*\{[^}]*border-top-color:\s*CanvasText/);
});

test('no clip leans on overflow-clip-margin, which Safari lacks: the wide panel title pads its box and clips sideways only', () => {
  for (const f of CSS_FILES)
    assert.ok(
      !read(f)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .includes('overflow-clip-margin'),
      f,
    );
  const wide = read('../src/ui/css/game.css').split('@container gp-panel (aspect-ratio > 1.4) {')[1];
  const title = rules(wide).find(m => m[1].trim() === '.gp-title')[2];
  assert.match(title, /text-overflow:\s*ellipsis/);
  assert.match(title, /overflow:\s*clip visible/);
  const side = /padding:\s*(.+?)\s+(\d+px);/.exec(title);
  assert.ok(side, 'the title is padded past its words');
  assert.ok(
    title.includes(`margin: calc(-1 * ${side[1]}) -${side[2]};`),
    'the margins take the padding back',
  );
});

// The shared plates (css/plates.css): one way forward, one secondary plate, one buy plate, one panel.
test('the shared plates are drawn once, for every page: no page scopes the buy plate, and the buttons are slanted plates', () => {
  const plates = read('../src/ui/css/plates.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const sels = rules(plates).map(([, sel]) => sel.trim());
  // the buy plate is lifted out of the Staff card and the Tryouts tile
  assert.ok(sels.includes('.sf-buy') && sels.includes('.sf-stamp') && sels.includes('.sf-why'));
  for (const f of CSS_FILES)
    assert.ok(
      !/:is\(\.sf-card, \.ty-tile\) \.sf-buy/.test(read(f)),
      `${f}: the buy plate is not a card's own`,
    );
  // each button's plate is its ::before, and the exclusions weigh nothing (:where), so a page's own rule still wins
  const way = sels.find(x => /^\.primary:where\(.*\)::before$/.test(x)),
    other = sels.find(x => /^\.secondary:where\(.*\)::before$/.test(x));
  assert.ok(way && other, 'both plates');
  const body = sel => rules(plates).find(([, x]) => x.trim() === sel)[2];
  assert.match(body(way), /background:\s*var\(--accent\)/, 'the way forward is the purple fill');
  assert.match(body(way), /clip-path:\s*polygon\(/, 'a chevron slab');
  assert.doesNotMatch(body(other), /var\(--accent\)/, 'a secondary is never purple');
  assert.match(body(other), /skewX\(/, 'a slanted plate');
  // a disabled button keeps its shape and is read: never the 0.4 opacity of a plain disabled button
  for (const kind of ['primary', 'secondary']) {
    const off = rules(plates).find(([, x]) =>
      // disabled, or (a secondary) aria-disabled as well, where the keyboard must still reach the button
      new RegExp(
        `^\\.${kind}:where\\(.*\\)(:disabled|:is\\( ?:disabled, \\[aria-disabled='true'\\] ?\\))$`,
      ).test(x.trim().replace(/\s+/g, ' ')),
    );
    assert.ok(off, `${kind}: a disabled look`);
    assert.match(off[2], /opacity:\s*1/);
  }
});
test('a panel\u2019s plate and a secondary\u2019s have a colour in every theme, and their words read on them', () => {
  for (const k of ['plate', 'plate-rim', 'plate-btn', 'plate-btn-lit', 'stage-floor'])
    for (const [name, block] of [
      ['dark', darkBlock],
      ['light', lightBlock],
      ['high contrast', HC_HEAD.exec(theme)[2]],
    ])
      assert.ok(new RegExp(`--${k}:\\s*#`).test(block), `${name}: --${k}`);
  for (const [name, block] of [
    ['dark', darkBlock],
    ['light', lightBlock],
  ])
    for (const on of ['plate', 'plate-btn', 'plate-btn-lit'])
      for (const ink of ['ink', 'ink-2'])
        assert.ok(
          contrast(hexAny(block, `--${ink}`), hexAny(block, `--${on}`)) >= 4.5,
          `${name}: ${ink} on ${on}`,
        );
  assert.equal(
    hex(lightBlock, '--stage-floor'),
    hex(darkBlock, '--stage-floor'),
    'a game stage is dark in light mode',
  );
});
test('a draw\u2019s pill has a colour of its own in every theme, and its white letter reads on it', () => {
  // (it was the plate's rim, which high contrast makes white: a white D on a white pill)
  const squad = read('../src/ui/css/squad.css');
  assert.match(squad, /\.sq-res \{[^}]*background:\s*var\(--draw-solid\);[^}]*color:\s*var\(--art-ink\)/);
  for (const [name, block] of [
    ['dark', darkBlock],
    ['light', lightBlock],
    ['high contrast', HC_HEAD.exec(theme)[2]],
  ])
    assert.ok(
      contrast(hexAny(block, '--draw-solid'), '#ffffff') >= 4.5,
      `${name}: --art-ink on --draw-solid`,
    );
});

// A button's look is the shared plate's alone. A rule that paints a .primary or a .secondary itself puts a rectangle
// under the slanted plate (a .primary.small was a flat purple box in Help and the judge demo; a replay's secondary had
// a panel under it), and one that paints its ::before draws a second plate.
const OWN_PLATE = /\.(tt-plate|ct-tool|sf-buy|sf-dismiss|jp-arrow)\b/; // the buttons plates.css leaves out by name
// Every class the markup writes beside "primary" or "secondary" on a button (danger, small, wide, hb-go...): a rule
// can reach a button by one of those alone (`.confirm-actions .danger`). Read from the source, so a new one counts.
const jsFiles = dir =>
  fs
    .readdirSync(new URL(dir, import.meta.url), { withFileTypes: true })
    .flatMap(e =>
      e.isDirectory()
        ? jsFiles(`${dir}${e.name}/`)
        : e.name.endsWith('.js') && !dir.includes('/i18n/')
          ? [`${dir}${e.name}`]
          : [],
    );
const buttonClassesIn = js => {
  const out = new Set();
  const lists = [
    ...[...js.matchAll(/class="([^"]*)"/g)].map(m => m[1]),
    ...[...js.matchAll(/'([a-z][\w -]*)'/g)].map(m => m[1]),
  ].filter(x => /(^|[\s'}])(primary|secondary)\b/.test(x));
  for (const list of lists) {
    // a class written inside ${…} counts too: class="primary${danger ? ' danger' : ''}"
    const names = list
      .replace(
        /\$\{([^}]*)\}/g,
        (_, inner) => ` ${[...inner.matchAll(/'([^']*)'/g)].map(m => m[1]).join(' ')} `,
      )
      .split(/\s+/)
      .filter(x => /^[a-z][\w-]*$/.test(x));
    // its neighbours dress a plate of its own: a named plate, or the title's (landing.js adds .tt-plate to each)
    if (names.some(x => OWN_PLATE.test(`.${x}`) || x.startsWith('tt-'))) continue;
    for (const x of names) if (x !== 'primary' && x !== 'secondary') out.add(x);
  }
  return out;
};
const BUTTON_CLASSES = new Set(jsFiles('../src/').flatMap(f => [...buttonClassesIn(read(f))]));
// A selector's subject: its last compound, with the spaces inside its brackets closed up (`:is(:hover, :focus)`).
const subjectOf = sel => {
  let depth = 0,
    tidy = '';
  for (const ch of sel.trim()) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (!(depth > 0 && /\s/.test(ch))) tidy += ch;
  }
  let last = '';
  depth = 0;
  for (const ch of tidy) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (depth === 0 && /[\s>+~]/.test(ch)) last = '';
    else last += ch;
  }
  return last;
};
// What a declaration block paints on its subject: a background, a background image, a border colour or a shadow.
const PAINT =
  /(?:^|;)\s*(background(?:-color|-image)?|border(?:-(?:top|right|bottom|left|block|inline))?(?:-color)?|box-shadow)\s*:\s*([^;]+)/g;
const paintIn = body =>
  [...body.matchAll(PAINT)]
    .map(m => [m[1], m[2].replace(/!important/, '').trim()])
    .filter(([, v]) => !/^(none|transparent|0|inherit|unset|initial)$/.test(v) && !/\btransparent\b/.test(v))
    .map(([prop]) => prop);
const paintsButton = (sel, body, classes = BUTTON_CLASSES) => {
  if (OWN_PLATE.test(sel)) return false;
  const subject = subjectOf(sel);
  // `.small:where(:not(.primary):not(.secondary))` says the rule is for some other button
  if (/:not\(\.primary\)/.test(subject) && /:not\(\.secondary\)/.test(subject)) return false;
  const named = subject.replace(/:not\([^()]*\)/g, '');
  const isButton =
    /\.(primary|secondary)(?![\w-])/.test(named) ||
    [...named.matchAll(/\.([a-z][\w-]*)/g)].some(m => classes.has(m[1]));
  return isButton && paintIn(body).length > 0;
};
// Forced colours and high contrast draw a button as the system's or as a plain box, by rules of their own (a11y.css,
// "The shared plates"): a forced-colours block is left out of the search, and so is a high-contrast rule.
const withoutForcedColours = css =>
  css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media \(forced-colors: active\) \{[\s\S]*?\n\}/g, '');
test('no rule outside plates.css paints a .primary or a .secondary, or its plate', () => {
  const found = [];
  for (const f of CSS_FILES.filter(f => !f.endsWith('/plates.css')))
    for (const [, sels, body] of rules(withoutForcedColours(read(f))))
      for (const sel of topLevelSelectors(sels)) {
        if (/\.a11y-high-contrast\b/.test(sel)) continue;
        if (paintsButton(sel, body))
          found.push(`${f}: ${sel.replace(/\s+/g, ' ')} { ${paintIn(body).join(', ')} }`);
      }
  assert.deepEqual(found, []);
  for (const k of ['danger', 'small', 'wide'])
    assert.ok(BUTTON_CLASSES.has(k), `${k} is read from the markup`);
});
test('the button check sees a painted button and its plate, and lets layout, its children and the named plates be', () => {
  const classes = new Set(['danger', 'small', 'hb-go']);
  const paints = (sel, body) => paintsButton(sel, body, classes);
  assert.equal(paints('.primary.small', 'background: var(--accent); color: var(--on-accent)'), true);
  assert.equal(
    paints('.live-match .replay-layout > .secondary', 'color: red; background: var(--panel)'),
    true,
  );
  assert.equal(paints('.g-way > .primary::before', 'background-color: var(--accent)'), true);
  assert.equal(paints('.primary:hover:not(:disabled)', 'background: var(--accent-hover)'), true);
  // a class that reaches a button without naming .primary
  assert.equal(paints('.confirm-actions .danger', 'background: var(--bad-solid)'), true);
  assert.equal(paints('.hb-go', 'box-shadow: 0 0 0 2px var(--accent)'), true);
  // grouped states, an image, a border and a shadow
  assert.equal(paints('.primary:is(:hover, :focus-visible)', 'background: var(--accent-hover)'), true);
  assert.equal(paints('.x > .secondary:is(:hover, :focus-visible)::before', 'background: red'), true);
  assert.equal(paints('.primary', 'background-image: linear-gradient(red, blue)'), true);
  assert.equal(paints('.secondary', 'border: 1px solid var(--line-2)'), true);
  assert.equal(paints('.secondary', 'border-color: var(--line)'), true);
  assert.equal(paints('.primary', 'box-shadow: inset 0 0 0 1px var(--line)'), true);
  // not paint
  assert.equal(paints('.primary', 'background: none; box-shadow: none; padding: 4px'), false, 'no paint');
  assert.equal(
    paints('.primary', 'border: 2px solid transparent; border-radius: 0'),
    false,
    'a clear border',
  );
  assert.equal(paints('.secondary:disabled', 'border-style: dashed'), false, 'a style is not a colour');
  assert.equal(paints('.rail-card > .secondary', 'width: 100%; margin: 0'), false, 'layout only');
  assert.equal(paints('button.primary *', 'background: red'), false, 'something inside it');
  assert.equal(paints('.tt-plate.primary', 'background: var(--tt-lead-1)'), false, 'a plate of its own');
  assert.equal(paints('.ct-tool.primary::before', 'background: var(--accent)'), false);
  assert.equal(paints('.small:where(:not(.primary):not(.secondary))', 'background: var(--panel-3)'), false);
  assert.equal(
    paints('.danger-zone .note', 'background: red'),
    false,
    'another class that only starts alike',
  );
  // the markup scan: a class beside primary or secondary counts, one beside a named plate does not
  const scanned = buttonClassesIn(
    '`<button class="primary${d ? \' danger\' : \'\'}">` `<button class="secondary wide prep-go">` ' +
      "btn(x, 'go', 'secondary small advice-do') `<button class=\"tt-plate tt-go primary launch\">`",
  );
  assert.deepEqual([...scanned].sort(), ['advice-do', 'danger', 'prep-go', 'small', 'wide']);
  // a forced-colours block is not searched
  assert.equal(
    rules(
      withoutForcedColours(
        '@media (forced-colors: active) {\n  .primary {\n    border: 2px solid ButtonText;\n  }\n}\n.a { color: red; }',
      ),
    ).length,
    1,
  );
});
test('the chevron slab is drawn once: the docked way forward and the phone’s bar take the shared one', () => {
  const slabs = CSS_FILES.flatMap(f =>
    rules(read(f))
      .filter(([, sel, body]) => /\.primary/.test(sel) && /clip-path:[^;]*100% 50%/.test(body))
      .map(([, sel]) => `${f}: ${sel.trim().replace(/\s+/g, ' ')}`),
  );
  assert.equal(slabs.length, 1, slabs.join(' | '));
  assert.ok(slabs[0].includes('/plates.css'));
});

// A panel's plate is its ::before and ::after (plates.css), clipped at two corners: a background on the .card box
// itself shows as triangles in those corners. High contrast alone draws the box (black, with its white border) and
// hides the plates.
test('no accessibility rule paints the .card box itself, apart from high contrast', () => {
  const found = [];
  for (const [, sels, body] of rules(withoutForcedColours(a11y)))
    for (const sel of topLevelSelectors(sels)) {
      const subject = subjectOf(sel);
      if (!/\.card(?![\w-])/.test(subject) || /::/.test(subject)) continue;
      if (/\.a11y-high-contrast\b/.test(sel)) continue;
      if (/(^|[;\s])background(-color|-image)?\s*:\s*(?!none|transparent)/.test(body))
        found.push(sel.replace(/\s+/g, ' '));
    }
  assert.deepEqual(found, []);
  assert.match(
    a11y,
    /\.a11y-high-contrast \.card::before,\s*\.a11y-high-contrast \.card::after \{\s*display: none;/,
  );
});
