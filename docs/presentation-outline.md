# The 2026–27 presentation: a 7-minute talk in rubric order

Event: FBLA Computer Game & Simulation Programming, topic "Road to the Championship". Timing, room rules and the rating
sheet are in [fbla-alignment.md](fbla-alignment.md): 3 minutes set-up (silent), 7 minutes talk (a one-minute warning
comes at 6:00), 3 minutes Q&A, 110 points. Three presenters: **Presenter A** (the game and the topic), **Presenter B**
(rules and the player's experience), **Presenter C** (how it is built). Each speaks in every half of the talk, as the
guidelines require all members to take part.

Every claim below names the file, feature or measured number it rests on. If a number changes in the code, change it
here before rehearsing.

The demo's numbers do not move with the data. The judge demo plays on its own frozen copy,
`public/data/demo-kangs.json`: KingCo's data as of December 16, 2026. The Real Kangs data page (chapter 6) shows
today's, `public/data/kangs.json`, which the site refreshes daily, so its scores and tip-off times can differ from the
demo season's. Moving the demo to newer data is a re-pin that changes the numbers below: `tests/demoData.test.js` says
how.

## The table (set-up, 3 minutes, no talking to the judges)

At most three devices, no power, no projector, no external speakers, unreliable internet. Judges may not click links or
scan codes, so nothing in the talk depends on them opening anything.

| Device | What it shows | Set-up step |
| --- | --- | --- |
| Laptop 1 (faces the judges) | The game, production build served from the laptop, network off | Title screen open, sound on at full volume, Graphics on Medium (Low if the battery is under half). Press **Judge demo**: it loads the Junior Varsity season at the midpoint (5–2) under its own save key (`src/ui/demo.js`) and preloads everything the chapters show, the drill's 3D scene included. Open **Ready check** in the guide's foot and wait for "Ready" (assets loaded, works offline, graphics level, frames, battery); if it suggests a lower graphics level, press it. The guide's clock waits at 0:00 ("press to start") through set-up; click it as the talk starts (the first **Next** also starts it) |
| Laptop or tablet 2 (beside it) | The fallback: a second copy of the build with the demo loaded, or, if that fails, a folder of screenshots in talk order (from `npm run check:ui -- --shots` and the gym's contact sheets in `docs/sheets/`) | Opened to the first screenshot, screen brightness up |
| Phone (optional) | A timer for Presenter A, face down | Started when the talk starts |

Before the day: build with `npm run build`, serve `dist/` locally (`npx vite preview`), open the Judge demo once online
until the Ready check says "Ready", then turn Wi-Fi off, reload and walk all nine chapters (checked on December 22,
2026: no failed request and no console error offline). Charge every
device. Do not count on the service worker alone: `docs/verification.md` records that a server-off reload was not proven
in every browser.

## The talk (7:00)

The judge demo's guide is the talk: its nine chapters (`CHAPTERS` in `src/ui/demoPlan.js`, words `demo.ch` in
`src/i18n/locales/*.js`) are the segments below in the same order, each showing its slot ("Demo guide · 4/9 · 1:45").
Press **Next** as each segment starts; a chapter opens its screen and, where the segment needs it, its state (the close
fourth quarter, the finished game's result). Every press below was checked by driving the demo itself, start to finish,
at 1366x768 (the walk in `scripts/e2e/demoWalk.mjs` does the same presses in the same order).

The guide's clock (top right of the card) waits at 0:00 through the silent set-up and starts when it is clicked or at
the first **Next**. It turns amber with "1 min left" at 6:00 and red at 7:00, so the presenter driving sees the warning
too. In the live game the guide is compact (title, next action, Back, Next, clock) and stays clear of the score bug, the
timeout button and "Why that shot?"; **G** or its corner button switches between compact and full. If anything goes
wrong on stage, click the chapter's number in the guide to jump straight to it (the number keys switch cameras; they do
not change chapters), or **Restart demo** for the same season at chapter 1 (the clock keeps running). The keys still
work: **C** (the close fourth quarter), **D** (next decision), **K**, **F**, **J** (the final run), **H** (handbook),
**O** (Settings).

Locker room, Staff and Skip quarter are not shown in the talk. 1v1 is not in the timed talk either: it is one press
from the Q&A list in chapter 9, for questions.

**How to read this section.** Only the block quotes (lines starting with `>`) are said aloud; everything else is what to
do or where the claim comes from. Each segment gives its slot, its spoken word count and the speaking time at 140 words a
minute; "machine time" is how long the presses and waits themselves took in the walk (most of it is the last possession
at 1x, which plays while the presenter talks). Sentences marked "cut first" are dropped, in that order, if the talk runs
behind at the one-minute warning (6:00).

| Segment | Slot | Presenter | Spoken words | At 140 wpm | Machine time |
| --- | --- | --- | --- | --- | --- |
| 1 Opening | 0:00–0:20 (20 s) | A | 31 | 13 s | under 1 s |
| 2 Topic, with the drill | 0:20–1:10 (50 s) | A | 60 | 26 s | 6 s (one shot) |
| 3 Rules | 1:10–1:45 (35 s) | B | 48 | 21 s | under 1 s |
| 4 A close finish | 1:45–2:55 (70 s) | B (A drives) | 88 | 38 s | 22 s (last possession 17.5 s) |
| 5 Outcomes | 2:55–3:35 (40 s) | C | 54 | 23 s | under 1 s |
| 6a Tools: rationale, evaluation, improvements | 3:35–4:30 (55 s) | C | 103 | 44 s | under 1 s |
| 6b How the graphics were made | 4:30–5:00 (30 s) | C | 45 | 19 s | – |
| 6c Consistency and design | 5:00–5:15 (15 s) | C | 24 | 10 s | – |
| 7 Title screen and journey | 5:15–5:50 (35 s) | B | 62 | 27 s | under 1 s |
| 8 Accessibility | 5:50–6:30 (40 s) | B | 45 | 19 s | under 1 s |
| 9 Close | 6:30–7:00 (30 s) | A | 32 | 14 s | under 1 s |
| **Total** | **7:00** | | **592** | **4:14** | **about 25 s** |

Count again after any edit: the spoken words are the words on the `>` lines, segment by segment. One way, for the
whole talk: `sed -n '/^## The talk/,/^## If the demo/p' docs/presentation-outline.md | grep '^>' | sed 's/^>//' | wc -w`
(592 on December 22, 2026).

### 0:00–0:20 Opening (Presenter A)

Do: Home is on screen (chapter 1, "Road to the Championship"). Click the guide's clock as the first word is said.

> "KANGS: Road to the Championship puts you in charge of the Lake Washington Kangs for one season: recruit, practise,
> keep the team together, coach every game live, and win the title."

### 0:20–3:35 Concept & Design (30 points)

**Topic, 15 points (Presenter A, 0:20–1:10, the drill included).** The row asks that someone who does not know the
topic can name it from the game, so every topic word is on screen: the chapter stands on Tryouts with the topic's eight
parts as large plates beside it. Two are pressed; the other six are only pointed at.

Do: **Next** (chapter 2: Tryouts and the eight plates). Point at **Recruit** (this screen), **Develop**, **Resources** and
**Morale** as they are named. Press **Practices**: the three-point drill opens at once, with the line "Win this drill and
the practice session is unlocked". Take one shot, two at most (hold the trackpad or Space, let go at the gold mark;
about 6 s a shot). Press **Back to the topic** or **Esc**, whatever the shot did: nothing is trained and later chapters
do not change. Press **Unexpected challenge**: the coach's inbox opens with a rival school's recruiter courting a
starter. **Esc** closes it with nothing left pending. Point at **Strategic decisions** and **State championship** last.

