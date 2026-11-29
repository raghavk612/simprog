import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { panelHtml, slabHtml } from '../src/ui/views/panel.js';
import { esc, html } from '../src/ui/html.js';

test('a panel is one button whose name carries its line and badge; the drawing is decoration', () => {
  const h = panelHtml({
    group: 'week',
    art: ['sections', 'week'],
    title: 'This week',
    line: 'Prep for Bothell',
    badge: 'Next step',
    view: 'practice',
  });
  assert.equal((h.match(/<button/g) || []).length, 1);
  assert.match(h, /aria-label="This week\. Prep for Bothell\. Next step"/);
  assert.match(h, /<span class="ka-art[^"]*" aria-hidden="true">/);
});
test('a panel with a way forward carries the purple plate inside its one button', () => {
  const h = panelHtml({
    group: 'week',
    art: ['sections', 'week'],
    title: 'x',
    line: 'y',
    way: 'Prep for Bothell',
  });
  assert.match(h, /<span class="gp-way"[^>]*>Prep for Bothell/);
  // R23: the way forward is part of the panel's name too
  assert.match(h, /aria-label="x\. y\. Prep for Bothell"/);
});

// Beyond the brief's two: the panel's text is escaped, it runs an action when it has no view, and the slab and the
// markup.js re-export.
test('a panel escapes its words, and without a view it runs its action', () => {
  const h = panelHtml({
    group: 'shop',
    art: ['sections', 'shop'],
    title: 'Shop',
    line: '<i>1,000</i> "tokens"',
    action: 'go-shop',
  });
  assert.match(h, /aria-label="Shop\. &lt;i&gt;1,000&lt;\/i&gt; &quot;tokens&quot;"/);
  assert.match(h, /<span class="gp-line">&lt;i&gt;1,000/);
  assert.match(h, /data-action="go-shop"/);
  assert.doesNotMatch(h, /data-view=|class="gp-(badge|way)"/);
});
test('a slab is one rectangle around its body, which is markup', () => {
  assert.equal(
    slabHtml({ cls: 'gd-match', body: '<b>VS</b>' }),
    '<div class="gp-slab gd-match"><b>VS</b></div>',
  );
  assert.equal(slabHtml({ body: 'x' }), '<div class="gp-slab">x</div>');
});
test('markup.js hands out the esc and html the views import, and defines neither itself', () => {
  // markup.js reaches the DOM through its imports, so node reads its source rather than loading it.
  const src = fs.readFileSync(new URL('../src/ui/markup.js', import.meta.url), 'utf8');
  assert.match(src, /^import \{ esc, html \} from '\.\/html\.js';$/m);
  assert.match(src, /^export \{ esc, html \};$/m);
  assert.doesNotMatch(src, /export const (esc|html)\b/);
  assert.equal(esc(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  assert.equal(html`<p>\n    ${1}\n  </p>`, '<p>1</p>');
});
// R29: a panel with a way forward says so in a class, so the stylesheet can give it its own room.
test('only a panel with a way forward carries gp-has-way', () => {
  const opts = {
    group: 'team',
    art: ['sections', 'team'],
    title: 'Team',
    line: '12/15 players',
    badge: 'Next step',
  };
  assert.match(panelHtml({ ...opts, way: 'Fix the lineup' }), /<button class="gp-panel gp-team gp-has-way"/);
  assert.match(panelHtml(opts), /<button class="gp-panel gp-team" /);
});
