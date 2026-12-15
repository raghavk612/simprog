// The Gear page as markup (src/gearView.js): which pieces the shop lists under a filter, what each card's plate says
// (Buy with its cost, "Need N more", the gold Owned stamp), what a card previews on the loadout, and the loadout's
// slots. Every number the page shows is read against the engine's own (E.gearStats, E.GEAR), never a literal rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { gearBody, gearCard, gearFilter, gearPreview, shopItems, GEAR_FILTERS } from '../src/gearView.js';
import { parsePreview } from '../src/ui/preview.js';
import { setLanguage, LANGUAGES, t, formatNumber } from '../src/i18n/index.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const game = () => {
  const s = E.createGame(data, 'Gear', 'standard', 42);
  E.autoLineup(s);
  return s;
};
const item = key => E.gearItem(key);
// A card's markup, cut out of the page by its key.
const cardOf = (page, key) =>
  new RegExp(`<article class="gear-card[^"]*" data-key="${key}".*?</article>`).exec(page)?.[0] ?? '';
const attr = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
const unesc = s =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');

test('the shop filter: everything, one slot’s pieces, or what the team owns', () => {
  const s = game();
  assert.deepEqual(GEAR_FILTERS, ['all', ...E.GEAR_SLOTS, 'owned']);
  assert.deepEqual(shopItems(s, 'all'), E.GEAR);
  for (const slot of E.GEAR_SLOTS) {
    const shown = shopItems(s, slot);
    assert.ok(shown.length > 0, slot);
    assert.deepEqual(
      shown,
      E.GEAR.filter(g => g.slot === slot),
      slot,
    );
  }
  assert.deepEqual(shopItems(s, 'owned'), [], 'nothing owned yet');
  E.buyGear(s, 'headband');
  E.buyGear(s, 'courtshoes');
  assert.deepEqual(
    shopItems(s, 'owned').map(g => g.key),
    ['courtshoes', 'headband'],
    'in the shop’s order',
  );
  assert.equal(gearFilter('head'), 'head');
  assert.equal(gearFilter('owned'), 'owned');
  assert.equal(gearFilter('hats'), 'all', 'a filter that does not exist shows everything');
  assert.equal(gearFilter(undefined), 'all');
});

test('a card’s plate: Buy while the tokens cover it, "Need N more" when they do not, Owned once bought', () => {
  const s = game(),
    p = s.players[0],
    shoes = item('courtshoes');
  assert.deepEqual(
    (({ state, reason, needTokens }) => ({ state, reason, needTokens }))(gearCard(s, p, shoes)),
    { state: 'open', reason: '', needTokens: false },
  );
  s.tokens = shoes.cost - 40;
  const short = gearCard(s, p, shoes);
  assert.equal(short.state, 'short');
  assert.equal(short.reason, t('gear.needMore', { n: 40 }));
  assert.match(short.reason, /40/);
  assert.ok(short.needTokens);
  assert.match(short.more, new RegExp(String(s.tokens)), 'a screen reader also hears what the coach has');
  s.tokens = shoes.cost;
  assert.equal(gearCard(s, p, shoes).state, 'open', 'exactly enough is enough');
  E.buyGear(s, 'courtshoes', p.id);
  assert.equal(gearCard(s, p, shoes).state, 'worn', 'bought for a free slot: on the player');
  const other = gearCard(s, s.players[1], shoes);
  assert.equal(other.state, 'owned');
  assert.equal(other.reason, '');
  assert.equal(other.wornBy, p.name);
});

test('what stops the whole Shop stops a card, most general first; the inbox stops buying only', () => {
  const s = game(),
    p = s.players[0];
  E.buyGear(s, 'headband');
  s.tokens = 0;
  s.pendingEvent = { id: 'x' };
  const inbox = gearCard(s, p, item('courtshoes'));
  assert.equal(inbox.state, 'blocked');
  assert.equal(inbox.reason, t('office.inboxFirst'), 'not the tokens: the inbox comes first');
  assert.ok(!inbox.needTokens);
  assert.equal(gearCard(s, p, item('headband')).reason, '', 'an owned piece can still be put on');
  const live = gearCard(s, p, item('headband'), t('office.gameActive'));
  assert.equal(live.state, 'owned');
  assert.equal(live.reason, t('office.gameActive'));
  assert.equal(gearCard(s, p, item('courtshoes'), t('office.gameActive')).reason, t('office.gameActive'));
});

