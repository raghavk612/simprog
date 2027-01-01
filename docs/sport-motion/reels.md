# The title reels: tricks as compiled scenes

The title screen of the football and soccer versions shows one of ours doing the skill tree's signature moves
(`src/sports/stage/reel.js` says what a reel is: the order, the cuts, the ramp, the camera). A trick used to be keyed
places and drawn poses with the ball laid on a path of its own, which is how a roulette came to be shown whose foot
never touched the ball. Each trick is being rewritten as a **compiled scene of the motion core**
(`src/sports/motion/README.md`): its touches are real touches, its feet stay on their footsteps, and what makes it
that trick is measured. This file says how a trick is written now, and records each rewritten trick: its moments,
its numbers as measured, and its reference's "what it must NOT look like" list, item by item, with the picture that
shows it.

Rewritten so far: **roulette**, **sombrero** (soccer); **stiff arm**, **juke**, **hesitation**, **one-handed catch**
(football). The other eight soccer tricks and football's spin, hurdle, toe-tap and Hail Mary are still the old
kind, on the path marked LEGACY in `src/sports/stage/reelScene.js`, until each is rewritten in its turn.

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

## Football: what its tricks are written with

```
src/sports/football/stage/tricks/<key>.js   the script, its moments, its shot
src/sports/football/stage/tricks/kinds.js   the reel's own hands-on kind and feints, and REEL, the catalogue
src/sports/football/stage/tricks/rules.js   handOnPad, ballInArm, onFoot, endsBack, cuts, bites, changesPace,
                                            isLate, oneHanded
src/sports/football/stage/tricks/compile.js compileTrick(script): a script may carry reactions of its own (`own`)
src/sports/football/stage/tricks.motion.js  registers reel.football.<key>
src/sports/stage/reelShape.js               both sports' shapes: wayThrough, turnThrough, moments, writtenSteps,
                                            bouncingTo, and runThrough / pushedAcross (a run said by its pace and
                                            the pushes across his way)
```

- **The ball is in a grip.** A carrier has `holds: [{ t: 0, grip: 'tuck', side: 'r' }]`: the ball is on his forearm
  against his ribs from the first frame to the last, and `ballInArm` holds it there. A catch is the core's catch,
  `secure`, then `tuck`. Nothing is pinned in front of a palm any more in a rewritten trick.
- **A run** is `runThrough({ speed: [[t, m/s], ...], across, from, end })`; a cut is `pushedAcross([[from, to,
  m/s²], ...])`: a push across his way for as long as a foot is down, under 9 m/s² (`root.accel`). Begin it about
  0.06 s before the plant foot lands and the planner puts that foot down outside him. Which foot that is follows
  the stride's phase: `style: { seed }` on the actor chooses the leading foot.
- **A man laid over** (`over: true` in kinds.js) adds to what he is doing: the sell, a breakdown, a reach. A fall
  takes him over: list it last. A tackler's scripted path must go on one waypoint PAST the moment his fall takes
  him, or he is stopping into it.
- **The shot.** The title covers the left of the picture, so two players must come apart to the RIGHT of the hero
  or stay in front of him. From in front of the runner, a man ahead of him is on the side of the picture the
  camera is off to, and a man left behind him drifts to the other side. Every football shot so far is in front and
  a little to his right (`az` negative) with `lead: 0.01` (he stands at 0.60 across).

Still the old kind (keyed places, a pinned ball), on the LEGACY path of `reelScene.js`: **spin**, **hurdle**,
**toetap**, **hailmary**.

## Stiff arm (football)

Reference: `references/football-moves.md` §1.4 and §4.1. Script: `tricks/stiffarm.js`; scene
`reel.football.stiffarm`, 3.1 s; the football reel's still is its beat.

