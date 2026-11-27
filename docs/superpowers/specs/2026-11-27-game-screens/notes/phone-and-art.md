> Measured on 2026-11-27 from the phone mockup as first approved (v3, which contains everything in v2) and the first 38 drawings. `../phone.html` has since been updated with Game day, the week's loop and the design's visible changes, and `../art/kangs-art-plans.js` adds 6 game-plan drawings; these notes do not cover them, and the design document describes them. Design decisions are in `../../2026-11-27-game-screens-design.md`, which overrides these notes wherever they differ.

# KANGS phone mockups and art library: implementation extract

Sources: `phone-home-v2.src.html`, `phone-home-v3.src.html`, `kangs-art-{scenes,sessions,moves}.js`, `ui-shots/mockups/inline-art.mjs`. v3 is v2 plus the Skill tree, Roster and Profile. Apart from the items in A10, the shared code is identical. "Verified" means I checked it in headless Chrome on the built `phone-home-v3.html`.

## Part A: the phone

### A0. Shell shared by all screens
- **Frame (mockup only):** the screen is 390×844 (portrait) or 844×390 (landscape). It fakes a status bar (44px), an island and a home indicator. There is no top bar and no tab bar.
- **Orientation:** CSS `@container (orientation: landscape)` on `.screen{container-type:size}`. JS `isLand = offsetWidth > offsetHeight` is used by the Skill tree only. The mockup swaps width and height with `.phone.land`.
- **Safe areas:** none (`env()` is not used). Clearances are hard-coded:
  - portrait: `.view` padding-top 46px, bottom padding 30–44px;
  - landscape: `padding:8px 20px 0 36px`, which assumes the notch is on the left.
- **Units:** px only. No vw/vh/dvh or clamp().
- **Views:** absolute `.view` siblings; `.on` makes one a visible flex column. Background `linear-gradient(180deg,#1c1d22,var(--page))`. The three v3 screens use `radial-gradient(120% 60% at 50% 0,#2b1f4d,#1a1b21 55%,#121317)`.
- **`go(to,dir)`:** 350ms `cubic-bezier(.2,.8,.2,1)` (`EASE`). The incoming view (z 2) slides `translateX(dir·100%)→0`; the outgoing view moves to `−dir·28%` with `brightness(.5)`. Forward is dir 1, back is −1. Ignored while a transition runs. Reduced motion: instant.
- **Back navigation:** every non-Home view has a top-left Home button (`aria-label="Back to Home"`) that calls `go('home',-1)`. The Profile adds "‹ Roster". There is no way back to a section hub, and no history or system-back handling.
- **Tokens:** `--page #17181c`, `--panel #202227`, `--panel-2 #292b31`, `--panel-3 #343740`, `--ink #f1f2f4`, `--ink-2 #b9bcc4`, `--ink-3 #8f939d`, `--line #34373f`, `--line-2 #4c505a`, `--accent #5b34a0`, `--accent-hover #6b42b5`, `--score`/`--focus #f2b233`, `--on-score #17181c`, `--good #62cc90`/`--good-soft #1f3a2c`, `--bad #f27c74`/`--bad-soft #452528`. All other colours are hex literals. Dark theme only.
- **Fonts:** Barlow Condensed 600–800 for display text (uppercased with CSS, letter-spacing .04–.16em). Barlow 500–700 for body text. No italics.
- **Slant:** `clip-path:polygon(Npx 0,100% 0,calc(100% - Npx) 100%,0 100%)`. N is a fixed px offset, so the angle varies from about 4° to 21°.
  - N values: Home panel 26 (landscape 32); Run, Hold and day 16; session card 22 (landscape 28); tab and meter 12; buttons 10; player card 24; bench card 16; profile hero 44; name plate 18; chips 8.
  - Neighbours overlap: tabs −6px, days −8px, landscape panels and cards −22px.
- **Press feedback:** scale .94–.97 (plus brightness 1.12–1.15 on panels and `.sec`), 0.15s.
- **Focus:** `outline:3px solid #f2b233; outline-offset:2px`. `clip-path` cuts this off on every slanted button, so it is invisible there (verified on the Home button). It shows only on skill nodes, player cards and the sheet ✕.
- **Scrolling:** mouse drag and wheel scroll the horizontal rows (`enableSwipe`); touch uses native scrolling.
- **Reduced motion:** the CSS media query plus JS `reduced()`. The game's own in-app setting is not read.

