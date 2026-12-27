// Scenarios for what the judge demo's guide keeps clear (src/ui/demo.js, css/demo.css, toast.js), at 1366x768 and on
// a 390x844 touch phone, in Chrome and WebKit:
// - notices: as the demo opens (from basketball's title, again just after Exit, and from football's and soccer's
//   titles with "Switch and open") and as it moves to another chapter, no notice covers the guide's heading or any of
//   its buttons, and what was said before it opened is gone, as what it said is once it is closed; a notice the page
//   raises covers neither the guide (on a phone, hidden too) nor a phone's docked way forward;
// - every way out: left by the Season journal's "Start a new season" (chapter 5's season's end, its notice up), by
//   Settings' "Back to title screen" or by the guide's Exit from the live game (what was said there waiting for a
//   break), the title says only that the demo closed, as after Exit;
// - a phone's docked way forward: on the chapters whose page docks it at the window's foot, the guide stands above it,
//   whole (its sheet, the compact guide and the hidden guide's button), and its notices on the sheet;
// - the close finish: the guide says what the assistant's advice changed, so no "Adjustment made" notice opens over
//   the huddle or the court (a screen reader still hears it); outside the demo the notice answers the advice as before;
// - the page: the report card's scores on the Season journal (chapter 5's season's end and the other seeded season,
//   chapter 9) and Overview's next step (chapter 8) are whole in view and never under the guide, with Larger text too,
//   nor under the season's end's notice (at 1024x768 too, never under the guide);
// - key caps: on a touch screen and in a window 620 px wide or less the guide's next action shows no key cap, as no
//   button there does; a laptop shows it. Nor do its buttons' words for their keys show (Compact · G, Help · H, Close
//   4th quarter · C, Jump to the final run · J, Settings · O), in the full guide or the compact one, and their names
//   have no key in them then; a laptop shows them all.
import { DESKTOP, PHONE, LOW, at, press, enterDemo, CLIP_TIMEOUT_MS } from './demo.mjs';

const GUIDE = '#app .demo-guide';
const SETTLE_MS = 450; // a notice's slide in, and a scroll the guide asked for, are over
const NARROW = [600, 900]; // a window 620 px wide or less, with a mouse

const onStep = (page, n) =>
  page.waitForFunction(([g, n]) => document.querySelector(g)?.dataset.step === n, [GUIDE, String(n)]);
const onView = (page, v) => page.waitForFunction(x => document.body.dataset.view === x, v);
const next = async (page, n) => {
  await press(page, `${GUIDE} [data-action="demo-next"]`);
  await onStep(page, n);
};
const back = async (page, n) => {
  await press(page, `${GUIDE} [data-action="demo-back"]`);
  await onStep(page, n);
};
// A notice raised in the app, as any of the chapter's own would be (a result, an achievement, a refusal).
const notice = (page, msg) =>
  page.evaluate(async m => (await import('/src/ui/toast.js')).notify(m, { type: 'info' }), msg);

// ---- Notices ----
// The notices on screen and what of the guide each covers: its heading, or one of its buttons as much of it as the
// guide shows (a phone's sheet scrolls).
const noticesOver = page =>
  page.evaluate(g => {
    const guide = document.querySelector(g),
      cards = [...document.querySelectorAll('#toast .toast-card')].filter(
        c => c.getBoundingClientRect().height > 0,
      ),
      said = c => c.querySelector('p')?.textContent.trim() ?? '';
    if (!guide) return { guide: false, said: cards.map(said), hits: [] };
    const gb = guide.getBoundingClientRect(),
      clip = r => ({
        left: Math.max(r.left, gb.left),
        right: Math.min(r.right, gb.right),
        top: Math.max(r.top, gb.top),
        bottom: Math.min(r.bottom, gb.bottom),
      }),
      name = b => `“${(b.getAttribute('aria-label') || b.textContent).trim().replace(/\s+/g, ' ')}”`;
    const parts = [
      ['its heading', guide.querySelector('.demo-head')],
      ['its heading', guide.querySelector('h3')],
      ...[...guide.querySelectorAll('button')].map(b => [name(b), b]),
    ]
      .filter(([, el]) => el)
      .map(([n, el]) => [n, clip(el.getBoundingClientRect())])
      .filter(([, r]) => r.right - r.left > 1 && r.bottom - r.top > 1);
    const hits = [];
    for (const c of cards) {
      const cb = c.getBoundingClientRect();
      for (const [n, r] of parts)
        if (
          Math.min(cb.right, r.right) - Math.max(cb.left, r.left) > 0.5 &&
          Math.min(cb.bottom, r.bottom) - Math.max(cb.top, r.top) > 0.5
        )
          hits.push(`“${said(c).slice(0, 36)}…” over ${n}`);
    }
    return { guide: true, said: cards.map(said), hits: [...new Set(hits)] };
  }, GUIDE);
