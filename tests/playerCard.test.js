import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { t } from '../src/i18n/index.js';
import { playerCardHtml } from '../src/ui/views/playerCard.js';
import { TIERS, tierOf } from '../src/tiers.js';
import { tv } from '../src/narrative.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const season = () => {
  const s = E.createGame(data, 'Card', 'standard', 7);
  E.autoLineup(s);
  return s;
};

// The skill that gives a copy of `p` the overall `ovr` (ratings rise with skill, a point or so at a time).
const withOvr = (p, ovr) => {
  const q = { ...p };
  for (let k = 0; k < 200 && E.ratings(q).ovr !== ovr; k++) q.skill += E.ratings(q).ovr < ovr ? 0.5 : -0.5;
  assert.equal(E.ratings(q).ovr, ovr);
  return q;
};
const mainLabel = h => /class="pc-main"[^>]*aria-label="([^"]*)"/.exec(h)[1];

test('the frame shows the tier of the overall: its class, its chip and the card’s own name all say it', () => {
  const s = season(),
    p = s.players.find(x => x.starter),
    ctx = { state: s, avatar: () => '' },
    at = { 60: 'bronze', 64: 'bronze', 65: 'silver', 71: 'silver', 72: 'gold', 77: 'gold' };
  Object.assign(at, { 78: 'elite', 83: 'elite', 84: 'legend', 92: 'legend' });
  for (const [ovr, tier] of Object.entries(at)) {
    const h = playerCardHtml(withOvr(p, +ovr), ctx, { size: 'big', role: 'starter' }),
      name = t(`cardTier.${tier}`);
    assert.equal(tierOf(+ovr), tier);
    assert.match(h, new RegExp(`class="pc pc-big pc-${tier}"`), ovr);
    assert.match(h, new RegExp(`<b class="pc-tier">${name}</b>`), `${ovr}: the chip`);
    assert.ok(mainLabel(h).includes(`, ${t('cardTier.aria', { tier: name })}, `), `${ovr}: ${mainLabel(h)}`);
    for (const other of TIERS.filter(x => x.key !== tier))
      assert.doesNotMatch(h, new RegExp(`pc-${other.key}\\b`));
  }
});
test('only a Legend carries the glow’s layer, behind the rim and hidden from screen readers', () => {
  const s = season(),
    p = s.players.find(x => x.starter),
    ctx = { state: s, avatar: () => '' },
    card = ovr => playerCardHtml(withOvr(p, ovr), ctx, { size: 'small', role: 'starter' });
  assert.match(card(84), /<span class="pc-aura" aria-hidden="true"><\/span>\s*<span class="pc-rim"/);
  for (const ovr of [60, 70, 75, 83]) assert.doesNotMatch(card(ovr), /pc-aura/, String(ovr));
});
test('the weekly trend stands beside the overall and in the card’s name, and not at all until there is one', () => {
  const s = season(),
    p = withOvr(
      s.players.find(x => x.starter),
      75,
    ),
    ctx = { state: s, avatar: () => '' },
    card = q => playerCardHtml(q, ctx, { size: 'big', role: 'starter' }),
    lastWeek = ovr => withOvr(p, ovr).skill;
  const none = card(p);
  assert.doesNotMatch(none, /pc-trend/, 'a new season has nothing to compare with');
  assert.ok(mainLabel(none).includes(`75 overall, ${t('cardTier.aria', { tier: t('cardTier.gold') })}`));
  const up = card({ ...p, hist: [lastWeek(73), p.skill] });
  assert.match(up, /<b>75<em class="pc-trend up">▲2<\/em><\/b>/);
  // its second copy follows the tier's chip, for the phone's bench card, which has no room beside the overall
  assert.match(up, /<b class="pc-tier">Gold<\/b><em class="pc-trend up">▲2<\/em><\/span>/);
  assert.equal(up.match(/pc-trend/g).length, 2);
  assert.equal(mainLabel(up).match(/since last week/g).length, 1, 'the name says it once');
  assert.ok(mainLabel(up).includes(`75 overall, ${t('trend.up', { n: 2 })}, `), mainLabel(up));
  const down = card({ ...p, hist: [lastWeek(78), p.skill] });
  assert.match(down, /<em class="pc-trend down">▼3<\/em>/);
  assert.ok(mainLabel(down).includes(t('trend.down', { n: 3 })), mainLabel(down));
  const flat = card({ ...p, hist: [p.skill, p.skill] });
  assert.doesNotMatch(flat, /pc-trend/, 'no change is no arrow');
  assert.equal(mainLabel(flat), mainLabel(none));
});
test('a card names the player, position, overall and role, and what pressing it does', () => {
  const s = season(),
    p = s.players.find(x => x.starter);
  const h = playerCardHtml(p, { state: s, avatar: () => '<svg></svg>' }, { size: 'big', role: 'starter' });
  const label = /aria-label="([^"]*)"/.exec(h)[1];
  for (const part of [p.name, String(E.ratings(p).ovr), t('pc.opens')]) assert.ok(label.includes(part), part);
  assert.match(h, /data-action="player"/);
});
test('the captain carries a C, an ineligible player a warning, and the stats strip is optional', () => {
  const s = season(),
    p = s.players.find(x => x.starter),
    ctx = { state: s, avatar: () => '' };
  s.captain = p.id;
  p.injury = 2;
  const h = playerCardHtml(p, ctx, { size: 'small', role: 'starter' });
  assert.match(h, new RegExp(`class="pc-cap"[^>]*>${t('captain.c')}<`));
  assert.match(h, /class="pc-warn"/);
  assert.match(h, /class="pc-stats"/);
  assert.match(h, /class="pc-open" data-action="player"/);
  const bare = playerCardHtml(p, ctx, { size: 'small', role: 'starter', stats: false });
  assert.doesNotMatch(bare, /class="pc-(stats|open)"/);
});