### A1. Home hub, portrait
- **Strip:**
  - "KAN**G**S" in 800 34px, with the G in gold.
  - Token pill: 44px tall, radius 22, `--panel-2` with a 1px `--line-2` border, coin icon, "1,000" in 700 18px.
  - A "NEXT" chip (13px, gold) followed by "**at Bothell** · Dec 1" in 16px `--ink-2`.
- **Panels:** four full-bleed slabs of about 390×159px in a one-column grid (`grid-auto-rows:1fr`, gap 9, bottom padding 34). Order: This week, Team, Season, Shop. No scrolling.
- **Panel (`button.hp`):**
  - Grid `auto 1fr 50px`, padding-left 38.
  - Art with a scrim on top: `linear-gradient(90deg,#0b0c10f2,#0b0c10d4 42%,#0b0c1030 88%)`.
  - Icon disc 56px in the section colour, shadow `0 0 0 3px #0006,0 6px 16px #0008`.
  - Name 800 50px/.9; summary 600 17px; chevron 30px.
  - Gold "NEXT STEP" badge on This week (top 10, right 62), uppercased with JS `toUpperCase()`.
- **Section colours (background / icon colour):** week `#7c4dff`/`#fff`, team `#f5b82e`/`#111`, season `#3d8bff`/`#fff`, shop `#2fd08a`/`#111`.
- **Taps:** This week goes straight to the Prep board. The other three open their hub.
- **Summaries:** "Prep for Bothell · n/3 days planned" updates live. "12/15 players · 5 starters", "0–0 · Game 1 of 17" and "1,000 tokens" are static.

### A2. Home hub, landscape, and the rotation
- **Shell:** status bar and home indicator hidden. The strip becomes one row: brand 30px, next row `flex:1` at 17px, pill 40px.
- **Panels:** four tall columns of about 220×328px, left to right.
  - `flex:1 1 0`, overlapping −22px, slant 32, bleeding −20px past the right edge, `scroll-snap-type:x mandatory`.
  - Text is bottom-aligned (padding `0 36px 20px`) over a scrim `0deg #0b0c10f5 → #0b0c10c4 36% → #0b0c1000 74%`.
  - Icon disc 46px at top 14, left 42. Badge at top 20, right 42. Name 56px, summary 16px. No chevron.
- **Rotate (mockup):**
  1. The phone pivot rotates −90° (to landscape) or +90° (to portrait) over 500ms `EASE` while the screen fades out by 70% of that time (linear).
  2. `.land` toggles, which reflows the layout instantly.
  3. The screen fades in over 220ms ease-out.

  Reduced motion makes it instant. The current view and state survive.

### A3. Section hubs (Team 2 pages, Season 4, Shop 5)
- **Header:** Home button 52px tall (padding `0 24px 0 20px`, `--panel-3`, 800 20px, icon 28) + title 800 38px in the section colour + summary 15px `nowrap`. Landscape puts it on one row: button 44, title 32, summary 14.
- **Pages:** the same slab with `pages.<key>` art, the section colour, and a 42px name (landscape 44). Portrait uses equal-height rows. Landscape uses columns; with 5 pages each is fixed at 208px and the row scrolls.
- **Page list:**
  - Team: Roster "12/15 players"; Locker room "Mood and chemistry".
  - Season: Journal "Your season story"; Bracket "Road to the title"; Standings "League table"; Real Kangs data "The real team numbers".
  - Shop: Tryouts "Find new players"; Staff "Hire coaches"; Skill tree "Spend upgrades"; Gear "Equipment"; Jerseys "Look the part".
- **Taps:**
  - v2: every page only `pulse()`s (scale 1.045 with brightness 1.35, 420ms; reduced motion uses an inset gold outline for 400ms).
  - v3: Skill tree and Roster open; the rest pulse.

### A4. Prep board (This week)
**Portrait** (top to bottom; only the card list scrolls)
- **Header:** title in `#7c4dff`, "Prep for Bothell · Dec 1".
- **Tabs:** Overview / **Prep** / Game day, 44px tall, 19px. The selected tab is `--panel-3` with an inset 4px gold bottom bar. Tapping the other tabs only pulses.
- **Day slots** (74px tall):
  - Empty: "DAY n" (13px, `--ink-3`) and "+" (28px).
  - Filled: gradient `160deg mix(c 60%,#15161a) → mix(c 28%,#15161a)` with the session name in 800 17px.
  - Lit (while the week runs): solid session colour, brightness 1.2, dark text.
