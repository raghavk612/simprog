"""A sprint made from a captured run. CMU has no sprint: its fastest clean run (16_46) is 4.4 m/s at our size, and
playing a run faster gives six steps a second, which is what was wrong with the clip this replaces. A sprint differs
from a run in ways that can be said, so the run is changed in those ways and no others:

  timing    A sprinter's foot is on the ground for about as long a stretch of ground as a runner's (a metre), so for
            a shorter time: each stance is shortened by the ratio of the speeds, which keeps the planted foot still
            on the ground at the new speed. What is left of each step is flight. The turn's time is set by the
            cadence asked for.
  flight    His centre of mass is put on the path a body takes in the air (it falls at 9.81 m/s^2) between a take-off
            and the next landing, and carried through each stance by the smooth curve that joins the two.
  legs      The leg that is in the air folds further (the heel comes up under the seat) and its thigh drives further
            forward. The leg on the ground is the run's.
  trunk     Leans a few degrees further forward. The head stays as level as it was.
  arms      Swing further, about a middle that is further forward, with the elbows nearer a right angle, and turned
            outwards a little: a jogger's hands cross his body, a sprinter's go past his chin.

Everything else (the hips' sway and turn, the shoulders' counter-turn, the feet's angles) is the run's own, moved to
the new timing. The result goes through the same planting of the feet as a captured cycle, so it is driven by distance
with no foot sliding like the others. The targets are those of the track-and-field literature for about 7 m/s; the
numbers the build prints are how near it gets.
"""
import numpy as np
import rig
from rig import unit, rx, quat_of, continuous_quat, mat_of
from retarget import SIDES, runs, smoothstep, gaussian

G = 9.81
SPEED = 7.2                  # m/s
CADENCE = 3.8                # steps a second: a turn of two steps takes 2 / CADENCE
STANCE_GROWN = 2             # frames added to each end of a detected contact: the foot touches before it is still
KNEE_PEAK = 2.3              # radians the swinging knee folds to (130 degrees; a run's is about 1.8)
THIGH_PEAK = 1.15            # radians the swinging thigh drives to, from straight down (66 degrees)
LEAN_CHEST = np.radians(7)   # further forward lean of the chest, and of the pelvis
LEAN_PELVIS = np.radians(3)
ARM_GAIN = 2.4               # the arms' swing against the run's
ARM_FORWARD = 0.55           # radians the middle of the swing moves forward
ARM_OUT = 0.32               # radians the upper arms turn outwards, so that the hands swing beside the chin, not across it
ELBOW_MIDDLE = 1.5           # radians the elbow bends about (86 degrees),
ELBOW_GAIN = 0.75            # with this much of the run's opening and closing


def _periodic(a, at):
    """A periodic track (N, ...) at fractional frames `at` (any real numbers)."""
    a = np.asarray(a, dtype=float)
    n = len(a)
    i = np.floor(at).astype(int)
    k = (at - i).reshape((-1,) + (1,) * (a.ndim - 1))
    return a[i % n] * (1 - k) + a[(i + 1) % n] * k


def _turns_at(R, at):
    """Periodic rotation matrices (N, 3, 3) at fractional frames, through their quaternions."""
    q = continuous_quat(quat_of(R))
    n = len(q)
    i = np.floor(at).astype(int)
    k = (at - i)[:, None]
    a, b = q[i % n], q[(i + 1) % n]
    b = np.where(np.sum(a * b, axis=1, keepdims=True) < 0, -b, b)     # the turn's last frame meets its first
    return mat_of(unit(a * (1 - k) + b * k))


def _grown(mask, by):
    """A periodic contact mask with each contact made `by` frames longer at both ends."""
    out = mask.copy()
    for k in range(1, by + 1):
        out |= np.roll(mask, k) | np.roll(mask, -k)
    return out


def _steps(stance):
    """The contacts of a periodic mask as (first frame, length), those running over the end included once."""
    n = len(stance)
    double = np.concatenate([stance, stance])
    return [(a, b - a + 1) for a, b in runs(double) if a < n and not (a == 0 and stance[-1])]


