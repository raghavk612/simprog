"""Cuts clips out of an analysed trial (retarget.Analysis): a one-shot (a kick, a fall), or one turn of a cycle (a run)
made to loop, its phase starting as the left foot lands and its stride measured, so that driven by the distance
covered the feet do not slide.
"""
import numpy as np
import rig
from rig import unit, ry, quat_of, continuous_quat, mat_of
from retarget import SIDES, clear_arms, to_clip_frame, settle, grounded, runs

PAD = 14          # frames of the capture kept either side of a one-shot while it is solved, then dropped
OUT_FPS = 60      # poses a second in a one-shot


def strikes(an, side):
    """The frames at which a foot lands (its contacts' first frames)."""
    return [a for a, _b in runs(an.leg[side]['contact']) if a > 0]


def straightened(track, start, begin):
    """The track with the turning he does from frame `start` on taken out: over the next quarter of a second his
    heading comes back to what it was at frame `begin` (the clip's first) and stays, and everything is carried round
    with him. For a turn made in the air (a stuntman's half twist on the way down to his front), which leaves the
    fall itself: the body pitching over and landing the way it was facing."""
    n = len(track['turn'])
    ease = np.clip((np.arange(n) - start) / 30.0, 0, 1)
    ease = ease * ease * (3 - 2 * ease)
    extra = ease * (track['turn'] - track['turn'][begin])
    undo = ry(-extra)
    spin = lambda v: np.einsum('nij,nj->ni', undo, v)
    hips = track['hips'].copy()
    for i in range(start + 1, n):
        hips[i] = hips[i - 1] + undo[i] @ (track['hips'][i] - track['hips'][i - 1])
    legs = {}
    for sd, _ in SIDES:
        leg = track['leg'][sd]
        flat = spin(np.stack([leg['yaw'][:, 0], 0 * leg['yaw'][:, 0], leg['yaw'][:, 1]], axis=1))
        legs[sd] = dict(leg, ankle=hips + spin(leg['ankle'] - track['hips']), bend=spin(leg['bend']),
                        thigh=spin(leg['thigh']), shin=spin(leg['shin']), yaw=flat[:, [0, 2]])
    return dict(track, hips=hips, P=undo @ track['P'], C=undo @ track['C'], H=undo @ track['H'],
                turn=track['turn'] - extra, leg=legs)


def oneshot(an, first, last, rate=1.0, lock=True, straighten=None):
    """Frames `first`..`last` of the capture as a clip that starts at the origin facing +Z, 60 poses a second; `rate`
    1.5 plays it half as fast again; `straighten` is a frame from which his turning is taken out (straightened).
    -> (pose, info)."""
    a, b = max(0, first - PAD), min(an.n - 1, last + PAD)
    frames = np.arange(a, b + 1)
    track = to_clip_frame(an, frames, an.hips[first, [0, 2]], an.heading[first])
    if straighten is not None:
        track = straightened(track, straighten - a, first - a)
    track['arm'] = {sd: clear_arms(track['arm'][sd], side) for sd, side in SIDES}
    settled = settle(track, lock=lock)
    pose = grounded(settled, an.fps)
    step = an.fps / OUT_FPS * rate
    at = first - a + np.arange(int(np.floor((last - first) / step)) + 1) * step
    i = np.minimum(np.floor(at).astype(int), len(frames) - 2)
    k = at - i
    mix = lambda v: v[i] * (1 - k.reshape((-1,) + (1,) * (v.ndim - 1))) + v[i + 1] * k.reshape((-1,) + (1,) * (v.ndim - 1))
    out = {name: unit(mix(v)) if v.ndim == 2 else mix(v) for name, v in pose.items()}
    contacts = {sd: mix(settled['leg'][sd]['held']) > 0.99 for sd, _ in SIDES}
    return out, {'fps': float(OUT_FPS), 'contacts': contacts, 'rate': rate}


def _close(a, unitise=False):
    """A track of one turn plus its first frame again (N + 1 samples), made to end as it starts: the difference is
    spread evenly over the turn. -> N samples."""
    a = np.array(a, dtype=float)
    n = len(a) - 1
    ramp = np.arange(n + 1) / n - 0.5
    a = a - (a[-1] - a[0]) * ramp.reshape((-1,) + (1,) * (a.ndim - 1))
    a = a[:-1]
    return unit(a) if unitise else a


