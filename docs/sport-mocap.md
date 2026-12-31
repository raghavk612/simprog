# Motion capture for the football and soccer athletes

The stage athletes' poses were drawn by hand as sums of sines (`src/sports/stage/poses.js`). `src/sports/stage/mocap/`
adds real people's movement, captured in a lab and retargeted to the same rig: a jog, two runs and a sprint made from
the faster of them, kicking, throwing, catching, jumping, falling, getting up. Nothing in the game uses it yet; this
is the module and how it was made, for whoever wires it into a play.

## Where the motion comes from

The **CMU Graphics Lab Motion Capture Database**, <http://mocap.cs.cmu.edu/>, recorded at Carnegie Mellon University
with a Vicon system, most sessions at 120 frames a second and some at 60 (see "Time"). Each clip is some frames of
one trial (`subject_trial`); the table at the end of this file names them.

### Its terms

The database's own site did not answer on the day this was built (2026-12-30: every request to mocap.cs.cmu.edu timed
out), so the wording below is the copy of the site's terms that ships with the trials we downloaded, in
`READMEFIRST.txt` of the BVH conversion (see "The files"), quoted exactly:

> USAGE RIGHTS:
>
> CMU places no restrictions on the use of the original dataset, and I (Bruce) place no additional restrictions on the
> use of this particular BVH conversion.
>
> Here's the relevant paragraph from mocap.cs.cmu.edu:
>
> Use this data! This data is free for use in research and commercial projects worldwide. If you publish results
> obtained using this data, we would appreciate it if you would send the citation to your published paper to
> jkh+mocap@cs.cmu.edu, and also would add this text to your acknowledgments section: "The data used in this project
> was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217."

That paragraph is the site's as of 2010. The site's FAQ has since been understood to say the narrower thing this
project was briefed with, and it is the one we hold ourselves to: the data may be used in research and may be
**included in commercially sold products, but may not be resold directly, even in converted form**, and the same
acknowledgement is asked for. **Read the FAQ at the source when it is up and replace this paragraph with its words.**

What we do under either wording:

- The game ships **no raw capture**. `clips.js` holds a few seconds of each of a few dozen trials, retargeted to our
  own skeleton, thinned to keys and rounded; the trials themselves are downloaded to build it and are not in the
  repository.
- The game is free. Nothing here sells the data, converted or not.
- The acknowledgement is in the data file's header, in `sample.js` as `CREDIT`, and belongs in the game's Credits and
  Sources:

  > The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF
  > EIA-0196217.

### The files

CMU publishes each trial as an ASF skeleton and an AMC motion file. With the site down we used the **BVH conversion of
the whole database by Bruce Hahne** (cgspeed.com, second release, 2010), from the mirror
<https://github.com/una-dinosauria/cmu-mocap> (`data/<subject>/<subject>_<trial>.bvh`). Its `READMEFIRST.txt`, quoted
above, places no restriction beyond CMU's. The conversion keeps every frame of the capture and adds a T pose as a new
first frame, which the reader drops.

It has one flaw that matters, and the reader mends it: a bone with several children (the thorax, which carries the
neck and both collar bones; the wrist, which carries the hand and the thumb) has its children placed at its start, so
the converted skeleton is short by the thorax and by the outer third of each forearm. CMU's own skeleton for subject 9
(`09.asf`) confirms the two missing bones: the wrist is half the radius, and the thorax is as long as the upper back to
within three percent. `assets-src/mocap/source.py` puts both back.

Only text was downloaded (`.bvh`), each subject to a folder of its own; nothing downloaded is run. The files are read
by `assets-src/mocap/bvh.py`, our own parser.

### Time: the rate of each trial, and the size of the performer

**The conversion stamps every file 120 frames a second, and some sessions were captured at 60.** Read at 120 such a
trial plays at twice its speed. The first version of these clips did that: its "sprint" was a 3.6 m/s run played
double, and so were the run that starts and stops, the catch, the throw, the celebration, the back flip and the
backwards walk. The rate of each trial is in `clips_spec.py` (`CAPTURED_AT`), from two kinds of evidence that agree:

- CMU's own C3D files carry the true rate. The KIT Whole-Body Human Motion Database imported them and lists it for
  each file (<https://motion-database.humanoids.kit.edu>, motions 1061, 1083, 1097, 1013 and 1103 for subjects 143,
  79, 87, 140 and 90): 143 and 79 are 60 throughout; 87_03 to 87_05 are 60 while 87_01 is 120; 140 and 90_16 to
  90_18 are 120.
- A body in the air falls at 9.81 m/s². In the jumps, the leap, the dive, the back flip and the two falls (16_01,
  16_03, 49_05, 127_23, 87_03, 90_16, 90_18) the centre of mass of the raw capture, at the performer's own size and
  read at the rate above, falls at 9.5 to 10.5 m/s² through the flight (the back flip at 60: 10.1; read at 120 it
  is 40). Subject 141 is not in KIT's listing: read at 120 its runs fall at 45 to 61 m/s² and its "walk backwards"
  takes four steps a second, so it is 60 too.

| Captured at 60 | Captured at 120 |
| --- | --- |
| 79 (`throw`, `celebrate`), 87_03 (`backflip`), 141 (`backpedal`), 143 (`runStart`, `runStop`, `catch`) | 9, 10, 16, 49, 90, 104, 127, 140 (every other clip) |

A trial captured at 60 is brought to 120 by a frame put between each two (the cubic through the four around it), so
that everything after it works at one rate.

**The performer's size.** Lengths are scaled by our leg (0.88 m) over the performer's, and times by the square root
of that: a body that much bigger takes that much longer over the same movement. In the air this is exact, since
nothing but gravity sets the time; on the ground it is how people of different sizes move alike. Without it the
small gymnast's back flip, made 16% bigger, fell 16% faster than anything falls. So a clip's speed is the capture's
at the athlete's size: `runFast` was run at 4.14 m/s by a man with 0.84 m legs, and is 4.25 m/s here. The factor on
time is 1.01 to 1.03 for most subjects, 1.05 for 104, 1.07 for 140, 1.08 for 87 and 1.09 for 141 and 143.

`tests/sportMocap.test.js` holds every clip to this: wherever nothing of the athlete is on the ground for 0.075 s
or more, his centre of mass falls at 7 to 14 m/s² (they read 8.3 to 13.3).

## What is in the module

| File | What it is |
| --- | --- |
| `clips.js` | the clips: per clip a few facts and its channels as base64 text. Generated; about 186 KB |
| `sample.js` | `installClips`, `sampleClip`, `sampleCycle`, `clipInfo`, `clipNames`, `mirrorPose`, `CREDIT`. Numbers only |
| `load.js` | `loadClips()`: brings `clips.js` in when it is first wanted |
| `rig.js` | `placeRig(rig, pose, anchor)`, `poseRig(joints, pose)`, `rootOf(pose, anchor)`: a built athlete posed with everything a mocap pose has |
| `blend.js` | `mixPoses(a, b, k)`, `wholePose(pose)`, `tucked(pose, side)`: easing between poses, drawn or mocap; a ball under an arm |
| `skeleton.js` | `jointsOf(pose)`, `clearance`, `onGround`, `footDown`, `footSlip`: where a pose puts him, in numbers |
| `ball.js` | a shoulder's or hip's turn as a quaternion and as three angles |

None of it imports Three.js; `rig.js` sets `rotation`, `quaternion` and `position` on whatever joints it is handed.

### Using it

```js
import { CLIPS } from './mocap/clips.js';
import { installClips, sampleCycle, sampleClip, clipInfo } from './mocap/sample.js';
import { placeRig } from './mocap/rig.js';

installClips(CLIPS); // once. Or: await loadClips() from ./mocap/load.js, to download the data apart

// a run driven by the distance covered: no foot slides. The anchor is where he is on his path
const run = clipInfo('run'); // { loop: true, stride: 2.74, speed: 3.65, duration, contacts, ... }
placeRig(rig, sampleCycle('run', distance / run.stride), { x, z, facing });

// a one-shot from where he stood as it began: t seconds in. The anchor stays; the clip carries him
placeRig(rig, sampleClip('fallBack', t), { x: x0, z: z0, facing: facing0 });
// when it has ended he is at rootOf(lastPose, anchor), which is clipInfo('fallBack').travel from the anchor

sampleClip('kick', t, { mirror: true }); // the same kick with the other foot
sampleCycle('carry', phase); // the run with a ball tucked under the right arm
```

