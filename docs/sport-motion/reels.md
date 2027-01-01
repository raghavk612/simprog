# The title reels: tricks as compiled scenes

The title screen of the football and soccer versions shows one of ours doing the skill tree's signature moves
(`src/sports/stage/reel.js` says what a reel is: the order, the cuts, the ramp, the camera). A trick used to be keyed
places and drawn poses with the ball laid on a path of its own, which is how a roulette came to be shown whose foot
never touched the ball. Each trick is being rewritten as a **compiled scene of the motion core**
(`src/sports/motion/README.md`): its touches are real touches, its feet stay on their footsteps, and what makes it
that trick is measured. This file says how a trick is written now, and records each rewritten trick: its moments,
its numbers as measured, and its reference's "what it must NOT look like" list, item by item, with the picture that
shows it.

Rewritten so far: **roulette**, **sombrero** (soccer). The other eight soccer tricks and football's eight are still
the old kind, on the path marked LEGACY in `src/sports/stage/reelScene.js`, until each is rewritten in its turn.

## One clock

`reelScene.js` reads a trick at one moment of its own time, `u` of the way through it. The reel's ramp
(`reel.js` `warp`) only says how fast that time is shown: fast into the beat, slow on it, fast away. Where each
player is, his pose and the ball are all of that one moment, so a stride covers the ground it is drawn over however
slow the beat (the legs used to run on the page's clock while the root crawled: the moonwalk).

- A trick that carries `perf` (a compiled scene) is played by a performer (`stage/perform.js`) in the trick's own
  frame: the `reel` group is put at the trick's `at` and turned by its `facing`, each player's root carries only
  where he is and the way he faces, and a man who is down is laid on the turf on his own skin (`stage/ground.js`).
  The contact snap is on: a frame whose span of the trick's time holds a contact shows the contact.
- A trick without `perf` is placed as before (keyed place, lifted and tipped root, a ball pinned to the right palm)
  but at the trick's own time and through `applyPose`. That path goes when the last trick is rewritten.
- A trick may carry `ramp`: how hard the clock ramps round its beat (`reel.js` `RAMP`, 2.1, when it says nothing).
  A move whose beat lies between two touches asks for less (1.6), so both touches are seen slowed and neither is
  hurried past. `withReel`'s options are unchanged: anything a trick needs travels inside what `trick(key)` returns.
- Reduce motion and Low graphics get one still frame: the sombrero at its beat, the ball over the defender's head
  and his chin up (`STILL` in `soccer/stage/tricks.js`).

## Writing a trick

```
src/sports/soccer/stage/tricks/<key>.js   the script (pure data), its moments, its shot
src/sports/soccer/stage/tricks/kinds.js   the reel's own touches and reactions, and REEL, the catalogue
src/sports/soccer/stage/tricks/rules.js   what makes a move that move, as things measured on the scene
src/sports/soccer/stage/tricks/shape.js   paths, turns, written footwork, a ball off its bounce
src/sports/soccer/stage/tricks/compile.js compileTrick(script)
src/sports/soccer/stage/tricks.motion.js  registers reel.soccer.<key> for the checker, the sheets and the films
src/sports/soccer/stage/tricks.js         the entry: trick(key) wraps the scene (legacyTrick) with its shot
tests/sportReel.test.js                   COMPILED lists the rewritten tricks: each is held to every code at 240 Hz
```

- **Script.** In the trick's own frame: z up the pitch from where the move is made, x to his left as he comes in.
  The hero's id is `hero`; the others are the reel's roles (`d1`, `d2`, `keeper`, `mate`).
- **Paths.** Use `wayThrough(keys, ends)` (a curve whose speed and whose speeding up are both unbroken) and give
  every waypoint its `at` and its `vel`, a tenth of a second apart (a twentieth through a turn). A body leans with
  how it speeds up: a path that is only smooth in its speed makes him lurch at every key, and a strike's boot is
  read with that lurch in it. Keep `root.accel` under 9 m/s².
- **A turn** is said on the path: `face` at each waypoint from `turnThrough`. The path brings a body round at no more
  than 9 rad/s.
- **A foot he turns on** is a kind's `plant.pivot` (radians its heel is up): the standing foot is on its toes and
  turns with him about its toe's tip. The heel sweeps 28 cm round that tip: keep the ball's way clear of it.
- **A sole on the ball** (`mode: 'drag'`, `surface: 'sole'`): `stepOn` and `stepOff` are the seconds the foot takes
  onto the ball and off it, `turns: true` lets the foot on the ball turn with him.
- **Run-up or stand.** A kick's or a drag's plant foot and kicking leg are timed one way if he is going faster than
  1.2 m/s at the contact (the kicking foot leaves the grass 0.13 s before the plant foot lands: a hop) and another if
  he is slower (the plant foot lands first). Keep him clearly on one side of that at each contact.
- **Runs with the ball.** `{ t: [from, to], kind: 'dribble', every, with, speed? }` goes through `compileTrick`, which
  compiles the scene twice so the touches land on the steps he really takes once a drag or a kick has asked for
  its plant foot. Always compile with `compileTrick`.
- **A man who turns where he stands** needs his footwork written (`writtenSteps`, as the script's `feet`): the step
  planner only steps a man who travels, and leaves a standing man wrung round on two planted feet.
- **Rules.** Every trick carries its own (`rules:`): the named ones of the core and those of `rules.js`. A trick
  with no rules fails `tests/sportMotionScenes.test.js`.
- **Shot.** `shotCamera` keeps the spot he stands on at its mark in the window; a high camera brings whatever comes
  towards the lens down the picture and under the move's name, so a shot from above uses `lead` (he stands at 0.60
  across a laptop's window). On the beat the defender must be 0.7 m from him across the picture
  (`tests/sportReel.test.js`).

Looking at one:

```sh
npm run sport:qa -- --scene 'reel\.' --glb                          # the checker, and on the models' skin
npm run sport:sheet -- --scene reel.soccer.roulette --cams low,side,top   # a sheet per touch, with gap and angle
npm run sport:sheet -- --scene reel.soccer.sombrero --times 0.56,1.09,1.91 --cams side,front,top --focus hero
npm run sport:video -- --scene reel.soccer.roulette --slow 4       # a stepped film at a quarter speed
node scripts/reel-shots.mjs --sport=soccer --only=roulette,sombrero --moments=0.04,0.1,...   # the reel's own camera
```

## Roulette (soccer)

Reference: `references/soccer-tricks.md` §3 (the Marseille turn: right sole first, a whole turn to the left, out
past the defender's left side). Script: `tricks/roulette.js`; scene `reel.soccer.roulette`, 2.8 s.

| t (s) | What happens |
|---|---|
| 0 to 0.8 | He comes in at 2.8 m/s slowing; the ball rolls a stride ahead of him, slowing with him |
| 0.79 | The left foot comes down beside the ball's line, level with it, turned into the spin: he turns on its toes |
| 0.82 to 1.04 | **Drag 1**: the right sole on top of the ball pulls it 0.30 m straight back |
| 1.07 | The right foot comes off the top and down on the defender's side of the ball; he turns on it |
| 1.23 | Half turn: his back is to the defender, who has gone for the ball and met air |
| 1.26 to 1.46 | **Drag 2**: the left sole lands on the ball and drags it 0.50 m out to his original right and 0.30 m on |
| 1.51 to 1.64 | The right foot leaves the grass; both feet are off it until the left comes down |
| 1.66 | He faces up the pitch again |
| 1.78 | The right laces push it on at 4.4 m/s, past the defender's left; he is after it |

Measured (`analyse` at 240 Hz and the scene's own rules; `npm run sport:qa -- --glb`: no problems):

| What | Asked | Measured |
|---|---|---|
| Right sole on the ball, unbroken | at least 0.12 s, within 2 cm and 20° | 0.221 s, 0.0 cm, 0.0° |
| Left sole on the ball, unbroken | the same | 0.204 s, 0.0 cm, 0.0° |
| The turn | 2π ± 0.2, only growing | 6.240 rad, never back by more than 0.0001 |
| Its pace, first drag to last landing | at least 2 rad/s | never under 3.45 rad/s (9.0 at most) |
| Half turn | back to the defender within 30° | 18.9° off; their middles 0.85 m apart |
| The ball | never off the grass | 0.0 mm |
| Drag 1 | back 0.2 to 0.4 m | 0.30 m |
| Drag 2 | sideways 0.4 to 0.8 m, to the side opposite the turn | 0.50 m (and 0.30 m on) |
| A planted foot | travels under 2 cm | 0.4 cm |
| Skin | nothing more than 1.2 cm under the turf, stretch under 351 % | 0.2 cm, 113 % |

What it must NOT look like (§3.5), and the picture that shows it does not
(`npm run sport:sheet -- --scene reel.soccer.roulette ...`):

- [x] **Not the ball rolling sideways on its own.** `--times 0.92 --cams low`: the right sole is on top of the ball
  as it comes back; `--times 1.38 --cams low`: the left sole is on top of it as it goes out. The per-touch sheets
  caption every picture of both drags "gap 0.0 cm · 0°".
- [x] **Not a single drag-back and turn.** Two drags: `touch-00-roulette_back` and `touch-01-roulette_on`.
- [x] **Not a Cruyff turn.** Both touches are soles on the top of the ball; nothing goes behind the standing leg.
- [x] **Not a 180° turn.** `--times 0.8,1.23,1.66 --cams top`: he faces up the pitch, down it, and up it again.
- [x] **The ball never lifts off the ground.** `onTheGrass` holds it to the grass for the whole scene.
- [x] **The back must shield.** `--times 1.23 --cams side,top`: his back is to the defender, 18.9° off square, the
  defender's chest half a metre from it.

Decisions: the way out is the right **laces** (the reference allows laces or outside; the outside of the boot
pushing straight up the pitch asks a thigh to twist 86°). The ball is rolling as the scene begins, with no touch
before the first drag (a swinging foot next to a ball that lies where that foot lands clips it, and the lead-in is
under the cut's whip). The push is one the shot ends on: he catches it as the picture cuts. The defender's
recovery is a loop away from the man, not a turn on the spot.

## Sombrero (soccer)

Reference: `references/soccer-tricks.md` §4, Form A (the chapéu: Gascoigne v Scotland, Euro 96; Pelé, 1958 final).
Script: `tricks/sombrero.js`; scene `reel.soccer.sombrero`, 3.2 s. It is the soccer reel's still frame.

| t (s) | What happens |
|---|---|
| 0 to 0.5 | He runs in at 3.4 m/s; a pass drops into his path and comes up off one bounce; the defender closes |
| 0.49 | The right foot plants under him, half a metre behind the ball |
| 0.56 | **The lift**: the top of the left foot by the toes, under a ball 0.35 m up and rising: a short dab upwards. It leaves at 6.65 m/s up, 2.45 m/s on |
| 1.00 to 1.18 | The ball is within 0.25 m of the defender across the grass, 2.3 to 2.6 m up; his chin is up |
| 1.09 | **The beat**: the ball directly over his head; the attacker still short of him, going round his right side |
| 1.24 | The attacker passes his shoulder, 0.88 m off |
| 1.25 to 1.9 | The defender turns after it, a step at a time, bumped off his line |
| 1.91 | **The volley**: the right laces, knee and head over it, 0.40 m up and still falling; 17 m/s up the pitch |
| to 3.2 | He wheels away; the defender, 1.7 m behind and beaten, puts his hands on his hips |

Measured:

| What | Asked | Measured |
|---|---|---|
| The lift | one touch, of a ball off the grass, by the other foot than the volley's | left toe-top, ball 0.35 m up; volley right laces |
| Height over the defender | at least 2.1 m where within 0.25 m of him | never under 2.32 m |
| Apex | under 3.0 m (about 2.6) | 2.61 m |
| The attacker's way round | 0.6 to 1.1 m off his side | 0.88 m at the nearest |
| Past him | before the ball is back under 1 m | 1.15 m beyond him then |
| Between the lift and the volley | the ball does not touch the grass | lowest 0.37 m off it |
| The defender's head | back at least 0.5 rad while the ball is over him | 1.07 rad at the beat, never under 0.96 |
| The defender's turn | at least 2.4 rad by the volley | 2.66 rad |
| Skin | nothing more than 1.2 cm under the turf, stretch under 351 % | 0.0 cm, 178 % |

What it must NOT look like (§4.6: "this is what the user called a regular flick"):

- [x] **Not a flick-up to yourself.** `--times 1.09 --cams side,top --focus d1`: the ball is over the DEFENDER.
- [x] **Not a lob or a pass beside him.** `lobbedOver`: its track across the grass passes within 0.25 m of him.
- [x] **Not a chip he does not go round.** `--times 1.09,1.3,1.5 --cams top`: he goes round the defender's side
  (`roundHim`: 0.88 m off, past him before the ball is back under a metre).
- [x] **Not a low knock past his side.** 2.32 m up at the lowest where it passes him.
- [x] **Not too high or too slow.** Apex 2.61 m; 1.35 s in the air.
- [x] **Not a rainbow.** One touch with the top of the foot, in front of him; nothing rolls up a leg.
- [x] **No bounce.** `noBounceBetween`: volleyed 0.40 m up.

Decisions: the volley is struck at 0.40 m, not the reference's estimated 0.6 to 0.8: at 0.66 m the leg folds to half
its length and the trunk doubles over, and what the move needs (before it lands) holds. The trick stays out on the
pitch (`OUT`): the volley goes low and hard up the pitch and the shot cuts; putting it in the net needs the goal's
net and a keeper, and the shot's camera does not see the goal. The shot is from the side he runs round and a little
in front of square, so that on the beat the attacker is beside the defender in the picture and not in front of him.
The defender's feet are written out (`writtenSteps`): he turns where he stands. The lift is the sport's own dab with
the standing foot under him (`sombrero.dab`): the ball is met half a metre out in front, where the shin leans back
from it, and a standing foot beside a ball that far out sat him down (his hips at 0.73 m; now 0.82).
