# Game-style screens: big drawn panels instead of a website

Draft for approval, 2026-11-27. Branch `game-screens`.

The mockups this design comes from are in `docs/superpowers/specs/2026-11-27-game-screens/`: open `phone.html` and
`laptop.html` in a browser (both are self-contained). `art/` holds the drawings and a preview sheet for each set, and
`notes/` holds the measured details of every mockup screen (sizes, timings, states, strings). After the review, both
mockups were updated with Game day, the week's full loop and this document's visible changes, so they now match it
closely; the notes describe the earlier versions the owner approved. Where this document and a mockup still disagree,
this document wins.

## Why

The owner's own words (the person building KANGS; in the game itself, "the coach" is the player):

- "Use only top-tier animated big panels on the screen to make choices, so the user doesn't have to click around like
  it's a regular website. It should feel like a proper simulation and game."
- On the phone: "you go back to "home" and then u see three huge panels or 4. one has each section's content. so
  nothing is ever having to cram 500 things into one tiny screen"
- "when the phone is horizontal, it should have four panels going across the length, from the bottom to the top. It
  should be like if it was on a Nintendo Switch. [...] Essentially, just take into account rotation of the devices."
- "don't do those boring, plain, blank, one-icon panels. Make them interesting. Animate, design, color, draw, and do
  all of it yourself."
- Earlier: the nav bar "still seems really small at the top"; "In the roster, the profiles need to look better for
  all the players"; "make the skill tree look a bit more animated and colored", with top paid sports games as the
  reference.

KANGS is the FBLA Computer Game & Simulation Programming entry. Judges meet it through the judge demo and the live
site, which deploys from `main`. Today the season screens read like a web app: tables of sessions with "Add to plan"
buttons, grey skill columns, profile dialogs of identical number boxes, a 64 px bar. The aim is the feel of a 2K,
Madden or FC menu, where every choice is a big, drawn, animated thing you pick.

What success looks like:

- On every screen in scope, a choice is made on a big drawn panel or card and answers with motion: no table rows with
  small buttons.
- A phone never shows more than it can hold. Home leads to a section, a section to a page, each one screen of big
  panels.
- Turning a phone or tablet re-lays the screen (upright: stacked; sideways: side by side) without losing what you were
  doing.
- Phone and laptop show the same drawings, cards and behaviour; only the layout and the input differ.
- Nothing the game already does well is lost: keyboard play, screen reader, high contrast, reduced motion, the seven
  languages, the lessons, the judge demo, `npm test` and `npm run check:ui`.

## Goals, non-goals, anti-goals

**Goals (this round):**

1. A new **Home**: four huge drawn panels, This week, Team, Season and Shop, on every device.
2. **Getting around:** on a laptop, Home plus an 88 px top bar; on a phone, no nav bar, a Home button on every section
   screen instead.
3. **Rotation** for every screen in this round.
4. **Prep** as a card board: session cards played into three day slots.
5. **Skill tree** as animated badges with hold-to-unlock.
6. **Roster** as player cards on a half court, and **full-screen player profiles**.
7. The **Locker room** comes back, under Team.
8. One shared **art library** of 44 drawings: 18 scenes (the four Home panels and the section pages), 7 practice
   sessions, 13 move badges and 6 game plans.
9. **Game day before tip-off** as a matchup screen: the opponent, how ready the team is, the starting five, the game
   plan picked on big cards, and Tip off. (Added after the review, when the owner asked where you play against the
   other teams and answered "Do whatever fits.")

**Non-goals:**

- Anything 3D. Another session owns the gym, the players, the cameras and the motion code, and is changing it now
  (see Constraints). The 3D problems the owner raised (players jittering, animations not playing often enough, the
  opening view too zoomed out, the camera cut when Home appears) stay with that session.
- Game rules and balance. Costs, effects, the three prep slots, unlock rules and the economy stay as they are; the new
  screens call the same `E.*` functions.
- Page bodies outside this round keep their current content and get the new way in and out: Overview, the live game
  (Game day after tip-off), Journal, Bracket, Standings, Real Kangs data, Tryouts, Staff, Gear, Jerseys, the title
  screen, the result dialog, the press room, Settings and Help.
- New features beyond the Locker room's return.
- The presentation's slides and demo guide, which will show the old screens until someone updates them.

**Anti-goals** (any of these makes it a failure even if it works):

- It still reads like a website: rows of small buttons, link lists, tables or dense text as the main way to choose.
- Plain panels: a flat colour with one icon.
- Cramming: a phone screen that needs tiny text, side scrolling or a whole section at once.
- Two versions drifting apart: separate phone and laptop components that look or behave differently.
- Motion that gets in the way: input blocked while something animates, flashing, or the gym behind the interface
  stuttering.
- Losing what works today: keyboard and screen reader play, high contrast, forced colours, reduced motion, the Modern
  and Readable fonts, light mode, large text, the seven languages, the lessons, the judge demo.

## Constraints

### The project's own rules

From `CLAUDE.md`, `src/ui/README.md` and the tests:

- **Vanilla JS, no framework.** A page is a function that returns an HTML string; `render()` (`src/ui/shell.js`)
  rebuilds the whole page after every change and keeps only focus, scroll, open `<details>` and tables' side scroll
  (`renderKeep.js`). Anything held only in the DOM is lost on the next render: a card in flight, a hold in progress,
  the profile on screen, the bench player picked for a swap. That state lives in the store's `ui` flags, or the motion
  finishes before the next render, or it starts after the render from a flag (the pattern `unlockSkill` already uses
  for `st-burst`).
