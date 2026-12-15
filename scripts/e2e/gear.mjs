// Scenarios for the Gear page (src/gearView.js, src/ui/screens/breaks.js, src/ui/css/gear.css): a card under the
// pointer or with the keyboard's focus previews the loadout and changes nothing; buying spends the tokens, stamps the
// card Owned and fills the slot; a piece the tokens do not cover says how many are missing and cannot be bought; an
// empty loadout slot filters the shop to its slot; and the page in its looks (dark in both themes, high contrast, a
// 390 px phone, the longest languages at the largest text). Every number is read against the engine's (E.gearStats,
// E.GEAR), never a literal rule. Screenshots of the looks go to ui-shots/gear/ (git-ignored).
import fs from 'node:fs';
import * as E from '../../src/engine.js';

const OUT = new URL('../../ui-shots/gear/', import.meta.url).pathname;
const LAPTOP = [1280, 800],
  PHONE = [390, 844];
const SAVE_KEY = 'kangs-three-season-v2';
const LARGEST_TEXT = 1.8; // TEXT_SCALE in src/settings.js
const POOR_TOKENS = 100; // under every piece's cost
const DARK_MAX = 0.2; // a dark plate's relative luminance stays under this
const NEAR_PX = 12; // a reason is "next to" its plate within this
const MINUS = '−';

const item = key => E.gearItem(key);
const signed = d => `${d > 0 ? '+' : MINUS}${Math.abs(d)}`;

// ---- Saves ----

// One game in, the first player (whose loadout the page opens on) with room to gain in every stat.
const fresh = saves => {
  const s = structuredClone(saves.mid),
    p = s.players[0];
  Object.assign(p, { skill: 64, energy: 80, morale: 72 });
  return s;
};
// The same, already wearing the Court Pro shoes (skill) and owning the headband unworn.
const shod = saves => {
  const s = fresh(saves);
  E.buyGear(s, 'courtshoes', s.players[0].id);
  E.buyGear(s, 'headband');
  return s;
};
const poor = saves => Object.assign(fresh(saves), { tokens: POOR_TOKENS });

const onGear = (name, save, run, extra = {}) => ({
  name: `gear: ${name}`,
  viewport: LAPTOP,
  save,
  run: async (page, h) => {
    h.check(await h.open('gear'), 'Gear opens');
    await run(page, h);
  },
  ...extra,
});

// ---- In the page ----

