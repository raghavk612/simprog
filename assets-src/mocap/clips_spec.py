"""Which frames of which CMU trials become which clips. `trial` is subject_trial of the CMU Graphics Lab Motion Capture
Database; frames count from 0 at the capture's first frame, as the file has them (120 a second for most trials, 60
for those CAPTURED_AT names).

  kind 'cycle'    one turn of a run: `between` (first, last) frames to look for the best-matching turn in, or `turn`
                  (first, last, zero) to name it (zero: a frame at which the left foot lands, the clip's phase 0)
  kind 'oneshot'  `frames` (first, last); `marks` {name: frame} are moments worth knowing (a kick's contact; a
                  flight's takeoff and land, and a fall's impact, are the frames at which the built clip leaves the
                  ground and first touches it again);
                  `rate` plays it faster than it was done (1.5: half as fast again; the clip's `about` says so);
                  `lock` False leaves the feet unplanted (a roll, a get-up); `straighten` is a frame from which his
                  turning is taken out
  kind 'sprint'   made from the cycle named by `of` (sprint.py says how); it has no frames of its own

A clip's time is the capture's at the athlete's size: a performer smaller than him by s was that much quicker, by the
square root of s (retarget.Analysis.fps), before any `rate`.
"""

# The rate each trial was captured at, where it is not 120 frames a second: by trial, else by subject. The BVH
# conversion stamps every file 120; CMU's own C3D files carry the true rate, and the KIT Whole-Body Human Motion
# Database, which imported them, lists it per file (motion-database.humanoids.kit.edu, motions 1061 (subject 143),
# 1083 (79), 1097 (87), 1013 (140), 1103 (90)): 143 and 79 are 60 throughout, 87_03 to 87_05 are 60, 140 and
# 90_16 to 90_18 are 120. 141 is not in that listing; its runs fall at 45 to 61 m/s^2 read at 120, four times what
# anything falls at, and the "walk backwards" of 141_31 takes four steps a second. The free fall of the others used
# here (9, 10, 16, 49, 90, 104, 127) is 9 to 15 m/s^2 at 120: they are what they say.
CAPTURED_AT = {'79': 60, '87_03': 60, '141': 60, '143': 60}


def captured_at(trial):
    """The frames a second a trial was captured at."""
    return CAPTURED_AT.get(trial, CAPTURED_AT.get(trial.split('_')[0], 120))


