# FBLA 2026–27 alignment

Reference: [Computer Game & Simulation Programming guidelines, updated August 2026](https://greektrack-fbla-public.s3.us-east-1.amazonaws.com/files/1/High%20School%20Competitive%20Events%20Resources/Individual%20Guidelines/Presentation%20Events/Computer-Game-Simulation-Programming.pdf)
(read again on December 8, 2026; the rating sheet is on pages 7–8). The talk itself is written out in
[presentation-outline.md](presentation-outline.md).

The topic, "Road to the Championship", asks for a game in which players take over a high-school team to win the state
championship: recruit and develop athletes, manage practices and resources, maintain team morale, respond to unexpected
challenges and make strategic decisions, balancing competition, leadership, planning and long-term development. This
build follows that through one Lake Washington Kangs season.

## Timing and the room

- **3 minutes set-up, 7 minutes presentation, 3 minutes Q&A**, in the preliminary and the final round. The segments are
  exclusive: the talk starts as soon as set-up ends, no time moves between segments, and nobody speaks to the judges
  during set-up. A one-minute warning is given in the talk.
- **Preliminary round:** a space of about 10' × 10' with a table; at most three personal devices (laptop, tablet, phone or
  a laptop-sized monitor); **no projector or screen** (bringing one is not allowed either), **no electricity** and **no
  external speakers** (sound comes from the presenting devices). Internet is provided but may be unreliable, so the game
  must run offline. Wireless clickers are allowed.
- **Final round:** the same timing and device limit. FBLA lists a projector with HDMI, a screen and power as provided in a
  conference room, but the final round's technology list also says "Electricity will not be available". Plan on battery
  either way, and bring an HDMI adapter if the laptop needs one.
- **Links and QR codes** may be shown but judges may never click or scan them. Everything a judge should see has to be on
  our own screens, and on paper if we bring a handout (which we take back: nothing may be left with the judges).
- All team members must take part in the delivery. Penalties: 5 points for dress code, 5 for being late.

## The rating sheet (110 points)

| Section | Row | Points | What "Exceeds" asks for | Where KANGS shows it |
| --- | --- | --- | --- | --- |
| Concept & Design (30) | Addresses all parts of the topic and the guidelines | 15 | A user who knows nothing of the topic can name it from the game; all guidelines followed | Recruiting (Shop: tryouts, scouting a prospect), development (practice drills, skill tree, development arcs), practices and resources (Prep card board, tokens), morale (energy, morale, chemistry, conversations, captain), unexpected challenges (coach's inbox, injuries, flu, finals week), strategic decisions (system, tempo, timeouts, the assistant's advice), the state run and its bracket |
| | Rules well defined and clearly explained | 5 | Rules explained to the judges **and** in the game | Handbook (H), the nine lessons, Washington rules in `src/engine.js` `RULES` (8-minute quarters, 30-second shot clock, two shots from the 5th team foul, five fouls out), Bonus and shot clock on the score bug, lineup checks that name who cannot play and why |
| | Challenging but can be completed | 5 | Rules hold and **several outcomes** can be reached | Three levels; outcomes: missing the qualifying gate, going out in any of four run rounds, a title; the report card's grade, the athletic director's three goals, gym banners. Title rates in `docs/verification.md` (Task 5b balance) |
| | Innovation and creativity | 5 | Innovative **and** creative | Real published schedule and rosters with simulated players; "Why that shot?" shows each factor of every shot; game nights (`src/stakes.js`) and a crowd that follows the game (`src/crowdTension.js`); physically simulated 3D movement (`src/playsim.js`) |
| Implementation (20) | Tools and technology, with complexity | 5 | Tools explained with clear rationale; complexity shown; **evaluation of effectiveness and possible improvements** | Vanilla JavaScript, Three.js r180, Vite; a pure, seeded engine; tests; what we would change (outline, Presenter C) |
| | Graphics appropriate, tools explained | 5 | Graphics fit the topic **and the tools used to make them are explained** | Code-built gym and court, athletes modelled in Houdini Apprentice and rigged by `scripts/build_players.py`, Kenney CC0 furniture (GLB), the Kangs logo, Barlow and Yellowtail fonts (`docs/sources.md`) |
| | Graphics consistently applied | 5 | Consistent **and** they improve the experience | One theme of tokens in `src/theme.css` (logo purple, graphite, scoreboard amber) with a designed light mode; broadcast score bug; game-night themes |
| | Colour, contrast, typography, sound, design | 5 | All of them improve the experience | 17 synthesized sounds (`src/audio.js`), a crowd bed whose level follows the game, spoken commentary, `npm run check:ui` contrast checks, high contrast and colour-vision correction |
| User Experience (20) | Title screen | 5 | The title screen lets a user **play without instructions** | One question ("Have you coached a KANGS season before?"), then Home shows only the next step; the lessons teach by doing |
| | UX design: journey, rationale, accessibility | 5 | Design rationale, user journey **and** accessibility features presented | Said aloud in the talk (outline, Presenter B); "Design rationale" below; `docs/accessibility.md` |
| | Navigation, engagement, enjoyment | 5 | The game is enjoyable and built around the user | One weekly path (prepare, play, postgame), four tabs, stakes lines, advice, charts, banners |
| | Controls and mechanics intuitive | 5 | Intuitive **and** they improve the experience | Drag-aim drills with keyboard and button routes, thirteen rebindable keys (`src/keys.js`), and Home's one next-step button (Design rationale below) |
| Presentation Delivery (30) | Organized, logical sequence | 10 | Flows logically, statements well organized | The talk follows the rating sheet row by row |
| | Confidence, body language, eye contact, voice | 10 | All four, improving the talk | Rehearsal (not something the software provides) |
| | Answering questions | 10 | Confident, clear, accurate, thoughtful | Q&A bank in the outline, each answer tied to a file or a measured number |
| Protocols (10) | Follows the guidelines | 10 | Allowed devices only (at most three); on topic; no talking to judges in set-up; nothing left behind; links not clicked or scanned by judges; no external speakers in prelims; no food or animals | Checklist in the outline |

Two points follow from the sheet. Several "Exceeds" cells pay only for what the team **says**: the tool rationale with its
own evaluation and improvements, how the graphics were made, the user journey and accessibility, and the rules explained
to the judges. And the largest single row (15 points) asks that someone who knows nothing about the topic can name it
from the game, so every topic noun should appear on screen during the demo.

## The judge demo

The title screen's **Judge demo** loads a repeatable Junior Varsity season at the midpoint (5–2) under its own save key
(`src/ui/demo.js`, `E.demoSeason`), so the team's own season is never touched, and preloads what the chapters show; the
guide's **Ready check** says when it is ready, offline included. Its guide's nine chapters are the talk's segments in
order, each at its slot (`CHAPTERS` in `src/ui/demoPlan.js`), so the presenters press **Next** through the talk or click a
chapter's number in the guide to jump (the number keys switch cameras). Each chapter serves a rating-sheet row:

| Chapter (slot) | What it puts on screen | Row |
| --- | --- | --- |
| 1 Road to the Championship (0:00) | The topic and its goal, the state championship, named on Home | Topic (15) |
| 2 Every part of the topic (0:20) | Tryouts, with the topic's eight parts as plates beside it: recruit, develop, practices, resources, morale, an unexpected challenge, strategic decisions, the championship. Practices opens the three-point drill in one press (one or two shots, one press back); the challenge opens a real coach's-inbox event | Topic (15) |
| 3 The rules, in the game (1:10) | The roster's eligibility, the handbook (H) | Rules (5) |
| 4 A close finish (1:45) | Game 10 against Issaquah, Kangs 52–57 with 3:30 left; the guide's one next action at a time: the last two minutes, a timeout, the advice, a message, the last possession, "Why that shot?"; what the timeout changed, in the engine's numbers. The engine decides the game: 65–62, with or without the timeout | Innovation (5), controls (5) |
| 5 Several outcomes (2:55) | The game's result with its shot chart and margin, then the season's end with the report card, then the banner in the gym, one press each; a seeded season that ends without the title, one press away | Several outcomes (5) |
| 6 How it is built (3:35) | Real Kangs data and sources | Tools (5), graphics (5) |
| 7 One path every week (5:15) | Home's one next step (after chapter 5, the finished season's journal) | Title screen and journey (5) |
| 8 Open to everyone (5:50) | High contrast and larger text switched live, Settings | Accessibility (5) |
| 9 Decisions, with reasons (6:30) | The Season journal; its Q&A list opens 1v1, the box score, the skill tree and Gear, one press each | Close |