- **Buttons say what they do** with `data-view` and `data-action`, handled by `ACTIONS` and `SEASON_ACTIONS`
  (`actions.js`); no per-element listeners. Existing `data-action` names stay, since the tests and the lessons use them.
- **Season changes** go through `E.*`, then `save()` and `render()`.
- **One purple button per screen**, the way forward. Actions on cards (Sign, Hire, Buy, play a session, unlock a move)
  are secondary. A selected tab, filter or card uses the `--selected-*` tokens, never the purple fill. A disabled
  button says why next to it.
- **Colours are tokens** from the top of `theme.css`, never hex literals, so light mode and high contrast keep working.
  Font sizes are `calc(Npx * var(--ts, 1) * var(--ls, 1))`, with a 12 px floor for labels.
- **No fading gradients** in `style.css`, `theme.css` or `a11y.css` outside the short allow-list in
  `tests/theme.test.js`.
- **Italic or uppercase type** is upright and in its own case for Japanese, Chinese and Hindi and for the Modern and
  Readable fonts, and Devanagari is never letter-spaced (`tests/theme.test.js`).
- **Seven locales** (en, es, fr, it, ja, zh, hi) with identical keys (`tests/i18n.test.js`); add keys with
  `node scripts/i18n-set.mjs changes.json`.
- **Settings every new screen honours:** light theme, high contrast (`a11y-high-contrast`, 7:1), Windows forced
  colours, reduced motion (the game's own `a11y-reduced-motion` class as well as the system setting), Fewer flashes
  (`a11y-no-flash`), Simplified interface (`a11y-simple`, which hides decorative labels and badges), the three font
  choices, text size (`--ts`) and the colour-vision filter.
- **Checks:** `npm test` stays green; `npm run check:ui` covers every page in dark and light, desktop and phone, and
  new routes join its `VIEWS` list; `npm run format` before each commit.
- **Lessons and demo:** a new feature ships with its own lesson or tip (`lessons.js`). The lessons point at elements
  by selector (`.home-bar`, `.hb-go`, `.prep-list`, `.prep-side`, `.prep-row[data-row="film"]`, `.scorebug`,
  `.subnav-end [data-action="break-done"]`, and others), and the judge demo walks routes by name (`DEMO_VIEWS` in
  `demo.js`). Both must follow the new screens.

### The shipped nav design still holds, except where this design says otherwise

`docs/superpowers/reports/2026-11-26-game-nav-design.md` set the game's look on 2026-11-26, and the new screens keep
it: one slant angle (`--slant`, 12°) drawn on a `::before` plate so the button stays a rectangle with a whole focus
ring; text never slants or rotates; selected is an inverted plate with the gold `--tab-edge`, never purple; hover is a
120 ms tone shift; a nav click morphs the open tab (a 180 ms View Transition); a changed record or token count flashes
once; no `backdrop-filter` over the gym; nothing animates on Continue or Tip off; no words inside images; forced
colours hide the decorative plates and keep outlines.

This design departs from it in five places:

1. **The top bar grows** from 64 px to 88 px, with larger labels (the owner asked for this).
2. **The phone loses its nav bar.** Today's phone moves the four groups to a bottom tab bar; that bar goes, and Home
   plus a Home button replace it (decided below).
3. **Gradients appear in drawings and in three named places.** The art is inline SVG with its own shading. Around it,
   three gradients are allowed: the scrim that keeps text readable over a drawing, the player card's metallic rim and
   face, and the hold button's fill. Each one joins the test's allow-list with its reason. Everything else stays flat
   colour blocks, as now; a hover light-sweep is a flat, slanted, see-through band.
4. **Longer motion where it is feedback, not navigation.** Screen changes stay within the nav design's 260 ms. A card
   flying into a day, a swap on the court and the unlock celebration may run longer (the limits are in Motion below),
   but none of them blocks input, and any input finishes them at once.
5. **The drawings loop.** The nav design says "no loops". Asked after the review, the owner chose "Drawings loop, UI
   pulses once": every drawing keeps its loop, as mocked, while everything around the drawings moves once when
   something changes and then holds. The no-loops rule in `src/ui/README.md` and the tests narrows to the interface.

### Working alongside the 3D session

Another Claude session works on `main` and on its `players-look` branch, on the 3D gym and the players. This work stays
out of `src/arena.js`, `src/arena/*`, `src/motion.js`, `src/choreo.js`, `src/playsim.js`, `src/ballsim.js`, the
camera code, the drills' 3D scenes (`src/drills3d.js`, `src/drillscenes.js`), and the files `players-look` changes
(`src/players.js`, `src/materials.js`, `src/kits.js`, `src/clothFit.js`, `src/arena/cast.js`). The Jerseys page's 3D
stage stays as it is. The branch fetches and rebases on `main` before each slice and before any merge, because that
session also rebuilt the nav and the page headers on 2026-11-26.

## Approaches

The look and feel was settled in six choices during the design conversation, each with its alternatives.

**1. How choosing works.** Decided on Prep, and carried over to the skill tree and the roster.

- **A. Play cards into slots (chosen).** The sessions are big cards and the week is three big day slots on the same
  screen. Click or tap a card, drag it, or press 1–7, and it flies into the next open day while the team's meters
  update; click a day to take its card back. The whole week stays in view, it demos quickly, and every choice is a
  physical, animated move.
- B. One decision at a time: a full screen per day ("Day 1 of 3, pick a session"). The most game-like, but the week is
  never in view and changing an early pick means stepping back.
- C. Keep today's layout with a game look: the list becomes big glowing tiles. The least risk, but it still reads like
  a website.

**2. Visual style.**

- A. Trading cards: Home is a 2×2 grid of tall coloured cards; Prep is a swipeable row of cards.
- **B. Broadcast slabs (chosen: "i chose the second one").** Full-width slanted slabs at the nav's angle, like sports
  broadcast graphics. It matches the slanted nav that shipped on 2026-11-26.

**3. Phone navigation.**

- **No nav bar (chosen; proposed in the conversation and not objected to).** Every section is reached from Home, and a
  big Home button sits in the same spot on every section screen. Going from Shop to Team is two taps through big
  panels.
- Keep a slim strip of the four section icons: one tap between sections, but it brings back the website feel. Today's
  phone bottom tab bar is this option, and it goes.

**4. Laptop navigation.**

- **Home plus a bigger top bar (chosen: "Home + bigger top bar (Recommended)").** The same Home as the phone, and an
  88 px bar to jump between sections in one click, since mouse users switch sections often and a laptop has the room.
- Home only, exactly like the phone: the most consistent, but every switch goes through Home.
- No Home, just a bigger bar: the least change, but the laptop would not feel like the phone.

**5. Rotation.** The owner set the direction: sideways, the four panels stand side by side, each running from the
bottom of the screen to the top, like a Nintendo Switch menu. How it is done was my call: layouts follow which way the
screen faces, not which device it is, so tablets work too.

**6. How it gets built.** Proposed in the conversation and not objected to:

- **One set of components for both devices (chosen).** The panel, the session card and day slot, the badge and the
  player card are built once; a phone team (Home, section screens, touch, rotation) and a laptop team (the bar, hover,
  keyboard) build on them. The owner asked for the two named teams.
- Separate phone and laptop screens, one per team: faster to start, but the two would drift apart, which is an
  anti-goal.

## The design

Each screen below names the notes section that holds its measured details. "My call" marks a decision made while
writing this up, not by the owner; everything else was shown in the mockups or decided in the conversation.

### Getting around

**Routes** (my call):

- A new route, `hub`, is Home. Continue on the title screen, the logo and every Home button open it. Today's `home`
  route stays the Overview page, which is already called "Overview" on screen. No route or `data-action` is renamed, so
  the tests, the lessons and the judge demo keep their names.
- A new route, `lockers`, is the Locker room, under Team: `NAV.team` becomes `['roster', 'lockers']`. The Shop's
  `locker` route stays the Jerseys page.
- Team, Season and Shop each get a **section hub**, a screen of page panels. This week has none: it opens straight on
  the week's current step, with Overview, Prep and Game day as three big tabs at its top.

**Levels.** Home, then a section hub, then a page. A page under a hub has a back control to the hub ("‹ Shop") as well
as the way Home. The browser's back (the Android back button, an iOS edge swipe) also goes up one level (my call: with
no nav bar on a phone, back would otherwise leave the game).

