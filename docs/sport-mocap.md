# Motion capture for the football and soccer athletes

The stage athletes' poses were drawn by hand as sums of sines (`src/sports/stage/poses.js`). `src/sports/stage/mocap/`
adds real people's movement, captured in a lab and retargeted to the same rig: running at three speeds, kicking,
throwing, catching, jumping, falling, getting up. Nothing in the game uses it yet; this is the module and how it was
made, for whoever wires it into a play.

## Where the motion comes from

The **CMU Graphics Lab Motion Capture Database**, <http://mocap.cs.cmu.edu/>, recorded at Carnegie Mellon University
with a Vicon system at 120 frames a second. Each clip is some frames of one trial (`subject_trial`); the table at the
end of this file names them.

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

## What is in the module

| File | What it is |
| --- | --- |
| `clips.js` | the clips: per clip a few facts and its channels as base64 text. Generated; about 180 KB |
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
const run = clipInfo('run'); // { loop: true, stride: 2.74, speed: 3.69, duration, contacts, ... }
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
  best near. Blend jog, run and sprint by speed with `mixPoses` at the same phase (then the stride is the blend of
  theirs). `backpedal` goes backwards: its anchor moves against the way he faces (`clipInfo('backpedal').back`).
- **One-shots.** `clipInfo(name).marks` are the moments that matter (a kick's `contact`, a throw's `release`, a jump's
  `takeoff`, `apex` and `land`, a fall's `impact`), in seconds; `contacts.l` and `contacts.r` are when each foot is on
  the ground; `travel` is where it leaves him. A clip can be entered late: `fallFront` from its `apex` is a man
  already in the air.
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
   - Size: everything is scaled by our leg (0.88 m) over theirs.
   - Pelvis: the capture's pelvis turn; its place is the middle of the hip joints.
   - Chest: the line from the hips to the middle of the shoulders, and the shoulder line across it. The head keeps
     its own turn in the world.
   - Arms: the direction of the upper arm and of the forearm, and the way the elbow hinges; then turned at the
     shoulder by the little that takes a forearm out of our trunk, which is broader than theirs.
   - Legs, on his feet: two-bone IK puts our ankle where theirs was, the knee out of the hip-to-ankle line the way
     theirs was (and always in front of it). The sole's pitch comes from the ankle-to-toe line.
   - Legs, down on the ground (the hips below about half their standing height): the capture's own thigh and shin
     directions, which keeps a tucked knee where it was; the feet are dragged about there anyway.
   - Ground: a foot the capture holds still is held still exactly, and kept from turning on the spot; a sole never
     goes under the ground (a raised heel puts our stiff foot on its toe); the ankle rolls to lay a planted sole flat;
     and the whole body is lifted by however much any part of it would be under the ground (several falls were
     captured on a crash mat, which gave way under the actor).
3. **Cut** (`clipbuild.py`). A one-shot is a range of frames, starting at the origin facing +Z (and, for the one
   clip that asks, with the turning he does in the air taken out). A cycle is one turn
   between two landings of the same foot, chosen where the two poses match best; what difference is left is spread
   over the turn so that it closes, its phase is turned to start on the left foot's landing, and its stride is the
   distance covered. The feet are planted against a ground that moves back a stride a turn.
4. **Pack** (`pack.py`). 38 channels, rounded to a thousandth of a radian or of a metre (a ten-thousandth for a
   quaternion's part), thinned to the keys between which a straight line stays within the channel's tolerance of
   every frame (0.2 to 0.7 of a degree; 2 mm), written as 16-bit integers in base64. The shoulders, the hips and the
   pelvis are kept as quaternions: three angles cannot be drawn between keys where a limb points straight out
   sideways. `sample.js` reads a limb's swing, out and twist off its quaternion at each sample.

`python3 -I assets-src/mocap/build_clips.py --raw <folder>` does all of it and prints, per clip, its size, how far a
planted foot strays and the lowest point of the body. It also writes `tests/fixtures/mocapProbe.json`: where its own
unpacked copy of each clip puts a few joints, which `tests/sportMocap.test.js` holds the game's sampler to; and the
table at the end of this file.

## Looking at it

`scripts/mocap/viewer.html` (in `npm run dev`: `/scripts/mocap/viewer.html`) plays every clip on the modelled athlete
from the side and the front, with the capture's own skeleton drawn over him when the build was run with
`--debug ui-shots/mocap/source`. `node scripts/mocap/sheets.mjs --out ui-shots/mocap --video` writes a frame sheet and
a video of every clip. Neither is in the build (its one entry is `index.html`).

## Known limits

<!-- limits:start -->
- **Nothing in the game uses the module yet.** The stage still poses its athletes from `poses.js`.
- **The official site was down when this was built.** The trials are the BVH conversion from a mirror, and CMU's
  terms are quoted from that conversion's own copy of them (see "Its terms"). Re-read the terms at the source.
- **What CMU has no capture of**: a side-foot pass, dribbling a soccer ball, a header, a tackle, a goalkeeper's dive
  and a fall to the side. `kickStand` (a softer kick from a stand) is the nearest thing to a pass; a fall to either
  side is not here at all. There is no capture of a sprint by name either: `sprint` is the fastest run in the
  database (subject 143), 6.1 m/s by a short runner, which is 7.3 m/s at our leg length.
- **`backpedal` is a brisk backwards walk** (2.7 m/s), not a defensive back's low pedal: the hips are high and the
  arms hang. It is the only backwards locomotion in the database that goes round cleanly.
- **`carry` is not a capture of a man carrying a ball**: it is `run` with the right arm folded by `tucked()`.
- **`throw` is an actor miming a pass** (subject 79, "football"), feet planted. That trial's knees bend the wrong way
  in the data; the legs are solved with the knees forward instead, so they are ours, not his.
- **`fallFront` is a stunt**: a jump up and a belly flop onto a crash mat. The stuntman turned half round in the
  air; that turn is taken out (`straighten` in `clips_spec.py`), so he lands head the way he was facing, but it is
  no longer exactly what was captured. From its `apex` mark it reads as a man thrown forward. `slip` ends on his
  shoulders with his legs still in the air (the actor held it there): ease out of it into `getUpBack`. `stumble` is
  acted, and broad.
- **`getUpBack` and `getUpFront` are played half as fast again** as they were done (`rate` in `clips_spec.py`), and
  both end in a crouch, not standing straight.
- **The feet.** The athlete's foot is one stiff piece with no toe joint: at push-off it stands on its toe tip where a
  real foot bends. His ankle pitches and rolls but does not turn, so a foot points where its knee does; the
  capture's feet toe out a little more. Down on the ground (a get-up, a roll) the feet are not planted: they follow
  the leg, and a boot's toe can sit a few millimetres in the turf.
- **The hands** do not move: the model's hand is one piece with the forearm, so there is no wrist and no grip, and
  CMU did not capture fingers. A catch brings the palms near the ball, no more.
- **The trunk is one joint.** The capture bends its spine along three bones; ours hinges at the hips. The chest goes
  where the shoulders were, so the silhouette holds, but a deep bend looks stiffer than it was.
- **Subjects 141 and 143** (the sprint, the run that starts and stops, the catch, the backpedal) were fitted with an
  odd skeleton: short legs, and for 141 hips twice as wide as anyone's. The feet land where theirs did; the legs
  between are ours, up to 8 degrees from theirs in `backpedal`.
- **Speed.** Clips are scaled by leg length, time is kept: a short subject's run comes out faster than it was run.
- **One build of athlete.** The ground and the trunk are worked out for the soccer model's measurements; the football
  model is 7% bulkier and its box-figure stand-in has wider shoulders. Arms clear its trunk by less.
<!-- limits:end -->

## The clips

<!-- clips:start -->
| Clip | CMU trial, frames | Length | Loop | Stride, speed | What it is |
| --- | --- | --- | --- | --- | --- |
| `jog` | 16_35, 52-149 | 0.81 s, 48 frames | yes | 2.41 m, 3.0 m/s | an easy jog, about 3 m/s |
| `run` | 09_01, 41-130 | 0.74 s, 44 frames | yes | 2.74 m, 3.7 m/s | a run, about 3.7 m/s |
| `sprint` | 143_01, 8-52 | 0.37 s, 22 frames | yes | 2.66 m, 7.3 m/s | a sprint, about 7 m/s |
| `backpedal` | 141_31, 129-191 | 0.52 s, 31 frames | yes | 1.37 m, 2.7 m/s | going backwards at a quick walk, facing the way he came from |
| `runStart` | 143_03, 116-238 | 1.03 s, 62 frames |  |  | from standing into a sprint: four strides, ending at speed |
| `runStop` | 143_02, 0-150 | 1.27 s, 76 frames |  |  | from a sprint to a stand in three strides |
| `runTurn` | 127_15, 0-162 | 1.37 s, 82 frames |  |  | a run bending 60 degrees to the left |
| `sideStep` | 127_13, 0-184 | 1.55 s, 93 frames |  |  | a run with a side step to the left and back: a dodge |
| `kick` | 10_03, 52-240 | 1.58 s, 95 frames |  |  | a step, the left foot planted, an instep kick with the right, and the step down |
| `kickStand` | 10_01, 500-700 | 1.68 s, 101 frames |  |  | from standing: one step and a kick with the right foot, turning with it |
| `throw` | 79_91, 150-300 | 1.27 s, 76 frames |  |  | a quarterback's pass: the ball by the right ear, the left arm pointing, thrown overhand |
| `catch` | 143_22, 484-566 | 0.70 s, 42 frames |  |  | standing, both hands come up and take a ball in front of the chest |
| `jump` | 16_01, 56-232 | 1.48 s, 89 frames |  |  | a standing jump straight up |
| `jumpHigh` | 16_03, 100-310 | 1.77 s, 106 frames |  |  | a deep crouch and a high jump, both arms thrown up |
| `leap` | 49_05, 0-150 | 1.27 s, 76 frames |  |  | a running leap off the right foot onto the left, and on |
| `diveRoll` | 127_23, 20-270 | 2.10 s, 126 frames |  |  | a run, a dive onto the hands, a roll over the shoulders and up onto the feet |
| `fallBack` | 90_18, 56-236 | 1.52 s, 91 frames |  |  | his feet go from under him and he lands flat on his back |
| `fallFront` | 90_16, 252-480 | 1.92 s, 115 frames |  |  | a crouch, a jump up, and he comes down flat on his front, head the way he was facing |
| `slip` | 90_17, 300-470 | 1.43 s, 86 frames |  |  | a step, the foot slides away in front and he sits down hard, legs in the air |
| `stumble` | 104_13, 62-196 | 1.13 s, 68 frames |  |  | shoved from behind: he lurches forward, arms out, and staggers three steps, still bent over |
| `getUpBack` | 140_08, 60-680 | 3.45 s, 207 frames |  |  | from flat on his back: sits up, turns onto a knee and stands, knees bent |
| `getUpFront` | 140_01, 190-600 | 2.28 s, 137 frames |  |  | from flat on his front: pushes up onto hands and knees and stands |
| `celebrate` | 79_69, 100-500 | 3.35 s, 201 frames |  |  | both arms thrown up in a V, hands to the hips, a lean and a sweep of the arm, arms up again |
| `backflip` | 87_03, 96-246 | 1.27 s, 76 frames |  |  | a hop, then a standing back somersault |
<!-- clips:end -->
