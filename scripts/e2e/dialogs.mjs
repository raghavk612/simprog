// Scenarios for the yes/no confirm (src/ui/confirm.js) in Chrome: answered, it leaves the page and gives focus back to
// what opened it at that moment, not on its close event, which Chrome fires a while later. Run on the title screen,
// whose Quit plate opens one.

// In the page: opens a confirm from the title's Quit plate, answers it with a script's press on `button` ('no' or
// 'yes'), and says what the page held right then, after the caller moved focus elsewhere, and once the close event
// has come; then the same with a second confirm opened as soon as the first was answered.
async function answerNow(button) {
  const { confirmDialog } = await import('/src/ui/confirm.js');
  const quit = document.querySelector('#app .tt-menu [data-action="quit"]'),
    settings = document.querySelector('#app .tt-menu [data-action="settings"]'),
    focusIs = el => document.activeElement === el,
    closeEvent = d => new Promise(r => d.addEventListener('close', r, { once: true }));
  quit.focus();
  const first = confirmDialog('first?'),
    d1 = document.querySelector('dialog.confirm-dlg[open]'),
    closed1 = closeEvent(d1);
  d1.querySelector(`[data-${button}]`).click();
  const now = {
    gone: !d1.isConnected,
    stray: document.querySelectorAll('dialog.confirm-dlg').length,
    onQuit: focusIs(quit),
  };
  await first;
  settings.focus(); // what the answer did next sent focus elsewhere
  await closed1;
  const moved = focusIs(settings);

  quit.focus();
  const again = confirmDialog('first?'),
    d2 = document.querySelector('dialog.confirm-dlg[open]'),
    closed2 = closeEvent(d2);
  d2.querySelector(`[data-${button}]`).click();
  await again;
  const second = confirmDialog('second?'),
    d3 = document.querySelector('dialog.confirm-dlg[open]');
  const only = [...document.querySelectorAll('dialog.confirm-dlg [data-yes]')].every(b => d3.contains(b));
  await closed2;
  const kept = d3.contains(document.activeElement);
  d3.querySelector('[data-no]').click();
  await second;
  return { ...now, moved, only, kept, back: focusIs(quit) };
}

