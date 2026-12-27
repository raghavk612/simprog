// The Shop, the Journal and Real Kangs data in a soccer save, where the shared words or pictures are basketball's: the
// Gear shop's pieces, what a purchase says, the Staff cards' pictures and room, and a roster nobody has published.
import { gearNameKey } from '../src/sports/screens.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
import { t } from '../src/i18n/index.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { logText } from '../src/narrative.js';
import { gearBody, gearPreview } from '../src/gearView.js';
import { GEAR, gearItem } from '../src/gear.js';
import { trailRows } from '../src/ui/seasonModel.js';
import { trailHtml } from '../src/ui/views/journal.js';
import { staffHtml } from '../src/ui/views/staff.js';
import { boardHtml } from '../src/ui/views/prepBoard.js';
import { scoutEdge } from '../src/sports/season.js';
import { lazySaves } from './fixtures/lazySaves.mjs';

const soccer = lazySaves('soccer'),
  football = lazySaves('football'),
  hoops = lazySaves('basketball'),
  entry = sportById('soccer');
const OWN = ['courtshoes', 'speedshoes', 'shootingsleeve'];

test('the Gear shop sells soccer’s cleats and gloves, drawn as they are, and no basketball shoe', () => {
  const s = structuredClone(soccer.mid),
    page = gearBody(s, s.players[0].id);
  assert.deepEqual(entry.gear, OWN);
  for (const key of OWN) {
    assert.ok(page.includes(`<h3>${t(`soccer.gear.${key}`)}</h3>`), key);
    assert.ok(!page.includes(t(`gear.items.${key}`)), `${key} keeps no basketball name`);
    assert.ok(!page.includes(`${key}.webp`), `${key} keeps no basketball picture`);
  }
  for (const { key } of GEAR.filter(g => !OWN.includes(g.key))) {
    assert.ok(page.includes(`<h3>${t(`gear.items.${key}`)}</h3>`), key);
    assert.ok(page.includes(`${key}.webp`), key);
  }
  const { slots } = gearPreview(s, s.players[0], gearItem('courtshoes'));
  assert.equal(slots['ghostName-feet'], t('soccer.gear.courtshoes'));
  assert.match(slots['ghost-feet'], /^url\('data:image\/svg\+xml,[^']+'\)$/, 'a quote would end the address');
});

test('what a purchase says, now and in the Journal, is the piece’s soccer name', () => {
  const s = structuredClone(soccer.mid);
  s.tokens = 5000;
  E.buyGear(s, 'speedshoes', s.players[0].id);
  const bought = s.log.find(l => l.k === 'gearBuy');
  assert.match(logText(bought, s), /Lightweight cleats/);
  assert.doesNotMatch(trailHtml(trailRows(s), s), /Fastbreak/);
  assert.match(trailHtml(trailRows(s), s), /Lightweight cleats/);
});

test('the Staff cards show soccer’s sessions, never a hoop or a court; basketball’s cards are the shared ones', () => {
  // football's have no basketball either: tests/football.screens.art.test.js
  const pictures = s => (staffHtml(s).match(/class="ka-art[^"]*"/g) ?? []).map(c => c.slice(7, -1)),
    own = pictures(soccer.mid);
  assert.equal(own.length, 7, 'three coaches and four upgrades');
  assert.equal(own.filter(c => c === 'ka-art sa-art').length, 4, own.join(' | '));
  assert.ok(!/ka-key-sessions-(shooting|defense|film|study)/.test(staffHtml(soccer.mid)));
  assert.equal(entry.art.office, false, 'the office looks out on a basketball court');
  assert.ok(!pictures(hoops.mid).includes('ka-art sa-art'));
  for (const key of ['shooting', 'defense', 'film', 'study'])
    assert.ok(staffHtml(hoops.mid).includes(`ka-key-sessions-${key}`), key);
  assert.notEqual(sportById('basketball').art?.office, false);
});

test('basketball’s gear is as it was; football’s has the same pictures and the shared names of a sport played outdoors', () => {
  for (const s of [hoops.mid, football.mid]) {
    const page = gearBody(s, s.players[0].id);
    for (const { key } of GEAR) {
      assert.ok(page.includes(`<h3>${t(gearNameKey(s, key))}</h3>`), key);
      assert.ok(page.includes(`${key}.webp`), key);
    }
  }
});

test('Prep says what film does in soccer, which has no styles to learn, and its sessions are no drills', () => {
  const line = s => {
    const c = structuredClone(s);
    Object.assign(c, { press: { week: c.week, questions: [], done: true }, scouted: false });
    return boardHtml(c, [null, null, null], { opp: 'Hazen' }).replace(/<[^>]+>/g, ' ');
  };
  assert.match(
    line(soccer.mid),
    new RegExp(`Takes ${scoutEdge(soccer.mid)} off Hazen’s strength in the next match\\.`),
  );
  assert.match(line(football.mid), /Learn how Hazen plays\./);
  assert.match(line(hoops.pre), /Learn how Hazen plays\./);
  const film = { k: 'scout', week: 1, text: 'as stored' };
  assert.equal(
    logText({ ...film, p: { opp: 'Hazen' } }, soccer.mid),
    'Film study on Hazen: their strength is lower in the next match.',
  );
  assert.doesNotMatch(logText(film, soccer.mid), /\{\{/, 'an older save’s line, which names nobody');
  for (const s of [football.mid, hoops.mid, null]) assert.match(logText(film, s), /preferred style/);
  assert.equal(t(entry.practice.next), 'Next session');
});
