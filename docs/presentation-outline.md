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
| Laptop 1 (faces the judges) | The game, production build served from the laptop, network off | Title screen open, sound on at full volume, Graphics on Medium (Low if the battery is under half). Press **Judge demo**: it loads the Junior Varsity season at the midpoint under its own save key (`src/ui/demo.js`) |
| Laptop or tablet 2 (beside it) | The fallback: a second copy of the build with the demo loaded, or, if that fails, a folder of screenshots in talk order (from `npm run check:ui -- --shots` and the gym's contact sheets in `docs/sheets/`) | Opened to the first screenshot, screen brightness up |
| Phone (optional) | A timer for Presenter A, face down | Started when the talk starts |

Before the day: build with `npm run build`, serve `dist/` locally and play one game through with Wi-Fi off. Charge every
device. Do not count on the service worker alone: `docs/verification.md` records that a server-off reload was not proven
in every browser.

## The talk (7:00)

The judge demo's guide (`demo.steps` in `src/i18n/locales/*.js`, nine steps with cues from 0:00 to 3:25 in `DEMO_TIMES`, `src/ui/demo.js`) is the
spine of the first half. Its own clock is about three and a half minutes, so the demo fits inside the talk and leaves
about three minutes for the rows a demo cannot show: tools and their evaluation, how the graphics were made, the user
journey and accessibility. The guide can be hidden (Hide) while a presenter talks over another screen.

### 0:00–0:20 Opening (Presenter A)

On screen: Home, demo step 1.

> "KANGS: Road to the Championship puts you in charge of the Lake Washington Kangs for one season. You recruit, practise,
> keep the team eligible and together, handle what goes wrong, and coach every game live, all to win the title. We'll
> show it in the order you score it: concept, implementation, experience."

### 0:20–3:30 Concept & Design (30 points)

**Topic, 15 points (Presenter A, 0:20–1:10).** The row asks that someone who does not know the topic can name it from the
game, so every topic word is pointed at on screen.

- Demo step 1, Home: "Real KingCo schedule and rosters, simulated skills, grades and results" (`public/data/kangs.json`,
  `scripts/refresh-data.py`; README "Real data versus simulation").
- Shop, Tryouts: "Recruiting: a prospect costs tokens, and scouting him first (60 tokens, `SCOUT_COST`) shows his
  ceiling and work ethic" (`E.prospectTraits`).
- Team: "Morale, energy, chemistry and GPA for every player; a player under a 2.0 GPA, injured or worn out cannot play"
  (`engine.js eligible`).
- Prep, demo step 3: "Practice: three slots a week (`PREP_SLOTS`), and a session is unlocked by winning a drill. Resources:
  tokens, earned per game and spent on staff, upgrades and scouting (`ECON`, `UPGRADES`)."
- Say, without showing: "Unexpected challenges arrive in the coach's inbox about one game in three: a transfer, a feud,
  finals week, flu. Each choice shows its effect before you pick it" (`src/events.js`).

**Rules, 5 points (Presenter B, 1:10–1:50).** "Exceeds" asks that the rules are explained to the judges **and** exist in
the game. Say both.

- Demo step 2, the rotation: "Five starters and 160 minutes, because a game is four 8-minute quarters. The game names
  anyone who can't play and why, and won't tip off until it's fixed."
- Say aloud: "The games follow Washington high-school rules: a 30-second shot clock, two free throws from the fifth team
  foul in a quarter with no one-and-one, team fouls reset each quarter, and five personal fouls is a foul-out. They are
  one table in the engine (`RULES` in `src/engine.js`), and the score bug shows the shot clock and BONUS."
- Point at: Help (H), the handbook. "The assistant coach teaches the rest in nine short lessons while you play"
  (`src/ui/lessons.js`).

**Strategy and a close finish (Presenter A drives, Presenter B speaks, 1:50–2:50).** Demo steps 4–5. Press **C** for the
close fourth quarter, then **D** to the last two minutes.

- Point at the score bug's line: "Every game night has stakes: opener, rivalry with Juanita, Senior Night, win and you're
  in, win or go home" (`src/stakes.js`). "The crowd gets louder in a close game late, after a run, and on a big night;
  turn the volume up" (`src/crowdTension.js`; laptop speakers only).
- Call a timeout: "The assistant reads the game: down three to twelve in the last two minutes he suggests a press; a
  player with four fouls, one more is a foul-out; the other team in the bonus, stop reaching. One tap applies it, and it never reads a
  play we haven't seen yet" (`src/advice.js`).
- Sim to the last possession, set system and tempo, watch it decide the game.

**Outcomes and innovation, 5 + 5 points (Presenter C, 2:50–3:30).** "Exceeds" asks for several outcomes.

- Demo step 9, **J**: "The last four games are win-or-go-home. You can miss the cut, go out in any of four rounds, or win
  the title" (`engine.js seasonPlan`, the bracket on the Season page).
- Season page: "The athletic director sets three season goals and pays 40 tokens for each one met at every break"
  (`src/goals.js`, `GOAL_TOKENS`). "The report card grades the coach out of 100 and shows its working."
- After a game, the result: "A shot chart and the score margin after every possession, and at halftime a report"
  (`src/charts.js`). "Titles, a winning record and a sweep of Juanita hang as banners in the gym" (`src/banners.js`).
- Innovation, one sentence: "Open 'Why that shot?' on any play: it lists how skill, energy, morale, chemistry, the shot,
  the space, the tactics and the home court moved that shot's chance, so a loss always has a reason."

### 3:30–5:15 Implementation (20 points, Presenter C)

On screen: demo step 8 (Sources) while talking about tools, then the live gym.

**Tools with rationale, evaluation and improvements (5 points, 3:30–4:30).** Say all three parts; the "Exceeds" cell pays
for the evaluation and the improvements, not only the list.

> "It's plain JavaScript with Three.js for the 3D gym and Vite to build it. We chose the browser so it runs on any school
> laptop with nothing to install and keeps running offline. We kept the season engine as pure functions with seeded
> randomness, separate from the graphics, so the same save always gives the same result and over a thousand automated
> tests run it without a screen (`npm test`). The basketball is checked against real high-school box scores: over 1,200
> seeded games per level, both teams stay inside bands like 38 to 47 percent from the field and 10 to 16 turnovers
> (`tests/rules.test.js`).
>
> What worked: because the engine is pure, we could change the rules and prove old plays still replay exactly. What
> didn't: when we made box scores realistic, title rates dropped, for example from 51 to 30 percent on C Team with
> ordinary practice, so we had to make practice pay through defense, ball security and rebounding instead
> (`docs/verification.md`, Task 5b). What we'd do next: test with a real screen reader, have native speakers check the six
> translations, and add more than one season."

"Over a thousand tests" rests on `npm test`: 1,155 passing on December 8, 2026. Say the number from the last run
before the competition.

**How the graphics were made (5 points, 4:30–5:00).** "Exceeds" asks that the tools are explained.

> "The court, gym, ball, crowd and jerseys are built in code with Three.js. The players were modelled in Houdini
> Apprentice, and our own Python script rigs them and bakes their detail maps into glTF files: three body types, seven
> skin tones, six hair styles. Furniture is Kenney's free CC0 kit. The movement is simulated, not animated by hand: every
> play is worked out at 60 frames a second with top speed, acceleration and no two bodies overlapping, and a check runs
> 1,032 seeded plays against human limits."

Files: `scripts/build_players.py`, `assets-src/players/`, `src/playsim.js`, `npm run motion:qa`, `docs/sources.md`.

**Consistency and design, 5 + 5 points (5:00–5:15).**

> "One set of colour tokens from the Kangs logo purple, graphite and scoreboard amber, with a designed light mode. Every
> sound is synthesized, seventeen of them, and the crowd's level follows the game."

Files: `src/theme.css`, `src/audio.js`.

### 5:15–6:30 User Experience (20 points, Presenter B)

**Title screen and the journey (5:15–5:50).** "Exceeds" asks that a user can play without instructions, and that the
journey, the rationale and the accessibility are presented.

> "The title screen asks one question: have you coached a KANGS season before? A new coach gets lessons, and nothing is
> locked while one is up: each step closes when you do the real thing. After that, every week is the same path: prepare,
> play, postgame. Home shows only the next step, and four tabs are there for looking things up. We kept one purple
> button per screen, the way forward, and every cost is shown before you choose."

Point at: Home's next-step button, the four tabs. Rationale: [fbla-alignment.md](fbla-alignment.md) "Design rationale".

**Accessibility (5:50–6:30).** Demo step 7: open Settings (O), switch high contrast on and off.

> "Settings has colour-vision correction for three types of colour blindness, high contrast, text from 70 to 180
> percent, reduced motion, slower playback, a timing assist for the drills, twelve keys you can rebind, and seven
> languages. Every play is also written out as text for screen readers. We check every page for contrast and overflow,
> on a phone and a laptop, in both themes."

Files: `docs/accessibility.md`, `src/a11y.js`, `src/settings.js`, `npm run check:ui`.

### 6:30–7:00 Close (Presenter A)

The one-minute warning has come at 6:00; if the talk is behind, cut the accessibility list to three items, never the close.

> "So how does strategic decision-making win a championship? In KANGS every decision has a cost you see first, and every
> result has a reason you can open. Thank you. We'd be glad to take questions."

## If the demo cannot run

Decide in set-up, silently: if Laptop 1 will not start the game in the first minute, switch to Laptop 2.

- **Laptop 1 fails, Laptop 2 runs:** use Laptop 2 for the same script. Say nothing about it unless asked.
- **Neither runs the game:** use Laptop 2's screenshots in talk order and say once: "The game runs offline on this
  laptop; today we'll walk you through it from screenshots." Then give the same talk. Every "Exceeds" line above is said
  aloud, so the rubric rows that pay for speech lose nothing; only the live close finish is described instead of shown.
- **No sound:** say "The crowd gets louder in close late games; on this laptop it's quiet, so watch the score bug's
  stakes line instead." Do not bring speakers: they are not allowed in the preliminary round.
- **Slow frames on battery:** Settings, Graphics, Low. Auto steps down on its own as well (`src/graphics.js`).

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

4. **Which basketball rules did you use?** Washington's: 8-minute quarters, 4-minute overtimes, a 30-second shot clock,
   two free throws from the fifth team foul of a quarter (no one-and-one since the NFHS change), and five fouls to foul
   out (`RULES` in `src/engine.js`). A player in foul trouble plays half his minutes and defends carefully. Three timeouts
   a game is our choice for the game (`TIMEOUTS`), not the NFHS count.

5. **Does practice actually change anything?** Yes, and we measured it: over 200 seeded seasons per level, a team that
   practises wins 11.0 (C Team), 15.9 (JV) and 17.7 (Varsity) percentage points more of its games than one that does not
   (`tests/realismSeason.test.js`). It pays the way good high-school teams win: defense, taking care of the ball and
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

14. **Did you use outside code, assets or AI?** Three.js and Vite (MIT), Kenney's CC0 furniture, the Barlow and Yellowtail
    fonts, and design ideas from the EcoQuest project re-written for this game; all are in the credits and
    `docs/sources.md`. AI coding assistants were used and are disclosed in the credits. (Check the credits line before the
    competition: see "Open points" below.)

15. **Does home court matter?** A little, like real games: the home side gets +1.0 percentage point on each shot, +1.5
    against Juanita or in an elimination game, and a neutral floor gives neither side anything (`HOME_COURT`,
    `engine.js venueSide`). It appears as its own line in "Why that shot?".

## Open points for the team

- The in-game credits (`credits` text in `src/i18n/locales/*.js`) name OpenAI Codex as the AI coding assistance. The
  commit history of this branch also credits Claude (Anthropic). Make the credits and Q&A answer 14 match what the team
  actually used before the competition.
- Rehearse the talk with a timer at least three times; the times above are targets, not measurements.
- Check Washington's state FBLA guidelines for any change from the national ones.
