# Football and soccer motion: the system, the decisions, the numbers

The football and soccer versions show athletes on a stage: the title reels, the match preview, Gear, the drills.
Their motion used to be drawn poses switched by the play's data, with the ball laid on a path of its own. This is
the system that replaces it, built because of what was seen on the screen: a roulette whose foot never touched the
ball, a football hovering in front of a hand, a run that read as goofy, bodies sinking through the turf, a
stiff-armed defender tipping over backwards in the air like a board.

`src/sports/motion/README.md` says how a scene, a touch, a grip and a reaction are written and checked. This file
says what the system is, what was decided and why, what it costs, and what is known not to be right yet.

## What it is

A scene is **data** (a script: who is where when, which touches happen, who is hit). It is **compiled once**
(`compileScene`): each athlete's path becomes a track and his footsteps a plan; where each touch happens and what
the ball does between touches is worked out; each touch's body clip is posed backwards from its contact. It is then
**sampled** at any moment (`sampleScene`) into a frame made once: every athlete's place, facing and pose, and the
ball. Sampling keeps nothing and reads no clock, so a moment is the same picture every time, a still (Reduce
motion) is simply one sample, and node's tests sample the very scene the stage draws. On the stage a **performer**
(`src/sports/stage/perform.js`) puts the frame on the rigs and the ball; it holds no motion logic.

Order of work for one athlete at one moment (`actor.js`): his root from his track; his body from his gait while he
moves and from his act while he stands; each layer's say over his hips (a kick's hips, a reaction); his legs put on
their footsteps for those hips, so a planted foot stays on its spot whatever a kick does to the pelvis; each
layer's say over his limbs (the kicking leg on the ball, a hand on a pad, the arm of a grip); a fallen body rested
on the turf.

### The parts, and the idea in each

- **A run is footsteps** (`steps.js`, `gait.js`, `cycles.js`). The stride's phase goes on with the ground covered,
  a foot lands where the stride has it (moved by how he is speeding up or turning: a body that changes speed leans,
  and its feet land away from where it wants to go) and is pinned there until it leaves. Skating is not corrected
  after the fact: a planted foot is a number in the plan. A stride for a speed is made from how people run (the
  reference's step, contact and flight by speed, the knee at touchdown, mid-stance and toe-off, heel recovery, knee
  drive), not drawn.
- **A touch is posed from its contact** (`touch.js`, `hands.js`). The named surface of the boot (inside, laces,
  sole, outside...) or the palm is put on the ball's surface at the moment the scene says, facing its middle; the
  wind-up and follow-through are joint angles from that pose; the joint speeds at the contact are set so the surface
  moves as fast as the ball then leaves. A sole that drags a ball is on its top for the whole drag.
- **The ball is closed form** (`ball.js`): rest, roll, flight with its bounces found at compile time, pushed, dragged
  under a sole, riding a surface, held in a grip. Its turn is carried: it rolls as far as it goes.
- **A held football is in a grip** (`grip.js`, `football/motion/grips.js`): a place and a turn on the forearm (whose
  hand is one piece with it) or the chest, the holding arm's own angles, the second hand on the ball. The numbers
  are searched for on the model's own skin, not set by eye (`scripts/sport-grips.mjs`).
- **A blow goes through a body in order** (`react.js`): the struck part, the head a moment later, the hips driven
  off their own way, catch-steps that are real steps, the seat and a hand down, a rock, a slide, a settle; never a
  rigid turn about the feet.
- **The turf is solid** (`body.js`, `src/sports/stage/ground.js`): a fallen man's trunk, head and legs rest on it in
  the scene itself; an arm the pose leaves under it is turned up onto it on his real skin where he is drawn.
- **The checker measures the scene that will be seen** (`check*.js`): gaps, facings, boot speeds, pins, the turf,
  limb speeds, the ball's own physics, nothing of anybody inside the ball, each move's own rules.

## Decisions

