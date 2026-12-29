// Scenarios for the game's pickers (src/ui/views/picker.js, src/ui/picker.js), which stand where the native selects
// did: the live game's system and tempo and Settings' choices as segmented rows of plates, and the Jerseys and Gear
// player lists as dropdowns (a panel under the trigger on a laptop, the dialog's bottom sheet on a phone). On a phone
// the live game's two rows are dropdown triggers too, side by side, so its controls stay close under the gym. A choice
// must change what the select changed: the save, the page, the stored settings.
const DESKTOP = [1440, 900];
const SHORT = [1100, 520]; // a window with little room under the Jerseys trigger
// How much taller that window grows, so the list fits under the trigger. The page grows with the window up to about
// 1000 px tall (jerseys.css: the hero band's 19vh, the jerseys' windows' 100dvh - 650px), so the trigger stays as far
// over the foot of a page scrolled to its end; past that the page stops growing and the room is the window's.
const ROOM_BELOW_PX = 780;
const PHONE = [390, 844];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const PLAY_MS = 20_000; // the longest a possession may take to play at 4× (quickGame), Next play off until it ends
const SLIDE_MS = 160; // the highlight's limit
const DROP_MS = 180; // the panel's
// with less room than this under its trigger, a panel opens over it where there is more (picker.js place: MIN_PANEL_PX,
// 180, past GAP_PX and EDGE_PX, 6 and 8)
const OPENS_OVER_UNDER_PX = 194;
const MIN_TARGET_PX = 44;
const TYPEAHEAD_PAUSE_MS = 650; // longer than the pause that starts a new typed word (picker.js TYPEAHEAD_MS, 500)
const PLAN_WHY = 'The game is over, so the system and tempo are set for the final play.';
const MAIN_PHONE_BAR_PX = 156; // the live controls' height at 390 × 844 when the system and tempo were native selects (main 8bdec33)
const PHONE_BAR_ROOM_PX = 60; // how much taller the phone's controls may be than that
const SAVE_KEY = 'kangs-three-season-v2';
const OWNER_LAPTOP = [1440, 820]; // the window the plates grew in: a MacBook's Safari, 2880 px wide at 2× (2026-12-04)
const SIZE_SLACK_PX = 1; // a plate or trigger may be this much off its first height
const REDRAWS = 4; // rounds of a system, a tempo and Next play
const TACTIC_KEYS = ['balanced', 'zone', 'pressure', 'perimeter'];
const PACE_KEYS = ['steady', 'fast'];

// ---- In the page ----