| t (s) | What happens |
|---|---|
| 0 to 0.8 | He sprints at 6.2 m/s, the ball tucked in his right arm; the tackler comes across at him from his left front |
| 0.8 to 1.15 | The load: his pads come down 7 cm, his left arm stops swinging and cocks, his eyes on the man's pads; the tackler squares up and commits, hips down, chest in, arms coming to wrap |
| 1.19 to 1.30 | The punch: the arm opens from 1.6 rad to a locked elbow |
| 1.30 | **The beat**: the heel of his left hand lands on the top of the tackler's near shoulder pad; he is on his right foot |
| 1.30 to 1.47 | The press: the arm stays locked and sweeps back as he goes by; the tackler's struck shoulder goes back and his trunk is stood up (38 ms), his head whips (117 ms), his hips are stopped and then driven (163 ms) |
| 1.36 to 1.72 | Three catch-steps back and away, 0.12, 0.13 and 0.13 s, his knees folding |
| 1.80 to 1.83 | His hands, then his seat 29 ms later, reach the turf |
| 1.9 to 2.5 | He rocks onto his shoulder blades, legs coming up, and slides 0.64 m |
| 2.5 to 3.1 | He rolls to the runner's side, propped on that elbow, looking after him; the runner is gone, pushed 0.4 m off his line |

Measured (`analyse` at 240 Hz, the scene's own rules, `node t5/fb/arm.mjs`, `npm run sport:qa -- --glb`: no
problems):

| What | Asked | Measured |
|---|---|---|
| Palm to the pad as it lands | within 3 cm | 1.8 cm |
| Palm to the pad through the press | within 4 cm | 3.0 cm at the most, for 0.17 s |
| Elbow through the press | within 0.15 rad of straight | 0.11 rad |
| The facemask | never | 29 cm off at the nearest |
| The foot he is on as it lands | his right | right, 1.30 to 1.45 s |
| The ball | in the far arm throughout | right arm, every moment |
| Head after trunk | 50 to 100 ms | 79 ms |
| Hips after head | later | 46 ms later |
| First catch-step; the steps | 0.08 to 0.15 s; two or three of 0.10 to 0.15 s | 0.10 s; 0.12, 0.13, 0.13 s |
| Hands and seat | within 0.08 s, hands first | 29 ms, hands first |
| Slide | 0.3 to 0.8 m | 0.64 m |
| Where he ends | 1.5 to 2.5 m from the blow, on the runner's left | 1.54 m, on his left |
| Tip | at most 95° | 83° |
| Skin | nothing more than 1.2 cm under the turf, stretch under 137 % | 0.0 cm, 134 % |

What it must NOT look like (§1.4), and the picture that shows it does not (`npm run sport:sheet -- --scene
reel.football.stiffarm ...`):

- [x] **Not a rigid tilt about his feet, rising off the ground.** `--focus d1 --times
  1.3,1.4,1.5,1.6,1.7,1.8,1.9,2.0,2.15,2.35,2.6,3.05 --cams quarter,side`: trunk, head, hips, steps, seat, rock,
  settle, in that order; `react.rise` holds his hips from coming up (2 cm).
- [x] **Not head, shoulders, hips and feet in lockstep.** 38, 117 and 163 ms.
- [x] **Not gliding back without stepping.** Three planted catch-steps (`foot.skate` 0.0 cm).
- [x] **Not flat on his back from full height, or head first.** Seat and hands first; `react.head`, `react.lands`.
- [x] **Not still the instant he lands.** The rock and a 0.64 m slide.
- [x] **Not a bent, floppy arm.** `--times 1.22,1.27,1.30,1.36,1.42,1.47 --cams front,top`: straight from the hand's
  landing to its leaving (0.11 rad).
- [x] **Not a hand short of the pads or through them.** 1.8 to 3.0 cm of air, never inside.
- [x] **Not a fist, a slap to the head or a facemask.** The flat of the hand on the top of the shoulder pad.
- [x] **Not the runner staring at him, slowing, or with the ball on the stiff-arm side.** His eyes leave the man a
  tenth of a second before the hand lands; 6.2 to 5.6 m/s and back; `ballInArm`.