async function noneOver(page, h, moment) {
  await page.waitForTimeout(SETTLE_MS);
  const n = await noticesOver(page);
  h.check(
    n.guide && n.hits.length === 0,
    `${moment}: no notice covers the guide’s heading or buttons (${n.hits.join('; ') || `notices: ${n.said.join(' | ') || 'none'}`})`,
  );
  return n.said;
}
// A phone docks the page's way forward at the window's foot (theme.css .page-action): no notice covers its button. A
// wider window has it in the page, and nothing is measured.
async function clearOfWay(page, h, moment) {
  await page.waitForTimeout(SETTLE_MS);
  const w = await page.evaluate(() => {
    const way = [...document.querySelectorAll('.page-action')].find(
        el => getComputedStyle(el).position === 'fixed' && el.getBoundingClientRect().height > 0,
      ),
      b = way?.querySelector('button')?.getBoundingClientRect(),
      phone = matchMedia('(max-width: 620px)').matches;
    if (!b) return { phone, docked: false, over: [] };
    const over = [...document.querySelectorAll('#toast .toast-card')]
      .filter(c => {
        const r = c.getBoundingClientRect();
        return (
          r.height > 0 &&
          Math.min(r.right, b.right) - Math.max(r.left, b.left) > 0.5 &&
          Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 0.5
        );
      })
      .map(c => c.querySelector('p')?.textContent.trim());
    return { phone, docked: true, over };
  });
  if (w.phone)
    h.check(
      w.docked && w.over.length === 0,
      `${moment}: no notice covers the docked way forward (${w.docked ? w.over.join(' | ') || 'none' : 'none docked'})`,
    );
}
const LOADED = /^Judge demo loaded/;
// The demo just opened: its own notice is the one on screen, and it covers nothing of the guide.
async function opened(page, h, moment, before) {
  await page.waitForSelector(`${GUIDE} h3`, { timeout: 10_000 });
  const said = await noneOver(page, h, moment);
  h.check(
    said.length === 1 && LOADED.test(said[0]),
    `${moment}: what was said before it opened is gone (${before}); its own notice shows (${said.join(' | ')})`,
  );
}
// The words of the notices on screen.
const said = page =>
  page.evaluate(() => [...document.querySelectorAll('#toast .toast-card p')].map(p => p.textContent.trim()));