**Two layout modes** (my call), set by the size of the window, not the kind of device:

| Window | Mode | Panels |
| --- | --- | --- |
| Phone upright, 390×844 | compact: no bar | stacked |
| Phone sideways, 844×390 | compact | side by side |
| Tablet upright, 820×1180 (not mocked) | full: the 88 px bar | stacked |
| Laptop or desktop, 1280×800 and up | full | side by side |

Compact applies when the window is 620 px wide or narrower, or 480 px tall or shorter; full applies otherwise. In both
modes, upright (taller than wide) stacks the panels and sideways stands them side by side.

**The laptop bar (full mode)**, as mocked (`notes/laptop.md` §1), with these changes:

- 88 px tall: the logo (to Home), the four section tabs, a Tokens tile and a Next game tile. Settings and Help stay at
  its right end as icon buttons, named for screen readers (my call: the mockup left them out).
- The section colours become tokens, with light and high-contrast values: This week violet `#7c4dff`, Team gold
  `#f5b82e`, Season blue `#3d8bff`, Shop green `#2fd08a`, each with its text colour.
- An idle tab is tinted with its colour and has a short bar in that colour that grows on hover. The open tab uses the
  nav design's selected state, an inverted plate, with the bar in the section's colour. The mockup fills the open tab
  with its colour instead (my call: a violet fill on This week would read as the purple way forward).
- A tab opens its section's hub; This week opens the week's current step. The open plate morphs as it does today.
- Nothing overflows from 621 px wide up, in any language, at the largest text size. Below about 1100 px the Next game
  tile goes (Home and Prep show it); below about 900 px the tabs keep only their icons, with their names as tooltips and
  for screen readers (my call: the mockup needs 1,360 px and clips at 1280).
- The sub-tab band goes on laptops; the section hubs replace it. Of the scorebug's numbers, the tokens and the next
  game move into the bar (the tokens still flash once when they change), and the record and the week's planned days
  move to Home's panel lines.

**The phone (compact mode)** has no nav bar and no bottom tab bar:

- Home's top strip holds the brand, the tokens, the next game, and Settings and Help as icon buttons (my call: the
  mockup has no place for them).
- Every other screen starts with a header: the Home button (top left on every screen, at least 52 px), the back
  control where there is a hub above, and the screen's title in its section's colour.
- Headers and docked buttons stay clear of the safe areas on both sides, since a sideways notch can be on either side;
  the mockup assumes the left.
- On the other screens, Settings and Help are reached through Home, two taps away (my call: a third and fourth button
  in every header would crowd it).

**During a live game** the top of the screen stays as it is today: the slim 46 px bar on a laptop, and one slim row on
a phone, now holding the way Home, Settings and Help. The 88 px bar and the phone header do not apply while a game is
live. (My call: judges watch the live game longest, its framing sits with the 3D session's gym, and Settings (sound,
speed, motion) must stay one tap away during play.)