- **Meter** (padding `10px 26px 12px`):
  - Label "ROTATION ENERGY" 17px.
  - Value "88 / 100" when unchanged, otherwise "88 → x" in green or red.
  - 16px bar: grey base `min(88,x)%`, then a green gain segment or a red striped loss segment (`135deg --bad 0 6px,#a8403a 6px 12px`), animated over .4s.
- **Totals:** chips in the order Skill, Morale, Chemistry, GPA, Tokens, Fans (Energy is left out because the meter shows it), or "Tap a session to plan a day."
  - Chip: 26px tall, radius 7, 700 13px, text like "▲ +3 Skill" or "▼ −0.03 GPA" (U+2212 minus; GPA to 2 decimals).
  - Up chips use `--good`/`--good-soft`; down chips use `--bad`/`--bad-soft`.
- **Card list** (mask fades 8px at the top and 20px at the bottom):
  - Card at least 106px tall, grid `132px 1fr`, background `90deg mix(c 30%,--panel-2) → --panel-2 70%`.
  - Art on the left, a 34px medallion in the session colour, name 800 25px, sub-line 13px, effect chips.
  - Used: opacity .42, `saturate(.35)`, and a "DAY n" tag.
- **Run bar:** pinned. "RUN THE WEEK" 58px tall, `--accent`, 800 26px. Disabled (`--panel-3`/`--ink-3`) until at least one day is planned.

**Landscape**
- Grid `262px 1fr`.
- Left column: days as 50px rows, a compact meter, and Run (54px) at the bottom.
- **The totals are hidden.**
- Right column: a horizontal snap row of tall 214px cards (art fills the card under a bottom scrim, 40px medallion at top left, name 28px).

**Logic**
- Tapping a card always fills the leftmost empty day; you cannot choose a day or drag. A card already placed does nothing.
- If all days are full, the day row shakes ±6px for .35s. With reduced motion there is no feedback at all.
- Otherwise:
  1. A ghost clone of the card flies to the slot (450ms `EASE`, scaled to fit ×.92, shadow `0 14px 30px #000a`). The slot stays shown empty until it lands.
  2. On landing the day pops (.82→1.1→1, 380ms) and bursts 12 sparks (9px, every third one white, 36–76px out, 520ms `cubic-bezier(.1,.7,.3,1)`).

  State updates are immutable.
- Tapping a filled day takes the card back: the slot empties, and the card scrolls into view (smooth) and pops.
- Energy is `clamp(88 + ΣEnergy, 0, 100)`. `BASE_ENERGY` is a constant 88.
- Run the week: each planned day lights, pops and bursts, 460ms apart. Then the done overlay (A8) shows, and everything resets 1.7s later.

### A5. Skill tree (Shop → Skill tree)
**Data**
- Basics (tier 0, `#7c4dff`, known from the start): catch, pullup, drive, floater, roll.
- Shooter `#ff9f1c`: corner 150 → stepback 250 → fadeaway 350.
- Slasher `#ff4d5e`: euro 150 → dunk 300 → alley 400.
- Post `#3d8bff`: hook 150 → spin 250.
- Starting tokens: 1,000.
- State per move: known; avail (no prerequisite, or the prerequisite is known, and the move is not withheld); otherwise locked.

**Header**
- Home + "SKILL TREE" 32px in `#2fd08a` (its subtitle is hidden) + token pill.
- "**5** / 13 MOVES KNOWN": the number is 30px and rolls on change (out 160ms, in 280ms).
- 13 segments, 12px tall. Off `#2c2e36`; on uses each known move's colour in unlock order.

**Tree**
- **Portrait** (no scrolling): three branch columns plus a full-width basics row.
  - Branch header chip: `mix(c 90%,#fff) → c`, dark text, 22px name + 12px hint.
  - Nodes run bottom-up (tier 1 at the bottom), 100px wide, badge 88px, name 16px.
  - Basics row: 3px `#7c4dff` top rule with a glow, the label "BASIC MOVES" sitting on the rule, badges 54px.
- **Landscape:** header on one row. Tree grid `78px 1fr` × 3 rows (each branch is a row), margin-right 272. Nodes 72px wide, badges 56px. The basics column is on the left with 42px badges and no label.
- **Lines:** an SVG overlay rebuilt by a ResizeObserver (vertical in portrait, horizontal in landscape). Closed links are `#555a66`, 3px, dashed 2/8. Open links are 5px in the branch colour with a glow and a travelling white dash (1.8s, staggered .45s).

**Badge**
- 3px rim around a `#101116` inner panel, with the top-left and bottom-right corners cut (12/10px; landscape 10/8).
- A "T1" chip, and a cost pill hanging below (22px tall, radius 11).
- Before the art is painted, it shows the short move name on a colour gradient.