export const scenarios = ['no', 'yes'].map(button => ({
  name: `dialog: a confirm answered ${button} leaves the page and gives focus back at once, and its late close event takes nothing`,
  viewport: [1280, 800],
  at: 'title',
  save: 'mid',
  run: async (page, h) => {
    const r = await page.evaluate(answerNow, button);
    h.check(r.gone && r.stray === 0, `the answered confirm has left the page (${JSON.stringify(r)})`);
    h.check(r.onQuit, 'focus is back on Quit, which opened it, as it is answered');
    h.check(r.moved, 'focus the caller moved on afterwards stays there when the close event comes');
    h.check(r.only, 'a second confirm opened right away is the only one whose Yes a selector finds');
    h.check(r.kept, 'and keeps its focus when the first one’s close event comes');
    h.check(r.back, 'answered, it gives focus back to Quit too');

    // by the keyboard: Escape cancels and Quit has focus again
    await page.focus('#app .tt-menu [data-action="quit"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('dialog.confirm-dlg[open]');
    await page.keyboard.press('Escape');
    const esc = await page.evaluate(() => ({
      gone: !document.querySelector('dialog.confirm-dlg'),
      focus: document.activeElement?.dataset.action,
    }));
    h.check(
      esc.gone && esc.focus === 'quit',
      `Escape cancels, and Quit has focus again (${JSON.stringify(esc)})`,
    );
  },
}));

// ---- The dialogs in the game pages' look (src/ui/css/dialogs.css): Settings and Help as sheets with the same tabs, the
// option plate of the press room, the inbox and the huddle (src/ui/views/optionPlate.js), Settings' way out, the close
// control on a phone, the notification's Undo, and where a notification stands on a phone's title. ----

const DESKTOP = [1280, 800],
  PHONE = [390, 844],
  SIDEWAYS = [844, 390];
const MIN_TARGET_PX = 44;
const LARGEST_TEXT = 1.8;
const NO_CLOCK_MS = 1500; // long enough that a choice on a clock would have moved on
const SLID_IN_MS = 450; // a notification's slide in (--t-screen, 260 ms) is over
const LOW = { graphics: 'low' }; // the gym's look plays no part here

const openSettings = (page, tab) =>
  page.evaluate(async tab => (await import('/src/ui/dialogs.js')).openSettings(tab), tab);
const openHelp = (page, tab = 0) =>
  page.evaluate(async tab => (await import('/src/ui/handbook.js')).rules(tab), tab);
const openPress = page => page.evaluate(async () => (await import('/src/ui/postgame.js')).openPress());
// An inbox event the season can have now, opened as the game opens it.
const openInbox = page =>
  page.evaluate(async () => {
    const { state } = await import('/src/ui/store.js'),
      V = await import('/src/events.js');
    const event = V.EVENTS.find(e => e.when(state)) ?? V.EVENTS[0];
    state.pendingEvent = { id: event.id, params: event.params(state, 3) };
    return (await import('/src/ui/postgame.js')).showEvent();
  });
const openResult = page => page.evaluate(async () => (await import('/src/ui/screens/results.js')).result(0));
const closeDialog = async page => {
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#modal[open]'));
};
// The open tab of the dialog's tablist: which it is, whether it has the focus, and what the list is to a screen reader.
const tabNow = () => {
  const list = document.querySelector('#modal [role="tablist"]'),
    tabs = [...list.querySelectorAll('[role="tab"]')],
    open = tabs.filter(t => t.getAttribute('aria-selected') === 'true');
  return {
    count: tabs.length,
    open: open.length,
    at: tabs.indexOf(open[0]),
    focused: document.activeElement === open[0],
    inTabOrder: tabs.filter(t => t.tabIndex === 0).length,
    named: !!list.getAttribute('aria-label'),
    panel: document.getElementById(open[0]?.getAttribute('aria-controls'))?.getAttribute('role'),
    labelled:
      document.querySelector('#modal [role="tabpanel"]')?.getAttribute('aria-labelledby') === open[0]?.id,
  };
};
// The size of what closes the open dialog (its × control).
const closeSize = () => {
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1),
    r = dialog?.querySelector('.close')?.getBoundingClientRect();
  return r ? { w: Math.round(r.width), h: Math.round(r.height) } : null;
};
// How far anything in the open dialog reaches past it or past the window, in px (0 when all of it is inside).
const spill = () => {
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1),
    box = dialog.getBoundingClientRect(),
    scrollers = [dialog, ...dialog.querySelectorAll('.spanel, .rule-panel, .modal-content')];
  return {
    window: Math.max(0, Math.round(box.right - innerWidth), Math.round(-box.left)),
    page: document.documentElement.scrollWidth - innerWidth,
    sideways: Math.max(...scrollers.map(el => el.scrollWidth - el.clientWidth)),
    tall: Math.round(box.height - innerHeight),
  };
};
const luminance = () => {
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1),
    [r, g, b] = getComputedStyle(dialog)
      .backgroundColor.match(/[\d.]+/g)
      .map(Number);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
};

const tabsByKeyboard = {
  name: 'dialog: Settings and Help are sheets whose tabs are a tablist that follows ←, →, Home and End',
  viewport: DESKTOP,
  save: 'mid',
  run: async (page, h) => {
    for (const [what, open] of [
      ['Settings', () => openSettings(page, 'controls')],
      ['Help', () => openHelp(page, 0)],
    ]) {
      await open();
      await page.waitForSelector('#modal[open] [role="tablist"]');
      const first = await page.evaluate(tabNow);
      h.check(
        first.named &&
          first.open === 1 &&
          first.inTabOrder === 1 &&
          first.panel === 'tabpanel' &&
          first.labelled,
        `${what}: a named tablist, one tab open and in the Tab order, naming its panel (${JSON.stringify(first)})`,
      );
      h.check(first.at === 0 && first.focused, `${what}: the first tab is open and has the focus`);
      await page.keyboard.press('ArrowRight');
      const right = await page.evaluate(tabNow);
      h.check(
        right.at === 1 && right.focused && right.labelled,
        `${what}: → opens the next tab and keeps the focus on it`,
      );
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowLeft');
      const wrapped = await page.evaluate(tabNow);
      h.check(
        wrapped.at === wrapped.count - 1 && wrapped.focused,
        `${what}: ← from the first wraps to the last`,
      );
      await page.keyboard.press('Home');
      h.check((await page.evaluate(tabNow)).at === 0, `${what}: Home opens the first`);
      await page.keyboard.press('End');
      const end = await page.evaluate(tabNow);
      h.check(end.at === end.count - 1 && end.focused, `${what}: End opens the last`);
      const frame = await page.evaluate(() => {
        const dialog = document.querySelector('#modal'),
          panel = dialog.querySelector('.spanel, .rule-panel');
        return {
          still: getComputedStyle(dialog).overflowY === 'hidden',
          scrolls: getComputedStyle(panel).overflowY,
          heading: getComputedStyle(dialog.querySelector('h1')).textTransform,
          primaries: dialog.querySelectorAll('.primary').length,
        };
      });
      h.check(
        frame.still && frame.scrolls === 'auto',
        `${what}: only the panel scrolls (${JSON.stringify(frame)})`,
      );
      h.check(frame.heading === 'uppercase', `${what}: the heading is in the display type's capitals`);
      h.check(frame.primaries === 1, `${what}: one purple button (${frame.primaries})`);
      await closeDialog(page);
    }
    // Help is read: its prose keeps its own case, within a readable measure
    await openHelp(page, 2);
    const prose = await page.evaluate(() => {
      const probe = document.createElement('span');
      probe.textContent = '0';
      return [...document.querySelectorAll('#modal .rule-panel p')].map(p => {
        p.append(probe);
        const ch = probe.getBoundingClientRect().width;
        probe.remove();
        return {
          case: getComputedStyle(p).textTransform,
          ch: Math.round(p.getBoundingClientRect().width / ch),
        };
      });
    });
    h.check(prose.length > 2, `the Rotation topic has prose (${prose.length} paragraphs)`);
    h.check(
      prose.every(p => p.case === 'none' && p.ch <= 80),
      `every paragraph is in sentence case and at most 80 characters wide (${prose.map(p => p.ch)})`,
    );
  },
};