test('the plates as markup: the shared buy plate with the cost, the reason as its description, the gold stamp', () => {
  const s = game(),
    p = s.players[0];
  s.tokens = 200;
  const page = gearBody(s, p.id),
    open = cardOf(page, 'courtshoes'),
    short = cardOf(page, 'speedshoes');
  const buy = /<button class="secondary sf-buy"[^>]*>/.exec(open)[0];
  assert.equal(attr(buy, 'data-action'), 'gear-buy');
  assert.equal(attr(buy, 'data-id'), String(p.id));
  assert.ok(!/disabled/.test(buy), 'it can be pressed');
  assert.match(open, new RegExp(`<span class="sf-buy-w">${t('office.buy')}</span>`));
  assert.match(open, new RegExp(`<i class="sf-coin" aria-hidden="true"></i>${formatNumber(180)}<`));
  assert.match(open, /class="gear-card is-open"/);

  const locked = /<button class="secondary sf-buy"[^>]*>/.exec(short)[0];
  assert.equal(
    attr(locked, 'aria-disabled'),
    'true',
    'off, and still reached by the keyboard for its preview',
  );
  assert.ok(!/\sdisabled/.test(locked));
  const whyId = 'gear-why-speedshoes';
  assert.ok(attr(locked, 'aria-describedby').split(' ').includes(whyId));
  assert.match(
    short,
    new RegExp(`<small class="sf-why need-tokens" id="${whyId}">${t('gear.needMore', { n: 60 })}<`),
  );
  assert.match(short, /class="gear-card is-short"/);

  E.buyGear(s, 'courtshoes', p.id);
  const owned = cardOf(gearBody(s, p.id), 'courtshoes');
  assert.match(owned, new RegExp(`<p class="sf-stamp">.*<span>${t('office.upgOwned')}</span></p>`));
  assert.ok(!owned.includes('gear-buy') && !owned.includes('sf-price'), 'no price on what is owned');
  assert.match(owned, /class="gear-card is-worn"/);
  // owned by the team, shown for another player: the stamp, and a plate that moves it
  const move = cardOf(gearBody(s, s.players[1].id), 'courtshoes');
  assert.match(move, /sf-stamp/);
  assert.match(move, /<button class="secondary small gear-equip" data-action="gear-equip"/);
  assert.ok(move.includes(t('gear.wornBy', { name: p.name })));
});

test('the wallet stands beside the shop’s heading with the save’s tokens', () => {
  const s = game();
  s.tokens = 1162;
  const page = gearBody(s, s.players[0].id);
  assert.match(
    page,
    new RegExp(
      `<h2 class="gear-h" id="gear-shop-h">[^<]*</h2><p class="gear-wallet">.*<b>${formatNumber(1162)}</b>`,
    ),
  );
});

test('a card previews the loadout with the engine’s numbers: what rises in green, what is lost in red, the piece in its slot', () => {
  const s = game(),
    p = s.players[0];
  p.skill = 64;
  p.energy = 80;
  const up = gearPreview(s, p, item('courtshoes'));
  assert.equal(up.slots.skill, `→ ${formatNumber(E.gearStats(s, p, 'courtshoes').skill)}`);
  assert.equal(up.slots.skill, '→ 66');
  assert.equal(up.slots.skillDiff, '+2');
  assert.ok(!('energy' in up.slots) && !('morale' in up.slots), 'a stat that stays is left alone');
  assert.match(up.slots['ghost-feet'], /^url\('.*courtshoes\.webp'\)$/);
  assert.equal(up.slots['ghostName-feet'], t('gear.items.courtshoes'));
  assert.ok(up.said.includes('64') && up.said.includes('66') && up.said.includes(p.name));

  // the other shoes take the skill the worn ones gave
  E.buyGear(s, 'courtshoes', p.id);
  const swap = gearPreview(s, p, item('speedshoes')),
    now = E.gearStats(s, p),
    then = E.gearStats(s, p, 'speedshoes');
  assert.equal(now.skill, 66);
  assert.equal(swap.slots.skill, `→ ${then.skill}`);
  assert.equal(swap.slots.skillDiff, '−2');
  assert.equal(swap.slots.energyDiff, '+5');
  assert.equal(gearPreview(s, p, item('courtshoes')), null, 'the piece he wears previews nothing');

  // at the cap nothing changes, and the words say so
  p.energy = 100;
  E.unequipGear(s, p.id, 'feet');
  const capped = gearPreview(s, p, item('speedshoes'));
  assert.ok(!('energy' in capped.slots));
  assert.equal(capped.said, t('gear.noChange', { name: p.name }));
  assert.ok(capped.slots['ghost-feet']);
});

