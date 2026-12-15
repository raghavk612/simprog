# The 2026–27 presentation: a 7-minute talk in rubric order

Event: FBLA Computer Game & Simulation Programming, topic "Road to the Championship". Timing, room rules and the rating
sheet are in [fbla-alignment.md](fbla-alignment.md): 3 minutes set-up (silent), 7 minutes talk (a one-minute warning
comes at 6:00), 3 minutes Q&A, 110 points. Three presenters: **Presenter A** (the game and the topic), **Presenter B**
(rules and the player's experience), **Presenter C** (how it is built). Each speaks in every half of the talk, as the
guidelines require all members to take part.

Every claim below names the file, feature or measured number it rests on. If a number changes in the code, change it
here before rehearsing.

## The table (set-up, 3 minutes, no talking to the judges)

At most three devices, no power, no projector, no external speakers, unreliable internet. Judges may not click links or
scan codes, so nothing in the talk depends on them opening anything.

| Device | What it shows | Set-up step |
| --- | --- | --- |
| Laptop 1 (faces the judges) | The game, production build served from the laptop, network off | Title screen open, sound on at full volume, Graphics on Medium (Low if the battery is under half). Press **Judge demo**: it loads the Junior Varsity season at the midpoint under its own save key (`src/ui/demo.js`). The guide's clock waits at 0:00 ("press to start") through set-up; click it as the talk starts (the first **Next** also starts it) |
| Laptop or tablet 2 (beside it) | The fallback: a second copy of the build with the demo loaded, or, if that fails, a folder of screenshots in talk order (from `npm run check:ui -- --shots` and the gym's contact sheets in `docs/sheets/`) | Opened to the first screenshot, screen brightness up |
| Phone (optional) | A timer for Presenter A, face down | Started when the talk starts |

Before the day: build with `npm run build`, serve `dist/` locally and play one game through with Wi-Fi off. Charge every
device. Do not count on the service worker alone: `docs/verification.md` records that a server-off reload was not proven
in every browser.

## The talk (7:00)

The judge demo's guide is the talk: its nine chapters (`CHAPTERS` in `src/ui/demoPlan.js`, words `demo.ch` in
`src/i18n/locales/*.js`) are the segments below in the same order, each showing its slot ("Demo guide · 4/9 · 1:50").
Press **Next** as each segment starts; a chapter opens its screen and, where the segment needs it, its state (the close
fourth quarter, the finished game's result). The demo itself is about three and a half minutes of the seven; the rest
is for the rows a demo cannot show: tools and their evaluation, how the graphics were made, the user journey and
accessibility.

The guide's clock (top right of the card) waits at 0:00 through the silent set-up and starts when it is clicked or at
the first **Next**. It turns amber with "1 min left" at 6:00 and red at 7:00, so the presenter driving sees the warning
too. If anything goes wrong on stage, click the chapter's number in the guide to jump straight to it (the number keys
switch cameras; they do not change chapters), or **Restart demo** for the same season at chapter 1 (the clock keeps running). The keys still work: **C**,
**D**, **J**, **O**, **H**.

**How to read this section.** Only the block quotes (lines starting with `>`) are said aloud; everything else is what to
do or where the claim comes from. Each segment gives its slot, its spoken word count and the speaking time at 140 words a
minute; the gap between the two is for the demo actions and the hand-off. Sentences marked "cut first" are dropped,
in that order, if the talk runs behind at the one-minute warning (6:00).

| Segment | Slot | Presenter | Spoken words | At 140 wpm | Left for actions |
| --- | --- | --- | --- | --- | --- |
| Opening | 0:00–0:20 (20 s) | A | 31 | 13 s | 7 s |
| Topic | 0:20–1:10 (50 s) | A | 72 | 31 s | 19 s |
| Rules | 1:10–1:50 (40 s) | B | 62 | 27 s | 13 s |
| A close finish | 1:50–2:50 (60 s) | B (A drives) | 63 | 27 s | 33 s |
| Outcomes and innovation | 2:50–3:30 (40 s) | C | 52 | 22 s | 18 s |
| Tools: rationale, evaluation, improvements | 3:30–4:30 (60 s) | C | 103 | 44 s | 16 s |
| How the graphics were made | 4:30–5:00 (30 s) | C | 45 | 19 s | 11 s |
| Consistency and design | 5:00–5:15 (15 s) | C | 24 | 10 s | 5 s |
| Title screen and journey | 5:15–5:50 (35 s) | B | 55 | 24 s | 11 s |
| Accessibility | 5:50–6:30 (40 s) | B | 45 | 19 s | 21 s |
| Close | 6:30–7:00 (30 s) | A | 32 | 14 s | 16 s |
| **Total** | **7:00** | | **584** | **4:10** | **2:50** |

Count again after any edit: the spoken words are the words on the `>` lines, segment by segment. One way, for the
whole talk: `sed -n '/^## The talk/,/^## If the demo/p' docs/presentation-outline.md | grep '^>' | sed 's/^>//' | wc -w`.

### 0:00–0:20 Opening (Presenter A)

Do: Home is on screen (chapter 1, "Road to the Championship").

> "KANGS: Road to the Championship puts you in charge of the Lake Washington Kangs for one season: recruit, practise,
> keep the team together, coach every game live, and win the title."

### 0:20–3:30 Concept & Design (30 points)

**Topic, 15 points (Presenter A, 0:20–1:10).** The row asks that someone who does not know the topic can name it from the
game, so every topic word is pointed at on screen.

Do: **Next** (chapter 2 opens Tryouts with the topic's eight parts as links). Point at the links as each is named;
tap **Morale**, then **Practices**, then **An unexpected challenge** (the coach's inbox opens; **Esc** closes it).

> "The schedule and rosters are the real KingCo ones; skills, grades and results are simulated. Recruiting: scouting a
> prospect costs 60 tokens and shows his ceiling. Every player has morale, energy and a GPA, and a player under 2.0,
> injured or worn out can't play. Practice: three slots a week, each unlocked by winning a drill. Tokens are the
> resources. Unexpected challenges arrive in the coach's inbox about one game in three."

Sources: `public/data/kangs.json`, `scripts/refresh-data.py`; `SCOUT_COST`, `E.prospectTraits`; `engine.js eligible`;
`PREP_SLOTS`, `ECON`, `UPGRADES`; `src/events.js`.

**Rules, 5 points (Presenter B, 1:10–1:50).** "Exceeds" asks that the rules are explained to the judges **and** exist in
the game. Say both.

Do: **Next** (chapter 3, the Roster); then press **H** for the handbook.

> "You pick five starters and 160 minutes. The game names anyone who can't play, and why. Games follow high-school
> rules: a 30-second shot clock, two free throws from the fifth team foul in a quarter, and five fouls is a foul-out.
> The score bug shows the shot clock and the bonus, and the assistant coach teaches the rest in nine short lessons."

Sources: `RULES` in `src/engine.js`; score-bug strings `bug.shotTitle` and `bug.bonus` in the locales; `src/ui/lessons.js`.

**A close finish (Presenter A drives, Presenter B speaks, 1:50–2:50).**

Do: **Next** (chapter 4 lands in the close fourth quarter; **C** does the same), then **D** (to the last two minutes); point at the score bug's stakes line; call a
timeout; tap one piece of advice; sim to the last possession and watch it; open "Why that shot?" on that play.

> "Every game night has stakes: a rivalry, Senior Night, win or go home. The crowd gets louder late in a close game.
> At a timeout the assistant reads the game: down six late, press; a player with four fouls, one more is a foul-out. One tap applies
> it. And 'Why that shot?' shows how skill, energy, morale and tactics moved this shot's chance."

Sources: `src/stakes.js`; `src/crowdTension.js`; `src/advice.js` (`lateDown`, `troubleOut`); the drawer reads
`play.impacts`. Laptop speakers only.

**Outcomes and innovation, 5 + 5 points (Presenter C, 2:50–3:30).** "Exceeds" asks for several outcomes.

Do: **Next** (chapter 5 finishes the close game if it is still going and opens its result: shot chart, margin graph);
**Esc** closes it and the demo lands on the bracket (the demo coach has already met the press); press **J**, or click
**Play to the season's end** for the report card and the banner.

> "After every game, a shot chart and the margin after each possession. The last four games are win or go home: you
> can miss the cut, go out in any round, or win the title. The athletic director sets three season goals, and the
> report card grades the coach out of 100."

Sources: `src/charts.js`; `engine.js seasonPlan` and the bracket on the Season page; `src/goals.js`; the report card.
Banners in the gym (`src/banners.js`) are shown only if asked: they hang after a finished season.

### 3:30–5:15 Implementation (20 points, Presenter C)

**Tools with rationale, evaluation and improvements (5 points, 3:30–4:30).** Say all three parts; the "Exceeds" cell pays
for the evaluation and the improvements, not only the list.

Do: **Next** (chapter 6, Real Kangs data and sources).

> "It's plain JavaScript, with Three.js for the 3D gym and Vite to build it. A browser game runs on any school laptop
> with nothing to install, even offline. The season engine is pure functions with seeded randomness, separate from the
> graphics, so the same save always gives the same game, and over a thousand automated tests run it without a screen.
> What worked: we could change the rules and prove old plays replay exactly. What didn't: realistic box scores cut our
> title rates, so we made practice pay through defense and rebounding instead. Next: a real screen-reader test and
> more than one season."

Sources: `npm test` (1,155 passing on December 8, 2026: say the number from the last run before the competition);
`tests/golden.test.js`; `docs/verification.md` Task 5b (C Team mix title rate 51 → 30 %); README "Season model" (one
season). Cut first: "even offline".

**How the graphics were made (5 points, 4:30–5:00).** "Exceeds" asks that the tools are explained.

> "The court, gym, ball and crowd are built in code. The players were modelled in Houdini Apprentice, and our Python
> script rigs them into glTF files. The furniture is Kenney's free kit. The movement is simulated at sixty frames a
> second, not animated by hand."

Sources: `scripts/build_players.py`, `assets-src/players/`, `src/playsim.js`, `docs/sources.md`. The 1,032-play
`motion:qa` check is Q&A 9.

**Consistency and design, 5 + 5 points (5:00–5:15).**

> "One set of colour tokens from the Kangs purple, with a light mode. All seventeen sounds are synthesized, and the
> crowd follows the game."

Sources: `src/theme.css`, `src/audio.js`.

### 5:15–6:30 User Experience (20 points, Presenter B)

**Title screen and the journey (5:15–5:50).** "Exceeds" asks that a user can play without instructions, and that the
journey, the rationale and the accessibility are presented.

Do: **Next** (chapter 7, Home); point at the next-step button and the four tabs.

> "The title screen asks one question: have you coached a KANGS season before? A new coach gets lessons that close when
> you do the real thing. Every week is the same path: prepare, play, postgame. Home shows only the next step, each
> screen has one purple button, and every cost is shown before you choose."

Sources: `en.js` `landing.ask`; `src/ui/lessons.js`; [fbla-alignment.md](fbla-alignment.md) "Design rationale".

**Accessibility (5:50–6:30).**

Do: **Next** (chapter 8); press **High contrast** on and off in the guide (and **Larger text** if time allows);
**O** opens Settings.

> "Settings has colour-vision correction, high contrast, text up to 180 percent, reduced motion, a timing assist,
> rebindable keys and seven languages. Every play is also written out as text. A script checks every page for contrast
> and overflow, on phone and laptop, in both themes."

Sources: `docs/accessibility.md`, `src/a11y.js`, `src/settings.js`, `npm run check:ui`. Cut first if behind: the last
sentence.

### 6:30–7:00 Close (Presenter A)

Do: **Next** (chapter 9, the Season journal).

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

8. **Why JavaScript and Three.js instead of Unity?** It runs in any browser with nothing to install, and offline, which
   suits a judging table with no power or reliable internet. Keeping the engine in plain JavaScript lets us test it in
   Node without a screen. The furniture pack we used also imports into Unity, but we load its glTF files directly
   (README "3D assets / Unity").

9. **How did you make the players and their movement?** Modelled in Houdini Apprentice, rigged and baked into glTF by our
   own script (`scripts/build_players.py`). Movement is simulated: the team's intentions (`src/choreo.js`), bodies with
   top speed, acceleration and no overlaps (`src/playsim.js`) and the ball's physics (`src/ballsim.js`), checked by
   `npm run motion:qa` over 1,032 seeded plays.

10. **How do you know it works?** Automated tests run whole seasons, rules, saves and all seven languages (`npm test`:
    say the count from the last run; 1,155 passing on December 8, 2026). `npm run check:ui` opens every page in Chrome,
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
    they wrote much of the code. The git history shows it: 459 commits are authored by Claude and most of the others carry
    a Claude co-author line; 236 are from the team's own accounts. The team decided what the game is and its rules,
    supplied the real data and the logos, made the calls when a change had a cost (for example that box scores stay
    realistic and practice pays through defense: "the owner ruled", `docs/verification.md` Task 5b), and checked the
    results by playing and by the tests.

    Note for the team, not to be said: the in-game credits and `docs/sources.md` name only OpenAI Codex today. Until they
    are corrected (see "Open points"), do not say that the credits disclose Claude.

15. **Does home court matter?** A little, like real games: the home side gets +1.0 percentage point on each shot, +1.5
    against Juanita or in an elimination game, and a neutral floor gives neither side anything (`HOME_COURT`,
    `engine.js venueSide`). It appears as its own line in "Why that shot?".

## Open points for the team

- **Before the competition, update the in-game credits and `docs/sources.md`.** The credits text in
  `src/i18n/locales/*.js` (all seven) and `docs/sources.md` name only OpenAI Codex as AI coding assistance, but the git
  history shows Anthropic's Claude (through Claude Code) wrote much of the code. Name both, then Q&A answer 14 can say
  the credits disclose them.
- Rehearse the talk with a timer at least three times; the slots and word counts above are targets, not measured talk
  times.
- Check Washington's state FBLA guidelines for any change from the national ones.