// The demo was left (by Exit, unless `how` says another way): the title says the demo closed, and nothing the demo said
// is left with it, on screen or set aside for a live game's break (toast.js lets those out once the game is off screen).
async function closed(page, h, how = 'Exit') {
  await page.waitForSelector('#app [data-action="demo-start"]', { state: 'attached' });
  await page.waitForTimeout(SETTLE_MS);
  const left = await said(page);
  h.check(
    left.length === 1 && /^Demo closed/.test(left[0]),
    `after ${how} the title has only its own notice (${left.join(' | ') || 'none'})`,
  );
}
// The title's sport switch, then a sport's card: its season is loaded and the title says so in a notice.
async function pickSport(page, sport) {
  await press(page, '#sport-switch');
  await page.waitForSelector(`#modal[open] .sp-card[data-sport="${sport}"]`);
  await press(page, `#modal .sp-card[data-sport="${sport}"]`);
  await page.waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 10_000 });
  await page.waitForFunction(
    s => new RegExp(s, 'i').test(document.querySelector('#toast')?.innerText ?? ''),
    sport,
  );
}
// JUDGE DEMO on another sport's title: it asks first, and "Switch and open" opens the demo.
async function switchAndOpen(page) {
  await press(page, '#app [data-action="demo-start"]');
  await page.waitForSelector('.confirm-dlg[open] [data-yes]', { timeout: 5000 });
  await press(page, '.confirm-dlg[open] [data-yes]');
}
const exitDemo = async page => {
  await press(page, `${GUIDE} [data-action="demo-exit"]`);
  await page.waitForSelector('#app [data-action="demo-start"]', { state: 'attached' });
};
const noticesClear = ([w, hpx], browser, phone = w < 761) => ({
  name: `demo: at ${w}×${hpx} in ${browser === 'webkit' ? 'WebKit' : 'Chrome'} no notice covers the guide’s heading or buttons as it opens from football’s title, again after Exit and from soccer’s, or as it moves to another chapter`,
  viewport: [w, hpx],
  touch: phone,
  browser,
  at: 'title',
  save: 'mid',
  settings: LOW,
  run: async (page, h) => {
    await pickSport(page, 'football');
    await switchAndOpen(page);
    await opened(page, h, 'opened from football’s title', '“You are coaching Football now.”');
    await exitDemo(page);
    await closed(page, h);
    await press(page, '#app [data-action="demo-start"]');
    await opened(page, h, 'opened again just after Exit', '“Demo closed.”');
    // Next at once, with the demo's own notice still up (chapter 2's guide stands at the top on a laptop)
    await next(page, 1);
    await noneOver(page, h, 'Next to chapter 2 at once');
    // a chapter's own notice still on screen as the presenter moves on: Back, Next, a chapter's number
    await notice(page, 'Something chapter 2 said.');
    await back(page, 0);
    await noneOver(page, h, 'Back to chapter 1 with a notice up');
    await notice(page, 'Something chapter 1 said.');
    await next(page, 1);
    await noneOver(page, h, 'Next to chapter 2 with a notice up');
    await notice(page, 'Something chapter 2 said.');
    await press(page, `${GUIDE} [data-action="demo-go"][data-step="${at('rules')}"]`);
    await onStep(page, at('rules'));
    await noneOver(page, h, 'chapter 3’s number with a notice up');
    // a notice the chapter's own page raises, as the guide stands
    await notice(page, 'Something chapter 3’s page said.');
    await noneOver(page, h, 'a notice on chapter 3’s page');
    await clearOfWay(page, h, 'a notice on chapter 3’s page');
    // and on a phone with the guide hidden: its one button stays at the foot, under the notices (a laptop keeps it in
    // the header beside the notices' corner, as before, where a notice the page raises can still cover part of it)
    if (phone) {
      await press(page, `${GUIDE} [data-action="demo-hide"]`);
      await page.waitForSelector(`${GUIDE}.collapsed [data-action="demo-show"]`);
      await notice(page, 'Something said with the guide hidden.');
      await noneOver(page, h, 'a notice with the guide hidden');
      await clearOfWay(page, h, 'a notice with the guide hidden');
      await press(page, `${GUIDE} [data-action="demo-show"]`);
      await page.waitForSelector(`${GUIDE} h3`);
    }
    await exitDemo(page);
    await pickSport(page, 'soccer');
    await switchAndOpen(page);
    await opened(page, h, 'opened from soccer’s title', '“Demo closed.”, “You are coaching Soccer now.”');
  },
});

// ---- Every way out ----
// The live close game (chapter 4), with something said there: during a live game a notice waits for the next break
// (toast.js), so none is on screen.
async function liveWithNotice(page, h, moment) {
  await press(page, `${GUIDE} [data-action="demo-go"][data-step="${at('close')}"]`);
  await until(page, 'toLate');
  await notice(page, 'Something the close game said.');
  const up = await said(page);
  h.check(
    (await page.evaluate(() => document.body.classList.contains('live-match'))) &&
      !up.includes('Something the close game said.'),
    `${moment}: the live game sets the notice aside for its next break (${up.join(' | ') || 'none on screen'})`,
  );
}
// Settings' way out, on its Game tab, asks first: Yes.
async function backToTitle(page) {
  await press(page, '#app .gbar [data-action="settings"]');
  await page.waitForSelector('#modal[open] [data-s-tab="game"]');
  await press(page, '#modal [data-s-tab="game"]');
  await page.waitForSelector('#modal[open] [data-action="title"]');
  await press(page, '#modal [data-action="title"]');
  await page.waitForSelector('.confirm-dlg[open] [data-yes]', { timeout: 5000 });
  await press(page, '.confirm-dlg[open] [data-yes]');
}
const waysOut = browser => ({
  name: `demo: in ${browser === 'webkit' ? 'WebKit' : 'Chrome'} left by Settings’ Back to title screen or Exit from the live game, or by the Season journal’s Start a new season, the title says only that the demo closed`,
  viewport: DESKTOP,
  browser,
  settings: LOW,
  run: async (page, h) => {
    await enterDemo(page, h);
    await liveWithNotice(page, h, 'Settings');
    await backToTitle(page);
    await closed(page, h, 'Settings’ Back to title screen from the live game');

    await press(page, '#app [data-action="demo-start"]');
    await page.waitForSelector(`${GUIDE} h3`);
    await liveWithNotice(page, h, 'Exit');
    await press(page, `${GUIDE} [data-action="demo-size"]`); // the full guide, whose foot has Exit
    await exitDemo(page);
    await closed(page, h, 'Exit from the live game');

    // chapter 5's season's end: the Season journal, with its notice of how the season ended still up
    await press(page, '#app [data-action="demo-start"]');
    await page.waitForSelector(`${GUIDE} h3`);
    await press(page, `${GUIDE} [data-action="demo-go"][data-step="${at('outcomes')}"]`);
    await onView(page, 'bracket');
    await stepIs(page, 'play');
    await act(page); // the close game, played to its end: its result opens
    await page.waitForSelector('#modal[open] .result-charts', { timeout: 30_000 });
    await press(page, '#modal [data-action="close"]');
    await onView(page, 'bracket');
    await stepIs(page, 'season');
    await act(page);
    await onView(page, 'season');
    await notice(page, 'Something the journal’s page said.');
    const up = await said(page);
    h.check(
      up.length >= 2 && !up.some(x => /^Demo closed/.test(x)),
      `the season’s end has its notices up as the journal opens (${up.join(' | ')})`,
    );
    await press(page, '#app [data-action="new-season"]');
    await closed(page, h, 'the Season journal’s Start a new season');
  },
});