const savedMatch = key => JSON.parse(localStorage.getItem(key)).match;
const storedSettings = () => ({
  a11y: JSON.parse(localStorage.getItem('kangs_accessibility') ?? '{}'),
  prefs: JSON.parse(localStorage.getItem('kangs_prefs') ?? '{}'),
});
// A segmented row as it stands: its value, the checked plate, the plates in the Tab order, the focused one, its line.
function rowNow(id) {
  const group = document.querySelector(`.pk-seg[data-picker="${CSS.escape(id)}"]`);
  if (!group) return null;
  const plates = [...group.querySelectorAll('.pk-opt')];
  return {
    value: document.getElementById(id).value,
    checked: plates.filter(p => p.getAttribute('aria-checked') === 'true').map(p => p.dataset.key),
    tabbable: plates.filter(p => p.tabIndex === 0).map(p => p.dataset.key),
    focused: document.activeElement?.closest?.('.pk-opt')?.dataset.key ?? null,
    disabled: plates.filter(p => p.disabled).length,
    desc: document.getElementById(`${id}-desc`)?.textContent ?? null,
    role: group.getAttribute('role'),
    named: !!document.getElementById(group.getAttribute('aria-labelledby'))?.textContent.trim(),
  };
}
// The highlight's slide: the motions script plays on a plate's fill (not its colour's hover transition), with how long
// each lasts.
function slides() {
  return document
    .getAnimations()
    .filter(a => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation))
    .filter(a => a.effect?.pseudoElement === '::before' && a.effect.target?.matches?.('.pk-opt'))
    .map(a => ({ key: a.effect.target.dataset.key, ms: a.effect.getComputedTiming().duration }));
}
// A dropdown as it stands. `rows` are the rows the keys move through (the sheet's on a phone).
function listNow(id) {
  const trigger = document.getElementById(id),
    pop = document.getElementById(`${id}-pop`),
    sheet = document.querySelector('#modal[open] .pk-sheet .pk-list'),
    list = sheet ?? document.getElementById(`${id}-list`),
    rows = [...list.querySelectorAll('.pk-item')],
    holder = sheet ?? trigger,
    active = document.getElementById(holder.getAttribute('aria-activedescendant') ?? ''),
    r = pop.getBoundingClientRect();
  return {
    role: trigger.getAttribute('role'),
    value: trigger.value,
    shown: trigger.querySelector('.pk-value').innerText.trim(),
    expanded: trigger.getAttribute('aria-expanded'),
    popOpen: pop.checkVisibility(),
    sheetOpen: !!sheet,
    onScreen: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
    box: [r.left, r.top, r.right, r.bottom].map(Math.round).join(' '),
    below: r.top >= trigger.getBoundingClientRect().bottom,
    over: r.bottom <= trigger.getBoundingClientRect().top,
    roomBelow: Math.round(innerHeight - trigger.getBoundingClientRect().bottom),
    roomAbove: Math.round(trigger.getBoundingClientRect().top),
    active: active?.dataset.key ?? null,
    activeText: active?.dataset.search ?? null,
    activeSeen: active
      ? (() => {
          const a = active.getBoundingClientRect(),
            box = (sheet ? document.querySelector('#modal') : pop).getBoundingClientRect();
          return a.top >= box.top - 1 && a.bottom <= box.bottom + 1;
        })()
      : false,
    selected: rows.filter(o => o.getAttribute('aria-selected') === 'true').map(o => o.dataset.key),
    keys: rows.map(o => o.dataset.key),
    texts: rows.map(o => o.dataset.search),
    focusOnTrigger: document.activeElement === trigger,
    focusOnList: document.activeElement === sheet,
    named: !!document.getElementById(trigger.getAttribute('aria-labelledby'))?.textContent.trim(),
    popMs: pop.getAnimations().map(a => a.effect.getComputedTiming().duration),
  };
}
// The plates under 44 px either way, and how many columns a row stands in.
function plateSizes([id, min]) {
  const plates = [...document.querySelectorAll(`.pk-seg[data-picker="${CSS.escape(id)}"] .pk-opt`)],
    boxes = plates.map(p => p.getBoundingClientRect());
  return {
    small: boxes
      .filter(r => r.width < min || r.height < min)
      .map(r => `${Math.round(r.width)}×${Math.round(r.height)}`),
    columns: new Set(boxes.map(r => Math.round(r.left))).size,
    rows: new Set(boxes.map(r => Math.round(r.top))).size,
    wide: document.documentElement.scrollWidth - innerWidth,
  };
}
// The heights of the live game's plates and of the phone's triggers that show, in the order of the page.
function controlHeights() {
  const shown = el => el.checkVisibility(),
    high = el => Math.round(el.getBoundingClientRect().height);
  return {
    plates: [...document.querySelectorAll('#app .live-plan .pk-seg .pk-opt')].filter(shown).map(high),
    triggers: [...document.querySelectorAll('#app .live-plan .pk-trigger')].filter(shown).map(high),
  };
}
// The live game's controls on a phone, with the page scrolled to its foot: the bar's height, whether a row of plates
// shows, the two triggers (where they stand, their name and whether it is over them, the choice they show), and whether
// Watch live is whole on screen with nothing over it.
async function phoneBar() {
  const root = document.scrollingElement;
  root.scrollTo({ top: root.scrollHeight, behavior: 'instant' });
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const rail = document.querySelector('#app .right-rail').getBoundingClientRect(),
    watch = document.querySelector('#app [data-action="auto"]'),
    w = watch.getBoundingClientRect(),
    shown = el => el.checkVisibility({ visibilityProperty: true }),
    timeout = document.querySelector('#app .right-rail [data-action="timeout"]').getBoundingClientRect(),
    skip = document.querySelector('#app .right-rail [data-action="skip-quarter"]')?.getBoundingClientRect();
  return {
    height: Math.round(rail.height),
    // Timeout and Skip quarter: side by side in the bar's last row, level at their foot
    lastRow: skip
      ? {
          beside: timeout.right <= skip.left,
          level: Math.abs(timeout.bottom - skip.bottom) <= 1,
        }
      : null,
    barWhole: rail.top >= 0 && rail.bottom <= innerHeight + 1,
    platesShown: [...document.querySelectorAll('#app .right-rail .pk-seg')].some(shown),
    triggers: [...document.querySelectorAll('#app .right-rail .pk-trigger')].filter(shown).map(t => {
      const r = t.getBoundingClientRect(),
        name = document.getElementById(t.getAttribute('aria-labelledby'));
      return {
        id: t.id,
        top: Math.round(r.top),
        left: Math.round(r.left),
        right: Math.round(r.right),
        name: name?.textContent.trim(),
        nameAbove: !!name && shown(name) && name.getBoundingClientRect().bottom <= r.top,
        shown: t.querySelector('.pk-value').innerText.trim(),
      };
    }),
    watch: {
      whole: w.top >= 0 && w.bottom <= innerHeight && w.left >= 0 && w.right <= innerWidth,
      onTop: watch.contains(document.elementFromPoint(w.left + w.width / 2, w.top + w.height / 2)),
      height: Math.round(w.height),
    },
    wide: document.documentElement.scrollWidth - innerWidth,
  };
}
// Ends the match as its last possession does (playback.js): the match is over and only its final play is on screen.
async function endTheMatch() {
  const { ui, state } = await import('/src/ui/store.js'),
    { render } = await import('/src/ui/shell.js');
  ui.closingMatch = state.match;
  state.match = null;
  render();
}
// The line that says why the system and tempo are off: its words, whether it shows and stands under the pickers that
// show, and whether the rows and the phone's triggers are off and described by it.
function planWhyNow() {
  const line = document.getElementById('live-plan-why'),
    shown = el => el.checkVisibility({ visibilityProperty: true }),
    groups = [...document.querySelectorAll('#app .live-plan .pk-seg')],
    triggers = [...document.querySelectorAll('#app .live-plan .pk-trigger')],
    describedBy = el => (el.getAttribute('aria-describedby') ?? '').split(' ').includes('live-plan-why'),
    controls = [...groups, ...triggers].filter(shown),
    top = line?.getBoundingClientRect().top ?? 0;
  return {
    text: line?.textContent ?? null,
    shown: !!line && shown(line),
    under: controls.length > 0 && controls.every(c => c.getBoundingClientRect().bottom <= top),
    describes: groups.map(describedBy),
    groupsOff: groups.every(g => g.getAttribute('aria-disabled') === 'true'),
    triggersOff: triggers.every(t => t.disabled),
    triggersDescribed: triggers.every(describedBy),
  };
}
// How a plate is drawn: its words' colour, its fill, its fill's edge, and whether the fill is drawn at all.
function plateLook(selector) {
  const plate = document.querySelector(selector),
    fill = getComputedStyle(plate, '::before');
  return {
    ink: getComputedStyle(plate).color,
    fill: fill.backgroundColor,
    edge: fill.borderTopColor,
    drawn: fill.display !== 'none' && fill.content !== 'none',
    adjust: getComputedStyle(plate).forcedColorAdjust,
  };
}

// ---- The helpers ----

const openSettings = async (page, tab) => {
  await page.evaluate(() =>
    [...document.querySelectorAll('#app [data-action="settings"]')].find(e => e.checkVisibility())?.click(),
  );
  await page.waitForSelector(`#modal[open] [data-s-tab="${tab}"]`);
  await page.click(`#modal [data-s-tab="${tab}"]`);
  await page.waitForSelector(`#modal #panel-${tab}`);
};
const liveGame = async (page, h) => {
  h.check(await h.open('game'), 'the live game opens');
  await page.waitForSelector('#app .pk-seg[data-picker="tactic"]', { state: 'attached' });
};
// The live game at the game's own 4× (its speed buttons; ui.playbackSpeed, kept through redraws), so each possession is
// over within PLAY_MS. Settings' playback speed only slows play (settings.js PLAYBACK_SPEEDS), so it cannot do this.
const quickGame = async (page, h) => {
  await liveGame(page, h);
  await page.evaluate(() => document.querySelector('#app [data-action="speed"][data-speed="4"]')?.click());
  await page.waitForSelector('#app [data-action="speed"][data-speed="4"][aria-pressed="true"]', {
    state: 'attached',
  });
};

