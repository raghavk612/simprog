import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { LANGUAGES, setLanguage, t } from '../src/i18n/index.js';
import { coachCards, perkCards, coachCardHtml, perkCardHtml, staffHtml } from '../src/ui/views/staff.js';
import { coachBust, nutritionArt } from '../src/ui/views/staffArt.js';

// The Staff page's cards (src/ui/views/staff.js): what each card says about itself from the save, and its markup.
const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const season = (patch = {}) => Object.assign(E.createGame(data, 'Taylor', 'standard', 7), patch);
const count = (text, part) => text.split(part).length - 1;
const byKey = list => Object.fromEntries(list.map(c => [c.key, c]));
// A plate as a person meets it: the text a sighted person reads on it (nothing hidden from sight or from everyone) and
// its accessible name (its own text without what is aria-hidden; no aria-label may replace it).
const dropAll = (markup, opening) => {
  let out = markup;
  for (let at = out.search(opening); at >= 0; at = out.search(opening)) {
    const tag = /^<(\w+)/.exec(out.slice(at))[1],
      end = out.indexOf(`</${tag}>`, at);
    out = out.slice(0, at) + out.slice(end + tag.length + 3);
  }
  return out;
};
const words = markup =>
  markup
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
function plateOf(card) {
  const m = /<button class="secondary sf-buy"([^>]*)>(.*?)<\/button>/s.exec(card);
  if (!m) return null;
  const heard = dropAll(m[2], /<\w+[^>]*aria-hidden="true"/);
  return {
    attrs: m[1],
    name: words(heard),
    seen: words(dropAll(heard, /<\w+[^>]*class="sr-only"/)),
  };
}

test('with tokens and an empty slot every coach and upgrade can be bought', () => {
  // Arrange
  const s = season({ tokens: 5000 });
  // Act
  const coaches = coachCards(s),
    perks = perkCards(s);
  // Assert
  assert.deepEqual(
    coaches.map(c => c.key),
    E.staff.map(a => a.key),
  );
  assert.deepEqual(
    perks.map(c => c.key),
    E.UPGRADES.map(u => u.key),
  );
  for (const c of [...coaches, ...perks]) {
    assert.equal(c.state, 'open', c.key);
    assert.equal(c.reason, '', c.key);
  }
  assert.deepEqual(
    coaches.map(c => c.cost),
    E.staff.map(a => a.cost),
  );
});
test('a card the tokens do not cover is short, and says how many are missing and how many there are', () => {
  const s = season({ tokens: 100 });
  for (const c of [...coachCards(s), ...perkCards(s)]) {
    assert.equal(c.state, 'short', c.key);
    assert.equal(c.reason, t('shop.needTokens', { n: c.cost - 100, have: 100 }), c.key);
    assert.equal(c.needTokens, true, c.key);
  }
});
test('a hired coach is owned and the other two are taken: the slot is full, whatever the tokens', () => {
  const s = season({ tokens: 5000 });
  E.hire(s, 'recovery');
  const c = byKey(coachCards(s));
  assert.equal(c.recovery.state, 'owned');
  assert.equal(c.recovery.reason, '');
  for (const k of ['development', 'culture']) {
    assert.equal(c[k].state, 'taken');
    assert.equal(c[k].reason, t('office.slotTaken'));
    assert.equal(c[k].more, t('office.slotFull'), 'the whole sentence, for a screen reader');
    assert.equal(c[k].needTokens, false);
  }
});
test('a bought upgrade is owned and the rest keep their own state', () => {
  const s = season({ tokens: 300 });
  E.buyUpgrade(s, 'film'); // 250, which leaves 50
  const p = byKey(perkCards(s));
  assert.equal(p.film.state, 'owned');
  assert.equal(p.film.reason, '');
  for (const k of ['facility', 'nutrition', 'tutor']) assert.equal(p[k].state, 'short', k);
});
test('what stops the whole Shop comes first: every plate is blocked with that reason, the hired coach’s Dismiss too', () => {
  const s = season({ tokens: 100 });
  E.hire(Object.assign(s, { tokens: 5000 }), 'culture');
  s.tokens = 0;
  const why = t('office.gameActive');
  const coaches = byKey(coachCards(s, why)),
    perks = perkCards(s, why);
  assert.equal(coaches.culture.state, 'owned');
  assert.equal(coaches.culture.reason, why, 'Dismiss says why it cannot be pressed');
  assert.equal(coaches.development.state, 'blocked');
  assert.equal(coaches.development.reason, why);
  for (const p of perks) assert.deepEqual([p.state, p.reason, p.needTokens], ['blocked', why, false], p.key);
});

