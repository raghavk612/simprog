# Football and soccer motion

How the stage's athletes move in the football and soccer versions: a run planned as footsteps, a touch posed
backwards from the moment the boot meets the ball, a football held in a fitted grip, a blow going through a body
and the body lying on the turf afterwards. Everything here is numbers: no Three.js, no page, no clock, no dice
(`tests/sportMotionPure.test.js`), so node's tests sample the same scene the stage draws, and a moment of a scene is
the same picture every time. Basketball does not use this folder (its motion is `src/motion.js` and `src/moves/`).

`docs/sport-motion/README.md` has the system as a whole, the decisions, the baselines and what is still open;
`docs/sport-motion/references/` has the three technique references every figure here comes from.

## The flow

```
script (data)  --compileScene(script, catalogue)-->  perf  --sampleScene(perf, t, dt, frame)-->  frame
                 once per play, trick, drill piece         every frame: fills `frame`, keeps nothing
frame  --buildPerformer({ perf, rigs, ball }).frame(t, dt)-->  the rigs and the ball on the stage
```

Scene code imports from `index.js` only (plus its own sport's catalogue files).

| File | What it holds |
|---|---|
| `index.js` | The public surface |
| `compile.js` | `validateScript`, `compileScene`, `newFrame`, `sampleScene` |
| `actor.js` | One athlete of a scene, and him at a moment: gait or act, then every layer in force |
| `path.js` | Waypoints to a track: place, speed, speeding up along and across (to his left positive), facing |
| `cycles.js`, `steps.js`, `gait.js` | A stride for a speed; the path planned into footsteps; the pose on them |
| `acts.js` | What he does standing: `stand`, `ready`, `keeper`, `threePoint`, `block`, `set`, `celebrate`, `huddle` |
| `ball.js` | The ball's life as segments read in one sum each, and the solvers (`rollTo`, `flightTo`, `flightOver`...) |
| `touches.js`, `touch.js`, `hands.js` | Where each touch happens and the ball between them; a leg kind's clip; a hand kind's |
| `grip.js` | A held ball on a forearm or the chest, the holding arm, the second hand, going from grip to grip |
| `react.js`, `plant.js`, `body.js` | Reactions as chains, getting up, misses; hands and feet put on the turf; the turf under a body |
| `look.js` | Where he looks, with a lag |
| `clips.js`, `pose.js`, `poser.js`, `rig.js`, `rig.data.js`, `ik.js`, `vec.js` | Keyed curves; the pose; the poser; the measured skeleton, surfaces and skin; IK; arithmetic |
| `library.js`, `mocap/adopt.js` | Motions by name; which are played from recorded clips (none yet) |
| `check.js`, `checkContact.js`, `checkBall.js`, `checkGait.js`, `checkReact.js`, `rules.js` | The checker and its measures; a move's own rules |
| `legacy.js` | A compiled scene as the stage's old play and trick shapes |
| `demo.motion.js` | The core's proof scenes for every way of moving |

Each sport's catalogue is beside it: `../soccer/motion/kinds.js`, `keeper.js`, `defend.js`;
`../football/motion/grips.js`, `kinds.js`, `contact.js`; and each has a `proof.motion.js`.

## Space and signs

- **The field**: x across, y up, z up the field, metres. An athlete's own frame: **x to his LEFT**, y up, z the way he
  faces. `yaw` turns him to his left. A track's `across` (how hard he is turning) is to his left positive.
- **A pose** (`pose.js`): `lean`, `twist`, `tilt`, `head`, `headTurn`, `headTilt`; `height` (hips over the turf);
  `hipsX..W` (the pelvis' own turn); `lArm`, `rArm` `{ swing, out, elbow, twist, roll }`; `lLeg`, `rLeg`
  `{ hip, out, knee, twist, ankle, footRoll }`. Radians. `out`, `twist`, `roll` mean "away from the body" on both
  sides. Every pose of `../stage/poses.js` is a valid pose.
- **The hand is one piece with the forearm** (the elbow bone): 0.30 m to the wrist, 0.38 m to the middle of the
  palm. A palm can only face ways square to the forearm (`roll` turns it). A football is 0.29 m long.
- A rig posed by `applyPose` is posed by it for its whole life (never `rig.setPose` again).

## Writing a scene

```js
// src/sports/<where>/<name>.motion.js   (found by walking the folder: no list anywhere)
import { compileScene } from '../../motion/index.js';
import { SOCCER_KINDS } from './kinds.js';

export const scenes = {
  'core.touch.passInside': () => ({
    sport: 'soccer',
    focus: 'runner', // who the sheet's cameras stay with
    perf: compileScene(
      {
        sport: 'soccer',
        duration: 3,
        actors: [
          { id: 'runner', team: 'kangs', number: 9, path: [{ t: 0, at: [0, 0], face: 0 }] },
          { id: 'mate', team: 'kangs', number: 4, path: [{ t: 0, at: [0, 12], face: Math.PI }] },
        ],
        touches: [{ t: 1, who: 'runner', kind: 'pass.inside', side: 'r', to: [0, 12], speed: 11 }],
      },
      { kinds: SOCCER_KINDS },
    ),
  }),
};
```

- **An actor**: `{ id, team, number, keeper?, path, acts?, holds?, reacts?, look?, feet?, steps?, style? }`.
  `path` is waypoints `{ t, at: [x, z], v?, gait?, face? }`: the track is a smooth curve through them, and what it
  asks that legs cannot do (over 10.5 m/s, over 7 m/s² or 9 in a cut) is a problem, not an error. `gait` holds from
  its waypoint on: `run` (by speed: jog, run, sprint), `carry`, `dribble`, `backpedal`, `shuffle`, `drop`.
  `acts: [{ t, do }]` is what he does while he stands. `holds: [{ t, grip, side }]` gives him the ball in a grip
  from a moment (from 0: in the grip from the first frame). `reacts: [{ t, kind, by? | dir?, mirror? }]`.
  `steps: [{ side, t, at: [x, z], yaw?, until?, pivot?, leap? }]` are steps his script asks for itself: marks for
  the step planner, as a kick's plant foot is (a spin's pivot feet, a hurdle's take-off, a foot held down).
- **A touch**: `{ t, who, kind, side?, to?, speed?, apex?, over?, at?, hold?, on?, id? }`, in time order. The ball
  between touches is worked out: a pass leaves at the speed that gets it there on time. `{ t: [from, to], kind:
  'dribble', every: 3, with: 'alt' }` is a run with the ball, a touch by the swinging foot every third step.
- **Ids** are namespaced by owner: `core.*` (this folder and the two proof files), `soccer.play*`, `football.play*`,
  `gear.*`, `drill.*`, `reel.*`, `mocap.*`. A `*.motion.js` imports no scene builder, so node can load it.
- `marks: { beat: 'lift' }` names moments (a touch's `id`, or seconds); `rules: [...]` are the scene's own rules
  (below). `anchor: { at, facing }` is a trick's or drill's own place on the field.
- The ball as the scene begins: `ball: { at: [x, y, z], v? }`. A scene nobody plays the ball in should put it out
  of the way (a runner will otherwise run through the one lying at the origin).

A problem is recorded, never thrown (`perf.problems`); only a script that is not one throws.

## Writing a touch (a kind)

A kind is written once for the right side and seen in a mirror for the left. A leg kind (`touch.js` says what every
field means):

```js
// ../soccer/motion/kinds.js
'pass.inside': strike({
  surface: 'inside',                 // the part of the boot that meets the ball (rig.js SURFACES)
  k: 1.05,                           // how lively the contact is
  meet: [-0.15, null, 0.3],          // where the ball is taken, in his frame (null: on the grass)
  toe: [-0.97, 0.06, 0.22],          // the toes' way in the push's frame: the foot turned out
  plant: { ...BESIDE, x: 0.21 },     // the standing foot from the ball: { x, z, yaw, lead, hold }
  rates: { hip: 7.5, knee: -6 },     // the leg's joint speeds at contact, for a ball leaving at speedRef
  body: { back: [0.5, 0.75], through: [0.5, -0.25], lean: [0.1, 0.14, 0.06], tilt: -0.14, turn: [-0.18, 0.16], arms: 0.6 },
}),
```

`strike()` writes the four keys every kick has from `body`'s sizes: gather (-0.24 s), backswing (-0.10), contact
(0), follow-through (+0.13). A kind may write its `keys` out instead:
`[{ at: -0.1, rLeg: { hip: -0.5, knee: 0.75 }, lean: 0.1, pelvis: { yaw: -0.18 }, lArm: {...} }, { at: 0, rLeg: {} }, ...]`.

The contact's own pose is solved (the named surface put on the ball's point, facing its middle); the playing leg's
keys are offsets FROM that pose, everything else is what it says; the joint speeds at the contact are scaled until
the surface, measured on him as he then moves, goes as fast along the push as the ball needs. So a hard shot has a
fast boot, and the boot is on the ball whatever the wind-up does. Modes: `strike`, `cushion` (the surface gives with
the ball), `drag` (a sole on its top along a path), `on` (the ball rides the surface), `run` (the swinging foot
meets it in stride: no keys, only what the contact changes in the stride, laid over and taken off). Hand kinds
(`hands.js`): `catch` (late hands on the ball's back half, a give, brought in), `release` (the hand on a path to
the release, its speed there the ball's), `regrip` and `hold` (grips), and hands laid on another man
(`target: 'chestPlate' | 'shoulderPad' | 'helmetTop'`).

What a leg kind may also say (each is off unless it says so; the title reel's roulette uses all three,
`../soccer/stage/tricks/kinds.js`):

- `plant.pivot` (radians): he turns on the standing foot. It lands on its toes with its heel that far up, keeps the
  angle to his body it landed with, and turns with him about its toe's tip, which stays on its spot (`steps.js`,
  `gait.js` `footYaw`). Without it a planted foot keeps the way it pointed and a man who turns over it is wrung
  round at the knee. The heel sweeps 28 cm round the tip: keep the ball's way clear of it.
- `stepOn`, `stepOff` (seconds): how long a sole that stays on the ball takes to step onto it and off it (0.28 each
  when it says nothing). A roulette's second sole is on the ball a sixth of a second after the first has left it.
- `turns: true`: the foot on the ball turns with him as he turns (else it keeps the way it pointed at the contact).

A marked step may be the one he leaps from (`leap: [leaves, lands]`, on a script's `steps` entry): the foot leaves
the turf at the first moment, the stride's beat waits while he is in the air so that it is one change of feet
however long he is up, no foot is set down in between, his other foot comes down at the second moment, and his
hips are thrown between the two as a body is (a 0.6 s leap lifts them 44 cm). Without it both feet off the turf
for over 0.32 s is `gait.flight`. A swing that is in the air through a leap reads each of its ends for his hips as
high as they are at that end's own moment (`gait.js`), and `root.step` is not asked of the step he leaps from.
The title reel's hurdle and the receiver under its Hail Mary leap this way (`../football/stage/tricks/`).

Two things the step planner does with more than one plant (`steps.js`): a marked step bends the beat only back as
far as the marked step before it (two plants within a second used to undo each other), and both feet off the turf
for under 0.03 s is a change of feet, not a flight. A look's turn (`look.js`) dies away as its target goes round
his back and comes in over a hand's width near his feet, so a man who spins past a ball looks round from one
shoulder to the other, not in a frame.

What a hand kind's fields mean beyond a leg kind's:

- `catch`: `bring` is where the ball is brought, written from the feet of a man standing upright; it is a place on
  his chest and goes with his chest (a crouched keeper, a runner who leans). The ball is never brought nearer his
  chest than that place. `keep` is how long the catch's own hands have it before a grip of his takes it (`secure`,
  a throw's draw); with no grip to take it, they keep it for as long as he has the ball.
- `release`: `reach` is the hand's path (from the base of his spine, in the chest's frame), `meet` only about where
  the ball leaves (to plan its flight by: it leaves from the hand itself). `draw` and `drawEase` say when the ball
  goes into the throwing hand before the release and how long that takes. Put the release where the arm is nearly
  square to the throw: the checker measures the hand there (`contact.transfer`: within 20° and 30 % of the ball).
- `regrip`: `ease` is how long the ball takes to come into the grip; `clear` opens the carrying elbow by that many
  radians half way (a ball carried across the front of him clears his chest). A second hand that a grip lays over
  the ball (`cover`'s `other`) comes off it over a moment when the next grip takes the ball, as the palms of a
  two-handed grip do.
- A palm on a ball is laid flat (`grip.js` `flatPlaceInto`): on the place asked for where the forearm lets it lie
  flat there, else the nearest it can, no further than `FLAT_MOST` round the ball. Do not expect a palm exactly
  where a kind or a grip says: expect it on the ball, flat, near there. A parry's palm alone is put exactly where it
  is asked (its push goes through that point).

A kind only one task needs lives in that task's own file, in the same format, merged into the catalogue it compiles
with: `{ kinds: { ...SOCCER_KINDS, ...mine }, reactions: { ...REACTIONS, ...mine }, grips: GRIPS, acts }`.

## Writing a grip

A grip is a place and a turn on a bone (`fore`: the forearm, whose hand goes with it; or `chest`), the holding
arm's own angles, and where the second hand sits (`../football/motion/grips.js`). Do not set the numbers by eye:

```sh
node scripts/sport-grips.mjs                 # every grip on the model's own skin, against what it is held to
node scripts/sport-grips.mjs --fit tuck      # search arm, place and tilt together (standing and at a run)
node scripts/sport-grips.mjs --fit chest     # a ball in both hands: place, turn, where the palms sit
npm run sport:sheet -- --scene core.grip.tuck --times 1 --cams front,side,quarter,back,top --across
```

The fit prints the entry; paste it, run the first command, then look at the sheet (a search finds numbers that
hold and look wrong: a ball held up at the shoulder, a ball hidden inside the chest). `tests/sportMotionGrip.test.js`
measures every grip again: a tucked ball on the chest under the shoulder, along the forearm, its back point closed
in the elbow, the palm on the front third of it, nothing of it inside him standing or at a run.

## Writing a reaction

A reaction is a chain (`react.js`): the part that is struck goes first, the head a moment later, the hips keep their
own way and are then driven off it, the feet take catch-steps that are real steps, the hands and the seat reach the
turf together, the body rocks, slides and settles. It is data:

```js
fallBack: {
  struck: 'right',                       // a fall with a side to it: written for a blow from his front right
  travel: [[0, 0, 0], [0.12, 0.03], ...],// metres the blow has driven his hips along its way, by seconds
  slide: { from: 0.6, mu: TURF_MU },     // then he is let go on the grass at the speed he has
  steps: [{ side: 'r', t: [0.1, 0.22], lead: 0.225, wide: -0.16 }, ...],   // catch-steps, planted where they land
  off: 0.46,                             // his feet stop carrying him (`legs`: his legs are the keys' from here)
  down: 0.58,                            // from here he lies on the turf
  lands: ['Hand|Fore', 'pelvis', 'chest'],     // the order his parts reach it in (checked)
  plants: [                              // what of him is put ON the turf, and where (plant.js)
    { limb: 'rFoot', t: [0.46, 0.64], at: 'step', reach: 0, toes: 0.3, tips: 0.14 },
    { limb: 'lHand', t: [0.55, 1.3], at: [0.5, -0.1], rides: 0.72, pole: [0.3, 0.1, -0.95] },
  ],
  keys: [{ at: 0, height: 0.9, lean: 0.5, twist: 0, ..., pelvis: { pitch, yaw, roll }, lArm, rArm }, ...],
}
```

- **Keys say how the body turns; plants say what is on the ground.** A key cannot put a hand on the grass for three
  figures of different builds. A plant is solved each frame for the body as it is: a foot is its heel on its spot
  with the toes up (`toes` under none: on its toes), a hand is the lowest of the hand and the forearm on the turf
  with the elbow out of it (`prop`: the elbow comes down onto it too). `at` is `[left, ahead]` in his own frame as
  it lands, or `'step'` (where that foot last stepped); it stays on that spot of the field while he goes on, and
  from `rides` goes with him. On its way in a limb comes from where the keys have it, over the turf, and does not
  touch before it lands. An arm no plant has that the keys leave under the turf is laid on it.
- **The turf** (`body.js`): on his feet nothing lifts him (they are on their footsteps to the millimetre); from
  `off` it stops whatever of him reaches it; from `down` the lowest of his trunk, head, thighs and shins rests on
  it. A man going down is never held up on a foot: one the keys leave under the turf folds up onto it.
- **A blow finds him as he is.** A channel any key sets is set from the first key on (a curve holds its first
  value before its first point: a turn of the head written only into the last key would be there from the blow),
  and a fall owns all of his trunk and his arms' twist from its first key. The heights and the trunk's lean, twist
  and tilt are written from the first key's and start from what he has (nothing lifts his hips to the first key);
  in a `struck` fall his head holds its place for a twentieth of a second and then whips.
- While a foot carries him the lean is the spine's and the knees'; his hips tip only once his feet carry nothing.
- `struck` falls are seen in a mirror by themselves (the side the man who hit him goes by on, or the way he is
  driven), a man driven back at a slant is turned to it, and a get-up takes the side of the fall before it.
  Sideways ones (`sideways: true`) are written to his left: the script's `mirror` sees them the other way.
- `commit` (and any `over: true` reaction) is laid over what he is doing; list it before the fall at the same time.
  One laid over him may have his legs for a while (`legs: [from, to]`, seconds from its moment): they are its
  keys' between the two, eased in and out, over what his stride has them do. It is for legs that are off the
  turf or laid on it (a leap's lead and trail leg, a dragged toe): a planted foot it took would leave its spot.
  The boots it has are kept out of the turf on their own skin; a foot his stride has planted is left alone.
- Mind the skin: a hand under the shoulders of a trunk that leans back, or a seat folded onto its heels, stretches
  the model further than it goes (`npm run sport:qa -- --glb`, `skin.stretch`).
- `reactNumbers(perf, who)` (`checkReact.js`) reads a reaction back (when trunk, head and hips go, the catch-steps,
  what reaches the turf and when, tip, bounce, slide, hover) and `reactProblems` holds it to the references:
  `analyse()` and `npm run sport:qa` report `react.*` and `ground.hover`. `tests/sportMotionReact.test.js` holds
  every reaction scene.

## Checking

```sh
npm run sport:qa                         # every registered scene, 240 moments a second; 1 on any problem
npm run sport:qa -- --scene 'core.touch' # a regular expression over the ids;  --list names them
npm run sport:qa -- --glb                # also on the models' own skin as the stage draws them, 30 a second
npm run sport:sheet -- --scene core.gait.sprint            # a run: a stride, and it over the captured stride
npm run sport:sheet -- --scene core.touch.passInside       # touches: a sheet per touch, each picture its gap and angle
npm run sport:sheet -- --scene core.react.stiffArm         # reactions: twelve moments, the lowest point with each
npm run sport:sheet -- --scene core.react.stiffArm --focus tackler --times 1.3,1.5,1.8,2.1,3 --cams side,quarter
npm run sport:sheet -- --scene core.grip.tuck --twists     # that sport's model with its arms and thighs turned
npm run sport:video -- --scene core.react.stiffArm --slow 4
```

`analyse(perf, { hz, rig })` returns `{ numbers, problems }`; a problem is `{ code, who, t, value, limit, text }`.

| Code | Held to |
|---|---|
| `contact.gap`, `contact.face` | the named surface within 4 cm of the ball's own skin at its contact (the tests: 2), facing square to that skin within 25° (a sole 20°; on a football the skin does not face the ball's middle) |
| `contact.on` | a surface that stays on the ball stays within 2 cm, a sole on its top |
| `contact.transfer` | a kick's boot moves along the push as fast as the ball needs, within 25 %; the hand that lets a ball go is going the way the ball leaves within 20°, at its speed within 30 % (`numbers.releaseOff`, `numbers.releaseShare`) |
| `contact.ik` | a touch in stride moves the boot at most 6 cm off the stride |
| `contact.clear`, `grip.inside` | nothing of anybody more than 1 cm inside the ball, loose or held |
| `ball.inside`, `ball.jump`, `ball.dv` | the ball never in the turf, never jumping, changing its way only when touched |
| `foot.skate` | a planted foot travels under 2 cm (`numbers.creep` is how fast it creeps) |
| `ground.pen` | nothing under the turf by 1 cm (a fallen man: his trunk, head and legs; with `--glb`, all his skin) |
| `ground.hover` | lying, the lowest of him is within 2 cm of the turf and at least three parts of him are on it |
| `ground.settle`, `skin.stretch` | with `--glb`: the stage moves a fallen man under 1 cm; skin stretched no further than `SKIN_P99_LIMIT` |
| `react.order`, `react.hips` | a struck man's head goes 50 to 100 ms after his trunk, and his hips are driven off after both |
| `react.pitch`, `react.trunk`, `react.rise` | his hips tip under 0.15 rad and his trunk is under 60° back while a foot carries him; nothing lifts his hips over 3 cm |
| `react.steps`, `react.step` | his first catch-step 0.08 to 0.15 s after the blow (a set man: about 0.3), two or three of them, each 0.10 to 0.15 s |
| `react.hands`, `react.lands` | his hands reach the turf 0 to 50 ms before his seat (fails outside -12 to +80); his parts reach it in the fall's own order (`lands`) |
| `react.head`, `react.tip`, `react.rebound`, `react.slide`, `react.rest` | never head first; tipped at most 95°; a bounce under 2 cm; a slide; at rest by the scene's end |
| `limits.*` | a limb turns no faster than limbs do; a leg is not asked for more than its length |
| `root.*`, `gait.flight` | speed, speeding up, a step under 2.5 m, a plain stride's beat 2.4 to 4.8 a second |
| `rule.*` | the scene's own rules: `soleWindow`, `turnTotal`, `backTo`, `overHead`, `roundSide`, `noBounceBetween`, `headBack`, `palmOn`, `elbowLocked`, `order`, or a function `perf => problems` |

`strideNumbers(perf, who, { from, to })` reads a stride back (rate, step, contact, flight, bob, knee and shin at
touchdown, heel fold, knee drive, lean, counter-turn, head, hands); `tests/sportMotionGait.test.js` holds every way
of moving to the locomotion reference with it.

`tests/sportMotionScenes.test.js` runs every registered scene at 120 Hz in `npm test`. A trick (`reel.*`) must carry
rules of its own. The scenes that do not hold `contact.clear` yet are listed there with how deep
(`KNOWN_INSIDE`): a listed scene may not get worse, and the test fails when one is mended and still listed.

Numbers are necessary and not enough. A scene is not done until its sheet has been looked at: the named surface
visibly on the ball in the contact column from `low` and `side`, a run that reads as athletic, nothing floating or
sunk. Twice in building this the numbers held and the picture was wrong (a tuck measured clean with the ball hidden
inside the chest; a keeper "resting" on one hand a hand's length over the grass); both measures were then fixed.
