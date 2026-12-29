# The 3D stage of football and soccer

Basketball has its gym (`src/arena.js`). Football and soccer stood on flat CSS art, and football's Gear and Locker room
panels on the hubs had no picture at all. Each of the two now brings a Three.js stage in its own chunk.

## What is drawn where

| Place on the page                                       | Scene    | What it shows                                                      |
| ------------------------------------------------------- | -------- | ------------------------------------------------------------------ |
| the title, Overview, the season's end (`stage()`)       | `field`  | the stadium at night, 11 a side running a play, three camera shots |
| the Shop hub's Gear panel (`data-st3d="gear"`)          | `gear`   | one Kang turning on a lit turntable in the kit, with the ball      |
| the Team hub's Locker room panel (`data-st3d="huddle"`) | `huddle` | eight Kangs in a huddle that breaks with a hand in                 |

Football's play is a shotgun pass for a touchdown (`football/stage/play.js`); soccer's a move from the back, down the
right, and a volleyed cross (`soccer/stage/play.js`). The Kangs wear purple and gold; the opponent is the season's next
one, in white with its school's colour (`src/teamColors.js`), and the away stand's fans and the scoreboard follow it.

## Files

| Module                                     | What it is                                                                          |
| ------------------------------------------ | ----------------------------------------------------------------------------------- |
| `src/ui/sportStage.js`                     | the page's hook: `shell.js render()` syncs the page's sport's stage after each draw |
| `src/ui/css/sportstage.css`                | the canvas over the flat art, once a frame is drawn                                 |
| `src/sports/stage/controller.js`           | the renderer, the one canvas, the frame loop, when it draws                         |
| `src/sports/stage/athlete.js`, `kit.js`    | the jointed figure and what each sport wears                                        |
| `src/sports/stage/poses.js`                | every pose as joint angles (no Three.js)                                            |
| `src/sports/stage/track.js`, `cast.js`     | a play as data and where everyone is at a moment; the cast that acts it             |
| `src/sports/stage/stadium.js`              | stands, crowd, towers, boards, scoreboard, lights                                   |
| `src/sports/stage/match.js`, `showcase.js` | the big scene, and the two small ones                                               |
| `src/sports/<sport>/stage/`                | the sport's field or pitch, its play and its shots                                  |
| `src/sports/physics/bounce.js`             | a ball let go: bounces, rolls, nets that give, posts (no Three.js, no chance)       |
| `src/sports/soccer/goalNet.js`             | a soccer goal's nets and frame for that sum, in the goal's own frame                |
| `src/sports/soccer/stage/net.js`           | the stage's goal: the shot carried on into the net, and the net's sheets pushed out |

A sport's chunk registers `stage` (`src/sports/chunks/<sport>.js`); the season layer (`src/sports/<sport>.js`) does
not, so node's tests and scripts never need a page. The shared modules are copied into each sport's chunk by the
build, as the rest of what the two share is (`scripts/sportCopies.mjs`); Three.js itself is the page's.

## When it draws

- Built on first use: the renderer with the first scene shown, each scene the first time its place is on the page.
- One renderer and one canvas per sport, moved to wherever the page has a place. Basketball's renderer is not shared:
  the gym sizes it, sets its pixel ratio and runs its post-processing each frame from state `arena.js` keeps to
  itself, and that file is not this work's to change. A sport's renderer is given back (`release()`) when another
  sport is picked.
- Only while seen: not in a hidden tab, not scrolled out of view, not at no size (high contrast hides the panels' art).
- Reduce motion (the game's or the system's) and Low graphics: one still frame, drawn again only when the size changes.
  Low also drops the shadow map for a disc under each player and draws at one pixel per CSS pixel.
- WebGL refused or its context lost: no canvas is shown, and the flat art under it stays (football's drawn field,
  soccer's ground and panel drawings; football's two panels are plain plates, as they were).

## Bytes

`npx vite build`, a67ae53 against this work (KiB raw / gzip as Vite prints them, kB):

| File            | before         | after          |
| --------------- | -------------- | -------------- |
| `index-*.js`    | 2041.0 / 670.1 | 2061.0 / 676.9 |
| `football-*.js` | 149.6 / 55.7   | 189.0 / 71.2   |
| `soccer-*.js`   | 188.4 / 69.7   | 225.8 / 84.7   |

The page's file grows by the parts of Three.js only the stage uses (capsules, extrusions, instanced meshes, sprites):
Three.js is the page's module, so a basketball session downloads those 20 kB (6.8 gzip) too, and runs none of it.

## Checking it

- `tests/sportStage.test.js`: the builders without a page (rig, poses, kits, both painters on a recording context, the
  plays, cameras, stadium, the hook).
- `npm run e2e:screens -- --only="sport stage"`: Chrome and WebKit, laptop and phone; Reduce motion; WebGL refused;
  basketball unchanged.
- `node scripts/stage-shots.mjs --out=ui-shots/stage`: screenshots to look at (`--still`, `--light`, `--sport=`,
  `--browser=`).

## Not done

- The live game pages keep their 2D field (`src/ui/field2d`): the play there is the engine's, not a staged one.
- The Gear and Locker room pages themselves are as they were (the Locker room has its room's plate).
- The title's "Pause background" button is still basketball's only.

## A goal's ball

The soccer move ends with a volley over the line. The ball does not stop there: `soccer/stage/net.js` `nettedShot`
takes the shot's own speed as it crosses the line and lets `goalNet.js` carry it on. It pushes the back net out (about
0.3 m), is let go, drops, bounces twice on the grass inside the goal, rolls to the side net and lies still about two
seconds after the goal. The play's last ball segment is `{ flight }` (`track.js`: a segment on a course of its own),
and `match.js` calls the field's `frame(local)` each frame, which soccer uses to dent the net's sheets
(`dentGoal`). Nothing is random, so the move is the same every run. Tests: `tests/goalNet.test.js`.