| State | Appearance |
|---|---|
| locked | art `grayscale(1) brightness(.4)` with a lock icon |
| avail | gold rim `135deg #ffe9a3,#f2b233 45%,#b87d06`; glow loop 1.5s (3↔15px); gold cost pill. Can't afford (`.poor`): `#3a2a2c` / `#ff9c95` |
| known | rim `#fffd → c → dark c`; 7px glow in the branch colour; tick corner; shine sweep 4.5s (staggered .7s); cost hidden |
| selected | gold name, scale 1.08 |

**Detail**
- Tapping a node selects it and opens its detail.
- **Portrait: bottom sheet.**
  - z 30, gradient `#2e3039 → #1c1d23`, top edge slanted 24px.
  - Slides in from 106% over .4s `EASE`. Scrim `#05060ad0` (.3s); tapping it closes the sheet. ✕ button 48px.
  - Contents:
    - 118px badge with a blurred conic halo (spins in 7s) and a bob (3.4s);
    - "SHOOTER · TIER 1 OF 3"; name 38px;
    - status pill: Locked, "Ready to unlock" (gold) or Unlocked (branch colour);
    - "**ADDS** corner threes" and a note (14px, with a left rule);
    - fact chips: the cost, plus one of "✓ Has X", "🔒 Needs X first", "✓ Open from the start", "✓ Unlocked";
    - the hold button.
- **Landscape: fixed right panel**, 258px wide (right 14, top 56, bottom 8).
  - No scrim and no ✕; smaller type; the hold button is pinned to the bottom.
  - If nothing is selected it shows the first available move, but that node is not highlighted.

**Hold to unlock**
- Button 58px tall (landscape 48), `--accent`.
- Holding for 700ms (driven by `requestAnimationFrame`):
  - a fill grows `scaleX(0→1)` with `90deg #7e4de0 → #a77cff`;
  - a 34px ring fills (`dashoffset 100→0`).
- Releasing early resets it to 0 instantly. That covers pointerup or pointercancel anywhere, and the pointer leaving the panel.
- Keyboard: Space or Enter keydown starts the hold; keyup cancels.
- The context menu is blocked; `touch-action:none`.
- When disabled, the label says why: "In your playbook", "Basic move · known", "Locked · needs X", "Need N more tokens". The enabled label is "Hold to unlock · 150".

**Unlock sequence**
1. Deduct the tokens, mark the move known, and hold back its children.
2. A 30-spark burst.
3. In parallel:
   - the token count rolls down over 700ms;
   - the tree badge and the sheet badge each flip: `rotateY 0→90` (170ms ease-in), switch to the known state, then `−90→0` (380ms `cubic-bezier(.2,1.3,.4,1)`);
   - at 170ms the counter and segments update.
4. For each child: its line draws (600ms ease-out), then its badge pops to 1.22 (520ms) with 14 gold sparks.
5. Portrait: the sheet closes 900ms later.

With reduced motion everything changes at once and the sheet closes after 500ms.

### A6. Roster (Team → Roster)
**Order:** starters by position (G, F, C) then OVR; bench by OVR.

**Portrait** (the body scrolls)
- Header "ROSTER" in `#f5b82e` + "12 / 15 players · 5 starters".
- Hint: "Tap a **bench player** to swap them in. Tap a starter for the profile."
- Starters carousel: snap scrolling, cards 312×340. Each card scales to `1 − min(d/330,1)·.09` by its distance from the centre. Dots are 20×6; the active one is 38px wide and gold.
- "BENCH 7" with a `.sec` "PICK MY BEST FIVE" button, then a two-column bench grid of 84px cards.
- `.sec` (secondary button): at least 44px tall, `180deg #444751 → #32343c`, 800 18px, slant 10.

**Player card**
- Rim `135deg #fff,#f2d27a 14%,#8a58d6 42%,#3a1c72`; inner `radial-gradient(… #9462e8,#5b34a0 46%,#25104a)`.
- Spinning conic rays (50s), halftone dots, a 170px outlined jersey number, a 212px avatar.
- OVR 68px in gold, plus the position letter.
- Plate: first name 14px gold, last name 40px `nowrap`, gold archetype chip, energy bar (green) and morale bar (blue).
- Sheen sweep every 5.5s; a "C" disc if the player is captain.

**Bench card**
- 2.5px rim, inner `110deg #5b34a0 → #2a1654`, 58px avatar column, OVR 30px, last name 21px with ellipsis, energy bar.
- Selected: lifted −4px, scale 1.03, a pulsing gold rim, and a CSS `::after` tag reading 'SWAPPING IN'.