// Next play once the last possession has been played (it is off until then), and the bar redrawn from the save.
const nextPlay = async (page, press) => {
  await page.waitForSelector('#app [data-action="step"]:not([disabled])', { timeout: PLAY_MS });
  const was = await page.evaluate(k => JSON.parse(localStorage.getItem(k)).match.possession, SAVE_KEY);
  await press('#app [data-action="step"]');
  await page.waitForFunction(
    ([k, n]) => JSON.parse(localStorage.getItem(k)).match?.possession > n,
    [SAVE_KEY, was],
  );
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
};
// The heights `kind` ('plates' or 'triggers') has now, and where they are more than SIZE_SLACK_PX off `start`.
const offFrom = async (page, kind, start, when) => {
  const now = (await page.evaluate(controlHeights))[kind];
  return now.length === start.length && now.every((px, i) => Math.abs(px - start[i]) <= SIZE_SLACK_PX)
    ? []
    : [`${when}: ${now.join(' ')}`];
};
// Safari grew the plates of a redrawn bar to the height of their labels broken a letter to a line, and a click put a
// row back part of the way: clicks and Next plays in turn, and every plate keeps its 44 px.
const platesHoldTheirSize = async (page, h) => {
  await quickGame(page, h);
  const start = (await page.evaluate(controlHeights)).plates;
  h.check(
    start.length === TACTIC_KEYS.length + PACE_KEYS.length &&
      start.every(px => Math.abs(px - MIN_TARGET_PX) <= SIZE_SLACK_PX),
    `the six plates start ${MIN_TARGET_PX} px high (${start.join(' ')})`,
  );
  const off = [];
  for (let i = 1; i <= REDRAWS; i++) {
    await page.click(`#app .pk-opt[data-key="${TACTIC_KEYS[i % TACTIC_KEYS.length]}"]`);
    off.push(...(await offFrom(page, 'plates', start, `system ${i}`)));
    await page.click(`#app .pk-opt[data-key="${PACE_KEYS[i % PACE_KEYS.length]}"]`);
    off.push(...(await offFrom(page, 'plates', start, `tempo ${i}`)));
    await nextPlay(page, sel => page.click(sel));
    off.push(...(await offFrom(page, 'plates', start, `Next play ${i}`)));
  }
  h.check(
    off.length === 0,
    `through ${REDRAWS} rounds of a system, a tempo and Next play the plates stay ${start.join(' ')} px high (${off.join('; ')})`,
  );
};