// ---- A phone's docked way forward ----
// How far a docked way forward's bar reaches over the guide (its sheet, the compact guide or the hidden guide's
// button), and which of the guide's buttons, as much of each as the guide shows, it covers.
const barOverGuide = page =>
  page.evaluate(g => {
    const guide = document.querySelector(g),
      bar = [...document.querySelectorAll('.page-action')].find(
        el => getComputedStyle(el).position === 'fixed' && el.getBoundingClientRect().height > 0,
      );
    if (!guide || !bar) return { docked: !!bar, over: 0, covered: [] };
    const b = bar.getBoundingClientRect(),
      gb = guide.getBoundingClientRect(),
      covered = [...guide.querySelectorAll('button')]
        .filter(el => {
          const r = el.getBoundingClientRect();
          return Math.min(r.bottom, gb.bottom) - Math.max(r.top, b.top) > 0.5 && r.height > 0;
        })
        .map(el => `“${(el.getAttribute('aria-label') || el.textContent).trim().replace(/\s+/g, ' ')}”`);
    return { docked: true, over: Math.round(gb.bottom - b.top), covered };
  }, GUIDE);
async function clearOfBar(page, h, moment) {
  await page.waitForTimeout(SETTLE_MS);
  const w = await barOverGuide(page);
  h.check(
    w.docked && w.over <= 0 && w.covered.length === 0,
    `${moment}: the docked way forward stands under the guide, not over it (${w.docked ? `its bar reaches ${w.over}px over the guide${w.covered.length ? `, over ${w.covered.join(', ')}` : ''}` : 'none docked'})`,
  );
}
// the chapters whose page docks its way forward on a phone
const DOCKED = ['topic', 'rules', 'built', 'closing'];
// Chapter 3: a notice the page raises, the compact guide, and the hidden guide's button; then the full guide again.
async function rulesForms(page, h) {
  await notice(page, 'Something chapter 3’s page said.');
  await noneOver(page, h, 'a notice on chapter 3’s page');
  await clearOfWay(page, h, 'a notice on chapter 3’s page');
  await press(page, `${GUIDE} [data-action="demo-size"]`);
  await page.waitForSelector(`${GUIDE}.compact`);
  await clearOfBar(page, h, 'chapter 3, the compact guide');
  await press(page, `${GUIDE} [data-action="demo-size"]`); // the full guide again: the compact one has no Hide
  await page.waitForSelector(`${GUIDE}:not(.compact) [data-action="demo-hide"]`);
  await press(page, `${GUIDE} [data-action="demo-hide"]`);
  await page.waitForSelector(`${GUIDE}.collapsed [data-action="demo-show"]`);
  await clearOfBar(page, h, 'chapter 3, the guide hidden');
  await notice(page, 'Something said with the guide hidden.');
  await noneOver(page, h, 'a notice with the guide hidden');
  await clearOfWay(page, h, 'a notice with the guide hidden');
  await press(page, `${GUIDE} [data-action="demo-show"]`);
  await page.waitForSelector(`${GUIDE} h3`);
}
const barClear = browser => ({
  name: `demo: at 390×844 in ${browser === 'webkit' ? 'WebKit' : 'Chrome'} a page’s docked way forward covers none of the guide, its sheet, compact or hidden, and a notice stands above both`,
  viewport: PHONE,
  touch: true,
  browser,
  settings: LOW,
  run: async (page, h) => {
    await enterDemo(page, h);
    for (const id of DOCKED) {
      await press(page, `${GUIDE} [data-action="demo-go"][data-step="${at(id)}"]`);
      await onStep(page, at(id));
      await clearOfBar(page, h, `chapter ${at(id) + 1}`);
      if (id === 'rules') await rulesForms(page, h);
    }
  },
});