- A sample is `null` until the clips are installed, and for a name there is no clip of: `sampleCycle('run', p) ??
  P.run(...)` keeps a drawn pose as the fallback.
- **A pose** has `poses.js`' own shape, so `setPose` and `poses.js`' `blend` take it: lean, twist, tilt, head, headTurn,
  rise; arms swing, out, elbow; legs hip, out, knee. `rise` is set so that `setPose` stands the hips at the captured
  height. **But `setPose` knows nothing of the pelvis' own turn**, so under it a fall stays upright and a runner's hips
  do not swing. `poseRig` applies the rest: `lArm.twist`, `lLeg.twist`, `lLeg.ankle`, `lLeg.footRoll`, `headTilt`, the
  pelvis' quaternion `hipsX..hipsW`, `height`, and `moveX`, `moveZ`, `turn`. For a pose with none of those it sets
  exactly what `setPose` sets (a test holds it to that), so it can replace `setPose` outright. Use it for every pose of
  a rig once it is used for any: it resets the pelvis, `setPose` does not.
- **Where he is.** `moveX`, `moveZ` and `turn` say where the pelvis has got to from the clip's anchor (metres to his
  left and ahead, radians to his left). `placeRig` puts them on the rig's **root** and poses the joints about it; that
  is the call to use. `poseRig` alone puts them on the pelvis, which is right for a cycle's few centimetres of sway and
  wrong for a one-shot that travels: the model's bounds are fixed about its root (`model.js` `REACH`), so a body
  carried metres from its root vanishes as the root leaves the view.
- **Cycles.** `sampleCycle(name, phase)`: phase 0 is the left foot landing, 0.5 the right. `phase = distance / stride`
  keeps the feet still on the ground at any speed; `clipInfo(name).speed` is the speed it was run at, the one it looks
  best near: `jog` 2.9 m/s, `run` 3.65, `runFast` 4.25, `sprint` 7.2. Blend neighbours by speed with `mixPoses` at
  the same phase (then the stride is the blend of theirs). Between `runFast` and `sprint` there is no capture: a mix
  of the two is all there is for 5 and 6 m/s. `backpedal` goes backwards: its anchor moves against the way he faces
  (`clipInfo('backpedal').back`).