const numberKeys = {
  name: 'dialog: the number keys choose in the press room and the inbox, each plate says its tone and what it does, and no clock runs',
  viewport: DESKTOP,
  save: 'rich',
  run: async (page, h) => {
    await openPress(page);
    await page.waitForSelector('#modal[open] .op[data-pick]');
    const asked = await page.evaluate(() => ({
      plates: [...document.querySelectorAll('#modal .op[data-pick]')].map(b => ({
        key: b.querySelector('kbd')?.textContent,
        name: !!b.querySelector('.op-name')?.textContent.trim(),
        line: !!b.querySelector('.op-line')?.textContent.trim(),
        tone: b.querySelector('.op-tone')?.textContent.trim() ?? '',
        answer: b.dataset.a,
      })),
      focused: document.activeElement?.matches('#modal .op[data-pick]'),
      clocks: document.querySelectorAll(
        '#modal :is(progress, meter, [role="timer"], [class*="timer"], [class*="countdown"])',
      ).length,
    }));
    h.check(
      asked.plates.length >= 2 && asked.plates.length <= 3,
      `two or three answers (${asked.plates.length})`,
    );
    h.check(
      asked.plates.every((p, i) => p.key === String(i + 1) && p.name && p.line),
      `each has its key cap, its name and its consequence line (${JSON.stringify(asked.plates)})`,
    );
    h.check(
      asked.plates.some(p => p.tone),
      'and a tone in words where it changes something',
    );
    h.check(asked.focused, 'the first answer has the focus');
    h.check(asked.clocks === 0, 'the dialog draws no clock');
    await page.waitForTimeout(NO_CLOCK_MS);
    const waited = await page.evaluate(async () => {
      const { state } = await import('/src/ui/store.js');
      return {
        open: !!document.querySelector('#modal[open] .op[data-pick]'),
        answered: state.press.questions.filter(q => q.answer).length,
      };
    });
    h.check(
      waited.open && waited.answered === 0,
      'left alone, the question waits: nothing is answered for the coach',
    );
    // 2 held down: the first press answers, and its repeats answer nothing more
    await page.keyboard.down('2');
    await page.waitForFunction(
      async () => !!(await import('/src/ui/store.js')).state.press.questions[0].answer,
    );
    await page.waitForSelector('#modal[open] :is(.op[data-pick], .op-chosen)');
    for (let i = 0; i < 3; i++) await page.keyboard.down('2'); // a key already down repeats
    await page.keyboard.up('2');
    const held = await page.evaluate(async () =>
      (await import('/src/ui/store.js')).state.press.questions.map(q => q.answer),
    );
    h.check(held[0] === asked.plates[1].answer, `2 gives the second answer (${held[0]})`);
    h.check(
      held.slice(1).every(a => !a),
      `held down, it answers that question only (${JSON.stringify(held)})`,
    );
    // the last answer shows what was said, as chosen plates
    await page.waitForSelector('#modal[open] :is(.op[data-pick], .op-chosen)');
    while (await page.$('#modal[open] .op[data-pick]')) {
      const before = await page.evaluate(() => document.querySelector('#modal .inbox-text')?.textContent);
      await page.keyboard.press('1');
      await page.waitForFunction(
        text =>
          document.querySelector('#modal .op-chosen') ||
          document.querySelector('#modal .inbox-text')?.textContent !== text,
        before,
      );
    }
    const said = await page.evaluate(() =>
      [...document.querySelectorAll('#modal .op-chosen')].map(el => ({
        cursor: getComputedStyle(el).cursor,
        tab: el.tabIndex,
        tag: el.tagName,
        mark: el.querySelector('.op-mark')?.textContent.trim(),
        pick: el.hasAttribute('data-pick'),
      })),
    );
    h.check(said.length >= 2, `the answers given stand as chosen plates (${said.length})`);
    h.check(
      said.every(x => x.tag === 'DIV' && /✓/.test(x.mark) && /Chosen/.test(x.mark) && !x.pick),
      `each says Chosen with a tick, in words, and is no longer a button (${JSON.stringify(said)})`,
    );
    h.check(
      said.every(x => x.cursor === 'default' && x.tab === -1),
      'and none looks or acts pressable: no pointer, not in the Tab order',
    );
    const once = await page.evaluate(
      () => document.querySelector('#modal').textContent.match(/Chosen/gi).length,
    );
    h.check(
      once === said.length,
      `"Chosen" is said once a plate, with no heading that says it again (${once})`,
    );
    await page.evaluate(() => document.querySelector('#modal [data-action="press-after"]').click());
    await page.waitForFunction(() => !document.querySelector('#modal[open] [data-action="press-after"]'));
    if (await page.$('#modal[open]')) await closeDialog(page);

    // the inbox
    h.check(await openInbox(page), 'an inbox event opens');
    const options = await page.evaluate(() =>
      [...document.querySelectorAll('#modal .op[data-pick]')].map(b => ({
        off: b.disabled,
        key: b.querySelector('kbd')?.textContent,
      })),
    );
    h.check(
      options.length >= 2 && options.every((o, i) => o.key === String(i + 1)),
      `its options are numbered plates (${JSON.stringify(options)})`,
    );
    const offTones = await page.evaluate(() => document.querySelectorAll('#modal .op-off .op-tone').length);
    h.check(offTones === 0, 'an option that is off shows no tone');
    const n = options.findIndex(o => !o.off) + 1;
    const name = await page.evaluate(
      n => document.querySelectorAll('#modal .op[data-pick] .op-name')[n - 1].textContent,
      n,
    );
    await page.keyboard.press(String(n));
    await page.waitForSelector('#modal[open] .op-chosen');
    const chose = await page.evaluate(() => ({
      name: document.querySelector('#modal .op-chosen .op-name').textContent,
      mark: document.querySelector('#modal .op-chosen .op-mark').textContent,
      focus: document.activeElement?.dataset.action,
    }));
    h.check(
      chose.name === name && /Chosen/.test(chose.mark),
      `${n} chooses “${name}”, shown as the chosen plate`,
    );
    h.check(chose.focus === 'inbox-done', 'and Continue has the focus');
  },
};