| Decision | Why |
|---|---|
| Scenes are data compiled to a frozen performance and sampled statelessly | A still is a sample; node tests the real thing; the same picture at any size and after any resize |
| The pure skeleton (`rig.js`, `rig.data.js`) is measured from the models and held to three.js within a micrometre | Contacts, the ground and grips are computed where the picture has them, without drawing |
| Football grips are fitted to the football **model**; the box figure (drawn only when a model fails to load) is held only to "nothing inside the ball" | The padded chest and the box chest differ by centimetres either way; one table cannot sit on both |
| A tucked ball's middle is 26 cm up the forearm, not half a ball (the first design's 17) | The rig's forearm and hand are one rigid piece 38 cm from elbow to palm and the ball is 29 cm: this is what puts the palm on the nose. A tighter elbow closes the back point against the upper arm |
| What has to be on the ground is put there (`plant.js`): a reaction names its plants, and each hand and heel is solved onto the turf for the body as it is; any other arm the keys leave under the turf is laid on it | Keys cannot say "this hand is on the grass" for three figures. Keyed arms hung 17 cm under the turf and reached it 190 ms before the seat; a keyed foot under the turf lifted all of him 11 cm as he sat down |
| A fallen man lies on his trunk, head, thighs and shins; a man going down is never held up on a foot (one the keys leave under the turf folds up onto it); on his feet nothing lifts him | Counting a foot left a man "lying" on it with his seat 11 to 16 cm up. Counting a foot only when its leg lay flat (for a keeper's ankle-first landing) made 10 to 16 cm pops as a foot went from not counted to counted |
| A planted leg's knee is placed by the foot's own sideways axis, easing from the knee its stride had | The gait's leg places the knee by the toes, which lie along the leg's own line under a man sitting behind his feet: kept as long footsteps through the sit-down, the knee flipped at 290 rad/s |
| A fall starts from where the blow finds him: its heights and its trunk are offsets from its first key's, and every channel it sets is set from the first key on | A key's height lifted a committed tackler's hips 14 cm as the blow landed; a turn of the head and a roll written into the last keys were in him 0.08 s after it (a curve holds its first value before its first point); a runner's turned shoulders stayed frozen in a man lying on his face |
| A man struck and driven back at a slant is turned to it (up to 0.9 rad in 0.45 s) | Driven 34 degrees off his own back with his feet left behind, his legs crossed under him |
| `grounding(rig, { skinned: true })` (`stage/ground.js`, additive): a man whose own skin has nothing under the turf is left exactly as posed; the performer and the checker's probe use it | The stage's probes go rigidly with the one joint that holds most of them: at a folded hip they sit 1.5 to 2.7 cm lower than the skin, and a correctly seated man was lifted that far. Resting the scene higher to match would have floated him to make a check pass |
| A man sitting down behind his feet has his hands beside his hips, his heels where they last stepped, and his hips tipped back under him | Hands under the shoulders of a trunk leaning back took the shoulder 100 degrees back, and a seat folded onto its heels folded the hip 107 degrees: together 172 to 198 % skin stretch where 137 is allowed |
| A man who dives leaves the turf as he ran and turns over in the air at one rate (about 3.5 rad/s), his feet trailing low | A dive written leaning from its first key was snapped 39 degrees over in 0.06 s (the chain takes its first key's hips in a twentieth of a second), level at hip height by 0.16 s with his feet 60 cm up, and then fell flat: a rigid tilt in the air, which is what a thrown body cannot do |
| The juggle meets the ball on the top of the toes 60 cm out, on a leg that reaches for it | 36 cm out the shin and the lifted knee stand in the ball's way down and up (6 and 14.6 cm inside it); out there the shin leans back from it |
| The proof scenes' fallers are struck on the move | The references ask a set man's first catch-step at about 0.3 s, a moving one's at 0.08 to 0.15: a hard shove on a set man is another fall |
| A track's `across` is to his LEFT positive | It was documented so and computed to his right; the lean that read it tipped every trunk out of its turn |
| The stride's beat (2.4 to 4.8 steps a second) is held on plain strides only | The steps into and out of a touch are stretched and shortened to put a foot beside the ball, as a player's are; they are judged on the touch's sheet |
| `analyse(perf, { hz, rig })`: the models come in as a probe the tools make | `check.js` stays pure; `--glb` is the tool's flag |
| `SKIN_P99_LIMIT` is per model (football 1.37, soccer 3.51) | Each is the worst of the motion that model shipped with; one number for both would hold football to nothing |
| The cut scenes lean about 0.5 rad at 5.5 m/s² | A body on a curve leans as a whole by atan(a/g); the reference's 10 to 20 degrees is a quick cut's tilt |
| A hand's facing on a ball is held to 45°, a boot's to 25° | A palm can only face ways square to its forearm |
| Going from grip to grip the ball stays in the first grip until the taking hand is on it, then rides that hand's own forearm (fitted when the scene is compiled, after every layer that poses the arm) | Carried on a line between the two places it floated for 0.1 to 0.15 s with no palm within 8 cm, and went 14 cm into the trunk on the way to the throwing hand |
| A throw draws the ball into the throwing hand as that hand first moves, and the hand goes out round the shoulder and a helmet's breadth from the head | The hand left the ball at the chest and the ball followed it later; straight up from the chest it went through the shoulder pad and the helmet |
| A throw is let go up and out from the shoulder with the arm nearly square to the throw, and the checker measures a release's hand (`contact.transfer`: within 20° and 30 % of the ball) | Let go out in front on a straight arm, the hand would have to go out along the arm as fast as the ball leaves: it went at 10 m/s, 17° off, where the ball left at 14.3. Now 14.1 m/s, 1° off, from 1.90 m (he is set, knees bent), and the ball no longer passes through the side of his helmet |
| A palm is laid flat on the ball: square to the ball's own skin (a football's leans up to 24° from the line to its middle), on the place nearest the one asked for that the forearm lets it lie on (no further than 40° round the ball); a palm that cannot lie flat even there rests the hand's edge on the ball (lifted 3 cm at most) | A hand is one piece with its forearm, so its palm faces only ways square to the forearm. Put on a place that faces another way, the hand lay across the ball's skin with its edge 2 to 3.5 cm inside it for the whole of a catch |
| After a catch the second hand stays on its own place of the ball, and coming into a two-handed grip both palms slide over the ball from where they were to where the grip has them, as his body sees it while the ball turns under them | The second hand followed where the catch meant to take the ball, not the ball: it came 7 to 10 cm off for a tenth of a second as the ball went to his chest, then came back |
| A catch's `bring` is a place on his chest (written from the feet of a man standing upright), the ball is never brought nearer his chest than that place, and hands that no grip takes the ball from keep it there | In his own frame it took the ball 8 cm into a crouching keeper's throat; and with no grip to go to, the catch let go after a quarter of a second and the ball rode out to his side on one forearm |
| A receiver who runs away from the thrower catches over his shoulder in a basket (`core.touch.throwCatch`); the diamond is for a man who faces the ball (`core.touch.catchDiamond`) | A diamond in front of the chest of a man running away has the ball come through his helmet to get there |
| A struck ball comes up to the speed it leaves at at once (`STRIKE_S` 0.0005 s, was 0.01) | A boot and a real ball are together for a hundredth of a second, the ball flattened 2 to 4 cm against the boot. This ball does not flatten: while it took that long to get going the boot, already at its full speed, went 5 cm into it for a frame after every pass and shot |
| A sole that stays on the ball steps onto its top from where the foot stands and off it again, lifted 14 cm over the straight way (`touch.js` `soleStepInto`); the leg's wind-up keys are not used for it | Taken to the ball's top by its keys the foot went 3.7 cm through the ball's side on its way up, and 6.3 cm through it coming down from where the drag had begun |
| A ball that a sole has dragged goes on the way it was dragged | With only a speed given it was let go the way he faces: dragged back, it rolled forward again |
| A touch in stride with nothing said of where the ball goes knocks it on 1.28 times as fast as he runs, and the outside of the foot comes at the ball turned in 32 degrees | Left at his own speed, the boot that had just touched it ran on into it (10 cm, after the last touch of every run with the ball); turned in 27 degrees the toe cap met the ball 10 ms before the outside of the foot did |
| The lift is a dab (the knee bending a little as the hip lifts), not a swing through | To give the ball its 6.7 m/s upward a leg swinging through went at 13 m/s, and the shin ran 3.9 cm into the ball it had just lifted |

Merged into `fix14/ball-motion` for this work: `fix16/mocap` v2 (`ab2a3e0e`: the CMU clips at the speed they were
done; its files are untouched) and `origin/main` `ec6a2713` (fix15: the hip seam and `ground.js`).

## The references

Every figure in the code comes from one of three written references, kept in `references/`:

- `references/locomotion.md`: running by speed (step, rate, contact, flight; joint angles at touchdown, mid-stance,
  toe-off and in swing), accelerating, jogging, backpedal and shuffle, the carry, cuts, falls, getting up, contact
  reactions, ground contact, with its sources.
- `references/football-moves.md`: the carry and ball security, the reel's moves (juke, spin, hurdle, stiff arm,
  hesitation, one-handed and toe-tap catches, the Hail Mary), snap, drop, throw, handoff, catching and tucking,
  tackles and misses, the kicking game.
