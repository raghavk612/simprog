import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { t } from '../src/i18n/index.js';
import { TIERS, weekTrend } from '../src/tiers.js';
import { tierName, tierChipHtml, trendMark, trendWords, trendHtml, rateClass } from '../src/ui/views/tier.js';
import { profileHtml } from '../src/ui/views/profile.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const season = () => {
  const s = E.createGame(data, 'Tier', 'standard', 7);
  E.autoLineup(s);
  return s;
};
// A copy of `p` whose skill gives the overall `ovr`.
const withOvr = (p, ovr) => {
  const q = { ...p };
  for (let k = 0; k < 200 && E.ratings(q).ovr !== ovr; k++) q.skill += E.ratings(q).ovr < ovr ? 0.5 : -0.5;
  assert.equal(E.ratings(q).ovr, ovr);
  return q;
};
const profile = (s, p) =>
  profileHtml(p, { state: s, avatar: () => '' }, { index: 0, total: s.players.length });

test('every tier has a name of its own, and none borrows the difficulty levels’ names', () => {
  const names = TIERS.map(tier => tierName(tier.key));
  assert.equal(new Set(names).size, TIERS.length);
  assert.deepEqual(names, ['Legend', 'Elite', 'Gold', 'Silver', 'Bronze']);
  assert.notEqual(tierName('elite'), t('tier.elite'), 'tier.* is the difficulty level');
});
test('a tier’s chip carries its key for the colour and its name in words, and can say "Tier" first', () => {
  assert.equal(tierChipHtml(75), '<b class="tier-chip" data-tier="gold">Gold</b>');
  assert.equal(
    tierChipHtml(90, { cls: 'x', label: true }),
    '<b class="tier-chip x" data-tier="legend"><span class="sr-only">Tier </span>Legend</b>',
  );
  assert.match(tierChipHtml(40), /data-tier="bronze">Bronze</);
});
test('the trend is an arrow and a number for the eye and words for a screen reader, and nothing for no change', () => {
  assert.equal(trendMark(2), '▲2');
  assert.equal(trendMark(-11), '▼11');
  assert.equal(trendWords(2), t('trend.up', { n: 2 }));
  assert.equal(trendWords(-1), t('trend.down', { n: 1 }));
  for (const none of [0, null, undefined]) {
    assert.equal(trendMark(none), '');
    assert.equal(trendWords(none), '');
    assert.equal(trendHtml(none), '');
  }
  assert.equal(
    trendHtml(3),
    `<span class="trend up"><span aria-hidden="true">▲3</span><span class="sr-only">${t('trend.up', { n: 3 })}</span></span>`,
  );
  assert.match(
    trendHtml(-2, { cls: 'pf-move' }),
    /^<span class="trend down pf-move"><span aria-hidden="true">▼2</,
  );
  // where the words are said elsewhere, or the place is a live region: the arrow alone, hidden from screen readers
  assert.equal(trendHtml(3, { words: false }), '<span class="trend up" aria-hidden="true">▲3</span>');
  assert.equal(trendHtml(0, { words: false }), '');
});
test('a rating’s classes follow the number as it is shown', () => {
  assert.equal(rateClass(59), 'rt rt-low');
  assert.equal(rateClass(59.4), 'rt rt-low');
  assert.equal(rateClass(59.5), 'rt rt-mid', 'shown as 60');
  assert.equal(rateClass(74.4), 'rt rt-mid');
  assert.equal(rateClass(74.6), 'rt rt-high', 'shown as 75');
  assert.equal(rateClass(undefined), 'rt rt-low');
});

test('the profile names the tier on its Ratings card, colours its hero by it, and bands the six axes and two bars', () => {
  const s = season(),
    p = { ...withOvr(s.players[0], 80), energy: 58.2, morale: 91 },
    h = profile(s, p);
  assert.match(h, /<section class="pf-hero" data-part="hero" data-tier="elite">/);
  // the chip stands beside the heading, not in it: the heading is "Ratings" alone
  assert.match(
    h,
    new RegExp(
      `<header class="pf-card-head"><h2>${t('pf.ratings')}</h2><b class="tier-chip" data-tier="elite"><span class="sr-only">${t('cardTier.label')} </span>Elite</b></header>`,
    ),
  );
  const r = E.ratings(p),
    axes = [
      ...h.matchAll(
        /class="pf-ax pf-ax-\d" aria-hidden="true"><i>[^<]*<\/i><b class="(rt rt-\w+)">(\d+)<\/b>/g,
      ),
    ];
  assert.deepEqual(
    axes.map(m => [m[1], +m[2]]),
    [r.ins, r.mid, r.tpt, r.perd, r.insd, 58].map(v => [rateClass(v), v]),
  );
  assert.match(h, /pf-energy[^]*?<b class="rt rt-low">58<\/b>/);
  assert.match(h, /pf-morale[^]*?<b class="rt rt-high">91<\/b>/);
  assert.match(h, /pf-gpa[^]*?<b>[\d.]+<\/b>/, 'a GPA is no rating out of 100');
});
test('the profile’s hero shows the weekly trend outside the number that counts up, and none without a week on record', () => {
  const s = season(),
    p = withOvr(s.players[0], 80),
    was = withOvr(p, 77).skill;
  assert.doesNotMatch(profile(s, p), /class="trend/);
  const h = profile(s, { ...p, hist: [was, p.skill] });
  assert.match(
    h,
    /<b data-count="80">80<\/b><span>[^<]+<span class="trend up pf-move"><span aria-hidden="true">▲3<\/span>/,
  );
});
test('a save from before the engine kept history is still a season the game accepts, with no trend', () => {
  const s = season();
  E.endBreak(s);
  E.startMatch(s);
  while (s.match) E.possession(s);
  for (const p of s.players) {
    delete p.hist;
    delete p.form;
    delete p.skill0;
  }
  const loaded = JSON.parse(JSON.stringify(s));
  assert.equal(E.validSave(loaded), true);
  assert.ok(loaded.players.every(p => weekTrend(p) === null));
});