const huddleKeys = {
  name: 'dialog: in the huddle 1 and 2 pick a message from the shared plates, and the huddle waits for the coach',
  viewport: DESKTOP,
  save: 'live',
  settings: LOW,
  run: async (page, h) => {
    h.check(await h.open('game'), 'Game day opens');
    const left = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem('kangs-three-season-v2')).match?.timeouts);
    const before = await left();
    await page.waitForSelector('#app [data-action="timeout"]:not([disabled])');
    await page.evaluate(() => document.querySelector('#app [data-action="timeout"]').click());
    await page.waitForSelector('#modal[open] .huddle .op[data-pick]');
    const plates = await page.evaluate(() =>
      [...document.querySelectorAll('#modal .huddle .op[data-pick]')].map(b => ({
        key: b.querySelector('kbd')?.textContent,
        message: b.dataset.message,
        quote: !!b.querySelector('.op-quote')?.textContent.trim(),
        line: /\d+\s*→\s*\d+/.test(b.querySelector('.op-line')?.textContent ?? ''),
      })),
    );
    h.check(
      plates.length === 2 && plates.every((p, i) => p.key === String(i + 1) && p.quote && p.line),
      `two numbered plates, each with its words and its now → after (${JSON.stringify(plates)})`,
    );
    await page.waitForTimeout(NO_CLOCK_MS);
    h.check(
      !!(await page.$('#modal[open] .huddle')) && (await left()) === before,
      'left alone, the huddle waits',
    );
    await page.keyboard.press('2');
    await page.waitForFunction(() => !document.querySelector('#modal[open] .huddle'));
    h.check((await left()) === before - 1, '2 picks the second message and spends the timeout');
  },
};

