# The title reels: tricks as compiled scenes

The title screen of the football and soccer versions shows one of ours doing the skill tree's signature moves
(`src/sports/stage/reel.js` says what a reel is: the order, the cuts, the ramp, the camera). A trick used to be keyed
places and drawn poses with the ball laid on a path of its own, which is how a roulette came to be shown whose foot
never touched the ball. Each trick is being rewritten as a **compiled scene of the motion core**
(`src/sports/motion/README.md`): its touches are real touches, its feet stay on their footsteps, and what makes it
that trick is measured. This file says how a trick is written now, and records each rewritten trick: its moments,
its numbers as measured, and its reference's "what it must NOT look like" list, item by item, with the picture that
shows it.

Rewritten so far: **roulette**, **sombrero** (soccer); and all eight of football's: **stiff arm**, **juke**,
**hesitation**, **one-handed catch**, **spin**, **hurdle**, **toe-tap**, **Hail Mary**. The other eight soccer
tricks are still the old kind, on the path marked LEGACY in `src/sports/stage/reelScene.js`, until each is
rewritten in its turn.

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
src/sports/football/stage/tricks/kinds.js   the reel's own throws, catches, hands-on kinds, feints and falls, and
                                            REEL, the catalogue
src/sports/football/stage/tricks/rules.js   handOnPad, ballInArm, onFoot, endsBack, cuts, bites, changesPace,
                                            isLate, oneHanded, spinsThrough, overruns, leaps, clearsHim,
                                            handsDown, toeTaps, thrownDeep, highPointed
src/sports/football/stage/tricks/compile.js compileTrick(script): a script may carry reactions of its own (`own`)
src/sports/football/stage/tricks/passer.js  stepsInto: a quarterback's stride into his throw, for the three tricks
                                            that have a throw
src/sports/football/stage/tricks.motion.js  registers reel.football.<key>
src/sports/football/stage/tricks.js         the list: trickOf(key, script, { seconds, at, shot, ramp })
src/sports/stage/reelShape.js               both sports' shapes: wayThrough, turnThrough, moments, writtenSteps,
                                            bouncingTo, and runThrough / pushedAcross (a run said by its pace and
                                            the pushes across his way)