> "Every part of the topic is a place in the game. Recruiting starts at tryouts, players develop on the skill tree,
> tokens are the resources, and every player has morale. Practice is earned: win this drill and the session unlocks.
> Unexpected challenges reach the coach's inbox, like a rival recruiter. Every game is strategic decisions, up to the
> state championship."

Sources: `TOPIC` in `src/ui/demoPlan.js`, `src/ui/demoTopic.js`; `src/drills.js` (skill drills unlock practice);
`events.js` `recruiter`; `ECON`, `UPGRADES`.

**Rules, 5 points (Presenter B, 1:10–1:45).** "Exceeds" asks that the rules are explained to the judges **and** exist in
the game. Say both.

Do: **Next** (chapter 3, the Roster); press **H** (or the guide's **Help · H**) for the handbook; **Esc**.

> "You pick five starters and 160 minutes. The game names anyone who can't play, and why. High-school rules: a
> 30-second shot clock, two free throws from the fifth team foul, five fouls out. The score bug shows the shot clock and
> the bonus; the handbook teaches the rest."

Sources: `RULES` in `src/engine.js`; score-bug strings `bug.shotTitle` and `bug.bonus` in the locales; `src/ui/lessons.js`.

**A close finish (Presenter A drives, Presenter B speaks, 1:45–2:55).** The guide shows one next action at a time; A
does exactly that, by its key or its button. Every number below is the engine's for this seeded season, the same every
run (`CLOSE_PIN` in `src/ui/fastsim.js`; `tests/demoPlan.test.js` plays the same script).

Do:
1. **Next**: chapter 4 lands in game 10 against Issaquah, Kangs 52, Issaquah 57, 3:30 left in the fourth, every timeout
   left. Point at the stakes line over the score bug: "Win and you're in the title run".
2. **D** (Run to the last two minutes): 54–59, 1:54 left.
3. **T** or **Timeout huddle** (Call a timeout): the huddle opens.
4. Tap the advice the guide names, **Switch to Pressure defense** (down late: the press).
5. **1** (Pick a message: **Calm the team**). The huddle closes; the guide now lists "What the timeout changed": their
   steal risk each possession 3.5% → 10%, team energy 81 → 85, +4 pp on every Kangs shot for 8 possessions.
6. **D** (Run to the last possession): tied 62–62.
7. **N** or **Next play** (Play the last possession): about 18 s at 1x. Mitchell Balser's catch-and-shoot three goes in:
   65–62.
8. Open **Why that shot?** (the guide names it): 33% chance, with the rows "Huddle lift · Your timeout +4.0 pp" and
   "Energy · Calm the team +4 energy" marked. Leave it open; the result waits for **Next**.

> "A real fourth quarter, the same every time: down five, and a win puts us in the title run. At a timeout
> the assistant reads the game: down late, press. The guide shows what that changed, in the engine's own
> numbers: their steal risk, our energy, and four points on our shots for eight possessions. 'Why that shot?' shows
> how skill, energy, morale, tactics and the huddle moved this shot's chance. Without the timeout this game also ends
> 65–62: a decision moves the odds, and the simulation decides."

Sources: `src/stakes.js`; `src/advice.js` (`lateDown`); `decisionFacts` and `whyMarks` in `src/ui/demoPlan.js`; the
drawer reads `play.impacts`; `E.PLAN_FX`, `E.HUDDLE`, `E.MODEL.boost`. The crowd gets louder late (laptop speakers only;
nothing depends on sound). Do not say the timeout won the game: the seeded game ends 65–62 with or without it.

**Outcomes and innovation, 5 + 5 points (Presenter C, 2:55–3:35).** "Exceeds" asks for several outcomes. The guide has
one button, its next action, at each step.

Do:
1. **Next** (chapter 5): the close game's result opens, 65–62, with the score margin and the shot chart. **Esc**.
2. The guide's **Play to the season's end**: the Season journal, "Champions: the season ends 15–3", report card B+,
   87/100.
3. The guide's **The banner in the gym**: the camera turns to the banners (Champions, 11–3 regular season, Swept
   Juanita).