const backToTitle = {
  name: 'dialog: Back to title stands apart, lighter than Save, and still asks before it leaves',
  viewport: DESKTOP,
  save: 'mid',
  run: async (page, h) => {
    await openSettings(page, 'game');
    await page.waitForSelector('#modal[open] [data-action="title"]');
    const look = await page.evaluate(() => {
      const out = document.querySelector('#modal [data-action="title"]'),
        save = document.querySelector('#modal [data-action="export"]');
      return {
        classes: out.className,
        apart: out.closest('.ssection') !== save.closest('.ssection'),
        after: !!(save.compareDocumentPosition(out) & Node.DOCUMENT_POSITION_FOLLOWING),
        lighter: out.getBoundingClientRect().height <= save.getBoundingClientRect().height,
        saveClasses: save.className,
        primaries: [...document.querySelectorAll('#modal .primary')].map(b => b.textContent.trim()),
      };
    });
    h.check(
      /\bsecondary\b/.test(look.classes) && /\bdanger\b/.test(look.classes),
      `a secondary danger plate (${look.classes})`,
    );
    h.check(look.apart && look.after, 'in a group of its own, after the save file');
    h.check(
      look.lighter && !/\bprimary\b/.test(look.saveClasses),
      'no heavier than Save, and neither is purple',
    );
    h.check(look.primaries.length === 1, `Done is the dialog's one purple button (${look.primaries})`);

    await page.focus('#modal [data-action="title"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('dialog.confirm-dlg[open]');
    const asked = await page.evaluate(() => ({
      view: document.body.dataset.view,
      settings: !!document.querySelector('#modal[open] .settings'),
      safe: document.activeElement?.hasAttribute('data-no'),
      role: document.querySelector('dialog.confirm-dlg').getAttribute('role'),
    }));
    h.check(
      asked.view !== 'landing' && asked.settings,
      'it asks first: the season and Settings are still there',
    );
    h.check(asked.safe && asked.role === 'alertdialog', 'the safe answer has the focus');
    await page.keyboard.press('Escape');
    const stayed = await page.evaluate(() => ({
      view: document.body.dataset.view,
      confirm: !!document.querySelector('dialog.confirm-dlg'),
      focus: document.activeElement?.dataset.action,
    }));
    h.check(
      stayed.view !== 'landing' && !stayed.confirm && stayed.focus === 'title',
      `Escape stays, with the focus back on the button (${JSON.stringify(stayed)})`,
    );
    await page.keyboard.press('Enter');
    await page.waitForSelector('dialog.confirm-dlg[open]');
    await page.click('dialog.confirm-dlg [data-yes]');
    await page.waitForFunction(() => document.body.dataset.view === 'landing');
    h.check(!(await page.$('#modal[open]')), 'answered yes, it leaves for the title and Settings closes');
  },
};

const closeOnPhone = {
  name: 'dialog: on a phone every dialog’s close control is 44 px, and so is a notification’s',
  viewport: PHONE,
  touch: true,
  save: 'rich',
  run: async (page, h) => {
    for (const [what, open] of [
      ['Settings', () => openSettings(page, 'game')],
      ['Help', () => openHelp(page, 0)],
      ['the press room', () => openPress(page)],
      ['the result', () => openResult(page)],
      ['the credits', () => page.evaluate(async () => (await import('/src/ui/dialogs.js')).credits())],
    ]) {
      await open();
      await page.waitForSelector('#modal[open] .close');
      const size = await page.evaluate(closeSize);
      h.check(
        size && size.w >= MIN_TARGET_PX && size.h >= MIN_TARGET_PX,
        `${what}: its close control is ${size?.w} × ${size?.h}`,
      );
      const out = await page.evaluate(spill);
      h.check(out.window === 0 && out.page <= 1, `${what}: inside the window (${JSON.stringify(out)})`);
      await closeDialog(page);
    }
    // a long dialog scrolled to its end still shows its close control
    await openResult(page);
    await page.waitForSelector('#modal[open] .close');
    const kept = await page.evaluate(() => {
      const dialog = document.querySelector('#modal');
      dialog.scrollTop = dialog.scrollHeight;
      const r = dialog.querySelector('.close').getBoundingClientRect(),
        box = dialog.getBoundingClientRect();
      return {
        scrolled: Math.round(dialog.scrollTop),
        inside: r.top >= box.top && r.bottom <= box.bottom && r.right <= box.right,
        onTop:
          document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.close') != null,
      };
    });
    h.check(
      kept.scrolled > 0 && kept.inside && kept.onTop,
      `the result scrolled to its end keeps its close control in view (${JSON.stringify(kept)})`,
    );
    await closeDialog(page);
    h.check(await openInbox(page), 'an inbox event opens');
    const inbox = await page.evaluate(closeSize);
    h.check(inbox.w >= MIN_TARGET_PX && inbox.h >= MIN_TARGET_PX, `the inbox: ${inbox.w} × ${inbox.h}`);
    const small = await h.targets();
    h.check(small.length === 0, `and nothing in it is under 44 px (${small})`);
    await closeDialog(page);

    await page.evaluate(async () => {
      const { notify } = await import('/src/ui/toast.js');
      notify('Tips are hidden.', { ms: 60000, action: { label: 'Undo', run() {} } });
    });
    await page.waitForSelector('#toast .toast-card');
    const toast = await page.evaluate(() =>
      ['.toast-close', '.toast-act'].map(sel => {
        const r = document.querySelector(`#toast ${sel}`).getBoundingClientRect();
        return { sel, w: Math.round(r.width), h: Math.round(r.height) };
      }),
    );
    h.check(
      toast.every(t => t.w >= MIN_TARGET_PX && t.h >= MIN_TARGET_PX),
      `a notification's close and its Undo are 44 px (${JSON.stringify(toast)})`,
    );
  },
};

// ---- A notification on a phone's title ----
// The title's buttons a notification covers, each hit-tested at nine points (the stack lets the pointer through
// between its cards), and whether every card is whole in the window.
const overTitle = page =>
  page.evaluate(() => {
    const at = [0.15, 0.5, 0.85],
      under = (x, y) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight,
      covered = [];
    for (const el of document.querySelectorAll('#app :is(button, a[href], input, summary, label.tt-opt)')) {
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || getComputedStyle(el).visibility === 'hidden') continue;
      const hits = at
        .flatMap(fx => at.map(fy => [r.left + r.width * fx, r.top + r.height * fy]))
        .filter(([x, y]) => under(x, y) && document.elementFromPoint(x, y)?.closest('#toast')).length;
      if (hits)
        covered.push(
          `${(el.getAttribute('aria-label') || el.textContent).trim().replace(/\s+/g, ' ')} ${hits}/9`,
        );
    }
    const cards = [...document.querySelectorAll('#toast .toast-card')].map(c => c.getBoundingClientRect());
    return { covered, whole: cards.length > 0 && cards.every(r => r.top >= 0 && r.bottom <= innerHeight) };
  });
