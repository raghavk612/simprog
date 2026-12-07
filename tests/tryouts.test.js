// The Tryouts page as a scouting board (src/ui/views/tryouts.js): what each tile says about a tryout from the save, what
// a face-down card keeps back until he is scouted, and the two plates with their reasons.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { t, formatNumber } from '../src/i18n/index.js';
import { prospectFit, shortText } from '../src/shopFit.js';
import { tierOf } from '../src/tiers.js';
import { rateClass } from '../src/ui/views/tier.js';
import {
  tryoutCards,
  tryoutCardHtml,
  tryoutTileHtml,
  needsHtml,
  tryoutsHtml,
} from '../src/ui/views/tryouts.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const season = (patch = {}) => {
  const s = E.createGame(data, 'Taylor', 'standard', 7);
  E.autoLineup(s);
  return Object.assign(s, patch);
};
const ctx = { avatar: p => `<svg data-avatar="${p.id}"></svg>`, crest: '<img alt="" src="crest.png">' };
const byId = cards => Object.fromEntries(cards.map(c => [c.id, c]));
const plate = (markup, action) =>
  new RegExp(`<button class="secondary sf-buy[^"]*" data-action="${action}"([^>]*)>`).exec(markup)?.[1];

test('a tryout’s card carries his tier as the roster’s cards do: the frame, the chip, and the words with his overall', () => {
  // Arrange
  const s = season({ tokens: 5000 });
  for (const card of tryoutCards(s)) {
    // Act
    const tile = tryoutTileHtml(card, ctx),
      name = t(`cardTier.${card.tier}`);
    // Assert
    assert.equal(card.tier, tierOf(card.ovr));
    assert.match(
      tile,
      new RegExp(`class="ty-tile is-unscouted" data-id="${card.id}" data-tier="${card.tier}"`),
    );
    assert.match(tile, new RegExp(`class="pc pc-small pc-${card.tier} ty-card ty-down"`), 'the frame');
    assert.ok(
      tile.includes(`<b class="pc-tier" aria-hidden="true">${name}</b>`),
      'the chip, on the first name’s line',
    );
    assert.ok(
      tile.includes(`<span class="sr-only">, ${t('cardTier.aria', { tier: name })}</span>`),
      'and for a screen reader, with the overall',
    );
  }
});

test('his skill, energy and the team’s weakest rating take the single ratings’ colours; the GPA, on its own scale, does not', () => {
  const s = season({ tokens: 5000 }),
    card = tryoutCards(s)[0],
    tile = tryoutTileHtml(card, ctx),
    rated = card.facts.filter(f => f.rated);
  assert.deepEqual(
    card.facts.map(f => !!f.rated),
    [true, true, false, ...(card.facts.length > 3 ? [true] : [])],
  );
  for (const f of rated)
    assert.ok(tile.includes(`<b class="${rateClass(f.value)}">${formatNumber(f.value)}</b>`), f.label);
  assert.ok(tile.includes(`${t('roster.gpa')} <b>${formatNumber(card.facts[2].value)}</b>`));
});

test('a tile shows what the game tells before scouting: the OVR on the roster’s scale, its tier, the comparison and the cost', () => {
  // Arrange
  const s = season({ tokens: 5000 });
  // Act
  const cards = tryoutCards(s);
  // Assert
  assert.deepEqual(
    cards.map(c => c.id),
    s.pool.map(p => p.id),
  );
  for (const [i, c] of cards.entries()) {
    const p = s.pool[i],
      fit = prospectFit(s, p);
    assert.equal(c.ovr, E.ratings(p).ovr);
    assert.equal(c.tier, tierOf(c.ovr));
    assert.equal(c.cost, p.cost);
    assert.equal(c.fit.starts, fit.starts);
    assert.deepEqual(
      c.facts.slice(0, 3).map(f => f.value),
      [p.skill, p.energy, p.gpa],
    );
  }
});