- `references/soccer-tricks.md`: each trick (around the world, rainbow, roulette, sombrero, elastico, step-over,
  croqueta, panenka, rabona, scorpion) as which foot and which surface does what in what order, dribbling touches,
  first touches, passes and shots, the goalkeeper, the beaten defender.

## What it costs

Measured on the machine this was built on (an Apple-silicon Mac, node 24, Chrome).

| | Before (`bf99e1b3`) | After TASK 1's build |
|---|---|---|
| `football` chunk | 236.71 kB (90.50 gzip) | 316.93 kB (116.94 gzip) |
| `soccer` chunk | 298.78 kB (114.10 gzip) | 379.00 kB (140.60 gzip) |
| `drillscenes` chunk | 102.10 kB (40.68 gzip) | 102.10 kB (40.68 gzip) |
| `index` (basketball and the shell) | 2,087.34 kB (687.06 gzip) | 2,087.34 kB (687.06 gzip) |

The shared core is copied into each sport's chunk: about 80 kB (26 kB gzip) each, most of it the measured skeleton
and skin. Nothing of basketball changed (`tests/golden.test.js`; no protected file is in the diff).

- **Compile**: a pitch of 22 (`core.play.crowd`) in about 5 ms (budget 15).
- **Sample**: that pitch in about 0.06 ms a frame (budget 1.0). A thousand frames leave nothing on the heap; a frame
  throws away about 15 kB (numbers boxed on their way through), which `tests/sportMotionPerf.test.js` holds under 40.