test('the preview is in the markup: the card carries it, the loadout has its slots, and the button is described by its numbers', () => {
  const s = game(),
    p = s.players[0];
  p.skill = 64;
  E.buyGear(s, 'headband', p.id);
  const page = gearBody(s, p.id),
    card = cardOf(page, 'courtshoes'),
    src = parsePreview(unesc(attr(/<article[^>]*>/.exec(card)[0], 'data-pv-src')));
  assert.deepEqual(src, gearPreview(s, p, item('courtshoes')).slots);
  assert.match(page, /<div class="gear-layout" data-pv-scope>/);
  for (const k of E.GEAR_STATS) {
    assert.match(page, new RegExp(`data-pv-slot="${k}" aria-hidden="true"></span>`), k);
    assert.match(page, new RegExp(`data-pv-slot="${k}Diff" aria-hidden="true"></b>`), k);
  }
  for (const slot of E.GEAR_SLOTS) {
    assert.match(page, new RegExp(`data-pv-slot="ghost-${slot}" data-pv-as="--gear-strip"`), slot);
    assert.match(page, new RegExp(`data-pv-slot="ghostName-${slot}"`), slot);
  }
  const button = /<button class="secondary sf-buy"[^>]*>/.exec(card)[0],
    saidId = 'gear-pv-courtshoes';
  assert.ok(attr(button, 'aria-describedby').split(' ').includes(saidId));
  assert.match(card, new RegExp(`<span class="sr-only" id="${saidId}">[^<]*64[^<]*66[^<]*</span>`));
  assert.ok(!/data-pv-src/.test(cardOf(page, 'headband')), 'the piece he wears previews nothing');
});

