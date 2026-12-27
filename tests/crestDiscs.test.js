// A school's logo stands on a round disc wherever an opponent is named with its crest. Each disc is a grid whose row is
// sized by its content, so `max-height: 100%` on the logo never resolves there and a tall logo (Issaquah's, 149 x 256)
// stood out of its disc. Those discs get a definite grid row (100%) so the logo's max-height resolves; the logo itself
// stays unsized, so one that fails to load is 0 x 0 (no broken-image icon in the disc) as on main.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const uncomment = css => css.replace(/\/\*[\s\S]*?\*\//g, '');
const tidy = v => v.replace(/\s+/g, ' ').trim();
// Every rule with no block inside it, as [selector, { property: value }].
const rules = css =>
  [...uncomment(css).matchAll(/([^{}@;]*)\{([^{}]*)\}/g)].map(([, sel, body]) => [
    tidy(sel),
    Object.fromEntries(
      body
        .split(';')
        .map(d => d.split(':').map(tidy))
        .filter(([p, v]) => p && v),
    ),
  ]);

// The discs that show an opponent's logo, as [stylesheet, disc selector, logo selector, how the logo is sized]:
// 'capped' = a definite row plus max-width/max-height (the bar's and Home's next game, Game day, the matchup card, the
// League table); 'sized' = the logo is sized to the disc (Real Kangs data and the season's game list, as on main).
const DISCS = [
  [
    '../src/ui/css/shell.css',
    '.gb-nx-crest, .hm-nx-crest',
    ':is(.gb-nx-crest, .hm-nx-crest) > img',
    'capped',
  ],
  ['../src/ui/css/gameday.css', '.gd-crest', '.gd-crest > img', 'capped'],
  ['../src/ui/css/matchup.css', '.mu-crest', '.mu-crest > img', 'capped'],
  ['../src/ui/css/standings.css', '.lg-crest', '.lg-crest > img', 'capped'],
  ['../src/ui/css/data.css', '.dk-crest', '.dk-crest > img', 'sized'],
  ['../src/ui/css/season.css', '.gt-crest', '.gt-crest > img', 'sized'],
];

const only = (file, selector) => {
  const found = rules(read(file)).filter(([sel]) => sel === selector);
  assert.equal(found.length, 1, `${file}: ${selector} is there once`);
  return found[0][1];
};

test('a tall logo stays inside its disc, and a logo that fails to load leaves the disc clean', () => {
  for (const [file, disc, logo, kind] of DISCS) {
    const decl = only(file, logo);
    assert.equal(decl['object-fit'], 'contain', `${logo}: the whole logo, never cropped`);
    if (kind === 'sized') {
      assert.equal(decl.width, '100%', `${logo} width`);
      assert.equal(decl.height, '100%', `${logo} height`);
      assert.equal(decl['min-height'], '0', `${logo}: its grid row is sized by its content`);
      continue;
    }
    assert.equal(decl['max-width'], '100%', `${logo} max-width`);
    assert.equal(decl['max-height'], '100%', `${logo} max-height`);
    assert.equal(
      decl.width,
      undefined,
      `${logo}: unsized, so a failed load is 0 x 0, not a broken-image icon`,
    );
    assert.equal(
      decl.height,
      undefined,
      `${logo}: unsized, so a failed load is 0 x 0, not a broken-image icon`,
    );
    assert.equal(decl['min-height'], undefined, `${logo}: no min-height`);
    const rows = rules(read(file)).filter(([sel, d]) => sel === disc && d['grid-template']);
    assert.deepEqual(
      rows.map(([, d]) => d['grid-template']),
      ['100% / 100%'],
      `${disc}: a definite row, so max-height: 100% resolves`,
    );
  }
});
