// Scenarios for the Tryouts page (src/ui/views/tryouts.js, src/ui/screens/breaks.js, src/ui/css/tryouts.css): a card
// lies face down until its tryout is scouted and holds nothing scouting would tell; scouting spends its tokens, is in
// the save before anything moves, and plays the reveal once (a shake, a beam, the turn, then the potential and the work
// ethic counting in, while the OVR holds its figure), which Skip and any input end, reduced motion never starts and
// Fewer flashes plays without its beam; a key pressed during it never signs him; Sign spends its cost and moves him
// to the roster; a plate that cannot be pressed says why next to it; the screen's one purple button; and the tiles
// on a phone, upright and on its side, in the longest languages.
import * as E from '../../src/engine.js';

const DESKTOP = [1440, 900],
  LAPTOP = [1280, 800],
  UPRIGHT = [390, 844],
  SIDEWAYS = [844, 390];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const SAVE_KEY = 'kangs-three-season-v2';
const NEAR_PX = 12; // a reason is "next to" its plate within this, beside it or under it
const POOR_TOKENS = 40;
const SMALLEST_TEXT = 0.7; // TEXT_SCALE.min in src/settings.js
// The reveal's pieces, in ms (game.css --t-feedback and --t-reveal; breaks.js REVEAL_COUNT_MS).
const SHAKE_MS = 300,
  TURN_MS = 600,
  BEAM_MS = 900,
  COUNT_MS = 700,
  REVEAL_MS = SHAKE_MS + TURN_MS / 2 + COUNT_MS, // the count starts as the card shows its face
  SLACK_MS = 450; // frames, and the browser's own timers, on a shared machine
const END_TIMEOUT_MS = 5_000;

const onTryouts = (name, run, extra = {}) => ({
  name,
  viewport: DESKTOP,
  save: 'rich',
  settings: MOVING,
  run: async (page, h) => {
    h.check(await h.open('recruit'), 'Tryouts opens');
    await run(page, h);
  },
  ...extra,
});

// ---- In the page ----