**Landscape**
- No hint, carousel or grid. "Pick my best five" moves into the header.
- A 788×222 half-court SVG with five 100×108 mini cards centred at `(130,111) (300,56) (300,166) (440,111) (640,111)`.
- A horizontal bench row of 172×76 cards.

**Swapping**
- Tap a bench card to select it:
  - the hint becomes "Swap in **Last**: tap a starter" with "PROFILE" and ✕ buttons;
  - the header subtitle repeats the same sentence;
  - every starter shows a pulsing "SWAP IN" tag.
- Tap the selected bench card again to open its profile.
- Tap a starter to swap:
  1. both cards flip out (±90°, 200ms);
  2. the lists swap;
  3. the new starter flips in (420ms, with overshoot) with 18 gold sparks;
  4. the new bench card flips in from 90° and −30px.

**Best five**
- Takes the top 5 players by OVR.
- If they already start, a toast says "Already your **best five**".
- Otherwise it fills the non-top slots in order, re-sorts the bench, flips all starters in (420ms), and toasts "Best five **picked**".

### A7. Player profile
**Bar:** Home + "‹ ROSTER" + "**1** / 12". The total "12" is hard-coded. Players are ordered starters then bench, and the arrows wrap around.

**Portrait** (scrolls)
- **Hero:** 296px tall, slant 44.
  - Purple radial background with rays and halftone, a 310px outlined number, a 262px avatar.
  - OVR 78px plus the position.
  - 52×60 arrows at mid-height; an 8px gold strip along the bottom; sheen every 6s.
- **Name plate:** a button overlapping the hero by −24px, `90deg #f2b233 → #ffd36b`; first name 15px, last name 42px, "✎ RENAME".
- **Chips:** archetype (`--accent`), position, Class, Height, Captain (if captain), Sim GPA, and "Injury risk" Low / Elevated (energy under 45) / Injured.
- **Cards:**
  - Ratings: a radar with 6 axes (Inside, Mid-range, Three-point, Perimeter D, Interior D, Energy) and a gold area.
  - Season figures: 3×2 tiles (PPG to FG%) plus the estimate note.
  - Development arc: a sparkline, "Growth room: some", and Energy/Morale bars.

**Landscape** (no scrolling)
- Grid `276px 1fr`. The hero fills the left column with the plate at its bottom.
- Right column: chips, then a grid `250px 1fr` with the radar spanning two rows, the tiles, and the arc. The note and vitals are hidden.

**Next / previous** (arrows, or a horizontal swipe over 50px on the hero)
1. `rotateY 0→∓90`, 200ms ease-in.
2. Re-render.
3. `±90→0`, 340ms `EASE` (perspective 1100px; 1400px in landscape).

Then:
- the radar grows from 0 to 1 (750ms), with its dots fading in from 450ms, 40ms apart;
- the sparkline draws (900ms);
- the tiles count up (850ms) and the OVR counts up (700ms).

**Rename**
- The plate turns into an input (48px, 28px uppercase, 3px `--accent` outline, maxlength 36) and a Save button.
- Enter saves, Escape cancels. The value is trimmed; an empty value keeps the old name.
- The new name is stored in `ro.names`.

### A8. Overlays
- **Done overlay** (inside the board, `#0c0d10ee`):
  - gold check 70px, "WEEK COMPLETE" 58px (landscape 64), "n sessions played", and chips for every non-zero total including Energy;
  - appears over 320ms (fade plus scale .94→1);
  - hides itself after 1.7s (0.9s with reduced motion);
  - `aria-live=polite`.
- **Toast (`.msg`):** bottom 54px, `#0c0d10f0`, 700 16px, slant 12, inset 2px gold ring. Slides in over 220ms; removed after 1.7s.
- **Bottom sheet and scrim:** see A5.

### A9. Strings that need keys
Every string quoted in A1–A8 needs a key. Most names already exist in `src/i18n/locales/en.js`; "Hold to unlock" is new. Also:
- **Templates:** "at {opp} · {date}"; "Prep for {opp} · {n}/3 days planned"; "{n}/15 players · {n} starters"; "{w}–{l} · Game {n} of {N}"; "{n} tokens"; "Day {n}"; "{n} session(s) played" (needs a plural); "{branch} · Tier {n} of {N}"; "Need {n} more tokens"; "Locked · needs {x}"; "Has {x}"; "Needs {x} first"; "Swap in {last}: tap a starter"; "{i} / {N}"; "Skill rose from {a} to {b} over {n} games".
- **aria-only:**
  - "Back to Home", "Back to roster", "Close", "Cancel swap";
  - "Day {n}: {name}. Tap to take back." and "Day {n}: empty";
  - "{move}, unlocked | ready to unlock | locked, {n} tokens";
  - "{name}, {pos}, overall {ovr}, starter. Opens profile" (and the bench version, "…Tap to swap in");
  - "Rename {name}", "Player name", "Save name", "Previous player", "Next player";
  - the radar and sparkline labels.