// Beyond the brief's three: the other two things pressing a card can do, and text from the save kept as text.
test('a bench card says it picks the player to swap in, and every starter names the pending swap', () => {
  const s = season(),
    ctx = { state: s, avatar: () => '' },
    bench = s.players.find(x => !x.starter),
    starter = s.players.find(x => x.starter);
  const label = h => /class="pc-main"[^>]*aria-label="([^"]*)"/.exec(h)[1];
  assert.ok(
    label(playerCardHtml(bench, ctx, { size: 'small', role: 'bench', action: 'rv-card' })).endsWith(
      t('pc.pick'),
    ),
  );
  const swap = playerCardHtml(starter, ctx, {
    size: 'big',
    role: 'starter',
    action: 'rv-card',
    pending: 'Faris Alamran',
  });
  assert.ok(label(swap).endsWith(t('pc.swapFor', { name: 'Faris Alamran' })));
  assert.match(swap, /data-action="rv-card"/);
  assert.match(swap, /data-id="\d+" data-role="starter"/);
});
test('a name from the save is escaped in the card’s names and on its plate', () => {
  const s = season(),
    p = { ...s.players.find(x => x.starter), name: 'Ana "<b>" O\'Neil' };
  const h = playerCardHtml(p, { state: s, avatar: () => '' }, { size: 'big', role: 'starter' });
  assert.doesNotMatch(h, /<b>"/);
  assert.match(h, /aria-label="Ana &quot;&lt;b&gt;&quot; O&#39;Neil, /);
  assert.match(h, /class="pc-last">O&#39;Neil</);
});
// R24: the archetype chip can end in an ellipsis on a small card, so the card's name carries it whole.
test('a card’s name carries its archetype, which the chip may cut short', () => {
  const s = season(),
    p = s.players.find(x => !x.starter),
    arch = tv(E.ratings(p).archetype);
  const h = playerCardHtml(p, { state: s, avatar: () => '' }, { size: 'small', role: 'bench' });
  assert.ok(/class="pc-main"[^>]*aria-label="([^"]*)"/.exec(h)[1].includes(`, ${arch}, `), arch);
  assert.match(h, new RegExp(`class="pc-arch">${arch}<`));
});
// F6: the warning's words are their own element beside the icon, so they can end in an ellipsis.
test('an ineligible player’s warning keeps its words in their own span, which the hit area names', () => {
  const s = season(),
    p = { ...s.players.find(x => x.starter), injury: 2 };
  const h = playerCardHtml(p, { state: s, avatar: () => '' }, { size: 'big', role: 'starter' });
  const id = /aria-describedby="([^"]+)"/.exec(h)[1];
  assert.match(
    h,
    new RegExp(`<span class="pc-warn" id="${id}"><svg[^]*?</svg><span>${t('status.injured')}</span></span>`),
  );
});
// The C hides on a small card while its profile button shows, and it is drawn, not read: the name says it.
test('the captain’s card says so in its name, and nobody else’s does', () => {
  const s = season(),
    [cap, other] = s.players.filter(x => x.starter),
    ctx = { state: { ...s, captain: cap.id }, avatar: () => '' },
    label = p =>
      /class="pc-main"[^>]*aria-label="([^"]*)"/.exec(
        playerCardHtml(p, ctx, { size: 'small', role: 'starter' }),
      )[1];
  assert.ok(label(cap).includes(`${t('status.starter')}${t('pc.cap')}`), label(cap));
  assert.ok(!label(other).includes(t('pc.cap')), label(other));
});
// Fix round 1: the pick is a state, so the bench card's hit area is a toggle that says whether it is pressed.
test('a bench card that can be picked says whether it is, and no other card is a toggle', () => {
  const s = season(),
    ctx = { state: s, avatar: () => '' },
    bench = s.players.find(x => !x.starter),
    starter = s.players.find(x => x.starter),
    main = h => /<button class="pc-main"[^>]*>/.exec(h)[0];
  const card = picked =>
    playerCardHtml(bench, ctx, { size: 'small', role: 'bench', action: 'rv-card', picked });
  assert.match(main(card(true)), /aria-pressed="true"/);
  assert.match(main(card(false)), /aria-pressed="false"/);
  assert.doesNotMatch(main(playerCardHtml(bench, ctx, { size: 'small', role: 'bench' })), /aria-pressed/);
  assert.doesNotMatch(
    main(playerCardHtml(starter, ctx, { size: 'big', role: 'starter', action: 'rv-card' })),
    /aria-pressed/,
  );
});

// R85: the lit rim is the Roster's starting five's. Game day's five and the Locker room draw the card without it.
test('a card is lit only when asked: the class and the rim’s light, hidden from screen readers', () => {
  const s = season(),
    p = s.players.find(x => x.starter),
    ctx = { state: s, avatar: () => '' };
  const plain = playerCardHtml(p, ctx, { size: 'big', role: 'starter' }),
    lit = playerCardHtml(p, ctx, { size: 'big', role: 'starter', lit: true });
  assert.doesNotMatch(plain, /pc-lit|pc-shine/);
  assert.match(lit, /class="pc pc-big pc-\w+ pc-lit"/);
  assert.match(
    lit,
    /<\/span><span class="pc-shine" aria-hidden="true"><i><\/i><\/span>\s*<\/div>$/,
    'after the rim, so over it',
  );
});