def _close_rot(R):
    return mat_of(_close(continuous_quat(quat_of(R)), unitise=True))


def _close_in_the_air(a, touching):
    """_close for where a foot is from the hips: what does not match between this stride and the next is taken up
    while the foot is in the air, and none of it while it is on the ground. Spread evenly over the turn it would
    stretch a leg that is already at its longest as it pushes off, and lock the knee."""
    a = np.array(a, dtype=float)
    n = len(a) - 1
    in_air = ~np.asarray(touching[:n], dtype=bool)
    if not in_air.any():
        return _close(a)
    done = np.concatenate([[0.0], np.cumsum(in_air)]) / in_air.sum()     # of the mismatch, by each frame: 0 to 1
    on_ground = ~in_air
    middle = float(done[:n][on_ground].mean()) if on_ground.any() else 0.5
    return (a - (a[-1] - a[0]) * (done - middle)[:, None])[:-1]


def resample(a, count, start=0.0):
    """A periodic track (N, ...) at `count` evenly spaced phases, the first of them `start` (0 to 1) into it."""
    a = np.asarray(a, dtype=float)
    n = len(a)
    at = (start + np.arange(count) / count) * n
    i = np.floor(at).astype(int)
    k = (at - i).reshape((-1,) + (1,) * (a.ndim - 1))
    return a[i % n] * (1 - k) + a[(i + 1) % n] * k


def cycle_track(an, first, last):
    """One turn of a cycle as a track in the frame that runs along with him: `first` and `last` are the same moment of
    two successive strides. What difference there is between them is spread over the turn, so the track closes.
    -> (track of last - first frames, what it is: its stride, whether it goes backwards, its frames a second)."""
    frames = np.arange(first, last + 1)
    n = last - first
    travel = an.hips[last, [0, 2]] - an.hips[first, [0, 2]]
    stride = float(np.linalg.norm(travel))
    way = float(np.arctan2(travel[0], travel[1]))
    facing_now = an.heading[frames].mean()
    back = bool(np.cos(facing_now - way) < 0)             # going backwards: he faces away from where he goes
    facing = way + np.pi if back else way
    track = to_clip_frame(an, frames, an.hips[first, [0, 2]], facing)
    along = (-1.0 if back else 1.0) * stride
    u = np.arange(n + 1) / n
    ride = np.stack([0 * u, 0 * u, along * u], axis=1)     # the frame runs along with him
    reach = {sd: track['leg'][sd]['ankle'] - track['hips'] for sd, _ in SIDES}      # each ankle from the hips
    hips = _close(track['hips'] - ride)
    centre = np.array([hips[:, 0].mean(), 0.0, hips[:, 2].mean()])   # he runs over the frame's origin, on average
    track['hips'] = hips - centre
    track['P'], track['C'], track['H'] = (_close_rot(track[k]) for k in 'PCH')
    track['turn'] = np.zeros(n)
    for sd, _ in SIDES:
        arm = track['arm'][sd]
        track['arm'][sd] = {'q': _close(continuous_quat(arm['q']), unitise=True), 'elbow': _close(arm['elbow'])}
        leg = track['leg'][sd]
        touching = leg['contact'][:-1].copy()
        touching[0] = touching[0] or leg['contact'][-1]
        track['leg'][sd] = {'ankle': track['hips'] + _close_in_the_air(reach[sd], leg['contact']),
                            'bend': _close(leg['bend'], True),
                            'thigh': _close(leg['thigh'], True), 'shin': _close(leg['shin'], True),
                            'pitch': _close(leg['pitch']), 'flex': _close(leg['flex']),
                            'yaw': _close(leg['yaw'], True), 'contact': touching}
    return track, {'stride': stride, 'back': back, 'fps': float(an.fps)}