- **Lists:**
  - 7 session names; 13 full and 13 short move names; 8 move hints; 3 branches with their hints;
  - 6 radar axes; PPG, RPG, APG, SPG, BPG, FG%;
  - stats Skill, Energy, Morale, Chemistry, GPA, Tokens, Fans;
  - injury risk Low / Elevated / Injured.
- **Data values:** archetypes (Sharpshooter, Mid-Range Maestro, Glass Cleaner), class years, Guard/Forward, and the room values `high`/`some` (currently shown raw).
- **Hazards for translation:**
  - 'SWAPPING IN' is CSS `content`;
  - hints and toasts contain `<b>`;
  - `toLocaleString('en-US')` is hard-coded, and heights are in feet and inches;
  - JS `toUpperCase()`/`toLowerCase()` and the `replace(/^Adds /)` string surgery.

### A10. Data, placeholders, defects, v2 → v3
**Real data (v3 `KD`)**
- Built by `phone3-data.mjs`: `createGame(kangs.json,'Taylor','standard',7)` plus `autoLineup`, with avatars from the game's own `avatar()`.
- 12 players with name, number, position, height, year, starter, OVR, skill, energy 88, morale 70, GPA, archetype, ratings, estimated stat line and growth room. Also 1,000 tokens, the basic moves and the tree costs.
- No player is captain, so the captain UI never shows.
- `arcSeries` is empty, so the sparkline is synthetic (and labelled as a sample).

**Fake or hard-coded:** Bothell, Dec 1, 0–0, Game 1 of 17, 12/15, 5 starters, Bench 7, "/ 12", the session list and its effects, BASE_ENERGY 88, the Home "1,000" and the Shop "1,000 tokens".

**Defects**
1. The Home and Shop token figures don't update after unlocks.
2. "12/15" (Team hub) vs "12 / 15" (Roster).
3. In swap mode the same sentence appears twice (hint and subtitle).
4. Two detail texts read wrongly:
   - Dunk: "ADDS Your players can dunk in every game…".
   - Basic moves: "BASIC a basic move every team starts with".
5. Landscape clipping:
   - "READY TO UNLOCK" is cut to "READY TO" (fixed 22px height);
   - mini-card names are cut with no ellipsis (TORGENRU, THACHOTH, DARWAZEH);
   - the radar label "Three-point" is cut.
6. Landscape Prep hides the totals.
7. The "T1" chip repeats the tier pips already drawn in the art.
8. Unbuilt (they only pulse): Overview, Game day, Locker room, Journal, Bracket, Standings, Real Kangs data, Tryouts, Staff, Gear, Jerseys. The art `pages.overview/prep/gameday` is never used.
9. The two phones keep separate state.
10. v3 has two `prefers-reduced-motion` blocks for the same purpose, and permanent `will-change:transform` on `.view` and `.pc`.

**v2 → v3:** title and intro copy; hub `data-page="1"` became the page key; `burst()` takes a count (12 by default; 30, 14 and 18 in v3); v3 adds the `makeFeatures` routing, 8 icons, `.sec`, `.msg`, the v3 view background and the three screens.

### A11. Accessibility
**Present:** the focus ring (invisible on slanted buttons, see A0); `aria-hidden` icons; aria-labels on buttons; `role=tablist/tab` with `aria-selected`; `aria-live=polite` on the done overlay and the detail; `aria-disabled`/`disabled`; `role=img` with a label on the radar, sparkline and avatars; the court is `aria-hidden`; Space/Enter to hold; Enter/Escape to rename.

**Missing**
- Visible focus on clip-path buttons.
- `aria-hidden` on the art, so digits inside it may be read out.
- The sheet is not a dialog: no role, no focus move, trap or return, no Escape, and the scrim is a div.
- The toast is not announced. The toast and the done overlay both dismiss themselves.
- The selected node and selected bench player are not exposed (`aria-pressed`). Starter labels still say "Opens profile" in swap mode.
- Tabs have no tabpanel, no arrow keys and no roving tabindex.
- No arrow keys for the carousel or the profile; the carousel dots do nothing.
- The rename Save button is about 37×40px (under 44).
- Meter values only in `title`.
- px font sizes plus `nowrap`. CLAUDE.md requires `calc(Npx*var(--ts,1)*var(--ls,1))`.
- The infinite loops can only be stopped through the OS setting.