- [x] **Not thrown before the defender commits.** The tackler's commit is over his last 0.42 s; the arm cocks at
  1.15 and lands at 1.30.

Decisions. The hand is on the **top of the near shoulder pad**, not the chest plate: the model's hand is one piece
with its forearm, so a palm can lie flat on top of a pad but cannot face a chest plate along a straight arm. **A
locked arm is a rod**, so the tackler's motion through the press is worked out from it (`pressed()`: his place at
the blow, then his trunk's lean, then his hips' way back, each moved by what the rod is short or long). The fall
is begun 0.04 s before the hand is down, because a reaction takes that long to show: on screen the shoulder goes
as the hand lands; without it the arm folds and snaps straight. The press is **0.17 s**, not the table's 0.25 to
0.35: a runner at 6 m/s passes a man who is not carried along at his own pace in under a fifth of a second, and
driving the tackler that fast broke either the order (hips before head) or what a blow may do to a body
(`root.accel`). The shot is in front on his **ball side**: from the stiff-arm side the tackler crossed the lens
and was seen from behind at the hit.

## Juke (football)

Reference: §1.1 and §4.2 (the ankle breaker), seen in a mirror: a fake to his left, gone to his right. Script:
`tricks/juke.js`; scene `reel.football.juke`, 3.1 s.

| t (s) | What happens |
|---|---|
| 0 to 0.9 | He sprints at 6.4 m/s, the ball tucked in his right arm, eyes on the tackler |
| 0.9 to 1.3 | The gather: down to 4.5 m/s, his hips coming down 13 cm; the tackler has broken down three yards off: hips low, back flat, arms up |
| 1.10 to 1.22 | The sell: head, eyes and shoulders to his left first, a drift that way |
| 1.26 to 1.45 | **The plant**: the left foot is down outside his hips (18 cm at mid-stance) for 0.19 s |
| 1.24 to 1.69 | The push off it, 6.9 m/s² across his way: his head finds the new lane ahead of his shoulders |
| 1.38 | The tackler bites: a lunge to the fake, a quarter of a second after the shoulders went |
| 1.52 | He reaches back across himself at the air; the runner is 1.3 m off at the nearest |
| 1.74 | The ankle breaker: his feet go from under him the wrong way, down onto his hip and a hand |
| 1.7 to 2.4 | The runner bends back upfield, 1.36 m to the right of his line, and is up to 6.6 m/s by the end |

| What | Asked | Measured |
|---|---|---|
| The plant foot | down alone, outside his hips | left, alone, 18 cm outside at mid-stance |
| Across | 1.2 to 2.0 m | 1.36 m |
| Pace | never a stop (over 3.5 m/s) | never under 4.5 m/s |
| The ball | in the same arm throughout | right arm, every moment |
| The tackler | not before the fake; then for it | has not moved at +0.16 s; 1.9 m the wrong way by 2.2 s, on the turf |
| Clear of him | 0.7 m | 1.31 m |
| A planted foot | travels under 2 cm | 0.3 cm |
| Skin | 1.2 cm, 137 % | 0.0 cm, 123 % |

- [x] **Not a stop or a stutter before the cut.** `cuts`: 4.5 m/s at the slowest.
- [x] **Not a body sliding sideways with no planted foot.** The left foot is down from 1.26 to 1.45 (`foot.skate`).
- [x] **Feet never cross; the ball never changes arms.** The plant is on the side he leaves; `ballInArm`.
- [x] **A sell.** `juke.sell`: head and shoulders 0.14 s before the push.
- [x] **The defender does not lean before the fake.** `bites`.
- [x] **The defender does not fall as a board.** The core's `fallSide`: thigh, hip, then side and arm.