**The way forward.** Every screen keeps exactly one purple (`--accent`) way forward:

- Home: the panel holding the next step carries the gold "Next step" badge and, at its foot, the step on a purple plate
  with today's next-step label ("Prep for Bothell ›"); the whole panel is the one button. (My call: the mockup marks it
  with the gold badge only, which would leave Home without the purple players learn.) Which panel holds it follows
  `E.nextStep` (my call):

  | Next step (`nextStep(state).id`) | Panel | Clicking the panel opens |
  | --- | --- | --- |
  | `practice`, `scout`, `tipoff`, `live` | This week | Prep, or Game day |
  | `press`, `inbox` | This week | Overview, where the step's own purple button opens the press room or the inbox |
  | `break` | Shop | Tryouts, the break's first page |
  | `issues`, `lineup` | Team | Roster |
  | `finished` | Season | Journal |

  A panel never opens a dialog by itself, so a phone can always reach a section's pages. The other panels open their
  section's hub, and This week opens its current step.
- Prep: Run the week.
- Roster: "Pick my best five" while the lineup has a problem, as today; otherwise the docked next step.
- Skill tree, Locker room and the section hubs: the week's next step, docked at the end of the header on a laptop and
  at the bottom on a phone, as on today's phone.
- A Shop page, and the Shop hub, during a break: ending the break ("Start the season", `break-done`) stays the purple,
  and "Next: Staff ›" stays a secondary button, as today (`subnavGo` and `breakFoot` in `nav.js`, pinned by
  `tests/nav.test.js`). On the Shop hub, the break's next page carries the "Next step" badge.
- The profile is a dialog and has none, as today. The hold-to-unlock button is not purple (see Skill tree).

### Rotation

- CSS does the re-layout, so turning the device never re-renders. The mockups switch on
  `@container (orientation: landscape)` on the app's frame; the builder can use that or the window's orientation.
- Nothing is lost: the open screen, a selected card or move, an open sheet or profile, a list's scroll. A hold or
  flight in progress is cancelled cleanly. Layouts measured in script, such as the skill tree's lines, measure again on
  resize.
- The mockups' Rotate button and phone frame are mockup aids only.

### Home

**Laptop:** four tall panels side by side under the bar, with slanted, overlapping edges (`notes/laptop.md` §2).
Hovering or focusing a panel widens it (from 1 to 1.32 of its share while the others shrink to 0.8) and lifts its text;
clicking zooms it for 220 ms and opens the section.

**Phone:** upright, four full-width rows of about 390×159, with no scrolling; sideways, four tall columns side by side,
each running from the bottom to the top, Switch-style (`notes/phone-and-art.md` A1, A2).

**Each panel:** its drawing (`sections.week|team|season|shop`) fills it; a scrim keeps the text readable; a 6 px bar
and an icon disc in the section's colour; the section's name, huge; and one live line:

- This week: the next step, e.g. "Prep for Bothell · 1/3 days planned", "Game day at Bothell", or the break's name.
- Team: "12/15 players · 5 starters", or the lineup's problem when there is one.
- Season: the record and the game, e.g. "4–2 · Game 7 of 17", or the playoff round.
- Shop: the tokens.

In the mockups every line except the plan count is sample data. A panel's accessible name includes its line and the
badge (the mockups name only the section). The arrow keys move between panels (left and right when sideways, up and
down when upright), and Enter opens one.

**After Continue** (my call): the title screen's fly-in into the gym plays as it does today (it is 3D and stays
untouched), and Home's panels arrive over the court when it ends. Home covers the gym, as both mockups do; the gym stays
in view on Overview, Game day, the drills and the title screen. If Home's frame time suffers with the gym running behind
it, the fix is a pause hook asked of the 3D session, not a change to its code from here.

### Section hubs

- Team: Roster, Locker room. Season: Journal, Bracket, Standings, Real Kangs data. Shop: Tryouts, Staff, Skill tree,
  Gear, Jerseys.
- Each page is a drawn panel (`pages.<key>`) with one line: a live fact where the game has one ("5 / 13 moves known",
  "12/15 players", "3rd in the conference"), otherwise a plain description. One set of lines serves both devices (the
  two mockups word them differently), and they stay plain labels, as `CLAUDE.md` asks.
- Laptop: the panel strip under the bar, as mocked (`notes/laptop.md` §3). Phone: the header, then the panels as rows
  upright and as columns sideways; Shop's five scroll sideways with snapping (`notes/phone-and-art.md` A3).
- During a break the Shop hub keeps the break's order, and the next page to visit carries the "Next step" badge.
- Every panel opens its page. In the mockups only Skill tree and Roster did; the rest pulsed.

### Prep: the card board

From `notes/laptop.md` §4 and `notes/phone-and-art.md` A4.

**Layout:**