def retimed(track, what, speed, cadence):
    """The run's track on a sprint's clock.
    -> (track, the stance masks, the new track's frames a second: its turn takes exactly two steps of the cadence)."""
    n = len(track['turn'])
    fps = what['fps']
    run_speed = what['stride'] / (n / fps)
    stance = {sd: _grown(np.asarray(track['leg'][sd]['contact'], dtype=bool), STANCE_GROWN) for sd, _ in SIDES}
    on_ground = stance['l'] | stance['r']
    turn_time = 2.0 / cadence
    # seconds of the new clock each run frame takes: a stance frame the ratio of the speeds, a flight frame what
    # brings the turn to its time
    on = run_speed / speed
    off = (turn_time * fps - on_ground.sum() * on) / max(1, (~on_ground).sum())
    if off <= 0.3:
        raise ValueError(f'no flight left at {speed} m/s and {cadence} steps/s: the stances alone take the turn')
    rate = np.where(on_ground, on, off)
    rate = gaussian(np.concatenate([rate, rate, rate]), 1.2)[n:2 * n]
    rate *= turn_time * fps / rate.sum()
    clock = np.concatenate([[0.0], np.cumsum(rate)])            # the new frame at which run frame i begins
    count = int(round(turn_time * fps))
    new_frames = np.arange(count) * (clock[-1] / count)
    at = np.interp(new_frames, clock, np.arange(n + 1))          # the run frame of each new frame
    nearest = np.round(at).astype(int) % n
    out = {'hips': _periodic(track['hips'], at), 'turn': np.zeros(count),
           'P': _turns_at(track['P'], at), 'C': _turns_at(track['C'], at), 'H': _turns_at(track['H'], at),
           'arm': {}, 'leg': {}}
    for sd, _ in SIDES:
        arm, leg = track['arm'][sd], track['leg'][sd]
        out['arm'][sd] = {'q': unit(_periodic(continuous_quat(arm['q']), at)), 'elbow': _periodic(arm['elbow'], at)}
        out['leg'][sd] = {'ankle': _periodic(leg['ankle'], at), 'bend': unit(_periodic(leg['bend'], at)),
                          'thigh': unit(_periodic(leg['thigh'], at)), 'shin': unit(_periodic(leg['shin'], at)),
                          'pitch': _periodic(leg['pitch'], at), 'flex': _periodic(leg['flex'], at),
                          'yaw': unit(_periodic(leg['yaw'], at)),
                          'contact': np.asarray(leg['contact'], dtype=bool)[nearest]}
    return out, {sd: stance[sd][nearest] for sd, _ in SIDES}, count / turn_time


def _about(axis, angle):
    """Rotation matrices (N, 3, 3) by `angle` (N,) about unit axes (N, 3)."""
    x, y, z = axis[:, 0], axis[:, 1], axis[:, 2]
    c, s = np.cos(angle), np.sin(angle)
    C = 1 - c
    return np.stack([np.stack([c + x * x * C, x * y * C - z * s, x * z * C + y * s], axis=1),
                     np.stack([y * x * C + z * s, c + y * y * C, y * z * C - x * s], axis=1),
                     np.stack([z * x * C - y * s, z * y * C + x * s, c + z * z * C], axis=1)], axis=1)


def driven(track, stance):
    """The legs in the air folded further and driven further forward. The ankle's target moves by what the further
    fold and drive move the foot; in contact, and for a few frames either side, nothing changes."""
    n = len(track['turn'])
    legs = {}
    facts = {}
    for sd, _ in SIDES:
        leg = track['leg'][sd]
        (start, length), = _steps(stance[sd])                       # a run: each foot is down once a turn
        since = (np.arange(n) - (start + length)) % n               # frames since this foot left the ground
        swing = n - length
        phase = np.clip(since / swing, 0, 1)
        air = smoothstep(phase, 0.0, 0.16) * (1 - smoothstep(phase, 0.80, 0.98)) * (since < swing)
        thigh, shin = leg['thigh'], leg['shin']
        angle = np.arctan2(thigh[:, 2], -thigh[:, 1])               # the thigh from straight down, forward positive
        fold = np.arctan2(np.linalg.norm(np.cross(thigh, shin), axis=1), np.sum(thigh * shin, axis=1))
        more_fold = air * (fold / fold.max()) ** 2 * max(0.0, KNEE_PEAK - fold.max())
        ahead = np.clip(angle / angle.max(), 0, 1) ** 1.5
        more_drive = air * ahead * max(0.0, THIGH_PEAK - angle.max())
        lift = rx(-more_drive)                                       # about the line across him
        thigh2 = np.einsum('nij,nj->ni', lift, thigh)
        shin_lifted = np.einsum('nij,nj->ni', lift, shin)
        hinge = np.cross(thigh2, shin_lifted)
        size = np.linalg.norm(hinge, axis=1)
        hinge = np.where((size > 0.05)[:, None], hinge / np.maximum(size, 1e-9)[:, None], [1.0, 0.0, 0.0])
        shin2 = np.einsum('nij,nj->ni', _about(hinge, more_fold), shin_lifted)
        moved = rig.THIGH * (thigh2 - thigh) + rig.SHIN * (shin2 - shin)
        legs[sd] = dict(leg, ankle=leg['ankle'] + moved, thigh=unit(thigh2), shin=unit(shin2))
        facts[sd] = {'fold': float(fold.max()), 'drive': float(angle.max()), 'back': float(angle.min())}
    return dict(track, leg=legs), facts