CLIPS = [
    # ---- cycles: driven by the distance covered
    dict(name='jog', trial='16_35', kind='cycle', between=(0, 161), about='an easy jog, about 2.9 m/s'),
    dict(name='run', trial='09_01', kind='cycle', between=(0, 147), about='a run, about 3.7 m/s'),
    dict(name='runFast', trial='16_46', kind='cycle', between=(0, 135),
         about='the fastest clean run CMU has, about 4.3 m/s'),
    dict(name='sprint', kind='sprint', of='runFast',
         about='a sprint, about 7 m/s: made from runFast, not captured (CMU has no sprint)'),
    dict(name='backpedal', trial='141_31', kind='cycle', between=(60, 230),
         about='walking backwards, 1.2 m/s, facing the way he came from'),
    # ---- running that starts, stops and turns
    dict(name='runStart', trial='143_03', kind='oneshot', frames=(130, 238),
         about='from standing into a run: four strides in two seconds, ending at about 3 m/s'),
    dict(name='runStop', trial='143_02', kind='oneshot', frames=(0, 126),
         about='from a run at about 3 m/s to a stand in three strides and two seconds'),
    dict(name='runTurn', trial='127_15', kind='oneshot', frames=(0, 162),
         about='a run bending 60 degrees to the left'),
    dict(name='sideStep', trial='127_13', kind='oneshot', frames=(0, 184),
         about='a run with a side step to the left and back: a dodge'),
    # ---- the ball
    dict(name='kick', trial='10_03', kind='oneshot', frames=(52, 240), marks={'plant': 122, 'contact': 137},
         about='a step, the left foot planted, an instep kick with the right, and the step down'),
    dict(name='kickStand', trial='10_01', kind='oneshot', frames=(500, 700), marks={'plant': 574, 'contact': 596},
         about='from standing: one step and a kick with the right foot, turning with it'),
    dict(name='throw', trial='79_91', kind='oneshot', frames=(184, 300), marks={'release': 248},
         about='a quarterback\'s pass: the ball by the right ear, the left arm pointing, thrown overhand'),
    dict(name='catch', trial='143_22', kind='oneshot', frames=(484, 566), marks={'catch': 528},
         about='standing, both hands come up and take a ball in front of the chest'),
    # ---- off the ground
    dict(name='jump', trial='16_01', kind='oneshot', frames=(56, 232), marks={'takeoff': 128, 'apex': 150, 'land': 174},
         about='a standing jump straight up'),
    dict(name='jumpHigh', trial='16_03', kind='oneshot', frames=(100, 310),
         marks={'takeoff': 180, 'apex': 215, 'land': 250},
         about='a deep crouch and a high jump, both arms thrown up'),
    dict(name='leap', trial='49_05', kind='oneshot', frames=(0, 150), marks={'takeoff': 51, 'apex': 80, 'land': 107},
         about='a running leap off the right foot onto the left, and on'),
    dict(name='diveRoll', trial='127_23', kind='oneshot', frames=(20, 270), lock=False,
         marks={'takeoff': 68, 'hands': 83, 'ground': 140},
         about='a run, a dive onto the hands, a roll over the shoulders and up onto the feet'),
    # ---- down, and up again
    dict(name='fallBack', trial='90_18', kind='oneshot', frames=(56, 236), marks={'impact': 123},
         about='his feet go from under him and he lands flat on his back'),
    dict(name='fallFront', trial='90_16', kind='oneshot', frames=(252, 480), straighten=346,
         marks={'takeoff': 346, 'apex': 394, 'impact': 437},
         about='a crouch, a jump up, and he comes down flat on his front, head the way he was facing'),
    dict(name='slip', trial='90_17', kind='oneshot', frames=(300, 470), marks={'impact': 425},
         about='a step, the foot slides away in front and he sits down hard, legs in the air'),
    dict(name='stumble', trial='104_13', kind='oneshot', frames=(62, 196),
         about='shoved from behind: he lurches forward, arms out, and staggers three steps, still bent over'),
    # The get-ups were done unhurried (5.5 s and 3.7 s at the athlete's size). Each is played as fast as it can be
    # before his centre of mass would have to drop away at more than about 0.6 g as he straightens (read off the
    # capture through 0.06 s of its own time); much faster and his feet would have to leave the ground.
    dict(name='getUpBack', trial='140_08', kind='oneshot', frames=(60, 680), rate=2.25, lock=False,
         about='from flat on his back: sits up, turns onto a knee and stands, knees bent (2.25 times as fast as done)'),
    dict(name='getUpFront', trial='140_01', kind='oneshot', frames=(190, 600), rate=1.6, lock=False,
         about='from flat on his front: pushes up onto hands and knees and stands (1.6 times as fast as done)'),
    # ---- after the whistle
    dict(name='celebrate', trial='79_69', kind='oneshot', frames=(104, 278),
         about='both arms thrown up in a V and held, then brought down to the hips'),
    dict(name='backflip', trial='87_03', kind='oneshot', frames=(96, 246), lock=False,
         marks={'takeoff': 142, 'apex': 158, 'land': 175},
         about='a hop, then a standing back somersault'),
]


def trials():
    """Every trial the clips are cut from, once each, in order."""
    seen = []
    for clip in CLIPS:
        if 'trial' in clip and clip['trial'] not in seen:
            seen.append(clip['trial'])
    return seen


if __name__ == '__main__':
    print('\n'.join(trials()))
