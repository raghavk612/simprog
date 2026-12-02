# Game-Style Screens Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the web-style season screens with big drawn, animated panels and cards: Prep, Game day before
tip-off, Skill tree, Roster and profiles, Home, section hubs and the Locker room. They look and behave the same on phone
and laptop, and re-lay when the device turns.

**Architecture:** Every new screen keeps the project's pattern. A pure view module in `src/ui/views/` builds the HTML
string from the save and takes the browser-only pieces (the portrait, the opponent's crest, the purple button) through a
`ctx` argument, so `node --test` can render it. A thin screen module in `src/ui/screens/` feeds it the store, and
`render()` redraws. State that must outlive a redraw (a picked card, the game plan, an unlock to celebrate) lives in the
store's `ui` flags, and motion starts after the redraw from that flag. Layout is CSS only, keyed off `data-mode`
(`compact` | `full`) and `data-facing` (`upright` | `sideways`) on `<html>`, so turning a device never re-renders.

**Tech Stack:** vanilla JS (ES modules), Vite 7, plain CSS, inline SVG drawings, `node --test`, playwright-core
driving the installed Chrome.

**Spec:** `docs/superpowers/specs/2026-11-27-game-screens-design.md`. Read it with
`docs/superpowers/specs/2026-11-27-game-screens/`: `phone.html` and `laptop.html` (the mockups), `art/` (the drawings)
and `notes/` (measured sizes, timings, strings). Where this plan says "notes §x", it means those files.

## Global Constraints

- Vanilla JS, no framework. A page is a function that returns an HTML string; `render()` rebuilds the page; buttons say
  what they do with `data-view` / `data-action`; no per-element listeners; existing `data-action` names stay.
- Season changes go through `E.*`, then `save()` and `render()`. Game rules and balance do not change: costs, effects,
  the three prep slots, unlock rules and the economy stay as they are.
- One purple (`--accent`) button per screen, the way forward. Card actions are secondary. A selected tab, filter or card
  uses the `--selected-*` tokens, never the purple fill. A disabled control says why next to it.
- Colours are tokens from the top of `theme.css` (the drawings keep their own 267 hex colours and are exempt). Font sizes
  are `calc(Npx * var(--ts, 1) * var(--ls, 1))`, and no text is under 12 px.
- No fading gradients outside `tests/theme.test.js`'s allow-list. This round adds exactly three entries, each with its
  reason: the scrim under text on drawings, the player card's metallic rim and face, and the hold button's fill.
- Uppercase comes from CSS `text-transform` only. Italic and uppercase turn off for ja, zh, hi and the Modern and
  Readable fonts, and Hindi gets no letter-spacing.
- Seven locales with identical keys, set with `node scripts/i18n-set.mjs changes.json`. Numbers go through
  `formatNumber`, plurals follow the locales' pattern, and a sentence with a bold part is built from placeholders.
- Settings every new screen honours: light theme, high contrast (7:1), forced colours, reduced motion (the system's and
  `a11y-reduced-motion`), Fewer flashes (`a11y-no-flash`), Simplified interface (`a11y-simple`), the three fonts, `--ts`
  (0.7–1.8) and the colour-vision filter.
- Layout modes: compact when the window is 620 px wide or narrower, or 480 px tall or shorter; full otherwise. Taller
  than wide is upright (panels stacked); otherwise sideways (side by side).
- Motion:
  - Screen changes take at most 260 ms. Feedback (a flight, a swap, a pop, a burst) takes up to 600 ms, the unlock
    celebration up to 2 s, profile reveals up to 900 ms, and hover 120 ms. Easing is `cubic-bezier(.2,.8,.2,1)`.
  - Only transform and opacity animate. Nothing animates on Continue, Run the week or Tip off.
  - No motion blocks input, and any input finishes it.
  - Drawings loop on 3–6 s cycles; everything else plays once and holds.
- Touch targets are at least 44 px (the Home button at least 52 px). Long text ends in an ellipsis, with the full text in
  the accessible name.
- Never edit `src/arena.js`, `src/arena/*`, `src/motion.js`, `src/choreo.js`, `src/playsim.js`, `src/ballsim.js`, the
  camera code, `src/drills3d.js`, `src/drillscenes.js`, `src/players.js`, `src/materials.js`, `src/kits.js`,
  `src/clothFit.js` or `src/arena/cast.js`. The Jerseys page's 3D stage stays as it is.
- Work on `game-screens`. Fetch and rebase on `origin/main` before each slice and before any merge. Never push, and
  never merge to `main`, without the owner's go-ahead.
- Keep `npm test` green and run `npm run format` before each commit. Commit messages are `<type>: <description>` and end
  with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Long text at the largest text size.** Spanish, French, Hindi and Japanese at text size 1.8, on a 390 px phone and a
   621 px window: panel lines, card names and buttons end in an ellipsis and nothing overflows. Pinned by Task 7's
   `--langs` and `--ts` runs, which every slice gate repeats for its screens.
2. **Input that lands during motion.** Pressing 1 three times, clicking a card mid-flight, clicking during the unlock
   celebration, two quick swaps. Expected: no double plays, no stuck classes, and the screen matches the save. Pinned
   by e2e scenarios in Tasks 9, 17 and 21.
3. **Saves at the edges.** A finished season, a live match, a break due, every move owned, 15 players (10 on the bench),
   an injured starter, no captain, an opponent without a crest, no games played yet. Expected: every new screen renders
   without script errors and shows its reason lines. Pinned by Task 7's fixtures and each screen's e2e file.
4. **Turning the device mid-interaction** (390×844 ↔ 844×390) with a picked bench card, an open profile, the skill
   sheet, a hold in progress or a card in flight. Expected: nothing lost, a hold or flight cancelled cleanly, no
   re-render. Pinned by the rotate scenarios in Tasks 11, 19, 24 and 32.
5. **Keyboard and assistive tech.**
   - Every control can be reached, and 1–7 work on Prep.
   - Holding Space or Enter unlocks, and a click without a press (assistive tech) opens the confirm dialog.
   - Esc goes cancel rename, then cancel pick, then close the profile or sheet; focus returns to the opener.

   Pinned by the keyboard scenarios in Tasks 9, 17, 21, 22 and 29.

## How the work runs

- **Teams.** *shared* owns the JS, markup, base CSS, locales and tests. *laptop* owns every `src/ui/css/*.full.css` file.
  *phone* owns every `src/ui/css/*.compact.css` file. Each task's heading names its team.
- **Per slice:**
  1. The shared tasks land on `game-screens`.
  2. Then one worktree per layout team, both from `game-screens`:
     `git worktree add ../simprog-laptop -b gs-laptop game-screens` and
     `git worktree add ../simprog-phone -b gs-phone game-screens`, then `ln -s ../simprog/node_modules node_modules` in
     each.
  3. A layout team edits only its own stylesheets and its scenarios in `scripts/e2e/`. A missing class, hook or string
     goes to the shared owner as a request, never as an edit. Every phone probe set also asserts `h.targets()` is
     empty: no control under 44×44.
  4. When both finish, `git merge --no-ff gs-laptop` and `git merge --no-ff gs-phone` into `game-screens`, then
     `git worktree remove` both and delete the branches.
- **Slice gate**, on `game-screens` after the merge:
  1. `git fetch origin`; if `origin/main` moved, `git rebase origin/main`.
  2. `npm test`, then `npm run format:check`.
  3. `npm run check:ui`, then
     `npm run check:ui -- --views=<the slice's routes> --viewports=all --themes=dark,light,hc --shots`, then
     `npm run check:ui -- --views=<…> --viewports=phone,side,tablet --langs=es,ja,hi --ts=1.8`.
  4. `npm run e2e:screens`.
  5. `node scripts/perf.mjs --label gs-<n> --levels medium,low`, then `node scripts/perf.mjs --compare gs-<n-1>,gs-<n>`:
     no frame cost more than 10% worse. The e2e `frames` scenario keeps each new screen's p95 frame interval within 1.5×
     Overview's in the same run.
  6. Look at the slice's screenshots, and walk what no script covers (real drills, a full game) in `npm run dev`.

  Expected: every command clean, every screenshot as the spec describes.

## File structure

| Path | Responsibility | Slice |
| --- | --- | --- |
| `src/ui/html.js` (new) | `esc`, `html`, moved out of `markup.js` so views can run under node; `markup.js` re-exports them | 1 |
| `src/ui/layoutMode.js` (new) | the two layout modes and the facing, on `<html data-mode data-facing>` | 1 |
| `src/ui/drawings/{scenes,sessions,moves,plans,index}.js` (new) | the 44 drawings, their namespaced CSS, painting rules | 1 |
| `src/ui/uiMotion.js` (new) | motion limits, play once, flight, finish on input, count up, hold and drag maths | 1 |
| `src/ui/hold.js`, `src/ui/drag.js` (new) | delegated press-and-hold and drag-onto-target | 1 |
| `src/ui/views/panel.js`, `playerCard.js` (new) | the drawn panel, the broadcast slab, the player card | 1 |
| `src/ui/sheet.js` (new) | dev-only component sheet at `/?sheet` | 1 |
| `src/ui/css/game.css` (new) | motion tokens and the shared components' look | 1 |
| `scripts/fixtures.mjs`, `scripts/screens-e2e.mjs`, `scripts/e2e/*.mjs` (new) | saves for checks; the browser scenarios | 1+ |
| `src/prepPlan.js` | day slots added to the Prep rules | 2 |
| `src/ui/views/prepBoard.js` (new) | the card board's model and markup | 2 |
| `src/ui/views/gameday.js` (new) | the game plan, the tale of the tape, the matchup screen | 3 |
| `src/skillsView.js` | the tree rewritten as badges, lanes and paths | 4 |
| `src/ui/views/court.js`, `profile.js` (new) | court order, rating, swaps; the full-screen profile | 5 |
| `src/ui/views/hub.js`, `sectionHub.js` (new) | Home's panels and lines; the section hubs | 6 |
| `src/ui/screens/hub.js`, `hubs.js`, `lockers.js` (new) | Home, the hubs and the Locker room pages | 6 |
| `src/ui/css/<screen>.css`, `.full.css`, `.compact.css` (new) | per screen: shared look, laptop layout, phone layout; screens are prep, gameday, skills, roster, shell | 2–6 |

Stylesheets load in this order from `src/main.js`: `style.css`, `theme.css`, `ui/css/game.css`, then per slice
`<screen>.css`, `<screen>.full.css` and `<screen>.compact.css`, then `a11y.css` last. High contrast and forced colours
for the new components go at the end of `a11y.css`.

**Calls this plan makes** beyond the spec (each one is what the builder was left to decide):

- The foundation builds what three or more screens share: the drawings, the panel and slab, the player card, motion and
  layout modes. The session card and day slot, the move badge and the game-plan card are each used by one screen, so
  each is built in its own slice by the shared team, still once for both devices.
- The layout mode lives on `<html>`, set from script and tested, not in media queries repeated per file.
- The session drawings are keyed by the game's keys, so the art's `dinner` is `bond` and its `clinic` is `fundraise`.
- Drawing loops are phase-locked to the page clock, so a redraw never restarts them. Off-screen drawings skip painting
  through `content-visibility: auto`.
- Game day before tip-off keeps `stage('game-arena')` (the gym stays in view, and its framing belongs to the 3D
  session). The matchup screen is laid out around it.
- The routes are `hub` (Home), `hubTeam`, `hubSeason`, `hubShop` and `lockers`. `subnavGo` becomes `dockedGo` once the
  band goes.
- A card dropped on an open day plays into that day; a card played any other way goes to the first open day.
- The hold button carries `data-hold` and `aria-disabled`, not `disabled`, so a blocked press can still shake.

---

## Slice 1: Foundation and art library

### Task 1 [shared]: Stylesheets for the new screens, and the rules that guard them

**Files:**
- Create: `src/ui/css/game.css`
- Modify: `src/main.js:3-5` (import `./ui/css/game.css` after `theme.css`, before `a11y.css`)
- Modify: `tests/theme.test.js` (every theme rule reads the new files; four new tests)
- Modify: `src/ui/README.md` (where new CSS goes; the full/compact rule; "drawings loop, the interface plays once")

**Interfaces:**
- Produces: in `game.css` `:root`: `--t-hover: 120ms; --t-screen: 260ms; --t-flight: 460ms; --t-feedback: 600ms;
  --t-reveal: 900ms; --t-celebrate: 2000ms; --t-hold: 700ms; --ease-game: cubic-bezier(.2,.8,.2,1)`. The rule every
  later stylesheet follows: each selector in `<screen>.full.css` starts with `:root[data-mode='full']`, and each in
  `<screen>.compact.css` with `:root[data-mode='compact']`.

- [ ] **Step 1: Write the failing tests** in `tests/theme.test.js`. Replace the three hard-coded
  `['../src/style.css', '../src/a11y.css', '../src/theme.css']` loops with `CSS_FILES`, make the italic/uppercase test
  scan `theme.css` plus `UI_CSS`, and add:

```js
const UI_CSS = fs.readdirSync(new URL('../src/ui/css/', import.meta.url))
  .filter(f => f.endsWith('.css')).map(f => `../src/ui/css/${f}`);
const CSS_FILES = ['../src/style.css', '../src/theme.css', ...UI_CSS, '../src/a11y.css'];
const rules = css => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@]+)\{([^{}]*)\}/g)];
test('the new stylesheets load between theme.css and a11y.css', () => {
  const order = [...read('../src/main.js').matchAll(/import '\.\/([\w./-]+\.css)'/g)].map(m => m[1]);
  assert.deepEqual([order[0], order[1], order.at(-1)], ['style.css', 'theme.css', 'a11y.css']);
  assert.deepEqual(order.slice(2, -1).sort(), UI_CSS.map(f => f.slice(7)).sort());
});
test('interface keyframes move only transform and opacity', () => {
  for (const f of UI_CSS)
    for (const k of read(f).matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?)\n\}/g))
      for (const [, , body] of rules(k[2]))
        for (const p of body.split(';').map(d => d.split(':')[0].trim()).filter(Boolean))
          assert.ok(['transform', 'opacity'].includes(p), `${f} ${k[1]}: ${p}`);
});
test('the interface plays once: no infinite animation outside the drawings', () => {
  for (const f of UI_CSS) assert.doesNotMatch(read(f), /\binfinite\b/, f);
});
test('laptop and phone layouts stay in their own files', () => {
  for (const f of UI_CSS.filter(f => /\.(full|compact)\.css$/.test(f))) {
    const mode = f.endsWith('.full.css') ? 'full' : 'compact';
    for (const [, sel] of rules(read(f)))
      for (const s of sel.split(',').map(x => x.trim()).filter(x => x && !/^(from|to|\d+%)$/.test(x)))
        assert.ok(s.startsWith(`:root[data-mode='${mode}']`), `${f}: ${s}`);
  }
});
test('motion limits are tokens with the design’s values', () => {
  const g = read('../src/ui/css/game.css');
  for (const [k, v] of Object.entries({ hover: '120ms', screen: '260ms', flight: '460ms', feedback: '600ms',
    reveal: '900ms', celebrate: '2000ms', hold: '700ms' }))
    assert.match(g, new RegExp(`--t-${k}:\\s*${v};`), k);
  assert.match(g, /--ease-game:\s*cubic-bezier\(\.2,\s*\.8,\s*\.2,\s*1\);/);
});
```

- [ ] **Step 2: Run it.** `node --test tests/theme.test.js`. Expected: FAIL with `ENOENT` on `src/ui/css/`.
- [ ] **Step 3: Create `src/ui/css/game.css`** with the `:root` motion tokens, add the import to `src/main.js`, and update
  `src/ui/README.md`.
- [ ] **Step 4: Run it.** `node --test tests/theme.test.js`, then `npm test`. Expected: PASS, every suite green.
- [ ] **Step 5: Commit.** `npm run format`, then
  `git add src/ui/css/game.css src/main.js tests/theme.test.js src/ui/README.md` and
  `git commit -m "feat: stylesheets for the game screens, and the rules that guard them"`.

### Task 2 [shared]: Layout modes on `<html>`

**Files:**
- Create: `src/ui/layoutMode.js`, `tests/layoutMode.test.js`
- Modify: `src/main.js` (call `watchLayoutMode()` before the first `render()`)

**Interfaces:**
- Produces: `COMPACT_MAX = { width: 620, height: 480 }`;
  `layoutMode({ width, height }) → { mode: 'compact' | 'full', facing: 'upright' | 'sideways' }` (upright when
  `height > width`); `watchLayoutMode(win = window, root = document.documentElement) → () => void`, which sets
  `root.dataset.mode` and `root.dataset.facing` at once and on `resize` and `orientationchange`, and returns the
  unsubscribe. No DOM access at import time.

- [ ] **Step 1: Write the failing test.**

```js
import { layoutMode, watchLayoutMode } from '../src/ui/layoutMode.js';
test('compact up to 620 px wide or 480 px tall, full otherwise; taller than wide is upright', () => {
  for (const [width, height, mode, facing] of [[390, 844, 'compact', 'upright'], [844, 390, 'compact', 'sideways'],
    [820, 1180, 'full', 'upright'], [1280, 800, 'full', 'sideways'], [1440, 900, 'full', 'sideways'],
    [620, 900, 'compact', 'upright'], [621, 900, 'full', 'upright'], [1000, 480, 'compact', 'sideways'],
    [1000, 481, 'full', 'sideways'], [500, 500, 'compact', 'sideways']])
    assert.deepEqual(layoutMode({ width, height }), { mode, facing }, `${width}×${height}`);
});
test('watching sets the mode at once, follows resizes and stops when asked', () => {
  const on = {}, root = { dataset: {} };
  const win = { innerWidth: 390, innerHeight: 844, addEventListener: (t, f) => (on[t] = f),
    removeEventListener: t => delete on[t] };
  const stop = watchLayoutMode(win, root);
  assert.deepEqual({ ...root.dataset }, { mode: 'compact', facing: 'upright' });
  Object.assign(win, { innerWidth: 1280, innerHeight: 800 });
  on.resize();
  assert.deepEqual({ ...root.dataset }, { mode: 'full', facing: 'sideways' });
  stop();
  assert.equal(on.resize, undefined);
});
```

- [ ] **Step 2: Run it.** `node --test tests/layoutMode.test.js`. Expected: FAIL with "Cannot find module".
- [ ] **Step 3: Implement** `layoutMode` and `watchLayoutMode` in `src/ui/layoutMode.js`, and call it from `main.js`.
- [ ] **Step 4: Run it.** `node --test tests/layoutMode.test.js`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: compact and full layout modes on the page root"`.

### Task 3 [shared]: Section, branch, session and card colours

**Files:**
- Modify: `src/theme.css` (the dark block `:root, #arena { … }` and the light block
  `html.theme-light:not(.a11y-high-contrast) { … }`)
- Modify: `src/a11y.css` (high-contrast values)
- Modify: `tests/theme.test.js`

**Interfaces:**
- Produces these tokens. Dark values are pinned by the spec and the notes. The light block redefines every one of them,
  because the existing light test requires it.
  - Sections: `--sec-week: #7c4dff`, `--sec-team: #f5b82e`, `--sec-season: #3d8bff` and `--sec-shop: #2fd08a`, each with
    `--sec-<g>-ink` for text on it.
  - Branches: `--br-shooter: #ff9f1c`, `--br-slasher: #ff4d5e` and `--br-post: #3d8bff`, each with `--br-<b>-ink`.
  - Sessions: `--ses-shooting: #ff9f1c`, `--ses-defense: #3d8bff`, `--ses-recovery: #19c3a3`, `--ses-study: #9b7bff`,
    `--ses-bond: #ff5fa2`, `--ses-fundraise: #7bd94a` and `--ses-film: #ff4d5e`.
  - Card tiers: `--tier-gold: #f2b233`, `--tier-silver: #c8b6ff` and `--tier-base: #9aa0b0`. These are unchanged in
    light mode, since the cards stay dark.
  - In high contrast, every `--sec-*`, `--br-*` and `--ses-*` maps to a colour at 7:1 against `--page`.

- [ ] **Step 1: Write the failing test.** Parse both blocks, using a hex → relative-luminance helper inside the test:

```js
test('each section and branch colour carries readable text in dark and light', () => {
  for (const block of [darkBlock, lightBlock])
    for (const g of ['sec-week', 'sec-team', 'sec-season', 'sec-shop', 'br-shooter', 'br-slasher', 'br-post'])
      assert.ok(contrast(hex(block, `--${g}-ink`), hex(block, `--${g}`)) >= 4.5, g);
});
```

- [ ] **Step 2: Run it.** `node --test tests/theme.test.js`. Expected: FAIL (tokens missing).
- [ ] **Step 3: Add the tokens.** Pick light-mode and high-contrast values that pass, and keep the dark values as
  given.
- [ ] **Step 4: Run it.** `npm test`. Expected: PASS, including the existing "light mode defines every colour" test.
- [ ] **Step 5: Commit.** `git commit -m "feat: section, branch, session and card tier colours"`.

### Task 4 [shared]: The drawings library

**Files:**
- Create: `src/ui/drawings/scenes.js` (sections and pages), `sessions.js`, `moves.js`, `plans.js`, ported from
  `docs/superpowers/specs/2026-11-27-game-screens/art/kangs-art-*.js`. Each IIFE becomes an ES module that exports its
  group object and its CSS string, and keeps its template functions.
- Create: `src/ui/drawings/index.js`, `tests/drawings.test.js`
- Modify: `src/ui/shell.js`:
  - `render()` calls `syncDrawings(app)` after the page is drawn.
  - `applyArena()` toggles `gfx-low` on `<html>` when `a.graphics === 'low' || arena.level === 'low'`. Reading
    `arena.level` only, never changing the gym.
- Modify: `src/main.js` (`installDrawings()` before the first render)
- Modify: `src/a11y.css`: `.a11y-high-contrast .ka-art{display:none}`, and `@media (forced-colors: active)` the same
- Modify: `tests/i18n.test.js` (add `../src/ui/views/` and `../src/ui/drawings/` to the scanned `UI` folders)

**Interfaces:**
- Produces:
  - `DRAWING_KEYS`:
    - `sections`: `['week', 'team', 'season', 'shop']`.
    - `pages`: `['overview', 'prep', 'gameday', 'roster', 'locker', 'journal', 'bracket', 'standings', 'data', 'tryouts',
      'staff', 'skills', 'gear', 'jerseys']`.
    - `sessions`: `PREP` from `src/prepPlan.js`, in its order.
    - `moves`: `[...BASIC_MOVES, ...every SKILL_TREE key]`.
    - `plans`: `['balanced', 'zone', 'pressure', 'perimeter', 'steady', 'fast']`.
  - `drawing(group, key, { cls = '' } = {}) → string`. It returns
    `<span class="ka-art ka-art-<group> <cls>" aria-hidden="true">` around the `<svg focusable="false">`, whose root
    classes are `ka ka-g-<sc|se|mv|pl> ka-key-<group>-<key>`. Every `id`, `url(#…)` and `href="#…"` gets a per-copy
    suffix from a module counter. An unknown group or key returns `''`.
  - `drawingCss() → string`, the four groups' rules plus these:
    - Every class and keyframe is namespaced by group: `ka-sc-*` (scenes), `ka-se-*` (sessions), `ka-mv-*` (moves),
      `ka-pl-*` (plans).
    - The sessions' `.ka [class]{transform-origin:center}` becomes `.ka-g-se [class]{…}`.
    - The still frame:
      `@media (prefers-reduced-motion: reduce){.ka,.ka *{animation:none!important}}` and
      `.a11y-reduced-motion .ka,.a11y-reduced-motion .ka *,.gfx-low .ka,.gfx-low .ka *{animation:none!important}`.
    - The sessions' and moves' still poses apply under those same selectors.
    - `.ka-art{position:absolute;inset:0;content-visibility:auto}` and `.ka-art>svg{width:100%;height:100%}`.
  - `installDrawings(doc = document) → void` adds `<style id="ka-css">` once.
  - `syncDrawings(root) → void` sets `startTime = 0` on every infinite animation under `root`, so each loop keeps its
    phase across a redraw.

- [ ] **Step 1: Write the failing tests.**

```js
import { DRAWING_KEYS, drawing, drawingCss } from '../src/ui/drawings/index.js';
const ids = s => [...s.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
const refs = s => [...s.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)].map(m => m[1] || m[2]);
test('44 drawings: 4 sections, 14 pages, 7 sessions, 13 moves and 6 game plans, keyed like the game', () => {
  assert.deepEqual(DRAWING_KEYS.sessions, PREP);
  assert.deepEqual([...DRAWING_KEYS.moves].sort(),
    [...BASIC_MOVES, ...Object.values(SKILL_TREE).flat().map(n => n.key)].sort());
  assert.deepEqual(DRAWING_KEYS.plans, ['balanced', 'zone', 'pressure', 'perimeter', 'steady', 'fast']);
  assert.equal(Object.values(DRAWING_KEYS).flat().length, 44);
  for (const [g, keys] of Object.entries(DRAWING_KEYS))
    for (const k of keys) assert.match(drawing(g, k), /^<span class="ka-art ka-art-/, `${g}.${k}`);
});
test('a drawing is decoration: hidden from screen readers, never focusable, digits only', () => {
  for (const [g, keys] of Object.entries(DRAWING_KEYS)) for (const k of keys) {
    const d = drawing(g, k);
    assert.match(d, /^<span[^>]*aria-hidden="true"/);
    assert.match(d, /<svg[^>]*focusable="false"/);
    for (const m of d.matchAll(/<text[^>]*>([^<]*)</g)) assert.doesNotMatch(m[1], /\p{L}/u, `${g}.${k}`);
  }
});
test('two copies of one drawing share no id, and each copy points only at its own ids', () => {
  const a = drawing('moves', 'spin'), b = drawing('moves', 'spin');
  assert.deepEqual(ids(a).filter(x => ids(b).includes(x)), []);
  for (const c of [a, b]) for (const r of refs(c)) assert.ok(ids(c).includes(r), r);
});
test('the merged stylesheet has no collisions: classes and keyframes namespaced by group, none twice', () => {
  const css = drawingCss(), frames = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map(m => m[1]);
  assert.equal(new Set(frames).size, frames.length);
  for (const f of frames) assert.match(f, /^ka-(sc|se|mv|pl)-/);
  for (const c of new Set([...css.matchAll(/\.(ka[\w-]*)/g)].map(m => m[1])))
    assert.match(c, /^ka(-g-(sc|se|mv|pl)|-key-[\w-]+|-art(-\w+)?|-(sc|se|mv|pl)-[\w-]+)?$/, c);
});
test('no rule animates a drawing’s root, so the Spin badge stops spinning', () => {
  for (const m of drawingCss().matchAll(/([^{}]+)\{([^{}]*animation[^{}]*)\}/g))
    assert.doesNotMatch(m[1], /\.ka-(key|g)-[\w-]+\s*(,|$)/, m[1]);
});
test('reduced motion (the system’s or the game’s) and Low graphics stop every drawing, root included', () => {
  const css = drawingCss();
  assert.match(css, /prefers-reduced-motion: reduce\)\s*\{\s*\.ka,\s*\.ka \*\s*\{\s*animation:\s*none\s*!important/);
  for (const c of ['a11y-reduced-motion', 'gfx-low']) assert.ok(css.includes(`.${c} .ka,`) && css.includes(`.${c} .ka *`), c);
});
test('an unknown drawing is empty, not an error', () => {
  assert.equal(drawing('moves', 'nope'), '');
  assert.equal(drawing('nope', 'week'), '');
});
```

- [ ] **Step 2: Run it.** `node --test tests/drawings.test.js`. Expected: FAIL with "Cannot find module".
- [ ] **Step 3: Port the four files** with the fixes in notes `phone-and-art.md` B1, and implement `index.js`. Then wire
  it into `shell.js`, `main.js` and `a11y.css`.
- [ ] **Step 4: Run it.** `node --test tests/drawings.test.js`, then `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: the 44 drawings as inline SVG, namespaced, with a still frame"`.

### Task 5 [shared]: Motion helpers: play once, flight, hold to confirm, drag

**Files:**
- Create: `src/ui/uiMotion.js`, `src/ui/hold.js`, `src/ui/drag.js`, `tests/uiMotion.test.js`
- Modify: `src/ui/actions.js` (export `runAction(action, el)`, the body of today's `onAction` after its `data-view`
  branch; `onAction` calls it)
- Modify: `src/ui/shell.js` (import `reducedMotion` from `uiMotion.js` in place of its local copy)
- Modify: `src/main.js` (`installFinishOnInput(document)`;
  `bindHold(document, { run: runAction, confirm: q => confirmDialog(q) })`)

**Interfaces:**
- Produces, in `uiMotion.js` (no DOM access at import):
  - `MOTION_MS = { hover: 120, screen: 260, flight: 460, feedback: 600, reveal: 900, celebrate: 2000, hold: 700 }`.
  - `reducedMotion(doc = document) → boolean`, true for the game's class or the system setting.
  - `holdFraction(elapsed, ms = MOTION_MS.hold) → number`, clamped to 0–1.
  - `holdOutcome({ pressed, elapsed }) → 'confirm' | 'drain' | 'ask'`.
  - `dragStarted(dx, dy) → boolean`, true from 6 px of travel.
  - `playOnce(el, cls) → void` adds `cls` and removes it on `animationend`, or after `MOTION_MS.celebrate`. It does
    nothing under reduced motion, and under Fewer flashes when `cls` is a burst or flash.
  - `flight(fromRect, toEl, { ms = MOTION_MS.flight, hop = 24 } = {}) → { finish(): void }` flies a
    `position:fixed; pointer-events:none` clone of `toEl` from `fromRect` to `toEl`'s box with a hop, using the Web
    Animations API. `toEl` stays `visibility:hidden` until the clone lands, and under reduced motion it lands at once.
  - `countTo(el, from, to, ms = 420) → void` animates the number with `formatNumber`; under reduced motion it jumps.
  - `finishAll() → void` ends every flight, count and play-once at its end state.
  - `installFinishOnInput(doc) → void`: capture-phase `pointerdown` and `keydown` call `finishAll()`.
- Produces, in `hold.js`: `bindHold(doc, { run, confirm }) → void`, delegated on `button[data-hold]`:
  - A pointer press, or Space or Enter held down, starts the hold. The button's `--hold` property follows
    `holdFraction`.
  - Releasing early drains the fill. Reaching 700 ms calls `run(btn.dataset.hold, btn)`.
  - On `aria-disabled="true"`, a press plays `.shake` once and does nothing else.
  - A `click` with no press before it (assistive tech) runs `await confirm(btn.dataset.holdAsk)`, then `run`.
  - Escape and a window `resize` cancel a hold.
- Produces, in `drag.js`: `bindDrag(root, { source, target, onDrop }) → () => void`:
  - A pointer drag of a `source` element (past `dragStarted`) moves a ghost with the pointer and marks valid `target`s
    `.drop-ok`.
  - Release over one calls `onDrop(sourceEl, targetEl)`.
  - A press without travel stays a click.

- [ ] **Step 1: Write the failing tests.**

```js
import { MOTION_MS, holdFraction, holdOutcome, dragStarted } from '../src/ui/uiMotion.js';
test('a hold confirms at 700 ms, drains before it, and a click without a press asks first', () => {
  assert.equal(holdOutcome({ pressed: true, elapsed: 699 }), 'drain');
  assert.equal(holdOutcome({ pressed: true, elapsed: 700 }), 'confirm');
  assert.equal(holdOutcome({ pressed: false, elapsed: 0 }), 'ask');
  assert.deepEqual([holdFraction(350), holdFraction(-5), holdFraction(9000)], [0.5, 0, 1]);
});
test('a drag starts after 6 px of travel, so a tap stays a click', () => {
  assert.deepEqual([dragStarted(3, 4), dragStarted(6, 0), dragStarted(-4, -5)], [false, true, true]);
});
test('the motion limits in script match the stylesheet’s tokens', () => {
  const css = fs.readFileSync(new URL('../src/ui/css/game.css', import.meta.url), 'utf8');
  for (const [k, ms] of Object.entries(MOTION_MS)) assert.match(css, new RegExp(`--t-${k}:\\s*${ms}ms;`), k);
});
```

- [ ] **Step 2: Run it.** `node --test tests/uiMotion.test.js`. Expected: FAIL with "Cannot find module".
- [ ] **Step 3: Implement** the three modules, export `runAction` from `actions.js`, and wire `main.js`.
- [ ] **Step 4: Run it.** `node --test tests/uiMotion.test.js`, then `npm test`. Expected: PASS, with `actions.test.js`
  still green.
- [ ] **Step 5: Commit.** `git commit -m "feat: motion helpers: play once, flight, hold to confirm, drag"`.

### Task 6 [shared]: Panels, slabs and player cards

**Files:**
- Create: `src/ui/html.js` (move `esc` and `html` here verbatim; `src/ui/markup.js` re-exports them)
- Create: `src/ui/views/panel.js`, `src/ui/views/playerCard.js`, `tests/panel.test.js`, `tests/playerCard.test.js`,
  `src/ui/sheet.js`
- Modify: `src/ui/css/game.css` (the panel, slab and player card; `shake`, `pop` and `burst` keyframes)
- Modify: `src/main.js`: in dev with `?sheet`, draw `sheet()` instead of the title screen, and bind holds to set
  `window.__held`
- Modify: `tests/theme.test.js`: the gradient allow-list gains `\.ka-scrim` (the scrim under text on drawings, for
  readability) and `\.pc-rim|\.pc-face` (the player card's metallic rim and face, the approved card look)
- Modify: the locales, through `scripts/i18n-set.mjs`, with the `pc.*` aria strings below

**Interfaces:**
- Consumes: `drawing` (Task 4).
- Produces:
  - `panelHtml(o) → string`, with
    `o = { group, art: [drawGroup, drawKey], title, line, icon = '', badge = '', way = '', view = '', action = '',
    attrs = '', cls = '' }`:
    - One `<button class="gp-panel gp-<group> <cls>">`, with `data-view` or `data-action`, `data-group="<group>"` and
      `aria-label="<title>. <line>[. <badge>]"`.
    - Inside it: the drawing, `<span class="ka-scrim">`, the 6 px bar `<i class="gp-bar">`, the icon disc
      `<span class="gp-disc">`, `<b class="gp-title">`, `<span class="gp-line">`, and the gold
      `<span class="gp-badge">` when `badge` is set.
    - When `way` is set, the purple `<span class="gp-way">` holds the way forward. The whole panel is that one
      button.
    - Visible text is `aria-hidden`; the label carries it.
  - `slabHtml({ cls = '', body }) → string` draws the broadcast slab: a slanted `::before` plate at `--slant`, and the
    element stays a rectangle, so its focus ring is whole.
  - `cardTier(ovr) → 'gold' | 'silver' | 'base'`: gold from 80, silver from 72 to 79, base below 72.
  - `playerCardHtml(p, ctx, opts) → string`, with `ctx = { state, avatar }` and
    `opts = { size: 'big' | 'small' | 'mini', role: 'starter' | 'bench', action = 'player', picked = false,
    pending = '', stats = true }`:
    - `<div class="pc pc-<size> pc-<tier>" data-id data-role>` wraps two buttons, because a button can't hold one:
      - The hit area `<button class="pc-main" data-action="<action>" data-id aria-label>`.
      - With `stats`, the profile button `<button class="pc-open" data-action="player" data-id aria-label>`
        ("Open profile").
    - The card shows a giant number, `ctx.avatar(p, px)`, OVR, position and `#number`, first and last name, the
      archetype chip (`tv(E.ratings(p).archetype)`), energy and morale bars, and `<b class="pc-cap">` "C" when
      `state.captain === p.id`.
    - An ineligible player carries `<span class="pc-warn">`. With `stats`, `<span class="pc-stats">` (PPG/RPG/APG) and
      the profile button show on hover, focus or `picked`.
    - The hit area's name is `t('pc.aria', { name, pos, ovr, role, then })`. `then` is `pc.opens` ("Opens profile"),
      `pc.pick` ("Pick to swap in") or `pc.swapFor` ("Swaps with {name}"), depending on `opts`.
  - Settings apply to every component:
    - A panel with a drawing stays dark in light mode.
    - In high contrast and forced colours (the end of `a11y.css`), the panel shows its colour edge, icon and text on a
      solid plate.
    - `a11y-simple` hides the decorative extras: index numbers, sheens and particles.
    - `a11y-no-flash` removes bursts, flashes and glints.
  - `sheet() → string` (dev only) shows all 44 drawings by group, four panels (one with a badge and a way), player
    cards in three sizes and three tiers, a hold button, and two copies of `moves.spin`.

- [ ] **Step 1: Write the failing tests.**

```js
test('the rim shows the tier by overall: gold from 80, silver 72 to 79, grey below', () => {
  assert.deepEqual([80, 79, 72, 71].map(cardTier), ['gold', 'silver', 'silver', 'base']);
});
test('a card names the player, position, overall and role, and what pressing it does', () => {
  const s = season(), p = s.players.find(x => x.starter);
  const h = playerCardHtml(p, { state: s, avatar: () => '<svg></svg>' }, { size: 'big', role: 'starter' });
  const label = /aria-label="([^"]*)"/.exec(h)[1];
  for (const part of [p.name, String(E.ratings(p).ovr), t('pc.opens')]) assert.ok(label.includes(part), part);
  assert.match(h, /data-action="player"/);
});
test('the captain carries a C, an ineligible player a warning, and the stats strip is optional', () => {
  const s = season(), p = s.players.find(x => x.starter), ctx = { state: s, avatar: () => '' };
  s.captain = p.id;
  p.injury = 2;
  const h = playerCardHtml(p, ctx, { size: 'small', role: 'starter' });
  assert.match(h, new RegExp(`class="pc-cap"[^>]*>${t('captain.c')}<`));
  assert.match(h, /class="pc-warn"/);
  assert.match(h, /class="pc-stats"/);
  assert.match(h, /class="pc-open" data-action="player"/);
  const bare = playerCardHtml(p, ctx, { size: 'small', role: 'starter', stats: false });
  assert.doesNotMatch(bare, /class="pc-(stats|open)"/);
});
test('a panel is one button whose name carries its line and badge; the drawing is decoration', () => {
  const h = panelHtml({ group: 'week', art: ['sections', 'week'], title: 'This week', line: 'Prep for Bothell',
    badge: 'Next step', view: 'practice' });
  assert.equal((h.match(/<button/g) || []).length, 1);
  assert.match(h, /aria-label="This week\. Prep for Bothell\. Next step"/);
  assert.match(h, /<span class="ka-art[^"]*" aria-hidden="true">/);
});
test('a panel with a way forward carries the purple plate inside its one button', () => {
  assert.match(panelHtml({ group: 'week', art: ['sections', 'week'], title: 'x', line: 'y', way: 'Prep for Bothell' }),
    /<span class="gp-way"[^>]*>Prep for Bothell/);
});
```

- [ ] **Step 2: Run it.** `node --test tests/panel.test.js tests/playerCard.test.js`. Expected: FAIL with "Cannot find
  module".
- [ ] **Step 3: Implement** the modules, the CSS (slant plates on `::before`; the scrim; tier rims; states; focus
  rings), the locale keys and the sheet.
- [ ] **Step 4: Run it.** `npm test`. Expected: PASS. Then open `npm run dev` at `/?sheet` at 1440×900 and 390×844, and
  check that the drawings animate, the cards show three tiers, and reduced motion gives a still frame.
- [ ] **Step 5: Commit.** `git commit -m "feat: drawn panels, broadcast slabs and player cards"`.

### Task 7 [shared]: Browser checks for the new screens

**Files:**
- Create: `scripts/fixtures.mjs` (moved out of `scripts/ui-check.mjs` and extended), `scripts/screens-e2e.mjs`,
  `scripts/e2e/foundation.mjs`
- Modify: `scripts/ui-check.mjs` (saves from `fixtures.mjs`; new flags), `package.json`
  (`"e2e:screens": "node scripts/screens-e2e.mjs"`; `players-look` also adds two scripts there, so merge by keeping
  both)

**Interfaces:**
- Produces `buildSaves(root) → { pre, mid, live, finished, full, hurt, rich }`:
  - `pre` and `mid` are today's two saves.
  - `live` is `mid` after `E.startMatch`, plus 10 possessions.
  - `finished` has `finished: true` after `E.playTo(s, s.schedule.length)`.
  - `full` has 15 players, topped up with `E.addWalkOn`.
  - `hurt` has a starter with `injury = 2`.
  - `rich` has 5,000 tokens and every tree move in `s.skills`.
- Produces `ui-check.mjs` flags. The defaults keep today's run exactly.
  - `--viewports=`: names from `{ desktop: [1440, 900], laptop: [1280, 800], tablet: [820, 1180], phone: [390, 844],
    side: [844, 390] }`, or `all`; default `desktop,phone`.
  - `--themes=dark,light,hc`, where `hc` sets `highContrast: true`.
  - `--langs=en,ja,hi,es,fr`, which sets `localStorage['kangs-language']`.
  - `--ts=<0.7–1.8>`, which sets `textScale`.
  - `--views=a,b` and `--saves=pre,mid,…`.
  - Run names get `-<lang>` and `-ts<n>` suffixes when the value is not the default.
- Produces `screens-e2e.mjs`, which starts Vite and Chrome the way `ui-check.mjs` does:
  - It loads every `scripts/e2e/*.mjs`, each exporting
    `scenarios: [{ name, viewport: [w, h], save, settings = {}, touch = false, run: async (page, h) => {} }]`.
  - The helper `h` holds:
    - `check(cond, msg)`.
    - `open(view)`, the `data-view` button trick.
    - `rotate()`, which swaps width and height.
    - `layout()`, returning `{ mode, facing }`.
    - `frames(ms)`, the rAF intervals' median and p95.
    - `idle()`, which waits for no running non-drawing animations.
    - `targets()`, which lists every visible control under 44×44 px. Every phone layout task's probes assert it comes
      back empty.
  - `ui-check.mjs`'s contrast floor is 7:1 in `hc` runs and 4.5:1 otherwise.
  - It prints `ok` or `FAIL <name>: <msgs>`, takes `--only=<substring>`, and exits 1 on any failure.
- Produces these scenarios on `/?sheet`:
  - `sheet: both copies of the Spin badge paint their own gradients`: every `url(#…)` in a `.ka-art` resolves inside
    that same `.ka-art`.
  - `sheet: reduced motion stops every drawing`: `document.getAnimations()` has none running.
  - `sheet: turning the window flips data-facing without a re-render`: the same `#app` child count, and
    `data-facing` becomes `sideways`.
  - `sheet: a hold confirms at 700 ms and drains when let go at 300 ms`, read from `window.__held`.
  - `sheet: a click without a press asks first`.
  - `frames`: the sheet's p95 frame interval at Medium and Low graphics, logged.

- [ ] **Step 1: Write the scenarios** in `scripts/e2e/foundation.mjs`.
- [ ] **Step 2: Run them.** `npm run e2e:screens`. Expected: FAIL (the harness doesn't exist yet). Once it exists, any
  scenario that fails names the defect.
- [ ] **Step 3: Implement** `fixtures.mjs` and `screens-e2e.mjs`, and add the `ui-check.mjs` flags.
- [ ] **Step 4: Run them.** `npm run e2e:screens`, `npm run check:ui` and
  `npm run check:ui -- --viewports=side --langs=hi --ts=1.8 --views=home`. Expected: every scenario ok; ui-check prints
  "no problems found" as before, and the new runs complete.
- [ ] **Step 5: Commit.** `git commit -m "test: browser scenarios and a wider check matrix for the game screens"`.

**Slice 1 gate:** as in "How the work runs". There are no layout teams this slice. Save the perf label `gs-1`, and take
a `gs-0` baseline from the slice's first commit with `--no-build` reused.

---

## Slice 2: Prep card board

### Task 8 [shared]: The week as three day slots

**Files:**
- Modify: `src/prepPlan.js`, `tests/prepPlan.test.js`

**Interfaces:**
- Produces. Slots are an array of three, aligned to the days; the first `3 − planCap(s)` days are done this week.
  - `placeCard(slots, key, cap, at = null) → (string|null)[] | null` returns a new array with `key` in day `at` when
    that day is open, else in the first open day. It returns `null` when no day is open; a key already placed comes
    back as an unchanged copy.
  - `takeCard(slots, key) → (string|null)[]` empties that key's day, and gaps stay.
  - `fillSlots(s, slots, picks) → (string|null)[]` fills the open days in order with picks that are known, not placed
    and not blocked (`fillPlan`'s rules), and never moves a card.
  - `reseat(slots, cap) → (string|null)[]` moves the cards still to play, in order, into the last `cap` days (after a
    run used some days).
  - `slotsPlan(slots) → string[]` lists the filled keys in day order, which is what Run the week plays.

- [ ] **Step 1: Write the failing tests.**

```js
test('a card goes to the first open day, or to the day it is dropped on; a full week refuses it', () => {
  assert.deepEqual(placeCard([null, null, null], 'shooting', 3), ['shooting', null, null]);
  assert.deepEqual(placeCard([null, null, null], 'shooting', 3, 2), [null, null, 'shooting']);
  assert.deepEqual(placeCard(['shooting', null, 'film'], 'bond', 3), ['shooting', 'bond', 'film']);
  assert.equal(placeCard(['a', 'b', 'c'], 'film', 3), null);
  assert.equal(placeCard([null, null, null], 'film', 0), null);
  assert.deepEqual(placeCard([null, null, null], 'film', 1), [null, null, 'film'], 'days used this week come first');
  const was = ['shooting', null, null], again = placeCard(was, 'shooting', 3);
  assert.deepEqual(again, was);
  assert.notEqual(again, was);
});
test('taking a card back leaves a gap, and the next card fills the first gap', () => {
  const gap = takeCard(['shooting', 'bond', 'film'], 'shooting');
  assert.deepEqual(gap, [null, 'bond', 'film']);
  assert.deepEqual(placeCard(gap, 'study', 3), ['study', 'bond', 'film']);
});
test('one-click weeks deal into the gaps only, by Prep’s usual rules', () => {
  const s = season(), out = fillSlots(s, [null, 'bond', null], suggestedPlan(s));
  assert.equal(out[1], 'bond');
  assert.equal(new Set(out.filter(Boolean)).size, out.filter(Boolean).length);
  for (const k of out.filter(Boolean)) assert.equal(prepBlock(s, k), null);
});
test('after a run, cards still to play move into the days still open, and Run plays day order', () => {
  assert.deepEqual(reseat([null, 'bond', null], 1), [null, null, 'bond']);
  assert.deepEqual(slotsPlan([null, 'bond', 'film']), ['bond', 'film']);
});
```

- [ ] **Step 2: Run it.** `node --test tests/prepPlan.test.js`. Expected: FAIL ("placeCard is not a function").
- [ ] **Step 3: Implement** the five functions in `src/prepPlan.js`, each returning a new array.
- [ ] **Step 4: Run it.** `node --test tests/prepPlan.test.js`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: Prep's week as three day slots with gaps"`.

### Task 9 [shared]: The card board

**Files:**
- Create: `src/ui/views/prepBoard.js`, `tests/prepBoard.test.js`, `src/ui/css/prep.css`, `scripts/e2e/prep.mjs`
- Modify: `src/ui/screens/prep.js`:
  - The board replaces the list, and `slots` is the source of truth. `export let practicePlan` stays as
    `slotsPlan(slots)`, because `tutorial.js` reads it.
  - New functions: `playCard(key, at, fromRect)`, `takeBack(key)` and `onPrepKey(e)`.
  - After each render, from a `boardFx` flag: the flight, the pop and burst, or the shake.
  - The live totals, the days lighting during the run, the Week complete card, and the board after the run.
- Modify: `src/ui/actions.js`: `'plan-toggle'` plays or takes back a card; the new `'plan-day'` takes a day's card
  back; `plan-suggest` and `plan-repeat` deal the cards 90 ms apart.
- Modify: `src/main.js`: register `onPrepKey` before `onShortcut`, since Digit1–5 are camera keys there and nothing on
  Prep uses them. Add `bindDrag(app, { source: '.pb-card', target: '.pb-day', onDrop })`.
- Modify: `src/main.js:3-5` (import `ui/css/prep.css`), the locales (board strings from notes `laptop.md` §4 and
  `phone-and-art.md` A4/A9), and `tutorial.c.week.plan`, `tutorial.c.scout.scout` and `tutorial.c.drill.drill`, so
  they say "play a card into a day" rather than "add"

**Interfaces:**
- Consumes: Task 8's slot functions; `planCap`, `planEffects`, `prepBlock`, `PREP` and `prepPrimary`; `drawing`;
  `readyFigures` (`pageHead.js`); `flight`, `playOnce`, `countTo`, `finishAll`; `bindDrag`; `announce` (`src/a11y.js`).
- Produces:
  - `boardModel(s, slots, { run = null, last = null } = {}) → { cap, used, days, sessions, energy, totals, full, locked }`:
    - `days[i] = { n, state: 'done' | 'ran' | 'locked' | 'next' | 'open' | 'filled' | 'running', key, reason }`.
      `next` is the first open day; `ran` is a done day showing the session that ran there this week, from `last`;
      `reason` is `{ key, n }` for a locked day (`prep.seasonOver` when finished, `notify.finishFirst` when a match is
      live).
    - `sessions[j] = { key, n: j + 1, played: dayNumber | null, block, fx }` in `PREP` order. `block` comes from
      `prepBlock`, and `fx` from `planEffects`.
    - `energy = { now: readyFigures(s).energy, after: clamp(now + Σ placed energy, 0, 100) }`.
    - `totals = { skill, morale, chem, gpa, tokens, fans }`, summed over the placed cards.
  - `last` is `prep.js`'s `lastRun`, now `{ week, ran: string[], missed: string[] }`. `ran` collects the sessions
    passed this week, in order, across runs; `missed` keeps its meaning for `tutorial.js`.
  - `runFigures(s) → { energy, skill, morale, chem, gpa, tokens, fans }` and `runChanges(before, after) → chips[]`
    (zero changes left out), for "Week complete".
  - `boardHtml(s, slots, ctx) → string`, with `ctx = { opp, run, last, way }`. `way` is the action markup that
    `prep.js` builds from `prepPrimary`, exactly as today.
    - The lesson hooks stay: the sessions container has class `prep-list`, and the days-and-action column `prep-side`.
    - Each session is `<li class="prep-row" data-row="<key>">` holding
      `<button class="pb-card" data-action="plan-toggle" data-plan="<key>" aria-pressed="<played>">`, with its
      drawing, name, line, key number and effect chips. A blocked one gets `aria-disabled="true"` and its reason.
    - Each day is `<button class="pb-day <state>" data-action="plan-day" data-day="<n>">`, with
      `aria-label = prep.dayAria / prep.dayEmptyAria`.
- Behaviour:
  - Click or tap a card, drop it on a day, or press its number. It flies to the day (460 ms, a 24 px hop), the day pops
    and bursts in `--ses-<key>`, and the meters move.
  - If every day is full, the days shake.
  - A played card dims and shows "Day N"; clicking a filled day flies its card home.
  - Screen readers hear the totals once per change (`announce(t('prep.totalsAria', …))`).
  - Run the week starts the first drill at once; it is today's `startPractice` and `nextDrill`, unchanged.
  - While a drill is on screen its day is `running` (re-rendered under the dialog).
  - The run ends in the dialog with "Week complete" and the real `runChanges`.
  - Afterwards the board shows the days that ran, locked, and `prepPrimary` makes "Go to Game day ›" the purple.

- [ ] **Step 1: Write the failing tests** in `tests/prepBoard.test.js`, with English set. `week()` is a new season
  after `E.endBreak`; `ctx` is
  `{ opp: 'Bothell', run: null, last: null, way: '<button class="primary" data-action="practice-start">Run</button>' }`.

```js
test('a new week: three open days, the first marked next, seven sessions numbered 1–7 in Prep’s order', () => {
  const m = boardModel(week(), [null, null, null]);
  assert.deepEqual(m.days.map(d => d.state), ['next', 'open', 'open']);
  assert.deepEqual(m.sessions.map(x => [x.key, x.n]), PREP.map((k, i) => [k, i + 1]));
});
test('a placed card shows its day, and its effects move the totals and the energy after the week', () => {
  const s = week(), m = boardModel(s, ['recovery', null, null]);
  assert.equal(m.sessions.find(x => x.key === 'recovery').played, 1);
  assert.equal(m.energy.after, Math.min(100, m.energy.now + planEffects(s, 'recovery').find(c => c.k === 'energy').v));
});
test('days used this week show as done or ran; a locked day says why', () => {
  const s = week(), none = [null, null, null];
  s.actions = 1;
  assert.deepEqual(boardModel(s, none).days.map(d => d.state), ['done', 'done', 'next']);
  const ran = boardModel(s, none, { last: { week: s.week, ran: ['shooting', 'film'], missed: [] } });
  assert.deepEqual(ran.days.slice(0, 2).map(d => [d.state, d.key]), [['ran', 'shooting'], ['ran', 'film']]);
  assert.deepEqual(boardModel({ ...s, finished: true }, none).days[2],
    { n: 3, state: 'locked', key: null, reason: { key: 'prep.seasonOver' } });
  const live = week();
  E.startMatch(live);
  assert.deepEqual(boardModel(live, none).days[0].reason, { key: 'notify.finishFirst' });
});
test('a blocked session carries its reason and cannot be played', () => {
  const s = week();
  s.scouted = true;
  assert.deepEqual(boardModel(s, [null, null, null]).sessions.find(x => x.key === 'film').block, { key: 'prep.filmDone' });
  assert.match(boardHtml(s, [null, null, null], ctx), /data-plan="film"[^>]*aria-disabled="true"/);
});
test('the lessons still find the board', () => {
  const h = boardHtml(week(), [null, null, null], ctx);
  for (const sel of ['class="[^"]*prep-list', 'class="[^"]*prep-side', 'prep-row[^"]*" data-row="film"',
    'data-plan="shooting" aria-pressed="false"', 'data-action="practice-start"']) assert.match(h, new RegExp(sel));
});
test('Week complete lists the real changes and leaves out zeros', () => {
  assert.deepEqual(runChanges({ energy: 80, skill: 70, morale: 60, chem: 50, gpa: 3, tokens: 900, fans: 10 },
    { energy: 70, skill: 73, morale: 60, chem: 51, gpa: 3, tokens: 900, fans: 10 }),
    [{ k: 'energy', v: -10 }, { k: 'skill', v: 3 }, { k: 'chem', v: 1 }]);
});
```

  Then write the scenarios in `scripts/e2e/prep.mjs` (save `pre`, break ended):
  - `prep: 1, 1, 2 plays Shooting lab once and Defensive rotations next`.
  - `prep: a fourth card shakes the days and changes nothing`.
  - `prep: clicking a filled day takes its card back, and the next card fills that gap`.
  - `prep: dragging a card onto day 3 plays it there`.
  - `prep: a card clicked mid-flight is placed once, and no flight clone is left after 1 s`.
  - `prep: Run the week with film and the clinic lights each day and ends with Week complete`. These two run without a
    drill.
  - `prep: keyboard only: Tab to a card, Enter plays it; Tab to its day, Enter takes it back; focus stays on the board`.
- [ ] **Step 2: Run them.** `node --test tests/prepBoard.test.js`, then `npm run e2e:screens -- --only=prep`. Expected:
  FAIL.
- [ ] **Step 3: Implement** the view, the screen wiring, the actions, `onPrepKey`, the drag, `prep.css` (the cards,
  days and states; flight, pop, burst and shake; the energy before-and-after bar) and the strings.
- [ ] **Step 4: Run them.** `npm test`, then `npm run e2e:screens -- --only=prep`. Expected: PASS, every scenario ok.
- [ ] **Step 5: Commit.** `git commit -m "feat: Prep as a card board: play sessions into days"`.

### Task 10 [laptop]: Prep's laptop layout

**Files:**
- Create: `src/ui/css/prep.full.css`
- Modify: `src/main.js` (import it after `prep.css`), `scripts/e2e/prep.mjs` (layout probes)

**Layout** (spec "Prep: the card board", notes `laptop.md` §4):
- The header holds the week, the opponent and the date, "Prep for Bothell" and the opponent's strength.
- The meters: Rotation energy with a before-and-after bar, and Skill, Morale, Chemistry, GPA and Tokens as changes.
- Below them, the three days in a row.
- The seven sessions are slabs in two columns. Each has an art window, its name, its line, the number key and the
  effect chips.
- The foot holds the hint and Run the week.
- Upright full mode (820×1180): the same blocks stacked, with the days row above the two columns.

- [ ] **Step 1: Write the probes** (scenarios `prep layout: laptop` at 1280×800 and 1440×900, `prep layout: tablet` at
  820×1180):
  - The three `.pb-day` share one top.
  - The `.pb-card`s sit in two distinct columns.
  - `[data-action="practice-start"]` is fully inside the viewport without scrolling at 1280×800 and 1440×900.
  - At 820×1180 the days are above the first card.
  - No `.pb-card` text is under 12 px.
  - The page is no wider than the screen.
- [ ] **Step 2: Run them.** `npm run e2e:screens -- --only="prep layout"`. Expected: FAIL.
- [ ] **Step 3: Write `prep.full.css`**, every selector under `:root[data-mode='full']`, with hover at `--t-hover`.
- [ ] **Step 4: Run them.** The probes pass. Then
  `npm run check:ui -- --views=practice --viewports=desktop,laptop,tablet --themes=dark,light,hc --shots` reports no
  problems; look at the shots.
- [ ] **Step 5: Commit** (in `gs-laptop`). `git commit -m "feat: Prep board laptop layout"`.

### Task 11 [phone]: Prep's phone layout

**Files:**
- Create: `src/ui/css/prep.compact.css`
- Modify: `src/main.js` (import it after `prep.full.css`; the phone team adds this one line), `scripts/e2e/prep.mjs`

**Layout** (notes `phone-and-art.md` A4):
- Upright: the days on top, then the energy meter and the totals as chips. The sessions scroll as a list of cards, and
  Run the week is docked at the bottom, clear of the safe areas.
- Sideways: the left column holds the days stacked, the meter, the totals as a row of chips and Run the week. The
  sessions are a sideways row of tall cards on the right.

- [ ] **Step 1: Write the probes and touch scenarios** (`touch: true`):
  - `prep layout: phone upright`: days above the first card; `.page-action` within 24 px of the viewport bottom;
    `scrollWidth <= innerWidth`.
  - `prep layout: phone sideways`: the days' column left of the sessions row; the row scrolls sideways inside itself
    while the page doesn't; the totals are visible.
  - `prep touch: a tap plays a card; a touch drag onto day 2 plays it there`.
  - `prep rotate: turning mid-flight leaves the card in its day and no clone behind`.
  - `prep rotate: turning keeps the plan and the scroll`.
- [ ] **Step 2: Run them.** `npm run e2e:screens -- --only="prep"`. Expected: the new scenarios FAIL.
- [ ] **Step 3: Write `prep.compact.css`**, every selector under `:root[data-mode='compact']`.
- [ ] **Step 4: Run them.** The scenarios pass, and
  `npm run check:ui -- --views=practice --viewports=phone,side --themes=dark,light,hc --shots` reports no problems.
- [ ] **Step 5: Commit** (in `gs-phone`). `git commit -m "feat: Prep board phone layouts, upright and sideways"`.

**Slice 2 gate:** routes `practice`. Merge `gs-laptop` and `gs-phone` first.

---

## Slice 3: Game day before tip-off

### Task 12 [shared]: The game plan

**Files:**
- Modify: `src/engine.js:725` (`const COUNTER` becomes `export const COUNTER`; nothing else in the engine changes)
- Create: `src/ui/views/gameday.js` (the model part), `tests/gameplan.test.js`
- Modify: `src/ui/store.js` (`ui.gamePlan = { tactic: 'balanced', pace: 'steady' }`)
- Modify: `src/ui/playback.js` `tipOff()`: after `E.startMatch(state)`,
  `Object.assign(state.match, startingPlan(ui.gamePlan))`, then reset `ui.gamePlan` to the defaults

**Interfaces:**
- Produces:
  - `TACTICS = ['balanced', 'zone', 'pressure', 'perimeter']`, `PACES = ['steady', 'fast']` and
    `DEFAULT_PLAN = { tactic: 'balanced', pace: 'steady' }`.
  - `startingPlan(pick) → { tactic, pace }`, a validated copy that falls back to the defaults.
  - `planCards(s, pick) → { tactics: [{ key, selected, counter }], paces: [{ key, selected }] }`, where `counter` is
    true only when `s.scouted` and `COUNTER[E.opponent(s).style] === key`.

- [ ] **Step 1: Write the failing tests.**

```js
test('Balanced and Steady by default; anything unknown falls back to them', () => {
  assert.deepEqual(startingPlan({}), { tactic: 'balanced', pace: 'steady' });
  assert.deepEqual(startingPlan({ tactic: 'zone', pace: 'fast' }), { tactic: 'zone', pace: 'fast' });
  assert.deepEqual(startingPlan({ tactic: 'x', pace: 7 }), { tactic: 'balanced', pace: 'steady' });
});
test('only the counter to a scouted style carries the badge', () => {
  const s = week(), style = E.opponent(s).style;
  s.scouted = false;
  assert.ok(planCards(s, DEFAULT_PLAN).tactics.every(c => !c.counter));
  s.scouted = true;
  assert.deepEqual(planCards(s, DEFAULT_PLAN).tactics.filter(c => c.counter).map(c => c.key), [COUNTER[style]]);
});
test('the picked plan is the match’s starting tactic and pace, the fields the sideline sets', () => {
  const s = week();
  E.startMatch(s);
  Object.assign(s.match, startingPlan({ tactic: 'pressure', pace: 'fast' }));
  E.possession(s);
  assert.deepEqual([s.match.tactic, s.match.pace], ['pressure', 'fast']);
});
```

- [ ] **Step 2: Run it.** `node --test tests/gameplan.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** the model, the export, the store flag and `tipOff()`.
- [ ] **Step 4: Run it.** `npm test`. Expected: PASS, with `gameday.test.js` and `live.test.js` unchanged and green.
- [ ] **Step 5: Commit.** `git commit -m "feat: pick the game plan before tip-off"`.

### Task 13 [shared]: The matchup screen

**Files:**
- Modify: `src/ui/views/gameday.js` (`tapeRows`, `gamedayHtml`)
- Modify: `src/ui/screens/game.js`:
  - The pre-game branch of `game()` renders `gamedayHtml`, keeping `stage('game-arena')` in the page.
  - New function `pickGamePlan(kind, key)`.
  - `tipoffAction`, `readyFacts` and `fiveTable` are replaced as the tape, the five and the action. `tipoffAction`'s
    rules stay as they are.
- Modify: `src/ui/actions.js` (`'gp-pick': select(el => pickGamePlan(el.dataset.kind, el.dataset.key))`),
  `src/ui/lessons.js` (the tip-off step `five`'s spot `.right-rail` becomes `.gd-ready`)
- Create: `src/ui/css/gameday.css`, `tests/gamedayView.test.js`, `scripts/e2e/gameday.mjs`
- Modify: the locales. Add `gameplan.line.<key>` for the six plans, true to the engine: Pressure raises the steal
  chance, Fast break drains energy faster, and Spread draws from the perimeter moves. Add `gameplan.counter`
  "Counters {style}", the headings, and a line about picking the plan in `tutorial.c.tipoff.five`.

**Interfaces:**
- Consumes: `planCards`, `startingPlan`, `playerCardHtml`, `drawing`, `slabHtml`, `readyFigures`, `E.modelSnapshot`,
  `matchupLevel`, `strengthLevel`, `energyLevel`, `moraleLevel` and `E.tipoffPreview`.
- Produces:
  - `tapeRows(s) → [{ id, … }]`, one row each for `skill` (the Kangs against their strength, with the odds word),
    `energy` (with its word), `morale` (with its word), `chem`, `style`, `travel` (or home), `timeouts` and `mods`.
    `style` is either `{ unscouted: true, film: s.actions > 0 }` or `style.<x>`, and `mods` holds the chips when there
    are any.
  - `gamedayHtml(s, ctx) → string`, with
    `ctx = { avatar, crest: string | null, crestText, kangsLogo, record, stage, action, pick, arrive }`:
    - **The matchup slab:** the `pages.gameday` drawing, the `<h1 tabindex="-1">` `t('game.vs', …)`, both crests, the
      Kangs record, the opponent's strength and level, "VS" with home or away, and the line ("Game 1 of 17 ·
      Conference · Tue, Dec 1 · 5:40 PM · Bothell HS"). The crests slide in once when `ctx.arrive` is set.
    - **The tape** `.gd-ready`. While unscouted with prep days left, it carries `data-view="practice"` to Prep's film.
    - **The five:** `playerCardHtml(p, ctx, { size: 'small', role: 'starter', stats: false })` with the warning on a
      starter who can't play, and "Adjust lineup" (`rotation`, secondary).
    - **The plan:** cards `<button class="gd-plan" data-action="gp-pick" data-kind="tactic|pace" data-key aria-pressed>`,
      each with its drawing, name (`tactic.*` / `pace.*`), `gameplan.line.<key>` and the counter badge.
    - "How the model works" (`model`, secondary) and `ctx.action`.
- Tip off goes straight into the live game with nothing animating. The live half of `game()` is unchanged.

- [ ] **Step 1: Write the failing tests** in `tests/gamedayView.test.js`:
  - `the matchup names both teams, the record, the strength and the game line`.
  - `the tape shows the model’s figures: skill against strength with the odds word, energy, morale, chemistry`.
  - `unscouted: Not scouted with a way to Prep’s film while prep days remain; scouted: their style`.
  - `Balanced and Steady are pressed by default; after a pick the picked cards are`.
  - `only the scouted counter carries its badge`.
  - `a starter who can’t play carries the warning on his card`.

  Each asserts on `gamedayHtml(s, ctx)` with a stub `ctx`. Then write the scenarios in `scripts/e2e/gameday.mjs`:
  - `gameday: pick Pressure and Fast break, Tip off, and the sideline shows them` (`#tactic` and `#pace` values).
  - `gameday: Not scouted opens Prep`.
  - `gameday: with the press room pending, Tip off is secondary with the skip line` (save `mid`).
  - `gameday: an opponent without a crest shows its letters`.
  - `gameday: nothing in #app animates on Tip off`.
- [ ] **Step 2: Run them.** `node --test tests/gamedayView.test.js`, then `npm run e2e:screens -- --only=gameday`.
  Expected: FAIL.
- [ ] **Step 3: Implement** the view, the screen, the action, `gameday.css`, the strings and the lesson spot.
- [ ] **Step 4: Run them.** `npm test`, then `npm run e2e:screens -- --only=gameday`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: Game day before tip-off as a matchup screen"`.

### Task 14 [laptop]: Game day's laptop layout

**Files:** Create `src/ui/css/gameday.full.css`; modify `src/main.js` (import it) and `scripts/e2e/gameday.mjs`.

**Layout:**
- The matchup slab runs across the top, with the stage as a band under it in the left column.
- Under that, the tape on the left; the five, the game plan and the tempo on the right; Tip off at the bottom right.
- At 820×1180 the blocks stack in that order.

- [ ] **Step 1: Write the probes** (`gameday layout: laptop`, `gameday layout: tablet`):
  - The slab spans at least 90% of the content width at the top.
  - `.gd-ready`'s left edge is left of `.gd-plan`'s.
  - `[data-action="start-match"]` is in the bottom-right quadrant at 1280×800 without scrolling.
  - At 820×1180 the blocks stack in order.
  - No text is under 12 px.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Write `gameday.full.css`.**
- [ ] **Step 4: Run them.** The probes pass, and
  `npm run check:ui -- --views=game --viewports=desktop,laptop,tablet --themes=dark,light,hc --shots` is clean.
- [ ] **Step 5: Commit** (in `gs-laptop`). `git commit -m "feat: Game day matchup laptop layout"`.

### Task 15 [phone]: Game day's phone layout

**Files:** Create `src/ui/css/gameday.compact.css`; modify `src/main.js` (import it) and `scripts/e2e/gameday.mjs`.

**Layout:**
- Upright: the slab, the stage band, the tape, the five as a sideways row, the plan as a 2×2 grid and the tempo pair,
  scrolling, with Tip off docked at the bottom.
- Sideways: the slab and the tape on the left with Tip off docked under them, the stage as that column's backdrop
  under the scrim, and the five, the plan and the tempo on the right.

- [ ] **Step 1: Write the probes** (`gameday layout: phone upright`, `gameday layout: phone sideways`, and
  `gameday rotate: the picked plan stays picked`):
  - The plan cards form two columns.
  - The five's row scrolls inside itself.
  - Tip off is within 24 px of the bottom.
  - In sideways the right column starts at the slab's top.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Write `gameday.compact.css`.**
- [ ] **Step 4: Run them.** The probes pass, and
  `npm run check:ui -- --views=game --viewports=phone,side --themes=dark,light,hc --shots` is clean.
- [ ] **Step 5: Commit** (in `gs-phone`). `git commit -m "feat: Game day matchup phone layouts"`.

**Slice 3 gate:** routes `game`, plus a full game watched by hand in `npm run dev` (backquote for 64×) to confirm the
live half is unchanged.

---

## Slice 4: Skill tree

### Task 16 [shared]: The tree as badges, lanes and paths

**Files:**
- Modify: `src/skillsView.js` (rewritten; still pure, and still exporting `selectSkill`, `selectedSkill`,
  `skillNeighbour` and `skillTreeCard`), `tests/skillsView.test.js`
- Modify: the locales: `skills.hold` "Hold to unlock", `skills.holdAria` "Hold to unlock {move} for {cost} tokens",
  `skills.ask` "Unlock {move} for {cost} tokens?", `skills.progressN` "{n} / {total} moves known" and
  `skills.moreSoon` "More moves soon"

**Interfaces:**
- Consumes: `drawing('moves', key)`, `SKILL_TREE`, `BASIC_MOVES`, `unlockedMoves` and `canUnlock`.
- Produces:
  - `skillNeighbour(key, dir, axis = 'up') → string | null`:
    - With `axis` `'up'`, the lanes grow upward: ArrowUp goes to the next tier, ArrowDown to the previous, and
      ArrowLeft or ArrowRight to the neighbouring lane on the same tier.
    - With `axis` `'right'` (the phone sideways), ArrowRight goes to the next tier, ArrowLeft to the previous, and
      ArrowUp or ArrowDown to the neighbouring lane.
  - `skillTreeCard(s) → string`:
    - The header holds the progress `skills.progressN` with 13 segments, and the tokens (`formatNumber(s.tokens)`),
      since a phone has no bar.
    - `.st-tree` holds three `.st-lane[data-branch]` in `SKILL_TREE` order, with tier 1 first in the DOM. CSS puts it
      at the bottom.
    - Each move is `<button class="st-node <owned|open|blocked|locked>" id="skill-<key>" data-action="skill-select"
      data-key aria-pressed tabindex aria-label>`, holding its drawing, tier pips, cost, name and state line. Only the
      selected move is tabbable.
    - `.st-path[data-from][data-to].lit|next|locked` elements sit between nodes.
    - The base plate `.st-base` holds the five basics, owned, with their drawings.
    - Post's third tier is a dashed placeholder, `skills.moreSoon`.
    - The detail panel `.st-detail` is a labelled region, closed by `<!--/detail-->`. It holds the branch and tier,
      the state, the big badge, the name, `skills.hint.<key>`, the cost, what the move requires, and the action:
      - For an open or blocked move: `<button class="st-hold" data-hold="skill-unlock" data-key data-hold-ask
        aria-label=skills.holdAria>` with `<span class="st-hold-ring">` and `<span class="st-hold-fill">`. A blocked
        one gets `aria-disabled="true"` and `aria-describedby` pointing at its reason.
      - For an owned or locked move: the state line.
  - The line icons (`ICONS`) are gone, replaced by the drawings.

- [ ] **Step 1: Rewrite the tests.** Keep every behaviour the current suite pins: states, lane and tier order, names
  with state and cost, the detail region, a blocked move's reason, one Tab stop, the per-game pick, and every language
  renders. Point them at the new markup: the hold button replaces `skill-unlock` with
  `data-hold="skill-unlock"`, and `disabled` becomes `aria-disabled="true"`. Add:

```js
test('arrow keys follow the layout: lanes grow upward, and run rightward on a sideways phone', () => {
  assert.equal(skillNeighbour('corner', 'ArrowUp'), 'stepback');
  assert.equal(skillNeighbour('stepback', 'ArrowDown'), 'corner');
  assert.equal(skillNeighbour('corner', 'ArrowRight'), 'euro');
  assert.equal(skillNeighbour('corner', 'ArrowRight', 'right'), 'stepback');
  assert.equal(skillNeighbour('corner', 'ArrowDown', 'right'), 'euro');
  assert.equal(skillNeighbour('corner', 'ArrowDown'), null);
});
test('the hold button carries the question assistive tech gets before unlocking', () => {
  const h = skillTreeCard(game());
  assert.match(h, new RegExp(`data-hold="skill-unlock" data-key="corner"[^>]*data-hold-ask="${t('skills.ask', { move: t('shot.corner'), cost: 150 })}"`));
});
```

- [ ] **Step 2: Run it.** `node --test tests/skillsView.test.js`. Expected: FAIL.
- [ ] **Step 3: Rewrite `skillTreeCard`** and the helpers, and add the strings.
- [ ] **Step 4: Run it.** `node --test tests/skillsView.test.js`, then `npm test`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: skill tree as drawn badges on lanes with lit paths"`.

### Task 17 [shared]: Hold to unlock, the celebration and the bottom sheet

**Files:**
- Modify: `src/ui/screens/breaks.js`:
  - `skillsView()` drops `withRail`; the detail panel takes the rail's place.
  - `unlockSkill(key)` sets `ui.skillFx = key`, and after `render()` plays the celebration.
  - `onSkillKey` passes `axis = data-mode compact && data-facing sideways ? 'right' : 'up'`.
  - In compact upright, `pickSkill` opens the detail through `show(detail, { sheet: true })`.
- Modify: `src/ui/dialogs.js`:
  - `show(content, { sheet = false, full = false } = {})` toggles the `sheet` and `full` classes on `#modal`, and
    clears them on close.
  - `show` remembers the opener and returns focus to it on close.
- Modify: `src/ui/store.js` (`ui.skillFx = null`); the locales (`tutorial.c.shop.skills` gains a line on holding to
  unlock)
- Modify: `tests/theme.test.js`. The gradient allow-list gains `\.st-hold`, the hold button's fill, the third and last
  entry this round.
- Create: `src/ui/css/skills.css`, `scripts/e2e/skills.mjs`. The hold button is drawn in its branch's colour
  (`--br-<branch>`), never the purple.

**Celebration** (at most 2 s; it never blocks input, and any input jumps to its end):
- A burst at the badge (`.st-burst`, removed under Fewer flashes), then the badge flips to full colour (`.st-flip`).
- The path to the next move draws (`.st-path.draw`, `scaleY` from 0), and that move pops to available (`.st-pop`).
- The tokens count down (`countTo`), the progress segment ticks, and `notify` says `skills.unlockedMsg`, as today.
- Focus stays on the move.

- [ ] **Step 1: Write the scenarios** in `scripts/e2e/skills.mjs` (save `mid`; `rich` for the all-owned case):
  - `skills: holding Space for 700 ms unlocks Corner three; letting go at 300 ms does nothing`.
  - `skills: a click without a press asks first, and Yes unlocks`.
  - `skills: pressing a blocked hold shakes it, and its reason is next to it`.
  - `skills: clicking during the celebration ends it at once, and the next click still works`.
  - `skills: arrow keys walk the tree and keep one Tab stop`.
  - `skills (phone upright): tapping a move opens the sheet; Esc closes it and focus returns to the move`.
  - `skills: turning the phone mid-hold cancels the hold cleanly`.
  - `skills (rich): every move owned shows the last move and no hold button`.
- [ ] **Step 2: Run them.** `npm run e2e:screens -- --only=skills`. Expected: FAIL.
- [ ] **Step 3: Implement** the wiring, the celebration, the sheet, `skills.css` (badge states, lit paths, hold ring
  and fill, the sheet's look) and the tip line.
- [ ] **Step 4: Run them.** `npm test`, then `npm run e2e:screens -- --only=skills`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: hold to unlock a move, with its celebration"`.

### Task 18 [laptop]: The tree's laptop layout

**Files:** Create `src/ui/css/skills.full.css`; modify `src/main.js` and `scripts/e2e/skills.mjs`.

**Layout** (notes `laptop.md` §5): three lanes leaning right at `--slant` grow up from the base plate. The detail panel
is on the right. The tree lays out with the page, not as a fixed scaled picture.

- [ ] **Step 1: Write the probes** (`skills layout: laptop`, `skills layout: tablet`):
  - Three lanes sit side by side.
  - Tier 3's top is above tier 1's.
  - `.st-detail` is right of `.st-tree`.
  - Every text in `.st-tree, .st-detail` is at least 12 px.
  - Nothing overflows at 1280×800.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Write `skills.full.css`.**
- [ ] **Step 4: Run them.** The probes pass, and
  `npm run check:ui -- --views=skills --viewports=desktop,laptop,tablet --themes=dark,light,hc --shots` is clean.
- [ ] **Step 5: Commit** (in `gs-laptop`). `git commit -m "feat: skill tree laptop layout"`.

### Task 19 [phone]: The tree's phone layouts

**Files:** Create `src/ui/css/skills.compact.css`; modify `src/main.js` and `scripts/e2e/skills.mjs`.

**Layout** (notes `phone-and-art.md` A5):
- Upright: three columns with tier 1 at the bottom and the basics in a row below. The detail is the bottom sheet
  (`#modal.sheet`).
- Sideways: three rows running left to right, the basics in a column on the left, and the detail panel on the right.
- No label is clipped. "Ready to unlock" wraps or ends in an ellipsis; it never gets a fixed height.

- [ ] **Step 1: Write the probes** (`skills layout: phone upright`, `skills layout: phone sideways`, and
  `skills rotate: the selected move stays selected and the sheet or panel shows it`):
  - In upright, the columns' x positions are distinct and tier 1 is lowest.
  - In sideways, the rows' y positions are distinct and tier 1 is leftmost.
  - Every state line's `scrollWidth <= clientWidth`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Write `skills.compact.css`.**
- [ ] **Step 4: Run them.** The probes pass, and
  `npm run check:ui -- --views=skills --viewports=phone,side --themes=dark,light,hc --shots` is clean.
- [ ] **Step 5: Commit** (in `gs-phone`). `git commit -m "feat: skill tree phone layouts"`.

**Slice 4 gate:** routes `skills`.

---

## Slice 5: Roster and player profiles

### Task 20 [shared]: The court model

**Files:** Create `src/ui/views/court.js` (the model part) and `tests/court.test.js`.

**Interfaces:**
- Produces:
  - `courtOrder(s) → { starters: Player[5 spots], bench: Player[] }`:
    - Forwards, best overall first, take the end spots 0 and 4.
    - The other starters, best first, fill spots 2, 1, 3, 0 and 4 in that order, skipping filled ones.
    - The bench is everyone else, best overall first.
  - `flipOrder(s) → number[]`: player ids, court spots 0–4, then the bench order.
  - `lineupRating(s) → { avg, best, gap }`:
    - `avg` is the starters' mean OVR to one decimal.
    - `best` is true when the five equal what `E.autoLineup` picks on a `structuredClone(s)`.
    - `gap` is `max(0, bestAvg − avg)` to one decimal.
  - `swapStarter(s, outId, inId) → void` throws `'Finish the current game first.'` during a match. Otherwise it calls
    `E.setStarter(s, outId, false)`, then `E.setStarter(s, inId, true)`.

- [ ] **Step 1: Write the failing tests.**

```js
test('forwards stand at the ends of the arc and the best of the rest in the middle', () => {
  const { starters } = courtOrder(season());
  const pos = p => E.bio(p).position;
  if (starters.filter(p => pos(p) === 'Forward').length >= 2)
    assert.deepEqual([pos(starters[0]), pos(starters[4])], ['Forward', 'Forward']);
  const rest = starters.filter((p, i) => ![0, 4].includes(i));
  assert.ok(E.ratings(starters[2]).ovr >= Math.max(...rest.map(p => E.ratings(p).ovr)));
});
test('the bench is everyone else, best first, ten at most', () => {
  const { bench } = courtOrder(fullRoster());
  assert.equal(bench.length, 10);
  assert.deepEqual(bench.map(p => E.ratings(p).ovr), [...bench.map(p => E.ratings(p).ovr)].sort((a, b) => b - a));
});
test('profiles flip through the court, then the bench', () => {
  const s = season(), { starters, bench } = courtOrder(s);
  assert.deepEqual(flipOrder(s), [...starters, ...bench].map(p => p.id));
});
test('the starting-five rating says Best for the best five, else how far below', () => {
  const s = season();
  assert.equal(lineupRating(s).best, true);
  const top = s.players.filter(p => p.starter).sort((a, b) => E.ratings(b).ovr - E.ratings(a).ovr)[0];
  const sub = s.players.filter(p => !p.starter && E.eligible(p)).sort((a, b) => E.ratings(a).ovr - E.ratings(b).ovr)[0];
  swapStarter(s, top.id, sub.id);
  const r = lineupRating(s);
  assert.equal(r.best, false);
  assert.ok(r.gap > 0);
});
test('a swap keeps 160 minutes, and none happens during a live game', () => {
  const s = season();
  E.endBreak(s);
  const out = s.players.find(p => p.starter),
    inn = s.players.find(p => !p.starter && p.minutes === 0 && E.eligible(p));
  swapStarter(s, out.id, inn.id);
  assert.equal(E.validateLineup(s), true);
  E.startMatch(s);
  assert.throws(() => swapStarter(s, inn.id, out.id), /Finish the current game first/);
});
```

- [ ] **Step 2: Run it.** `node --test tests/court.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** the model.
- [ ] **Step 4: Run it.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: court order, flip order and the starting-five rating"`.

### Task 21 [shared]: The court, the bench and swapping

**Files:**
- Modify: `src/ui/views/court.js` (`courtHtml(s, ctx, { pick })`)
- Modify: `src/ui/screens/roster.js`:
  - The lineup view becomes the court. Full stats stays as the secondary view, unchanged.
  - New functions `rosterCardClick(id)` and `cancelPick()`.
  - `onRosterKey`: Esc cancels a pick.
  - Drag a card onto one in the other group to swap.
  - The carousel dots follow the scroll.
- Modify: `src/ui/actions.js`:
  - New `'rv-card': select(el => rosterCardClick(+el.dataset.id))`.
  - `auto-lineup`, when those five already start, says `roster.alreadyBest` and plays `.shake` on `.ct-court` instead.
- Modify: `src/ui/store.js` (`ui.rosterPick = null`)
- Create: `src/ui/css/roster.css`, `scripts/e2e/roster.mjs`
- Modify: the locales: `roster.swapped` "{in} in for {out}", `roster.alreadyBest`, `roster.bestFive`,
  `roster.swapHint` "Swap in {last}: pick a starter", `roster.rating` and `roster.ratingBest`

**Interfaces:**
- Consumes: `courtOrder`, `lineupRating`, `swapStarter`, `playerCardHtml`, `flight`, `playOnce` and `bindDrag`.
- Produces `courtHtml(s, ctx, { pick }) → string`:
  - The header row shows "Team · 12/15 players" and the "Starting five rating" meter, either `roster.ratingBest` or
    "−{gap}". The `auto-lineup` button stays here, purple only while the lineup has a problem, as today.
  - The court `.ct-court` holds five `.ct-spot[data-spot]` (never `.slot`), each with a floor ring `.ct-ring` and
    `playerCardHtml(p, ctx, { size: 'big', role: 'starter', action: 'rv-card', pending })`.
  - The bench `.bn-grid` holds `size: 'small', role: 'bench'` cards.
  - `.ct-dots` follow the scroll for the phone's carousel.
  - The hint bar appears while a pick is on.
  - Today's toolbar parts stay: the captain button, Full stats, the position balance and the roster count.
- Behaviour:
  - Pick a bench card, then a starter (or drag one onto the other). Both cards fly to their new places (at most
    600 ms), the floor ring bursts (not under Fewer flashes), and the toast says `roster.swapped`.
  - Under reduced motion there are no flights, and the toast still names both.
  - With nothing picked, a starter opens the profile. Picking the same bench card again opens its profile on a phone
    and drops the pick on a laptop.

- [ ] **Step 1: Write the failing tests and scenarios.**
  - In `tests/court.test.js`: `the court’s markup names a pending swap on every starter while a bench player is
    picked`, and `no court spot carries the slot class`.
  - In `scripts/e2e/roster.mjs`:
    - `roster: bench card, then a starter, swaps them and the toast names both`.
    - `roster: Esc cancels a pick`.
    - `roster: with nothing picked, a starter opens the profile`.
    - `roster: Pick my best five when already best shakes the court and says so`.
    - `roster: two swaps in quick succession leave the five the toasts say`.
    - `roster: dragging a bench card onto a starter swaps them`.
    - `roster (full): ten bench cards with no sideways scroll at 1280×800`.
    - `roster (hurt): the injured starter is flagged and Pick my best five is the purple`.
    - `roster: Full stats, captain and the balance warning are still reachable`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** the court and the interactions, `roster.css` (court, spots, rings, bench, hint, states)
  and the strings.
- [ ] **Step 4: Run them.** `npm test`, then `npm run e2e:screens -- --only=roster`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: roster as player cards on a half court, with swaps"`.

### Task 22 [shared]: The full-screen player profile

**Files:**
- Create: `src/ui/views/profile.js`, `tests/profile.test.js`
- Modify: `src/ui/screens/roster.js`:
  - `profile(id)` calls `show(profileHtml(…), { full: true })`.
  - New function `profileStep(step)`, which follows `flipOrder`.
  - `renamePlayer(form)` saves, then shows the same profile again instead of closing it.
- Modify: `src/main.js`, on `#modal` while it holds `.pf`:
  - ← / → flip, except in a field.
  - A sideways swipe across `.pf-hero` flips.
  - The rename field blurs to a save.
  - Esc while renaming restores the name and does not close the dialog (`preventDefault` on `cancel`).
- Modify: `src/ui/actions.js` (`'pf-step': el => profileStep(+el.dataset.step)`)
- Modify: `src/ui/css/roster.css` (the profile's shared look), `scripts/e2e/roster.mjs`, the locales (`pf.*` from
  notes A7 and A9: "Rename {name}", "Previous player", "Next player", the radar's label, "Estimated until games are
  played", injury risk Low / Elevated / Injured)

**Interfaces:**
- Consumes: `E.ratings`, `E.statLine`, `E.bio`, `arc` and `sparkPoints` (`src/arcs.js`), `flipOrder`, and `show`.
- Produces:
  - `HEX_AXES = ['ins', 'mid', 'tpt', 'perd', 'insd', 'energy']`.
  - `hexPoints(values, { r = 100, cx = 120, cy = 120 } = {}) → string`: axis 0 points straight up and the rest go
    clockwise, with each value from 0 to 99 scaled to `r`.
  - `teamAverages(s) → number[6]`, the roster's means on the same axes.
  - `profileFigures(s, p) → { tiles: [{ k: 'ppg' | 'rpg' | 'apg' | 'spg' | 'bpg' | 'fgp', v }], est, risk }`, where
    `risk` is `'injured'` when injured, `'high'` when energy is under 45, else `'low'`.
  - `profileHtml(p, ctx, { index, total }) → string`, with `ctx = { state, avatar }`:
    - **The hero** `.pf-hero` has the purple field, the giant number, OVR with `data-count`, and the big portrait.
    - **The name plate** is `<form id="rename-form" data-id>` with `<input id="rename" name="name" maxlength="36">`,
      styled as the name and labelled "Rename {name}".
    - **The chips:** position, class, height (in today's format) and archetype. The captain chip shows only when there
      is a captain.
    - **The hexagon** is an `<svg role="img" aria-label>` with the team average dashed.
    - **Six stat tiles** count up, with `est` shown as "Estimated until games are played".
    - **The development arc** is drawn from the real games, with `arc.none` before any.
    - **The rest:** energy, morale and GPA bars, the injury risk, "Make captain" (`lk-captain`, secondary), "Release"
      (`release`), the arrows `data-action="pf-step"` and "{i} / {N}".
    - Reveals (count-ups, the hexagon, the arc) take at most 900 ms and replay on a flip. Under reduced motion they
      show their end state.
    - A flip turns the old player out in 230 ms and the new one in in 330 ms. It never blocks input, and a second
      arrow press lands at once.

- [ ] **Step 1: Write the failing tests** in `tests/profile.test.js`:
  - `the hexagon’s first axis points up and a full value reaches the rim`: `hexPoints([99, 0, 0, 0, 0, 0])` starts
    `120,21`.
  - `team averages are the roster’s means on the six axes`.
  - `figures are estimated until games are played`.
  - `the injury risk reads low, elevated or injured`.
  - `the captain chip shows only when the team has a captain`.
  - `the name field keeps the 36-character limit`.
  - `before any game the arc shows its empty state`.

  Then the scenarios in `scripts/e2e/roster.mjs`:
  - `profile: opens full screen; Esc closes it and focus returns to the card`.
  - `profile: ← and → flip in court-then-bench order`.
  - `profile: click the name, type, press Enter; it saves and the profile stays open`.
  - `profile: Esc while renaming cancels the edit; a second Esc closes`.
  - `profile (phone): a swipe across the hero flips`.
  - `profile: turning the phone keeps the same player open`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** the view, the wiring, the CSS and the strings.
- [ ] **Step 4: Run them.** `npm test`, then `npm run e2e:screens -- --only=profile`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: full-screen player profiles with ratings hexagon and flips"`.

### Task 23 [laptop]: The roster's and profile's laptop layouts

**Files:** Create `src/ui/css/roster.full.css`; modify `src/main.js` and `scripts/e2e/roster.mjs`.

**Layout** (notes `laptop.md` §6–7):
- The header row is above the court.
- The court is a half court whose five spots sit centred at 11%, 30.5%, 50%, 69.5% and 89% of its width, with tops at
  8, 58, 108, 58 and 8 px (the arc).
- The bench is below as smaller cards: up to ten without side scrolling, in two rows when needed.
- The profile's left half is the hero, and its right half holds the name, chips, hexagon, tiles, arc and bars.
- Hover lifts a card.

- [ ] **Step 1: Write the probes** (`roster layout: laptop`, `roster layout: tablet`, and `profile layout: laptop`):
  - The spots' centres are within 2% of the given positions.
  - In the full save, the bench's `scrollWidth <= clientWidth`.
  - The profile's hero is left of `.pf-details`.
  - No text is under 12 px.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Write `roster.full.css`.**
- [ ] **Step 4: Run them.** The probes pass, and
  `npm run check:ui -- --views=roster --viewports=desktop,laptop,tablet --themes=dark,light,hc --saves=pre,full --shots`
  is clean.
- [ ] **Step 5: Commit** (in `gs-laptop`). `git commit -m "feat: roster and profile laptop layouts"`.

### Task 24 [phone]: The roster's and profile's phone layouts

**Files:** Create `src/ui/css/roster.compact.css`; modify `src/main.js` and `scripts/e2e/roster.mjs`.

**Layout** (notes `phone-and-art.md` A6–A7):
- Roster upright: the starters are a swipeable carousel of big cards (scroll-snap) with dots, and the bench a
  two-column grid.
- Roster sideways: a half court with mini cards, and a sideways bench row.
- Profile upright: the hero on top, then the name plate and the chips, then cards for the ratings, the season figures
  and the arc, scrolling.
- Profile sideways: the hero on the left and the details on the right, with no scrolling.
- Mini-card names end in an ellipsis.

- [ ] **Step 1: Write the probes and scenarios** (`touch: true`):
  - `roster layout: phone upright` and `roster layout: phone sideways`.
  - `profile layout: phone upright` and `profile layout: phone sideways`. In sideways, the dialog's
    `scrollHeight <= clientHeight`.
  - `roster rotate: a picked bench card stays picked`.
  - `roster touch: a tap on a bench card, then a starter, swaps them`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Write `roster.compact.css`.**
- [ ] **Step 4: Run them.** The scenarios pass, and
  `npm run check:ui -- --views=roster --viewports=phone,side --themes=dark,light,hc --saves=pre,full --shots` is clean.
- [ ] **Step 5: Commit** (in `gs-phone`). `git commit -m "feat: roster and profile phone layouts"`.

**Slice 5 gate:** routes `roster`.

---

## Slice 6: Home, the bar, section hubs, the Locker room, rotation everywhere

### Task 25 [shared]: Pull the other session's latest, then the routes

**Files:**
- Modify: `src/ui/nav.js`, `tests/nav.test.js`, `src/ui/README.md` (routes, levels, the docked way forward)

**Interfaces:**
- Produces:
  - `NAV.team = ['roster', 'lockers']`. The other groups are unchanged.
  - `HUBS = { team: 'hubTeam', season: 'hubSeason', shop: 'hubShop' }` and
    `ROUTES = ['hub', ...Object.values(HUBS), ...Object.values(NAV).flat()]`.
  - `navGroup(v)` also maps each hub to its group.
  - `parentOf(v) → string | null`: a Team, Season or Shop page goes to its hub; a hub and a week page go to `'hub'`;
    `'hub'` and `'landing'` give `null`.
  - `weekPage(s) → 'practice' | 'game' | 'home'`: `nextStep(s).view` when it is `practice` or `game`, else Overview.
  - `tabTarget(s, g) → route`: `weekPage(s)` for `week`, else `HUBS[g]`.
  - `nextPanel(s) → { group, view }`, following the spec's table:

    | `nextStep` id | group | view |
    | --- | --- | --- |
    | `practice`, `scout` | `week` | `practice` |
    | `tipoff`, `live` | `week` | `game` |
    | `press`, `inbox` | `week` | `home` |
    | `break` | `shop` | `recruit` |
    | `issues`, `lineup` | `team` | `roster` |
    | `finished` | `season` | `season` |

  - `nextStepLabel(s) → string` moves here from `nextStepButton`'s label logic, which `screens/home.js` then uses.
  - `dockedGo(s, v) → 'break' | 'next' | null` replaces `subnavGo`:
    - `'break'` on Shop pages and `hubShop` during a break.
    - `null` on This week's pages and `hub`, on `roster` while the lineup has a problem, and on the page the next step
      is.
    - `'next'` everywhere else.
  - `subTabs(v)` returns `NAV.week` on week pages and `[]` elsewhere. `breakFoot` and `tabNumber` are unchanged.

- [ ] **Step 1: Rebase and re-check.** `git fetch origin && git rebase origin/main`, then `npm test`. Re-read
  `src/ui/shell.js`, `nav.js`, `pageHead.js`, `lessons.js` and `demo.js`. If the other session changed the bar, the
  band, the headers or the lessons' spots, update Tasks 25–32 of this plan to match before writing code, and commit
  that plan change.
- [ ] **Step 2: Rewrite `tests/nav.test.js`.** Keep: four groups, the Shop's order, the Shop lessons follow
  `NAV.shop`, the gear shop is wired, the demo and lessons only name real routes, and every route has a page and a
  name. Add:
  - `Home, three section hubs and the Locker room join the routes; none is listed twice`.
  - `each page goes up one level: a page to its hub, a hub to Home, a week page to Home`.
  - `This week opens the week’s current step: Prep, Game day or Overview`.
  - `the next step lives on the panel the table names, and that panel opens its page`, one constructed save per table
    row.
  - `the docked way forward: on the hubs, the Skill tree and the Locker room; ending the break on Shop pages and the
    Shop hub; never on the page it would open`.
- [ ] **Step 3: Run it.** `node --test tests/nav.test.js`. Expected: FAIL.
- [ ] **Step 4: Implement** `nav.js`.
- [ ] **Step 5: Run and commit.** `node --test tests/nav.test.js` passes. Then
  `git commit -m "feat: routes for Home, the section hubs and the Locker room"`.

### Task 26 [shared]: What Home's panels and the hubs say

**Files:** Create `src/ui/views/hub.js`, `src/ui/views/sectionHub.js`, `tests/home.test.js` and `tests/hubs.test.js`;
modify the locales (`home.line.*`, `hub.line.*`, `nav.hub`, `nav.hubTeam`, `nav.hubSeason`, `nav.hubShop`, and the
badge "Next step"). Modify `tests/nav.test.js`: once the four names exist, take `hub` and the three hubs off
`TO_COME.name` (Task 25's list of routes still waiting for a name or a page; the test fails until they come off).

**Interfaces:**
- Produces:
  - `homePanels(s, { planned = 0 } = {}) → [{ group, view, line, next, way }]` for week, team, season and shop:
    - `view`: `nextPanel(s).view` on the next-step panel; otherwise `tabTarget`.
    - `next` and `way` (`nextStepLabel(s)`) are set on the next-step panel only.
    - Week's line: `flow.now.<key>` (the key is `nextStepKey(E.nextStep(s))` in `nav.js`), plus
      " · {planned}/{cap} days planned" while prep is the step, "Game day at {opp}" at tip-off, or the break's name.
    - Team's line: "{n}/15 players · {k} starters", or the lineup's problem (`issueText`).
    - Season's line: "{w}–{l} · Game {n} of {N}", or the final run's stage name.
    - Shop's line: "{tokens} tokens" through `formatNumber`.
  - `homeHtml(s, ctx) → string`: the top strip (brand, tokens, next game, and Settings and Help as icon buttons named
    for screen readers), then four `panelHtml`s with `art: ['sections', group]`.
  - `hubPages(s, group, { visited = [] } = {}) → [{ view, line, next }]`:
    - The live facts where the game has one: "{n} / 13 moves known", "{n}/15 players", and the standings place
      ("3rd in the conference").
    - A plain description otherwise.
    - During a break, the first Shop page in `NAV.shop` order not in `visited` carries `next`.
  - `sectionHubHtml(s, group, ctx) → string`: the header (Home button, title in the section's colour, the docked way),
    then one `panelHtml` per page with `art: ['pages', <key>]`. Routes map to drawings as `home` → `overview`,
    `practice` → `prep`, `game` → `gameday`, `season` → `journal`, `recruit` → `tryouts`, `locker` → `jerseys` and
    `lockers` → `locker`; every other route uses its own name.

- [ ] **Step 1: Write the failing tests:**
  - `a new season: 12/15 players · 5 starters, 0–0 · Game 1 of 17, the tokens, and prep is the next step`.
  - `the lineup’s problem replaces Team’s line, and Team holds the next step`.
  - `a finished season sends the next step to Season’s Journal`.
  - `a break: This week says the break’s name and the Shop panel holds the next step, opening Tryouts`.
  - `the Skill tree’s line is the moves known out of 13`.
  - `during a break the first Shop page not yet visited carries the badge`.
  - `every panel is one button, and only the next-step panel carries the purple plate`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** the models and the strings.
- [ ] **Step 4: Run them.** Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: Home's panel lines and the section hubs' pages"`.

### Task 27 [shared]: The shell: the 88 px bar, the phone header, going back

**Files:**
- Modify: `src/ui/shell.js`:
  - `render()` draws both the full bar `.gbar` and the compact header `.ghead`; CSS shows one per mode, so a rotation
    needs no re-render.
  - The band (`subnav()`) and the scorebug go. The tokens and the next game move into the bar's tiles; the tokens'
    single flash moves with them (`scoreFlash`), and the record moves to Home's Season line.
  - The docked way forward comes from `dockedGo`.
  - During a live game, the top is today's slim 46 px bar on a laptop and one slim row on a phone, with Home, Settings
    and Help.
  - `PAGES` gains `hub`, `hubTeam`, `hubSeason`, `hubShop` and `lockers`.
  - `go(v)` pushes a history entry, and `popstate` goes to `parentOf(view)`.
  - Screen changes use a View Transition (at most `--t-screen`, with `data-dir` `forward` or `back`), never under
    reduced motion, and never on the way into play. The way into play is Continue, the purple way forward and Tip off
    only: a tab or a panel that opens Game day animates like any other, as `main` decided on 2026-12-01 (f0447b9,
    "Game day's tab morphs like the other tabs", pinned by `tests/navMotion.test.js`).
- Modify: `src/ui/navMotion.js` and `tests/navMotion.test.js`: `NAV_BUTTONS` names the bar's tabs and This week's three
  big tabs, in place of `.main-nav .nav-item, .subnav .sub-item`, and the test's selector check follows. `tabMorphs`
  keeps its rule, Game day included.
- Modify: `tests/nav.test.js`: once `PAGES` has the five new pages, delete `TO_COME` and its checks (Task 25's list of
  routes still waiting for a name or a page; the test fails while a listed route already has one).
- Leave `scripts/e2e/lessons.mjs` as it is: it is the other session's. Its `lessons: prep` scenarios wait for the week
  lesson's first card on the screen Continue lands on, so they fail from this task (Continue lands on `hub`) until
  Task 29 starts the chapter there. That is expected, and neither this task's gate nor Task 28's runs them.
- Modify: `src/ui/screens/landing.js` (after the fly-in, Continue and a new season `go('hub')`), `src/ui/actions.js`
  (the logo's `home` action opens `hub`)
- Modify: `scripts/ui-check.mjs`: `VIEWS` gains `hub`, `hubTeam`, `hubSeason`, `hubShop` and `lockers`. Help and
  Settings are opened from the visible `[data-action="rules"]` and `[data-action="settings"]`, whichever mode is on.
- Create: `src/ui/css/shell.css`, `scripts/e2e/shell.mjs`

**Interfaces:**
- Consumes: `tabTarget`, `parentOf`, `dockedGo`, `scorebugData` (its numbers, for the tiles), `scoreFlash` and
  `layoutMode`.
- Produces:
  - **The full bar `.gbar`:** the logo (a `data-view="hub"` button), four tabs
    `<button class="gb-tab gb-<g>" data-view="<tabTarget>" aria-current>` with icon and name, a Tokens tile, a Next
    game tile, and Settings and Help as named icon buttons.
  - **The compact header `.ghead`:** the Home button (`data-view="hub"`, at least 52 px), the back control
    (`data-view="<parentOf>"`, "‹ Shop"), and the title in the section's colour.
  - **The back control on a laptop:** on a page under a hub, `header()` (`markup.js`) draws the same back control
    before the title. In compact mode the `.ghead` row carries it instead, and the page header hides its copy.
  - **This week's tabs:** three big tabs (Overview, Prep, Game day) at the top of every week page.

- [ ] **Step 1: Write the scenarios** in `scripts/e2e/shell.mjs`:
  - `shell: the browser’s back goes up one level: a Shop page → the Shop hub → Home`.
  - `shell (laptop): a tab opens its hub; This week opens the week’s current step`.
  - `shell (phone): no tab bar; every section screen has the Home button`.
  - `shell: the tokens flash once when they change and never on the first paint`.
  - `shell: the live game keeps its slim bar, with Home, Settings and Help one tap away`.
  - `shell: no View Transition on Continue or Tip off`.
  - `shell: Settings and Help open in both modes`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** the shell, `shell.css` (bar, tiles, tabs: idle tinted with its section colour and a short
  bar that grows on hover; open is the inverted plate with the bar in the section's colour; header; Home button; live
  row), the `ui-check` changes and the strings.
- [ ] **Step 4: Run them.** `npm test`, `npm run e2e:screens -- --only=shell` and `npm run check:ui`. Expected: PASS
  and "no problems found" (the new views render, and their layouts come in Tasks 30–31).
- [ ] **Step 5: Commit.** `git commit -m "feat: the 88 px bar, the phone header and going back a level"`.

### Task 28 [shared]: Home, the section hubs and the Locker room

**Files:**
- Create: `src/ui/screens/hub.js`, Home:
  - `homeHtml` with the store, over a full-bleed `stage('hub-arena', { controls: false })` backdrop. The panels cover
    the gym, which keeps running behind as the spec's "After Continue" says; the e2e `frames` scenario measures it.
  - The arrow keys move between panels: left and right sideways, up and down upright.
  - When Home comes from Continue, the panels arrive over the court once.
- Create: `src/ui/screens/hubs.js` (the three hubs, with `ui.breakVisited`, reset when the break changes)
- Create: `src/ui/screens/lockers.js` (`lockerBody({ state, avatar, part: 'lockers' })` under the header, with
  `pages.locker`)
- Modify: `src/locker.js`: the mood board becomes a broadcast strip across the top, and the wall a grid of locker cards
  like the bench cards. Lockers keep `data-action="player"`. `locker.test.js` stays green.
- Modify: `src/main.js` (register the Home arrow keys; import `shell.css` order), `src/ui/store.js`
  (`ui.breakVisited = []`)
- Modify: `scripts/e2e/shell.mjs`

- [ ] **Step 1: Write the scenarios:**
  - `home: four panels, the next step’s panel has the badge and the purple plate, and Enter opens it`.
  - `home: arrow keys move between panels in the facing’s direction`.
  - `home: Continue lands on Home after the fly-in, the panels arriving once`.
  - `hubs: every panel opens its page, and each page’s back returns to the hub`.
  - `hubs (pre): the next Shop page to visit carries the badge, and Start the season is the purple`.
  - `lockers: a locker opens that player’s profile`.
  - `edge saves: hub, hubs and lockers render for finished, live, full and hurt with no script errors`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** the three pages and the restyled locker room.
- [ ] **Step 4: Run them.** `npm test` and `npm run e2e:screens -- --only="home|hubs|lockers|edge"`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: Home, the section hubs and the Locker room's return"`.

### Task 29 [shared]: Lessons, tips and the judge demo follow the new screens

**Files:**
- Modify: `src/ui/lessons.js`, `src/ui/tutorial.js` (as the spots need), `src/ui/demo.js`, `tests/lessons.test.js`
  and the locales:
  - The week chapter starts on Home (`c.view === 'hub'`), with spot and act
    `.gp-panel[data-group="week"]`.
  - The break steps point at `.page-action [data-action="break-done"]`, and the `record` step at the bar's tiles or
    Home's Season panel, whichever the page shows.
  - Overview's `.home-bar` and `.hb-go` stay for the press chapter.
  - New tips `home` (the four panels and the Next step badge) and `lockers`, with `tutorial.tip.<id>`.
  - `DEMO_VIEWS` starts on `'hub'`, and `demo.steps` is updated in all seven locales.
- Create: `scripts/e2e/lessons.spots.mjs`. `scripts/e2e/lessons.mjs` already exists and is the other session's
  (db3cf52 on `main`, 2026-12-01: the lesson cards keep "Got it" on Prep and Game day, at 390 and 1440 px), so this
  task never edits it. Its `lessons: prep` scenarios wait for the week lesson's first card on the screen Continue
  lands on, which is Home (`hub`) once the chapter starts there, then check Prep's own card; they must pass again
  after this task.

- [ ] **Step 1: Write the test and scenarios.**
  - `tests/lessons.test.js`: `the Home and Locker room tips are one-time tips with their lines`.
  - `scripts/e2e/lessons.spots.mjs`:
    - `lessons: each week-chapter step’s spot is a visible element on its page, at 390×844 and 1440×900`. Start a
      season with the walkthrough on, then follow Home → Prep → Run → Game day.
    - `lessons: the break steps’ spots are visible on a Shop page in both modes`.
    - `demo: the judge demo opens on Home`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** the spot changes, the tips, the demo views and the strings.
- [ ] **Step 4: Run them.** `npm test` and `npm run e2e:screens -- --only="lessons|demo"`, which also runs the other
  session's scenarios in `scripts/e2e/lessons.mjs`. Expected: PASS, theirs included.
- [ ] **Step 5: Commit.** `git commit -m "feat: lessons and the judge demo start on Home"`.

### Task 30 [laptop]: The bar, Home, the hubs and the Locker room on a laptop

**Files:** Create `src/ui/css/shell.full.css`; modify `src/main.js` and `scripts/e2e/shell.mjs`.

**Layout** (notes `laptop.md` §1–3):
- **The bar** is 88 px tall. Below 1100 px wide the Next game tile goes; below 900 px the tabs keep only their icons,
  with their names as tooltips and for screen readers. Nothing overflows from 621 px up, in any language, at text
  size 1.8.
- **Home:** four tall panels side by side under the bar, with slanted, overlapping edges. Hover or focus widens a panel
  from 1 to 1.32 of its share while the others shrink to 0.8, and lifts its text. A click zooms it for 220 ms and
  opens the section. Upright full mode (820×1180) stacks the panels.
- **The hubs:** the panel strip under the bar.
- **The Locker room:** the mood strip and a locker grid.

- [ ] **Step 1: Write the probes:**
  - `shell layout: bar height 88 at 1280×800, 1440×900 and 820×1180`.
  - `shell layout: the Next game tile is hidden at 1099 and shown at 1100; icon-only tabs at 899`.
  - `shell layout: nothing overflows at 621×900 in es at text size 1.8`.
  - `home layout: four panels side by side; the hovered one is about 1.32/0.8 the width of another`.
  - `hubs layout: the panels side by side under the bar`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Write `shell.full.css`.**
- [ ] **Step 4: Run them.** The probes pass, and
  `npm run check:ui -- --views=hub,hubTeam,hubSeason,hubShop,lockers --viewports=desktop,laptop,tablet --themes=dark,light,hc --shots`
  is clean.
- [ ] **Step 5: Commit** (in `gs-laptop`). `git commit -m "feat: the bar, Home, hubs and Locker room laptop layouts"`.

### Task 31 [phone]: Home, the hubs and the Locker room on a phone

**Files:** Create `src/ui/css/shell.compact.css`; modify `src/main.js` and `scripts/e2e/shell.mjs`.

**Layout** (notes `phone-and-art.md` A0–A3):
- **Home's top strip:** the brand, the tokens, the next game, and Settings and Help.
- **Home upright:** four full-width rows of about 390×159, with no scrolling.
- **Home sideways:** four tall columns side by side, each running from the bottom of the screen to the top.
- **Section headers:** the Home button top left (at least 52 px), the back control and the title.
- **The hubs:** rows upright and columns sideways. Shop's five scroll sideways with snapping.
- **The Locker room:** the strip, then the lockers in a grid.
- **Safe areas:** headers and docked buttons stay clear of both sides (`env(safe-area-inset-left/right)`).

- [ ] **Step 1: Write the probes:**
  - `home layout: phone upright: four rows, each at least 150 px tall, no vertical scroll`.
  - `home layout: phone sideways: four columns, each reaching from the top strip to the bottom`.
  - `hubs layout: phone: Shop’s row snaps one panel at a time`.
  - `shell layout: the Home button is at least 52×52`.
  - `shell layout: with a 44 px left inset, nothing sits under it`. Emulate the safe area with
    `--sat-l: 44px`, which the CSS maps through `env(…, var(--sat-l))`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Write `shell.compact.css`.**
- [ ] **Step 4: Run them.** The probes pass, and
  `npm run check:ui -- --views=hub,hubTeam,hubSeason,hubShop,lockers --viewports=phone,side --themes=dark,light,hc --shots`
  is clean.
- [ ] **Step 5: Commit** (in `gs-phone`). `git commit -m "feat: Home, hubs and Locker room phone layouts"`.

### Task 32 [shared]: Rotation everywhere, and the final gate

**Files:** Create `scripts/e2e/rotate.mjs`; fix whatever it finds, in the file that owns it.

- [ ] **Step 1: Write the sweep.** For every route in `ROUTES`, `rotate: <route> keeps its screen, focus and scroll`:
  open the route at 390×844, focus its first control, scroll halfway, turn to 844×390 and back, and check the same
  `data-view`, focus on the same control, the scroll within 10%, and no new `#app` children (no re-render).
- [ ] **Step 2: Run it.** `npm run e2e:screens -- --only=rotate`. Expected: any failure names the screen.
- [ ] **Step 3: Fix** in the owning file. A layout fix goes to its team's stylesheet; anything else is shared.
- [ ] **Step 4: Run the full matrix.**
  1. `npm test` and `npm run format:check`.
  2. `npm run check:ui`.
  3. `npm run check:ui -- --viewports=all --themes=dark,light,hc --saves=pre,mid,finished,full --shots`.
  4. `npm run check:ui -- --viewports=phone,side --langs=es,fr,ja,hi --ts=1.8`.
  5. `npm run e2e:screens`.
  6. `node scripts/perf.mjs --label gs-6 --levels medium,low`, then
     `node scripts/perf.mjs --compare gs-1,gs-6`.

  Expected: all clean, perf within 10%.
- [ ] **Step 5: Commit.** `git commit -m "test: rotation sweep across every screen"`. The branch then waits for the
  owner's go-ahead to merge.