4. Only if asked, or with time to spare: **A season without the title** shows the same team and preparation on seed 37,
   which loses the final; **Back to the demo's season** returns.

> "Every game ends with a shot chart and the margin after each possession. The last four games are win or go home: you
> can miss the cut, go out in any round, or win the title. The report card grades the coach out of 100, and a title
> hangs a banner in the gym."

Sources: `src/charts.js`; `engine.js seasonPlan`; `outcomeStep`, `otherSeason` in `src/ui/demoPlan.js`;
`src/ui/demoOutcome.js`; the report card in `src/ui/screens/season.js`; banners in `src/arena/gym.js`.

### 3:35–5:15 Implementation (20 points, Presenter C)

**Tools with rationale, evaluation and improvements (5 points, 3:35–4:30).** Say all three parts; the "Exceeds" cell pays
for the evaluation and the improvements, not only the list.

Do: **Next** (chapter 6, Real Kangs data and sources).

> "It's plain JavaScript, with Three.js for the 3D gym and Vite to build it. A browser game runs on any school laptop
> with nothing to install, even offline. The season engine is pure functions with seeded randomness, separate from the
> graphics, so the same save always gives the same game, and over a thousand automated tests run it without a screen.
> What worked: we could change the rules and prove old plays replay exactly. What didn't: realistic box scores cut our
> title rates, so we made practice pay through defense and rebounding instead. Next: a real screen-reader test and
> more than one season."