Decisions. A cut is at most 9 m/s² in the core (a foot on grass gives more), so the cut is made at a pace he has
come down to: it reads by the sell, the drop and the planted foot. The plant is 18 cm outside the hips, not the
reference's 40 to 50: that is where a 7 m/s² push puts it. Mirrored so the tackler goes down on the side of the
picture the title leaves clear.

## Hesitation (football)

Reference: §1.5. Script: `tricks/hesitation.js`; scene `reel.football.hesitation`, 3.0 s.

| t (s) | What happens |
|---|---|
| 0 to 0.85 | He sprints at 6.4 m/s |
| 0.85 to 1.40 | He comes down to 3.6 m/s; his trunk and head come up, a small shimmy inside; the tackler, broken down five yards off, settles a beat later: chest and hips up, feet stopping |
| 1.45 | **The reload**: one hard step, hips down, trunk snapped forward |
| 1.5 to 2.25 | The burst back to 6.6 m/s, bending 0.88 m away from the man |
| 1.78 | The tackler starts again from flat feet, 0.28 s after the burst |
| 1.78 to 2.1 | He lunges with his near arm; the runner goes by 0.83 m off |
| 2.1 | He goes down over his front foot: hands and forearms, then his chest; a slide of 0.37 m |

| What | Asked | Measured |
|---|---|---|
| The slowdown | to 3 to 4.2 m/s, never a stop | 3.6 m/s |
| The burst | 6 m/s again within a second | 6.6 m/s by 2.3 s |
| The tackler | a beat behind both times | still coming at 1.6 m/s 0.2 s after the runner slows; at 0.34 m/s 0.2 s after he goes |
| Clear of him | 0.7 m | 0.83 m |
| Skin | 1.2 cm, 137 % | 0.5 cm, 124 % |

- [x] **Not a full stop; not a freeze.** 3.6 m/s at the slowest, his feet turning over.
- [x] **The defender does not slow with him.** `isLate`.
- [x] **Not full speed in one step.** 0.75 s from 3.6 to 6.6 m/s.
- [ ] **Short choppy steps.** Not yet: his steps lengthen in time as he slows (the planner's cadence follows his
  pace); the hesitation reads by his pace, his trunk and the tackler. Needs written feet.

## One-handed catch (football)

Reference: §1.6. Script: `tricks/onehand.js`; scene `reel.football.onehand`, 3.6 s.

| t (s) | What happens |
|---|---|
| 0 to 1.7 | He runs his route at 7 m/s, a man on his inside hip |
| 0.85 | The quarterback, fifteen yards behind the catch, lets it go at 14.4 m/s |
| 1.7 to 1.9 | The reach: late, his right arm to its full length |
| 1.90 | **The catch**: 2.02 m up, in the right hand, the ball coming down at 14.3 m/s; the man behind reaches a forearm short |
| 2.08 to 2.22 | Brought down onto his chest, the other hand coming over it |
| 2.30 | Tucked high and tight in the right arm; the man behind dives at his heels, meets the turf and slides |

| What | Asked | Measured |
|---|---|---|
| The throw | leaves the hand going its way, at its speed | 0.9° off, 2 % |
| The catch | the palm on the ball | 0.0 cm; 11° |
| One hand | the other 40 cm or more from the ball | yes |
| The reach | not up half a second early | his hand is 1.50 m up at 1.40 s (his head 1.65), 1.98 m at the catch |
| Put away | at his chest a third of a second after | on his chest under both hands at 2.22 s; tucked at 2.30 s and kept |
| Skin | 1.2 cm, 137 % | 0.5 cm, 124 % |

- [x] **Not pulled to the hand as by a magnet.** The flight is a thrown ball's; the hand is where it comes down.
- [x] **Not left at arm's length.** On his chest 0.32 s after the catch.
- [x] **Not an arm raised long before.** `oneHanded`.
- [x] **The defender's arm does not pass through him.** 0.97 m off at the nearest.
