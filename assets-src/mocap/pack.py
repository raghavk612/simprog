"""Clips as compact text for src/sports/stage/mocap/clips.js, and back.

A clip is its channels (CHANNELS, 38 of them, in the order src/sports/stage/mocap/sample.js reads them in). Each channel is rounded to
whole steps (a thousandth of a radian or of a metre, a ten-thousandth for a quaternion's part and for the hips' height), then thinned to the
keys a straight line between which stays within the channel's tolerance of every frame (reduce(): the error is bounded,
rounding included). A channel is written as little-endian 16-bit integers: its number of keys, each key's frame, each
key's value. The clip's channels end to end are base64 text.
"""
import base64
import numpy as np

ANGLE, METRE, QUAT = 1000, 1000, 10000
FINE = 10000                 # the hips' height, to a tenth of a millimetre: how he falls in the air is read off it
# name, steps per unit, tolerance (in the channel's own unit)
QUAT_TOL = 0.0025            # a quaternion's part: about a third of a degree of turn
_quat = lambda name: tuple((f'{name}{k}', QUAT, QUAT_TOL) for k in 'XYZW')
CHANNELS = (
    ('lean', ANGLE, 0.006), ('twist', ANGLE, 0.006), ('tilt', ANGLE, 0.006),
    ('head', ANGLE, 0.012), ('headTurn', ANGLE, 0.012), ('headTilt', ANGLE, 0.012),
    *_quat('hips'),
    ('height', FINE, 0.0006), ('moveX', METRE, 0.002), ('moveZ', METRE, 0.002), ('turn', ANGLE, 0.004),
    *_quat('lArm.q'), ('lArm.elbow', ANGLE, 0.01),
    *_quat('rArm.q'), ('rArm.elbow', ANGLE, 0.01),
    *_quat('lLeg.q'), ('lLeg.knee', ANGLE, 0.004), ('lLeg.ankle', ANGLE, 0.008), ('lLeg.footRoll', ANGLE, 0.01),
    *_quat('rLeg.q'), ('rLeg.knee', ANGLE, 0.004), ('rLeg.ankle', ANGLE, 0.008), ('rLeg.footRoll', ANGLE, 0.01),
)
QUATS = (('q', 'hips'), ('lArm.q', 'lArm.q'), ('rArm.q', 'rArm.q'), ('lLeg.q', 'lLeg.q'), ('rLeg.q', 'rLeg.q'))


def channels_of(pose):
    """A solved pose (retarget.solve) as {channel name: array}, each quaternion split into its four numbers."""
    out = {k: np.asarray(v, dtype=float) for k, v in pose.items() if np.ndim(v) == 1}
    for key, name in QUATS:
        for i, part in enumerate('XYZW'):
            out[f'{name}{part}'] = np.asarray(pose[key][:, i], dtype=float)
    return out


def reduce(values, tolerance):
    """The indices of the keys to keep: between two kept keys a straight line stays within `tolerance` of every value
    (Ramer-Douglas-Peucker on the value alone). `values` are in steps; the kept values are rounded to whole steps and
    the tolerance covers that rounding."""
    n = len(values)
    rounded = np.round(values)
    keep = np.zeros(n, dtype=bool)
    keep[0] = keep[-1] = True
    stack = [(0, n - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        t = np.arange(a + 1, b)
        line = rounded[a] + (rounded[b] - rounded[a]) * (t - a) / (b - a)
        err = np.abs(line - values[a + 1:b])
        worst = int(np.argmax(err))
        if err[worst] > tolerance:
            mid = a + 1 + worst
            keep[mid] = True
            stack.append((a, mid))
            stack.append((mid, b))
    return np.flatnonzero(keep)


def pack(channels, loop):
    """-> (base64 text, key count, worst error per channel in its own unit). A looping clip gets its first frame
    again as frame N, so the last stretch of the turn is a stretch like any other."""
    words = []
    keys = 0
    worst = {}
    for name, steps, tol in CHANNELS:
        v = np.asarray(channels[name], dtype=float) * steps
        if loop:
            v = np.append(v, v[0])
        if np.abs(v).max() > 32767:
            raise ValueError(f'{name} does not fit 16 bits')
        idx = reduce(v, tol * steps)
        kept = np.round(v[idx]).astype(int)
        back = np.interp(np.arange(len(v)), idx, kept)
        worst[name] = float(np.abs(back - v).max() / steps)
        words += [len(idx), *idx.tolist(), *kept.tolist()]
        keys += len(idx)
    raw = np.array(words, dtype='<i2').tobytes()
    return base64.b64encode(raw).decode('ascii'), keys, worst


def unpack(text, frames, loop):
    """The clip back as {channel name: array of `frames` values}: what the game's sampler sees at whole frames."""
    words = np.frombuffer(base64.b64decode(text), dtype='<i2').astype(int)
    out, i = {}, 0
    for name, steps, _tol in CHANNELS:
        count = words[i]
        idx = words[i + 1:i + 1 + count]
        val = words[i + 1 + count:i + 1 + 2 * count]
        i += 1 + 2 * count
        out[name] = np.interp(np.arange(frames), idx, val) / steps
    return out


def pose_of(channels):
    """{channel name: array} back in the shape rig.forward takes."""
    out = dict(channels)
    for key, name in QUATS:
        out[key] = np.stack([channels[f'{name}{part}'] for part in 'XYZW'], axis=1)
    return out
