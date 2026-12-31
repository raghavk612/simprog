"""Turns a CMU trial into the stage athlete's pose channels (rig.py says what they are).

Nothing is copied joint for joint: the capture's skeleton has other proportions, a rest pose with the legs apart and
the arms straight out, and three spine bones where the athlete has one joint. So the athlete is posed from where the
captured body IS:

  pelvis   the capture's own pelvis turn; its place is the middle of the hip joints, scaled by our leg over theirs
  chest    the line from the hips to the middle of the shoulders, and the shoulder line across it
  arms     the direction of the upper arm and of the forearm, and the way the elbow hinges (as a turn from the
           chest's frame: a quaternion, which the game reads as swing, out and twist)
  legs     the ankle is put where the capture's ankle was (scaled), by two-bone IK, the knee out of the hip-to-ankle
           line the way theirs was; the foot's pitch against the ground comes from the ankle-to-toe line
  ground   a foot the capture holds still is held still exactly (plant()), a sole never goes through the ground, and
           the body is lifted by however much any part of him would be under it (lying, rolling)
  time     lengths are scaled by our leg over theirs, and times by the square root of that, so that he falls as
           things fall whatever size the performer was (Analysis.fps)
"""
import numpy as np
import rig
from rig import unit, rx, ry, rz, euler_xyz, quat_of, continuous_quat
from source import smooth_heading

SIDES = (('l', 1), ('r', -1))
BENT = 0.35                 # sine of a knee's or elbow's bend from which its hinge is read
TOE_R = float(np.hypot(rig.TOE, rig.ANKLE_HEIGHT))
TOE_PHI = float(np.arctan2(rig.ANKLE_HEIGHT, rig.TOE))
HEEL_R = float(np.hypot(rig.HEEL, rig.ANKLE_HEIGHT))
HEEL_PHI = float(np.arctan2(rig.ANKLE_HEIGHT, rig.HEEL))
CONTACT_SPEED = 0.9         # m/s: a foot slower than this, and low, is on the ground (a runner's)
CONTACT_SLOWER = (0.3, 0.25)  # for a slower man: this many m/s, plus this share of the speed he is going at
CONTACT_TOE = 0.035         # m above its standing level
CONTACT_ANKLE = 0.025
FLAT = 0.008                # an ankle this near its standing height is standing
FADE = 5                    # frames (of the capture) a plant eases in and out over
MAX_LOCK = 0.07             # m: a "planted" foot that travels further than this is sliding on purpose
MAX_ROLL = 0.5              # radians an ankle rolls to lay the sole flat
STRAIGHT = 0.12             # how much the way a knee hinges steers it, beside the way the thigh leans
MAX_SWIVEL = 0.5            # radians a leg is turned about its hip-to-ankle line to keep a planted foot's heading
KNEE_FOLDS = (0.0, 0.0, 1.0)            # the front of a thigh, in the capture's thigh frame,
ELBOW_FOLDS = (0.0, 0.5, 0.8660254)     # and of an upper arm in the upper arm's: CMU's skeletons, all of them