test('a card that can be bought has one enabled secondary plate with the cost, named by its own text', () => {
  const s = season({ tokens: 5000 });
  const coach = coachCardHtml(byKey(coachCards(s)).development),
    perk = perkCardHtml(byKey(perkCards(s)).facility);
  assert.match(
    coach,
    /<article class="sf-card sf-coach is-open" data-key="development" data-tone="shooting">/,
  );
  assert.match(coach, /<button class="secondary sf-buy" data-action="hire" data-key="development">/);
  assert.deepEqual(
    [plateOf(coach).seen, plateOf(coach).name],
    ['Hire 300', 'Hire 300 tokens, Development specialist'],
  );
  assert.match(perk, /<article class="sf-card sf-perk is-open" data-key="facility" data-tone="defense">/);
  assert.match(perk, /<button class="secondary sf-buy" data-action="upgrade" data-key="facility">/);
  assert.deepEqual(
    [plateOf(perk).seen, plateOf(perk).name],
    ['Buy 450', 'Buy 450 tokens, Training facility'],
  );
  for (const card of [coach, perk]) {
    assert.equal(count(card, '<button'), 1);
    assert.doesNotMatch(card, /disabled|sf-why|class="[^"]*primary/);
    assert.match(
      card,
      /<span class="sf-price"><i class="sf-coin" aria-hidden="true"><\/i>\d+<span class="sr-only">/,
    );
  }
});
test('Label in Name: in every language a plate has no aria-label, and its name starts with the word and the cost it shows', async () => {
  try {
    for (const { code } of LANGUAGES) {
      await setLanguage(code, { persist: false });
      for (const tokens of [5000, 0]) {
        const s = season({ tokens });
        const cards = [
          ...coachCards(s).map(c => [c, coachCardHtml(c), t('office.hire')]),
          ...perkCards(s).map(c => [c, perkCardHtml(c), t('office.buy')]),
        ];
        assert.equal(cards.length, E.staff.length + E.UPGRADES.length);
        for (const [c, card, word] of cards) {
          const plate = plateOf(card),
            at = `${code} ${c.key} (${tokens} tokens)`;
          assert.ok(plate, at);
          assert.doesNotMatch(plate.attrs, /aria-label/, at);
          assert.equal(plate.seen, `${word} ${c.cost}`, at);
          assert.ok(plate.name.startsWith(plate.seen), `${at}: "${plate.name}" starts with "${plate.seen}"`);
          assert.ok(plate.name.includes(c.name), `${at}: "${plate.name}" says what is bought`);
          assert.ok(plate.name.includes(t('chip.tokens')), `${at}: "${plate.name}" says the cost is tokens`);
        }
      }
    }
  } finally {
    await setLanguage('en', { persist: false });
  }
});
test('a plate that cannot be pressed is disabled and described by the reason next to it', () => {
  const s = season({ tokens: 100 });
  for (const card of [
    coachCardHtml(byKey(coachCards(s)).development),
    perkCardHtml(byKey(perkCards(s)).film),
  ]) {
    const id = /disabled aria-describedby="([\w-]+)"/.exec(card)?.[1];
    assert.ok(id, 'the plate is disabled and points at its reason');
    assert.match(
      card,
      new RegExp(`<small class="sf-why need-tokens" id="${id}">Need \\d+ more tokens · you have 100</small>`),
    );
    assert.match(card, /class="sf-medal sf-lock"/);
  }
});
test('the hired coach shows the On staff stamp and Dismiss; a coach the slot shuts out says Slot full, with the sentence for a screen reader', () => {
  const s = season({ tokens: 5000 });
  E.hire(s, 'recovery');
  const c = byKey(coachCards(s));
  const hired = coachCardHtml(c.recovery),
    out = coachCardHtml(c.culture);
  assert.match(hired, /class="sf-card sf-coach is-owned"/);
  assert.match(hired, /<p class="sf-stamp">.*<span>On staff<\/span><\/p>/);
  assert.match(
    hired,
    /<button class="secondary small sf-dismiss" data-action="dismiss">Dismiss assistant<\/button>/,
  );
  assert.doesNotMatch(hired, /data-action="hire"/);
  assert.match(out, /class="sf-card sf-coach is-taken"/);
  assert.match(
    out,
    /data-action="hire" data-key="culture"[^>]* disabled aria-describedby="sf-why-hire-culture"/,
  );
  assert.match(
    out,
    /<small class="sf-why" id="sf-why-hire-culture">Slot full<span class="sr-only">\. Dismiss your assistant to hire another<\/span><\/small>/,
  );
});
test('an owned upgrade has the Owned stamp and no button', () => {
  const s = season({ tokens: 5000 });
  E.buyUpgrade(s, 'tutor');
  const card = perkCardHtml(byKey(perkCards(s)).tutor);
  assert.match(card, /class="sf-card sf-perk is-owned"/);
  assert.match(card, /<p class="sf-stamp">.*<span>Owned<\/span><\/p>/);
  assert.match(card, /class="sf-medal sf-check"/);
  assert.equal(count(card, '<button'), 0);
});
test('the page keeps the actions, the lessons’ spot and one id an element; its meters count the slot and the upgrades owned', () => {
  const s = season({ tokens: 5000 });
  E.hire(s, 'development');
  E.buyUpgrade(s, 'film');
  E.buyUpgrade(s, 'tutor');
  const page = staffHtml(s);
  assert.equal(
    count(page, 'class="office-section'),
    2,
    'the ring of the Shop lesson points at .office-section',
  );
  assert.equal(count(page, 'data-action="hire"'), 2);
  assert.equal(count(page, 'data-action="dismiss"'), 1);
  assert.equal(count(page, 'data-action="upgrade"'), 2);
  assert.doesNotMatch(
    page,
    /class="[^"]*\bprimary\b/,
    'Hire and Buy are secondary: the purple is the way forward',
  );
  const ids = [...page.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'no id twice');
  for (const m of page.matchAll(/aria-describedby="([^"]+)"/g)) assert.ok(ids.includes(m[1]), m[1]);
  assert.match(page, /<b>1 \/ 1<\/b> <span>On staff<\/span>/);
  assert.match(page, /<b>2 \/ 4<\/b> <span>Owned<\/span>/);
  assert.equal(count(page, '<i class="on"></i>'), 3);
  assert.match(page, /<details class="office-budget">/);
});
test('an empty slot reads Ready to hire, and a finished season has no budget line', () => {
  const s = season();
  assert.match(staffHtml(s), /<b>0 \/ 1<\/b> <span>Ready to hire<\/span>/);
  // nobody can be hired while the Shop is blocked, so the empty slot is only its count
  const during = staffHtml(s, { blocked: t('office.gameActive') });
  assert.match(during, /<b>0 \/ 1<\/b><\/p>/);
  assert.doesNotMatch(during, /Ready to hire/);
  // a filled slot still says so
  const hired = season({ tokens: 5000 });
  E.hire(hired, 'culture');
  assert.match(
    staffHtml(hired, { blocked: t('office.gameActive') }),
    /<b>1 \/ 1<\/b> <span>On staff<\/span>/,
  );
  assert.doesNotMatch(
    staffHtml({ ...s, finished: true }, { blocked: t('office.seasonDone') }),
    /office-budget/,
  );
});
test('a card says a thing once: the line under the figure says when, never the figure again', async () => {
  try {
    for (const { code } of LANGUAGES) {
      await setLanguage(code, { persist: false });
      const s = season({ tokens: 5000 });
      for (const c of [...coachCards(s), ...perkCards(s)]) {
        assert.ok(c.line && !/^(staff|upg)\./.test(c.line), `${code} ${c.key} has a line`);
        assert.ok(!c.line.includes(c.big), `${code} ${c.key}: "${c.line}" repeats "${c.big}"`);
        assert.doesNotMatch(c.line, /\{\{/, `${code} ${c.key}: every placeholder is filled`);
      }
      assert.ok(
        byKey(perkCards(s)).film.line.includes(String(E.FILM_COST)),
        `${code}: film says what scouting cost`,
      );
    }
  } finally {
    await setLanguage('en', { persist: false });
  }
});
test('text from the data is escaped', () => {
  const card = coachCardHtml({
    ...byKey(coachCards(season({ tokens: 5000 }))).culture,
    name: '<b>x</b>',
    line: 'a&b',
  });
  assert.doesNotMatch(card, /<b>x<\/b>/);
  assert.match(card, /&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(card, /a&amp;b/);
});
test('the art is decoration: hidden from screen readers, never focusable, and without words', () => {
  const s = season({ tokens: 5000 });
  const page = staffHtml(s);
  assert.equal(count(page, '<div class="sf-art" aria-hidden="true">'), E.staff.length + E.UPGRADES.length);
  for (const a of E.staff) {
    const bust = coachBust(a.key);
    assert.match(bust, /^<svg class="sf-bust"[^>]*aria-hidden="true" focusable="false">/, a.key);
    assert.doesNotMatch(bust, /<text|\sid="/, a.key);
  }
  assert.equal(coachBust('nobody'), '');
  const scene = nutritionArt();
  assert.match(
    scene,
    /^<span class="ka-art ka-art-staff" aria-hidden="true"><svg class="ka" focusable="false"/,
  );
  assert.doesNotMatch(scene, /<text/);
  const ids = [...scene.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.ok(ids.length && new Set(ids).size === ids.length, 'the scene has ids, none twice');
  for (const m of scene.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(m[1]), m[1]);
  // every coach and upgrade has art: a drawing, or the scene of its own
  assert.equal(count(page, 'class="ka-art '), E.staff.length + E.UPGRADES.length);
  assert.equal(count(page, 'class="sf-bust"'), E.staff.length);
});
test('every language has each card’s figure and unit, and the plates’ words', async () => {
  try {
    for (const { code } of LANGUAGES) {
      await setLanguage(code, { persist: false });
      const s = season({ tokens: 5000 });
      for (const c of [...coachCards(s), ...perkCards(s)]) {
        assert.ok(c.big && !c.big.includes('.'), `${code} ${c.key} big: ${c.big}`);
        assert.ok(
          c.unit && !c.unit.startsWith('staff.') && !c.unit.startsWith('upg.'),
          `${code} ${c.key} unit`,
        );
      }
      for (const k of ['office.hire', 'office.buy', 'office.onStaff', 'office.slotTaken'])
        assert.notEqual(t(k), k, `${code} ${k}`);
    }
  } finally {
    await setLanguage('en', { persist: false });
  }
});