- Laptop: a header (the week, the opponent and the date, "Prep for Bothell", the opponent's strength); the meters
  (Rotation energy with a before-and-after bar, and Skill, Morale, Chemistry, GPA and Tokens as changes); the three days
  in a row; the seven sessions as slabs in two columns, each with its art window, name, line, number key and effect
  chips; and a foot with the hint and Run the week.
- Phone upright: the days on top, the energy meter, the totals as chips, the sessions as a scrolling list of cards, and
  Run the week docked at the bottom.
- Phone sideways: the days stacked in a left column with the meter and Run the week, and the sessions as a sideways row
  of tall cards on the right. The mockup hides the totals there; they stay, as a row of chips under the meter (my call).

**Playing a week:**

- Click or tap a session, drag it, or press its number (1–7): it flies to the first open day (about 450–480 ms, with a
  small hop), the day pops and bursts in the session's colour, and the meters move. If every day is full, the days
  shake. A played session dims and shows its day.
- Click a filled day to take its card back; it flies home. Gaps are allowed.

**The real rules** (the mockups fake them):

- The days the coach can plan are `planCap(state)`. A day beyond that shows as locked, with the reason.
- `prepBlock(state, key)` disables a session with its reason, for example film already watched or too few tokens.
- Effects come from `planEffects`. The energy figure is the one today's Prep page shows; the mockups start from a
  made-up 88.
- "Same as last week" and "Suggested week" stay, as two secondary buttons that deal their cards into the days one
  after another (my call: they exist today in `fillFrom`, and the mockups left them out).

**Run the week** (purple) runs the real week: today's drills, unchanged, including Study hall's 3D film room and quiz.
The first drill starts at once, as the nav design asks of every way into play. Each day lights as its drill runs, and
"Week complete" ends the run with the real totals. (My call: the mockups light the days on a timer, show a banner and
apply nothing.)

**Screen readers** hear the new totals once after each change. The mockups rewrite their live region on every frame of
the 420 ms count.

**After the run**, the board stays filled and locked, and Prep's purple becomes the next step ("Go to Game day ›").

### Game day before tip-off

Added after the review, when the owner asked where you play against the other teams. The live game after tip-off
stays as it is today. Both mockups now carry this screen and the loop around it (Home → Prep → Game day → Tip off → a
labelled stand-in for the live game and the final → Home with the record and the next opponent).

**Where it is:** the third of This week's tabs, and where Home's This week panel leads once the week's prep is done
(`tipoff` in the way-forward table).

**Layout:**

- Laptop: a matchup slab across the top. Under it, the tale of the tape on the left, and on the right the starting
  five, the game plan and the tempo, with Tip off at the bottom right.
- Phone upright: the matchup slab, the tale of the tape, the starting five as a sideways row, the game plan as a 2×2
  grid and the tempo pair, scrolling, with Tip off docked at the bottom. Phone sideways: the matchup and the tale of the
  tape on the left with Tip off docked under them; the five, the plan and the tempo on the right.

**The matchup slab:** both crests (the Kangs logo, and the opponent's from `opponentLogo`, or `crestText` when there is
none), the Kangs record, the opponent's strength and its level, "VS" with home or away, and one line such as "Game 1 of
17 · Conference · Tue, Dec 1 · 5:40 PM · Bothell HS". Its drawing is `pages.gameday`. The crests slide in once on
arrival.

**The tale of the tape ("Ready?"):** today's readiness figures as bars, from the same functions (`readyFigures`,
`E.modelSnapshot`, `matchupLevel`, `E.tipoffPreview`):

- team skill against the opponent's strength, with the odds word (Favoured, Even, Underdog);
- rotation energy and morale, with their words;
- chemistry;
- their style, or "Not scouted" with a way to Prep's film;
- travel or home, and the timeouts;
- the tip-off preview's modifiers as chips, when there are any.