def cycle_pose(track, what, zero=0, count=None, lock=True):
    """A cycle's track solved, with its feet planted against a ground that moves back a stride a turn, and sampled
    `count` times round the turn starting at its frame `zero` (the left foot landing).
    -> (pose, info with the stride's length and the turn's time)."""
    n = len(track['turn'])
    seconds = n / what['fps']
    along = (-1.0 if what['back'] else 1.0) * what['stride']
    u = np.arange(n) / n
    drift = np.stack([0 * u, along * u], axis=1)
    track = dict(track, arm={sd: clear_arms(track['arm'][sd], side, wrap=True) for sd, side in SIDES})
    settled = settle(track, drift, lock=lock, tiles=3)
    pose = grounded(settled, what['fps'], wrap=True)
    count = count or int(round(seconds * OUT_FPS))
    start = (zero % n) / n
    out = {k: unit(resample(v, count, start)) if v.ndim == 2 else resample(v, count, start) for k, v in pose.items()}
    # a sample counts as on the ground only if the frames either side of it both are
    contacts = {sd: resample(settled['leg'][sd]['held'], count, start) > 0.99 for sd, _ in SIDES}
    return out, {'stride': what['stride'], 'seconds': seconds, 'back': what['back'], 'contacts': contacts,
                 'fps': count / seconds}


def cycle(an, first, last, zero=None, count=None, lock=True):
    """One turn of a cycle: `first` and `last` are the same moment of two successive strides. The clip's phase 0 is
    frame `zero` of the capture (the left foot landing; `first` if not given)."""
    track, what = cycle_track(an, first, last)
    return cycle_pose(track, what, 0 if zero is None else zero - first, count, lock)


def best_turn(an, lo=None, hi=None):
    """The pair of successive landings of one foot between frames `lo` and `hi` whose poses match best, the second
    moved a few frames either way to match better still, and a landing of the left foot inside it for phase 0.
    -> (first, last, zero, mismatch) or None."""
    inside = lambda f: (lo is None or f >= lo) and (hi is None or f <= hi)
    feature = lambda f: np.concatenate(
        [an.leg[sd]['ankle'][f] - an.hips[f] for sd, _ in SIDES] + [[an.hips[f, 1]]] +
        [np.append(an.arm[sd]['q'][f] * 0.3, an.arm[sd]['elbow'][f] * 0.2) for sd, _ in SIDES])
    lefts = [f for f in strikes(an, 'l') if inside(f)]
    best = None
    for side in 'lr':
        marks = [f for f in strikes(an, side) if inside(f)]
        for a, b in zip(marks, marks[1:]):
            zero = a if side == 'l' else next((f for f in lefts if a <= f < b), None)
            if zero is None:
                continue
            for shift in range(-4, 5):
                c = b + shift
                if c >= an.n or c - a < 20:
                    continue
                err = float(np.linalg.norm(_level(an, a, feature(a)) - _level(an, c, feature(c))))
                if best is None or err < best[3]:
                    best = (a, c, zero, err)
    return best


def _level(an, f, feat):
    c, s = np.cos(-an.heading[f]), np.sin(-an.heading[f])
    out = feat.copy()
    for i in (0, 3):
        x, z = feat[i], feat[i + 2]
        out[i], out[i + 2] = c * x + s * z, -s * x + c * z
    return out


def skate(pose, info, cyclic):
    """How far each foot slides over the ground while it is on it (metres: the furthest its grounded part strays from
    where it is on average, in any one contact), and how deep any sole goes under the ground. A foot rolling from heel
    to toe does not slide; the part of it that is down moving does."""
    points, _ = rig.forward(pose)
    n = len(pose['height'])
    per_frame = (-1 if info.get('back') else 1) * info['stride'] / n if cyclic else 0.0
    out = {}
    for sd, _ in SIDES:
        heel, toe = points[sd + 'Heel'], points[sd + 'Toe']
        touching = np.asarray(info['contacts'][sd], dtype=bool)
        worst = 0.0
        for a, b in runs(np.concatenate([touching, touching]) if cyclic else touching):
            if cyclic and (a >= n or b - a + 1 >= n):
                continue
            at, path = np.zeros(2), [np.zeros(2)]
            for i in range(a, b):
                j, k = i % n, (i + 1) % n
                w = float(np.clip(0.5 + (heel[j, 1] - toe[j, 1]) / 0.02, 0, 1))     # 1: on the toe, 0: on the heel
                move = (1 - w) * (heel[k] - heel[j]) + w * (toe[k] - toe[j])
                at = at + [move[0], move[2] + per_frame]
                path.append(at)
            path = np.array(path)
            worst = max(worst, float(np.linalg.norm(path - path.mean(0), axis=1).max()))
        out[sd] = worst
    out['under'] = float(-min(0.0, min(points[sd + k][:, 1].min() for sd in 'lr' for k in rig.SOLE)))
    return out
