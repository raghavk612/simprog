# Building the mocap clips

`src/sports/stage/mocap/clips.js` is generated here from trials of the CMU Graphics Lab Motion Capture Database
(`docs/sport-mocap.md`: where they come from, their terms, what the module is). Python 3 and numpy; Pillow for the
survey sheets only.

```sh
python3 -m venv /tmp/mocap-venv && /tmp/mocap-venv/bin/pip install numpy pillow
sh assets-src/mocap/fetch.sh /tmp/cmu                      # the trials clips_spec.py names, as BVH text (about 40 MB)
/tmp/mocap-venv/bin/python -I assets-src/mocap/build_clips.py --raw /tmp/cmu --debug ui-shots/mocap/source
npx prettier --write src/sports/stage/mocap/clips.js       # the build writes plain lines; this is the repo's format
node --test tests/sportMocap.test.js
node scripts/mocap/sheets.mjs --out ui-shots/mocap --video # look at every clip
```

`-I` keeps Python from importing anything that lies beside the downloaded files. The build is deterministic: the same
trials give the same `clips.js` byte for byte.

| File | What it does |
| --- | --- |
| `clips_spec.py` | which frames of which trial become which clip, each clip's marks, and the rate each trial was captured at |
| `fetch.sh` | downloads those trials |
| `bvh.py` | reads a BVH file; every joint's place and turn in every frame |
| `source.py` | a trial with named joints in metres, at 120 frames a second whatever it was captured at; mends the conversion's skeleton; the heading |
| `rig.py` | the stage athlete's skeleton as numbers, and where a pose puts it (the game's sums, in numpy) |
| `retarget.py` | a trial as the athlete's channels: chest, arms, leg IK, planted feet, the ground (nothing under it, nothing hovering over it), time at the athlete's size |
| `clipbuild.py` | cuts a one-shot or one turn of a cycle; closes the loop; measures the stride and the slide |
| `sprint.py` | makes the sprint from the fastest run's turn: its timing, flight, legs, lean and arms |
| `pack.py` | rounds, thins to keys within a tolerance, writes base64; and reads it back |
| `build_clips.py` | all of the above for every clip; writes `clips.js`, the test's probe and the doc's table |
| `survey.py` | stick-figure sheets of raw trials, for choosing frames: `survey.py --raw /tmp/cmu --out /tmp/sheets 09_01` |

## Adding a clip

1. Find a trial in CMU's index (the mirror's `cmu-mocap-index-text.txt` lists every trial with a few words) and add it
   to a scratch list for `fetch.sh`, or fetch the one file by hand.
2. `survey.py` draws it every few frames from the side and the front with the frame numbers. Choose the frames.
3. Add a line to `clips_spec.py`. A cycle needs only `between`, the frames to look for the best turn in; a one-shot
   needs `frames`, and `marks` for the moments a play will want (a kick's `contact`). **Find out what rate the trial
   was captured at** (docs/sport-mocap.md, "Time"): the file says 120 whatever it was. If it leaves the ground, the
   test of how he falls will say so when the rate is wrong; if it does not, nothing will.
4. Build, then look at it on the athlete (`scripts/mocap/sheets.mjs --only=<name>`), with the capture's skeleton drawn
   over him. The numbers the build prints are not enough: a clip can pass every test and look wrong.

## What the build prints

```
jog   16_35   50f  0.83s keys   764   4.1KB slide L  6.0 R  7.7mm under  1.9mm lowest   -1.9mm stride 2.409m 2.91m/s
```

`keys`: how many keys the 38 channels keep in all. `slide`: the furthest a planted foot's grounded part strays from
where it stands, per foot, after packing (the test allows 12 mm). `under`: the deepest a sole goes under the ground.
`lowest`: the lowest point of the whole body (negative: under the ground). For a get-up or a roll `slide` is large and
means nothing: a foot that is low and slow counts as planted, and there it is being dragged.