// The loadout and the shop as they stand.
function gearNow() {
  const q = (sel, root = document) => root.querySelector(sel),
    all = (sel, root = document) => [...root.querySelectorAll(sel)],
    text = el => (el?.textContent ?? '').trim(),
    layout = q('#app .gear-layout');
  const stat = k => {
    const plate = q(`.gear-stat-plate[data-k="${k}"]`, layout),
      pend = q(`[data-pv-slot="${k}"]`, plate),
      diff = q(`[data-pv-slot="${k}Diff"]`, plate);
    return {
      now: text(q('strong', plate)),
      pend: pend.textContent,
      diff: diff.textContent,
      tone: diff.dataset.pvTone ?? '',
      shown: pend.hasAttribute('data-pv-on'),
      restShown: q('.gear-stat-foot > small', plate).checkVisibility({ visibilityProperty: true }),
      height: Math.round(plate.getBoundingClientRect().height),
    };
  };
  const slot = k => {
    const el = q(`.gear-slot[data-slot="${k}"]`, layout),
      ghost = q('.gear-ghost', el);
    return {
      filled: el.classList.contains('filled'),
      name: text(q('.gear-slot-body h3', el)),
      ghost: ghost.checkVisibility(),
      ghostName: q('.gear-ghost-name', ghost).textContent,
      ghostArt: q('.gear-3d', ghost).style.getPropertyValue('--gear-strip'),
      pick: !!q('.gear-slot-pick', el), // an empty slot is a button
      toggle: q('.gear-slot-pick', el)?.hasAttribute('aria-pressed') ?? false,
    };
  };
  const card = el => {
    const button = q('button[data-action]', el),
      why = q('.sf-why', el);
    return {
      key: el.dataset.key,
      slot: el.dataset.slot,
      state: [...el.classList].find(c => c.startsWith('is-'))?.slice(3) ?? '',
      action: button?.dataset.action ?? '',
      off: button?.getAttribute('aria-disabled') === 'true' || !!button?.disabled,
      price: text(q('.sf-price', el)).replace(/\s+/g, ' '),
      stamp: text(q('.sf-stamp', el)),
      why: text(why),
      described: (button?.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .filter(Boolean)
        .map(id => text(document.getElementById(id)))
        .join(' | '),
    };
  };
  return {
    live: layout.hasAttribute('data-pv-live'),
    stats: Object.fromEntries(['skill', 'energy', 'morale'].map(k => [k, stat(k)])),
    slots: Object.fromEntries(['feet', 'arm', 'head'].map(k => [k, slot(k)])),
    cards: all('.gear-card', layout).map(card),
    wallet: text(q('.gear-wallet > b', layout)),
    filter: q('#gear-filter').value,
    checked: all('.pk-opt[data-pk="gear-filter"][aria-checked="true"]', layout).map(b => b.dataset.key),
    purple: all('#app .primary').filter(b => b.checkVisibility()).length,
    wide: document.documentElement.scrollWidth - innerWidth,
    // what holds the focus: the card it is in, and whether it is the keyboard's (the browser would draw its ring)
    focus: {
      card: document.activeElement?.closest('.gear-card')?.dataset.key ?? '',
      action: document.activeElement?.dataset?.action ?? '',
      keyboard: !!document.activeElement?.matches(':focus-visible'),
    },
    same: window.__gear === layout,
  };
}
const now = page => page.evaluate(gearNow);
const noGhost = state => E.GEAR_SLOTS.every(k => !state.slots[k].ghost);
const cardOf = (state, key) => state.cards.find(c => c.key === key);
// Focus as the keyboard gives it: a key first (so the browser knows the keyboard is in use and draws the ring), then
// the element. Focus that follows a click or a tap is not the keyboard's, and previews nothing.
async function keyboardFocus(page, sel) {
  await page.keyboard.press('Tab');
  await page.focus(sel);
  return page.evaluate(q => document.querySelector(q).matches(':focus-visible'), sel);
}
const savedGame = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), SAVE_KEY);
const rawSave = page => page.evaluate(k => localStorage.getItem(k), SAVE_KEY);
// What the engine says the first player's stats are now and with `key` on, as the page writes them.
function expected(save, key) {
  const p = save.players[0],
    from = E.gearStats(save, p),
    to = E.gearStats(save, p, key);
  return Object.fromEntries(
    E.GEAR_STATS.map(k => [
      k,
      to[k] === from[k] ? { pend: '', diff: '' } : { pend: `→ ${to[k]}`, diff: signed(to[k] - from[k]) },
    ]),
  );
}
// Text that runs out of its own box, in the Gear page: [what, by how many px].
function spills() {
  const out = [];
  // a word too long for its line (the plates' slanted fills reach past their boxes by design, so they are not asked)
  for (const el of document.querySelectorAll(
    '#app .gear-layout :is(h2, h3, .gear-slot-name, .gear-note, .sf-why, .gear-unit, .gear-ghost-name)',
  )) {
    if (!el.checkVisibility()) continue;
    const over = el.scrollWidth - el.clientWidth;
    if (over > 1)
      out.push(`${el.className || el.tagName} "${el.textContent.trim().slice(0, 24)}" +${over}px`);
  }
  // and nothing in a card pokes out of the card
  for (const card of document.querySelectorAll(
    '#app .gear-card, #app .gear-slot, #app .gear-stat-plate, #app .gear-loadout',
  )) {
    const box = card.getBoundingClientRect();
    for (const el of card.querySelectorAll('h3, b, small, button, p, span')) {
      if (!el.checkVisibility() || el.closest('.sr-only')) continue;
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > box.right + 1 || r.left < box.left - 1))
        out.push(`${el.className || el.tagName} leaves its ${card.className.split(' ')[0]}`);
    }
  }
  return [...new Set(out)];
}
// The relative luminance of the colour an element (or its ::after plate) is filled with.
function fillLuminance([sel, pseudo]) {
  const c = getComputedStyle(document.querySelector(sel), pseudo || undefined).backgroundColor,
    [r, g, b] = c
      .match(/[\d.]+/g)
      .slice(0, 3)
      .map(v => {
        const x = v / 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const scenarios = [
  onGear(
    'a card under the pointer or with the focus previews the loadout, and the save is unchanged',
    shod,
    async (page, h) => {
      const save = await savedGame(page),
        before = await rawSave(page);
      await page.evaluate(() => (window.__gear = document.querySelector('#app .gear-layout')));
      await page.mouse.move(5, 5);
      const rest = await now(page);
      h.check(
        !rest.live && E.GEAR_STATS.every(k => rest.stats[k].pend === '' && !rest.stats[k].shown),
        'nothing is pending at rest',
      );
      h.check(
        rest.slots.feet.filled && !rest.slots.feet.ghost && !rest.slots.arm.ghost,
        'and no slot shows a ghost',
      );
      h.check(
        rest.stats.skill.now === String(E.gearStats(save, save.players[0]).skill),
        `the skill plate shows the engine’s figure (${rest.stats.skill.now})`,
      );

      // a piece for an empty slot: what rises, in green, and its ghost in that slot
      const sleeve = expected(save, 'shootingsleeve');
      await page.hover('#app .gear-card[data-key="shootingsleeve"] h3');
      const over = await now(page);
      h.check(
        over.live && over.stats.skill.pend === sleeve.skill.pend && over.stats.skill.shown,
        `the Shooter’s sleeve under the pointer shows ${sleeve.skill.pend} (${JSON.stringify(over.stats.skill.pend)})`,
      );
      h.check(/^→ \d+$/.test(over.stats.skill.pend), 'as an arrow and the new value');
      h.check(
        over.stats.skill.diff === sleeve.skill.diff && over.stats.skill.tone === 'up',
        `with ${sleeve.skill.diff} as a gain (${over.stats.skill.diff}, ${over.stats.skill.tone})`,
      );
      h.check(!over.stats.skill.restShown, 'in the place of “where it comes from”');
      h.check(
        over.stats.energy.pend === '' && over.stats.energy.restShown,
        'a stat it does not change keeps its own line',
      );
      h.check(
        over.slots.arm.ghost && /shootingsleeve/.test(over.slots.arm.ghostArt) && over.slots.arm.ghostName,
        `its ghost stands in the arm slot (${over.slots.arm.ghostName})`,
      );
      h.check(!over.slots.feet.ghost && !over.slots.head.ghost, 'and in no other slot');
      h.check(
        E.GEAR_STATS.every(k => over.stats[k].height === rest.stats[k].height),
        'the plates keep their height, so nothing moves under the pointer',
      );
      h.check(over.same, 'the page is not redrawn');

      // the other shoes would take the skill the worn ones give: lost in red, gained in green
      const shoes = expected(save, 'speedshoes');
      await page.hover('#app .gear-card[data-key="speedshoes"] h3');
      const swap = await now(page);
      h.check(
        swap.stats.skill.diff === shoes.skill.diff &&
          swap.stats.skill.diff.startsWith(MINUS) &&
          swap.stats.skill.tone === 'down',
        `Fastbreak shoes would lose skill: ${shoes.skill.pend} ${shoes.skill.diff} (${swap.stats.skill.pend} ${swap.stats.skill.diff}, ${swap.stats.skill.tone})`,
      );
      h.check(
        swap.stats.energy.diff === shoes.energy.diff && swap.stats.energy.tone === 'up',
        `and gain energy: ${shoes.energy.diff} (${swap.stats.energy.diff})`,
      );
      h.check(
        swap.slots.feet.ghost && !swap.slots.arm.ghost,
        'the ghost moves to the feet, over the shoes he wears',
      );
      const tones = await page.evaluate(() => {
        const c = k => getComputedStyle(document.querySelector(`#app [data-pv-slot="${k}Diff"]`)).color;
        return { loss: c('skill'), gain: c('energy') };
      });
      h.check(tones.loss !== tones.gain, `a loss and a gain differ in colour (${tones.loss}, ${tones.gain})`);

      await page.mouse.move(5, 5);
      const left = await now(page);
      h.check(
        !left.live && left.stats.skill.pend === '' && !left.slots.feet.ghost && left.stats.skill.restShown,
        `leaving clears it (${JSON.stringify(left.stats.skill)})`,
      );

      // the keyboard: the same preview from the card's own button, and its numbers as the button's description
      h.check(
        await keyboardFocus(page, '#app .gear-card[data-key="shootingsleeve"] [data-action="gear-buy"]'),
        'the keyboard’s focus is on the sleeve’s plate',
      );
      const focused = await now(page);
      h.check(
        focused.stats.skill.pend === sleeve.skill.pend && focused.slots.arm.ghost,
        `the keyboard’s focus shows the same (${focused.stats.skill.pend})`,
      );
      const said = cardOf(focused, 'shootingsleeve').described,
        from = String(E.gearStats(save, save.players[0]).skill),
        to = String(E.gearStats(save, save.players[0], 'shootingsleeve').skill);
      h.check(
        said.includes(from) && said.includes(to) && said.includes(save.players[0].name),
        `and a screen reader hears it as the button’s description (“${said}”)`,
      );
      // an owned piece's plate previews too
      await keyboardFocus(page, '#app .gear-card[data-key="headband"] [data-action="gear-equip"]');
      const owned = await now(page),
        band = expected(save, 'headband');
      h.check(
        owned.stats.morale.diff === band.morale.diff && owned.slots.head.ghost && !owned.slots.arm.ghost,
        `the owned headband previews from its Equip plate (${owned.stats.morale.diff})`,
      );
      await keyboardFocus(page, '#app #gear-player');
      const blurred = await now(page);
      h.check(!blurred.live && !blurred.slots.head.ghost, 'and leaving with the focus clears it');
      // the piece he wears previews nothing
      await page.hover('#app .gear-card[data-key="courtshoes"] h3');
      h.check(!(await now(page)).live, 'the shoes he wears preview nothing');
      await page.mouse.move(5, 5);
      h.check((await now(page)).same, 'the page was never redrawn');
      h.check((await rawSave(page)) === before, 'the save is byte for byte what it was');
    },
  ),
  onGear(
    'buying spends the tokens, stamps the card Owned and puts the piece in its slot',
    fresh,
    async (page, h) => {
      const save = await savedGame(page),
        shoes = item('courtshoes'),
        was = await now(page);
      h.check(was.purple === 1, `the screen has one purple button (${was.purple})`);
      h.check(
        was.wallet.replace(/\D/g, '') === String(save.tokens),
        `the wallet beside the heading shows the tokens (${was.wallet})`,
      );
      const card = cardOf(was, 'courtshoes');
      h.check(
        card.state === 'open' && card.action === 'gear-buy' && !card.off,
        `Court Pro shoes can be bought (${JSON.stringify(card)})`,
      );
      h.check(
        card.price.replace(/\D/g, '') === String(shoes.cost),
        `for the engine’s price on the plate’s tab (${card.price})`,
      );
      await page.click('#app .gear-card[data-key="courtshoes"] [data-action="gear-buy"]');
      await page.waitForSelector('#app .gear-card[data-key="courtshoes"].is-worn');
      const after = await now(page),
        saved = await savedGame(page),
        bought = cardOf(after, 'courtshoes');
      h.check(
        saved.tokens === save.tokens - shoes.cost,
        `the save has ${shoes.cost} fewer tokens (${saved.tokens})`,
      );
      h.check(
        after.wallet.replace(/\D/g, '') === String(save.tokens - shoes.cost),
        `the wallet says so (${after.wallet})`,
      );
      const bar = await page.evaluate(() => document.querySelector('.gbar .gb-tokens')?.textContent ?? '');
      h.check(
        bar.replace(/\D/g, '').includes(String(save.tokens - shoes.cost)),
        `and so does the bar (${bar.trim()})`,
      );
      h.check(saved.gear.owned.includes('courtshoes'), 'the save owns the shoes');
      h.check(
        bought.stamp.length > 0 && bought.action === '' && bought.price === '',
        `the card carries the Owned stamp and no price (“${bought.stamp}”)`,
      );
      const gold = await page.evaluate(() => {
        const stamp = document.querySelector('#app .gear-card[data-key="courtshoes"] .sf-stamp'),
          probe = document.createElement('i');
        probe.style.color = 'var(--tier-gold)';
        stamp.append(probe);
        const want = getComputedStyle(probe).color;
        probe.remove();
        return { got: getComputedStyle(stamp, '::before').backgroundColor, want };
      });
      h.check(gold.got === gold.want, `the stamp is gold (${gold.got})`);
      h.check(
        after.slots.feet.filled && after.slots.feet.name.length > 0,
        `the shoes stand in the feet slot (${after.slots.feet.name})`,
      );
      h.check(
        after.stats.skill.now === String(E.gearStats(saved, saved.players[0]).skill),
        `and the skill plate is the engine’s figure with them on (${after.stats.skill.now})`,
      );
      h.check(after.purple === 1, 'still one purple button');
      // A pointer bought it. The plate it pressed is gone, so the page moves the focus to the next Buy plate; that
      // focus is not the keyboard's, and nobody asked for a preview: none shows, at once or after the pointer leaves.
      h.check(
        after.focus.action === 'gear-buy' && after.focus.card !== 'courtshoes' && !after.focus.keyboard,
        `the focus moved on to the next Buy plate, without the keyboard’s ring (${JSON.stringify(after.focus)})`,
      );
      h.check(
        !after.live && E.GEAR_STATS.every(k => after.stats[k].pend === '') && noGhost(after),
        `no preview follows a pointer’s purchase (${JSON.stringify(after.stats.skill)})`,
      );
      await page.mouse.move(5, 5);
      const away = await now(page);
      h.check(!away.live && noGhost(away), 'and none is left behind once the pointer leaves');
    },
  ),
  onGear(
    'bought with Enter, the focus lands on the next Buy plate and previews it, as the keyboard’s focus does; leaving clears it',
    fresh,
    async (page, h) => {
      const save = await savedGame(page),
        buy = '#app .gear-card[data-key="courtshoes"] [data-action="gear-buy"]';
      await page.mouse.move(5, 5);
      h.check(await keyboardFocus(page, buy), 'the keyboard’s focus is on the shoes’ plate');
      await page.keyboard.press('Enter');
      await page.waitForSelector('#app .gear-card[data-key="courtshoes"].is-worn');
      const after = await now(page),
        saved = await savedGame(page);
      h.check(
        saved.tokens === save.tokens - item('courtshoes').cost && saved.gear.owned.includes('courtshoes'),
        `Enter bought the shoes (${saved.tokens} tokens)`,
      );
      h.check(
        after.focus.action === 'gear-buy' && after.focus.card && after.focus.card !== 'courtshoes',
        `the focus is on the next Buy plate (${after.focus.card})`,
      );
      h.check(after.focus.keyboard, 'and it is the keyboard’s focus, ring and all');
      // that plate's preview shows, with the engine's numbers on the save as it is now
      const next = item(after.focus.card),
        want = expected(saved, next.key);
      h.check(
        after.live && after.slots[next.slot].ghost,
        `so its preview shows, as for any plate the keyboard is on (${next.key} in the ${next.slot} slot)`,
      );
      h.check(
        E.GEAR_STATS.every(k => after.stats[k].pend === want[k].pend && after.stats[k].diff === want[k].diff),
        `with the engine’s figures after the purchase (${JSON.stringify(want)})`,
      );
      h.check(
        E.GEAR_SLOTS.filter(k => after.slots[k].ghost).join() === next.slot,
        'one ghost, in that piece’s slot',
      );
      await keyboardFocus(page, '#app #gear-player');
      const left = await now(page);
      h.check(!left.live && noGhost(left), 'moving the focus on clears it: nothing lingers');
    },
  ),
  onGear(
    'a finger’s purchase buys and previews nothing',
    fresh,
    async (page, h) => {
      const save = await savedGame(page);
      await page.tap('#app .gear-card[data-key="courtshoes"] [data-action="gear-buy"]');
      await page.waitForSelector('#app .gear-card[data-key="courtshoes"].is-worn');
      const after = await now(page),
        saved = await savedGame(page);
      h.check(
        saved.tokens === save.tokens - item('courtshoes').cost,
        `the tap bought the shoes (${saved.tokens} tokens)`,
      );
      h.check(
        after.slots.feet.filled && cardOf(after, 'courtshoes').stamp.length > 0,
        'they are owned and worn',
      );
      h.check(
        !after.focus.keyboard,
        `wherever the focus went, it is not the keyboard’s (${JSON.stringify(after.focus)})`,
      );
      h.check(
        !after.live && E.GEAR_STATS.every(k => after.stats[k].pend === '') && noGhost(after),
        'no preview shows after a tap’s purchase',
      );
      // and a second tap, on another card, still previews nothing
      await page.tap('#app .gear-card[data-key="headband"] h3');
      const tapped = await now(page);
      h.check(!tapped.live && noGhost(tapped), 'nor after a tap on another card');
    },
    { viewport: PHONE, touch: true },
  ),
  onGear(
    'a piece the tokens do not cover says “Need N more”, cannot be bought, and still previews from the keyboard',
    poor,
    async (page, h) => {
      const save = await savedGame(page),
        before = await rawSave(page),
        state = await now(page);
      for (const g of E.GEAR) {
        const card = cardOf(state, g.key),
          need = String(g.cost - POOR_TOKENS);
        h.check(
          card.state === 'short' && card.off && card.why.includes(need),
          `${g.key}: needs ${need} more (“${card.why}”)`,
        );
        h.check(
          card.described.includes(need) && card.described.includes(String(POOR_TOKENS)),
          `${g.key}: the plate is described by its reason, with the tokens there are (“${card.described}”)`,
        );
      }
      const near = await page.evaluate(() => {
        const card = document.querySelector('#app .gear-card[data-key="courtshoes"]'),
          b = card.querySelector('.sf-buy').getBoundingClientRect(),
          w = card.querySelector('.sf-why').getBoundingClientRect();
        return Math.round(Math.max(w.left - b.right, w.top - b.bottom, 0));
      });
      h.check(near <= NEAR_PX, `the reason is next to its plate (${near}px away)`);
      const tab = await page.evaluate(() => {
        const fill = sel => getComputedStyle(document.querySelector(sel)).color;
        return {
          dim: fill('#app .gear-card[data-key="courtshoes"] .sf-price'),
          probe: (() => {
            const i = document.createElement('i');
            i.style.color = 'var(--tier-gold)';
            document.querySelector('#app').append(i);
            const c = getComputedStyle(i).color;
            i.remove();
            return c;
          })(),
        };
      });
      h.check(
        tab.dim !== tab.probe,
        `the price tab is dimmed from the gold (${tab.dim} against ${tab.probe})`,
      );
      // pressing it does nothing
      const buy = '#app .gear-card[data-key="courtshoes"] [data-action="gear-buy"]';
      // (Playwright will not click what says it is disabled, so the click is forced: a person's pointer is not asked)
      await page.click(buy, { force: true });
      await page.mouse.move(5, 5);
      const clicked = await now(page);
      h.check(
        clicked.focus.card === 'courtshoes' && !clicked.focus.keyboard && !clicked.live,
        `the click leaves its focus on the plate, and with the pointer gone that focus previews nothing (${JSON.stringify(clicked.focus)})`,
      );
      await keyboardFocus(page, buy);
      await page.keyboard.press('Enter');
      await page.evaluate(
        () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))),
      );
      h.check((await rawSave(page)) === before, 'pressing it buys nothing: the save is what it was');
      h.check(cardOf(await now(page), 'courtshoes').state === 'short', 'and the card is as it was');
      // but the keyboard reaches it, and its focus previews the piece
      await keyboardFocus(page, '#app #gear-player');
      const focused = await keyboardFocus(page, buy);
      const shown = await now(page),
        want = `→ ${E.gearStats(save, save.players[0], 'courtshoes').skill}`;
      h.check(
        focused && shown.stats.skill.pend === want && shown.slots.feet.ghost,
        `the keyboard reaches the plate and previews the shoes (${shown.stats.skill.pend})`,
      );
    },
  ),
  onGear(
    'an empty loadout slot filters the shop to its slot, by pointer and by keyboard, and the row of plates changes it back',
    shod,
    async (page, h) => {
      const all = await now(page);
      h.check(all.filter === 'all' && all.cards.length === E.GEAR.length, 'the shop opens on everything');
      h.check(
        !all.slots.feet.pick && all.slots.arm.pick && all.slots.head.pick,
        'the filled slot is no button; the two empty ones are',
      );
      await page.click('#app .gear-slot[data-slot="arm"] .gear-slot-pick');
      await page.waitForFunction(() => document.querySelector('#gear-filter').value === 'arm');
      const arm = await now(page),
        armKeys = E.GEAR.filter(g => g.slot === 'arm').map(g => g.key);
      h.check(
        JSON.stringify(arm.cards.map(c => c.key)) === JSON.stringify(armKeys),
        `only arm gear is listed (${arm.cards.map(c => c.key).join(', ')})`,
      );
      h.check(
        arm.checked.join() === 'arm' && !arm.slots.arm.toggle,
        'the row shows Arm gear chosen; the slot is no toggle, so it claims no pressed state',
      );
      // the keyboard: Enter on the other empty slot
      await keyboardFocus(page, '#app .gear-slot[data-slot="head"] .gear-slot-pick');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelector('#gear-filter').value === 'head');
      const head = await now(page);
      h.check(
        head.cards.every(c => c.slot === 'head') && head.cards.length > 0,
        `Enter on the head slot lists headwear (${head.cards.map(c => c.key).join(', ')})`,
      );
      h.check(
        await page.evaluate(() =>
          document.activeElement?.matches('.gear-slot[data-slot="head"] .gear-slot-pick'),
        ),
        'and the focus stays on the slot',
      );
      // the row of plates: Owned, then everything again
      await page.click('#app .pk-opt[data-pk="gear-filter"][data-key="owned"]');
      await page.waitForFunction(() => document.querySelector('#gear-filter').value === 'owned');
      const owned = await now(page),
        save = await savedGame(page);
      h.check(
        JSON.stringify(owned.cards.map(c => c.key).sort()) === JSON.stringify([...save.gear.owned].sort()),
        `Owned lists what the save owns (${owned.cards.map(c => c.key).join(', ')})`,
      );
      await page.click('#app .pk-opt[data-pk="gear-filter"][data-key="all"]');
      await page.waitForFunction(() => document.querySelector('#gear-filter').value === 'all');
      const back = await now(page);
      h.check(
        back.cards.length === E.GEAR.length && back.checked.join() === 'all',
        'All brings every piece back',
      );
      // the row is a radiogroup: the arrow keys move the choice
      await keyboardFocus(page, '#app .pk-opt[data-pk="gear-filter"][data-key="all"]');
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(() => document.querySelector('#gear-filter').value === 'feet');
      h.check(
        (await now(page)).cards.every(c => c.slot === 'feet'),
        'and the arrow keys move along the row',
      );
    },
  ),
  onGear(
    'each slot has its own colour on the card’s edge, its label and the loadout slot',
    fresh,
    async (page, h) => {
      const colours = await page.evaluate(() => {
        const c = (sel, prop = 'color', pseudo) =>
          getComputedStyle(document.querySelector(`#app ${sel}`), pseudo)[prop];
        return Object.fromEntries(
          ['feet', 'arm', 'head'].map(slot => {
            const card = `.gear-card[data-slot="${slot}"]`;
            return [
              slot,
              {
                label: c(`${card} .gear-slot-tag`),
                chip: c(`${card} .gear-slot-tag`, 'backgroundColor', '::before'),
                loadout: c(`.gear-slot[data-slot="${slot}"]`, 'borderTopColor'),
                loadoutLabel: c(`.gear-slot[data-slot="${slot}"] .gear-slot-tag`),
              },
            ];
          }),
        );
      });
      for (const [slot, c] of Object.entries(colours))
        h.check(
          c.label === c.chip && c.label === c.loadout && c.label === c.loadoutLabel,
          `${slot}: one colour everywhere (${JSON.stringify(c)})`,
        );
      h.check(
        new Set(Object.values(colours).map(c => c.label)).size === 3,
        `three slots, three colours (${Object.values(colours)
          .map(c => c.label)
          .join(' · ')})`,
      );
      // the card's edge takes the colour whole under the pointer
      await page.hover('#app .gear-card[data-slot="arm"] h3');
      const rim = await page.evaluate(
        () =>
          getComputedStyle(document.querySelector('#app .gear-card[data-slot="arm"]'), '::before')
            .backgroundColor,
      );
      h.check(rim === colours.arm.label, `the card’s rim is its slot’s colour under the pointer (${rim})`);
    },
  ),
  onGear(
    'under reduced motion a piece does not turn, and the preview still shows',
    fresh,
    async (page, h) => {
      await page.hover('#app .gear-card[data-key="courtshoes"] h3');
      const still = await page.evaluate(
        () =>
          getComputedStyle(document.querySelector('#app .gear-card[data-key="courtshoes"] .gear-strip'))
            .animationName,
      );
      h.check(still === 'none', `the strip has no animation (${still})`);
      h.check((await now(page)).slots.feet.ghost, 'the ghost still shows');
    },
    { settings: { reducedMotion: true }, media: { reducedMotion: 'reduce' } },
  ),
  onGear(
    'a finger previews nothing, and every control on a 390 px phone is a 44 px target',
    shod,
    async (page, h) => {
      const small = await h.targets('#app .gear-layout');
      h.check(!small.length, `every control is a 44 px target (${small.join('; ')})`);
      const state = await now(page);
      h.check(state.wide <= 1, `the page is no wider than the window (${state.wide}px)`);
      h.check(
        await page.evaluate(
          () =>
            document.querySelector('#app #gear-filter-drop').checkVisibility() &&
            !document.querySelector('#app .pk-opt[data-pk="gear-filter"]').checkVisibility(),
        ),
        'the filter is its dropdown here, in the plates’ place',
      );
      await page.tap('#app .gear-slot[data-slot="arm"] .gear-slot-pick');
      await page.waitForFunction(() => document.querySelector('#gear-filter').value === 'arm');
      const arm = await now(page);
      h.check(
        arm.cards.length > 0 && arm.cards.every(c => c.slot === 'arm'),
        'a tap on an empty slot filters the shop',
      );
      h.check(!arm.live, 'and previews nothing');
    },
    { viewport: PHONE, touch: true },
  ),
  // ---- The looks: dark in both themes, high contrast, a phone, the longest languages at the largest text ----
  ...[
    ['laptop dark', LAPTOP, {}, 'en'],
    ['laptop light', LAPTOP, { lightTheme: true }, 'en'],
    ['laptop hc', LAPTOP, { highContrast: true }, 'en'],
    ['phone dark', PHONE, {}, 'en'],
    ...['es', 'fr', 'hi'].flatMap(lang => [
      [`laptop dark ${lang} ts${LARGEST_TEXT}`, LAPTOP, { textScale: LARGEST_TEXT }, lang],
      [`phone dark ${lang} ts${LARGEST_TEXT}`, PHONE, { textScale: LARGEST_TEXT }, lang],
    ]),
  ].map(([look, viewport, settings, lang]) =>
    onGear(
      `the page in its looks: ${look}`,
      saves => Object.assign(shod(saves), { tokens: 200 }),
      async (page, h) => {
        const state = await now(page);
        h.check(state.wide <= 1, `the page is no wider than the window (${state.wide}px)`);
        const out = await page.evaluate(spills);
        h.check(!out.length, `every word stays inside its box (${out.join('; ')})`);
        h.check(
          ['worn', 'owned', 'open', 'short'].every(s => state.cards.some(c => c.state === s)),
          `a worn, an owned, an open and a short card are on the page (${state.cards.map(c => c.state).join(', ')})`,
        );
        const dark = await page.evaluate(fillLuminance, ['#app .gear-card', '::after']),
          panel = await page.evaluate(fillLuminance, ['#app .gear-loadout', '::after']);
        h.check(
          dark < DARK_MAX && panel < DARK_MAX,
          `the cards and the loadout are dark (${Math.round(dark * 100) / 100}, ${Math.round(panel * 100) / 100})`,
        );
        if (settings.highContrast) {
          const flat = await page.evaluate(() => {
            const art = document.querySelector('#app .gear-card .gear-3d');
            return {
              strip: art.querySelector('.gear-strip').checkVisibility(),
              drawing: art.querySelector('svg').checkVisibility(),
            };
          });
          h.check(
            !flat.strip && flat.drawing,
            'high contrast shows the line drawing in the 3D piece’s place',
          );
        }
        // the preview as a person sees it, for the screenshot; a phone has no pointer, so its shot is at rest
        if (viewport === LAPTOP) {
          await page.hover('#app .gear-card[data-key="speedshoes"] h3');
          const over = await now(page);
          h.check(over.live && over.slots.feet.ghost, 'the preview shows in this look');
          const after = await page.evaluate(spills);
          h.check(!after.length, `and with it every word still stays inside its box (${after.join('; ')})`);
        }
        // a phone's shot is the whole page at rest, with the harness's pointer away from the cards; a laptop's is the
        // window with the loadout and the previewed card in it
        if (viewport === PHONE) await page.mouse.move(0, 0);
        else
          await page.evaluate(() =>
            document.querySelector('#app .gear-layout').scrollIntoView({ block: 'start' }),
          );
        fs.mkdirSync(OUT, { recursive: true });
        await page.screenshot({
          path: `${OUT}${look.replace(/\s+/g, '-')}.png`,
          fullPage: viewport === PHONE,
        });
      },
      { viewport, settings, lang, touch: viewport === PHONE },
    ),
  ),
];
