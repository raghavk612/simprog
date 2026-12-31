"""The stage athlete's skeleton as numbers (src/sports/stage/athlete.js and poses.js), small rotation helpers, and the
same forward kinematics the game does, so the retargeter can see where its own answer puts the feet and the hands.

The athlete faces +Z, Y is up and his left is +X. Angles are radians. A solved pose's channels:

  spine   lean, twist, tilt          Euler XYZ on the spine joint (pelvis to chest)
  neck    head, headTurn, headTilt   Euler XYZ on the neck joint (chest to head)
  arm     q, elbow                   the shoulder's turn from the chest's frame, a quaternion; elbow = Rx(-elbow)
  leg     q, knee, ankle, footRoll   the hip's turn from the pelvis' frame; knee = Rx(knee);
                                     ankle = Rx(-ankle) Rz(side*footRoll): toes up, then the sole turned outwards
  pelvis  q, a quaternion from the heading frame to the pelvis, its height, and where it is (moveX, moveZ, turn)

The game's sampler turns a shoulder's or a hip's quaternion into the pose's swing, out and twist as it samples
(Rx(-swing) Rz(side*out) Ry(side*twist), `side` +1 left and -1 right): three angles cannot be thinned to keys and drawn
between where a limb points straight out sideways, a quaternion can.
"""
import numpy as np

THIGH = 0.44
SHIN = 0.44
ANKLE_HEIGHT = 0.08          # the ankle joint above the sole
UPPER_ARM = 0.30
FOREARM = 0.30
HAND = 0.34                  # elbow to the middle of the palm (the model's hand bone)
HIP_X = 0.10
SPINE_Y = 0.04               # the spine joint above the pelvis
SHOULDER_Y = 0.49            # the shoulders above the spine joint
SHOULDER_X = 0.2125          # soccer 0.2, football 0.225
NECK_Y = 0.58                # the neck joint above the spine joint
HEAD_Y = 0.125               # the middle of the head above the neck joint
HEAD_R = 0.132
HEEL = 0.09                  # the sole behind the ankle
TOE = 0.20                   # and ahead of it
FOOT_HALF = 0.0625           # half the sole's width
SEAT = (0.0, -0.04, -0.05)   # the middle of his seat from the pelvis, in the pelvis' frame
BELLY = (0.0, 0.14, 0.0)     # and of his belly and his chest from the spine joint, in the chest's
CHEST = (0.0, 0.36, 0.0)
LEG = THIGH + SHIN
STAND = LEG + ANKLE_HEIGHT   # the hip joints above the ground, standing straight


def unit(v):
    n = np.linalg.norm(v, axis=-1, keepdims=True)
    return v / np.where(n < 1e-12, 1.0, n)


def _rot(axis, a):
    a = np.asarray(a, dtype=float)
    c, s = np.cos(a), np.sin(a)
    R = np.zeros(a.shape + (3, 3))
    i, j, k = axis, (axis + 1) % 3, (axis + 2) % 3
    R[..., i, i] = 1
    R[..., j, j] = c
    R[..., j, k] = -s
    R[..., k, j] = s
    R[..., k, k] = c
    return R


def rx(a):
    return _rot(0, a)


def ry(a):
    return _rot(1, a)


def rz(a):
    return _rot(2, a)


def euler_xyz(R):
    """(a, b, c) with R = Rx(a) Ry(b) Rz(c): three.js' default order."""
    b = np.arcsin(np.clip(R[..., 0, 2], -1, 1))
    a = np.arctan2(-R[..., 1, 2], R[..., 2, 2])
    c = np.arctan2(-R[..., 0, 1], R[..., 0, 0])
    return a, b, c