- **Browser frame times before any change** (1366x768, three runs, the middle one; work per frame, median / 95th
  percentile): title football 1.0 / 1.4 ms, title soccer 0.8 / 1.2, Overview football 1.3 / 1.9, Overview soccer
  1.1 / 1.5; frames 16.7 ms apart. The shipped pages still run the old motion after TASK 1 (no play carries a
  compiled scene yet), so these are also today's.
- **Skin**: `SKIN_P99_LIMIT` is the worst 99th-percentile edge growth of each model's skin over the motion shipped
  before this (every role of every trick of both reels, every actor of both previews, 30 times a second): football
  1.363 (the one-handed catch's defender), soccer 3.509 (the goal celebration, both arms straight up: the play's
  median is 0.63).

Baselines are recorded in the build's scratch file `t1-baseline.json` and repeated here so they outlive it.

## How the run measures today

`strideNumbers` on the steady proof scenes (`tests/sportMotionGait.test.js` holds the ranges):

| | Jog 3.0 m/s | Run 4.5 | Sprint 7.5 | Reference |
|---|---|---|---|---|
| Steps a second | 2.72 | 2.98 | 3.89 | 2.78 / 3.06 / 4.03 |
| Step (m) | 1.10 | 1.51 | 1.93 | 1.08 / 1.48 / 1.89 |
| Foot down (s) | 0.267 | 0.201 | 0.124 | about 0.27 / 0.21 / 0.12 to 0.135 |
| Both feet off (s) | 0.100 | 0.134 | 0.133 | about 0.08 / 0.12 / 0.115 to 0.14 |
| Hips rise and fall (cm) | 6.0 | 5.0 | 3.5 | 7.2 to 7.8 at a jog; 3 to 6 at a sprint |
| Knee as the foot lands (rad) | 0.61 | 0.56 | 0.60 | 0.25 to 0.28 jogging; 0.58 to 0.61 sprinting |
| Heel fold in swing (rad) | 1.98 | 2.06 | 2.31 | 1.90 to 2.08; 2.18 to 2.44 |
| Lean (rad) | 0.11 | 0.13 | 0.19 | 0.05 to 0.14; 0.10 to 0.24 |
| Shoulders each way (rad) | 0.30 | 0.33 | 0.36 | 0.30 to 0.39 |

A carrier's shoulders turn 0.21 rad (the reference: 10 to 15 degrees) with the ball arm still; a planted foot
travels under half a millimetre in every way of moving except out of a hard cut (3 mm).

## The acceptance, as measured

Measured on `fix14/ball-motion` on 2026-12-31, as TASK 1 was accepted; the commands in Tools measure them again.

| What | Result |
| --- | --- |
| `npm test` | 2989 tests: 2970 pass, 0 fail, 19 skipped |
| `npm run sport:qa` | 44 scenes, 40 touches, at 240 Hz: no problems |
| `npm run sport:qa -- --glb` | the same on both models' skin: no problems |
| A touch, at its worst | gap 1.2 cm, face 22 degrees, the boot moved 3.2 cm from its stride (2, 25 and 6 allowed) |
| A planted foot | travels 0.3 cm at the most |
| The turf | nothing of the skin more than 0.5 cm under it; the stage's last say moves a fallen man 0.0 cm |
| Skin stretch | football 132 % (137 allowed), soccer 340 % (351 allowed) |
| `npm run e2e:screens` for the sport stage, picker, drills, lockers and titles | 86 scenarios ok |
| `npm run build` | football chunk 318.33 kB (117.48 gzip), soccer 380.39 kB (141.18 gzip) |