```

All eight of football's tricks are compiled scenes. Nothing of football's is on the LEGACY path of `reelScene.js`
any more (soccer's other eight still are).

- **The ball is in a grip.** A carrier has `holds: [{ t: 0, grip: 'tuck', side: 'r' }]`: the ball is on his forearm
  against his ribs from the first frame to the last, and `ballInArm` holds it there. Into contact the other hand
  comes over it (`cover`) and comes off again (`tuck`). A catch is a catch kind, `secure`, then `tuck`. Nothing is
  pinned in front of a palm.
- **A run** is `runThrough({ speed: [[t, m/s], ...], across, from, end })`; a cut is `pushedAcross([[from, to,
  m/s²], ...])`: a push across his way for as long as a foot is down, under 9 m/s² (`root.accel`). Begin it about
  0.06 s before the plant foot lands and the planner puts that foot down outside him. Which foot that is follows
  the stride's phase: `style: { seed }` on the actor chooses the leading foot.
- **A step the script asks for** (`steps: [{ side, t, at: [x, z], yaw?, until?, pivot?, leap? }]` on an actor) is a
  mark for the step planner, as a kick's plant foot is: the strides before it are stretched or shortened to arrive
  on it. `pivot` (radians of heel) makes it a foot he turns on, on its toes (the spin). `leap: [leaves, lands]`
  makes it the foot he leaps from: it leaves the turf at the first moment, the stride's beat waits while he is in
  the air, his other foot comes down at the second, and his hips are thrown between the two as a body is (the
  hurdle, the receiver under the Hail Mary). `until` holds a planted foot down (the toe-tap's first foot).
- **A man laid over** (`over: true` in kinds.js) adds to what he is doing: the sell, a breakdown, a reach. With
  `legs: [from, to]` his legs are its keys' for that long: the hurdle's lead and trail leg, the toe-tap's dragged
  foot (the turf itself keeps a keyed boot on it and not in it). It is for a leg that is not a footstep: a planted
  foot it took would leave its spot. A fall takes him over: list it last. A tackler's scripted path must go on one
  waypoint PAST the moment his fall takes him, or he is stopping into it.
- **A fall of the reel's own** (kinds.js `FALLS`) is written when the core's does not fit how the man is moving:
  `stumbleDown` (carried on over his feet: knees, hands, chest), `diveLow` (a cut tackle from a crouch, head down,
  then up onto his forearms) and `ankleBreaker` (the core's `fallSide` with its last moments written again: he
  pushes his chest up and looks after the runner). A man who moves an arm after he lies has that hand planted
  (`plants`): an arm that is only laid on the turf can flip as its keys move. Asking the core for a get-up before
  its fall has ended lifts his hips while the fall is still settling (`react.rebound`) and pops the planted arm
  at the handover: write the fall's own last moments instead.
- **A man who throws steps into it** (`passer.js` `stepsInto({ at, face, thrown, end })`, spread into his actor:
  a way of his own, a third of a metre, and two steps his script asks for). His front foot is put down 0.52 m
  ahead a fifth of a second before the ball goes, his hips go forward over it, and his back foot comes through
  after. A stride of 0.68 m pulled his hips down to 0.66 m and stretched the skin to 138 %. Where the throw is
  soon after the scene begins (the one-handed catch, the toe-tap) the planner gives the back foot a short gather
  step first; it is on the turf as the ball goes.
- **The shot.** The title covers the left of the picture, so two players must come apart to the RIGHT of the hero
  or stay in front of him. From in front of the runner, a man ahead of him is on the side of the picture the
  camera is off to, and a man left behind him drifts to the other side. Two men who pass each other are one
  behind the other from somewhere: choose where (the spin: from a little to his left, the tackler is on the right
  all the way; the hurdle: in front, the man under him hides nothing). `shotCamera` and `inPicture` (reel.js) say
  where anyone is in the picture at a moment of a shot, at either size: tests/sportReel.test.js does that sum on
  the beat, and it is worth doing for the whole shot before looking at a strip. A shot may say any of its values
  again under `tall` for an upright window (`shotCamera` reads them in place of the laptop's): the Hail Mary's
  long lens left its quarterback a third of the size on a phone that every other trick's man is.
- **Look at it where it is shown.** A lean away from the lens, arms closing in front of a man seen from behind,
  a fall that begins a second of the title's slowed time after its cause: each passes every number and does not
  read. The reel's own camera at the moments of the shot is `node scripts/reel-shots.mjs --sport=football
  --only=<key> --moments=...` (seven seconds); what was changed by looking is said under each trick.
- **The skin.** `npm run sport:qa -- --scene 'reel\.football' --glb` holds every scene on the model's own skin.
  Arms straight up over a head that is tipped back are past what the football model's shoulders and neck stretch
  to (137 %): take a high ball a little out in front, and open raised arms into a V.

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
| 2.7 to 3.0 | The tackler pushes his chest up off the turf on the hand that broke his fall, his hips still down, and his head comes round after the runner |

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
- [x] **The defender does not fall as a board.** The reel's `ankleBreaker`: the core's `fallSide` (thigh, hip,
  then side and arm), and then he is not left lying as he fell: he pushes his chest up and looks after the runner.

Decisions. A cut is at most 9 m/s² in the core (a foot on grass gives more), so the cut is made at a pace he has
come down to: it reads by the sell, the drop and the planted foot. The plant is 18 cm outside the hips, not the
reference's 40 to 50: that is where a 7 m/s² push puts it. Mirrored so the tackler goes down on the side of the
picture the title leaves clear. He pushes himself up where the reference has him come up to a knee: he is seen
from behind, curled on his side, and for the last second of the shot a man who did not move read as a log.

## Hesitation (football)

Reference: §1.5. Script: `tricks/hesitation.js`; scene `reel.football.hesitation`, 3.0 s.

| t (s) | What happens |
|---|---|
| 0 to 0.85 | He sprints at 6.4 m/s |
| 0.85 to 1.40 | He comes down to 3.6 m/s on short, choppy steps (right 1.15, left 1.32, each 0.17 s after the one before and 0.5 to 0.6 m long, a little wider than a stride's); his trunk and head come up (to 0.03 rad back of upright, from 0.07 forward as he runs), his free arm swings low (the hand no higher than his chest), a small shimmy inside; the tackler, broken down five yards off, settles a beat later: chest and hips up, feet stopping |
| 1.48 | **The reload**: one hard step under him, the last of the short ones; hips down, trunk snapped forward |
| 1.5 to 2.25 | The burst back to 6.6 m/s, bending 0.88 m away from the man |
| 1.78 | The tackler starts again from flat feet, 0.28 s after the burst |
| 1.78 to 2.1 | He lunges with his near arm; the runner goes by 0.83 m off |
| 2.1 | He goes down over his front foot: hands and forearms, then his chest; a slide of 0.37 m |

| What | Asked | Measured |
|---|---|---|
| The slowdown | to 3 to 4.2 m/s, never a stop | 3.6 m/s |
| His steps as he slows | 2 or 3 short choppy ones, 0.15 to 0.18 s each, 0.5 to 0.7 m | three, 0.17 and 0.16 s apart, 0.63 and 0.51 m (`shortSteps`) |
| The burst | 6 m/s again within a second | 6.6 m/s by 2.3 s |
| The tackler | a beat behind both times | still coming at 1.6 m/s 0.2 s after the runner slows; at 0.34 m/s 0.2 s after he goes |
| Clear of him | 0.7 m | 0.83 m |
| Skin | 1.2 cm, 137 % | 0.5 cm, 124 % |

- [x] **Not a full stop; not a freeze.** 3.6 m/s at the slowest, his feet turning over.
- [x] **The defender does not slow with him.** `isLate`.
- [x] **Not full speed in one step.** 0.75 s from 3.6 to 6.6 m/s.
- [x] **Short choppy steps.** Three steps his script asks for (`steps`: the planner's own cadence follows his pace
  and would lengthen them in time as he slows), the last of them the reload; `shortSteps` holds them.

Decisions. His trunk comes UP as he slows and does not go back: the move's own lean is laid over what a man who
is slowing leans already, and 0.13 rad of its own made him a man with the brakes on (0.2 rad back of upright),
not one reading the field. The lens is in front of him, 7 degrees to his right (`az` -7 to -5): from 14 the
tackler, nearer the lens than he is, stood with his middle on the picture's right edge while he waited, half of
him cut off, on a laptop and on a phone. His free arm is low while he slows (`hesitate` lays 0.3 rad back
and 0.6 rad of opened elbow over the stride's own swing, which had the hand up by his face) and is cocked back
at the reload; the swing is not shorter, only lower: an `over` reaction adds to the stride's arm and cannot
scale it. The reference's camera is side-on (the change of pace is the move); from
there the title covers one of the two men.

## One-handed catch (football)

Reference: §1.6. Script: `tricks/onehand.js`; scene `reel.football.onehand`, 3.6 s.

| t (s) | What happens |
|---|---|
| 0 to 1.7 | He runs his route at 7 m/s, a man on his inside hip |
| 0.85 | The quarterback, fifteen yards behind the catch, steps into it and lets it go at 14.2 m/s |
| 1.7 to 1.9 | The reach: late, his right arm to its full length |
| 1.90 | **The catch**: 2.02 m up, in the right hand, the ball coming down at 14.1 m/s; the man behind reaches a forearm short |
| 2.08 to 2.22 | Brought down onto his chest, the other hand coming over it |
| 2.30 | Tucked high and tight in the right arm; the man behind has lost a stride (0.85 m back, 0.9 m to his left) and dives across at his heels |
| 2.70 to 2.8 | He comes down 1.2 m back and 0.3 m to the side, his hands where the heels have just been, and slides 2.3 m through the receiver's wake |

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
- [x] **The defender's arm does not pass through him.** Hips never nearer than 1.2 m; the dive comes down behind
  his heels (1.2 m back), not beside his feet.

Decisions. The man behind dives AT him. He ran on a metre to the receiver's left and dived straight ahead: on the
title, a man throwing himself on his front beside another for no reason. He now loses ground once the ball is
caught (1.3 m/s slower by the dive) and comes across at 1.3 m/s, so the dive, which carries him the way he is
going, lands at the heels. The reference's wrap from behind that slides down the receiver's back is hands laid
on a man who is pulling away: not written.

## Spin (football)

Reference: §1.2 and §4.2, on the reference's own side: the tackler comes from his front left, he turns to his right
with his back into the man and comes out on his right. Script: `tricks/spin.js`; scene `reel.football.spin`, 3.1 s.

| t (s) | What happens |
|---|---|
| 0 to 0.62 | He sprints at 6.4 m/s, the ball tucked in his right arm, eyes on the tackler |
| 0.62 to 1.2 | The gather: down to 3.5 m/s, his hips coming down 12 cm, his trunk forward over them |
| 1.10 | **Both hands**: the left hand comes over the ball (`cover`) |
| 1.20 | **The plant**: the left foot, the one nearer the man, comes down on its toes, turned into the spin; his head goes round ahead of his shoulders |
| 1.47 | The tackler's near hand is on his back (`tackle.slides`, 2.4 cm) |
| 1.48 | **His back is to the tackler** (0.06 rad off him, 0.84 m away); the right foot has come round behind him and is the foot he turns on |
| 1.56 | They are level, 0.72 m apart at the nearest; the tackler's near arm has been knocked up and back, folded |
| 1.62 to 1.88 | The tackler's arms close on where he was, and are flung out from his sides as he goes over his feet |
| 1.74 | He is off the man; the left foot comes round and lands (the shot's beat) |
| 1.88 to 2.7 | The tackler, carried on over his feet, goes down: shins at 0.18 s, hands at 0.35 s, chest at 0.63 s, a slide of 0.36 m |
| 1.93 | Round: he faces up the field again, 0.74 m to the right of his line, 2.6 m on from the plant |
| 2.25 | **One arm again**: the left hand comes off the ball (`tuck`), and he drives back up to 6.3 m/s |

| What | Asked | Measured |
|---|---|---|
| The turn | about 360°, one way, never more than about 450° | 6.24 rad, only ever to his right |
| Through the turn | 1.5 to 2.5 m on; never a stop | 2.6 m; never under 3.3 m/s |
| Out | 0.5 to 1 m to the side of his line | 0.74 m to his right |
| His back to the man | as the contact is made | 0.06 rad off him at 1.48 s, 0.84 m away |
| Feet | one pivot, then the other: never both planted turning | left 1.20 to 1.38, right 1.48 to 1.63, left 1.74 to 1.98, each on its toes, one at a time |
| The ball | covered by both arms through the turn | `cover` from 1.10 to 2.25; right arm every moment |
| The tackler's hand | on his back, not through him | palm 2.4 cm from it at 1.47 s; forearm never in the ball |
| The tackler after | carried 1 to 2 m on, then a forward fall | 1.3 m on his feet and 1.1 m going down; knees, hands, chest; lies at rest |
| A planted foot | travels under 2 cm | 0.0 cm |
| Skin | 1.2 cm, 137 % | 0.0 cm, 133 % |

- [x] **Not a top spinning in place.** `spinsThrough`: 2.6 m covered in the turn, 3.3 m/s at the slowest.
- [x] **Not both feet planted, turning like a skater.** Three stances, one foot at a time, each a pivot on its
  toes (`steps` with `pivot`).
- [x] **Not upright.** His hips are 12 cm down and his trunk 0.24 to 0.28 rad forward through the turn.
- [x] **No arms flung out; the ball not held away.** `cover`: the left hand is on the ball from 1.10 to 2.25.
- [x] **Not more than about 450°.** `turnTotal`: 6.24 rad.
- [x] **The head does not lag the shoulders.** `spin.turn`: the head is 0.6 rad ahead at the plant and has found
  the field again while his body is still coming round.
- [x] **It starts within a yard of the defender.** 0.84 m at 1.48 s (`overruns`, `near`).
- [x] **The defender's arms do not pass through him.** `tackle.slides` puts the near palm on his back; `wraps.air`
  then folds that arm out of the way of his ball side as it comes round (`grip.inside` is held at 240 Hz).

Decisions. The path turns a body at 9 rad/s at the most, so the whole turn takes 0.73 s by the script and is eased
in and out beyond that (the reference's 0.35 to 0.5 s is its own unverified figure). Not mirrored: two men who pass
each other are one behind the other from somewhere, and from in front of him and a little to his LEFT (`az` 2 to
12, 3.0 to 2.2 m up) the tackler is on the right of the picture from the moment he enters it until he lies on the
turf, at both sizes. The beat is the moment he is off the man (1.74), not the half turn: before they are level the
two are in line from any camera in front of him. The tackler's fall is the reel's own `stumbleDown` (he is carried
on; the core's `drivenDown` plants his hands where a standing man's go, and a man who is moving ends with them
under his chest). From that lens he is seen from behind: his lean over his feet and his arms closing on the air
in front of him did not show, and with his knees giving at 2.05 s he ran on upright for a second of the title's
slowed time and then dropped. So his arms are flung out from his sides after they close on nothing (they show
from behind), and his knees give at 1.88 s, 0.4 s after his hand was left on the runner's back (the reference has
him carried on for longer; it is not looking at him from behind).

## Hurdle (football)

Reference: §1.3 and §4.3, and D14: the man he goes over has already left his feet. Script: `tricks/hurdle.js`;
scene `reel.football.hurdle`, 3.3 s.

| t (s) | What happens |
|---|---|
| 0 to 1.35 | He sprints at 6.8 m/s, the ball tucked in his right arm, no stutter in his stride |
| 0.95 | The tackler goes low (`cut.low`): his hips and his shoulder come down, his arms go out low, his head goes down |
| 1.25 | The tackler leaves his feet, low and head down (`diveLow`) |
| 1.35 to 1.47 | **The take-off foot**, the left; as it leaves the turf the nearest of the tackler is 2.2 m ahead of his hips |
| 1.40 | The tackler's hands are on the turf; his feet are up behind him |
| 1.47 | **He leaves the turf**: the right knee drives up and the leg goes out ahead of him, a little bent; the left leg folds, its knee out to the side; his free arm reaches forward across him |
| 1.55 to 1.61 | The tackler's forearms, then his chest, come down: he is a seventh of a second into the runner's leap |
| 1.77 | **Over the man**: his hips are 43 cm higher than he runs; the tackler slides under him on his chest (the shot's beat) |
| 2.07 | **He lands** on the right foot, 4.1 m from where he left the turf, his hips 1.3 m past the tackler's feet; the knee gives and the trail knee comes through |
| 2.34 | The next stride, and he runs on at 6.2 rising to 6.8 m/s |
| 2.45 on | The tackler, at rest after a slide of 0.79 m, comes up onto his forearms with his head round after him |

| What | Asked | Measured |
|---|---|---|
| In the air | about 0.6 s | 0.60 s, no foot on the turf |
| His hips | 0.4 to 0.5 m up | 43 cm |
| Ground covered | 3.6 to 4.2 m; under 5 | 4.1 m |
| Take-off | about 2 m before the man, never under 1 | 2.2 m short of the nearest of him |
| Landing | 1.5 to 2 m past him | 2.25 m past his hips, 1.3 m past the last of him |
| Clear of him | nothing of his legs or seat on the man | 17 cm at the least, on both men's skin (`clearsHim` asks 10) |
| The tackler at take-off | a hand on the turf, off his feet (D14); still in his dive | hands down at 1.40 s, 0.07 s before the runner leaves it; his chest is not down until 1.61 s |
| The tackler's fall | hands and forearms, then chest; a slide of 0.5 to 1 m | hands 0.15 s, forearms 0.30 s, chest 0.36 s, 0.79 m |
| The ball | locked in the same arm | right arm, every moment |
| A planted foot | travels under 2 cm | 0.0 cm |
| Skin | 1.2 cm, 137 % | 0.4 cm, 113 % |

- [x] **Not a vertical jump with no forward travel.** `leaps`: 4.1 m covered.
- [x] **Not a body floating in a frozen pose.** His hips are a thrown body's arc (`steps.js` heights) and both
  legs move through the air: lead leg out and down, trail leg folded and driven through.
- [x] **Not taking off under 1 m from him or sailing over 5 m.** 2.2 m; 4.1 m.
- [x] **Not a stiff-legged landing.** The landing is a footstep of his stride: the knee gives 7 cm (`hurdle.over`).
- [x] **The ball not lifted overhead or held out.** `ballInArm`.
- [x] **No feet or knees through the defender's back.** `clearsHim`, on the skin, 60 times a second.
- [x] **The defender not standing upright as he is jumped.** `handsDown`: he has left his feet and has his hands
  on the turf before the runner leaves it.

Decisions. A leap is a STEP of his stride, not a reaction: a reaction ends a man's own path, and he has to land
and run on. The take-off foot is a step his script asks for with `leap: [leaves, lands]`; the stride's beat waits
while he is in the air, and his other foot comes down as he does. His legs in the air are the move's own
(`hurdle.over`, `legs`). The shot is low and in front of him, from his right round to his left (`az` -42 to 24): a
side profile, the reference's camera, puts the tackler under the title on a laptop either before the hurdle or
after it. The tackler does not get up: the core's `getUp.front` pops his left arm as it takes him from a prone
fall (148 rad/s, whenever it starts); he comes up onto planted forearms instead. He is still in his dive as the
runner leaves the turf: written to be flat on his chest by then (he left his feet at 1.20 s and was down at
1.47 s), he was a man lying on the turf whom the runner leapt for no reason. He now leaves his feet at 1.25 s,
head down, and is a third of a second in the air (`diveLow` `air` [0.03, 0.36], `heights` [0.72, 0.24]), so his
hands have the turf before the take-off, which is the rule book's line, and the rest of him comes down under the
leap. He dives from 4.15 m up the field: from 4.45 m he lay 0.3 m further on and the runner's legs came down
10 cm over his heels.

## Toe-tap (football)

Reference: §1.7. Script: `tricks/toetap.js`; scene `reel.football.toetap`, 4.0 s. It is the finisher: it ends every
run of the reel. It is at the sideline on his LEFT in the corner of the end zone
(`at: [GOAL_X + 5 yd, TOETAP_LINE - SIDELINE_Z]`): the line and the white beyond it are on the side of the picture
the title leaves clear.

| t (s) | What happens |
|---|---|
| 0 to 1.55 | He runs his fade at 7 m/s, angling out to the line at 1.28 m/s, the man covering him on his inside hip, a stride behind |
| 0.75 | **The throw**, by the reel's quarterback, 15 m back and inside, stepping into it: it leaves his hand at 12.0 m/s |
| 1.55 to 2.3 | His last strides shorten: down to 4.4 m/s |
| 2.30 | **The catch**: both hands, 1.84 m up and 0.3 m out towards the line, his shoulders turned out to it and his trunk leaning out after it (0.31 rad); his hips are 0.38 m inside the line |
| 2.38 to 2.61 | **The first foot**, the left: the boot's edge 9 cm inside the white, and it stays there |
| 2.44 to 2.64 | **The drag**: the right foot's toe, pointed straight down, is laid on the turf behind him and scrapes along it inside the line while his hips go out over it and his trunk falls out after them (0.46 rad, 26°, from 2.46 to 2.62; the shot's beat is 2.50) |
| 2.59 | His hips cross the line |
| 2.60 | The ball is at his chest in both hands (`secure`) |
| 2.90 | **Out**: the right foot comes through and lands beyond the line |
| 3.30 | The ball is put away in his left arm (`tuck`); he has slowed on the white and turns back to the field |
| 3.72 | His free arm goes up: it is a touchdown |

| What | Asked | Measured |
|---|---|---|
| The order | catch, foot, drag, out | 2.30, 2.38, 2.44 to 2.64, 2.90 (`order`) |
| The first foot | inside the line, never on the white | the boot's left edge 0.45 to 0.46 m against a line at 0.55 m, for all of its 0.23 s |
| The dragged toe | on the turf, pointed, 20 to 40 cm | on the turf for 0.21 s, toes straight down, about 0.7 m, inside the line (its left edge 0.16 to 0.28 m) |
| No boot on the white | before both have been down | none (`toeTaps`, on the boots' skin) |
| His weight | outside his feet at the catch; he does not stop at the line | trunk 0.31 rad out at the catch and 0.46 rad through the drag; hips over the line at 2.59 s, 0.38 m beyond it at 2.90 s, 0.8 m by the end |
| The hands | on the ball as it is caught | 0.2 cm |
| The ball | his from the catch to the end | caught, at his chest by 2.60, in his arm from 3.30 |
| The man covering him | a forearm short | never within 1.3 m of him |
| A planted foot | travels under 2 cm | 0.9 cm |
| Skin | 1.2 cm, 137 % | 0.0 cm, 135 % (at the catch) |

- [x] **Neither foot on the white line.** `toeTaps`: the planted boot and the dragged boot are both held inside
  it on their own skin.
- [x] **No feet hovering above the turf, no toe sinking into it.** The dragged boot's lowest point is within
  half a centimetre of the turf from 2.44 to 2.64 (the turf itself keeps it there: `feetOffTurf` on the skin).
- [x] **He does not look at his feet before he has the ball.** `catch.sideline`: his head is back and turned
  out to the ball until it is in his hands.
- [x] **No feet down before the catch.** The plant is 0.08 s after it.
- [x] **Not two flat-footed steps.** The second foot is not a footstep at all: its leg is the move's own
  (`toe.drags`), toes straight down.
- [x] **Not a vertical body that stops at the line.** His trunk is 26° out of upright through the drag, his
  hips are over the line as it ends, and he goes on 0.8 m on to the white.

Decisions. He steps out and does not fall: a man who falls with the ball in his arm lands on it (the fall's
planted hand is the arm that holds it). The shot is low and in front of him but a little to the FIELD's side of
the line (`az` -24 to -14): from on the line itself, the replay's angle, the corner's pylon stands in front of his
feet. The drag is about 0.7 m, not the reference's 20 to 40 cm (its own estimate): at the pace he has (4 m/s) a
toe laid on the turf goes with his hips for as long as it is down. The throw is 12.0 m/s from 15 m: the passer stands near the way the
receiver is running as he catches it, because a ball that came from wide of that line turned the receiver's trunk
faster than a trunk turns (`limits.twist`). The catch's palms are close together under the ball's nose (`spread`
0.45): a ball that drops in from behind him goes through the fingers of hands laid further round it. The lean is
what makes it a toe-tap on the title: at 0.22 rad (a hand's breadth at his head) it was a catch by an upright man
and a step out. It is 0.31 rad as the ball is his and 0.46 rad through the planted foot and the drag; the catch's
`meet` is not moved out with it (0.42 m out stretched the skin to 142 %: at 0.3 m it is 135 %).

## Hail Mary (football)

Reference: §1.8 and §2.4, in ONE shot (D18). It is the quarterback's move, so he is the hero: the shot stays with
him, and the catch is seen thirty metres away. Script: `tricks/hailmary.js`; scene `reel.football.hailmary`, 4.4 s.
He sets 26 m short of the goal line (`at: [GOAL_X - 26, 2]`), so it comes down 5 m into the end zone.

| t (s) | What happens |
|---|---|
| 0 to 0.43 | He is set: feet under him, the ball in both hands at his chest, eyes downfield |
| 0.43 to 1.0 | **The draw**, longer than a throw's: the ball goes back behind and below his ear; his back shoulder comes down and his front arm points high |
| 0.56 to 0.96 | **The stride**: his front foot comes off the turf and is put down 0.52 m ahead of him; his hips go forward over it (0.33 m in all) and 11 cm down |
| 1.0 to 1.15 | **The launch**: hips, then trunk, then arm, over the top |
| 1.15 | **It leaves his hand** 2.0 m up, going up at 47° at 17.3 m/s (the shot's beat) |
| 1.15 to 1.57 | He follows through to the other hip, his back foot comes through and lands beside the front one, and he watches it |
| 1.15 to 3.70 | The flight: 2.55 s, 10.0 m up at its highest, 30.1 m down the field |
| 3.18 to 3.72 | One defender goes up for it too early, off his right foot, and is coming down as it arrives |
| 3.34 to 3.94 | The receiver goes up off his left foot: 0.48 s in the air |
| 3.70 | **The catch**, at the top of his leap, 2.24 m up and out in front of him, in both hands, a man 1.1 m to one side of him and a man 1.3 m to the other |
| 3.76 | The other defender reaches, late |
| 3.92 | The ball is at the receiver's chest (`secure`); he lands and slows |
| 4.12 | The quarterback's arms go up |

| What | Asked | Measured |
|---|---|---|
| The release | 40 to 50° above the level, at about 2.0 to 2.3 m | 47°, 2.02 m |
| The hand as it lets go | going the ball's way within 20°, at its speed within 30 % | 15° off, within 1 % |
| His feet | a stride into it; the back foot through after | the front foot down 0.19 s before the ball goes, 0.52 m ahead; the back foot leaves as it goes and lands at 1.57 s |
| The flight | a moonshot, not a line drive | 10.0 m up at its highest, 2.55 s |
| How far | as far as he can throw it | 30.1 m (33 yd) at 17.3 m/s |
| Where | under 5 yd deep in the end zone | 5 m into it |
| The catch | high-pointed, both hands, out of a crowd | 2.24 m up, no foot on the turf, both palms on it, two defenders within 1.3 m |
| The crowd | nobody through anybody; not in time with each other | 1.1 m and 1.3 m apart; leaps 0.16 s apart and one man who does not leave the turf |
| The ball | never snaps into a hand | thrown from a grip, caught by hands that give, secured 0.22 s later |
| A planted foot | travels under 2 cm | 0.1 cm |

- [x] **Not a flat line drive, not a ball dropping straight down.** `thrownDeep`: 47° up, 10.0 m at its highest.
- [x] **Not a lone receiver.** `highPointed`: two defenders within 1.3 m of him as he takes it.
- [x] **Not everyone jumping in time, or standing still.** All three run under it; one leap is 0.16 s before the
  other, and the third man reaches late from the turf.
- [x] **No bodies through each other.** `roundSide`, both defenders, the whole scene: never nearer than 0.6 m.
- [x] **The ball does not snap into the catcher's hands.** The core's catch: late hands, a give, brought in.
- [ ] **The ball does not pass through a hand without deflecting.** There is no tip: the reference's deflected
  ball and trailing catcher are not written. The early defender's hand is never within 0.9 m of it.

Decisions. One shot, so the choice is what it stays with: the quarterback's throw is the thing of his that can be
seen whole, and it is his skill on the tree. The lens is long and well behind him (`dist` 15.5 to 16.5 m, 17°),
over his throwing shoulder, so the three men under the ball are in the picture beside his shoulder; the ball goes
out of the top of it and comes back. On a phone that lens left him a tenth of the screen high, a third of what
every other trick's man is: there it comes in to 6.4 to 7 m (the shot's `tall`), and the catch is still in the
picture, at its right. 30 m at 17.3 m/s is what the rig's arm gives a throw that the checker holds
(the upper arm under 66 rad/s, the hand at the ball's own speed as it lets go): the reference's 45 m wants 21 m/s.
The release is with the arm not quite straight: a hand at the end of its reach has nowhere left to go and was
doing half the ball's speed. He steps into it (`passer.js`): a man who throws from feet that never leave the turf
throws with his arm alone. He is still set (an act) until he moves; the stride is a short way of his own and two
steps his script asks for, half a metre long (see "A man who throws" above). The
clock ramps less round this beat (`ramp` 1.3) so the catch, late in the shot, is not hurried past. The receiver
takes it out in front of him, not straight over his head, and the quarterback's arms go up in a V: arms straight
up stretch the model's shoulders further than its skin goes (`skin.stretch`).