// ---- The close finish's advice ----
const until = (page, id) =>
  page.waitForFunction(x => document.querySelector('.demo-next-action')?.dataset.step === x, id);
// What the page reads out to a screen reader from now on (a11y.js: its live regions).
const listen = page =>
  page.evaluate(() => {
    window.__heard = [];
    const note = () => {
      for (const el of document.querySelectorAll('body > .sr-only[aria-live]'))
        if (el.textContent && window.__heard.at(-1) !== el.textContent) window.__heard.push(el.textContent);
    };
    new MutationObserver(note).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  });
const heard = page => page.evaluate(() => window.__heard ?? []);
// The notices on screen, as their words are written (a title's capitals are its look).
const notices = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('#toast .toast-card')].map(c => c.textContent.replace(/\s+/g, ' ').trim()),
  );
const APPLIED = /Adjustment made/;

// ---- The page under the guide ----
// Each of `sel` on screen: whether it is whole in the window, whether any of it is under the guide or under a notice
// (a phone stands them on the guide's sheet, as the season's end raises one), and whether anything else is drawn over
// its middle (a sticky bar, say).
const underGuide = (page, sel) =>
  page.evaluate(
    ([g, sel]) => {
      const meets = (a, b) =>
          Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5,
        gb = document.querySelector(g).getBoundingClientRect(),
        notes = [...document.querySelectorAll('#toast .toast-card')]
          .map(c => c.getBoundingClientRect())
          .filter(r => r.height > 0),
        rows = [...document.querySelectorAll(sel)]
          .filter(el => el.getBoundingClientRect().height > 0)
          .map(el => {
            const r = el.getBoundingClientRect(),
              hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
            return {
              text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 24),
              under: meets(r, gb),
              noted: notes.some(n => meets(r, n)),
              whole:
                r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5,
              seen: !!hit && (el === hit || el.contains(hit)),
              at: [r.left, r.top, r.right, r.bottom].map(Math.round).join(','),
            };
          });
      return {
        rows,
        notes: notes.length,
        guide: [gb.left, gb.top, gb.right, gb.bottom].map(Math.round).join(','),
      };
    },
    [GUIDE, sel],
  );
const SCORES = '#app .report-parts li b',
  NEXT_STEP = '#app .home-bar';
// `whole`: each must be whole in the window as well (in a shorter window the page may be scrolled to the rest).
async function clearOf(page, h, sel, moment, whole) {
  await page.waitForTimeout(SETTLE_MS);
  const u = await underGuide(page, sel),
    bad = u.rows.filter(x => x.under || x.noted || (x.whole ? !x.seen : whole));
  h.check(
    u.rows.length > 0 && bad.length === 0,
    `${moment}: ${sel === SCORES ? `the report card’s ${u.rows.length} scores are` : 'Overview’s next step is'} ${whole ? 'whole in view and ' : ''}clear of the guide at ${u.guide} and of ${u.notes} notice(s) (${bad.map(x => `${x.text} at ${x.at}${x.under ? ' under it' : ''}${x.noted ? ' under a notice' : ''}${x.whole ? '' : ', cut off'}${x.seen ? '' : ', covered'}`).join('; ') || 'all'})`,
  );
}
const act = page => press(page, `${GUIDE} [data-action="demo-outcome"]`);
const stepIs = (page, step) =>
  page.waitForFunction(
    ([g, s]) => document.querySelector(`${g} .demo-outcome`)?.dataset.step === s,
    [GUIDE, step],
  );