**The starting five:** small player cards (the Roster's card) with OVR and energy, a warning on a starter who can't
play, and "Adjust lineup" (secondary) to Roster.

**The game plan** (my call). Today the coach can set the system and the tempo only with two dropdowns during the live
game. Here they pick them before tip-off, on cards with drawings (`plans.*`):

- the system: Balanced, Zone / closeouts, Pressure defense, Spread / shoot threes;
- the tempo: Steady or Fast break.

Balanced and Steady are the defaults, as the match's are today (`tactic: 'balanced'`, `pace: 'steady'`). The picks
become the match's starting tactic and pace, the same values the sideline menu sets, so no rule changes, and the
sideline can still change them during play. Once the opponent is scouted, the counter to their style carries a badge
(the engine's `COUNTER`: perimeter → Zone, paint → Pressure, transition → Balanced). Each card has one plain line on
what it does, true to the engine: Pressure raises the steal chance, Fast break drains energy faster, Spread draws from
the perimeter moves. Where the pick waits until tip-off is the builder's call; a `ui` flag is enough, and it need not
survive a reload.

**Tip off** is the screen's purple, with today's rules (`tipoffAction`). When another step comes first (the press
room, say, or a lineup problem), that step is the purple, and Tip off is secondary with the line saying what tipping off
now skips. When tip-off can't happen, Tip off is disabled with its reason. "How the model works" stays, as a secondary
button. Tip off goes straight into the live game, with nothing animating on the way.

### Skill tree

From `notes/laptop.md` §5 and `notes/phone-and-art.md` A5.

**Layout:**

- Laptop: three lanes leaning right (Shooter orange, Slasher red, Post blue) grow up from a base plate holding the five
  basic moves. Each move is a badge (`moves.*` art) with its tier, cost, name and state, and lit paths join owned moves
  to the next ones. A detail panel on the right holds the branch and tier, the state, the big badge, the name, what the
  move adds, the note on why every move helps, the cost, what it requires, and the action.
- Phone upright: three columns with tier 1 at the bottom and the basics in a row below. Tapping a move opens a bottom
  sheet with the details and the action.
- Phone sideways: three rows running left to right, the basics in a column on the left, and the detail panel on the
  right.
- The header holds the back control to Shop, the title, the progress ("5 / 13 moves known", with 13 segments) and the
  tokens.
- The tree lays out with the page, not as the mockup's fixed 1040×700 picture scaled to fit, so its text keeps its size
  and the 12 px floor (my call).
- The context rail (next game, standings) leaves the Skills page, and the detail panel takes its place (my call).

**States:** locked (dark art, a lock, "Needs Corner three"), available (a gold rim, "Ready to unlock"), unlocked (full
colour, a tick, "Known"), and selected. The data is the game's: `SKILL_TREE`, `BASIC_MOVES`, `canUnlock`, `unlockSkill`
and the `shot.*` names.

**Hold to unlock.** Hold for 700 ms with the pointer, or hold Space or Enter. A ring and a fill show the progress, and
letting go early drains them. Pressing it while blocked shakes it, and the reason sits next to it, as on the project's
other disabled buttons. Changes from the mockups (my calls):

- It is drawn in the branch's colour, not purple, which stays with the way forward.
- An activation from assistive technology (a click with no press before it) opens the game's confirm dialog ("Unlock
  Corner three for 150 tokens?"), so screen reader and switch users can unlock.
- Focus stays on the move after an unlock; the mockup drops it to the page.
- The arrow keys keep walking the tree, as they do today (`onSkillKey`, `skillNeighbour`); the mockups have none.

**Unlocking:** a burst at the badge; the badge flips to full colour; the path to the next move draws and that move pops
to available; the tokens count down; the progress ticks; and a toast says "Corner three unlocked" (through `notify`, so
it is announced). It never blocks input, and any input jumps to the end. The laptop mockup blocks input for about 2.5 s.

### Roster

From `notes/laptop.md` §6 and `notes/phone-and-art.md` A6.

**Layout:**

- Laptop: a header (back to Team, "Team · 12/15 players", the title Roster, a "Starting five rating" meter showing
  "Best" or how far below the best five it is, and "Pick my best five"). The starting five stand as big player cards in
  an arc on a half court, with the bench below as smaller cards. The mockup titles the page "Rotation" while its panel
  says "Roster"; it is Roster.
- The bench holds up to ten players (`ROSTER_MAX` of 15, less the five starters). On a laptop they fit without side
  scrolling, in two rows when needed; the mockups only ever show seven.
- Phone upright: the starters as a swipeable carousel of big cards with dots, and the bench as a two-column grid.
  Phone sideways: a half court with mini cards, and a sideways bench row.

**Player card:**

- The rim shows the tier by OVR: gold from 80, silver-violet from 72 to 79, grey below.
- On the card: a giant jersey number, the portrait (the game's avatar), OVR, position, number, first and last name, an
  archetype chip, energy and morale bars, and a "C" for the captain.
- A stats strip and a profile button show on hover, focus or selection.

**Swapping:**

- Pick a bench card, then a starter, or drag one onto the other. Both cards fly to their new places with a burst on
  the floor ring, and a toast says "Alamran in for Torgenrud". It goes through `E.setStarter` and respects
  `E.lineupIssues`.
- "Pick my best five" uses `E.autoLineup`. If those five already start, it says so and the court shakes.
- Esc cancels a pick. With nothing picked, a starter opens its profile; on a phone, tapping a picked bench card again
  opens its profile.

**What stays reachable:** everything today's Roster does, which includes naming the captain, Full stats (the table, as
a secondary view), the position-balance warning and the roster count.

**Fixes from the mockups:**

- The court's spots pick up Prep's `.slot` style, which draws dashed boxes and squashes the starter cards; the two need
  their own class names.
- No text under 12 px; the bench cards go down to 7.7 px.
- A card's accessible name says when a swap is pending.

### Player profile

From `notes/laptop.md` §7 and `notes/phone-and-art.md` A7.

**Layout:**

- A full-screen dialog: Esc closes it, focus stays inside, and focus returns to the opener on close.
- Laptop: the left half is the hero (a purple field, the giant jersey number, OVR counting up, the big portrait). The
  right half holds:
  - the name, which you click to rename (Enter or leaving the field saves, Esc cancels, up to 36 characters);
  - chips for position, class, height and archetype;
  - the ratings hexagon, which draws itself, with the team average dashed; its axes are Inside, Mid-range,
    Three-point, Perimeter D, Interior D and Energy;
  - six stat tiles counting up: PPG, RPG, APG, SPG, BPG, FG%;
  - the development arc;
  - energy, morale and GPA bars, and the injury risk.
- Phone upright: the hero on top, the name plate, the chips, then cards for the ratings, the season figures and the
  arc, scrolling. Phone sideways: the hero on the left and the details on the right, with no scrolling.
- The arrows (and ← →, and a swipe across the hero on a phone) flip to the previous or next player with a quick turn,
  about 230 ms out and 330 ms in.

**Real data:**

- The ratings come from `E.ratings`.
- The figures are the season's, or "Estimated until games are played".
- The development arc is drawn from the real games, and before any game it shows an empty state. The mockups draw an
  invented curve.
- The captain chip shows only when there is a captain. "Make captain" stays as today's secondary button.
- Renaming goes through today's `renamePlayer`.

**Flip order** is the roster's order on screen, starters then bench, on both devices (my call: the laptop mockup uses
jersey order and the phone mockup lineup order).

### Locker room

It was not mocked. It brings back what `lockerBody({ part: 'lockers' })` in `src/locker.js` still renders, which nothing
calls today:

- the mood board: the team's morale trend, chemistry and the mood flags;
- the wall of lockers: each player's locker with their mood face, status and name plate.

It is restyled as slabs (my call): the wall becomes a grid of locker cards like the bench cards, and the mood board a
broadcast strip across the top. Its drawing is `pages.locker`, and tapping a locker opens that player's profile. It
gets its own one-time tip.

### The art library

**What it is:** 44 drawings, as inline SVG.

- `sections`: 4 (week, team, season, shop).
- `pages`: 14 (overview, prep, gameday, roster, locker, journal, bracket, standings, data, tryouts, staff, skills,
  gear, jerseys).
- `sessions`: 7.
- `moves`: 13.
- `plans`: 6 (balanced, zone, pressure, perimeter, steady, fast), drawn for Game day after the review, with their
  classes, keyframes and IDs namespaced from the start.

The first 38, with their CSS, come to about 250 KB raw and 38 KB gzipped. `notes/phone-and-art.md` Part B describes
each of them.

**How they go in:**

- Inline in the page, not as `<img>`, so the game's own Motion setting reaches them.
- As decoration: `aria-hidden` on the container. They contain no words, only digits (jersey numbers, a score, dates).

**Colours** (my call):

- The drawings keep their own palette (267 hex colours), as illustrations like the renders the nav design brought in,
  and are exempt from the token rule. The rule still holds for everything around them.
- A panel with a drawing stays dark in light mode, as the gym and the title screen do.
- In high contrast and forced colours the drawings are hidden, and the panels show their colour edge, icon and text on
  a solid plate.

**Fixes before they ship** (`notes/phone-and-art.md` B1):

- Class names are namespaced per group. Merging the three files causes four collisions: pivots overridden, sway and
  pulse redefined, the `ka-tw` keyframes, and the Spin badge spinning forever, even under reduced motion.
- The reduced-motion rule also matches the root (`.ka, .ka *`).
- IDs are unique per copy, since the same drawing painted twice shares its IDs.
- The still frame follows the game's Motion setting as well as the system's.
- At the Low graphics level the drawings show their still frame (my call).

### Motion

- **Screen changes** take 260 ms at most, as in the nav design (the mockups use 350–380 ms). On a phone, forward slides
  in from the right and back from the left; on a laptop it is a short fade and slide. Nothing animates on the way into
  play: Continue, Run the week, Tip off.
- **Feedback** (a card's flight, a swap, a pop, a burst) takes up to about 600 ms and never blocks input.
- **The unlock celebration** takes up to about 2 s, never blocks input, and any input finishes it.
- **Reveals** when a profile opens (count-ups, the hexagon, the arc) take at most 900 ms and replay on a flip.
- **Easing:** `cubic-bezier(.2,.8,.2,1)` for most moves, as mocked.
- **Settings:** reduced motion (the system's or the game's) means no movement: end states at once and still drawings.
  Fewer flashes removes bursts, flashes and glints. Simplified interface removes the decorative extras (the "01"–"04"
  index numbers, sheens, particles).
- **Loops** (the owner's choice, "Drawings loop, UI pulses once"): the drawings loop as mocked, on 3–6 s cycles.
  Everything around them moves once when something changes, then holds: the Next step badge, the next open day, the
  available moves' glow, the gold card rims, Home's stripes, the sheens, the selected card, the travelling dots on the
  skill paths. Drawings off screen or on a hidden page never animate, reduced motion stops all of it, and at the Low
  graphics level the drawings rest on their still frame.
- **Performance:** only transform and opacity animate. Drawings off screen, on a hidden page or in a background tab do
  not animate. Frame time is checked with `npm run perf` at Low and Medium, with the gym running behind, before and
  after each slice.

### Accessibility

On top of what each screen above says:

- **Focus rings:** the slant goes on a `::before` plate, as in the nav design. The mockups clip the button itself,
  which cuts its focus ring off; the phone mockup shows none on most buttons.
- **Keyboard:** every control can be reached and used from the keyboard. The arrow keys move through Home, the hubs,
  the tree, the carousel and the profile. Esc closes sheets and the profile, and cancels a pick or a hold.
- **Dialogs:** the bottom sheet and the profile are real dialogs, with a role, focus moved in, kept in and returned,
  and Escape. They use `dialogs.js` where it fits.
- **Announcements:** toasts go through `notify()`, so they are announced, and a status change is announced once.
  Accessible names carry the facts: a panel's line, a session's effects, a move's state and cost, a player's OVR and
  role, a pending swap.
- **Touch targets** are at least 44 px; the phone mockup's rename Save is 37×40.
- **Text:** nothing under 12 px, and every size scales with the text size setting. No `nowrap` that clips: long names
  and longer languages end in an ellipsis, with the full text in the accessible name.
- **Contrast:** text reaches 4.5:1, and 7:1 in high contrast. The mockups' `--ink-3` on `--panel-3` (3.87:1, the day
  labels) and the violet titles on the dark page (3.50:1) need lifting.

### Text and languages

- **Every new string** is in all seven locales. `notes/phone-and-art.md` A9 lists them; the laptop adds a few.
- **Today's keys are reused** where they say the same thing: `nav.*`, `plan.*.name` and `desc`, `shot.*`, `prep.*`,
  `captain.*`, `lk.*`, `tactic.*`, `pace.*`, `style.*`, `game.*`, `tipoff.*`, and the toasts. The mockups' session,
  move and game-plan names are already the game's; the game plans' one-line descriptions and the counter badge are new.
- **Case and italics:** uppercase comes from CSS `text-transform`, never `toUpperCase()` in script, so Japanese,
  Chinese and Hindi keep their own case. Italic and uppercase turn off for those three and for the Modern and Readable
  fonts, and Hindi gets no letter-spacing.
- **Numbers** go through the game's `formatNumber`, not `toLocaleString('en-US')` as in the mockups. Heights use the
  game's existing format, and plurals ("1 session played") follow the locales' existing pattern.
- **A sentence with a bold part** is built from placeholders, not by joining strings.

### Lessons, the judge demo and the tests

- **Lessons:** every spot and glow moves to the new elements. The week-1 lesson starts on Home's This week panel,
  Prep's lessons point at the card board and the days, the tip-off lesson points at the new Tip off, and the break
  lessons point at the break's way forward. There are two new tips, for Home (the four panels and the Next step badge)
  and for the Locker room. The Skill tree tip gains a line on holding to unlock, and the tip-off lesson a line on
  picking the game plan.
- **Judge demo:** it starts on Home (`hub`) instead of Overview, so the judges see the panels first, and its step text
  is updated in all locales (my call).
- **Tests that change:** `nav.test.js` (routes, groups, the way forward), `lessons.test.js` (spots),
  `skillsView.test.js`, and the scorebug tests where the scorebug's parts move. `theme.test.js`'s gradient allow-list
  gains three entries, each with its reason: the scrim under text on drawings (readability), the player card's metallic
  rim and face (the approved card look), and the hold button's fill. `check:ui`'s `VIEWS` gains `hub`, `lockers` and
  the three section hubs.
- **New tests:** the new pure models (Home's lines, the hubs' lines, the starting-five rating, the plan board) get
  unit tests.

### Where it lands in the code

| Part | Today | This round |
| --- | --- | --- |
| Routes and groups | `nav.js`: `NAV`, `subTabs`, `subnavGo`, `breakFoot` | adds `hub` and `lockers`; the band's sub-tabs go; the way-forward rules follow the list above |
| Shell | `shell.js` `render()`: top bar, band with scorebug, `PAGES` | the 88 px bar, the phone header, no band; Home and the hubs join `PAGES` |
| Home | none | a new screen, and a model for its lines |
| Overview | `screens/home.js` | unchanged, as This week's first tab |
| Prep | `screens/prep.js`, `src/prepPlan.js` | a new board; the same data and drills |
| Game day before tip-off | the pre-game half of `game()` in `screens/game.js` (`readyFacts`, `fiveTable`, `tipoffAction`, `tipoffCard`) | the matchup screen and the game-plan pick; the live half stays |
| Skill tree | `src/skillsView.js`, `skillsView()` in `screens/breaks.js` | a new tree; the rail goes |
| Roster and profile | `screens/roster.js` | the court, the bench and the full-screen profile |
| Locker room | `lockerBody({ part: 'lockers' })` in `src/locker.js` | wired in as Team → Locker room |
| Lessons and demo | `lessons.js`, `tutorial.js`, `demo.js` | the spots and steps move |
| Styles | `style.css`, `theme.css`, `a11y.css` | new tokens and components, high contrast, forced colours |

## After the review

A builder read this document cold and raised five questions. One was the owner's to answer. The other four were
settled as calls, and their answers are written in above:

1. **Looping motion** went to the owner, who chose "Drawings loop, UI pulses once" (Motion).
2. **Which Home panel holds the next step,** and what clicking it opens, for every kind of next step (The way forward).
3. **Where Continue lands** and whether Home shows the gym (After Continue).
4. **The live game's top of screen** (During a live game).
5. **The purple during a break** on Shop pages: it stays as today (The way forward).

Afterwards the owner asked where you actually play against the other teams, since neither mockup had Game day, and
answered "Do whatever fits." Game day before tip-off joined this round (its section above), and both mockups were
updated to carry it, together with this document's visible changes: Home's purple next-step strip, the laptop's
inverted open tab, the hold button in its branch's colour, "Drawings loop, UI pulses once", and 260 ms screen changes.

## Building it

**Branch.** `game-screens`, started from the head of `ui-fixes-jitter-timeout`, so it already has the huddle dialog,
the coach card fix and the title fade. Nothing is pushed or merged to `main` without the owner's go-ahead, so the live
site stays as it is until then.

**Teams.** The owner asked for two front-end teams, **phone** and **laptop**, each in its own git worktree.

- **Shared foundation first** (one team, before the split): the art library, the section colour tokens, the panel and
  slab, the session card and day slot, the badge, the player card, the motion helpers (play once, hold to confirm,
  flight), and the layout modes. Phone and laptop use these and do not fork them; a change to a shared piece goes
  through one owner.
- **phone:** Home, the section screens and the Home button, rotation, touch (tap, swipe, press and hold), the docked
  purple button, the phone layouts of Prep, Skill tree, Roster and profiles.
- **laptop:** the 88 px bar, hover and keyboard motion, the laptop layouts of the same screens.

**Order.** Each slice works on its own under today's nav, so it can be reviewed and merged by itself:

1. Foundation and art library.
2. Prep card board.
3. Game day before tip-off.
4. Skill tree.
5. Roster and player profiles.
6. Home, the bar, the section screens, the Locker room and rotation everywhere. The nav comes last, right after pulling
   the other session's latest changes, because that session rebuilt the nav and headers most recently.

**Each slice is checked** with `npm test`, `npm run check:ui -- --shots`, and screenshots at 390×844 (phone upright),
844×390 (phone sideways), 820×1180 (tablet upright), 1280×800 and 1440×900, in dark, light and high contrast, with
reduced motion, and in Japanese and Hindi. The live parts that `check:ui` does not cover are walked by hand in
`npm run dev`.

## Left to the builder

- File and module names, how the screens split into modules, and where the new CSS lives (within the load order and
  the tests' rules).
- How a hold in progress, a card in flight and a swap survive `render()`.
- The exact breakpoint numbers, within the rule in Layout modes.
- How each behaviour is tested, and which existing components are reused or replaced.
- Performance tactics, within the budget in Motion.
- Whether the drawings live as JS modules or as SVG files, as long as they end up inline in the page (see Art).