// What the page shows now, and what the save holds.
function tryoutsNow(saveKey) {
  const app = document.querySelector('#app'),
    saved = JSON.parse(localStorage.getItem(saveKey)),
    shown = el => !!el?.checkVisibility({ visibilityProperty: true }),
    box = el => el.getBoundingClientRect(),
    words = el => el?.textContent.replace(/\s+/g, ' ').trim() ?? '';
  const plate = (tile, action) => {
    const b = tile.querySelector(`[data-action="${action}"]`);
    if (!b) return null;
    const why = b.getAttribute('aria-describedby')
        ? document.getElementById(b.getAttribute('aria-describedby'))
        : null,
      p = box(b),
      w = why && box(why);
    return {
      disabled: b.disabled,
      name: b.getAttribute('aria-label') ?? words(b),
      cost: words(b.querySelector('.sf-price')),
      why: why && shown(why) ? words(why) : '',
      whyId: why?.id ?? '',
      needTokens: !!why?.classList.contains('need-tokens'),
      gap: w
        ? Math.round(Math.max(w.left - p.right, w.top - p.bottom, p.left - w.right, p.top - w.bottom, 0))
        : null,
      w: Math.round(p.width),
      h: Math.round(p.height),
      opacity: +getComputedStyle(b).opacity,
    };
  };
  const tiles = [...app.querySelectorAll('.ty-tile')].map(tile => {
    const card = tile.querySelector('.ty-stage > .ty-card'),
      r = box(tile);
    return {
      id: Number(tile.dataset.id),
      face: card.classList.contains('ty-up') ? 'up' : 'down',
      tier: [...tile.classList].find(c => c.startsWith('ty-t-'))?.slice(5),
      name: words(card.querySelector('.ty-name')),
      ovr: words(card.querySelector('.ty-ovr b')),
      pot: card.querySelector('.ty-pot') ? words(card.querySelector('.ty-pot')) : null,
      stars: card.querySelector('.ty-stars') ? card.querySelectorAll('.ty-stars > svg.on').length : null,
      unknown: card.querySelectorAll('.ty-q').length,
      crest: !!card.querySelector('.ty-crest img'),
      portrait: !!card.querySelector('.pc-port svg'),
      chip: words(tile.querySelector('.ty-chip')),
      starts: !!tile.querySelector('.ty-fit.is-start'),
      scout: plate(tile, 'scout-prospect'),
      sign: plate(tile, 'recruit'),
      // nothing in a tile pokes out of it sideways
      spill: Math.round(
        Math.max(
          0,
          ...[...tile.querySelectorAll('.ty-stage, .ty-body *, .ty-act *')]
            .filter(shown)
            .map(e => Math.max(box(e).right - r.right, r.left - box(e).left)),
        ),
      ),
      playing: [
        ...tile.querySelector('.ty-stage').classList,
        ...(tile.querySelector('.ty-stars')?.classList ?? []),
      ].filter(c => !['ty-stage', 'ty-stars'].includes(c)),
      fx: !!tile.querySelector('.ty-fx'),
      skip: !!tile.querySelector('.ty-skip'),
    };
  });
  const active = document.activeElement;
  return {
    tiles,
    byId: Object.fromEntries(tiles.map(x => [x.id, x])),
    needs: words(app.querySelector('.tryouts .ty-needs[role="note"]')),
    saved: {
      seed: saved.seed,
      tokens: saved.tokens,
      scouted: Object.keys(saved.scoutedProspects ?? {}).map(Number),
      players: saved.players.map(p => ({ id: p.id, ceil: p.ceil, work: p.work })),
      pool: saved.pool.map(p => p.id),
    },
    focus: active?.dataset?.action
      ? `${active.dataset.action}:${active.dataset.id ?? ''}`
      : active?.classList.contains('ty-name')
        ? `name:${active.closest('.ty-tile')?.dataset.id}`
        : (active?.tagName ?? ''),
    toasts: [...document.querySelectorAll('#toast .toast-card')].map(words),
    wide: document.documentElement.scrollWidth - innerWidth,
  };
}
// Presses a tryout's Scout as a script does (no pointer press, so nothing ends the reveal it starts), and reads the
// page as soon as the click has been handled (the action runs in the click's own microtasks): the reveal has only just
// started, and nothing of it has ended.
async function scoutAndRead([id, saveKey]) {
  const tile = () => [...document.querySelectorAll('#app .ty-tile')].find(x => x.dataset.id === String(id));
  const at = performance.now();
  tile().querySelector('[data-action="scout-prospect"]').click();
  await new Promise(done => setTimeout(done, 0));
  const now = tile(),
    stage = now.querySelector('.ty-stage'),
    saved = JSON.parse(localStorage.getItem(saveKey)),
    skip = now.querySelector('.ty-skip')?.getBoundingClientRect(),
    card = stage.getBoundingClientRect(),
    active = document.activeElement;
  return {
    saved: {
      tokens: saved.tokens,
      scouted: !!saved.scoutedProspects?.[id],
      skill: saved.pool.find(p => p.id === id)?.skill,
    },
    ovr: stage.querySelector(':scope > .ty-card .ty-ovr b').textContent.trim(),
    pot: stage.querySelector(':scope > .ty-card .ty-pot')?.textContent.trim() ?? null,
    counting: !!stage.querySelector(':scope > .ty-card .ty-stars.ty-count'),
    focus: active?.classList.contains('ty-name')
      ? `name:${active.closest('.ty-tile')?.dataset.id}`
      : (active?.dataset?.action ?? active?.tagName ?? ''),
    toasts: document.querySelectorAll('#toast .toast-card').length,
    face: stage.querySelector(':scope > .ty-card').classList.contains('ty-up') ? 'up' : 'down',
    stars: stage.querySelectorAll(':scope > .ty-card .ty-stars > svg.on').length,
    label: stage.querySelector(':scope > .ty-card .ty-stars')?.getAttribute('aria-label') ?? '',
    playing: [...stage.classList].filter(c => c !== 'ty-stage'),
    copy: stage.querySelector('.ty-fx > .ty-card')?.className ?? '',
    copyTells: !!stage.querySelector('.ty-fx :is(.ty-pot, .ty-stars, .pc-port)'),
    copyHidden: stage.querySelector('.ty-fx')?.getAttribute('aria-hidden') === 'true',
    skip: now.querySelector('.ty-skip')?.textContent.trim() ?? '',
    // how much of the card the Skip tag covers, in px each way (0 × 0: none of it)
    skipOverCard: skip
      ? [
          Math.max(0, Math.round(Math.min(skip.right, card.right) - Math.max(skip.left, card.left))),
          Math.max(0, Math.round(Math.min(skip.bottom, card.bottom) - Math.max(skip.top, card.top))),
        ]
      : null,
    motions: stage.getAnimations({ subtree: true }).map(a => ({
      name: a.animationName,
      ms: a.effect.getTiming().duration,
      delay: a.effect.getTiming().delay,
      times: a.effect.getTiming().iterations,
    })),
    beamOpacity: +getComputedStyle(stage.querySelector('.ty-beam') ?? stage).opacity,
    at,
  };
}
// The screen's purple buttons: anything a person can press that is filled with --accent, itself or its slanted plate.
function purpleButtons() {
  const probe = document.createElement('i');
  probe.style.background = 'var(--accent)';
  document.body.append(probe);
  const accent = getComputedStyle(probe).backgroundColor;
  probe.remove();
  const fill = el => [getComputedStyle(el).backgroundColor, getComputedStyle(el, '::before').backgroundColor];
  return {
    purple: [...document.querySelectorAll('#app button, #app a')]
      .filter(el => el.checkVisibility({ visibilityProperty: true }) && !el.disabled)
      .filter(el => fill(el).includes(accent))
      .map(el => `${el.dataset.action ?? el.dataset.view}: ${el.textContent.trim()}`),
    plates: [...document.querySelectorAll('#app .ty-tile .sf-buy:not(:disabled)')].map(b => ({
      what: `${b.dataset.action}:${b.dataset.id}`,
      secondary: b.classList.contains('secondary') && !b.classList.contains('primary'),
      purple: fill(b).includes(accent),
    })),
  };
}