const largerText = async (page, on) => {
  const btn = `${GUIDE} [data-action="demo-a11y"][data-kind="text"]`;
  await press(page, btn);
  await page.waitForFunction(
    ([b, on]) => document.querySelector(b)?.getAttribute('aria-pressed') === on,
    [btn, String(on)],
  );
};
const contentClear = ([w, hpx], browser, whole = true) => ({
  name: `demo: at ${w}×${hpx} in ${browser === 'webkit' ? 'WebKit' : 'Chrome'} the report card’s scores (chapters 5 and 9) and Overview’s next step (chapter 8) are ${whole ? 'whole in view and ' : ''}never under the guide, with and without Larger text`,
  viewport: [w, hpx],
  touch: w < 761,
  browser,
  settings: LOW,
  run: async (page, h) => {
    await enterDemo(page, h);
    await press(page, `${GUIDE} [data-action="demo-go"][data-step="${at('outcomes')}"]`);
    await onView(page, 'bracket');
    await stepIs(page, 'play');
    await act(page); // the close game, played to its end: its result opens
    await page.waitForSelector('#modal[open] .result-charts', { timeout: 30_000 });
    await press(page, '#modal [data-action="close"]');
    await onView(page, 'bracket');
    await stepIs(page, 'season');
    await act(page);
    await onView(page, 'season');
    await stepIs(page, 'banner');
    await clearOf(page, h, SCORES, 'chapter 5, the season’s end', whole);
    await act(page);
    await onView(page, 'game');
    await page.waitForSelector(`${GUIDE} [data-action="demo-other"]`);
    await press(page, `${GUIDE} [data-action="demo-other"]`);
    await onView(page, 'season');
    await page.waitForSelector(`${GUIDE} .demo-other`);
    await clearOf(page, h, SCORES, 'chapter 5, another seeded season', whole);
    await press(page, `${GUIDE} [data-action="demo-other-back"]`);
    await page.waitForFunction(g => !document.querySelector(`${g} .demo-other`), GUIDE);
    for (const id of ['built', 'journey', 'access']) await next(page, at(id));
    await onView(page, 'home');
    await clearOf(page, h, NEXT_STEP, 'chapter 8', whole);
    await largerText(page, true);
    await clearOf(page, h, NEXT_STEP, 'chapter 8 with Larger text', whole);
    await next(page, at('closing'));
    await onView(page, 'season');
    await clearOf(page, h, SCORES, 'chapter 9 with Larger text', whole);
    await back(page, at('access'));
    await largerText(page, false);
    await next(page, at('closing'));
    await clearOf(page, h, SCORES, 'chapter 9', whole);
  },
});

// ---- Key caps ----
// The close chapter's first next action, and its key cap: shown, and what it says.
const keyCap = async page => {
  await press(page, `${GUIDE} [data-action="demo-go"][data-step="${at('close')}"]`);
  await page.waitForSelector('.demo-next-action[data-step="toLate"]');
  return page.evaluate(() => {
    const kbd = document.querySelector('#app .demo-guide .demo-next-do kbd'),
      r = kbd?.getBoundingClientRect(),
      button = document.querySelector('#app [data-action="fast-decision"] kbd');
    return {
      there: !!kbd,
      shown: !!r && r.width > 0 && r.height > 0 && getComputedStyle(kbd).display !== 'none',
      key: kbd?.textContent.trim() ?? '',
      words: document.querySelector('#app .demo-guide .demo-next-do b')?.textContent.trim() ?? '',
      buttonShown: !!button && button.getBoundingClientRect().width > 0,
    };
  });
};

// The key hints the guide shows: its key caps, and its buttons' words for their keys (“Help · H”), as on screen (a
// small button's capitals are its look; a line break in them, the key laid out apart from the words); and the names a
// screen reader hears for the buttons that have a key.
const HINT_WORDS = /·\s*\S$/,
  ONE_RUN = /\S · (\S)$/; // the words and the key one run of text, a laptop's look: its key