def quat_of(R):
    """Unit quaternions (..., 4) as (x, y, z, w) of rotation matrices."""
    R = np.asarray(R)
    flat = R.reshape(-1, 3, 3)
    out = np.zeros((len(flat), 4))
    for i, m in enumerate(flat):
        t = m[0, 0] + m[1, 1] + m[2, 2]
        if t > 0:
            s = np.sqrt(t + 1) * 2
            q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
        elif m[0, 0] > m[1, 1] and m[0, 0] > m[2, 2]:
            s = np.sqrt(1 + m[0, 0] - m[1, 1] - m[2, 2]) * 2
            q = [s / 4, (m[0, 1] + m[1, 0]) / s, (m[0, 2] + m[2, 0]) / s, (m[2, 1] - m[1, 2]) / s]
        elif m[1, 1] > m[2, 2]:
            s = np.sqrt(1 + m[1, 1] - m[0, 0] - m[2, 2]) * 2
            q = [(m[0, 1] + m[1, 0]) / s, s / 4, (m[1, 2] + m[2, 1]) / s, (m[0, 2] - m[2, 0]) / s]
        else:
            s = np.sqrt(1 + m[2, 2] - m[0, 0] - m[1, 1]) * 2
            q = [(m[0, 2] + m[2, 0]) / s, (m[1, 2] + m[2, 1]) / s, s / 4, (m[1, 0] - m[0, 1]) / s]
        out[i] = q
    return out.reshape(R.shape[:-2] + (4,))


def continuous_quat(q):
    """q or -q per frame, whichever is nearer the frame before (they are the same rotation)."""
    q = np.array(q, dtype=float)
    for i in range(1, len(q)):
        if np.dot(q[i], q[i - 1]) < 0:
            q[i] = -q[i]
    return q


def mat_of(q):
    """Rotation matrices (..., 3, 3) of quaternions (x, y, z, w); they need not be unit."""
    q = np.asarray(q, dtype=float)
    q = q / np.linalg.norm(q, axis=-1, keepdims=True)
    x, y, z, w = (q[..., i] for i in range(4))
    R = np.zeros(q.shape[:-1] + (3, 3))
    R[..., 0, 0] = 1 - 2 * (y * y + z * z)
    R[..., 0, 1] = 2 * (x * y - z * w)
    R[..., 0, 2] = 2 * (x * z + y * w)
    R[..., 1, 0] = 2 * (x * y + z * w)
    R[..., 1, 1] = 1 - 2 * (x * x + z * z)
    R[..., 1, 2] = 2 * (y * z - x * w)
    R[..., 2, 0] = 2 * (x * z - y * w)
    R[..., 2, 1] = 2 * (y * z + x * w)
    R[..., 2, 2] = 1 - 2 * (x * x + y * y)
    return R


ARM_KEYS = ('q', 'elbow')