Looked at, as sheets and as films in real time and at a quarter speed: every reaction's twelve moments from the blow
to the settle; every proof touch from low, side, front and top; the grips on the model and on the box figure; each
way of running beside the captured stride; the twist and roll sheets of both models; both title pages at 1366 by 768
(nothing on them changes in TASK 1). The commit that adds this section lists each one.

## Known, and not right yet

Written down so the next stage starts from facts. Each has a test that says so, or a line of `npm run sport:qa`.

**The ball and the body** (`KNOWN_INSIDE` in `tests/sportMotionScenes.test.js` is empty now: every scene holds the
rule, and `npm run sport:qa` exits 0)

- Mended in the acceptance round: `core.touch.juggle` kept the ball up on the laces 36 cm in front of him, where his
  shin and then his lifted knee stood in the ball's way down and up (the shin 6 cm in it, the thigh up to 14.6 cm).
  The ball is now met on the top of the toes 60 cm out and 40 cm up, on a leg that reaches for it, and rides the boot
  for 0.04 s: out there the shin leans back from the ball and the knee is behind its path. Nearer than 54 cm, or
  riding longer than 0.05 s, the shin is in it again (searched: 25 of 320 set-ups hold).
- Securing a ball caught with the diamond, the right palm cannot lie flat for about 25 ms half way to its place in
  the chest grip: the hand rests its edge on the ball then (the palm up to 2.8 cm off it), where it used to cut
  2.7 cm into it. A keeper's catch in `core.keeper.catch` is made 4 cm from his chest (the scene's own timing): on
  the model's skin the ball is 1.3 cm into his jersey for the first frames, before his chest stops it.
- Soccer still has no grips: a keeper keeps a caught ball on his chest in the catch's own hands and cannot yet
  shift it to one arm, roll it out or throw it.

**Falls** (mended in the acceptance round: `tests/sportMotionReact.test.js` holds them; what is left)

- The box figure (drawn only when no model loads) is lifted up to 2.6 cm by the stage at the back fall's propped end:
  the scene is laid on the turf for the model's skin, and the box is squarer in the seat.
- Getting up (`GET_UPS`) is keys only: it begins from the pose its fall ends in, but no hand pushes on the turf and
  he comes through a low squat. It wants the same plants the falls have.
- A hand is one piece with its forearm: a hand that lands on the turf with its forearm steep lands on its fingers.
- In the diamond catch, seen from the front, the two gloves cross before the ball is in them.

**The run**

- Every landing's knee is at least 0.53 rad (`steps.js` `LANDING_REACH`), so a jog lands at 0.61 where joggers land
  at 0.25 to 0.28, and the hips ride flatter than a jogger's (6.0 and 5.0 cm against 7.2 to 7.8). The sprint's hips
  are lowest a fifth of the way through the stance (the reference: about half).
- Out of a hard cut the outer leg is at 101 % of its length for the stance's last 30 ms and gives 3 mm.
- A man in a stepped gait (shuffle, backpedal, drop) who is still moving as the scene ends is stood up over its
  last 0.15 s. A dribble's touch is 0.49 m ahead of the hips (the first design: 0.30 to 0.45).

## Tools

```sh
npm run sport:qa [-- --scene <regex>] [--glb] [--json file] [--list]   # the checker, a line a scene
npm run sport:sheet -- --scene <id> [--times a,b,c] [--cams side,front,low,top,quarter,back] [--focus <actor>]
npm run sport:sheet -- --scene <id> --twists            # that sport's model, arms and thighs turned about themselves
npm run sport:video -- --scene <id> [--slow 4]          # stepped: the same film every run
npm run sport:video -- --page title|overview|gear|lockers --sport soccer|football [--size 390x844] [--perf]
node scripts/sport-grips.mjs [--fit tuck|cover|chest|handoff|punt]     # grips on the model's skin
node scripts/sport-rig-measure.mjs [--check]            # the skeleton and skin, measured again from the models
```

Sheets and films land in `ui-shots/sport-motion/<scene id>/` (not committed). Leave `src` alone while one is being
made: the dev server reloads the page on a change, and the rest of that film is of the page's first scene (two
quarter-speed films of the acceptance round were spoiled that way and made again). The motion page is
`scripts/motion/stage.html` on the dev server: any registered scene, time set by hand; red dots on the grass mark
any skin under the turf; `window.__motion` has `scenes()`, `load(id)`, `seek(t)`, `touches()`, `reacts()`,
`contact(i)`, `clip(name, phase)` (a captured stride on the same athlete) and `pose(joints)`.