const titleNotice = (viewport, browser) => ({
  name: `dialog: on a ${viewport.join('×')} phone’s title in ${browser === 'webkit' ? 'WebKit' : 'Chrome'} a notification covers none of its buttons: the sport switch’s, the judge demo’s “Demo closed” and one over the start form`,
  viewport,
  touch: true,
  browser,
  at: 'title',
  save: 'mid',
  settings: LOW,
  run: async (page, h) => {
    const press = sel => page.evaluate(s => document.querySelector(s).click(), sel);
    const clear = async (what, words) => {
      await page.waitForFunction(w => document.querySelector('#toast')?.innerText.includes(w), words);
      await page.waitForTimeout(SLID_IN_MS);
      const o = await overTitle(page);
      h.check(
        !o.covered.length && o.whole,
        `${what}: “${words}” is whole in view and covers no button (${o.covered.join(', ') || 'none'})`,
      );
    };
    const pick = async sport => {
      await press('#sport-switch');
      await page.waitForSelector(`#modal[open] .sp-card[data-sport="${sport}"]`);
      await press(`#modal .sp-card[data-sport="${sport}"]`);
      await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 10_000 });
    };
    await pick('soccer');
    await clear('the sport switched', 'You are coaching Soccer now.');
    await pick('basketball');
    await clear('the sport switched back', 'You are coaching Basketball now.');
    await press('#app [data-action="demo-start"]');
    await page.waitForSelector('#app .demo-guide h3');
    await press('#app .demo-guide [data-action="demo-exit"]');
    await clear('the judge demo left', 'Demo closed. Your own season is back.');
    await press('#app .tt-menu [data-action="new-season-form"]');
    await page.waitForSelector('#start-sheet:not([hidden]) #coach');
    await page.evaluate(() => {
      document.querySelector('#coach').value = 'Coach';
      document.querySelector('#code').value = 'NOT-A-CODE';
      document.querySelector('#start-form').requestSubmit();
    });
    await clear('the start form open', 'That is not a valid season code.');
  },
});
const titleNotices = [
  [PHONE, 'chrome'],
  [PHONE, 'webkit'],
  [SIDEWAYS, 'chrome'],
  [SIDEWAYS, 'webkit'],
].map(([size, browser]) => titleNotice(size, browser));

