import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { strengthLevel } from '../src/teamLabels.js';
const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const game = () => {
  const s = E.createGame(data, 'Gear', 'standard', 42);
  E.autoLineup(s);
  return s;
};
test('gear purchases are atomic and consume tokens but no preparation slots', () => {
  const s = game();
  E.buyGear(s, 'courtshoes');
  assert.equal(s.tokens, 820);
  assert.equal(s.actions, 3);
  assert.deepEqual(s.gear.owned, ['courtshoes']);
  const before = JSON.stringify(s);
  assert.throws(() => E.buyGear(s, 'courtshoes'));
  assert.throws(() => E.buyGear(s, 'fake'));
  assert.equal(JSON.stringify(s), before);
  s.tokens = 0;
  assert.throws(() => E.buyGear(s, 'headband'));
  assert.equal(s.gear.owned.length, 1);
});
test('equipment transfers one copy, replaces the slot, and never mutates base stats', () => {
  const s = game(),
    p = s.players[0],
    q = s.players[1],
    skill = p.skill;
  E.buyGear(s, 'courtshoes');
  E.buyGear(s, 'speedshoes');
  E.equipGear(s, p.id, 'courtshoes');
  assert.equal(E.effectiveStat(s, p, 'skill'), skill + 2);
  assert.equal(p.skill, skill);
  E.equipGear(s, q.id, 'courtshoes');
  assert.equal(E.gearBonus(s, p).skill, 0);
  assert.equal(E.gearBonus(s, q).skill, 2);
  E.equipGear(s, q.id, 'speedshoes');
  assert.equal(E.gearBonus(s, q).skill, 0);
  assert.equal(E.gearBonus(s, q).energy, 5);
  E.unequipGear(s, q.id, 'feet');
  assert.equal(E.gearBonus(s, q).energy, 0);
  assert.equal(s.gear.owned.length, 2);
  assert.throws(() => E.equipGear(s, 999, 'courtshoes'));
  assert.throws(() => E.equipGear(s, p.id, 'headband'));
});
test('gear buffs apply to actual shots and model preview, capped at 100', () => {
  const s = game(),
    p = s.players.find(p => p.minutes > 0);
  const before = E.modelSnapshot(s);
  E.buyGear(s, 'courtshoes');
  E.buyGear(s, 'headband');
  E.equipGear(s, p.id, 'courtshoes');
  E.equipGear(s, p.id, 'headband');
  assert.ok(E.modelSnapshot(s).skill > before.skill);
  assert.equal(E.effectiveStat(s, { ...p, skill: 99 }, 'skill'), 100);
  E.startMatch(s);
  assert.throws(() => E.equipGear(s, p.id, 'courtshoes'), /Finish/);
  assert.throws(() => E.buyGear(s, 'speedshoes'), /Finish/);
  assert.throws(() => E.unequipGear(s, p.id, 'feet'), /Finish/);
  for (let i = 0; i < 20; i++) {
    const e = E.possession(s);
    if (!s.match) break;
    const play = s.match.events.at(-1).plays[0],
      shooter = s.players.find(q => q.id === play.id);
    assert.ok(
      Math.abs(
        play.impacts.skill -
          (E.effectiveStat(s, shooter, 'skill') - (E.opponent(s).rating + (s.match.mods?.oppRating || 0))) *
            0.55,
      ) < 1e-8,
    );
  }
});
test('gear round trips in saves, legacy saves work, and hostile gear is rejected', () => {
  const s = game();
  assert.ok(E.validSave(s));
  E.buyGear(s, 'courtshoes');
  E.equipGear(s, s.players[0].id, 'courtshoes');
  assert.ok(E.validSave(JSON.parse(E.exportJson(s))));
  for (const gear of [
    null,
    [],
    { owned: ['fake'], equipped: {} },
    { owned: ['courtshoes', 'courtshoes'], equipped: {} },
    { owned: [], equipped: { 0: { feet: 'courtshoes' } } },
    { owned: ['courtshoes'], equipped: { 999: { feet: 'courtshoes' } } },
    { owned: ['courtshoes'], equipped: { 0: { head: 'courtshoes' } } },
    { owned: ['courtshoes'], equipped: { 0: { feet: 'courtshoes' }, 1: { feet: 'courtshoes' } } },
  ])
    assert.equal(E.validSave({ ...s, gear }), false);
  E.release(s, s.players[0].id);
  assert.ok(E.validSave(s));
  assert.equal(E.gearOwner(s, 'courtshoes'), undefined);
});
test('strength colors have explicit stable boundaries', () => {
  assert.equal(strengthLevel(69.9), 'low');
  assert.equal(strengthLevel(70), 'medium');
  assert.equal(strengthLevel(79.9), 'medium');
  assert.equal(strengthLevel(80), 'high');
});
test('the gear page: Buy and Equip are card actions (secondary), so the page keeps one primary button', async () => {
  const { gearBody } = await import('../src/gearView.js'),
    html = gearBody(game(), 0);
  assert.match(html, /data-action="gear-buy"/);
  for (const m of html.matchAll(/<button class="([^"]*)" data-action="gear-(?:buy|equip)"/g))
    assert.match(m[1], /^secondary\b/, m[1]);
});
test('buying for a player with that slot empty puts the item on them (one step, P2-8)', () => {
  const s = game(),
    p = s.players[0];
  E.buyGear(s, 'courtshoes', p.id);
  assert.equal(s.gear.equipped[p.id]?.feet, 'courtshoes');
  assert.equal(E.gearOwner(s, 'courtshoes'), String(p.id));
  assert.equal(s.log[0].k, 'gearEquip', 'the newest log line (the toast) says who wears it');
});
test('buying never takes a filled slot off the player, and buying without a player only stocks the inventory', () => {
  const s = game(),
    p = s.players[0];
  E.buyGear(s, 'courtshoes', p.id);
  E.buyGear(s, 'speedshoes', p.id);
  assert.equal(s.gear.equipped[p.id].feet, 'courtshoes', 'the shoes they already wear stay on');
  assert.ok(s.gear.owned.includes('speedshoes'));
  assert.equal(E.gearOwner(s, 'speedshoes'), undefined);
  E.buyGear(s, 'headband');
  assert.equal(E.gearOwner(s, 'headband'), undefined);
  assert.equal(s.log[0].k, 'gearBuy');
  const before = JSON.stringify(s);
  assert.throws(
    () => E.buyGear(s, 'focusband', 999),
    /player/i,
    'an unknown player is refused before paying',
  );
  assert.equal(JSON.stringify(s), before);
});
test('the gear page says a purchase will be equipped when the shown player has that slot free', async () => {
  const { gearBody } = await import('../src/gearView.js'),
    { t } = await import('../src/i18n/index.js'),
    s = game(),
    p = s.players[0],
    card = (html, key) =>
      html.match(new RegExp(`<article class="gear-card[^"]*" data-key="${key}".*?</article>`))[0];
  // the plate stays short ("Buy" and its cost, one line on a phone); the equip note is a line of its own over it
  const note = (html, key) =>
    card(html, key).match(/<small class="gear-note gear-equips">[^<]*<\/small>/)?.[0];
  assert.match(
    card(gearBody(s, p.id), 'courtshoes'),
    new RegExp(`<span class="sf-buy-w">${t('office.buy')}</span>`),
  );
  assert.equal(
    note(gearBody(s, p.id), 'courtshoes'),
    `<small class="gear-note gear-equips">${t('gear.equipsOn', { name: p.name })}</small>`,
  );
  E.buyGear(s, 'courtshoes', p.id);
  assert.match(card(gearBody(s, p.id), 'speedshoes'), /data-action="gear-buy" data-key="speedshoes"/);
  assert.equal(note(gearBody(s, p.id), 'speedshoes'), undefined, 'feet already taken: no equip note');
  assert.ok(!gearBody(s, s.players[1].id).includes('gear.'), 'no raw keys');
});
test('gearStats is what a game would use: the stats as they are, or with an item worn, and the save is never changed', () => {
  const s = game(),
    p = s.players[0];
  p.skill = 64;
  p.energy = 98;
  p.morale = 72;
  const frozen = JSON.stringify(s);
  assert.deepEqual(E.gearStats(s, p), { skill: 64, energy: 98, morale: 72 }, 'nothing worn: the base stats');
  assert.deepEqual(E.gearStats(s, p, 'courtshoes'), { skill: 66, energy: 98, morale: 72 });
  assert.deepEqual(E.gearStats(s, p, 'speedshoes').energy, 100, 'capped at 100, as effectiveStat is');
  assert.deepEqual(E.gearStats(s, p, 'focusband'), { skill: 65, energy: 98, morale: 75 });
  assert.deepEqual(E.gearStats(s, p, 'no-such-item'), E.gearStats(s, p), 'an unknown item changes nothing');
  assert.equal(JSON.stringify(s), frozen, 'asking never touches the save');
  // every item, on a player who already wears something in each slot: the answer is what equipping then gives
  E.buyGear(s, 'courtshoes', p.id);
  E.buyGear(s, 'compression', p.id);
  s.tokens = 5000;
  for (const item of E.GEAR) {
    const said = E.gearStats(s, p, item.key),
      real = structuredClone(s),
      q = real.players[0];
    if (!real.gear.owned.includes(item.key)) E.buyGear(real, item.key);
    E.equipGear(real, q.id, item.key);
    assert.deepEqual(said, E.gearStats(real, q), item.key);
    for (const k of E.GEAR_STATS) assert.equal(said[k], E.effectiveStat(real, q, k), `${item.key} ${k}`);
  }
  // replacing the shoes that gave skill loses that skill
  assert.equal(E.gearStats(s, p, 'speedshoes').skill, 64);
  assert.equal(E.gearStats(s, p).skill, 66);
});
