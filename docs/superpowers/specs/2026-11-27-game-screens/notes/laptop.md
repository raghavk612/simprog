> Measured on 2026-11-27 from the laptop mockup as first approved (L2, which contains everything in L1; L1 and P2 are not kept). `../laptop.html` has since been updated with Game day, the week's loop and the design's visible changes, which these notes do not cover; the design document describes them. Design decisions are in `../../2026-11-27-game-screens-design.md`, which overrides these notes wherever they differ.

# Laptop mockups: what they specify

Sources: `laptop-home.src.html` (**L1**), `laptop-home-v2.src.html` (**L2**: adds the Skill tree, Roster and Profile), `laptop-prep-v2.src.html` (**P2**). The built `.html` files are the same source with art inlined at `<!-- KANGS_ART -->`. "Measured" means headless Chrome on the built L2 at 1440×900. Code shared by L1 and L2 is identical except where noted.

## 0. Shell and visual system

**Frame**
- `html,body{height:100%;overflow:hidden}`. `.app` is a 100vh flex column: `.bar` (88px, z 30) above `.views`.
- Views (`absolute;inset:0;overflow:auto`, one visible at a time) scroll inside themselves, so the bar stays pinned.
- No breakpoints or container queries, only `prefers-reduced-motion`. Geometry is fixed px for about 1440×900.
- Measured: the top bar needs ≥1,360px. At 1280 it is 60px too wide and the right tiles are clipped.
- `show(v)`: hides the other views, re-renders the tabs, sets `scrollTop=0`, and enters from opacity 0 + `translateX(40px) scale(.985)` over 380ms.
- **ease** = `cubic-bezier(.2,.8,.2,1)`, used almost everywhere.