def leaned(track):
    """The chest and the pelvis leant further forward; the head left as level as it was."""
    n = len(track['turn'])
    return dict(track, P=rx(np.full(n, LEAN_PELVIS)) @ track['P'], C=rx(np.full(n, LEAN_CHEST)) @ track['C'])


def pumped(track):
    """The arms swinging further, about a middle that is further forward, the elbows nearer a right angle."""
    arms = {}
    for sd, _ in SIDES:
        arm = track['arm'][sd]
        U = mat_of(arm['q'])                                         # the upper arm's frame in the chest's
        down = -U[:, :, 1]                                           # the way the upper arm points
        swing = np.arctan2(down[:, 2], -down[:, 1])
        wanted = swing.mean() + ARM_FORWARD + (swing - swing.mean()) * ARM_GAIN
        side = 1.0 if sd == 'l' else -1.0
        n = len(swing)
        # swung about the line across the chest, then turned outwards about the arm itself
        q = continuous_quat(quat_of(rx(-(wanted - swing)) @ U @ rig.ry(np.full(n, side * ARM_OUT))))
        elbow = ELBOW_MIDDLE + (arm['elbow'] - arm['elbow'].mean()) * ELBOW_GAIN
        arms[sd] = {'q': q, 'elbow': np.clip(elbow, 0.9, 2.3)}
    return dict(track, arm=arms)


def flown(track, stance, fps, above=None):
    """The height of his centre of mass through the turn: in the air between a take-off and the next landing, a
    body's own path (falling at G); through each stance, the smooth curve from the speed it lands with to the speed
    it leaves with. The heights at the landings and take-offs are the run's, so the leg reaches the ground as it did.
    `above` is how far the centre of mass is above the hips in each frame (nothing, to begin with: the limbs are not
    placed yet); the hips are put that far under the path."""
    n = len(track['turn'])
    above = np.zeros(n) if above is None else above
    on_ground = stance['l'] | stance['r']
    steps = sorted(_steps(on_ground))                               # (first frame, length) of each stance
    y = track['hips'][:, 1] + above
    events = [(a, (a + length - 1)) for a, length in steps]         # landing and last grounded frame, per stance
    for k, (land, leave) in enumerate(events):
        next_land = events[(k + 1) % len(events)][0] + (n if k + 1 == len(events) else 0)
        prev_leave = events[k - 1][1] - (n if k == 0 else 0)
        # the flight after this stance, and the one before it
        t_after = (next_land - leave) / fps
        t_before = (land - prev_leave) / fps
        y_land, y_leave = y[land % n], y[leave % n]
        y_next = y[next_land % n]
        y_prev = y[prev_leave % n]
        v_leave = (y_next - y_leave) / t_after + G * t_after / 2
        v_land = (y_land - y_prev) / t_before - G * t_before / 2
        # the flight
        for f in range(leave + 1, next_land):
            t = (f - leave) / fps
            y[f % n] = y_leave + v_leave * t - G * t * t / 2
        # the stance: a cubic through the two ends with their speeds
        span = (leave - land) / fps
        for f in range(land + 1, leave):
            u = (f - land) / (leave - land)
            h00, h10, h01, h11 = 2 * u**3 - 3 * u**2 + 1, u**3 - 2 * u**2 + u, -2 * u**3 + 3 * u**2, u**3 - u**2
            y[f % n] = h00 * y_land + h10 * span * v_land + h01 * y_leave + h11 * span * v_leave
    hips = track['hips'].copy()
    hips[:, 1] = y - above
    return dict(track, hips=hips)


def sprint(track, what, speed=SPEED, cadence=CADENCE):
    """A sprint's track from a run's. -> (track, what it is, the frame at which the left foot lands, facts)."""
    import clipbuild                                # it solves a track; it does not know this module
    shaped, stance, fps = retimed(track, what, speed, cadence)
    shaped, facts = driven(shaped, stance)
    shaped = pumped(leaned(shaped))
    n = len(shaped['turn'])
    now = {'stride': speed * n / fps, 'back': False, 'fps': fps}
    # What falls freely is his centre of mass, and where that is from his hips depends on where his limbs are: place
    # the hips on the path, see where the limbs put the centre of mass, and place them again that far under it.
    out = flown(shaped, stance, fps)
    for _ in range(2):
        pose, _info = clipbuild.cycle_pose(out, now, 0, count=n)
        points, _frames = rig.forward(pose)
        above = rig.mass_height(points) - pose['height']
        out = flown(shaped, stance, fps, above)
    landing = _steps(np.asarray(out['leg']['l']['contact'], dtype=bool))[0][0]
    return out, now, landing, facts
