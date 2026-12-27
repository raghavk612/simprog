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
  assert.match(h, /<span class="gp-line"[^>]*>&lt;i&gt;1,000/);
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
// R36: a part that ends in a full stop doesn't double it when the parts are joined into the name.
test('a panel’s name never doubles a full stop: each part’s own stop is trimmed before the parts are joined', () => {
  const name = o =>
    /aria-label="([^"]*)"/.exec(panelHtml({ group: 'week', art: ['sections', 'week'], ...o }))[1];
  assert.equal(
    name({
      title: 'This week',
      line: 'Plan your week for Bothell.',
      badge: 'Next step',
      way: 'Plan practice',
    }),
    'This week. Plan your week for Bothell. Next step. Plan practice',
  );
  assert.equal(name({ title: '今週', line: '週の計画を立てよう。' }), '今週. 週の計画を立てよう');
  assert.equal(name({ title: 'इस सप्ताह', line: 'हफ़्ता तय करें।' }), 'इस सप्ताह. हफ़्ता तय करें');
});
// The line under the title is capped under the title's own size (game.css .gp-line), which follows the title's longest
// word; so the line carries that word's width too.
test('a panel’s line carries its title’s longest word’s width, so it can stay under the title’s size', () => {
  const markup = panelHtml({ group: 'season', art: ['sections', 'season'], title: 'シーズン', line: '1–0' }),
    title = /<b class="gp-title" style="--gp-tw:[\d.]+;--gp-ww:([\d.]+)">/.exec(markup),
    line = /<span class="gp-line" style="--gp-ww:([\d.]+)">/.exec(markup);
  assert.ok(title && line, markup);
  assert.equal(line[1], title[1]);
  const css = fs.readFileSync(new URL('../src/ui/css/game.css', import.meta.url), 'utf8'),
    rule = /\n\.gp-line \{[^}]*\}/.exec(css)[0].replace(/\s+/g, ' ');
  assert.match(
    rule,
    /min\( ?9 \* var\(--gp-qh\), calc\( ?\(100 \* var\(--gp-qw\) - 1\.3 \* var\(--gp-st\) - 44px\) \/ max\(var\(--gp-ww, 0\) \* var\(--gp-face, 1\), 3\.6\) \/ 1\.32 ?\) ?\)/,
    'the title’s own fit over 1.32, so the title is a third larger',
  );
  assert.match(
    rule,
    /clamp\( ?calc\(12px \* var\(--ts, 1\) \* var\(--ls, 1\)\),/,
    'and never under the 12px floor',
  );
});
// R35: the title says how wide it is (in em of its own face), so the stylesheet can fit it: the whole title on one line
// in a wide panel, its longest word on a line in a tall one.
test('a panel’s title carries its width and its longest word’s, in em, for the stylesheet to fit it', () => {
  const hints = title => {
    const m = /<b class="gp-title" style="--gp-tw:([\d.]+);--gp-ww:([\d.]+)">/.exec(
      panelHtml({ group: 'week', art: ['sections', 'week'], title, line: 'y' }),
    );
    assert.ok(m, title);
    return [+m[1], +m[2]];
  };
  const [whole, word] = hints('Questa settimana');
  assert.ok(whole > word && word > 4 && whole < 9, `${whole} ${word}`);
  const [team, teamWord] = hints('Team');
  assert.equal(team, teamWord);
  assert.ok(team >= 1.985 && team < 2.5, String(team)); // measured 1.985em in the face
  assert.ok(hints('ショップ')[0] >= 4.04, 'a kana or CJK character is a full em'); // measured 4.04em
  assert.ok(hints('इस सप्ताह')[0] >= 3.92); // measured 3.91em
});