A talk clock in the guide waits at 0:00 through the silent set-up and starts when clicked or at the first Next (click it
again to restart at 0:00); it turns amber with "1 min left" at 6:00 and red with "Time" at 7:00. In the live game the guide
is compact and covers neither the score bug, the timeout button nor "Why that shot?" (G switches its size). **Restart
demo** rebuilds the same season at chapter 1 without touching the clock. **J** jumps to the final run and **C** to the
close fourth quarter. Locker room, Staff and Skip quarter are left out of the talk, and 1v1 is in the Q&A list only. The
outline says where the demo sits in the talk and what to say if it cannot run.

## Before the competition

- Run the production build from the laptop with the network off (`npm run build`, then serve `dist/`) and play one game
  through. `docs/verification.md` notes that a server-off reload was not proven in every browser, so keep a locally
  served build running rather than relying on the service worker alone.
- Charge every device; set Graphics to Low or Medium if the laptop runs hot on battery.
- Turn sound on and check it at full laptop volume in a noisy room; the crowd and commentary must still be heard.
- Check the state and district guidelines for any change from the national ones.
- Print nothing that has to be left behind.

## Design rationale

Every week runs the same path: prepare, play, postgame. Home shows only the next step, worked out by the engine, and a
grey timeline of the steps after it, so a coach never has to choose where to start. The prep screen holds all three
weekly picks in one list. Recruiting, staff, the skill tree, gear and jerseys live in the Shop tab, open at any time;
three breaks (preseason, midseason and before the playoffs) stop the season to walk through it, which gives the season a
shape. Four tabs (This week, Team, Season, Shop) stay available. The assistant coach teaches in nine short chapters of
one to three steps, each opening the first time its moment comes (the first week, tip-off, a timeout worth calling, the
first quarter break, each Shop tab), plus one-time tips. Nothing is locked while a lesson is up: a step closes when the
coach does the real thing, so the rules are learned by playing rather than read. One question at the start ("Have you
coached a KANGS season before?") and a Settings choice (Lessons, Tips only, Off) set how much help appears, and Help's
Lessons tab replays any lesson. Large scene areas establish the basketball setting while conventional HTML controls
retain keyboard access and legibility. Anything on the 3D gym stays dark in both colour modes, as a broadcast overlay
would. All resource costs appear before a decision. Source facts and game-only attributes are separated to keep the
real-school connection honest. Replays expose model contributions instead of pretending that a simulation proves
real-world causation.
