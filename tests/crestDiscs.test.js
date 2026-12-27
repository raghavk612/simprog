// A school's logo stands on a round disc wherever an opponent is named with its crest. Each disc is a grid whose row is
// sized by its content, so `max-height: 100%` on the logo never resolves there and a tall logo (Issaquah's, 149 x 256)
// stood out of its disc: each disc's logo is sized to the disc's box and kept whole with object-fit: contain.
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

// The discs that show an opponent's logo, by the stylesheet that sizes the logo in them: the bar's and Home's next
// game, Game day, the matchup card, the League table, Real Kangs data and the season's game list.
const DISCS = [
  ['../src/ui/css/shell.css', ':is(.gb-nx-crest, .hm-nx-crest) > img'],
  ['../src/ui/css/gameday.css', '.gd-crest > img'],
  ['../src/ui/css/matchup.css', '.mu-crest > img'],
  ['../src/ui/css/standings.css', '.lg-crest > img'],
  ['../src/ui/css/data.css', '.dk-crest > img'],
  ['../src/ui/css/season.css', '.gt-crest > img'],
];

test('every disc that shows an opponent’s logo sizes it to the disc’s box, so a tall logo stays inside', () => {
  for (const [file, selector] of DISCS) {
    const found = rules(read(file)).filter(([sel]) => sel === selector);
    assert.equal(found.length, 1, `${file}: ${selector} is there once`);
    const [, decl] = found[0];
    assert.equal(decl.width, '100%', `${selector} width`);
    assert.equal(decl.height, '100%', `${selector} height`);
    assert.equal(decl['min-height'], '0', `${selector}: its grid row is sized by its content`);
    assert.equal(decl['object-fit'], 'contain', `${selector}: the whole logo, never cropped`);
    assert.equal(
      decl['max-height'],
      undefined,
      `${selector}: a share of a row sized by its content never resolves`,
    );
  }
});