const now = page => page.evaluate(tryoutsNow, SAVE_KEY);
const scout = (page, id) => page.evaluate(scoutAndRead, [id, SAVE_KEY]);
const revealOver = page =>
  page.waitForFunction(() => !document.querySelector('#app :is(.ty-skip, .ty-fx, .ty-count)'), null, {
    polling: 'raf',
    timeout: END_TIMEOUT_MS,
  });
// Skip while the reveal plays: on the tile, a 44 px target (its hit area, as the harness measures it), and over none of
// the card.
async function checkSkip(h, start, id) {
  h.check(start.skip === 'Skip', `Skip is on the tile (${start.skip})`);
  const small = await h.targets(`#app .ty-tile[data-id="${id}"]`);
  h.check(!small.length, `and is a 44 px target (${small.join('; ')})`);
  h.check(
    start.skipOverCard?.some(n => n === 0),
    `and covers none of the card (${start.skipOverCard?.join(' × ')} px)`,
  );
}
// A tile at the end of its reveal: no copy, no Skip, nothing playing, and the figures the engine gives.
function checkEnded(h, tile, traits, when) {
  h.check(!tile.fx && !tile.skip, `${when}: the copy and Skip are gone (${tile.fx}, ${tile.skip})`);
  h.check(!tile.playing.length, `${when}: nothing is playing (${tile.playing})`);
  h.check(
    tile.pot === String(traits.ceil) && tile.stars === traits.work,
    `${when}: the card shows the potential and the work ethic (${tile.pot}, ${tile.stars} of ${JSON.stringify(traits)})`,
  );
}
// Back from a reload: the title screen, Continue, then Tryouts again.
async function reopen(page, h) {
  await page.reload();
  await page.waitForSelector('[data-action="continue"]');
  await page.click('[data-action="continue"]');
  // Continue flies into the gym before the season's first screen shows
  await page.waitForFunction(() => !['landing', undefined].includes(document.body.dataset.view));
  return h.open('recruit');
}

