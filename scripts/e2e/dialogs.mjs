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