**Tokens against the game's `theme.css`**
- Same name and dark value: `--page #17181c`, `--panel #202227`, `--ink #f1f2f4`, `--line #34373f`, `--accent #5b34a0`, `--accent-hover #6b42b5`, `--good #62cc90`, `--good-soft #1f3a2c`, `--good-solid #2f9e62`, `--bad #f27c74`, `--bad-soft #452528`, `--bad-solid #c8403a`.
- Renamed in the game:
  - `--panel2/3` (#292b31/#343740) = `--panel-2/-3`; `--ink2/3` (#b9bcc4/#8f939d) = `--ink-2/-3`; `--line2 #4c505a` = `--line-2`.
  - `--gold #f2b233` = `--score`/`--focus`. In the light theme `--score` turns purple (#4c2a85).
  - `--on-gold #17181c` = `--on-score`. The literal `#0000004d` = `--shade`.
- No game token: `--dark #12131a`, the ease curve, the section, branch and session colours, and the other hex literals.
- Fonts: `--disp` 'Barlow Condensed' = game `--display`; `--body` 'Barlow' = game `--body`. Google Fonts loads Condensed 600–800 plus italic 700/800, and Barlow 400–700.
- All sizes are px literals. The game rule `calc(Npx*var(--ts,1)*var(--ls,1))` is not applied.

**Type and shape**
- Headings and numbers: Condensed italic 800 uppercase. Labels: Condensed 700, 11–14px, uppercase, .14–.24em. Body: Barlow 400–600, 12.5–18px.
- Slant is `clip-path:polygon(Npx 0,100% 0,calc(100% - Npx) 100%,0 100%)`.
  - N: tab 18, top tile 10, meter 9, Home panel 56, day 22, slab 18, badge/chip 6, `btn2` 12, toast 10, node 11, base 22, court 70, bench 30, card 1.1em, hold 14, profile tile 12.
  - One-sided: detail panel left edge 42px, profile left half right edge 130px, profile chip right edge 8px.
- Bars use `skewX(-22deg)`, sheens `skewX(-18deg)`. Skill lanes lean 7.1°.
- Focus: `button:focus-visible` draws a 3px gold outline at offset 3. Clip-path clips it, so wrappers show `drop-shadow(0 0 2px gold)` twice instead.

**Reduced motion, art, page aid**
- Reduced motion: CSS kills every animation and transition (`!important`) and hides `.sheen`. JS `reduced()` skips WAAPI, tweens and particles and sets end values. The art bundles have their own rule and use no SMIL.
- Art: `paintArt(root)` fills each `[data-art="group.key"]` once from `KANGS_ART`, adds `data-painted`, and injects `KANGS_ART.css` once. Painted art hides the fallback icon. Every key below exists; `pages.overview/prep/gameday` exist but are unused.
- `.howtag`: a fixed instruction pill at bottom 7px (11px), hidden on Prep. It is a mockup aid, not product UI.

## 1. Top bar

**Bar and logo**
- `.bar`: gap 22, padding 0 20 0 18, `linear-gradient(180deg,#25272d,#1b1c21)`, 1px bottom `--line`.
- Logo `button` (aria "KANGS, go Home", goes Home): 44px gold parallelogram SVG with a `#12131a` K, plus "KANGS" italic 800 42px. Hover: SVG `rotate(-8deg) scale(1.08)`, .3s.

**Tabs**
- `nav.tabs[aria-label=Sections]`, wrappers overlapping −12px. `button.tab` 196×64, 28px stroke icon, italic 800 25px .03em.
- `--c`/`--on`: This week #7c4dff/#fff, Team #f5b82e/#12131a, Season #3d8bff/#fff, Shop #2fd08a/#12131a.
- Idle: bg `color-mix(--c 22%,#222428)`, white text, a 5px `--c` bottom bar at `scaleX(.18)`.
- Hover: mix 38% (.25s), bar full width (.35s).
- Active (`aria-current="page"`): `linear-gradient(100deg,--c,mix(--c 70%,#000))`, text and icon in `--on`, a 4px white bar, a sheen looping via `tabsweep` 3.2s (rests 0–55%), wrapper glow 14px, z 2.
- Home has no active tab. In L2 the Skill tree keeps Shop active and the Roster keeps Team active.
- Click: the view shows at once.

**Right tiles**
- Gap 6. Each: clip 10, `#0000004d`, padding 9 24 10, min-width 130. Label 700 12px .18em `--ink2`; value italic 800 30px.
- "Tokens": coin plus "1,000" in gold. In L2 `#tokv` tweens 420ms after an unlock.
- "Next game": "At Bothell" plus a small "Dec 1".
- Purple: none.

## 2. Home panels

**Layout**
- `.panels.n4`: flex, full view height (812px). Four `.pw` at `flex:1 1 0`, overlapping −48, so about 396px each.
- Hovering the strip shrinks the others to `flex-grow:.8`. The hovered or focus-within panel grows to 1.32 (about 562px) at z 3; transition .5s.

**`button.panel`** (clip 56, `#15161b`; aria-label is the name only). Layers, bottom to top:
- Art `sections.week|team|season|shop` (hover scale 1.07, .8s), with 115° stripes (`#ffffff0d`) drifting 120px per 14s, infinite.
- Scrim `0deg #0b0c10f2 → c4 30% → 55 62% → transparent 85%`; a 6px `--c` top bar.
- Index "01"–"04": top 22, left 86, 800 16px .2em, `#0009`, 4px `--c` left border. Hover/focus sheen, .9s.
- Text at the bottom (padding 0 72 40 38; lifts −12px on hover/focus, .45s):
  - Name italic 800 `--fs`/.86, where `--fs` is n2 132, n3 96, n4 78, n5 54px.
  - Summary 600 17px white; `<b>` parts in `--c`.

**Content**
- 01 "This<br>week": gold badge "Next step" (800 14px, clip 6, `bpulse` 1.6s infinite) plus "Prep for Bothell · **N/3 days planned**". N is live from Prep.
- 02 "Team": "**12/15** players · **5** starters".
- 03 "Season": "**0–0** · Game 1 of 17".
- 04 "Shop": "**1,000** tokens" (live in L2).

**Behaviour**
- Click: the panel zooms (scale 1.07, brightness 1.35, 220ms) and the view shows at 200ms. Reduced motion: immediate.
- Purple: none. The gold badge marks the next step.

## 3. Section pages

**Layout**
- The same strip in the section colour, with `pages.<key>` art. No badge, header or back button. Purple: none.

**Pages**
- Team (n2): Roster ("12/15 players"; bold in L2, where it opens the Roster) and Locker room ("Morale and chemistry").
- Season (n4): Journal ("The season so far"), Bracket ("Road to the title"), Standings ("0–0 · Game 1 of 17"), Real Kangs data ("Live team numbers").
- Shop (n5): Tryouts ("Find new talent"), Staff ("Coaching staff"), Skill tree ("Spend tokens"; in L2 a live "**5 / 13** moves known" that opens the Skill tree), Gear ("Equip the team"), Jerseys ("Look the part").
- Panels with no destination only pulse (scale 1.035, brightness 1.4, 450ms). That is all of them in L1 and 9 of 11 in L2.

## 4. Prep board (`#v-week`)

**Frame and header**
- View padding 12 20 14. `.board`: `linear-gradient(180deg,#202227,#1b1c21)`, 1px `--line`, radius 10, padding 16 24 14. Measured 776px tall, so it fits.
- Header: "This week · at Bothell, Dec 1" (700 13px .2em `--ink2`), "Prep for Bothell" (italic 800 44px), "Opponent strength **70**" (700 12px `--ink3`; number 800 20px gold).

**Meters** (right side, gap 6, `aria-live`)
- Each: clip 9, `#0000004d`, label 700 11px, value italic 800 26px, tweening 420ms.
- "Rotation energy" (min 200): "88 → X", with X in `--bad` if lower or `--good` if higher.
  - Under it a 7px bar: `--ink2` base to min(X, 88)%, loss striped `135deg --bad-solid/#6a2a2d 4px`, gain `--good-solid` (.4s).
- Skill, Morale, Chemistry, GPA: "—" at 0, otherwise "▲ +3" `--good` or "▼ −10" `--bad`. GPA shows 2 decimals.
- "Tokens" (min 150): "1,000 → Y", Y in gold.

**Week row** (`role=group` "Week plan")
- Three days: flex 1, 96px, overlapping −18.
- Empty: clip 22, `#0000004d`, 4px `--line2` top. "DAY N" 800 15px, `--ink3`.
- Open (only the first empty day): sub line "Next open" (italic 800 24px); gold text and top bar; `90deg #f2b23338→#f2b2331a`; `gpulse` 1.5s (0→14px gold glow).
- While dragging over the row, all days turn `#f2b23344`.
- Filled `button` (aria "Take back <Session> from day N"): session art behind a `90deg` dark scrim, a 44px colour disc, "DAY N" in colour, the name (italic 800 27px), chips, and a "✕" on hover/focus.
- Lit (during Run): colour glow 20px, brightness 1.2.

**Slabs** (`role=group` "Sessions")
- Grid of 2 columns × 4 rows of 100px, column flow, gap 10 14. The 8th cell is the legend "Each session can be used once per week."
- `button.slab` (draggable; aria "<Session>. Key N."): clip 18, `90deg --panel2→#24262b`.
  - 150px art block with an 18px key badge "N".
  - Name italic 800 28px; line 12.5px `--ink2`, 2 lines.
  - 200px chips column. Chips are 700 11px pills: green (`--good` trio) "▲ +3 Skill", red (`--bad` trio) "▼ −10 Energy".
- States:
  - Hover/focus: `translateX(7px)` with a colour shadow; a 4px colour top bar grows (.4s); the art block widens 150→172px (.3s).
  - Used: opacity .36, grayscale .7, disabled.
  - While running, all slabs are disabled but only used ones dim.

**Footer**
- Key tag "Keys 1–7": gold while the board is active, which is always.
- Hint (14.5px), one of:
  - "Play a session into Day 1 · click, drag, or press 1–7 · plan at least one day to run the week"
  - "N of 3 days planned · click a day to take its card back"
  - "Running the week…"
- **Purple: "Run the week"**: min 230×54, radius 4, `--accent`, 800 20px.
  - Hover: `--accent-hover` and −1px. Disabled at 0 days or while running (`--panel3`). Reads "Running…" while running.

**Banner** (`role=status`)
- Over the board, `#17181ccc` with 3px blur.
- "Week complete": italic 800 84px gold with glow; `bannerin` .5s (scale .7, skew −8°).
- Detail line: "N session(s) played · Energy 88 → X · Tokens Y".

**Logic**
- State `{slots[3], flying[], locked}`, replaced immutably.
- Play (click, key 1–7, or drop): ignored while locked or if the session is already placed. The target is always the first empty day; the drop target is ignored. All full: the row shakes (.35s, ±6px).
- Flight: a fixed ghost (a clone of the slab, z 1000) moves from slab centre to day centre, scaled to fit, 480ms ease, with a −54px hop at 45%.
- Landing: pop (scale .9 → 1.07 → 1, 380ms) and 16 particles in the session colour (50–110px, 550–800ms).
- Take back (click a filled day): clear it, hide the slab, fly back in reverse, pop the slab. Gaps are allowed.
- Run: locks, lights and pops each filled day 650ms apart, shows the banner for 1,800ms, then resets (reduced motion: 120 and 900ms). Effects are never applied.
- Totals: START is energy 88 and tokens 1000, the rest 0. Energy is clamped 0–100.
- Keys 1–7 only on this view, with no modifier keys. Drop uses HTML5 DnD (`text/plain` = N). A `plan` event updates Home.

**Sample data**

| # | Session | Colour | Line | Effects |
|---|---|---|---|---|
| 1 | Shooting lab | #ff9f1c | Repetition turns open looks into points. | skill +3, energy −10, morale +1, chemistry +1, GPA −0.03 |
| 2 | Defensive rotations | #3d8bff | Move together. Sharpen fundamentals and build chemistry. | skill +2, energy −8, chemistry +3, GPA −0.02 |
| 3 | Recovery & mobility | #19c3a3 | Restore energy for game day. | energy +20, morale +2 |
| 4 | Study hall | #9b7bff | Protect eligibility. Includes the film and rules quiz. | energy +4, chemistry +1, GPA +0.25 |
| 5 | Team dinner | #ff5fa2 | A shared meal builds trust, morale and connection. | energy +6, morale +8, chemistry +8 |
| 6 | Community clinic | #7bd94a | Coach local kids. Funds the program and grows the crowd. | tokens +180, fans +40, energy −5 |
| 7 | Opponent film | #ff4d5e | Learn how Bothell plays. | tokens −50 |

"Fans" has a chip but no meter. Art is `sessions.<id>`, used in the slab and in the filled day.

**How P2 differs**
- A standalone scrolling page with no shell (max-width 1440, padding 36 32 80): kicker "Laptop · Prep", h1 "Prep, with the session art", and an intro line.
- Board padding 22 24 20, header margin 18, slab rows 110px.
- Keys work page-wide, and no `plan` event is sent. Logic, strings and data are otherwise identical.
- All three files carry an unused "trading cards" board variant.

## 5. Skill tree (L2, Shop → Skill tree)

**Frame and header**
- Frame padding 10 26 30, with a radial `#2c2150` glow at the top left.
- Header, 74px, gap 26: "‹ Shop" back button (700 13px .18em `--ink2`; hover gold, chevron −4px); eyebrow "Shop" (gold 12px) and h2 "Skill tree" (italic 800 46px).
- Progress:
  - 13 skewed bars, 22×16 (`role=img` "5 / 13 moves known"). The 5 basics are lit in #7c4dff, then the branch groups follow, each after a 10px gap. Lit = branch colour with glow; unlit `#ffffff14`. A new bar pops (`segpop` .7s).
  - Counter: "5" gold italic 800 44px, "/ 13", "moves known". Digits roll (old up and out, new in, 420ms).
  - A Tokens tile, as in the top bar.

**Stage**
- 1040×700, centred, `scale(min(1, w/1040, h/700))` on show and on resize (measured .975).
- Lane x: Shooter 160, Slasher 490, Post 820. Node 140×146. Tier tops 412 / 236 / 60. Base at y 606.
- Node x shifts right 0.125px for each px above the base, so lanes lean right.
- Lanes: tinted bands (colour .26→.03) with a dashed centre line. Lane heads at top 8, left = laneX − 90: name italic 800 34px in the branch colour, hint 13px `--ink2`.
- Edges: curves from the parent's top (or the base) to the child's bottom, control points ±38px.
  - Dim: `#ffffff30`, 3px, dashed.
  - Lit (tier 1, or parent owned): colour 5px with glow, drawn in .75s. A white dot loops along it (SMIL, 2.6s, staggered .4s; left out under reduced motion).
- Base plate: 1030×92, clip 22, `#3a2680→#241a4a`, 5px #7c4dff top. "Basic" / "Known from day one", then five 62px squares with check badges: "Catch & shoot", "Pull-up jumper", "Crossover layup", "Running floater", "Pick-and-roll".
- Post tier 3: a dashed placeholder, "More moves soon".

**Nodes**
- Buttons; aria "<Move>, tier N, Needs X | ready to unlock, C tokens | unlocked".
- Face: clip 11, `#2b2d34`, 100px art, chips "Tier N" and coin + cost (gold), a 38px strip with the name (italic 800 15px) and a sub line (700 10.5px).
- Entrance: `nodein` .6s, fill both, delay 80 + 60 × index ms.
- States:
  - Locked: grayscale, darkened art (brightness .34), lock icon, sub "Needs <parent>".
  - Available: face `160deg gold→#a67212`, sub "Ready to unlock", `gpulse` 1.5s infinite.
  - Unlocked: colour face, check badge, cost hidden, sub "Known", colour glow.
  - Selected: lighter face (available #ffe28a→gold, locked #cfd1d8→#6b6e78), z 4.
- Branches:
  - Shooter #ff9f1c, "Threes and jump shots": Corner three 150 → Step-back three 250 → Fadeaway jumper 350.
  - Slasher #ff4d5e, "Drives, layups and dunks": Euro-step layup 150 → Fast-break dunk 300 → Alley-oop dunk 400.
  - Post #3d8bff, "Close to the basket": Post hook 150 → Spin-move finish 250.
- Art: `moves.corner|stepback|fadeaway|euro|dunk|alley|hook|spin` on the nodes and the detail badge, `moves.catch|pullup|drive|floater|roll` on the base. Fallback: a ball icon and the first word of the name.

**Detail panel** (`aside` "Move details", `aria-live`)
- 398px, overlapping the tree by 24px, left edge slanted 42px, padding 26 30 22 66. A colour-tinted gradient with dot texture and a 6px colour top bar.
- On selection the rows slide in (`dpin` .45s, staggered 50ms).
- Rows: branch chip · "Tier N of M" · state tag "Ready" / "Locked" / "Unlocked"; badge (conic halo spinning 7s, 190px art floating 4.5s, sheen 3.4s; locked = dark art + lock); name (italic 800 46px); "What it adds" + hint (600 18px); the note "Defenses read a team with few moves, so every unlock also steadies your shooting a little."; facts "Cost" and "Requires" (the parent, or "Nothing").
- Action row:
  - Owned: "✓ In your playbook" (green).
  - Otherwise, **the purple hold control**: a 332×56 `--accent` button (clip 14, 800 21px) inside a 340×64 parallelogram ring (track `#ffffff26`, progress gold), with a fill bar `#8f66ea→#b693ff`. Label "Hold to unlock · 150"; hint "Press and hold the button, or hold Space or Enter."
  - Disabled (`aria-disabled`, grey): "🔒 Needs <parent> first" or "Need N more tokens", with no hint.

**Hold and unlock**
- Duration 700ms. Starts on primary pointerdown or Space/Enter (no repeat); stops on pointerup/leave/cancel, blur or keyup. Ring and fill track progress every frame, including under reduced motion.
- Early release: both ease back to 0 in .25s (measured: 41% at 300ms, then 0). Pressing while disabled shakes it (±6px, 260ms). `click` is ignored.
- Unlock sequence (input blocked while it runs): burst at the node (ring ×4.5, 30 particles, 650–1100ms) and at the badge (18 particles) → 200ms → node and badge flip (rotateY to 90° in 240ms, swap, back in 340ms with overshoot) → child edges light → 780ms → children pop to available (450ms) → tokens tween down in both tiles, the counter ticks, the new bar pops, the Home and Shop summaries update → 450ms → the panel re-renders → toast "<Move> unlocked".
- Measured after a keyboard unlock of Corner three: 850 tokens, 6 / 13, Step-back three available, focus lost to `<body>`.
- Select by clicking a node or Tab + Enter/Space; the first available node starts selected; no arrow keys. Esc returns to Shop.

## 6. Roster (L2, Team → Roster)

**Header**
- "‹ Team", eyebrow "Team · 12 / 15 players", h2 "Rotation".
- Meter "Starting five rating": 10 skewed bars (lit count = round((avg − 60)/3), gold); average italic 800 40px gold, one decimal, tweened; delta "BEST" (green) or "▼ −1.2" (red) against the data's starters. Measured: 78.8, 6 bars.
- "Pick my best five" `button.btn2`, secondary: 46px, 2px `--line2` border, dark fill, clip 12; hover and focus fill gold. Never disabled.
- Purple: none.

**Court**
- 410px tall, clip 70, a purple gradient with gold court lines (opacity .5) drawn in over 1.6s.
- Five spots (196×279 at 17px), centred at x 11/30.5/50/69.5/89% with tops 8/58/108/58/8px, forming an arc.
- A floor ring ellipse sits under each spot. While a bench card is selected it turns gold and pulses (1.1s).
- **Collision:** the Prep `.slot` rule also applies here. Measured: 2px dashed #4c505a, `#00000038` fill, radius 10, padding 12 8, flex column. So each spot shows a dashed box, and starter cards render 196×251, not 196×279. This is the version that was approved.

**Bench**
- Flex 1 (measured 280px), clip 30. "Bench" / "7 players".
- Seven 143×204 slots (cards at 12.4px). A hint bar at the bottom turns gold while a card is selected.

**Starting arrangement** (measured)
- Court: Darwazeh, Pawar, Balser, Torgenrud, Thachoth. Forwards take the end spots 0 and 4; the rest fill 2, 1, 3, 0, 4 by OVR.
- Bench, by OVR: Alamran, Schlafman, Roberts, Citron, Dickens, O'Hare, Martin.

**Player card** (sized in em, 11.5×16.4em)
- Rim by OVR: ≥80 gold #f2b233 with a light band pulsing (3s); 72–79 #c8b6ff; below 72 #9aa0b0. Metallic rim around a purple radial inner panel (`#8d57dd→#2a1650`) with dot texture.
- A giant jersey number and the portrait shift with the pointer (parallax); the portrait lifts on hover.
- Top-left: OVR (italic 800 3.25em gold), "GUARD"/"FORWARD", "#N". Captain: a gold "C" (title "Captain").
- Plate (5.7em): first name, LAST name (italic 800 1.55em), a gold archetype pill, and bars for "E" energy (green) and "M" morale (#9bc4ff).
- A PPG/RPG/APG strip and a "↗" profile button appear on hover, focus or selection.
- Hit area `button.pc-main`, aria "<Name>, <Pos>, <OVR> overall, starter. Open profile, or swap if a bench player is picked" or "… bench. Pick to swap in".
- States: hover lifts −.9em ×1.04; selected −1.1em ×1.06 with a gold glow pulsing (1s); dragging opacity .4; a valid drop target glows gold.

**Interactions**
- Click a bench card (hint "Swap in <Name>: click a starter"), then a starter, to swap. Clicking the same card deselects; another bench card reselects. A starter with nothing selected opens the profile; "↗" always opens it.
- Drag a card onto one in the other group to swap.
- Swap: positions exchange and the toast reads "<In> in for <Out>". Moved cards fly from the old box to the new with a 360° Y-spin over 760ms, and a gold particle burst hits the floor ring just before landing.
- Best five: puts the data's starters back into the outgoing players' spots, staggered 90ms, toast "Best five". If they are already in: toast "Already your best five" and the court shakes (±8px, 300ms).
- Reduced motion: no flights; the toast becomes "Lineup updated". Esc deselects, otherwise returns to Team.

## 7. Player profile (L2 overlay)

**Overlay**
- `[role=dialog][aria-modal]` "Player profile": fixed full screen, z 200, #0d0e13. Opens with a fade and scale 1.06→1 (.5s). Focus goes to Close; closing returns focus to the opener.

**Left half** (47%, right edge slanted 130px, purple radial, gold wash)
- A huge, faint, outlined jersey number (760px), OVR at top left (italic 800 120px gold plus "OVR", counting up over 800ms), and a 560px portrait.

**Right half**
- "Player profile · #3" and a gold "Captain" chip.
- Name button "First **LAST**" (italic 800 78px, last name gold) with a pen icon; aria "Rename <Name>. Click to edit".
  - Click: it becomes an input (max 36, aria "Player display name"). Enter or blur saves (trimmed, non-empty and changed; the cards update; toast "Name saved"). Esc cancels.
  - Note below: "Click the name to rename. Renaming only changes your simulation."
- Chips POS / CLASS / HT with colour left borders, plus a gold archetype chip.
- Radar (`role=img` "Rating hexagon: Inside 76, …"): axes Inside, Mid-range, Three-pt, Perimeter D, Interior D, Energy; radius ∝ (v − 30)/70. A dashed "Team average" shape; the player's shape has a purple fill and gold stroke and grows over 900ms. Legend: "<First name>" / "Team average".
- Tiles PPG, RPG, APG, SPG, BPG, FG% (italic 800 58px, counting up over 900ms, staggered 70ms); the highest of PPG/RPG/APG is gold. Below: "Estimated until games are played (est.)" or "Season · N games".
- "Development arc": a green sparkline drawn over 1.1s, captioned "Skill 70 → 78 (preview) · Growth room: some". The series is generated.
- Bars: Energy (green), Morale (#7aa8ff), GPA (gold, width GPA/4), filling over .9s. Then "♥ Injury risk: Low" (green; High would be red).

**Controls**
- Edge arrows 70×120 ("Previous player" / "Next player", gold on hover), "Close [Esc]" at top right, and a pager of 12 pips with "3 / 12".
- Keys: ←/→ step and wrap, in id (jersey) order rather than lineup order. Esc closes. Tab is trapped. All are paused while renaming.
- Flip: rotateY to ∓80° with a fade (230ms), re-render, back (330ms); the count-ups replay.
- Focus: 3px gold outline, offset −5. Purple: none.

## 8. Toast (L2)

- `[role=status]`: fixed at bottom 34, centred, z 300 (above the profile), dark with a 1px gold border, 700 15px uppercase, clip 10. One at a time, gone after 1,800ms, no motion.
- Strings: "<Move> unlocked", "<In> in for <Out>", "Best five", "Already your best five", "Lineup updated", "Name saved".

## 9. Game data vs sample data (L2 `DATA`)

- Skill tree: tokens 1000, 5 basics, the tree (key, cost, requires, tier, name, hint), and `strings` (title, intro, progress "{{n}} / {{total}} moves known", basic, branch names and hints, needs "Needs {{move}} first", tier "Tier {{n}} of {{total}}").
- 12 players: name, number, position, height, year, skill, ovr, energy, morale, gpa, archetype, starter, ratings (ins, mid, tpt, perd, insd), season line (ppg … fgp, gp, est), growth room, injury risk, avatar SVG. `attrs`, `arc` and `eligible` are unused.
- Invented by the mockup: the captain (the highest-OVR starter, Mitchell Balser #3; every `captain` field is false), the development series, the team averages, all Prep values, the next game, and every summary.

## 10. Inconsistent, unfinished or broken

1. The court `.slot` collides with the Prep `.slot`: dashed boxes and squashed starter cards (§6).
2. The skill node selected and hover lifts never show: `nodein`'s fill holds `transform:none` (measured).
3. Available nodes lose their focus ring to `gpulse` (measured). Its `.7s` delay is also overridden to 0.
4. Hold control: focus falls to `<body>` after an unlock, and there is no single-press alternative, so screen-reader activation cannot unlock.
5. Skill-tree spending reaches the top bar but not Prep, which still starts at 1,000. Run never applies its effects.
6. The page is titled "Rotation" but the panel that opens it says "Roster".
7. Hard-coded text bypasses `strings`: "Basic", "Known from day one", "moves known", "Needs X", branch names, "Hold to unlock · N" (no "tokens"). `strings.basic` and `strings.needs` are unused. Labels and toasts are built by concatenation.
8. Morale colour: #9bc4ff on the cards, #7aa8ff on the profile.
9. "Swap out <Name>: click a bench player" can never appear.
10. The hold row slides in first, because it has no delay.
11. Dead code: `.pc.sm`, `.pc.out`, `--tint`, `.cname2`, `.pf-tag`, `SK.hold`, `holdDone`, `dragEl`, `selStarter`, the cards board, `.btn2[aria-disabled]`. `.edge` names two unrelated things.
12. More accessibility gaps:
    - Panel and slab aria-labels drop the summaries and effects.
    - The Prep meters' `aria-live` rewrites text every frame for 420ms.
    - Node selection has no `aria-pressed`.
    - Placeholder panels are live buttons that do nothing.
    - Text goes down to 7.7px (bench card bars and stat labels); chips are 9.5–11px.
13. No responsive behaviour: the top bar overflows below ~1,360px, and the bench clips at short heights.
14. Purple (primary) per screen:

| Screen | Purple button |
|---|---|
| Top bar | none |
| Home | none |
| Section pages | none |
| Prep | "Run the week" |
| Skill tree | "Hold to unlock" (grey if disabled, gone if owned) |
| Roster | none |
| Profile | none |