test('an unscouted tryout’s traits are never read: the model holds none and the markup shows a "?" for each', () => {
  // Arrange
  const s = season({ tokens: 5000 }),
    card = tryoutCards(s)[0];
  // Act
  const tile = tryoutTileHtml(card, ctx);
  // Assert
  assert.equal(card.scouted, false);
  assert.equal(card.traits, null);
  assert.match(tile, /class="pc pc-small pc-[a-z]+ ty-card ty-down"/);
  assert.match(tile, new RegExp(`data-tier="${card.tier}"`), 'the tier is known before scouting');
  assert.equal(
    tile.split('class="ty-q"').length - 1,
    2,
    'a "?" for the potential and one for the work ethic',
  );
  assert.ok(tile.includes(t('scoutP.unknown')), 'and a screen reader is told it is not known yet');
  assert.ok(!tile.includes('ty-pot') && !tile.includes('ty-stars'), 'no figure and no stars');
  assert.ok(tile.includes('crest.png') && !tile.includes('data-avatar'), 'the crest, not his portrait');
});

test('a face-down copy of a scouted card (the reveal’s) holds no trait either', () => {
  const s = season({ tokens: 5000 });
  E.scoutProspect(s, s.pool[0].id);
  const card = tryoutCards(s)[0],
    copy = tryoutCardHtml(card, ctx, { face: 'down' });
  assert.ok(card.traits);
  assert.match(copy, /ty-card ty-down/);
  assert.ok(!copy.includes('ty-pot') && !copy.includes('ty-stars') && !copy.includes('data-avatar'));
});

test('scouting turns the card face up: the engine’s potential and work ethic, his portrait, and no Scout plate', () => {
  // Arrange
  const s = season({ tokens: 5000 }),
    id = s.pool[2].id;
  // Act
  E.scoutProspect(s, id);
  const card = byId(tryoutCards(s))[id],
    tile = tryoutTileHtml(card, ctx),
    traits = E.prospectTraits(s.seed, id);
  // Assert
  assert.deepEqual(card.traits, traits);
  assert.equal(card.scout, null);
  assert.match(tile, /ty-card ty-up/);
  assert.match(tile, new RegExp(`<b class="ty-pot">${traits.ceil}</b>`));
  assert.ok(tile.includes(t('scoutP.workAria', { k: traits.work })));
  assert.equal(tile.split('class="on"').length - 1, traits.work, 'a gold star per point of work ethic');
  assert.ok(tile.includes(`data-avatar="${id}"`) && !tile.includes('crest.png'));
  assert.equal(plate(tile, 'scout-prospect'), undefined);
  assert.ok(!tile.includes('class="ty-q"'));
});

test('Scout and Sign keep their actions, their ids and the engine’s costs, and are named by what they show', () => {
  const s = season({ tokens: 5000 }),
    p = s.pool[1],
    tile = tryoutTileHtml(byId(tryoutCards(s))[p.id], ctx);
  for (const [action, cost] of [
    ['scout-prospect', E.SCOUT_COST],
    ['recruit', p.cost],
  ]) {
    const attrs = plate(tile, action);
    assert.ok(attrs?.includes(`data-id="${p.id}"`), `${action} carries the tryout's id`);
    assert.ok(!attrs.includes('disabled') && !attrs.includes('aria-label'), `${action} can be pressed`);
    assert.ok(
      tile.includes(`</i>${cost}<span class="sr-only"> ${t('chip.tokens')}, ${p.name}</span>`),
      action,
    );
  }
});

