"""Which frames of which CMU trials become which clips. `trial` is subject_trial of the CMU Graphics Lab Motion Capture
Database; frames count from 0 at the capture's first frame, 120 a second.

  kind 'cycle'    one turn of a run: `between` (first, last) frames to look for the best-matching turn in, or `turn`
                  (first, last, zero) to name it (zero: a frame at which the left foot lands, the clip's phase 0)
  kind 'oneshot'  `frames` (first, last); `marks` {name: frame} are moments worth knowing (a kick's contact);
                  `rate` plays it faster than it was done (1.5: half as fast again); `lock` False leaves the feet
                  unplanted (a roll, a get-up); `straighten` is a frame from which his turning is taken out
"""

CLIPS = [
    # ---- cycles: driven by the distance covered
    dict(name='jog', trial='16_35', kind='cycle', between=(0, 161), about='an easy jog, about 3 m/s'),
    dict(name='run', trial='09_01', kind='cycle', between=(0, 147), about='a run, about 3.7 m/s'),
    dict(name='sprint', trial='143_01', kind='cycle', between=(0, 99), about='a sprint, about 7 m/s'),
    dict(name='backpedal', trial='141_31', kind='cycle', between=(60, 230),
         about='going backwards at a quick walk, facing the way he came from'),
    # ---- running that starts, stops and turns
    dict(name='runStart', trial='143_03', kind='oneshot', frames=(116, 238),
         about='from standing into a sprint: four strides, ending at speed'),
    dict(name='runStop', trial='143_02', kind='oneshot', frames=(0, 150),
         about='from a sprint to a stand in three strides'),
    dict(name='runTurn', trial='127_15', kind='oneshot', frames=(0, 162),
         about='a run bending 60 degrees to the left'),
    dict(name='sideStep', trial='127_13', kind='oneshot', frames=(0, 184),
         about='a run with a side step to the left and back: a dodge'),
    # ---- the ball
    dict(name='kick', trial='10_03', kind='oneshot', frames=(52, 240), marks={'plant': 122, 'contact': 137},
         about='a step, the left foot planted, an instep kick with the right, and the step down'),
    dict(name='kickStand', trial='10_01', kind='oneshot', frames=(500, 700), marks={'plant': 574, 'contact': 596},
         about='from standing: one step and a kick with the right foot, turning with it'),
    dict(name='throw', trial='79_91', kind='oneshot', frames=(150, 300), marks={'release': 248},
         about='a quarterback\'s pass: the ball by the right ear, the left arm pointing, thrown overhand'),
    dict(name='catch', trial='143_22', kind='oneshot', frames=(484, 566), marks={'catch': 528},
         about='standing, both hands come up and take a ball in front of the chest'),
    # ---- off the ground
    dict(name='jump', trial='16_01', kind='oneshot', frames=(56, 232), marks={'takeoff': 128, 'apex': 150, 'land': 174},
         about='a standing jump straight up'),
    dict(name='jumpHigh', trial='16_03', kind='oneshot', frames=(100, 310),
         marks={'takeoff': 180, 'apex': 215, 'land': 250},
         about='a deep crouch and a high jump, both arms thrown up'),
    dict(name='leap', trial='49_05', kind='oneshot', frames=(0, 150), marks={'takeoff': 45, 'apex': 80, 'land': 107},
         about='a running leap off the right foot onto the left, and on'),
    dict(name='diveRoll', trial='127_23', kind='oneshot', frames=(20, 270), lock=False,
         marks={'takeoff': 65, 'ground': 140},
         about='a run, a dive onto the hands, a roll over the shoulders and up onto the feet'),
    # ---- down, and up again
    dict(name='fallBack', trial='90_18', kind='oneshot', frames=(56, 236), marks={'impact': 134},
         about='his feet go from under him and he lands flat on his back'),
    dict(name='fallFront', trial='90_16', kind='oneshot', frames=(252, 480), straighten=346,
         marks={'takeoff': 346, 'apex': 394, 'impact': 445},
         about='a crouch, a jump up, and he comes down flat on his front, head the way he was facing'),
    dict(name='slip', trial='90_17', kind='oneshot', frames=(300, 470), marks={'impact': 432},
         about='a step, the foot slides away in front and he sits down hard, legs in the air'),
    dict(name='stumble', trial='104_13', kind='oneshot', frames=(62, 196),
         about='shoved from behind: he lurches forward, arms out, and staggers three steps, still bent over'),
    dict(name='getUpBack', trial='140_08', kind='oneshot', frames=(60, 680), rate=1.5, lock=False,
         about='from flat on his back: sits up, turns onto a knee and stands, knees bent'),
    dict(name='getUpFront', trial='140_01', kind='oneshot', frames=(190, 600), rate=1.5, lock=False,
         about='from flat on his front: pushes up onto hands and knees and stands'),
    # ---- after the whistle
    dict(name='celebrate', trial='79_69', kind='oneshot', frames=(100, 500),
         about='both arms thrown up in a V, hands to the hips, a lean and a sweep of the arm, arms up again'),
    dict(name='backflip', trial='87_03', kind='oneshot', frames=(96, 246), lock=False,
         marks={'takeoff': 139, 'apex': 164, 'land': 184},
         about='a hop, then a standing back somersault'),
]


def trials():
    """Every trial the clips are cut from, once each, in order."""
    seen = []
    for clip in CLIPS:
        if clip['trial'] not in seen:
            seen.append(clip['trial'])
    return seen


if __name__ == '__main__':
    print('\n'.join(trials()))