Sources: `npm test` (1,621 passing on December 22, 2026: say the number from the last run before the competition);
`tests/golden.test.js`; `docs/verification.md` Task 5b (C Team mix title rate 51 → 30 %); README "Season model" (one
season). Cut first: "even offline".

**How the graphics were made (5 points, 4:30–5:00).** "Exceeds" asks that the tools are explained. Stay on chapter 6.

> "The court, gym, ball and crowd are built in code. The players were modelled in Houdini Apprentice, and our Python
> script rigs them into glTF files. The furniture is Kenney's free kit. The movement is simulated at sixty frames a
> second, not animated by hand."

Sources: `scripts/build_players.py`, `assets-src/players/`, `src/playsim.js`, `docs/sources.md`. The 1,032-play
`motion:qa` check is Q&A 9.

**Consistency and design, 5 + 5 points (5:00–5:15).** Stay on chapter 6.

> "One set of colour tokens from the Kangs purple, with a light mode. All seventeen sounds are synthesized, and the
> crowd follows the game."

Sources: `src/theme.css`, `src/audio.js`.

### 5:15–6:30 User Experience (20 points, Presenter B)

**Title screen and the journey (5:15–5:50).** "Exceeds" asks that a user can play without instructions, and that the
journey, the rationale and the accessibility are presented.

Do: **Next** (chapter 7, Home). The season finished in chapter 5, so Home shows where a season ends: This Week says "See
how your season ended", Season "15–3 · Season over", and its one purple button is **Open the season journal**. Point at
the four tabs, then at that button. Do not press it.

> "The title screen asks one question: have you coached a KANGS season before? A new coach gets lessons that close when
> you do the real thing. Every week is the same path: prepare, play, postgame. Home shows only the next step; with the
> season over, that is its journal. Each screen has one purple button, and every cost shows before you choose."

Sources: `en.js` `landing.ask`; `src/ui/lessons.js`; [fbla-alignment.md](fbla-alignment.md) "Design rationale".

**Accessibility (5:50–6:30).**

Do: **Next** (chapter 8, Overview: the gym, and the next step "See how your season ended"); press **High contrast** in
the guide, then again to turn it off (and **Larger text** on and off if time allows); **O** opens Settings, **Esc**
closes it.

> "Settings has colour-vision correction, high contrast, text up to 180 percent, reduced motion, a timing assist,
> rebindable keys and seven languages. Every play is also written out as text. A script checks every page for contrast
> and overflow, on phone and laptop, in both themes."

Sources: `docs/accessibility.md`, `src/a11y.js`, `src/settings.js`, `npm run check:ui`. Cut first if behind: the last
sentence. The player's own settings come back exactly when the demo is left.

### 6:30–7:00 Close (Presenter A)

Do: **Next** (chapter 9, the Season journal with the report card). Nothing here leaves the demo: the season stays on
screen for questions, and the guide's Q&A list waits under the words.

> "How does strategic decision-making win a championship? In KANGS every decision shows its cost first, and every result
> has a reason you can open. Thank you; we'd be glad to take questions."

## If the demo cannot run

Decide in set-up, silently: if Laptop 1 will not start the game in the first minute, switch to Laptop 2.

- **Laptop 1 fails, Laptop 2 runs:** use Laptop 2 for the same script. Say nothing about it unless asked.
- **Neither runs the game:** use Laptop 2's screenshots in talk order and say once: "The game runs offline on this
  laptop; today we'll walk you through it from screenshots." Then give the same talk. Every "Exceeds" line above is said
  aloud, so the rubric rows that pay for speech lose nothing; only the live close finish is described instead of shown.
- **No sound:** say "The crowd gets louder in close late games; on this laptop it's quiet, so watch the score bug's
  stakes line instead." Do not bring speakers: they are not allowed in the preliminary round.
- **Slow frames on battery:** Settings, Graphics, Low. Auto steps down on its own as well (`src/graphics.js`).
- **A wrong click in the close finish:** do what the guide's next action says; it always names the one next step.
  **C** lands the same moment again.