test('a plate that cannot be pressed says why beside it: short of tokens, a full roster, or what stops the Shop', () => {
  // short of both: Sign counts the tokens, Scout says only how many it is missing
  const poor = season({ tokens: 40 }),
    p = poor.pool[0],
    short = tryoutTileHtml(byId(tryoutCards(poor))[p.id], ctx);
  assert.match(plate(short, 'recruit'), new RegExp(`disabled aria-describedby="sign-why-${p.id}"`));
  assert.match(plate(short, 'scout-prospect'), new RegExp(`disabled aria-describedby="scout-why-${p.id}"`));
  assert.ok(
    short.includes(
      `<small class="sf-why need-tokens" id="sign-why-${p.id}">${shortText(poor, p.cost)}</small>`,
    ),
  );
  assert.ok(
    short.includes(
      `<small class="sf-why need-tokens" id="scout-why-${p.id}">${t('office.needTokens', { n: E.SCOUT_COST - 40 })}</small>`,
    ),
  );
  // enough to scout, not to sign: only Sign is stopped
  const some = season({ tokens: 100 }),
    mid = tryoutTileHtml(byId(tryoutCards(some))[p.id], ctx);
  assert.ok(!plate(mid, 'scout-prospect').includes('disabled'));
  assert.ok(plate(mid, 'recruit').includes('disabled'));
  // a full roster: Sign says so, and Scout stays open
  const full = season({ tokens: 5000 });
  for (let n = 1; full.players.length < E.ROSTER_MAX; n++) E.addWalkOn(full, `Walk-on ${n}`);
  const crowded = tryoutTileHtml(byId(tryoutCards(full))[p.id], ctx);
  assert.ok(
    crowded.includes(`<small class="sf-why" id="sign-why-${p.id}">${t('recruit.fullShort')}</small>`),
  );
  assert.ok(!plate(crowded, 'scout-prospect').includes('disabled'));
  // the Shop is stopped: one reason, under Sign, that both plates point at
  const stopped = tryoutTileHtml(
    byId(tryoutCards(season({ tokens: 5000 }), 'Answer your inbox first'))[p.id],
    ctx,
  );
  assert.match(plate(stopped, 'scout-prospect'), new RegExp(`aria-describedby="sign-why-${p.id}"`));
  assert.equal(stopped.split('class="sf-why').length - 1, 1);
  assert.ok(stopped.includes('Answer your inbox first'));
});

test('the comparison is a chip with the verdict, and the detail under it', () => {
  const s = season({ tokens: 5000 });
  for (const c of tryoutCards(s)) {
    const tile = tryoutTileHtml(c, ctx);
    assert.ok(tile.includes(`<span>${c.fit.verdict}</span></b>`), c.fit.verdict);
    assert.ok(tile.includes(`<span class="ty-fit-note">${c.fit.detail}</span>`));
    assert.equal(tile.includes('class="ty-fit is-start"'), c.fit.starts);
  }
});

test('the needs plate names the weakest starter and the five’s lowest rating, and goes with the last tryout', () => {
  const s = season({ tokens: 5000 }),
    needs = needsHtml(s),
    page = tryoutsHtml(s, ctx);
  assert.ok(needs.includes(t('recruit.needsH')) && needs.includes(t('recruit.needWeak')));
  assert.match(needs, /role="note"/);
  assert.ok(page.includes('class="tryouts"') && page.includes(needs));
  assert.equal(page.split('<article class="ty-tile').length - 1, s.pool.length);
  const none = tryoutsHtml({ ...s, pool: [] }, ctx);
  assert.ok(none.includes(t('recruit.none')), 'with nobody left the page says so');
  assert.ok(
    !none.includes('ty-needs-list') && !none.includes('ty-tile'),
    'in place of the needs and the tiles',
  );
});

test('a name from the save is escaped wherever the tile shows it', () => {
  const s = season({ tokens: 5000 });
  s.pool[0].name = 'Al <b>"Ace"</b> O’Neil';
  const tile = tryoutTileHtml(tryoutCards(s)[0], ctx);
  assert.ok(!tile.includes('<b>"Ace"</b>'));
  assert.ok(tile.includes('&lt;b&gt;&quot;Ace&quot;&lt;/b&gt;'));
});