async function keyHints(page) {
  const shown = await page.evaluate(
    ([g, hint]) => {
      const guide = document.querySelector(g),
        seen = el => el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden';
      return {
        caps: [...(guide?.querySelectorAll('kbd') ?? [])].filter(seen).map(k => k.textContent.trim()),
        words: [...(guide?.querySelectorAll('button') ?? [])]
          .filter(seen)
          .map(b => b.innerText.trim())
          .filter(x => new RegExp(hint).test(x)),
      };
    },
    [GUIDE, HINT_WORDS.source],
  );
  const names = [];
  for (const b of await page.locator(`${GUIDE} button[aria-keyshortcuts]`).all())
    if (await b.isVisible()) names.push((await b.ariaSnapshot()).match(/^- button "(.*)"/m)?.[1] ?? '?');
  return { ...shown, names };
}
const toSize = async (page, size) => {
  await press(page, `${GUIDE} [data-action="demo-size"]`);
  await page.waitForSelector(`${GUIDE}.${size}`);
};
const toChapter = async (page, id) => {
  await press(page, `${GUIDE} [data-action="demo-go"][data-step="${at(id)}"]`);
  await onStep(page, at(id));
};
// The walk: the chapters whose guide has a button with a key (and the first), each in the full guide and then the
// compact one; last the close finish, live, in its compact guide and then its full one. With each, the hints a laptop
// shows there: the keys of the words, and the caps.
const HINT_WALK = [
  { id: 'opening', full: ['G'], compact: [] },
  { id: 'rules', full: ['H', 'G'], compact: ['H'] },
  { id: 'outcomes', full: ['J', 'G'], compact: [] },
  { id: 'access', full: ['O', 'G'], compact: ['O'] },
];
const LIVE_HINTS = { compact: { caps: ['D'], words: [] }, full: { caps: ['D'], words: ['C', 'G'] } };
const keyHintsSeen = (laptop, browser) => ({
  name: laptop
    ? `demo: at 1366×768 with a mouse in ${browser === 'webkit' ? 'WebKit' : 'Chrome'} the guide shows its key hints, caps and words, full and compact`
    : `demo: at 390×844 on a touch screen in ${browser === 'webkit' ? 'WebKit' : 'Chrome'} the guide shows no key hint, cap or word, full or compact, and names its buttons without them`,
  viewport: laptop ? DESKTOP : PHONE,
  touch: !laptop,
  browser,
  settings: LOW,
  run: async (page, h) => {
    const look = async (where, want) => {
      const k = await keyHints(page),
        words = k.words.map(x => x.match(ONE_RUN)?.[1]),
        missing = [
          ...want.caps.filter(c => !k.caps.includes(c)),
          ...want.words.filter(w => !words.includes(w)),
        ];
      if (laptop) h.check(!missing.length, `${where}: shows ${JSON.stringify(want)} (${JSON.stringify(k)})`);
      else {
        h.check(!k.caps.length && !k.words.length, `${where}: no key hint (${JSON.stringify(k)})`);
        h.check(
          k.names.every(n => !HINT_WORDS.test(n)),
          `${where}: its buttons with a key are named without it (${k.names.join(' | ') || 'none'})`,
        );
      }
    };
    await enterDemo(page, h);
    for (const { id, full, compact } of HINT_WALK) {
      if (id !== 'opening') await toChapter(page, id);
      await look(`chapter ${at(id) + 1}, full guide`, { caps: [], words: full });
      await toSize(page, 'compact');
      await look(`chapter ${at(id) + 1}, compact guide`, { caps: [], words: compact });
      await toSize(page, 'full');
    }
    await toChapter(page, 'close');
    await until(page, 'toLate');
    await look('the close finish live, compact guide', LIVE_HINTS.compact);
    await toSize(page, 'full');
    await look('the close finish live, full guide', LIVE_HINTS.full);
  },
});