test('the loadout: an empty slot is a button that filters the shop to its slot, a filled one shows its piece', () => {
  const s = game(),
    p = s.players[0];
  E.buyGear(s, 'courtshoes', p.id);
  const page = gearBody(s, p.id, 'arm'),
    slot = k => new RegExp(`<article class="gear-slot[^"]*" data-slot="${k}">.*?</article>`).exec(page)[0];
  assert.match(slot('feet'), /class="gear-slot filled"/);
  assert.ok(!slot('feet').includes('gear-filter'));
  assert.match(slot('feet'), /data-action="gear-remove"/);
  for (const k of ['arm', 'head']) {
    const pick = /<button class="gear-slot-pick"[^>]*>/.exec(slot(k))[0];
    assert.equal(attr(pick, 'data-action'), 'gear-filter');
    assert.equal(attr(pick, 'data-filter'), k);
    assert.equal(attr(pick, 'aria-pressed'), undefined, 'it is no toggle: the row states the filter');
    assert.ok(slot(k).includes(t(`gear.slots.${k}`)) && slot(k).includes(t('gear.empty')));
  }
  // and the shop then lists that slot only
  const keys = [...page.matchAll(/<article class="gear-card[^"]*" data-key="(\w+)"/g)].map(m => m[1]);
  assert.deepEqual(
    keys,
    E.GEAR.filter(g => g.slot === 'arm').map(g => g.key),
  );
});

test('the filter is a segmented row: a radiogroup named by the shop’s heading, with a phone’s stand-in', () => {
  const s = game(),
    page = gearBody(s, s.players[0].id, 'head');
  const group = /<div class="pk pk-seg"[^>]*>/.exec(page)[0];
  assert.equal(attr(group, 'role'), 'radiogroup');
  assert.equal(attr(group, 'aria-labelledby'), 'gear-shop-h');
  assert.match(page, /<input type="hidden" id="gear-filter" value="head">/);
  const plates = [...page.matchAll(/<button type="button" class="pk-opt"[^>]*data-pk="gear-filter"[^>]*>/g)];
  assert.deepEqual(
    plates.map(m => attr(m[0], 'data-key')),
    GEAR_FILTERS,
  );
  assert.deepEqual(
    plates.filter(m => attr(m[0], 'aria-checked') === 'true').map(m => attr(m[0], 'data-key')),
    ['head'],
  );
  assert.match(page, /id="gear-filter-drop"/, 'a phone shows the dropdown in the plates’ place');
  // the stand-in holds the same choice, and the row is the one place that states the filter (no pressed button)
  const standIn = /<button[^>]*id="gear-filter-drop"[^>]*>/.exec(page)[0];
  assert.equal(attr(standIn, 'value'), 'head');
  assert.ok(!page.includes('aria-pressed'), 'nothing on the page is a toggle');
});

test('each slot has one colour, by name: the card, its label and the loadout slot carry data-slot', () => {
  const s = game(),
    page = gearBody(s, s.players[0].id),
    css = fs.readFileSync(new URL('../src/ui/css/gear.css', import.meta.url), 'utf8');
  for (const g of E.GEAR)
    assert.match(
      page,
      new RegExp(`<article class="gear-card[^"]*" data-key="${g.key}" data-slot="${g.slot}"`),
    );
  const colours = E.GEAR_SLOTS.map(slot => {
    assert.match(page, new RegExp(`<article class="gear-slot[^"]*" data-slot="${slot}">`));
    const m = new RegExp(`\\[data-slot='${slot}'\\]\\s*\\{\\s*--slot-c:\\s*(var\\(--[\\w-]+\\))`).exec(css);
    assert.ok(m, `${slot} has a colour token`);
    return m[1];
  });
  assert.equal(new Set(colours).size, E.GEAR_SLOTS.length, 'three slots, three colours');
});

test('the gear page reads in every language, with no key left raw', async () => {
  const s = game(),
    p = s.players[0];
  s.tokens = 200;
  E.buyGear(s, 'headband', p.id);
  try {
    for (const { code } of LANGUAGES) {
      await setLanguage(code, { persist: false });
      for (const f of GEAR_FILTERS) {
        const page = gearBody(s, p.id, f);
        assert.ok(
          !/\b(gear|office|shop|roster|chip)\.\w+/.test(page.replace(/<[^>]*>/g, ' ')),
          `${code} ${f}`,
        );
        assert.ok(!page.includes('{{'), `${code} ${f}: a placeholder left unfilled`);
      }
    }
  } finally {
    await setLanguage('en', { persist: false });
  }
});

test('the striped ghost is one rule: only game.css masks with the stripes, and every pending piece takes its class', async () => {
  const dir = new URL('../src/ui/css/', import.meta.url),
    users = fs
      .readdirSync(dir)
      .filter(f => /mask:\s*var\(--stripes\)/.test(fs.readFileSync(new URL(f, dir), 'utf8')));
  assert.deepEqual(users, ['game.css']);
  assert.match(
    fs.readFileSync(new URL('game.css', dir), 'utf8'),
    /\.ghost-stripes \{\s*-webkit-mask: var\(--stripes\)[^}]*\bmask: var\(--stripes\)/,
  );
  for (const f of ['../src/ui/views/prepBoard.js', '../src/ui/views/gameday.js', '../src/gearView.js'])
    assert.match(fs.readFileSync(new URL(f, import.meta.url), 'utf8'), /class="[^"]*\bghost-stripes\b/, f);
});

test('a card says where a purchase goes: on the shown player when his slot is free, otherwise to the inventory', () => {
  const s = game(),
    p = s.players[0];
  const free = cardOf(gearBody(s, p.id), 'speedshoes');
  assert.ok(free.includes(t('gear.equipsOn', { name: p.name })) && !free.includes(t('gear.toInventory')));
  E.buyGear(s, 'courtshoes', p.id);
  const taken = cardOf(gearBody(s, p.id), 'speedshoes');
  assert.match(taken, new RegExp(`<small class="gear-note gear-stocks">${t('gear.toInventory')}</small>`));
  assert.ok(!taken.includes(t('gear.equipsOn', { name: p.name })), 'never both');
  // the comparison is worded as one: what he would have with it on, not what the purchase does
  const said = gearPreview(s, p, E.gearItem('speedshoes')).said;
  assert.equal(said.indexOf(t('gear.preview', { name: p.name, changes: '' })), 0);
  assert.match(t('gear.preview', { name: 'X', changes: '' }), /^With it on X/);
  // an owned piece has no purchase to explain
  const owned = cardOf(gearBody(s, p.id), 'courtshoes');
  assert.ok(!owned.includes('gear-stocks') && !owned.includes('gear-equips'));
});