**Contrast (WCAG ratios)**
- `--ink-3` on `--panel-3` = 3.87 (DAY labels, "+", disabled Run).
- Used session cards ≈ 3.8.
- "THIS WEEK" `#7c4dff` on `#1c1d22` = 3.50 (passes only as large text).
- Every other pair checked is 5.1 or higher.

**One purple button per screen**

| Screen | Purple (`--accent`) button |
|---|---|
| Home | none; the This week slab with NEXT STEP is the way forward |
| Section hubs | none |
| Prep | **Run the week** |
| Skill tree | **Hold to unlock** (portrait: only inside the sheet) |
| Roster | none (Best five, Profile, ✕ are `.sec`) |
| Profile | none; but the archetype chip uses `--accent` and looks like a primary button |

Two purples are in use: `--accent #5b34a0` for buttons and `#7c4dff` for the week section and basic moves.

## Part B: the art library

### B0. Shape and conventions
- **Shape:** `window.KANGS_ART = { css, sections{4}, pages{14}, sessions{7}, moves{13} }`. Every value is a complete inline `<svg class="ka ka-<key>">` string with no width or height. No canvas, no images.
- **How it is made:** scenes and moves are generated by template functions when the file loads; sessions are literal strings. Each file is an IIFE that does `KANGS_ART ||= {…}`, `A.css +=`, and `Object.assign`s its group.
- **`inline-art.mjs <src> <out>`:** replaces `<!-- KANGS_ART -->` (throws if it is missing) with the three files as escaped `<script>` blocks. It skips missing files, so the placeholders show. Its merge step does nothing for these files, and its comment still says "(scenes + sessions)".
- **`paintArt(root)`:** injects `A.css` once as `<style id="ka-css">`, then sets the `innerHTML` of each unpainted `[data-art="group.key"]`. Sizing is `.art>svg{position:absolute;inset:0;width:100%;height:100%}`. Before painting, a colour gradient shows (badges also show their `data-ph` label).
- **viewBox:**
  - Scenes and sessions: `0 0 400 400`, `xMidYMid slice` (crops to fill any box).
  - Moves: `0 0 200 200`, `xMidYMid meet`.
- **IDs:** prefixed per key (`ka-<key>-*`, `ka-mv-<key>-*`), so different keys never clash. Painting the same key twice duplicates the IDs (the node badge and sheet badge, the two phones), and `url(#…)` then points at the first copy.
- **Motion:** CSS `@keyframes` only (no SMIL, no JS). Every loop is `infinite`. Stagger comes from inline delays.
- **Reduced motion:** each file adds `.ka *{animation:none!important}`.
  - Sessions also set still poses.
  - Moves hide secondary poses with `opacity="0"` attributes, so the still frame is the key pose.
- **Colours:** 267 hard-coded hex values. No CSS variables and no `currentColor`, so the art ignores the theme and high contrast. The art's gold is `#f5b82e`; the UI's is `#f2b233`.
- **Text:** digits only (jersey numbers 3, 11, 15, 24, 34, 7; calendar 12–18; banners 2023–2025; scoreboard 78–4–74; counters; a "3" coin), so no translation keys are needed. It uses Barlow Condensed 800 from the page.
- **Accessibility:** no `aria-hidden`, `role`, `<title>` or `<desc>` anywhere.
- **Sizes:**

  | Group | Raw | Gzip |
  |---|---|---|
  | sections | 25.8 KB | 4.2 KB |
  | pages | 87.4 KB | 11.3 KB |
  | sessions | 40.7 KB | 7.7 KB |
  | moves | 96.1 KB | 8.3 KB |
  | css | 51.1 KB | 7.0 KB |

  The CSS splits as scenes 3.5 KB, sessions 5.4 KB, moves 42.2 KB (99 keyframes).

### B1. `css`: collisions once the files are merged (verified in Chrome)
1. **Pivots overridden everywhere.** The sessions rule `.ka [class]{transform-origin:center}` (specificity 0,2,0) beats every single-class `transform-origin` in all three files:
   - scenes: bob/br/rise/fan at 50% 100%, sway at 50% 0, door at 100% 50%;
   - sessions: net, body at 6% 94%, squash, flags, arm;
   - moves: all 13 nets at 50% 0%.

   Result: jerseys pivot at their centre, standings bars shrink toward the middle, the door doesn't hinge, and nets squash about their centre.