export const scenarios = [
  ...[
    [false, 'chrome'],
    [false, 'webkit'],
    [true, 'chrome'],
    [true, 'webkit'],
  ].map(([laptop, browser]) => keyHintsSeen(laptop, browser)),
  {
    name: 'demo: on a touch phone the guide’s next action shows no key cap, as no button there does',
    viewport: PHONE,
    touch: true,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      const k = await keyCap(page);
      h.check(k.there && /\w/.test(k.words), `the next action is there (“${k.words}”, key ${k.key})`);
      h.check(!k.shown, `its key cap does not show on a touch screen (${JSON.stringify(k)})`);
      h.check(!k.buttonShown, 'as the button it names shows none');
    },
  },
  {
    name: 'demo: on a laptop the guide’s next action shows its key cap, and a window 620 px wide or less shows none',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      const k = await keyCap(page);
      h.check(k.shown && k.key === 'D', `the key cap shows: ${k.key} (${JSON.stringify(k)})`);
      await page.setViewportSize({ width: NARROW[0], height: NARROW[1] });
      await page.waitForTimeout(SETTLE_MS);
      const narrow = await page.evaluate(() => {
        const kbd = document.querySelector('#app .demo-guide .demo-next-do kbd');
        return !!kbd && getComputedStyle(kbd).display !== 'none' && kbd.getBoundingClientRect().width > 0;
      });
      h.check(!narrow, `${NARROW[0]} px wide, it shows none, as no button does`);
    },
  },
  ...[
    [DESKTOP, 'chrome'],
    [DESKTOP, 'webkit'],
    [PHONE, 'chrome'],
    [PHONE, 'webkit'],
  ].map(([size, browser]) => noticesClear(size, browser)),
  waysOut('chrome'),
  waysOut('webkit'),
  barClear('chrome'),
  barClear('webkit'),
  {
    name: 'demo: in the close finish the guide says what the advice changed, with no “Adjustment made” notice over the huddle or the court; a screen reader still hears it',
    viewport: DESKTOP,
    settings: LOW,
    run: async (page, h) => {
      await enterDemo(page, h);
      await press(page, `${GUIDE} [data-action="demo-go"][data-step="${at('close')}"]`);
      await until(page, 'toLate');
      await press(page, '#app [data-action="fast-decision"]');
      await until(page, 'timeout');
      await press(page, '#app [data-action="timeout"]');
      await until(page, 'advice');
      await listen(page);
      await press(page, '#modal .demo-target'); // the advice the guide names
      await until(page, 'message');
      await page.waitForTimeout(SETTLE_MS);
      const said = await notices(page),
        told = await page.evaluate(
          g => [...document.querySelectorAll(`${g} .demo-decision li`)].map(li => li.textContent.trim()),
          GUIDE,
        );
      h.check(
        !said.some(x => APPLIED.test(x)),
        `no notice opens over the huddle (${said.join(' | ') || 'none'})`,
      );
      h.check(told.length > 0, `the guide says what it changed: ${told.join('; ')}`);
      await page.waitForFunction(() => (window.__heard ?? []).some(x => /Adjustment made/.test(x)), null, {
        timeout: 3000,
      });
      h.check(
        (await heard(page)).some(x => APPLIED.test(x)),
        `a screen reader hears it: ${(await heard(page)).join(' | ')}`,
      );
      // on to the final whistle, as the guide says
      await press(page, '#modal .demo-target'); // the message
      await until(page, 'toLast');
      await page.waitForFunction(() => !document.querySelector('#modal[open]'));
      await press(page, '#app [data-action="fast-decision"]');
      await until(page, 'watch');
      await press(page, '#app [data-action="speed"][data-speed="4"]');
      await press(page, '#app [data-action="step"]');
      await until(page, 'why');
      await page.waitForFunction(() => !window.__kangsArena.isPlaying(), null, { timeout: CLIP_TIMEOUT_MS });
      const end = await notices(page);
      h.check(
        !end.some(x => APPLIED.test(x)),
        `at the final whistle no “Adjustment made” is over the court (${end.join(' | ') || 'no notice'})`,
      );
      await noneOver(page, h, 'the final whistle');
    },
  },
  {
    name: 'demo: outside the demo advice taken in a timeout still answers with its “Adjustment made” notice',
    viewport: DESKTOP,
    save: saves => saves.live,
    settings: LOW,
    run: async (page, h) => {
      h.check(await h.open('game'), 'Game day opens');
      await page.waitForSelector('#app [data-action="timeout"]');
      await press(page, '#app [data-action="timeout"]');
      await page.waitForSelector('#modal[open] [data-action="advice"]', { timeout: 15_000 });
      await press(page, '#modal [data-action="advice"]');
      await page.waitForFunction(
        () => /Adjustment made/.test(document.querySelector('#toast')?.textContent ?? ''),
        null,
        {
          timeout: 3000,
        },
      );
      const said = await notices(page);
      h.check(
        said.some(x => APPLIED.test(x)),
        `the notice answers the advice (${said.join(' | ')})`,
      );
    },
  },
  ...[
    [DESKTOP, 'chrome'],
    [DESKTOP, 'webkit'],
    [PHONE, 'chrome'],
    [PHONE, 'webkit'],
  ].map(([size, browser]) => contentClear(size, browser)),
  // a 1024 x 768 projector: the guide's room starts at 1000px (css/demo.full.css); the window is too short to show all
  // of the journal at Larger text without a scroll
  contentClear([1024, 768], 'chrome', false),
];