export const scenarios = [
  {
    name: 'picker: in Safari’s engine the live game’s plates keep their height through clicks and Next play',
    viewport: OWNER_LAPTOP,
    browser: 'webkit',
    save: 'live',
    settings: MOVING,
    run: platesHoldTheirSize,
  },
  {
    name: 'picker: in Chrome the live game’s plates keep their height through clicks and Next play',
    viewport: OWNER_LAPTOP,
    save: 'live',
    settings: MOVING,
    run: platesHoldTheirSize,
  },
  {
    name: 'picker: in Safari’s engine the phone’s system and tempo triggers keep their height through choices and Next play',
    viewport: PHONE,
    touch: true,
    browser: 'webkit',
    save: 'live',
    settings: MOVING,
    run: async (page, h) => {
      await quickGame(page, h);
      const start = (await page.evaluate(controlHeights)).triggers;
      h.check(
        start.length === 2 && start.every(px => px >= MIN_TARGET_PX),
        `the two triggers start at least ${MIN_TARGET_PX} px high (${start.join(' ')})`,
      );
      const off = [];
      for (let i = 1; i <= REDRAWS; i++) {
        for (const [id, keys] of [
          ['tactic', TACTIC_KEYS],
          ['pace', PACE_KEYS],
        ]) {
          await page.tap(`#${id}-drop`);
          await page.waitForSelector('#modal.sheet[open] .pk-sheet');
          await page.tap(`#modal .pk-item[data-key="${keys[i % keys.length]}"]`);
          await page.waitForSelector('#modal', { state: 'hidden' });
          off.push(...(await offFrom(page, 'triggers', start, `${id} ${i}`)));
        }
        await nextPlay(page, sel => page.tap(sel));
        off.push(...(await offFrom(page, 'triggers', start, `Next play ${i}`)));
      }
      h.check(
        off.length === 0,
        `through ${REDRAWS} rounds of choices and Next play the triggers stay ${start.join(' ')} px high (${off.join('; ')})`,
      );
    },
  },
  {
    name: 'picker: in the live game a click on a system or tempo plate changes the save, and the highlight slides there',
    viewport: DESKTOP,
    save: 'live',
    settings: MOVING,
    run: async (page, h) => {
      await liveGame(page, h);
      const start = await page.evaluate(rowNow, 'tactic');
      h.check(start.role === 'radiogroup' && start.named, 'the system is a named radiogroup');
      h.check(
        start.value === 'balanced' &&
          start.checked.join() === 'balanced' &&
          start.tabbable.join() === 'balanced',
        `it starts on the match's system, alone in the Tab order (${JSON.stringify(start)})`,
      );
      h.check(
        await page.evaluate(() => !document.querySelector('#app select')),
        'no native select is left on the page',
      );
      h.check(
        await page.evaluate(() => !document.querySelector('#tactic-drop').checkVisibility()),
        'the phone’s stand-in trigger does not show on a laptop',
      );

      await page.click('#app .pk-opt[data-key="pressure"]');
      const moving = await page.evaluate(slides);
      h.check(
        moving.length === 1 && moving[0].key === 'pressure' && moving[0].ms <= SLIDE_MS,
        `the highlight slides to the new plate within ${SLIDE_MS} ms (${JSON.stringify(moving)})`,
      );
      const picked = await page.evaluate(rowNow, 'tactic');
      h.check(
        picked.value === 'pressure' &&
          picked.checked.join() === 'pressure' &&
          picked.tabbable.join() === 'pressure',
        `Pressure is the one checked plate (${JSON.stringify(picked)})`,
      );
      h.check(picked.desc && picked.desc !== start.desc, `its line shows under the name (${picked.desc})`);
      h.check(
        (await page.evaluate(savedMatch, SAVE_KEY)).tactic === 'pressure',
        'the saved match plays Pressure defense',
      );

      await page.click('#app .pk-opt[data-key="fast"]');
      const tempo = await page.evaluate(rowNow, 'pace');
      h.check(
        tempo.value === 'fast' && tempo.checked.join() === 'fast',
        `the tempo is Fast break (${JSON.stringify(tempo)})`,
      );
      const saved = await page.evaluate(savedMatch, SAVE_KEY);
      h.check(
        saved.pace === 'fast' && saved.tactic === 'pressure',
        `and the save has both (${saved.tactic}, ${saved.pace})`,
      );
      await h.idle();

      // the next play redraws the bar from the save: the choices stand
      await page.click('#app [data-action="step"]');
      await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).match?.possession > 10, SAVE_KEY);
      const after = [await page.evaluate(rowNow, 'tactic'), await page.evaluate(rowNow, 'pace')];
      h.check(
        after[0].checked.join() === 'pressure' && after[1].checked.join() === 'fast',
        `after the next play the plates still show them (${after[0].checked}, ${after[1].checked})`,
      );
    },
  },
  {
    name: 'picker: the arrow keys choose a system in the live game, Space and Enter choose the focused plate, and Space is not Next play',
    viewport: DESKTOP,
    save: 'live',
    settings: MOVING,
    run: async (page, h) => {
      await liveGame(page, h);
      await page.focus('#app .pk-opt[data-key="balanced"]');
      await page.keyboard.press('ArrowRight');
      let now = await page.evaluate(rowNow, 'tactic');
      h.check(
        now.checked.join() === 'zone' && now.focused === 'zone' && now.tabbable.join() === 'zone',
        `→ moves to Zone and chooses it (${JSON.stringify(now)})`,
      );
      h.check((await page.evaluate(savedMatch, SAVE_KEY)).tactic === 'zone', 'the saved match plays Zone');
      h.check(
        await page.evaluate(
          () =>
            getComputedStyle(document.activeElement).outlineStyle !== 'none' &&
            parseFloat(getComputedStyle(document.activeElement).outlineWidth) >= 2,
        ),
        'the focused plate has a ring',
      );

      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowRight');
      now = await page.evaluate(rowNow, 'tactic');
      h.check(
        now.checked.join() === 'balanced' && now.focused === 'balanced',
        `↓ ↓ → goes on through the row and wraps to Balanced (${JSON.stringify(now)})`,
      );
      await page.keyboard.press('ArrowLeft');
      now = await page.evaluate(rowNow, 'tactic');
      h.check(
        now.checked.join() === 'perimeter' && now.focused === 'perimeter',
        `← wraps back to the last plate (${JSON.stringify(now)})`,
      );
      h.check((await page.evaluate(savedMatch, SAVE_KEY)).tactic === 'perimeter', 'and the save follows');

      // Space and Enter on a focused plate that is not the choice (a screen reader's own cursor can stand there)
      await page.focus('#app .pk-opt[data-key="zone"]');
      await page.keyboard.press('Space');
      now = await page.evaluate(rowNow, 'tactic');
      h.check(now.checked.join() === 'zone', `Space chooses the focused plate (${now.checked})`);
      await page.focus('#app .pk-opt[data-key="fast"]');
      await page.keyboard.press('Enter');
      const pace = await page.evaluate(rowNow, 'pace');
      h.check(pace.checked.join() === 'fast', `Enter does too (${pace.checked})`);
      const saved = await page.evaluate(savedMatch, SAVE_KEY);
      h.check(
        saved.tactic === 'zone' && saved.pace === 'fast' && saved.possession === 10,
        `the save has them, and no key played a possession (${saved.tactic}, ${saved.pace}, possession ${saved.possession})`,
      );
      // Tab leaves the row in one step: the row is one stop
      await page.focus('#app .pk-opt[data-key="zone"]');
      await page.keyboard.press('Tab');
      h.check(
        await page.evaluate(() => document.activeElement?.closest('.pk-seg')?.dataset.picker === 'pace'),
        'Tab goes from the system straight to the tempo',
      );
    },
  },
  {
    name: 'picker: under reduced motion the choice changes with no slide',
    viewport: DESKTOP,
    save: 'live',
    media: { reducedMotion: 'reduce' },
    run: async (page, h) => {
      await liveGame(page, h);
      await page.click('#app .pk-opt[data-key="perimeter"]');
      const now = await page.evaluate(rowNow, 'tactic');
      h.check(now.checked.join() === 'perimeter', `the plate is chosen (${now.checked})`);
      h.check((await page.evaluate(slides)).length === 0, 'and nothing slides (the system setting)');
      await h.settings({ reducedMotion: true });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.click('#app .pk-opt[data-key="zone"]');
      h.check((await page.evaluate(slides)).length === 0, 'nor with the game’s own Reduced motion on');
      h.check((await page.evaluate(savedMatch, SAVE_KEY)).tactic === 'zone', 'the save still follows');
    },
  },
  {
    name: 'picker: on a phone the live game’s system and tempo are two triggers side by side that open as a sheet, and the bar stays close under the gym',
    viewport: PHONE,
    touch: true,
    save: 'live',
    run: async (page, h) => {
      await liveGame(page, h);
      const bar = await page.evaluate(phoneBar);
      h.check(
        bar.height <= MAIN_PHONE_BAR_PX + PHONE_BAR_ROOM_PX,
        `the controls are at most ${PHONE_BAR_ROOM_PX} px taller than the ${MAIN_PHONE_BAR_PX} px they were with selects (${bar.height} px)`,
      );
      h.log(
        `the live controls are ${bar.height} px high (${bar.height - MAIN_PHONE_BAR_PX} px more than with selects)`,
      );
      h.check(!bar.platesShown, 'the rows of plates are a laptop’s: none shows');
      h.check(
        bar.triggers.length === 2 &&
          bar.triggers[0].top === bar.triggers[1].top &&
          bar.triggers[0].right <= bar.triggers[1].left,
        `the system and the tempo are two triggers side by side (${JSON.stringify(bar.triggers)})`,
      );
      h.check(
        bar.triggers.map(t => t.name).join() === 'System,Tempo' && bar.triggers.every(t => t.nameAbove),
        `each has its name over it (${bar.triggers.map(t => t.name)})`,
      );
      h.check(
        bar.triggers.map(t => t.shown).join() === 'Balanced,Steady',
        `and shows the choice (${bar.triggers.map(t => t.shown)})`,
      );
      h.check(bar.wide <= 1, `the page is no wider than the phone (${bar.wide}px)`);
      h.check(
        bar.watch.whole && bar.watch.onTop && bar.watch.height >= MIN_TARGET_PX,
        `Watch live can be reached: whole on screen with the page at its foot, nothing over it (${JSON.stringify(bar.watch)})`,
      );
      h.check(bar.barWhole, 'and the whole bar is on screen at once');
      h.check(
        bar.lastRow?.beside && bar.lastRow.level,
        `Timeout and Skip quarter stand side by side in its last row, level (${JSON.stringify(bar.lastRow)})`,
      );
      const small = await h.targets('#app .right-rail');
      h.check(small.length === 0, `no control of the bar is under 44 px (${small.join('; ')})`);

      // the system: a tap opens the sheet of plates, each with its line; a tap on one saves it
      await page.tap('#tactic-drop');
      await page.waitForSelector('#modal.sheet[open] .pk-sheet');
      await h.idle();
      let now = await page.evaluate(listNow, 'tactic-drop');
      h.check(now.role === 'combobox' && now.named, 'the trigger is a named combobox');
      h.check(now.sheetOpen && !now.popOpen, 'a tap opens the sheet');
      h.check(
        now.focusOnList && now.active === 'balanced',
        `its list has the focus, on the choice (${now.active})`,
      );
      const sheet = await page.evaluate(() => ({
        title: document.querySelector('#modal h1')?.textContent,
        lines: [...document.querySelectorAll('#modal .pk-item')].map(
          r => r.querySelector('.pk-line')?.textContent ?? '',
        ),
        heights: [...document.querySelectorAll('#modal .pk-item')].map(r =>
          Math.round(r.getBoundingClientRect().height),
        ),
      }));
      h.check(sheet.title === 'System', `the sheet is named after the row (${sheet.title})`);
      h.check(
        sheet.lines.length === 4 && sheet.lines.every(Boolean),
        `each of the four plates has its line (${sheet.lines.length}: ${sheet.lines[1]})`,
      );
      h.check(
        sheet.heights.every(px => px >= 48),
        `the plates are large (${sheet.heights} px)`,
      );
      const rows = await h.targets();
      h.check(rows.length === 0, `nothing in the sheet is under 44 px (${rows.join('; ')})`);
      await page.tap('#modal .pk-item[data-key="pressure"]');
      await page.waitForSelector('#modal', { state: 'hidden' });
      now = await page.evaluate(listNow, 'tactic-drop');
      h.check(
        now.value === 'pressure' && now.shown === 'Pressure defense',
        `the trigger shows the pick (${now.shown})`,
      );
      h.check(
        (await page.evaluate(rowNow, 'tactic')).value === 'pressure',
        'the row’s own value follows, so the game reads the same id',
      );
      h.check(
        (await page.evaluate(savedMatch, SAVE_KEY)).tactic === 'pressure',
        'and the saved match plays Pressure defense',
      );

      // the tempo, by the keys: Enter opens, ↓ moves, Enter takes, and focus is back on the trigger
      await page.focus('#pace-drop');
      await page.keyboard.press('Enter');
      await page.waitForSelector('#modal.sheet[open] .pk-sheet');
      await page.keyboard.press('ArrowDown');
      now = await page.evaluate(listNow, 'pace-drop');
      h.check(now.active === 'fast', `↓ moves to Fast break (${now.active})`);
      await page.keyboard.press('Enter');
      await page.waitForSelector('#modal', { state: 'hidden' });
      await page.waitForFunction(() => document.activeElement?.id === 'pace-drop');
      now = await page.evaluate(listNow, 'pace-drop');
      h.check(now.value === 'fast' && now.shown === 'Fast break', `Enter takes it (${now.shown})`);
      h.check(now.focusOnTrigger, 'focus is back on the trigger');
      const saved = await page.evaluate(savedMatch, SAVE_KEY);
      h.check(
        saved.pace === 'fast' && saved.tactic === 'pressure',
        `the save has both (${saved.tactic}, ${saved.pace})`,
      );

      // Esc closes the sheet and changes nothing
      await page.tap('#tactic-drop');
      await page.waitForSelector('#modal.sheet[open] .pk-sheet');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#modal', { state: 'hidden' });
      await page.waitForFunction(() => document.activeElement?.id === 'tactic-drop');
      h.check(
        (await page.evaluate(savedMatch, SAVE_KEY)).tactic === 'pressure',
        'Esc closes it with focus back and the choice as it was',
      );

      // the next play redraws the bar from the save, and the phone on its side keeps the triggers
      await page.tap('#app [data-action="step"]');
      await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).match?.possession > 10, SAVE_KEY);
      const after = await page.evaluate(phoneBar);
      h.check(
        after.triggers.map(t => t.shown).join() === 'Pressure defense,Fast break',
        `after the next play the triggers still show them (${after.triggers.map(t => t.shown)})`,
      );
      const turned = await h.rotate();
      const side = await page.evaluate(phoneBar);
      h.check(
        turned.mode === 'compact' && side.triggers.length === 2 && !side.platesShown && side.wide <= 1,
        `on its side the phone keeps the two triggers (${turned.mode}, ${side.triggers.length}, ${side.wide}px wide)`,
      );
    },
  },
  {
    name: 'picker: once the match is over the system and tempo are off and one line under them says why',
    viewport: DESKTOP,
    save: 'live',
    run: async (page, h) => {
      await liveGame(page, h);
      h.check(
        await page.evaluate(() => !document.getElementById('live-plan-why')),
        'while the game is on there is no such line',
      );
      await page.evaluate(endTheMatch);
      const rows = [await page.evaluate(rowNow, 'tactic'), await page.evaluate(rowNow, 'pace')];
      h.check(
        rows[0].disabled === 4 && rows[1].disabled === 2 && rows[0].checked.join() === 'balanced',
        `with only the final play on screen every plate is off, the choice still showing (${rows[0].disabled}, ${rows[1].disabled})`,
      );
      const why = await page.evaluate(planWhyNow);
      h.check(why.text === PLAN_WHY && why.shown, `the line says why ("${why.text}")`);
      h.check(why.under, 'under the two rows');
      h.check(
        why.describes.length === 2 && why.describes.every(Boolean) && why.groupsOff,
        'and describes both rows, which say they are disabled',
      );
      const before = await page.evaluate(k => localStorage.getItem(k), SAVE_KEY);
      await page.click('#app .pk-opt[data-key="zone"]', { force: true });
      h.check(
        (await page.evaluate(rowNow, 'tactic')).checked.join() === 'balanced' &&
          (await page.evaluate(k => localStorage.getItem(k), SAVE_KEY)) === before,
        'a click on a plate changes nothing',
      );
    },
  },
  {
    name: 'picker: on a phone the final play’s two triggers are off, with the line under them',
    viewport: PHONE,
    touch: true,
    save: 'live',
    run: async (page, h) => {
      await liveGame(page, h);
      await page.evaluate(endTheMatch);
      const bar = await page.evaluate(phoneBar),
        why = await page.evaluate(planWhyNow);
      h.check(
        bar.triggers.length === 2 && why.triggersOff,
        `both triggers are disabled (${bar.triggers.map(t => t.shown)})`,
      );
      h.check(
        why.text === PLAN_WHY && why.shown && why.under,
        `the line under them says why ("${why.text}")`,
      );
      h.check(why.triggersDescribed, 'and describes each trigger');
      h.check(bar.wide <= 1, `the page is no wider than the phone (${bar.wide}px)`);
      await page.tap('#tactic-drop', { force: true });
      h.check(
        await page.evaluate(() => !document.querySelector('#modal[open]')),
        'a tap on a trigger opens nothing',
      );
    },
  },
  {
    name: 'picker: the Jerseys player list opens by its trigger, takes the arrows, Home, End and typeahead, and Esc closes it with focus back',
    viewport: DESKTOP,
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      h.check(await h.open('locker'), 'Jerseys opens');
      await page.waitForSelector('#app #jersey-player');
      const closed = await page.evaluate(listNow, 'jersey-player');
      h.check(
        closed.role === 'combobox' && closed.named && closed.expanded === 'false' && !closed.popOpen,
        `the list is a named combobox, closed (${closed.expanded})`,
      );
      h.check(closed.keys.length === 12, `it holds the roster (${closed.keys.length} players)`);
      h.check(closed.selected.join() === closed.value, `its value is the chosen row (${closed.value})`);

      await page.focus('#jersey-player');
      await page.keyboard.press('Enter');
      const opening = await page.evaluate(listNow, 'jersey-player');
      h.check(opening.expanded === 'true' && opening.popOpen, 'Enter opens the panel');
      h.check(
        opening.popMs.length === 1 && opening.popMs[0] <= DROP_MS,
        `it opens within ${DROP_MS} ms (${opening.popMs})`,
      );
      await h.idle();
      const open = await page.evaluate(listNow, 'jersey-player');
      // under the trigger where there is room; in this window there is not: the chooser stands beside the equipped kit,
      // under the wall (scripts/e2e/jerseys.mjs has it there, in view without scrolling), at the window's foot
      h.check(
        open.onScreen &&
          (open.below ||
            (open.over && open.roomBelow < OPENS_OVER_UNDER_PX && open.roomAbove > open.roomBelow)),
        `it stands by the trigger, inside the window: under it, or over it with too little room under it (${open.box}; ${open.roomBelow} px under the trigger)`,
      );
      h.check(open.active === closed.value, `the keys start on the chosen player (${open.active})`);
      h.check(open.focusOnTrigger, 'focus stays on the trigger, which points at the row');

      await page.keyboard.press('ArrowDown');
      let now = await page.evaluate(listNow, 'jersey-player');
      h.check(
        now.active === now.keys[now.keys.indexOf(closed.value) + 1],
        `↓ moves to the next row (${now.activeText})`,
      );
      await page.keyboard.press('End');
      now = await page.evaluate(listNow, 'jersey-player');
      h.check(now.active === now.keys.at(-1) && now.activeSeen, `End goes to the last (${now.activeText})`);
      await page.keyboard.press('Home');
      now = await page.evaluate(listNow, 'jersey-player');
      h.check(now.active === now.keys[0], `Home to the first (${now.activeText})`);

      // typeahead: a name, then (after a pause) a jersey number
      await page.keyboard.type('no');
      now = await page.evaluate(listNow, 'jersey-player');
      h.check(now.activeText?.startsWith('no'), `typing "no" finds a Noah (${now.activeText})`);
      await page.waitForTimeout(TYPEAHEAD_PAUSE_MS);
      await page.keyboard.type('34');
      now = await page.evaluate(listNow, 'jersey-player');
      h.check(now.activeText?.endsWith('|34'), `typing 34 finds number 34 (${now.activeText})`);
      h.check(
        await page.evaluate(() => !document.querySelector('#modal[open]')),
        'no typed letter or digit was a shortcut (no dialog opened)',
      );

      await page.keyboard.press('Escape');
      now = await page.evaluate(listNow, 'jersey-player');
      h.check(now.expanded === 'false' && !now.popOpen, 'Esc closes the panel');
      h.check(now.focusOnTrigger, 'and focus is back on the trigger');
      h.check(now.value === closed.value, `the choice is as it was (${now.value})`);

      // a choice: ↓ opens, typing finds, Enter takes
      await page.keyboard.press('ArrowDown');
      await page.keyboard.type('liam');
      await page.keyboard.press('Enter');
      now = await page.evaluate(listNow, 'jersey-player');
      h.check(!now.popOpen && now.focusOnTrigger, 'Enter takes the row and closes, focus on the trigger');
      h.check(
        now.shown.includes("Liam O'Hare") && now.selected.join() === now.value,
        `the trigger shows him (${now.shown})`,
      );
      h.check(
        (await page.evaluate(() => window.__kangsJerseys.shows().number)) === 35,
        'and the jerseys carry his number',
      );

      // a click on the trigger and on a row, and the page's arrows keep the trigger in step
      await page.click('#jersey-player');
      await page.click('#jersey-player-pop .pk-item[data-key="0"]');
      now = await page.evaluate(listNow, 'jersey-player');
      h.check(now.value === '0' && !now.popOpen, `a click on a row takes it (${now.shown})`);
      await page.click('#app [data-action="jersey-step"][data-step="1"]');
      now = await page.evaluate(listNow, 'jersey-player');
      h.check(
        now.value === '1' && now.shown.includes('Faris Alamran'),
        `the next arrow moves the trigger on (${now.shown})`,
      );

      // a press outside closes it without choosing
      await page.click('#jersey-player');
      await page.mouse.click(40, 500);
      now = await page.evaluate(listNow, 'jersey-player');
      h.check(!now.popOpen && now.value === '1', 'a press outside closes it and changes nothing');
    },
  },
  {
    name: 'picker: with little room under it the Jerseys list stays inside the window',
    viewport: SHORT,
    save: 'mid',
    run: async (page, h) => {
      h.check(await h.open('locker'), 'Jerseys opens');
      await page.locator('#jersey-player').scrollIntoViewIfNeeded();
      await page.click('#jersey-player');
      await h.idle();
      const open = await page.evaluate(listNow, 'jersey-player');
      h.check(open.popOpen && open.onScreen, `the panel is whole inside the window (${open.box})`);
      await page.keyboard.press('End');
      const end = await page.evaluate(listNow, 'jersey-player');
      h.check(end.activeSeen, 'and its last row can be reached');

      // a window that only changes height (a tablet's address bar) keeps the panel, placed again; a new width closes it
      const [width, height] = SHORT,
        frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      h.check(!open.below, 'with this little room it opened over the trigger');
      await page.setViewportSize({ width, height: height + ROOM_BELOW_PX });
      await page.waitForFunction(h => innerHeight === h, height + ROOM_BELOW_PX);
      await page.evaluate(frames);
      await h.idle(); // placed under the trigger, the panel drops in again
      const taller = await page.evaluate(listNow, 'jersey-player');
      h.check(
        taller.popOpen && taller.onScreen,
        `a taller window keeps the panel open and whole (${taller.box})`,
      );
      h.check(
        taller.roomBelow >= OPENS_OVER_UNDER_PX,
        `the taller window leaves room under the trigger (${taller.roomBelow} px; ROOM_BELOW_PX for this page)`,
      );
      h.check(
        taller.below,
        `placed again, under the trigger now there is room (${open.box} to ${taller.box})`,
      );
      await page.setViewportSize({ width: width - 120, height: height + ROOM_BELOW_PX });
      await page.waitForFunction(w => innerWidth === w, width - 120);
      await page.evaluate(frames);
      const narrower = await page.evaluate(listNow, 'jersey-player');
      h.check(!narrower.popOpen && narrower.expanded === 'false', 'a narrower window closes it');

      // Tab with the list gone closes the panel and throws nothing
      await page.click('#jersey-player');
      await page.evaluate(() => document.getElementById('jersey-player-list').remove());
      await page.keyboard.press('Tab');
      h.check(
        await page.evaluate(
          () => document.getElementById('jersey-player').getAttribute('aria-expanded') === 'false',
        ),
        'Tab with the list gone only closes the panel (a script error would fail this scenario)',
      );
    },
  },
  {
    name: 'picker: Gear’s player list finds a player by typing, Tab takes the row, and the loadout follows',
    viewport: DESKTOP,
    save: 'mid',
    run: async (page, h) => {
      h.check(await h.open('gear'), 'Gear opens');
      await page.focus('#gear-player');
      await page.keyboard.type('15');
      let now = await page.evaluate(listNow, 'gear-player');
      h.check(
        now.popOpen && now.activeText?.endsWith('|15'),
        `typing at the closed list opens it on #15 (${now.activeText})`,
      );
      await page.keyboard.press('Escape');
      now = await page.evaluate(listNow, 'gear-player');
      h.check(
        !now.popOpen && now.focusOnTrigger && now.value === '0',
        'Esc closes it, focus on the trigger, nothing chosen',
      );

      await page.keyboard.press('Space');
      now = await page.evaluate(listNow, 'gear-player');
      h.check(now.popOpen, 'Space opens it');
      // a space typed inside a word is part of it; after a pause it takes the row again
      await page.keyboard.type('noah c');
      now = await page.evaluate(listNow, 'gear-player');
      h.check(
        now.popOpen && now.activeText?.startsWith('noah citron'),
        `typing "noah c" goes on to Noah Citron, the space typed as part of the name (${now.activeText})`,
      );
      await page.waitForTimeout(TYPEAHEAD_PAUSE_MS);
      await page.keyboard.press('Space');
      await page.waitForFunction(() =>
        document.querySelector('#app .gear-loadout h2')?.textContent.includes('Noah Citron'),
      );
      now = await page.evaluate(listNow, 'gear-player');
      h.check(now.value === '7' && !now.popOpen, `after a pause Space takes the row (${now.shown})`);
      await page.keyboard.press('Space');
      await page.keyboard.type('malhar');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() =>
        document.querySelector('#app .gear-loadout h2')?.textContent.includes('Malhar'),
      );
      now = await page.evaluate(listNow, 'gear-player');
      h.check(
        now.value === '4' && now.shown.includes('Malhar Pawar'),
        `Enter takes Malhar Pawar (${now.shown})`,
      );
      h.check(now.focusOnTrigger && !now.popOpen, 'the page redraws closed, with focus on the trigger');
      h.check((await page.textContent('#app .gear-shop')).includes('Malhar Pawar'), 'the shop equips on him');

      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Tab');
      await page.waitForFunction(() =>
        document.querySelector('#app .gear-loadout h2')?.textContent.includes('Nadav'),
      );
      now = await page.evaluate(listNow, 'gear-player');
      h.check(now.value === '5' && !now.popOpen, `Tab takes the row the keys are on (${now.shown})`);
    },
  },
  {
    name: 'picker: on a phone the player lists open as a bottom sheet',
    viewport: PHONE,
    touch: true,
    save: 'mid',
    run: async (page, h) => {
      h.check(await h.open('locker'), 'Jerseys opens');
      await page.locator('#jersey-player').scrollIntoViewIfNeeded();
      const small = await h.targets('#app .jersey-picker');
      h.check(small.length === 0, `the trigger and its arrows are 44 px (${small.join('; ')})`);
      await page.tap('#jersey-player');
      await page.waitForSelector('#modal.sheet[open] .pk-sheet');
      const opening = await page.evaluate(() =>
        document
          .querySelector('#modal')
          .getAnimations()
          .map(a => a.effect.getComputedTiming().duration),
      );
      h.check(
        opening.length === 1 && opening[0] <= DROP_MS,
        `the sheet opens within ${DROP_MS} ms (${opening})`,
      );
      await h.idle();
      let now = await page.evaluate(listNow, 'jersey-player');
      h.check(now.sheetOpen && !now.popOpen, 'a tap opens the sheet, not the panel');
      h.check(
        now.focusOnList && now.active === now.value,
        `its list has the focus, on the chosen player (${now.active})`,
      );
      const sheet = await page.evaluate(() => {
        const r = document.querySelector('#modal').getBoundingClientRect();
        return {
          bottom: Math.round(r.bottom),
          width: Math.round(r.width),
          title: document.querySelector('#modal h1')?.textContent,
        };
      });
      h.check(
        sheet.bottom === 844 && sheet.width === 390,
        `it lies along the bottom edge (${JSON.stringify(sheet)})`,
      );
      h.check(sheet.title === 'Name and number on the jerseys', `under the list's own name (${sheet.title})`);
      const rows = await h.targets();
      h.check(rows.length === 0, `every row is 44 px or more (${rows.join('; ')})`);
      h.check(
        await page.evaluate(
          () =>
            new Set([...document.querySelectorAll('[id]')].map(e => e.id)).size ===
            document.querySelectorAll('[id]').length,
        ),
        'the sheet’s copies repeat no id of the page',
      );

      await page.tap('#modal .pk-item[data-key="6"]');
      await page.waitForSelector('#modal', { state: 'hidden' });
      now = await page.evaluate(listNow, 'jersey-player');
      h.check(
        now.value === '6' && now.shown.includes('Noah Torgenrud'),
        `a tap on a row takes it (${now.shown})`,
      );
      h.check(
        (await page.evaluate(() => window.__kangsJerseys.shows().number)) === 15,
        'and the jerseys carry his number',
      );

      // the keys in the sheet, and Esc closes it with focus back
      await page.tap('#jersey-player');
      await page.waitForSelector('#modal.sheet[open] .pk-sheet');
      await page.keyboard.type('ryan');
      now = await page.evaluate(listNow, 'jersey-player');
      h.check(
        now.activeText?.startsWith('ryan') && now.activeSeen,
        `typing finds a row in the sheet (${now.activeText})`,
      );
      await page.keyboard.press('Escape');
      await page.waitForSelector('#modal', { state: 'hidden' });
      await page.waitForFunction(() => document.activeElement?.id === 'jersey-player');
      now = await page.evaluate(listNow, 'jersey-player');
      h.check(now.value === '6' && now.focusOnTrigger, 'Esc closes it, focus on the trigger, nothing chosen');

      // Gear's list, whose choice redraws the page
      h.check(await h.open('gear'), 'Gear opens');
      await page.tap('#gear-player');
      await page.waitForSelector('#modal.sheet[open] .pk-sheet');
      await page.keyboard.press('End');
      await page.keyboard.press('Enter');
      await page.waitForSelector('#modal', { state: 'hidden' });
      await page.waitForFunction(() =>
        document.querySelector('#app .gear-loadout h2')?.textContent.includes('Liam'),
      );
      now = await page.evaluate(listNow, 'gear-player');
      h.check(now.value === '11', `End and Enter take the last player (${now.shown})`);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      h.check(wide <= 1, `the page is no wider than the phone (${wide}px)`);
    },
  },
  {
    name: 'picker: Settings’ choices still apply: graphics, playback speed, colour vision and the coach’s tips',
    viewport: DESKTOP,
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      await openSettings(page, 'accessibility');
      h.check(
        await page.evaluate(() => !document.querySelector('#modal select')),
        'no native select is left in Settings',
      );
      let row = await page.evaluate(rowNow, 's-a11y.graphics');
      h.check(row.role === 'radiogroup' && row.named, 'Graphics quality is a named radiogroup');
      h.check(row.checked.join() === 'medium', `it shows the stored level (${row.checked})`);

      await page.click('#modal .pk-opt[data-fk="select:a11y.graphics:low"]');
      row = await page.evaluate(rowNow, 's-a11y.graphics');
      h.check(
        row.checked.join() === 'low' && row.focused === 'low',
        `a click chooses Low and keeps the focus on it (${JSON.stringify(row)})`,
      );
      h.check((await page.evaluate(storedSettings)).a11y.graphics === 'low', 'the setting is stored');
      await page.waitForFunction(() => document.documentElement.classList.contains('gfx-low'));
      h.check(true, 'and applies at once (the page is on Low graphics)');

      await page.focus('#modal .pk-opt[data-fk="select:a11y.playbackSpeed:1"]');
      await page.keyboard.press('ArrowLeft');
      row = await page.evaluate(rowNow, 's-a11y.playbackSpeed');
      h.check(
        row.checked.join() === '0.75' && row.focused === '0.75',
        `← chooses 75% and the focus follows the redraw (${JSON.stringify(row)})`,
      );
      h.check((await page.evaluate(storedSettings)).a11y.playbackSpeed === 0.75, 'stored as the number 0.75');
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowLeft');
      row = await page.evaluate(rowNow, 's-a11y.playbackSpeed');
      h.check(row.checked.join() === '1', `← ← wraps round to 100% (${row.checked})`);
      h.check((await page.evaluate(storedSettings)).a11y.playbackSpeed === 1, 'stored as 1');

      await page.click('#modal .pk-opt[data-fk="select:a11y.colorBlindMode:deuteranopia"]');
      h.check(
        (await page.evaluate(storedSettings)).a11y.colorBlindMode === 'deuteranopia',
        'colour-vision correction is stored',
      );
      h.check(
        await page.evaluate(() => document.documentElement.style.filter.includes('deuteranopia')),
        'and applied to the page',
      );
      await page.click('#modal .pk-opt[data-fk="select:a11y.players:classic"]');
      h.check((await page.evaluate(storedSettings)).a11y.players === 'classic', 'the player models too');

      await page.click('#modal [data-s-tab="game"]');
      await page.click('#modal .pk-opt[data-fk="select:prefs.tips:tips"]');
      row = await page.evaluate(rowNow, 's-prefs.tips');
      h.check(row.checked.join() === 'tips', `the coach's tips are Tips only (${row.checked})`);
      h.check((await page.evaluate(storedSettings)).prefs.tips === 'tips', 'stored');
    },
  },
  {
    name: 'picker: on a phone Settings’ plates are 44 px and a row of four stands two by two',
    viewport: PHONE,
    touch: true,
    save: 'mid',
    run: async (page, h) => {
      await openSettings(page, 'accessibility');
      for (const [id, columns] of [
        ['s-a11y.colorBlindMode', 2],
        ['s-a11y.playbackSpeed', 3],
        ['s-a11y.graphics', 2],
        ['s-a11y.players', 2],
      ]) {
        const size = await page.evaluate(plateSizes, [id, MIN_TARGET_PX]);
        h.check(size.small.length === 0, `${id}: every plate is 44 px or more (${size.small})`);
        h.check(size.columns === columns, `${id}: ${columns} columns (${size.columns})`);
      }
      const wide = await page.evaluate(() => {
        const p = document.querySelector('#modal .spanel');
        return p.scrollWidth - p.clientWidth;
      });
      h.check(wide <= 1, `the panel does not scroll sideways (${wide}px)`);
    },
  },
  {
    name: 'picker: in high contrast the choice is the white plate with black words, and the others a white ring on black',
    viewport: DESKTOP,
    save: 'live',
    settings: { highContrast: true },
    run: async (page, h) => {
      await liveGame(page, h);
      const on = await page.evaluate(plateLook, '#app .pk-opt[aria-checked="true"]'),
        off = await page.evaluate(plateLook, '#app .pk-opt[aria-checked="false"]');
      h.check(
        on.fill === 'rgb(255, 255, 255)' && on.ink === 'rgb(0, 0, 0)',
        `the choice: black on white (${on.ink} on ${on.fill})`,
      );
      h.check(
        off.fill === 'rgb(0, 0, 0)' && off.ink === 'rgb(255, 255, 255)' && off.edge === 'rgb(255, 255, 255)',
        `the others: white on black, ringed in white (${off.ink} on ${off.fill}, edge ${off.edge})`,
      );
    },
  },
  {
    name: 'picker: in forced colours the plates go and the system draws the choice',
    viewport: DESKTOP,
    save: 'live',
    media: { forcedColors: 'active' },
    run: async (page, h) => {
      await liveGame(page, h);
      const on = await page.evaluate(plateLook, '#app .pk-opt[aria-checked="true"]'),
        off = await page.evaluate(plateLook, '#app .pk-opt[aria-checked="false"]');
      h.check(!on.drawn && !off.drawn, 'no plate is drawn');
      h.check(on.adjust === 'none' && off.adjust !== 'none', 'the choice keeps its own colours: Highlight');
      const borders = await page.evaluate(() => {
        const cs = el => getComputedStyle(el);
        const [a, b] = ['true', 'false'].map(v =>
          document.querySelector(`#app .pk-opt[aria-checked="${v}"]`),
        );
        return { on: cs(a).backgroundColor, off: cs(b).backgroundColor, width: cs(b).borderTopWidth };
      });
      h.check(
        borders.on !== borders.off,
        `the choice is filled, the others are not (${borders.on} / ${borders.off})`,
      );
      h.check(
        parseFloat(borders.width) >= 2,
        `each plate keeps a border for the system to draw (${borders.width})`,
      );
    },
  },
];
