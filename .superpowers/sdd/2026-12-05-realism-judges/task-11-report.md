# Task 11 report: Quit and Escape on the title screen

**Status:** DONE_WITH_CONCERNS (the concerns are about this machine's e2e flakes, not the feature; see the end)

**BASE:** d02d060 (branch realism-judges at dispatch). While I worked, the branch moved on to 2d35e8d (the merge) and
a6ad40f (the controller's ledger); my commits sit on top of a6ad40f.

**Commits**

- 2c332b1 feat: Quit and Escape on the title screen
- ce3d564 test: the title's quit scenario presses by keyboard, and the arrows meet Settings under Judge demo

## What I built

- **The Quit plate.** `titlePlates` (`src/ui/views/title.js`) puts `quit` last in the quiet row (How to play, Credits,
  Import, Settings, Pause background, Quit). It is never the lead and never `primary`, so the screen still has one purple
  plate. `screens/landing.js` draws it, and `actions.js` maps `quit` (with the click sound) and `quit-back`.
- **The quit itself.** `quitGame` (pure, `views/title.js`) sets the order: confirm, then save, then `close()`, then a
  short wait. If the window is still open after that, it shows the end screen. A `close()` that throws still gets the
  end screen, after the save. `quitTitle` (`landing.js`) passes in the browser's side:
  - the existing `confirmDialog`: "Quit the game? Your season is saved first.", or "Quit the game?" when there is no
    save. Its primary button is "Quit" and Cancel is the safe default. Focus management and Escape-to-cancel are the
    component's own.
  - the store's `save()`, only when there is a season.
  - `window.close()`, then a 250 ms wait, then `window.closed`.
  - It is guarded against running twice, during the fly-in, and while the end screen is up.
- **The end screen.** It is drawn in the start form's place, using the same `.tt-sheet` panel and the same `.tt-form`
  hiding of the menu, so every layout already places it:
  - "THANKS FOR PLAYING", "Your season is saved for next time." (only when there is a save) and "You can close this tab
    now."
  - One purple "Back to the title" plate, which takes focus. The text is also announced politely.
  - Escape and a controller's B also go back, through `closeStartForm`.
  - The gym is held still while the end screen is up (`bgPaused`). Back returns to the menu with focus on Quit.
- **Escape.** `onTitleKey` (`titlePad.js`) now opens the same quit flow when `escapeQuits` (pure) says to. That is
  Escape on the title, with no start form or end screen open (those close first, as before), no dialog open, the event
  not already handled, and not a key repeat. Nothing else changed:
  - The handlers that run first still take Escape: `onPickerKey`, `onCoachKey` (lesson cards answer Escape and
    `preventDefault`), and `hold.js` (`stopPropagation`).
  - Any open `<dialog>` (Settings, Help, the confirm itself) still makes `onTitleKey` return at once.
  - Escape outside the title is untouched, because `onTitleKey` only acts while `.landing.tt` is on screen.
  - The judge demo guide is never on the title: leaving to the title ends the demo.
- **Controller.** Quit is one of the `.tt-menu` buttons, so the d-pad reaches it through `movePlate`, and A presses it.
- **Layout.** A sixth quiet plate wrapped the row at 1440×900 and on a 390 phone. I set the quiet plates a little
  tighter: `padding-inline` from `calc(var(--s) + 0.6em)` to `+ 0.35em`, and letter-spacing from 0.07em to 0.03em
  (compact keeps its own 0.05em). I measured the menu with motion on, so the pause plate shows (px are the menu's
  height):

  | Window  | Before (no Quit) | After (with Quit)                            |
  | ------- | ---------------- | -------------------------------------------- |
  | 1440×900 | 209, 1 row      | 209, 1 row                                   |
  | 1280×800 | 257, 2 rows     | 257, 2 rows (already 2 rows before)          |
  | 390×844 | 218, 2 rows      | 218, 2 rows                                  |
  | 844×390 | 208, 2 rows      | 208, 2 rows                                  |

  No window got taller. At 1280 the row could fit Quit on one line without it, but it already wrapped before, so the
  height is unchanged.
- **Handbook.** The controls list already had a row for `ESC`. `hb.c.esc` now reads "Close a window; on the title
  screen, quit", in all 7 locales.
- **Strings**, added with `scripts/i18n-set.mjs` in en, es, fr, hi, it, ja and zh: `landing.quit`, `quit.ask`,
  `quit.askSaved`, `quit.yes`, `quit.title`, `quit.saved`, `quit.close`, `quit.back`, and the changed `hb.c.esc`.
  French uses the "vous" form, as that locale already does.
- **Docs.** The title screen section of `src/ui/README.md` describes Quit, Escape and the end screen.

## TDD evidence

- **RED:** `node --test tests/quit.test.js` failed with `SyntaxError: The requested module '../src/ui/views/title.js'
  does not provide an export named 'escapeQuits'`. This was expected: the model did not exist yet. After the model, only
  the Handbook test still failed (`hb.c.esc` did not say "quit"), until the strings went in.
- **GREEN:** `node --test tests/quit.test.js tests/titleView.test.js tests/i18n.test.js tests/actions.test.js` gave
  `# pass 62`, `# fail 0`.
- `tests/quit.test.js` has 10 tests:
  - the plate: in the quiet row, never primary, lead or alt, with or without a save or the start form;
  - Cancel leaves the save untouched (only the confirm runs);
  - the order is confirm, save, close, wait, and nothing more when the window closes;
  - the end screen shows when the window stays open;
  - a `close()` that throws still saves and shows the end screen;
  - Escape on the title asks to quit;
  - Escape does not quit with the start form open, with a dialog open, when the event was already handled, or on a key
    repeat;
  - Escape outside the title never quits, and other keys never do;
  - the Handbook row is `row(kbd('ESC'), t('hb.c.esc'))` and the English text says "quit".
- `tests/titleView.test.js` now expects `quit` in the quiet row.

## Verification

- `npm test`: 1164/1164 pass, 0 fail (run before the e2e-only second commit, which changes no tested code).
  `tests/quit.test.js` and `tests/titleView.test.js` pass again after it: 46/46.
- `npm run check:ui -- --shots`: one script error, on phone-dark-mid (`Cannot read properties of null (reading
  'finished')`, at `shell.js` `transition.finished`, a View Transition and not the title). Rerun alone with
  `--only=phone-dark-mid`: "ui-check: no problems found". I looked at the title shots (desktop and phone, dark and
  light); they are from before the quiet-row tightening, which my own shots below cover.
- `npm run e2e:screens -- --only='title|access'` matches more than 100 scenarios, and the `timeout 1500` I gave it cut
  it short. So I ran the title scenarios on their own (`--only='title: '`) on my branch, then the same command on a
  clean worktree at BASE d02d060:
  - **Fail on both base and mine** (this machine's flakes: `page.click` timeouts, about 3 frames watched, "took more
    than 120 s"): a controller moves focus; each cut plays a wipe; reduced motion, the game's and the system's; every
    plate still opens what it did; New season opens the start form; the laptop sheet at 1280 and at 1440; without a
    save New season leads.
  - **Failed on mine once, then passed when rerun alone:** the gym fills the window at 1440; the lower third never
    covers him on a desktop; the reel names the move. The last one failed on base and passed on mine when the two were
    run back to back.
  - **Real change, fixed in ce3d564:** "the arrow keys move focus… down to the plate that starts nearest". The quiet
    row now has six plates on one line at 1440, so ArrowDown from Judge demo lands on Settings instead of Import. It
    passes with the new expectation.
  - **New scenario:** "title: Quit and Escape ask first, save the season and show the end screen where the window stays
    open". It passes. It checks:
    - the confirm's wording, and that its main button is Quit;
    - Escape cancels and focus goes back to Quit;
    - Escape on the menu asks too;
    - the season is written before the end screen shows;
    - the end screen says "close this tab now", hides the menu, and its one purple plate is focused;
    - Escape there goes back to the menu, on Quit;
    - Escape over Settings only closes Settings.

    It stubs `window.close` to act as a browser that keeps the window open. It presses with the keyboard, because the
    machine's slow title makes `page.click` time out. Waits are 15 s, because the confirm took about 2 s to appear here.
  - Access scenarios: the skip link (hi, text 1.8) and high contrast on the live game passed when rerun. "44 px inset on
    the live game" and "harness: build its save and stay on the title" fail on base too.
- Extra screenshots in `ui-shots/quit/` (not committed), all taken with motion on and the quiet row tightened:
  - title: `title-{1280x800,1440x900,390x844,844x390}-{dark,light}.png`
  - confirm: `confirm-{1280x800,1440x900,390x844,844x390}-dark.png` and `confirm-390x844-light.png`
  - end screen: `end-{1280x800,1440x900,390x844,844x390}-dark.png` and `end-390x844-light.png`

  The "light" shots from my scratch scenario may not have switched the theme (the title looks the same). The
  check:ui shots are the light-theme evidence.

## Files changed

`src/ui/views/title.js`, `src/ui/screens/landing.js`, `src/ui/titlePad.js`, `src/ui/actions.js`, `src/ui/css/title.css`,
`src/ui/README.md`, `src/i18n/locales/{en,es,fr,hi,it,ja,zh}.js`, `tests/quit.test.js` (new), `tests/titleView.test.js`,
`scripts/e2e/title.mjs`.

## Self-review

- One primary per screen holds: the lead on the menu, and only "Back to the title" on the end screen (the menu is
  hidden with `visibility`, and no lead glint plays because the gym is paused).
- The save is never lost. `save()` runs before `close()`, Cancel touches nothing, and the store's own `save()` already
  warns when storage fails. In the judge demo `saveKey` is the demo's, but the demo is always left before the title
  shows.
- `quitGame`'s wait of 250 ms is a guess at "the window is still open". If a browser takes longer to close a window
  that a script opened, the end screen could flash just before the window goes. That is harmless.
- `window.close()` also works in a tab whose history has a single entry (Chrome's rule). There the window really closes,
  which is the intended behaviour.

## Concerns

1. This machine's e2e run is heavily flaky: 9 title scenarios fail on the untouched base too. The quit scenario
   passes, and every scenario that differed from base passed when rerun alone.
2. The tighter quiet row is a small visual change to existing plates: less padding, less letter-spacing. Longer
   languages (fr, es) may still wrap that row at 1440, as their 5 plates may have before; I did not measure other
   locales.