export const scenarios = [
  onTryouts(
    'tryouts: an unscouted card lies face down and holds nothing scouting would tell',
    async (page, h) => {
      const s = await now(page);
      h.check(s.tiles.length === 6, `six tryouts (${s.tiles.length})`);
      for (const tile of s.tiles) {
        h.check(
          tile.face === 'down' && tile.crest && !tile.portrait,
          `${tile.name}: face down, with the crest (${JSON.stringify([tile.face, tile.crest, tile.portrait])})`,
        );
        h.check(
          tile.pot === null && tile.stars === null && tile.unknown === 2,
          `${tile.name}: a "?" for each trait and no figure (${JSON.stringify([tile.pot, tile.stars, tile.unknown])})`,
        );
        h.check(/^\d+$/.test(tile.ovr), `${tile.name}: the OVR shows, as it did before (${tile.ovr})`);
        h.check(
          tile.tier ===
            (+tile.ovr >= 84
              ? 'legend'
              : +tile.ovr >= 78
                ? 'elite'
                : +tile.ovr >= 72
                  ? 'gold'
                  : +tile.ovr >= 65
                    ? 'silver'
                    : 'bronze'),
          `${tile.name}: the rim is the OVR's tier (${tile.ovr} → ${tile.tier})`,
        );
        h.check(
          /(\+|−|±)\d/.test(tile.chip) && tile.starts === /\+\d/.test(tile.chip),
          `${tile.name}: the comparison is a chip with a signed difference (${tile.chip})`,
        );
      }
      h.check(
        s.tiles.some(x => /^Would start: \+\d+ over /.test(x.chip)),
        `one would start (${s.tiles.map(x => x.chip).join(' | ')})`,
      );
      h.check(
        /team needs/i.test(s.needs) && /weakest starter/i.test(s.needs),
        `the needs plate (${s.needs})`,
      );
      // no trait is anywhere in the page's markup, shown or not
      const traits = [100, 101, 102, 103, 104, 105].map(id => E.prospectTraits(s.saved.seed, id));
      const told = await page.evaluate(
        () => document.querySelectorAll('#app :is(.ty-pot, .ty-stars, [aria-label*="of 5 stars"])').length,
      );
      h.check(
        told === 0,
        `the page holds no trait (${told}); the engine's are ${JSON.stringify(traits[0])}…`,
      );
    },
  ),
  onTryouts(
    'tryouts: scouting is in the save and on the card before the reveal moves, spends 60 tokens, and plays the shake, the beam, the turn and the count once',
    async (page, h) => {
      const before = await now(page),
        id = 105,
        traits = E.prospectTraits(before.saved.seed, id);
      // Label in Name: the browser's own name for each plate starts with the word and the cost it shows
      for (const name of ['Scout 60 tokens, Riley Chen', 'Sign 375 tokens, Riley Chen'])
        h.check(
          (await page.getByRole('button', { name, exact: true }).count()) === 1,
          `a plate is named "${name}"`,
        );

      const start = await scout(page, id);
      h.check(start.saved.scouted, 'the save holds the scouting before anything moves');
      h.check(
        start.saved.tokens === before.saved.tokens - E.SCOUT_COST,
        `and ${E.SCOUT_COST} fewer tokens (${before.saved.tokens} → ${start.saved.tokens})`,
      );
      h.check(start.face === 'up', `the card under the reveal is already face up (${start.face})`);
      h.check(
        start.stars === traits.work && start.label.includes(`${traits.work} of 5`),
        `with the engine's work ethic (${start.stars}, "${start.label}", ${traits.work})`,
      );
      h.check(
        start.playing.includes('ty-reveal') && start.playing.includes('ty-flash'),
        `the reveal and its beam play (${start.playing})`,
      );
      h.check(/ty-down/.test(start.copy), `over a face-down copy (${start.copy})`);
      h.check(!start.copyTells && start.copyHidden, 'which tells nothing and is hidden from screen readers');
      await checkSkip(h, start, id);
      h.check(start.focus === `name:${id}`, `focus is on his name, not on a plate (${start.focus})`);
      h.check(start.toasts === 0, `no notification says the figures before the card does (${start.toasts})`);
      h.check(start.ovr === before.byId[id].ovr, `the OVR holds its figure from the start (${start.ovr})`);
      const from = Math.min(Math.round(start.saved.skill), traits.ceil);
      h.check(start.pot === String(from), `the potential waits at his skill (${start.pot}, ${from})`);
      const motion = name => start.motions.find(m => m.name === name);
      h.check(
        motion('shake')?.ms === SHAKE_MS,
        `a ${SHAKE_MS} ms shake (${JSON.stringify(motion('shake'))})`,
      );
      h.check(
        motion('ty-turn-out')?.delay === SHAKE_MS &&
          motion('ty-turn-in')?.delay === SHAKE_MS + TURN_MS / 2 &&
          motion('ty-turn-out').ms + motion('ty-turn-in').ms === TURN_MS,
        `then a ${TURN_MS} ms turn in two halves (${JSON.stringify([motion('ty-turn-out'), motion('ty-turn-in')])})`,
      );
      h.check(motion('ty-beam')?.ms === BEAM_MS, `a beam behind it (${JSON.stringify(motion('ty-beam'))})`);
      const stars = start.motions.filter(m => m.name === 'ty-star');
      h.check(
        start.counting &&
          stars.length === 5 &&
          stars.every(
            (m, i) =>
              Math.round(m.ms) === COUNT_MS / 5 &&
              Math.round(m.delay) === SHAKE_MS + TURN_MS / 2 + (i * COUNT_MS) / 5,
          ),
        `the five stars come in over ${COUNT_MS} ms from mid-turn (${JSON.stringify(stars.map(m => [m.delay, m.ms]))})`,
      );
      h.check(
        start.motions.every(m => m.times === 1),
        `each plays once (${JSON.stringify(start.motions.map(m => [m.name, m.times]))})`,
      );

      // mid-count the potential is on its way, and the OVR has not moved (ruling R86: it was known before scouting)
      await page.waitForTimeout(SHAKE_MS + TURN_MS / 2 + COUNT_MS / 3);
      const mid = (await now(page)).byId[id];
      h.check(
        mid.ovr === before.byId[id].ovr,
        `the OVR keeps its figure through the reveal (${mid.ovr} of ${before.byId[id].ovr})`,
      );
      h.check(
        +mid.pot >= from && +mid.pot <= traits.ceil && mid.playing.includes('ty-count'),
        `while the potential and the stars count (${mid.pot} between ${from} and ${traits.ceil}; ${mid.playing})`,
      );
      await revealOver(page);
      const took = (await page.evaluate(() => performance.now())) - start.at;
      h.check(
        took >= REVEAL_MS - 50 && took <= REVEAL_MS + SLACK_MS,
        `the reveal took about ${REVEAL_MS} ms (${Math.round(took)})`,
      );
      h.log(`reveal: ${Math.round(took)} ms`);

      const after = await now(page),
        tile = after.byId[id];
      checkEnded(h, tile, traits, 'at its end');
      h.check(tile.ovr === before.byId[id].ovr, `the OVR is the one it showed face down (${tile.ovr})`);
      h.check(tile.portrait && !tile.crest && tile.unknown === 0, 'his portrait, and no "?" left');
      h.check(tile.scout === null, 'the Scout plate is gone');
      h.check(after.focus === `name:${id}`, `focus is still on his name (${after.focus})`);
      h.check(
        after.toasts.length === 1 &&
          after.toasts[0].includes(`potential ${traits.ceil}`) &&
          after.toasts[0].includes(`${traits.work} of 5`),
        `one notification says what was found, once the card has shown it (${JSON.stringify(after.toasts)})`,
      );
      h.check(
        after.tiles.filter(x => x.id !== id).every(x => x.face === 'down' && x.pot === null),
        'the other cards are still face down',
      );

      h.check(await reopen(page, h), 'Tryouts opens again after a reload');
      const again = await now(page);
      h.check(
        again.byId[id].face === 'up' && again.byId[id].pot === String(traits.ceil),
        'he is still scouted',
      );
      h.check(again.saved.tokens === after.saved.tokens, 'and the tokens are as they were left');
      h.check(!again.byId[id].fx && !again.byId[id].playing.length, 'and nothing replays');
    },
  ),
  onTryouts('tryouts: Skip, a key and a press each end the reveal at once', async (page, h) => {
    const before = await now(page),
      seed = before.saved.seed;
    const ways = [
      // a person's press on Skip: the press itself ends it
      [100, 'a press on Skip', () => page.click('#app .ty-skip')],
      // a click with no press before it (a screen reader's, a switch's)
      [
        101,
        'a click on Skip with no press',
        () => page.evaluate(() => document.querySelector('#app .ty-skip').click()),
      ],
      [102, 'a key', () => page.keyboard.press('Shift')],
      [103, 'a press anywhere', () => page.mouse.click(8, 8)],
    ];
    for (const [id, how, end] of ways) {
      const start = await scout(page, id);
      h.check(start.playing.includes('ty-reveal') && !!start.skip, `${how}: the reveal is playing`);
      await end();
      const took = (await page.evaluate(() => performance.now())) - start.at,
        tile = (await now(page)).byId[id];
      checkEnded(h, tile, E.prospectTraits(seed, id), how);
      h.check(tile.ovr === before.byId[id].ovr, `${how}: the OVR is the figure it was (${tile.ovr})`);
      h.check(took < REVEAL_MS - 200, `${how}: well before it would have ended (${Math.round(took)} ms)`);
    }
    h.check((await now(page)).saved.scouted.length === ways.length, 'all four are in the save');
  }),
  onTryouts(
    'tryouts: a key pressed to hurry the reveal, or held through it, never signs him',
    async (page, h) => {
      const before = await now(page);
      const held = async () => {
        // a held key repeats: every keydown after the first is the same press
        for (let i = 0; i < 4; i++) await page.keyboard.down('Enter');
        await page.keyboard.up('Enter');
      };
      const ways = [
        [105, 'Enter', () => page.keyboard.press('Enter')],
        [104, 'Space', () => page.keyboard.press('Space')],
        [103, 'Enter, held', held],
      ];
      for (const [id, how, press] of ways) {
        h.check(!before.byId[id].sign.disabled, `${how}: his Sign plate can be pressed`);
        const start = await scout(page, id);
        h.check(start.playing.includes('ty-reveal'), `${how}: the reveal is playing`);
        h.check(
          start.focus === `name:${id}`,
          `${how}: focus is on his name, not on a plate (${start.focus})`,
        );
        await press();
        await revealOver(page);
        const s = await now(page);
        h.check(
          s.saved.pool.includes(id) && !s.saved.players.some(p => p.id === id),
          `${how}: he is not signed (${JSON.stringify(s.saved.pool)})`,
        );
        h.check(s.byId[id]?.face === 'up', `${how}: his tile is still on the board, face up`);
      }
      const after = await now(page);
      h.check(
        after.saved.tokens === before.saved.tokens - ways.length * E.SCOUT_COST,
        `only the scouting was paid for (${before.saved.tokens} → ${after.saved.tokens})`,
      );
    },
  ),
  ...[
    ['the game’s reduced motion', { ...MOVING, reducedMotion: true }, {}],
    ['the system’s reduced motion', MOVING, { reducedMotion: 'reduce' }],
  ].map(([what, settings, media]) =>
    onTryouts(
      `tryouts: under ${what} scouting shows the result at once, with no reveal`,
      async (page, h) => {
        const seed = (await now(page)).saved.seed,
          start = await scout(page, 104);
        h.check(start.saved.scouted && start.face === 'up', 'scouted, and the card is face up');
        h.check(!start.playing.length && !start.copy && !start.skip, `nothing plays (${start.playing})`);
        h.check(!start.motions.length, `no animation runs (${JSON.stringify(start.motions)})`);
        h.check(start.toasts === 1, `the notification says what was found at once (${start.toasts})`);
        h.check(start.focus === 'name:104', `focus is on his name (${start.focus})`);
        const tile = (await now(page)).byId[104];
        checkEnded(h, tile, E.prospectTraits(seed, 104), 'at once');
        h.check(tile.ovr === start.ovr && +tile.ovr > 60, `the OVR is at its figure (${tile.ovr})`);
      },
      { settings, media },
    ),
  ),
  onTryouts(
    'tryouts: under Fewer flashes the card turns without the beam',
    async (page, h) => {
      const seed = (await now(page)).saved.seed,
        start = await scout(page, 103);
      h.check(start.playing.includes('ty-reveal'), `the turn plays (${start.playing})`);
      h.check(!start.playing.includes('ty-flash'), `the beam does not (${start.playing})`);
      h.check(
        !start.motions.some(m => m.name === 'ty-beam') && start.beamOpacity === 0,
        `no beam animation, and the beam stays unseen (${start.beamOpacity})`,
      );
      await revealOver(page);
      checkEnded(h, (await now(page)).byId[103], E.prospectTraits(seed, 103), 'at its end');
    },
    { settings: { ...MOVING, flashReduction: true } },
  ),
  onTryouts(
    'tryouts: signing spends the cost, moves him to the roster with his traits, and is saved',
    async (page, h) => {
      const before = await now(page),
        id = 102,
        cost = Number(before.byId[id].sign.cost.match(/\d+/)[0]),
        traits = E.prospectTraits(before.saved.seed, id);
      h.check(!before.byId[id].sign.disabled, 'Sign can be pressed');
      await page.click(`#app [data-action="recruit"][data-id="${id}"]`);
      await page.waitForFunction(id => !document.querySelector(`#app .ty-tile[data-id="${id}"]`), id);
      const after = await now(page),
        signed = after.saved.players.find(p => p.id === id);
      h.check(after.tiles.length === before.tiles.length - 1, `his tile is gone (${after.tiles.length})`);
      h.check(
        after.saved.tokens === before.saved.tokens - cost,
        `${cost} fewer tokens (${before.saved.tokens} → ${after.saved.tokens})`,
      );
      h.check(
        signed?.ceil === traits.ceil && signed?.work === traits.work,
        `he is on the roster with the engine's traits (${JSON.stringify(signed)})`,
      );
      h.check(!after.saved.pool.includes(id), 'and out of the pool');
      h.check(await reopen(page, h), 'Tryouts opens again after a reload');
      h.check((await now(page)).tiles.length === before.tiles.length - 1, 'he is still signed');
    },
  ),
  {
    name: 'tryouts: without the tokens each plate is disabled, keeps its cost and says what is missing next to it',
    viewport: DESKTOP,
    save: saves => ({ ...saves.mid, tokens: POOR_TOKENS }),
    settings: { lightTheme: true },
    run: async (page, h) => {
      h.check(await h.open('recruit'), 'Tryouts opens');
      const s = await now(page);
      for (const tile of s.tiles) {
        for (const [what, p] of [
          ['Scout', tile.scout],
          ['Sign', tile.sign],
        ]) {
          h.check(p.disabled && p.opacity === 1, `${tile.name}: ${what} is disabled, not washed out`);
          h.check(/^\d+ /.test(p.cost), `${tile.name}: ${what} keeps its cost (${p.cost})`);
          h.check(
            p.needTokens && /need \d+ more tokens/i.test(p.why),
            `${tile.name}: ${what} says why (${p.why})`,
          );
          h.check(
            p.gap !== null && p.gap <= NEAR_PX,
            `${tile.name}: ${what}'s reason is next to it (${p.gap}px)`,
          );
        }
        h.check(
          new RegExp(`you have ${POOR_TOKENS}`).test(tile.sign.why) && !/you have/.test(tile.scout.why),
          `${tile.name}: the tokens are counted once (${tile.scout.why} | ${tile.sign.why})`,
        );
      }
    },
  },
  {
    name: 'tryouts: during a game both plates are disabled and one reason says why',
    viewport: LAPTOP,
    save: 'live',
    run: async (page, h) => {
      h.check(await h.open('recruit'), 'Tryouts opens');
      const s = await now(page);
      h.check(s.tiles.length === 6, `six tryouts (${s.tiles.length})`);
      for (const tile of s.tiles) {
        h.check(tile.scout.disabled && tile.sign.disabled, `${tile.name}: neither can be pressed`);
        h.check(
          /finish the current game/i.test(tile.sign.why),
          `${tile.name}: Sign says why (${tile.sign.why})`,
        );
        h.check(
          tile.scout.whyId === tile.sign.whyId,
          `${tile.name}: Scout points at the same reason (${tile.scout.whyId})`,
        );
        h.check(tile.sign.gap <= NEAR_PX, `${tile.name}: the reason is next to Sign (${tile.sign.gap}px)`);
      }
    },
  },
  {
    name: 'tryouts: with a full roster Sign says so and Scout stays open',
    viewport: LAPTOP,
    save: saves => ({ ...saves.full, tokens: 5000 }),
    run: async (page, h) => {
      h.check(await h.open('recruit'), 'Tryouts opens');
      for (const tile of (await now(page)).tiles) {
        h.check(tile.sign.disabled && /roster full/i.test(tile.sign.why), `${tile.name}: ${tile.sign.why}`);
        h.check(!tile.scout.disabled, `${tile.name}: Scout can be pressed`);
      }
    },
  },
  ...[
    ['a laptop', DESKTOP, 'pre'],
    ['a laptop, in season', LAPTOP, 'rich'],
    ['a phone', UPRIGHT, 'pre'],
    ['a phone on its side', SIDEWAYS, 'rich'],
  ].map(([where, viewport, save]) => ({
    name: `tryouts: one purple button on ${where}, and Scout and Sign are not it`,
    viewport,
    save,
    run: async (page, h) => {
      h.check(await h.open('recruit'), 'Tryouts opens');
      const { purple, plates } = await page.evaluate(purpleButtons);
      h.check(purple.length === 1, `one purple button (${purple.join(' | ') || 'none'})`);
      h.check(plates.length >= 6, `there are plates to press (${plates.length})`);
      h.check(
        plates.every(p => p.secondary && !p.purple),
        `each is secondary and not purple (${JSON.stringify(plates.filter(p => !p.secondary || p.purple))})`,
      );
    },
  })),
  ...[
    ['mid', 'en', {}],
    ['rich', 'en', { lightTheme: true }],
    ['live', 'en', {}],
    ['mid', 'es', {}],
    ['mid', 'fr', { textScale: 1.3 }],
    ['pre', 'hi', {}],
    ['rich', 'ja', {}],
    ['mid', 'it', {}],
    ['mid', 'zh', {}],
  ].map(([save, lang, settings]) => ({
    name: `tryouts: nothing overflows a 390 px phone (${save}, ${lang}${settings.textScale ? `, text ${settings.textScale}` : ''})`,
    viewport: UPRIGHT,
    save: saves => ({ ...saves[save], scoutedProspects: { 101: true, 105: true } }),
    lang,
    settings,
    touch: true,
    run: async (page, h) => {
      h.check(await h.open('recruit'), 'Tryouts opens');
      const s = await now(page);
      h.check(s.wide <= 1, `the page is no wider than the phone (${s.wide}px)`);
      h.check(s.tiles.length === 6, `six tiles (${s.tiles.length})`);
      const spilled = s.tiles.filter(x => x.spill > 1);
      h.check(
        !spilled.length,
        `nothing pokes out of a tile (${JSON.stringify(spilled.map(x => [x.id, x.spill]))})`,
      );
      // during a game nothing here can be pressed, so there is nothing to measure
      const small = save === 'live' ? [] : await h.targets('#app .tryouts');
      h.check(!small.length, `every control is a 44 px target (${small.join('; ')})`);
    },
  })),
  ...[
    ['a phone', UPRIGHT, true],
    ['a phone on its side', SIDEWAYS, true],
    ['a laptop', LAPTOP, false],
  ].map(([where, viewport, touch]) => ({
    name: `tryouts: at the smallest text size every plate is still a 44 px target on ${where}`,
    viewport,
    touch,
    save: 'rich',
    settings: { textScale: SMALLEST_TEXT },
    run: async (page, h) => {
      h.check(await h.open('recruit'), 'Tryouts opens');
      const s = await now(page),
        plates = s.tiles.flatMap(x => [x.scout, x.sign]).filter(Boolean);
      h.check(plates.length === 12, `twelve plates (${plates.length})`);
      h.check(
        plates.every(p => p.h >= 44 && p.w >= 44),
        `none is under 44 px (${JSON.stringify(plates.filter(p => p.h < 44 || p.w < 44))})`,
      );
      const small = await h.targets('#app .tryouts');
      h.check(!small.length, `and the harness finds none either (${small.join('; ')})`);
      h.check(s.wide <= 1, `the page is no wider than the window (${s.wide}px)`);
    },
  })),
  onTryouts(
    'tryouts: a tile’s Skip on a phone is a 44 px target clear of the card, and the reveal leaves the page no wider',
    async (page, h) => {
      const start = await scout(page, 100);
      h.check(start.playing.includes('ty-reveal'), 'the reveal plays');
      await checkSkip(h, start, 100);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      h.check(wide <= 1, `the page is no wider while it plays (${wide}px)`);
      await revealOver(page);
      h.check((await now(page)).byId[100].face === 'up', 'and the card is face up at its end');
    },
    { viewport: UPRIGHT, touch: true },
  ),
];