- **A wrong click on stage:** click the segment's chapter number in the guide (not the number key: those switch
  cameras); if the season itself went astray, click **Restart demo** (same season, chapter 1, the clock keeps running),
  then the chapter number.

## Protocol checklist (10 points)

- At most three devices on the table; no projector, no power cable, no speakers in the preliminary round.
- No words to the judges during set-up.
- Every screen on topic; no links or QR codes offered to judges to click or scan.
- Everything taken back afterwards, including any paper.
- No food or animals. Dress code met; arrive early (5 points each).

## Q&A bank (3 minutes)

Who answers: Presenter C for the engine and tools, Presenter B for rules and the player's experience, Presenter A for the
topic and the data. Answer in one or two sentences, then stop.

The guide's **Q&A** list in chapter 9 opens four things in one press each, and **Back to Q&A** (or **Esc**) returns:
**1v1** (the one-on-one drill against a live defender; shown only here, never in the timed talk), **Box score** (the
close game's), **Skill tree** and **Gear**. They were preloaded in set-up, so nothing loads over the network.

1. **How does the game decide whether a shot goes in?** Each shot has a chance built from the shooter's skill, energy,
   morale, team chemistry, the type of shot, the space, the tactics and the home court, with diminishing returns for a
   team already near the top (`engine.js shotChance`, `TUNING.formCurve`). "Why that shot?" and the model page show each
   part, and a test checks that the written-out model (`E.modelChance`) gives the same chance as the simulation
   (`tests/economy.test.js`).

2. **Is it just random?** It is random but seeded: the same save and the same decisions give the same game every time,
   and the viewing speed or the demo's fast forward never changes a result (`tests/basketball.test.js` "viewing speed
   cannot consume random numbers or change a saved outcome", `tests/demoFast.test.js`).
   That is also how we prove a change did not break old plays (`tests/golden.test.js`, `npm run trace`).

3. **Are the statistics realistic?** Each level is held to bands for a high-school game: field goals 38–47 %, threes
   29–35 %, free throws 60–72 %, 10–16 turnovers, 12–19 fouls, 48–66 points, per team per game. `tests/rules.test.js`
   plays 1,200 seeded games per level and situation and fails if either team leaves a band. A team that practised all
   season shoots about 45 % from the field and 33 % from three (`docs/verification.md`, Task 5b).

4. **Which basketball rules did you use?** High-school rules, all in one table (`RULES` in `src/engine.js`): Washington's 30-second shot
   clock (WIAA, since 2020–21) and two free throws from the fifth team foul of a quarter with no one-and-one (the NFHS
   change); the 8-minute quarters, 4-minute overtimes and five fouls to foul out are the standard NFHS figures, which our
   research did not re-check against the rulebook. A player in foul trouble plays half his minutes and defends carefully. Three timeouts
   a game is our choice for the game (`TIMEOUTS`), not the NFHS count.

5. **Does practice actually change anything?** Yes, and we measured it: over 200 seeded seasons per level, the same team
   after a season of practice wins 11.0 (C Team), 15.9 (JV) and 17.7 (Varsity) percentage points more of the same games
   than it would before it practised (`tests/realismSeason.test.js`). It pays the way good high-school teams win: defense, taking care of the ball and
   rebounding (`engine.js workPP`).

6. **How hard is it to win the title?** With sensible practice a computer coach wins about 30 % of C Team seasons, 22 %
   of JV and 12 % of Varsity; one that also scouts every opponent wins 52 / 42 / 28 %; one that never practises almost
   never wins (`node scripts/balance.mjs 600`, table in `docs/verification.md`). Those are bots, not people: they show the
   levels are ordered and reachable.

7. **What is real and what is made up?** The 2026–27 KingCo schedules and the latest published rosters are real
   (`scripts/refresh-data.py` reads KingCo's public pages). Skills, grades, injuries, morale and every statistic are
   simulated, because no per-player stats are published, and the Real Kangs data page labels which is which. No private
   student records are used.

   TEAM DECISION (not to be said): the rosters use real players' names from the published rosters, and the demo shows
   them (for example Mitchell Balser in the close finish). Decide before the competition whether to keep the real names;
   nothing has been changed.

8. **Why JavaScript and Three.js instead of Unity?** It runs in any browser with nothing to install, and offline, which
   suits a judging table with no power or reliable internet. Keeping the engine in plain JavaScript lets us test it in
   Node without a screen. The furniture pack we used also imports into Unity, but we load its glTF files directly
   (README "3D assets / Unity").

9. **How did you make the players and their movement?** Modelled in Houdini Apprentice, rigged and baked into glTF by our
   own script (`scripts/build_players.py`). Movement is simulated: the team's intentions (`src/choreo.js`), bodies with
   top speed, acceleration and no overlaps (`src/playsim.js`) and the ball's physics (`src/ballsim.js`), checked by
   `npm run motion:qa` over 1,032 seeded plays.

10. **How do you know it works?** Automated tests run whole seasons, rules, saves and all seven languages (`npm test`:
    say the count from the last run; 1,621 passing on December 22, 2026). The judge demo itself is walked end to end
    in Chrome, all nine chapters in the talk's order (`npm run e2e:screens -- "--only=demo"`). `npm run check:ui` opens every page in Chrome,
    dark and light, laptop and phone, and fails on script errors, low contrast or overflow.

11. **What did you do for accessibility, and what haven't you checked?** Colour-vision correction, high contrast, text
    size, reduced motion, slower playback, timing assist, rebindable keys, seven languages, every play written as text
    (`docs/accessibility.md`). Not yet done: a test with a real screen reader, a formal WCAG audit, and a native
    speaker's review of the translations. We say that in the README.

12. **How does the assistant coach know what to suggest?** He reads the game as it has been shown: the score and clock
    late, fouls and the bonus, a scoring run, tired legs, and the quarter's shooting, at most three suggestions, the most
    urgent first (`src/advice.js`). He never sees a possession before you do, because the timeout opens only after the
    whistle.

13. **What would you improve next?** More than one season (there is no multi-year progression), a playoff bracket that
    follows the real WIAA format instead of our simulated one, a full screen-reader test, and native-speaker review. One
    known balance gap: a plan made only of one-on-one sessions wins about half as often as whole-team practice
    (`docs/verification.md`, balance pass).

14. **Did you use outside code, assets or AI?** Outside code and assets: Three.js and Vite (MIT), Kenney's CC0
    furniture, the Barlow and Yellowtail fonts, and design ideas from the EcoQuest project, rewritten for this game
    (`docs/sources.md`). AI: we used two coding assistants, OpenAI Codex and Anthropic's Claude (through Claude Code), and
    they wrote much of the code. The git history shows it: on `main` (December 21, 2026), 513 of 895 commits are authored
    by Claude and 822 carry a Claude co-author line; 382 are from the team's own accounts (most of those carry the
    co-author line too). The team decided what the game is and its rules,
    supplied the real data and the logos, made the calls when a change had a cost (for example that box scores stay
    realistic and practice pays through defense: "the owner ruled", `docs/verification.md` Task 5b), and checked the
    results by playing and by the tests.

    Note for the team, not to be said: the in-game credits and `docs/sources.md` name only OpenAI Codex today. Until they
    are corrected (see "Open points"), do not say that the credits disclose Claude.

    TEAM DECISION (not to be said): the wording of this AI-help answer, and of the credits, is the team's to decide. The
    numbers above were corrected from git on December 22, 2026; nothing else in this answer or in the credits was
    changed. The judge-demo branch (`feat/judge-demo-2`) adds 44 commits (December 22, 2026), all from the team's account with a
    Claude co-author line; count again once it is merged (`git log --format=%an | sort | uniq -c`).

15. **Does home court matter?** A little, like real games: the home side gets +1.0 percentage point on each shot, +1.5
    against Juanita or in an elimination game, and a neutral floor gives neither side anything (`HOME_COURT`,
    `engine.js venueSide`). It appears as its own line in "Why that shot?".

## Open points for the team

- **Before the competition, update the in-game credits and `docs/sources.md`.** The credits text in
  `src/i18n/locales/*.js` (all seven) and `docs/sources.md` name only OpenAI Codex as AI coding assistance, but the git
  history shows Anthropic's Claude (through Claude Code) wrote much of the code. Name both, then Q&A answer 14 can say
  the credits disclose them.
- **TEAM DECISION: the AI-help disclosure wording** (Q&A 14 and the credits) and **whether to keep real players'
  names** (Q&A 7). Both are left as they are.
- Rehearse the talk with a timer at least three times; the slots and word counts above are targets, and the machine
  times are measured, but the spoken times are not.
- Check Washington's state FBLA guidelines for any change from the national ones.