def forward(pose, shoulder_x=SHOULDER_X):
    """Where a pose puts the athlete, in the frame of his anchor (the heading frame at the clip's start): a dict of
    (N, 3) points and of the (N, 3, 3) frames of the pelvis, chest, head, shins and feet. `pose` holds arrays by
    channel name ('lean', 'lArm.q' (N, 4), 'lLeg.knee', 'q' (N, 4), 'height', 'moveX', 'moveZ', 'turn'...)."""
    n = len(pose['height'])
    col = lambda v: np.broadcast_to(np.asarray(v, dtype=float), (n, 3))
    at = lambda R, v: np.einsum('nij,nj->ni', R, col(v))
    P = ry(pose['turn']) @ mat_of(pose['q'])
    hips = np.stack([pose['moveX'], pose['height'], pose['moveZ']], axis=1)
    C = P @ rx(pose['lean']) @ ry(pose['twist']) @ rz(pose['tilt'])
    spine = hips + at(P, (0, SPINE_Y, 0))
    neck = spine + at(C, (0, NECK_Y, 0))
    H = C @ rx(pose['head']) @ ry(pose['headTurn']) @ rz(pose['headTilt'])
    out = {'hips': hips, 'spine': spine, 'neck': neck, 'head': neck + at(H, (0, HEAD_Y, 0)),
           'seat': hips + at(P, SEAT), 'belly': spine + at(C, BELLY), 'chest': spine + at(C, CHEST)}
    frames = {'pelvis': P, 'chest': C, 'head': H}
    for s, side in (('l', 1), ('r', -1)):
        arm = lambda k: pose[f'{s}Arm.{k}']
        leg = lambda k: pose[f'{s}Leg.{k}']
        shoulder = spine + at(C, (side * shoulder_x, SHOULDER_Y, 0))
        U = C @ mat_of(arm('q'))
        elbow = shoulder + at(U, (0, -UPPER_ARM, 0))
        F = U @ rx(-arm('elbow'))
        out.update({f'{s}Shoulder': shoulder, f'{s}Elbow': elbow, f'{s}Wrist': elbow + at(F, (0, -FOREARM, 0)),
                    f'{s}Hand': elbow + at(F, (0, -HAND, 0))})
        hip = hips + at(P, (side * HIP_X, 0, 0))
        T = P @ mat_of(leg('q'))
        knee = hip + at(T, (0, -THIGH, 0))
        S = T @ rx(leg('knee'))
        ankle = knee + at(S, (0, -SHIN, 0))
        G = S @ rx(-leg('ankle')) @ rz(side * leg('footRoll'))
        out.update({f'{s}Hip': hip, f'{s}Knee': knee, f'{s}Ankle': ankle,
                    f'{s}Heel': ankle + at(G, (0, -ANKLE_HEIGHT, -HEEL)),
                    f'{s}Toe': ankle + at(G, (0, -ANKLE_HEIGHT, TOE))})
        for name, x, z in (('HeelIn', -side, -HEEL), ('HeelOut', side, -HEEL), ('ToeIn', -side, TOE),
                           ('ToeOut', side, TOE)):
            out[f'{s}{name}'] = ankle + at(G, (x * FOOT_HALF, -ANKLE_HEIGHT, z))
        frames.update({f'{s}Shin': S, f'{s}Foot': G, f'{s}Thigh': T, f'{s}UpperArm': U, f'{s}Forearm': F})
    return out, frames


# What of the athlete can touch the ground, lying or falling: a point and how thick he is there (metres).
BODY_SPHERES = (('hips', 0.125), ('seat', 0.12), ('belly', 0.125), ('chest', 0.13), ('head', HEAD_R),
                ('lShoulder', 0.075), ('rShoulder', 0.075), ('lKnee', 0.06), ('rKnee', 0.06), ('lElbow', 0.045),
                ('rElbow', 0.045), ('lHand', 0.04), ('rHand', 0.04), ('lAnkle', 0.05), ('rAnkle', 0.05))
SOLE = ('HeelIn', 'HeelOut', 'ToeIn', 'ToeOut')


def body_low(points):
    """How far the lowest part of his body (not his soles) is above the ground in each frame."""
    return np.min([points[name][:, 1] - r for name, r in BODY_SPHERES], axis=0)


def lowest(points):
    """How far the lowest part of him is above the ground in each frame (negative: through it), soles included."""
    feet = np.min([points[s + name][:, 1] for s in 'lr' for name in SOLE], axis=0)
    return np.minimum(body_low(points), feet)


def mass_height(points):
    """The height of his centre of mass in each frame, near enough: the joints, weighted by what of him lies between
    them (trunk a half, head, thighs, shanks, feet, upper arms, forearms and hands). It is this, not the hips, that
    falls freely when he is in the air; tests/sportMocap.test.js weighs the same way."""
    y = lambda name: points[name][:, 1]
    mid = lambda a, b: (y(a) + y(b)) / 2
    out = y('hips') * 0.2 + y('belly') * 0.15 + y('chest') * 0.15 + y('head') * 0.08
    for s in 'lr':
        out = out + mid(s + 'Hip', s + 'Knee') * 0.1 + mid(s + 'Knee', s + 'Ankle') * 0.045 + y(s + 'Ankle') * 0.015 \
            + mid(s + 'Shoulder', s + 'Elbow') * 0.028 + mid(s + 'Elbow', s + 'Hand') * 0.022
    return out