- **One-shots.** `clipInfo(name).marks` are the moments that matter (a kick's `contact`, a throw's `release`, a jump's
  `takeoff`, `apex` and `land`, a fall's `impact`), in seconds. A `takeoff`, a `land` and an `impact` are when the
  clip itself leaves the ground and first touches it again (a test holds them to that), so they are the moments for
  a thud or a tuft of turf. `contacts.l` and `contacts.r` are when each foot is
  held still on the ground (a foot touches a frame or two before it is held, and rolls off its toe a frame or two
  after); `travel` is where it leaves him. A clip can be entered late: `fallFront` from its `apex` is a man already
  in the air. A clip that was sped up says so in its `about`.
- **A ball under the arm.** `tucked(pose, 'r')` folds an arm over a ball in any pose (a sprint, a side step);
  `carry` is `run` with that done.
- **Easing.** `mixPoses(a, b, k)` for anything that involves a mocap pose. It mixes the shoulders', hips' and pelvis'
  turns as turns; `poses.js`' `blend` mixes swing, out and twist as three numbers, which goes wrong where a limb
  points straight out sideways, and gives `NaN` for the extras a drawn pose lacks.
- **The ground.** Every clip is built so that nothing of the athlete is under the ground and a planted foot does not
  move. A pose that is a mix of two can dip: `onGround(pose)` lifts it by however much is under. To hold a foot still
  through a mix or a scripted move, take `footSlip(before, after, side)` from the root each frame the foot is in
  contact (`skeleton.js` says how).
- **Where things are.** `jointsOf(pose)` gives every joint, the hands and the soles' ends as `[x, y, z]` in the root's
  frame, without building anything: the boot at a kick's contact, the hands at a catch.
- **The build.** A pick of a sport downloads one file (`scripts/sportCopies.mjs`), so import `clips.js` statically
  from the sport's stage code if the athletes are to move this way from the first frame; each sport's chunk then
  carries its own copy. `loadClips()` makes a file of its own instead.

## How a trial becomes a clip

`assets-src/mocap/` (Python and numpy; `README.md` there has the commands).

1. **Read.** `bvh.py` parses the file and works out every joint's place and turn in every frame; `source.py` names
   the joints, converts to metres and mends the skeleton.
2. **Retarget** (`retarget.py`). No angle is copied: the capture's skeleton has other proportions, a rest pose with the
   legs apart and three spine bones where ours has one joint. The athlete is posed from where the captured body is.
   - Size: every length is scaled by our leg (0.88 m) over theirs, and every time by the square root of that
     ("Time" above).
   - Pelvis: the capture's pelvis turn; its place is the middle of the hip joints.
   - Chest: the line from the hips to the middle of the shoulders, and the shoulder line across it. The head keeps
     its own turn in the world.
   - Arms: the direction of the upper arm and of the forearm, and the way the elbow hinges; then turned at the
     shoulder by the little that takes a forearm out of our trunk, which is broader than theirs.
   - Legs, on his feet: two-bone IK puts our ankle where theirs was, the knee out of the hip-to-ankle line the way
     theirs was (and always in front of it). The sole's pitch comes from the ankle-to-toe line. A leg at its longest
     keeps 0.12 radians of bend: the last millimetres of a leg's length are the whole of the knee's last ten
     degrees, so a target a hair too far snapped the knee dead straight and back at every push-off.
   - Legs, down on the ground (the hips below about half their standing height): the capture's own thigh and shin
     directions, which keeps a tucked knee where it was; the feet are dragged about there anyway.
   - Ground: a foot the capture holds still is held still exactly, and kept from turning on the spot, until holding
     it would stretch the leg further than the capture's own and past a slightly bent knee: there it is let go, as a
     foot rolling off its toe is. A sole never goes under the ground (a raised heel puts our stiff foot on its
     toe), and the ankle rolls to lay a planted sole flat.
   - The ground is the athlete's: level and hard. The whole body is lifted by however much any part of it would be
     under the ground (several falls were captured on a crash mat, which gave way under the actor), by just what
     each frame needs and so not before he touches: a lift eased in ahead of a landing bent the fall, which read
     half of gravity, and he settled as onto a cushion. And where he hovers (nothing of him on the ground, the
     lowest part of him within 8 cm of it, his centre of mass falling at less than half of gravity, for 0.07 s or
     more) he is lowered onto it: a mat thicker than the floor he took off from, a mat springing back under him, a
     floor that was not level at the edge of what the cameras saw. Through a flight on either side of a hover he is
     lowered by what changes evenly from one end to the other, which moves where he lands without bending how he
     falls.
3. **Cut** (`clipbuild.py`). A one-shot is a range of frames, starting at the origin facing +Z (and, for the one
   clip that asks, with the turning he does in the air taken out). A cycle is one turn
   between two landings of the same foot, chosen where the two poses match best; what difference is left is spread
   over the turn so that it closes (for where a foot is from the hips, over the time that foot is in the air: spread
   over its time on the ground it stretched a leg that was already at its longest), its phase is turned to start on
   the left foot's landing, and its stride is the distance covered. The feet are planted against a ground that moves
   back a stride a turn.
4. **Sprint** (`sprint.py`): see "The sprint is made" below.
5. **Pack** (`pack.py`). 38 channels, rounded to a thousandth of a radian or of a metre (a ten-thousandth for a
   quaternion's part and for the hips' height, off which his fall is read), thinned to the keys between which a
   straight line stays within the channel's tolerance of every frame (0.2 to 0.7 of a degree; 2 mm, 0.6 mm for the
   hips' height), written as 16-bit integers in base64. The shoulders, the hips and the
   pelvis are kept as quaternions: three angles cannot be drawn between keys where a limb points straight out
   sideways. `sample.js` reads a limb's swing, out and twist off its quaternion at each sample.

`python3 -I assets-src/mocap/build_clips.py --raw <folder>` does all of it and prints, per clip, its size, how far a
planted foot strays and the lowest point of the body. It also writes `tests/fixtures/mocapProbe.json`: where its own
unpacked copy of each clip puts a few joints, which `tests/sportMocap.test.js` holds the game's sampler to; and the
table at the end of this file.

## The sprint is made, not captured

CMU has no sprint. Its fastest runs are 4.3 to 4.9 m/s over a stride (127_08, 104_01, 104_48, 127_07, 127_05,
16_55, 16_46); the one that goes round cleanly with both feet alike is 16_46, which is `runFast`. The faster ones
were looked at: their feet are noisy on the ground or their two steps differ. A run played faster is not a sprint (it is six steps a second, which is what the first
version's was). A sprint differs from a run in ways that can be said, and `assets-src/mocap/sprint.py` changes
`runFast` in those ways and no others:

- **Timing.** A sprinter's foot is on the ground over about the same stretch of ground as a runner's, so for a shorter
  time: each stance is shortened by the ratio of the speeds, which keeps the planted foot still on the ground at the
  new speed. The rest of each step is flight. The turn's time is two steps of the cadence asked for (3.8 a second).
- **Flight.** His centre of mass is put on the path a body takes in the air between each take-off and the next
  landing, and carried through each stance by the smooth curve that joins them.
- **Legs.** The leg in the air folds further and its thigh drives further forward. The leg on the ground is the run's.
- **Trunk.** Seven degrees more lean at the chest and three at the pelvis; the head stays as level as it was.
- **Arms.** A swing 2.4 times the run's about a middle further forward, the elbows nearer a right angle, and the
  upper arms turned outwards a little: a jogger's hands cross his body, a sprinter's pass his chin.

Everything else (the hips' sway and turn, the shoulders' counter-turn, the feet's angles) is the run's own on the new
timing, and the result goes through the same planting of the feet as a captured cycle. `clipInfo('sprint').about`
says it was made. The targets are those of the track literature for about 7 m/s as the motion work's reference
gathered them (Bissas and others 2019; Kivi and others 2001; Clark and others 2020 and 2025; Eaton 2021):

| | `runFast`, captured | `sprint`, made | Sprinters near 7 m/s |
| --- | --- | --- | --- |
| Speed | 4.25 m/s | 7.2 m/s | |
| Stride (two steps) | 2.94 m | 3.79 m | 3.7 to 4.0 m |
| Steps a second | 2.89 | 3.80 | 3.8 to 3.9 |
| A foot on the ground (sole within 1 cm) | 0.22 s | 0.15 s | 0.13 to 0.14 s |
| Of each step in the air | 36% | 44% | 46 to 52% |
| The thigh's forward peak, from straight down | 0.68, 0.77 | 1.13 | 0.98 to 1.33 |
| The swinging knee's fold | 1.75, 1.93 | 2.23 | 2.36 to 2.44 |
| Knee at touchdown; at toe-off | 0.40, 0.60; 0.34, 0.46 | 0.39, 0.58; 0.30, 0.44 | 0.58 to 0.61; 0.31 to 0.66 |
| The trunk's lean | 0.00 to 0.08 | 0.12 to 0.19 | 0.10 to 0.24 |
| The upper arm's whole swing | 0.62, 0.84 | 1.54, 1.90 | 2.06 to 2.36 at top speed |
| The elbow's bend, and how much it opens and closes | about 2.0; 0.81, 0.60 | about 1.5; 0.60, 0.45 | near a right angle; 1.17 to 1.47 |
| His centre of mass falls, in the air | 8.8, 10.4 m/s² | 9.9, 10.1 m/s² | 9.81 |
| The hips rise and fall | 7.0 cm | 3.9 cm | 3 to 6 cm |
| Each thigh's swing that is one sinusoid | 96%, 97% | 96%, 97% | very nearly all |

Angles are radians. What it is short of: the knee folds 7 degrees less than a sprinter's, he is in the air a little
less, his arms swing through four fifths of what a sprinter's do at top speed, and his elbows open and close half as
much (the run's own arms are a distance runner's, and making more of them than this made them look thrown about).
It is 7.2 m/s, a fast team-sport run, not a 10 m/s track sprint.

## Looking at it

`scripts/mocap/viewer.html` (in `npm run dev`: `/scripts/mocap/viewer.html`) plays every clip on the modelled athlete
from the side and the front, with the capture's own skeleton drawn over him when the build was run with
`--debug ui-shots/mocap/source` (not over `sprint`, which has no capture). `node scripts/mocap/sheets.mjs --out
ui-shots/mocap --video` writes a frame sheet and a video of every clip; `--only=sprint --count=16` draws more
moments of one. Neither is in the build (its one entry is `index.html`).

## Known limits

<!-- limits:start -->
- **Nothing in the game uses the module yet.** The stage still poses its athletes from `poses.js`.
- **The official site was down when this was built.** The trials are the BVH conversion from a mirror, and CMU's
  terms are quoted from that conversion's own copy of them (see "Its terms"). Re-read the terms at the source.
- **`sprint` is made, not captured** ("The sprint is made" above says how, and what it is short of). CMU's fastest
  clean run is `runFast`, 4.25 m/s. **Nothing was captured between 4.3 and 7.2 m/s**: a mix of the two by speed is
  all there is for 5 and 6 m/s, and it has not been looked at.
- **What CMU has no capture of**: a side-foot pass, dribbling a soccer ball, a header, a tackle, a goalkeeper's dive
  and a fall to the side. `kickStand` (a softer kick from a stand) is the nearest thing to a pass; a fall to either
  side is not here at all.
- **`backpedal` is a walk backwards** (1.2 m/s), not a defensive back's low pedal: the hips are high and the arms
  hang. It is the only backwards locomotion in the database that goes round cleanly, and CMU's name for the trial
  is "walk backwards". Played much faster than it was walked it will look hurried, not athletic.
- **`runStart` and `runStop` are a small person's easy runs**: they reach and leave about 3 m/s, not a sprint. The
  start takes two seconds to get there.
- **`catch` is unhurried**: the hands take a second to come up.
- **`carry` is not a capture of a man carrying a ball**: it is `run` with the right arm folded by `tucked()`.
- **`throw` is an actor miming a pass** (subject 79, "football"), feet planted. That trial's knees bend the wrong way
  in the data; the legs are solved with the knees forward instead, so they are ours, not his.
- **`fallFront` is a stunt**: a jump up and a belly flop onto a crash mat. The stuntman turned half round in the
  air; that turn is taken out (`straighten` in `clips_spec.py`), so he lands head the way he was facing, but it is
  no longer exactly what was captured. From its `apex` mark it reads as a man thrown forward. `slip` ends on his
  shoulders with his legs still in the air (the actor held it there): ease out of it into `getUpBack`. `stumble` is
  acted, and broad.
- **The falls land on turf as they landed on a mat.** The body stops dead where it meets the ground and the limbs go
  on for the tenth of a second the mat took to give; nothing was added for a hard landing.
- **`getUpBack` and `getUpFront` are played faster than they were done**, 2.25 and 1.6 times (`rate` in
  `clips_spec.py`; their `about` says so). They were captured unhurried, 5.5 s and 3.7 s at the athlete's size, and
  are 2.45 s and 2.28 s here. That is as fast as each can be played before his centre of mass would have to drop
  away at more than about 0.6 g as he straightens (read off the capture through 0.06 s of its own time); much
  faster and his feet would have to leave the ground. An athlete springing up in a game takes less, and CMU has no
  capture of that. Both end in a crouch, not standing straight.
- **`backflip` took off from the floor and landed on a mat.** The athlete's ground is level, so he is lowered onto it
  through the flight; its last half second, as he steps back off the mat's edge, is the least like what was done.
- **The first step of `sideStep` and the last of `runTurn`** stood 5 cm above the floor in the capture (the edge of
  what the cameras saw). He is lowered onto the ground there; his hips are that much lower than they were.
- **The feet.** The athlete's foot is one stiff piece with no toe joint: at push-off it stands on its toe tip where a
  real foot bends. His ankle pitches and rolls but does not turn, so a foot points where its knee does; the
  capture's feet toe out a little more. Down on the ground (a get-up, a roll) the feet are not planted: they follow
  the leg, and a boot's toe can sit a few millimetres in the turf.
- **The hands** do not move: the model's hand is one piece with the forearm, so there is no wrist and no grip, and
  CMU did not capture fingers. A catch brings the palms near the ball, no more.
- **The trunk is one joint.** The capture bends its spine along three bones; ours hinges at the hips. The chest goes
  where the shoulders were, so the silhouette holds, but a deep bend looks stiffer than it was.
- **Subjects 141 and 143** (the run that starts and stops, the catch, the backpedal) were fitted with an odd
  skeleton: short legs, and for 141 hips twice as wide as anyone's. The feet land where theirs did; the legs
  between are ours, up to 8 degrees from theirs in `backpedal`.
- **One build of athlete.** The ground and the trunk are worked out for the soccer model's measurements; the football
  model is 7% bulkier and its box-figure stand-in has wider shoulders. Arms clear its trunk by less.
<!-- limits:end -->

## The clips

<!-- clips:start -->
| Clip | CMU trial, frames | Length | Loop | Stride, speed | What it is |
| --- | --- | --- | --- | --- | --- |
| `jog` | 16_35, 52-149 | 0.83 s, 50 frames | yes | 2.41 m, 2.91 m/s | an easy jog, about 2.9 m/s |
| `run` | 09_01, 41-130 | 0.75 s, 45 frames | yes | 2.74 m, 3.65 m/s | a run, about 3.7 m/s |
| `runFast` | 16_46, 19-100 | 0.69 s, 42 frames | yes | 2.94 m, 4.25 m/s | the fastest clean run CMU has, about 4.3 m/s |
| `sprint` | 16_46, 19-100 | 0.53 s, 32 frames | yes | 3.79 m, 7.20 m/s | a sprint, about 7 m/s: made from runFast, not captured (CMU has no sprint) |
| `backpedal` | 141_31, 128-190 | 1.13 s, 68 frames | yes | 1.39 m, 1.23 m/s | walking backwards, 1.2 m/s, facing the way he came from |
| `runStart` | 143_03, 130-238 | 1.97 s, 118 frames |  |  | from standing into a run: four strides in two seconds, ending at about 3 m/s |
| `runStop` | 143_02, 0-126 | 2.30 s, 138 frames |  |  | from a run at about 3 m/s to a stand in three strides and two seconds |
| `runTurn` | 127_15, 0-162 | 1.38 s, 83 frames |  |  | a run bending 60 degrees to the left |
| `sideStep` | 127_13, 0-184 | 1.57 s, 94 frames |  |  | a run with a side step to the left and back: a dodge |
| `kick` | 10_03, 52-240 | 1.60 s, 96 frames |  |  | a step, the left foot planted, an instep kick with the right, and the step down |
| `kickStand` | 10_01, 500-700 | 1.70 s, 102 frames |  |  | from standing: one step and a kick with the right foot, turning with it |
| `throw` | 79_91, 184-300 | 1.97 s, 118 frames |  |  | a quarterback's pass: the ball by the right ear, the left arm pointing, thrown overhand |
| `catch` | 143_22, 484-566 | 1.50 s, 90 frames |  |  | standing, both hands come up and take a ball in front of the chest |
| `jump` | 16_01, 56-232 | 1.52 s, 91 frames |  |  | a standing jump straight up |
| `jumpHigh` | 16_03, 100-310 | 1.80 s, 108 frames |  |  | a deep crouch and a high jump, both arms thrown up |
| `leap` | 49_05, 0-150 | 1.28 s, 77 frames |  |  | a running leap off the right foot onto the left, and on |
| `diveRoll` | 127_23, 20-270 | 2.12 s, 127 frames |  |  | a run, a dive onto the hands, a roll over the shoulders and up onto the feet |
| `fallBack` | 90_18, 56-236 | 1.53 s, 92 frames |  |  | his feet go from under him and he lands flat on his back |
| `fallFront` | 90_16, 252-480 | 1.93 s, 116 frames |  |  | a crouch, a jump up, and he comes down flat on his front, head the way he was facing |
| `slip` | 90_17, 300-470 | 1.45 s, 87 frames |  |  | a step, the foot slides away in front and he sits down hard, legs in the air |
| `stumble` | 104_13, 62-196 | 1.18 s, 71 frames |  |  | shoved from behind: he lurches forward, arms out, and staggers three steps, still bent over |
| `getUpBack` | 140_08, 60-680 | 2.45 s, 147 frames |  |  | from flat on his back: sits up, turns onto a knee and stands, knees bent (2.25 times as fast as done) |
| `getUpFront` | 140_01, 190-600 | 2.28 s, 137 frames |  |  | from flat on his front: pushes up onto hands and knees and stands (1.6 times as fast as done) |
| `celebrate` | 79_69, 104-278 | 2.95 s, 177 frames |  |  | both arms thrown up in a V and held, then brought down to the hips |
| `backflip` | 87_03, 96-246 | 2.70 s, 162 frames |  |  | a hop, then a standing back somersault |
<!-- clips:end -->
