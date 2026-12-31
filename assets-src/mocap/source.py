"""A CMU trial as the retargeter wants it: named joints in metres, in a frame where Y is up.

The trials are the BVH conversion of the CMU Graphics Lab Motion Capture Database (see README.md). That conversion
places the children of a bone that has several (the thorax: neck and both collar bones; the wrist: hand and thumb) at
the bone's start, so its skeleton is short by the thorax and by the outer third of each forearm. The original
skeletons (ASF) give the wrist as half the radius, and the thorax as long as the upper back to within a few percent;
both are put back here.
"""
import numpy as np
from bvh import read_bvh, forward, end_positions

INCH = 0.0254
ASF_LENGTH = 0.45                # CMU's ASF files: lengths are inches / 0.45
UNIT = INCH / ASF_LENGTH         # metres per unit of the files
THORAX_TO_UPPER_BACK = 1.02      # the thorax bone against the upper back's (09.asf: 2.009 / 1.962)
SOURCE_FPS = 120

# our name -> the BVH conversion's joint
JOINTS = {
    'hips': 'Hips',
    'lHip': 'LeftUpLeg', 'lKnee': 'LeftLeg', 'lAnkle': 'LeftFoot', 'lToe': 'LeftToeBase',
    'rHip': 'RightUpLeg', 'rKnee': 'RightLeg', 'rAnkle': 'RightFoot', 'rToe': 'RightToeBase',
    'lowerBack': 'LowerBack', 'upperBack': 'Spine', 'thorax': 'Spine1',
    'neck': 'Neck', 'neck1': 'Neck1', 'head': 'Head',
    'lClavicle': 'LeftShoulder', 'lShoulder': 'LeftArm', 'lElbow': 'LeftForeArm', 'lWrist': 'LeftHand',
    'lHand': 'LeftFingerBase', 'lFingers': 'LeftHandIndex1',
    'rClavicle': 'RightShoulder', 'rShoulder': 'RightArm', 'rElbow': 'RightForeArm', 'rWrist': 'RightHand',
    'rHand': 'RightFingerBase', 'rFingers': 'RightHandIndex1',
}
ENDS = {'headTop': 'Head', 'lToeTip': 'LeftToeBase', 'rToeTip': 'RightToeBase',
        'lFingerTip': 'LeftHandIndex1', 'rFingerTip': 'RightHandIndex1'}


class Trial:
    """pos[name] (N, 3) metres, rot[name] (N, 3, 3) world rotations (identity in the files' rest pose: standing, facing
    +Z, arms out along X, left is +X), lengths of the bones, and `fps`."""

    def __init__(self, path):
        skel, frames, dt = read_bvh(path)
        offsets = skel.offsets.copy()
        idx = skel.index
        thorax = np.array([0.0, np.linalg.norm(offsets[idx['Spine1']]) * THORAX_TO_UPPER_BACK, 0.0])
        for child in ('Neck', 'LeftShoulder', 'RightShoulder'):
            if np.allclose(offsets[idx[child]], 0):
                offsets[idx[child]] = thorax
        for hand, fore in (('LeftHand', 'LeftForeArm'), ('RightHand', 'RightForeArm')):
            wrist = offsets[idx[hand]] / 2          # the wrist bone: half the radius, the same way
            for child in skel.names:
                j = idx[child]
                if skel.parents[j] == idx[hand] and np.allclose(offsets[j], 0):
                    offsets[j] = wrist
        skel.offsets = offsets
        frames = frames[1:]                          # the conversion's first frame is a T pose it added
        pos, rot = forward(skel, frames)
        ends = end_positions(skel, pos, rot)
        self.fps = round(1 / dt)
        self.n = len(frames)
        self.pos = {k: pos[:, idx[v]] * UNIT for k, v in JOINTS.items()}
        self.rot = {k: rot[:, idx[v]] for k, v in JOINTS.items()}
        for k, v in ENDS.items():
            self.pos[k] = ends[v] * UNIT
        length = lambda name: float(np.linalg.norm(offsets[idx[name]])) * UNIT
        self.bones = {
            'lThigh': length('LeftLeg'), 'lShin': length('LeftFoot'), 'rThigh': length('RightLeg'),
            'rShin': length('RightFoot'), 'lUpperArm': length('LeftForeArm'), 'rUpperArm': length('RightForeArm'),
            'lForearm': length('LeftHand') * 1.5, 'rForearm': length('RightHand') * 1.5,
            'lFoot': length('LeftToeBase'), 'rFoot': length('RightToeBase'),
            'hipWidth': float(abs(offsets[idx['LeftUpLeg']][0] - offsets[idx['RightUpLeg']][0])) * UNIT,
        }
        self.leg = (self.bones['lThigh'] + self.bones['lShin'] + self.bones['rThigh'] + self.bones['rShin']) / 2
        self.rest = {k: offsets[idx[v]] * UNIT for k, v in JOINTS.items()}


def unit(v, axis=-1):
    n = np.linalg.norm(v, axis=axis, keepdims=True)
    return v / np.where(n < 1e-12, 1, n)


def heading_of(trial):
    """The way the body faces in each frame, as a level unit vector (x, z), and how far to trust it (0 to 1). It is
    the hip line (right hip to left) crossed with up, so it holds through a forward or backward fall; lying on a side
    the hip line stands on end and the weight falls to nothing."""
    across = trial.pos['lHip'] - trial.pos['rHip']
    level = np.hypot(across[:, 0], across[:, 2])
    weight = np.clip(level / np.linalg.norm(across, axis=1), 0, 1) ** 4 + 1e-6
    # left x up = (-lz, 0, lx): a hip line along +X faces +Z
    fwd = np.stack([-across[:, 2], across[:, 0]], axis=1) / np.maximum(level, 1e-9)[:, None]
    return fwd, weight


def smooth_heading(trial, seconds=0.35):
    """heading_of, low-passed (a Gaussian of `seconds` sigma, weighted) and unwrapped: radians per frame."""
    fwd, weight = heading_of(trial)
    sigma = seconds * trial.fps
    half = int(np.ceil(sigma * 3))
    k = np.exp(-0.5 * (np.arange(-half, half + 1) / sigma) ** 2)
    pad = lambda a: np.pad(a, [(half, half)] + [(0, 0)] * (a.ndim - 1), mode='edge')
    w = pad(weight)
    v = pad(fwd * weight[:, None])
    num = np.stack([np.convolve(v[:, i], k, mode='valid') for i in range(2)], axis=1)
    den = np.convolve(w, k, mode='valid')
    mean = num / den[:, None]
    return np.unwrap(np.arctan2(mean[:, 0], mean[:, 1]))