const toastUndo = {
  name: 'dialog: a notification’s Undo runs once and closes the card; the card waits while focus is on it, grows with the text size and is still under Fewer flashes',
  viewport: DESKTOP,
  save: 'mid',
  run: async (page, h) => {
    const show = () =>
      page.evaluate(async () => {
        window.__undone = 0;
        const { notify } = await import('/src/ui/toast.js');
        notify('Tips are hidden. Help’s Lessons tab brings them back.', {
          ms: 60000,
          action: { label: 'Undo', run: () => window.__undone++ },
        });
      });
    const card = () =>
      page.evaluate(() => {
        const el = document.querySelector('#toast .toast-card');
        if (!el) return null;
        const cs = getComputedStyle(el),
          timer = el.querySelector('.toast-timer');
        return {
          width: Math.round(el.getBoundingClientRect().width),
          motion: cs.animationName,
          timer:
            getComputedStyle(timer).display !== 'none' ? getComputedStyle(timer).animationName : 'hidden',
          held: el.classList.contains('hold'),
          act: el.querySelector('.toast-act').className,
          role: el.getAttribute('role'),
          title: getComputedStyle(el.querySelector('.toast-body b')).textTransform,
        };
      });
    await show();
    await page.waitForSelector('#toast .toast-card');
    const plain = await card();
    h.check(
      /\bsecondary\b/.test(plain.act) && plain.role === 'status',
      `Undo is the shared plate (${plain.act})`,
    );
    h.check(plain.title === 'uppercase', 'the title is in the display type’s capitals');
    h.check(
      plain.motion === 'toast-in' && plain.timer === 'toast-timer',
      `it slides in once (${plain.motion}, ${plain.timer})`,
    );
    await page.focus('#toast .toast-act');
    h.check((await card()).held, 'with the focus on Undo the card’s time stops');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.querySelector('#toast .toast-card'));
    h.check((await page.evaluate(() => window.__undone)) === 1, 'Undo ran once, and the card closed');

    await h.settings({ flashReduction: true });
    await show();
    await page.waitForSelector('#toast .toast-card');
    const quiet = await card();
    h.check(
      quiet.motion === 'none' && quiet.timer === 'hidden',
      `Fewer flashes: no slide and no time bar (${quiet.motion}, ${quiet.timer})`,
    );
    await page.click('#toast .toast-close');
    await page.waitForFunction(() => !document.querySelector('#toast .toast-card'));
    h.check((await page.evaluate(() => window.__undone)) === 0, 'closing it runs nothing');

    await h.settings({ flashReduction: false, reducedMotion: true });
    await show();
    await page.waitForSelector('#toast .toast-card');
    const still = await card();
    h.check(
      still.motion === 'none' && still.timer === 'hidden',
      `reduced motion: the same (${still.motion}, ${still.timer})`,
    );
    await page.click('#toast .toast-close');
    await page.waitForFunction(() => !document.querySelector('#toast .toast-card'));

    await h.settings({ reducedMotion: false, textScale: LARGEST_TEXT });
    await show();
    await page.waitForSelector('#toast .toast-card');
    const large = await card();
    h.check(
      large.width > plain.width * 1.5,
      `at the largest text size the card is wider (${plain.width} → ${large.width}px)`,
    );
  },
};

const themes = {
  name: 'dialog: in light mode Help is light, and Settings, the press room and a confirm stay dark',
  viewport: DESKTOP,
  save: 'mid',
  settings: { lightTheme: true },
  run: async (page, h) => {
    const DARK = 0.2,
      LIGHT = 0.8;
    await openHelp(page, 0);
    const help = await page.evaluate(luminance);
    h.check(help > LIGHT, `Help is light (${help.toFixed(2)})`);
    await closeDialog(page);
    await openSettings(page, 'game');
    const settings = await page.evaluate(luminance);
    h.check(settings < DARK, `Settings is dark (${settings.toFixed(2)})`);
    await page.click('#modal [data-action="title"]');
    await page.waitForSelector('dialog.confirm-dlg[open]');
    const confirm = await page.evaluate(luminance);
    h.check(confirm < DARK, `its confirm is dark (${confirm.toFixed(2)})`);
    await page.keyboard.press('Escape');
    await closeDialog(page);
    await openPress(page);
    await page.waitForSelector('#modal[open] .op');
    const press = await page.evaluate(luminance);
    h.check(press < DARK, `the press room is dark (${press.toFixed(2)})`);
  },
};