2. **`.ka-sway` and `.ka-pulse`** are redefined by sessions. Scenes therefore run 3.6s and 3.4s (opacity .5↔1) instead of their own 4s rules.
3. **`@keyframes ka-tw`** exists in scenes (opacity and scale) and in moves (opacity only). The moves version wins, so sparkles lose their scale and run 3s instead of 2.8s.
4. **Spin badge rotates forever.** The root of `moves.spin` has `class="ka ka-spin"`, which matches the scenes rule `.ka-spin` (360°, 3.2s). The whole badge rotates nonstop, even with reduced motion, because `.ka *` does not match the root.
5. **`ka-dn-st`** (dinner) has no rule. It is only a grouping class, so this is harmless.

Fixes: namespace the classes per group, and target `.ka, .ka *` for reduced motion. The single-file art sheets don't show any of these.

### B2. `sections`
- **week** (`#7c4dff`): tilted clipboard with a play; a "14" calendar tag swings; a ball runs a dashed route that draws itself.
- **team** (`#f5b82e`): five players (#3, 34, 11, 24, 15) breathing under a spotlight; #24 spins a ball.
- **season** (`#3d8bff`): gold trophy with slow rays (48s); banners for 2023, 2024 and 2025 plus an empty dashed one, swaying.
- **shop** (`#2fd08a`): #11 jersey on a hanger, a crate of six balls, a sneaker, three floating coins that flip.

### B3. `pages`
- **Purple:**
  - overview: week calendar 12–18 with the 14th highlighted, and a ball;
  - prep: a coach with a whistle and three players on a cone drill;
  - gameday: arena with light beams; scoreboard 78–74; a ticking clock.
- **Gold:**
  - roster: five player cards slowly fanning;
  - locker: lockers #3, 11, 7 and 34; an open locker with #24; the door swings.
- **Blue:**
  - journal: a pen draws a play;
  - bracket: paths draw toward a glowing trophy;
  - standings: five rising bars (the last one gold) and a pennant;
  - data: an analyst at three animated monitors.
- **Green:**
  - tryouts: a neon runner passing cones;
  - staff: three coaches in headsets, one with a tablet, one with a clipboard;
  - skills: a silhouette with a ball, and two hexagon node chains;
  - gear: floating sneakers, headband and wristbands, a spinning ball, two jerseys;
  - jerseys: #11, #24 and #34 on a neon rail.

### B4. `sessions` (colours match the session cards)
- **shooting** `#ff9f1c`: #11 takes a jumper; the ball arcs along a trail that draws in, the net snaps and the rim flashes (3.2s).
- **defense** `#3d8bff`: #7 slides side to side with ghost copies; floor arrows.
- **recovery** `#19c3a3`: toe-touch stretch on a mat; breathing rings; an ECG sweep; particles.
- **study** `#9b7bff`: a playbook under a flickering lamp; pencil; spinning ball; whistle.
- **dinner** `#ff5fa2`: a pizza table seen from above; three hands reach in turn; steam.
- **clinic** `#7bd94a`: a coach bounce-passes to two kids; bunting; a donation jar with falling coins.
- **film** `#ff4d5e`: projector reels, a flickering beam, a play diagram on the screen, #7 pointing at it.

### B5. `moves` (one 4s loop each)
- **Frame:** a 200×200 shield-shaped badge with a rim gradient derived from the branch colour, a gold inner stroke, a wood floor strip, twinkles, a sheen (6s), tier pips (1–3, or "—◆—" for basics) and a gold diamond on top.
- **Scene:** a hoop with an animated net, figures built from a pose table (player `#6a3df0`, opponent white), the ball on an arc with a trail that draws itself, and a star burst on the make.
- **Shooter** `#ff9f1c`:
  - corner (T1): corner three;
  - stepback (T2): step back, then three;
  - fadeaway (T3): fading jumper.
- **Slasher** `#ff4d5e`:
  - euro (T1): two-step layup;
  - dunk (T2): fast-break slam;
  - alley (T3): lob caught in the air.
- **Post** `#3d8bff`:
  - hook (T1): hook over the defender;
  - spin (T2): spin move into a layup. The whole badge spins (B1, item 4).
- **Basic** `#7c4dff`: catch (pass, catch, three), pullup, drive (crossover into a layup), floater, roll (screen, roll, scoop).