def smoothstep(x, lo, hi):
    t = np.clip((np.asarray(x, dtype=float) - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def gaussian(a, sigma):
    """`a` (N, ...) low-passed along its first axis, the ends held."""
    if sigma <= 0 or len(a) < 2:
        return np.array(a, dtype=float)
    half = int(np.ceil(sigma * 3))
    k = np.exp(-0.5 * (np.arange(-half, half + 1) / sigma) ** 2)
    k /= k.sum()
    a = np.asarray(a, dtype=float)
    flat = a.reshape(len(a), -1)
    padded = np.pad(flat, ((half, half), (0, 0)), mode='edge')
    out = np.stack([np.convolve(padded[:, i], k, mode='valid') for i in range(flat.shape[1])], axis=1)
    return out.reshape(a.shape)


def runs(mask):
    """[(first, last)] of each run of True in a boolean array."""
    out, start = [], None
    for i, v in enumerate(mask):
        if v and start is None:
            start = i
        elif not v and start is not None:
            out.append((start, i - 1))
            start = None
    if start is not None:
        out.append((start, len(mask) - 1))
    return out


def tidy(mask, gap=4, least=5):
    """A contact signal without flicker: gaps shorter than `gap` frames closed, then contacts shorter than `least`
    dropped."""
    m = np.array(mask, dtype=bool)
    for a, b in runs(~m):
        if a > 0 and b < len(m) - 1 and b - a + 1 < gap:
            m[a:b + 1] = True
    for a, b in runs(m):
        if b - a + 1 < least:
            m[a:b + 1] = False
    return m


class Analysis:
    """A whole trial read once, in the capture's own world but at the athlete's size: the pelvis, the chest's and the
    head's frames, the arms' angles, and for each leg where the ankle should be, which way the knee points, the sole's
    pitch, the way the foot points and when it is on the ground."""

    def __init__(self, trial, head_pitch=0.0):
        t = trial
        self.n = t.n
        self.scale = s = rig.LEG / t.leg
        # A body s times the size takes the square root of s times as long over the same movement: in the air nothing
        # but gravity sets the time, and on the ground the pendulums he is made of swing that much slower. So the
        # frames, 1 / t.fps apart as they were captured, are sqrt(s) / t.fps apart at the athlete's size. Without
        # this a small performer's somersault, made 16% bigger, falls 16% faster than anything falls.
        self.fps = t.fps / np.sqrt(s)
        pos, rot = t.pos, t.rot
        mid_hips = (pos['lHip'] + pos['rHip']) / 2
        speed = lambda p: np.linalg.norm(np.gradient(p[:, [0, 2]], axis=0), axis=1) * t.fps
        # The ground under each foot: where its ankle and its toe joint are while the foot stands still under an
        # upright shin. Not the lowest they ever get: a man lying down has his ankles nearer the floor than a man
        # standing, and one captured on a crash mat stands above the lab's floor.
        self.ankle_level, self.toe_level, self.standing = {}, {}, {}
        for sd, _ in SIDES:
            ankle, toe, knee = pos[sd + 'Ankle'], pos[sd + 'Toe'], pos[sd + 'Knee']
            still = (speed(ankle) < 0.25) & (speed(toe) < 0.25)
            shin_up = (knee[:, 1] - ankle[:, 1]) > 0.8 * t.bones[sd + 'Shin']
            sole_down = toe[:, 1] < ankle[:, 1]
            stood = still & shin_up & sole_down
            if stood.sum() >= 12:
                # a heel lifted with the toe still down is "still" too: the lower half of the heights is the flat foot
                low = ankle[stood, 1] <= np.percentile(ankle[stood, 1], 50)
                self.ankle_level[sd] = float(np.median(ankle[stood, 1][low]))
                self.toe_level[sd] = float(np.median(toe[stood, 1][low]))
            else:
                self.ankle_level[sd] = float(np.percentile(ankle[:, 1], 4))
                self.toe_level[sd] = float(np.percentile(toe[:, 1], 4))
            self.standing[sd] = stood
        floor = float(np.mean(list(self.ankle_level.values())))
        # How slow a low foot must be to count as on the ground. A runner's planted foot still rolls, and reads up to
        # CONTACT_SPEED; a walker's foot is as slow as that while it is still coming down, so the bar drops with him.
        going = gaussian(speed(mid_hips), 0.1 * t.fps)
        slow = np.clip(CONTACT_SLOWER[0] + CONTACT_SLOWER[1] * going, CONTACT_SLOWER[0], CONTACT_SPEED)
        size = lambda p, lvl: np.stack([p[:, 0] * s, (p[:, 1] - lvl) * s + rig.ANKLE_HEIGHT, p[:, 2] * s], axis=1)
        self.hips = size(mid_hips, floor)
        self.P = rot['hips']
        self.heading = smooth_heading(t)

        # the chest: up the line from the hips to the shoulders, across by the shoulder line
        shoulders = (pos['lShoulder'] + pos['rShoulder']) / 2
        up = unit(shoulders - mid_hips)
        across = pos['lShoulder'] - pos['rShoulder']
        across = unit(across - np.sum(across * up, axis=1, keepdims=True) * up)
        self.C = np.stack([across, up, np.cross(across, up)], axis=2)
        self.H = rot['head'] @ rx(-head_pitch)

        self.arm, self.leg = {}, {}
        for sd, side in SIDES:
            # the arm: the upper arm's own frame is the capture's, with "front" the way the elbow folds
            u = unit(pos[sd + 'Elbow'] - pos[sd + 'Shoulder'])
            f = unit(pos[sd + 'Wrist'] - pos[sd + 'Elbow'])
            R = rot[sd + 'Shoulder']
            front = self._hinge(R, u, f, +1, ELBOW_FOLDS)
            U = np.stack([np.cross(-u, front), -u, front], axis=2)
            elbow = np.arctan2(np.linalg.norm(np.cross(u, f), axis=1), np.sum(u * f, axis=1))
            self.arm[sd] = {'q': continuous_quat(quat_of(np.swapaxes(self.C, 1, 2) @ U)), 'elbow': elbow}

            # the leg
            d = unit(pos[sd + 'Knee'] - pos[sd + 'Hip'])
            sh = unit(pos[sd + 'Ankle'] - pos[sd + 'Knee'])
            front = self._hinge(rot[sd + 'Hip'], d, sh, -1, KNEE_FOLDS)
            ankle, toe = pos[sd + 'Ankle'], pos[sd + 'Toe']
            bone = toe - ankle
            length = np.linalg.norm(bone, axis=1)
            rise = np.arcsin(np.clip(bone[:, 1] / length, -1, 1))
            a_h, t_h = ankle[:, 1] - self.ankle_level[sd], toe[:, 1] - self.toe_level[sd]
            flat = self.standing[sd] & (a_h < 0.012) & (t_h < 0.012)
            # the ankle-to-toe line dips this much when the sole is level
            dip = float(-np.median(rise[flat])) if flat.sum() >= 4 else float(np.radians(19))
            level_dir = unit(np.stack([bone[:, 0], bone[:, 2]], axis=1))
            contact = ((t_h < CONTACT_TOE) & (speed(toe) < slow)) | ((a_h < CONTACT_ANKLE) & (speed(ankle) < slow))
            # the ankle's own bend (toes up positive): the foot line against the shin, less what it is standing
            flex = np.arccos(np.clip(np.sum(sh * bone / length[:, None], axis=1), -1, 1)) - (np.pi / 2 - dip)
            # which way the knee sticks out from the line from hip to ankle: the thigh's own lean off that line, and,
            # as a leg straightens and that says less and less, the way its knee hinges
            line = unit(ankle - pos[sd + 'Hip'])
            off = lambda a: a - np.sum(a * line, axis=1, keepdims=True) * line
            ahead = unit(off(front))
            lean = off(d)
            lean = lean - np.minimum(0, np.sum(lean * ahead, axis=1, keepdims=True)) * ahead   # never behind the line
            bend = unit(lean + STRAIGHT * ahead)
            self.leg[sd] = {'ankle': size(ankle, self.ankle_level[sd]), 'bend': bend, 'thigh': d, 'shin': sh,
                            'pitch': rise + dip, 'flex': flex, 'yaw': level_dir, 'contact': tidy(contact),
                            'dip': dip, 'flat': int(flat.sum())}

    @staticmethod
    def _hinge(R, upper, lower, sign, expected):
        """Which way is "front" for a thigh or an upper arm, per frame: the capture's knee and elbow are hinges, so
        the way the lower bone folds is fixed in the upper bone's own frame. It is read from the frames where the
        joint is bent and carried by the bone's rotation to the frames where it is straight. `sign` -1: a knee, whose
        shin folds back; +1: an elbow, whose forearm folds forward. `expected` is where CMU's skeletons have it (every
        trial measured agrees to the degree): a trial that says otherwise has that joint bending the wrong way (the
        knees of 79_91 do), and the skeleton's own axis is used."""
        across = lower - np.sum(lower * upper, axis=1, keepdims=True) * upper
        bend = np.linalg.norm(across, axis=1)
        local = np.einsum('nji,nj->ni', R, sign * across / np.maximum(bend, 1e-9)[:, None])
        bent = bend > BENT
        axis = np.asarray(expected, dtype=float)
        if bent.sum() >= 6:
            measured = unit(np.sum(local[bent] * bend[bent, None], axis=0))
            if measured @ axis > 0.7:
                axis = measured
        front = np.einsum('nij,j->ni', R, axis)
        return unit(front - np.sum(front * upper, axis=1, keepdims=True) * upper)


def limits(height):
    """The sole's pitch that keeps the toe (lowest value) and the heel (highest) out of the ground, for an ankle at
    `height`. Standing flat (ANKLE_HEIGHT) both are 0."""
    h = np.maximum(height, rig.ANKLE_HEIGHT)
    lo = np.where(h < TOE_R, TOE_PHI - np.arcsin(np.clip(h / TOE_R, -1, 1)), -np.pi)
    hi = np.where(h < HEEL_R, np.arcsin(np.clip(h / HEEL_R, -1, 1)) - HEEL_PHI, np.pi)
    return lo, hi


def plant(ankle, pitch, yaw, contact, drift, lock=True):
    """A foot's ankle targets and sole pitch with the ground respected, and with the foot held still while it is on it.

    `ankle` (N, 3) and `yaw` (N, 2: the way the foot points, level) are in the clip's frame, which itself moves over
    the ground by `drift` (N, 2) (a cycle's frame runs along with the athlete; a one-shot's does not move). In contact
    the sole's pitch follows from the ankle's height: a raised ankle means the foot is on its toe (or, landing, on its
    heel). The point of the sole that is down must not move over the ground: its travel through each contact is taken
    out of the ankle targets, eased in and out over FADE frames."""
    n = len(ankle)
    A = np.array(ankle, dtype=float)
    A[:, 1] = np.maximum(A[:, 1], rig.ANKLE_HEIGHT)
    touching = np.array(contact, dtype=bool)
    weight = np.zeros(n)                       # 1 in contact, easing to 0 over FADE frames either side
    for a, b in runs(touching):
        weight[a:b + 1] = 1
        for k in range(1, FADE + 1):
            w = 1 - k / (FADE + 1)
            if a - k >= 0:
                weight[a - k] = max(weight[a - k], w)
            if b + k < n:
                weight[b + k] = max(weight[b + k], w)
    weight = smoothstep(weight, 0, 1)
    # standing height within a few millimetres is standing
    over = A[:, 1] - rig.ANKLE_HEIGHT
    A[:, 1] = rig.ANKLE_HEIGHT + over - weight * np.clip(over, 0, FLAT)
    lo, hi = limits(A[:, 1])
    free = np.clip(pitch, lo, hi)
    on_heel = smoothstep(pitch, np.radians(-3), np.radians(3))
    down = np.where(lo > -np.pi, lo, free) * (1 - on_heel) + np.where(hi < np.pi, hi, free) * on_heel
    theta = free + weight * (down - free)

    if lock:
        # where the ankle would be if the foot were turned flat about the part of the sole that is down
        toe_pivot = rig.TOE * (np.cos(theta) - 1) + rig.ANKLE_HEIGHT * np.sin(theta)
        heel_pivot = rig.HEEL * (1 - np.cos(theta)) + rig.ANKLE_HEIGHT * np.sin(theta)
        reach = np.where(theta < 0, toe_pivot, heel_pivot)
        ref = A[:, [0, 2]] + yaw * reach[:, None] + drift
        shift = np.zeros((n, 2))
        blend = np.zeros(n)
        for a, b in runs(touching):
            held = ref[a:b + 1]
            flatness = np.exp(-(theta[a:b + 1] / np.radians(12)) ** 2) + 0.05
            anchor = np.sum(held * flatness[:, None], axis=0) / flatness.sum()
            move = anchor - held
            worst = np.linalg.norm(move, axis=1).max()
            if worst > MAX_LOCK:
                move *= MAX_LOCK / worst * 0.5       # a slide: do not pin it, only calm it
            shift[a:b + 1] = move
            blend[a:b + 1] = 1
            for k in range(1, FADE + 1):
                w = smoothstep(1 - k / (FADE + 1), 0, 1)
                if a - k >= 0 and w > blend[a - k]:
                    shift[a - k], blend[a - k] = move[0] * w, w
                if b + k < n and w > blend[b + k]:
                    shift[b + k], blend[b + k] = move[-1] * w, w
        A[:, [0, 2]] += shift
    return A, theta, weight


REACH = float(rig.LEG * np.cos(0.15))   # hip to ankle with the knee bent 0.3 radians
LET_GO = 0.004              # m: a foot let move this far from where it was held is not held


def within_reach(hip, wanted, held_at):
    """Where to put an ankle that planting wants at `held_at` and the capture had at `wanted`: at `held_at`, unless
    that stretches the leg further than the capture did and further than a knee a little bent. Holding a foot still
    to the last frame of its contact, as the leg comes to its full length pushing off, pulls the knee dead straight
    for a frame or two: it pops. A real foot is rolling off the ground by then, and is let go. -> (ankle, how much of
    the hold is kept: 1 all of it)"""
    limit = np.maximum(np.linalg.norm(wanted - hip, axis=1), REACH)
    lo, hi = np.zeros(len(hip)), np.ones(len(hip))
    for _ in range(14):
        mid = (lo + hi) / 2
        fits = np.linalg.norm(wanted + mid[:, None] * (held_at - wanted) - hip, axis=1) <= limit
        lo, hi = np.where(fits, mid, lo), np.where(fits, hi, mid)
    keep = np.where(np.linalg.norm(held_at - hip, axis=1) <= limit, 1.0, lo)
    return wanted + keep[:, None] * (held_at - wanted), keep


def planted(track, drift=None, lock=True, tiles=1):
    """The track with both feet's targets and sole pitches through plant(). `tiles` 3: the track is one turn of a
    cycle, so a contact that runs over its end carries on at its start (`drift` is then one turn's travel). Each
    leg's `held` says when its foot is held on the ground: its contact, less the frames, at one end of it or the
    other, in which the foot had to be let go (within_reach())."""
    n = len(track['turn'])
    drift = np.zeros((n, 2)) if drift is None else np.asarray(drift, dtype=float)
    legs = {}
    for sd, side in SIDES:
        leg = dict(track['leg'][sd])
        if tiles == 3:
            turn = drift[-1] + (drift[-1] - drift[-2])          # the frame's travel over one whole turn
            rep = lambda a: np.concatenate([a, a, a])
            A, theta, level = plant(rep(leg['ankle']), rep(leg['pitch']), rep(leg['yaw']), rep(leg['contact']),
                                    np.concatenate([drift - turn, drift, drift + turn]), lock)
            A, theta, level = A[n:2 * n], theta[n:2 * n], level[n:2 * n]
        else:
            A, theta, level = plant(leg['ankle'], leg['pitch'], leg['yaw'], leg['contact'], drift, lock)
        held = np.asarray(leg['contact'], dtype=bool).copy()
        if lock:
            hip = track['hips'] + np.einsum('nij,j->ni', track['P'], np.array([side * rig.HIP_X, 0.0, 0.0]))
            wanted = np.array(leg['ankle'], dtype=float)
            wanted[:, 1] = np.maximum(wanted[:, 1], rig.ANKLE_HEIGHT)
            held_at = A
            A, keep = within_reach(hip, wanted, held_at)
            let_go = (1 - keep) * np.linalg.norm(held_at - wanted, axis=1) > LET_GO
            for a, b in runs(held):          # of each contact, the longest stretch through which the foot is held
                kept = runs(~let_go[a:b + 1])
                held[a:b + 1] = False
                if kept:
                    first, last = max(kept, key=lambda run: run[1] - run[0])
                    held[a + first:a + last + 1] = True
        leg.update(ankle=A, pitch=theta, level=level, held=held.astype(float))
        legs[sd] = leg
    return dict(track, leg=legs)


# A leg at its longest keeps its knee bent this little (0.12 radians, which takes 1.6 mm off its length). The last few
# millimetres of a leg's length are the whole of the knee's last ten degrees, so a target a hair too far, as any is
# after it has been through another body's proportions, snaps the knee dead straight and back: a pop at every push-off.
LONGEST = float(rig.LEG * np.cos(0.06))


def leg_ik(hip, ankle, bend, swivel=None):
    """Two-bone IK, vectorised: the thigh's frame (N, 3, 3: across, up the bone, front), the knee's bend, the shin's
    frame and the ankle actually reached, for hip joints at `hip` and ankle targets `ankle`. The knee goes out of the
    hip-to-ankle line the way `bend` says (the capture's knee did), turned about that line by `swivel` radians."""
    v = ankle - hip
    d = np.linalg.norm(v, axis=1)
    reach = np.clip(d, 1e-4, LONGEST)
    vh = v / np.maximum(d, 1e-9)[:, None]
    cos_a = np.clip(reach / (2 * rig.THIGH), -1, 1)     # thigh = shin: the angle at the hip is half the knee's bend
    alpha = np.arccos(cos_a)
    n = unit(bend - np.sum(bend * vh, axis=1, keepdims=True) * vh)
    if swivel is not None:
        n = n * np.cos(swivel)[:, None] + np.cross(vh, n) * np.sin(swivel)[:, None]
    ca, sa = np.cos(alpha)[:, None], np.sin(alpha)[:, None]
    thigh = ca * vh + sa * n
    up = -thigh
    fwd = unit(ca * n - sa * vh)
    T = np.stack([np.cross(up, fwd), up, fwd], axis=2)
    knee_at = hip + rig.THIGH * thigh
    reached = hip + reach[:, None] * vh
    shin = unit(reached - knee_at)
    S = np.stack([T[:, :, 0], -shin, np.cross(T[:, :, 0], -shin)], axis=2)
    return T, 2 * alpha, S, reached


AIR = (0.16, 0.30)          # ankle heights between which a foot stops minding the ground
ANKLE_RANGE = (-1.0, 0.6)   # what an ankle bends, toes down to toes up,
ANKLE_REACH = (-1.5, 0.95)  # and how far it is pushed to keep a sole out of the ground (a kneeling man's instep)
ON_FEET = (0.5, 0.72)       # hip heights, of standing, between which the legs go from "as captured" to "feet placed"
SOLE_LIFT = 0.07            # the most an ankle is lifted for a sole that still dips under
_TRY = np.linspace(-1.3, 1.3, 53)   # other ankle angles tried, from the one wanted, when the sole dips under


def sole_low(S, ankle, height):
    """How far the lowest point of the sole's middle line (heel end, toe end) is above the ground, for a shin frame,
    an ankle angle and the ankle's height."""
    G = S @ rx(-ankle)
    ends = [height + np.einsum('nij,j->ni', G, np.array([0.0, -rig.ANKLE_HEIGHT, z]))[:, 1]
            for z in (-rig.HEEL, rig.TOE)]
    return np.minimum(*ends)


def ankle_angles(S, theta, flex, height, side, level, on_feet):
    """The ankle's two angles for a shin frame S. `ankle` (toes up positive): for a standing man's foot near the
    ground, what pitches the sole by `theta` against it (of the two angles that do, the one nearer the capture's own
    bend `flex`); well off the ground, or down on the ground with him (`on_feet` 0), the capture's own bend, since
    what matters of a foot that carries nothing is how it sits on the shin. If the sole would then dip under the
    ground (a kneeling man's toes), the nearest angle at which it does not. `footRoll` (the sole turned outwards
    positive) lays the sole flat from side to side by as much as `level` says (1: a foot on the ground; 0: in the
    air, where it follows the shin)."""
    up_y, fwd_y = S[:, 1, 1], S[:, 1, 2]
    m = np.hypot(up_y, fwd_y)
    phi = np.arctan2(fwd_y, up_y)
    base = np.arcsin(np.clip(np.sin(theta) / np.maximum(m, 1e-6), -1, 1))
    wrap = lambda a: (a + np.pi) % (2 * np.pi) - np.pi
    one, other = wrap(base - phi), wrap(np.pi - base - phi)
    grounded = np.where(np.abs(wrap(one - flex)) <= np.abs(wrap(other - flex)), one, other)
    own = np.clip(flex, *ANKLE_RANGE)
    by_ground = on_feet * (1 - smoothstep(height, *AIR))
    ankle = np.clip(own + by_ground * wrap(grounded - own), *ANKLE_REACH)
    under = sole_low(S, ankle, height) < -1e-3
    if under.any():
        rows = np.flatnonzero(under)
        tries = np.clip(ankle[rows, None] + _TRY[None, :], *ANKLE_REACH)
        lows = np.stack([sole_low(S[rows], tries[:, k], height[rows]) for k in range(len(_TRY))], axis=1)
        cost = np.abs(tries - ankle[rows, None]) + np.where(lows >= -1e-3, 0.0, 10.0 - lows)
        ankle = ankle.copy()
        ankle[rows] = tries[np.arange(len(rows)), np.argmin(cost, axis=1)]
    foot_up_y = np.einsum('nij,nj->ni', S @ rx(-ankle), np.broadcast_to([0.0, 1.0, 0.0], (len(theta), 3)))[:, 1]
    roll = np.arctan2(-S[:, 1, 0], np.maximum(foot_up_y, 1e-3))
    return ankle, side * np.clip(roll, -MAX_ROLL, MAX_ROLL) * level


def solve(track):
    """The athlete's channels for a track: per frame, in the clip's frame, the pelvis (`hips` (N, 3), `P` (N, 3, 3)),
    `turn` (the heading), the chest's and head's frames `C` and `H`, each arm's turn and elbow, and for each leg the
    ankle target, the knee's direction and the sole's pitch.

    On his feet, a leg is solved to put the ankle on its target, so that a planted foot is planted. Down on the
    ground (lying, kneeling, rolling) the feet are not what holds him up and are dragged about anyway: there the leg
    takes the capture's own thigh and shin directions, which keeps a tucked knee where it was. The hips' height says
    which, with a band between where the two are mixed."""
    n = len(track['turn'])
    P, C, H = track['P'], track['C'], track['H']
    Pt = np.swapaxes(P, 1, 2)
    pose = {'turn': np.array(track['turn'], dtype=float), 'moveX': track['hips'][:, 0].copy(),
            'height': track['hips'][:, 1].copy(), 'moveZ': track['hips'][:, 2].copy()}
    pose['q'] = continuous_quat(quat_of(ry(-pose['turn']) @ P))
    pose['lean'], pose['twist'], pose['tilt'] = euler_xyz(Pt @ C)
    pose['head'], pose['headTurn'], pose['headTilt'] = euler_xyz(np.swapaxes(C, 1, 2) @ H)
    on_feet = smoothstep(track['hips'][:, 1] / rig.STAND, *ON_FEET)[:, None]
    for sd, side in SIDES:
        for k in rig.ARM_KEYS:
            pose[f'{sd}Arm.{k}'] = np.array(track['arm'][sd][k], dtype=float)
        leg = track['leg'][sd]
        hip = track['hips'] + np.einsum('nij,j->ni', P, np.array([side * rig.HIP_X, 0.0, 0.0]))
        as_captured = hip + rig.THIGH * leg['thigh'] + rig.SHIN * leg['shin']
        target = as_captured + on_feet * (np.asarray(leg['ankle'], dtype=float) - as_captured)
        lifted = np.zeros(n)
        for _ in range(3):
            T, knee, S, reached = leg_ik(hip, target, leg['bend'], leg.get('swivel'))
            lo, hi = limits(reached[:, 1])
            ankle, roll = ankle_angles(S, np.clip(leg['pitch'], lo, hi), leg['flex'], reached[:, 1], side,
                                       leg['level'] * on_feet[:, 0], on_feet[:, 0])
            # a sole that still dips under the ground (a foot on its side) lifts the ankle, a little
            G = S @ rx(-ankle) @ rz(side * roll)
            corners = [reached[:, 1] + np.einsum('nij,j->ni', G, np.array([x * rig.FOOT_HALF, -rig.ANKLE_HEIGHT, z]))[:, 1]
                       for x in (-1, 1) for z in (-rig.HEEL, rig.TOE)]
            under = np.minimum(np.maximum(0, -np.min(corners, axis=0)), SOLE_LIFT - lifted)
            if under.max() < 5e-4:
                break
            target[:, 1] += under
            lifted += under
        # Down on the ground the nearest clear angle can change from frame to frame: calm it, then lift the ankle
        # once more for what the calmer foot leaves under the ground.
        loose = 1 - on_feet[:, 0]
        if loose.max() > 0:
            ankle = ankle + loose * (gaussian(ankle, 2.5) - ankle)
            roll = roll + loose * (gaussian(roll, 2.5) - roll)
            G = S @ rx(-ankle) @ rz(side * roll)
            corners = [reached[:, 1] + np.einsum('nij,j->ni', G, np.array([x * rig.FOOT_HALF, -rig.ANKLE_HEIGHT, z]))[:, 1]
                       for x in (-1, 1) for z in (-rig.HEEL, rig.TOE)]
            target[:, 1] += np.minimum(np.maximum(0, -np.min(corners, axis=0)), SOLE_LIFT)
            T, knee, S, reached = leg_ik(hip, target, leg['bend'], leg.get('swivel'))
        pose[f'{sd}Leg.q'] = continuous_quat(quat_of(Pt @ T))
        pose[f'{sd}Leg.knee'] = knee
        pose[f'{sd}Leg.ankle'], pose[f'{sd}Leg.footRoll'] = ankle, roll
    return pose


def _held(angles, contact, tiles):
    """For a heading (radians per frame) and a contact mask: how much to add to it so that it is constant through
    each contact (its mean there), eased to nothing over FADE frames either side. A cycle (`tiles` 3) wraps."""
    n = len(angles)
    wrap = lambda a: (a + np.pi) % (2 * np.pi) - np.pi
    v = np.concatenate([angles] * tiles)
    touching = np.concatenate([np.asarray(contact, dtype=bool)] * tiles)
    add, blend = np.zeros(len(v)), np.zeros(len(v))
    for a, b in runs(touching):
        mean = np.arctan2(np.sin(v[a:b + 1]).mean(), np.cos(v[a:b + 1]).mean())
        d = wrap(mean - v[a:b + 1])
        add[a:b + 1], blend[a:b + 1] = d, 1
        for k in range(1, FADE + 1):
            w = float(smoothstep(1 - k / (FADE + 1), 0, 1))
            if a - k >= 0 and w > blend[a - k]:
                add[a - k], blend[a - k] = d[0] * w, w
            if b + k < len(v) and w > blend[b + k]:
                add[b + k], blend[b + k] = d[-1] * w, w
    return add[n:2 * n] if tiles == 3 else add


def _foot_yaw(track):
    """The way each foot of the solved track points over the ground (radians per frame). Read off the foot's own
    side-to-side axis, which stays level when the toes point at the ground and the sole's line does not."""
    _points, frames = rig.forward(solve(track))
    return {sd: np.arctan2(-frames[sd + 'Foot'][:, 2, 0], frames[sd + 'Foot'][:, 0, 0]) for sd, _ in SIDES}


def settle(track, drift=None, lock=True, tiles=1):
    """The track with its feet on the ground properly: each foot's targets through plant(), and a planted foot kept
    from turning on the spot. The athlete's ankle only pitches and rolls, so his foot points where his knee does; the
    capture's knee wanders a few degrees while its foot stands still, which would sweep our toe over the ground. Each
    leg is swivelled about its hip-to-ankle line by what keeps its foot's heading constant through each contact."""
    n = len(track['turn'])
    first = planted(track, drift, lock, tiles)
    swivel = {sd: np.zeros(n) for sd, _ in SIDES}
    with_swivel = lambda base, sw: dict(base, leg={sd: dict(base['leg'][sd], swivel=sw[sd]) for sd, _ in SIDES})
    # only a leg he stands on: down on the ground a foot has no heading worth holding
    standing = smoothstep(track['hips'][:, 1] / rig.STAND, *ON_FEET) if lock else np.zeros(n)
    probe = 0.05
    for _ in range(4 if lock else 0):
        yaw = _foot_yaw(with_swivel(first, swivel))
        nudged = _foot_yaw(with_swivel(first, {sd: swivel[sd] + probe for sd, _ in SIDES}))
        for sd, _ in SIDES:
            gain = (nudged[sd] - yaw[sd]) / probe          # how far the foot turns for a turn of the leg
            gain = np.where(np.abs(gain) < 0.3, np.sign(gain + 1e-9) * 0.3, gain)
            more = _held(yaw[sd], track['leg'][sd]['contact'], tiles) / gain
            swivel[sd] = np.clip(swivel[sd] + more * standing, -MAX_SWIVEL, MAX_SWIVEL)
    yaw = _foot_yaw(with_swivel(first, swivel))
    legs = {}
    for sd, _ in SIDES:      # plant again, the sole now pivoting the way the athlete's own foot points
        legs[sd] = dict(track['leg'][sd], swivel=swivel[sd],
                        yaw=np.stack([np.sin(yaw[sd]), np.cos(yaw[sd])], axis=1))
    return planted(dict(track, leg=legs), drift, lock, tiles)


TOUCH = 0.003               # m: a part of him nearer the ground than this is on it
HOVER_GAP = 0.08            # m, and
HOVER_FALL = 5.0            # m/s^2 (half of what a body falls at), and
HOVER_SECONDS = 0.07        # s: what makes a hover (hovering() says)
FALL_HALF = 4               # frames either side of one that its fall is read from


def falling(mass, fps, wrap=False):
    """How hard his centre of mass is accelerating downwards in each frame, m/s^2: 9.81 while he is in the air, about
    nothing while something holds him up. From the parabola through the FALL_HALF frames either side."""
    x = np.arange(-FALL_HALF, FALL_HALF + 1, dtype=float)
    weights = np.linalg.pinv(np.stack([np.ones_like(x), x, x * x], axis=1))[2]    # of the parabola's square term
    n = len(mass)
    centre = np.arange(n) if wrap else np.clip(np.arange(n), FALL_HALF, max(FALL_HALF, n - 1 - FALL_HALF))
    at = centre[:, None] + x.astype(int)[None, :]
    samples = np.asarray(mass)[at % n if wrap else np.clip(at, 0, n - 1)]
    return -2 * (samples @ weights) * fps * fps


def hovering(gap, fall, fps, wrap=False):
    """The frames in which he hovers: nothing of him is on the ground, the lowest part of him is a little above it,
    and yet his centre of mass is not falling, for longer than a moment. Something held the performer up there that
    is not under the athlete: a landing mat thicker than the floor he took off from, a mat springing back under him,
    a floor that was not level at the edge of what the cameras saw, a leg of other proportions."""
    n = len(gap)
    maybe = (gap > TOUCH) & (gap < HOVER_GAP) & (fall < HOVER_FALL)
    least = max(3, int(round(HOVER_SECONDS * fps)))
    out = np.zeros(n, dtype=bool)
    tiled = np.concatenate([maybe, maybe, maybe]) if wrap else maybe
    for a, b in runs(tiled):
        if b - a + 1 >= least:
            for i in range(a, b + 1):
                if not wrap or n <= i < 2 * n:
                    out[i % n] = True
    return out


def lowering(gap, hover, wrap=False):
    """How far to lower him in each frame to put a hovering body on the ground: all the way where he hovers, not at
    all where he already touches, and between those (in the air) on the straight line from the one to the other,
    which moves where he takes off from and lands without bending how he falls."""
    n = len(gap)
    known = hover | (gap <= TOUCH)
    if not hover.any():
        return np.zeros(n)
    at = np.flatnonzero(known)
    value = np.where(hover, gap, 0.0)[at]
    if wrap:
        return np.interp(np.arange(n), np.concatenate([at - n, at, at + n]), np.concatenate([value, value, value]))
    return np.interp(np.arange(n), at, value)


def _raised(track, lift, free_only):
    """The track with the hips, and the ankles' targets, `lift` higher (lower, if negative). `free_only`: a foot that
    is held on the ground stays there."""
    up = np.stack([0 * lift, lift, 0 * lift], axis=1)
    legs = {}
    for sd, _ in SIDES:
        leg = dict(track['leg'][sd])
        share = 1 - np.asarray(leg['held'], dtype=float) if free_only else np.ones(len(lift))
        leg['ankle'] = leg['ankle'] + up * share[:, None]
        legs[sd] = leg
    return dict(track, hips=track['hips'] + up, leg=legs)


def _out_of_the_ground(track):
    """solve(), with the whole body lifted by however far any part of him is under the ground. -> (track, pose)"""
    pose = solve(track)
    for _ in range(3):
        points, _frames = rig.forward(pose)
        lift = np.maximum(0, -rig.body_low(points))
        if lift.max() < 1e-4:
            break
        track = _raised(track, lift, free_only=True)
        pose = solve(track)
    return track, pose


def grounded(track, fps, wrap=False):
    """solve(), with the ground made the athlete's own: level, hard, and where his body is.

    Up: the whole body is lifted by however far any part of him is under the ground (lying on a mat the capture's
    floor gave way; the athlete is thicker than a skeleton). A foot on the ground stays there. He is lifted by just
    what each frame needs, and so not before he touches: a body in the air does not slow for the ground on the way
    down. (A lift eased in ahead of a landing looks gentle and is wrong: it bends the fall, which then reads half of
    gravity, and he seems to settle onto a cushion.)

    Down: where he hovers (hovering()) he is lowered onto the ground, and through the flights either side of that by
    what changes evenly from one end to the other (lowering()).

    `fps` is the track's frames a second; `wrap`: it is one turn of a cycle."""
    track, pose = _out_of_the_ground(track)
    points, _frames = rig.forward(pose)
    gap = np.maximum(0, rig.lowest(points))
    hover = hovering(gap, falling(rig.mass_height(points), fps, wrap), fps, wrap)
    if hover.any():
        track, pose = _out_of_the_ground(_raised(track, -lowering(gap, hover, wrap), free_only=False))
    return pose


TRUNK = (0.17, 0.115)       # the trunk's half width and half depth, as an ellipse about the spine (the soccer model's)
TRUNK_SPAN = (-0.16, 0.5)   # from under the hips to the neck, along the spine from the spine joint
ARM_THICK = 0.04
MAX_CLEAR = 0.3             # radians a shoulder is turned to take an arm out of the trunk


def clear_arms(arm, side, wrap=False):
    """An arm's turns with the forearm and the hand kept out of the trunk. The athlete is broader than the people
    captured and his arms hang from other shoulders, so an arm that brushed its owner's ribs can pass through his.
    Where a point of the arm is inside the trunk (an ellipse about the spine, in the chest's frame) the shoulder is
    turned the little that carries the deepest point straight out of it; the turn is smoothed over a few frames."""
    q = np.array(arm['q'], dtype=float)
    n = len(q)
    a, b = TRUNK[0] + ARM_THICK, TRUNK[1] + ARM_THICK
    shoulder = np.array([side * rig.SHOULDER_X, rig.SHOULDER_Y, 0.0])
    fix = np.zeros((n, 3))                       # a rotation vector per frame, in the chest's frame
    for _ in range(3):
        U = rig.mat_of(continuous_quat(_turned(q, fix)))
        F = U @ rx(-np.asarray(arm['elbow'], dtype=float))
        elbow = shoulder + U[:, :, 1] * -rig.UPPER_ARM
        deepest, lever, push = np.zeros(n), np.zeros((n, 3)), np.zeros((n, 3))
        points = [shoulder + U[:, :, 1] * -rig.UPPER_ARM * k for k in (0.6, 0.8)] + \
                 [elbow + F[:, :, 1] * -rig.HAND * k for k in (0.0, 0.2, 0.4, 0.6, 0.8, 1.0)]
        for p in points:
            k = np.hypot(p[:, 0] / a, p[:, 2] / b)
            inside = (k < 1) & (p[:, 1] > TRUNK_SPAN[0]) & (p[:, 1] < TRUNK_SPAN[1])
            depth = np.where(inside, (1 - k) * min(a, b), 0.0)
            out = unit(np.stack([p[:, 0] / a ** 2, 0 * k, p[:, 2] / b ** 2], axis=1) + [side * 1e-6, 0, 0])
            more = depth > deepest
            deepest = np.where(more, depth, deepest)
            lever[more], push[more] = (p - shoulder)[more], out[more]
        if deepest.max() < 2e-3:
            break
        # the turn about the shoulder that moves the deepest point `deepest` along `push`
        axis = np.cross(lever, push)
        reach = np.linalg.norm(axis, axis=1)
        step = unit(axis) * (deepest / np.maximum(reach, 0.08))[:, None]
        fix = fix + _eased(step, wrap)
        size = np.linalg.norm(fix, axis=1)
        fix = fix * np.minimum(1, MAX_CLEAR / np.maximum(size, 1e-9))[:, None]
    return dict(arm, q=continuous_quat(_turned(q, fix)))


def _eased(step, wrap):
    """Rotation vectors spread over the frames either side (so a turn comes and goes), never less than asked."""
    n = len(step)
    size = np.linalg.norm(step, axis=1)
    tiled = np.concatenate([step] * 3) if wrap else step
    smooth = gaussian(tiled, 2.5)
    smooth = smooth[n:2 * n] if wrap else smooth
    grown = np.linalg.norm(smooth, axis=1)
    return np.where((size > grown)[:, None], step, smooth)


def _turned(q, vectors):
    """Quaternions `q` (x, y, z, w) with a rotation vector applied before each (in the parent's frame)."""
    angle = np.linalg.norm(vectors, axis=1)
    axis = vectors / np.maximum(angle, 1e-12)[:, None]
    half = angle / 2
    d = np.concatenate([axis * np.sin(half)[:, None], np.cos(half)[:, None]], axis=1)
    x1, y1, z1, w1 = d.T
    x2, y2, z2, w2 = np.asarray(q).T
    return np.stack([w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2, w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
                     w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2, w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2], axis=1)


def to_clip_frame(an, frames, origin, facing):
    """The analysis' frames `frames` (indices) seen from a frame at `origin` (x, z) facing `facing` (radians)."""
    Rt = ry(-facing)
    move = lambda p: np.einsum('ij,nj->ni', Rt, p - np.array([origin[0], 0.0, origin[1]]))
    turn2 = lambda v: np.einsum('ij,nj->ni', Rt[np.ix_([0, 2], [0, 2])], v)
    track = {'hips': move(an.hips[frames]), 'P': Rt @ an.P[frames], 'C': Rt @ an.C[frames], 'H': Rt @ an.H[frames],
             'turn': an.heading[frames] - facing, 'arm': {}, 'leg': {}}
    for sd, _ in SIDES:
        track['arm'][sd] = {k: v[frames] for k, v in an.arm[sd].items()}
        leg = an.leg[sd]
        spin = lambda v: np.einsum('ij,nj->ni', Rt, v[frames])
        track['leg'][sd] = {'ankle': move(leg['ankle'][frames]), 'bend': spin(leg['bend']),
                            'thigh': spin(leg['thigh']), 'shin': spin(leg['shin']),
                            'pitch': leg['pitch'][frames], 'flex': leg['flex'][frames],
                            'yaw': turn2(leg['yaw'][frames]), 'contact': leg['contact'][frames]}
    return track