// es, fr and hi at the largest text size on a 390 px phone: every dialog stays inside the window and nothing in it
// runs out sideways.
const largeText = ['es', 'fr', 'hi'].map(lang => ({
  name: `dialog: at the largest text size on a phone the dialogs stay inside the window (${lang}, text ${LARGEST_TEXT})`,
  viewport: PHONE,
  touch: true,
  save: 'rich',
  lang,
  settings: { textScale: LARGEST_TEXT },
  run: async (page, h) => {
    for (const [what, open] of [
      ['Settings > Accessibility', () => openSettings(page, 'accessibility')],
      ['Settings > Game', () => openSettings(page, 'game')],
      ['Help', () => openHelp(page, 0)],
      ['Help > Controls', () => openHelp(page, 5)],
      ['the press room', () => openPress(page)],
      ['the result', () => openResult(page)],
    ]) {
      await open();
      await page.waitForSelector('#modal[open] .close');
      const out = await page.evaluate(spill);
      h.check(
        out.window === 0 && out.page <= 1 && out.sideways <= 1 && out.tall <= 0,
        `${what}: inside the window, nothing runs out sideways (${JSON.stringify(out)})`,
      );
      const size = await page.evaluate(closeSize);
      h.check(
        size.w >= MIN_TARGET_PX && size.h >= MIN_TARGET_PX,
        `${what}: its close control is ${size.w} × ${size.h}`,
      );
      await closeDialog(page);
    }
    h.check(await openInbox(page), 'an inbox event opens');
    const inbox = await page.evaluate(spill);
    h.check(
      inbox.window === 0 && inbox.page <= 1 && inbox.sideways <= 1 && inbox.tall <= 0,
      `the inbox: inside the window (${JSON.stringify(inbox)})`,
    );
  },
}));

// During the live game the notifications stand in their own corner: they grow with the text size there too, and stay
// inside a phone.
const liveToast = {
  name: 'dialog: during the live game a notification grows with the text size and stays inside a 390 px phone at the largest',
  viewport: DESKTOP,
  save: 'live',
  settings: LOW,
  run: async (page, h) => {
    h.check(await h.open('game'), 'Game day opens');
    const card = async () => {
      await page.evaluate(async () => {
        document.querySelectorAll('#toast .toast-card').forEach(c => c.remove());
        const { notify } = await import('/src/ui/toast.js');
        notify('That key is already used by another control on the sideline.', { type: 'error', ms: 60000 });
      });
      await page.waitForSelector('#toast .toast-card');
      // its slide in has ended (the card's own motion: its time bar runs on)
      await page.evaluate(() =>
        Promise.all(
          document
            .querySelector('#toast .toast-card')
            .getAnimations()
            .map(a => a.finished),
        ),
      );
      return page.evaluate(() => {
        const r = document.querySelector('#toast .toast-card').getBoundingClientRect();
        return {
          live: document.body.classList.contains('live-match'),
          width: Math.round(r.width),
          inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0,
          page: document.documentElement.scrollWidth - innerWidth,
        };
      });
    };
    const plain = await card();
    h.check(
      plain.live && plain.inside,
      `the live game shows it, inside the window (${JSON.stringify(plain)})`,
    );
    await h.settings({ textScale: LARGEST_TEXT });
    const large = await card();
    h.check(
      large.width > plain.width * 1.5 && large.inside,
      `at the largest text size it is wider (${plain.width} → ${large.width}px)`,
    );
    await page.setViewportSize({ width: PHONE[0], height: PHONE[1] });
    await page.waitForFunction(() => document.documentElement.dataset.mode === 'compact');
    const phone = await card();
    h.check(phone.inside && phone.page <= 1, `on a 390 px phone it stays inside (${JSON.stringify(phone)})`);
  },
};

scenarios.push(
  liveToast,
  tabsByKeyboard,
  numberKeys,
  huddleKeys,
  backToTitle,
  closeOnPhone,
  toastUndo,
  ...titleNotices,
  themes,
  ...largeText,
);
