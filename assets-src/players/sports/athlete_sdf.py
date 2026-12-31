"""The football and soccer athletes as signed distance functions (numpy, metres), piece by piece.

Frame: feet on y = 0, +y up, +z the way the athlete faces, +x his left. The joints are the stage rig's
(src/sports/stage/poses.js BONES and athlete.js): hips at 0.96, knees at 0.52, ankles at 0.08, the spine's foot at 1.0,
the neck at 1.58, and the shoulders at 1.49. The legs are modelled straight down and the arms hanging ARM_A out from the
body (an A pose: the armpit stays open, so the sleeve and the flank mesh apart), which build_athletes.py writes into the
shoulder bones' rest rotation, so the game's own joint angles still mean what they did on the box figure.

The head is the basketball players' head block (body_shapes.json, the guard's), the hands are the basketball players'
anatomical hand (cloudmesh/hand.py) and the hair grows from the same scalp and hairline (cloudmesh/hair.py), so the three
sports' athletes are one family. Everything else here is new: the bodies, the kits, the helmet, the boots.

A piece is { name, f (P -> distance), box (lo, hi), voxel, tris, region (int, or P -> ints), bind, mirror }:
  region  what colour a vertex takes at run time (REGIONS): the kit is recoloured per team, the skin per player
  bind    how it follows the skeleton: 'body' (blended by where it is), or a bone's name (rigid on it)
  mirror  meshed on the left and mirrored to the right, so the two sides are the same triangles
  base    what buries part of the piece (a trim's own garment; the shirt over the shorts' waist): the Houdini build cuts
          away what lies deep inside it
"""
import json, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PLAYERS = os.path.dirname(HERE)
if PLAYERS not in sys.path: sys.path.insert(0, PLAYERS)

import preview_body as pb  # noqa: E402
from cloudmesh import hand as cm_hand  # noqa: E402
from cloudmesh.hair import hairline  # noqa: E402
from cloudmesh.prims import smin, smax, smooth, capsule, ellipsoid, roundbox, rot, value_noise3  # noqa: E402

REGIONS = ('skin', 'jersey', 'shorts', 'socks', 'boots', 'trim', 'hair', 'eyeWhite', 'eyeDark', 'lips', 'hands', 'shell',
           'shellStripe', 'mask', 'sole', 'arms', 'stripe', 'strap', 'cuff')
R = {name: i for i, name in enumerate(REGIONS)}

HIP_Y, KNEE_Y, ANKLE_Y, HIP_X = .96, .52, .08, .1
SPINE_Y, NECK_Y, SHOULDER_Y = 1.0, 1.58, 1.49
UPPER_ARM, FOREARM, WRIST, GRIP = .3, .3, .27, .34   # elbow from the shoulder; the wrist and the palm's middle from the elbow
ARM_A = math.radians(20)
HEAD_O = np.array([0.0, 1.686, .018])   # the head block's origin: midway between the ear canals
HEIGHT = 1.82
SHOULDER_X = {'soccer': .2, 'football': .225}

SPEC = json.load(open(os.path.join(PLAYERS, 'body_shapes.json')))
_GUARD = SPEC['variants']['guard']
_HEAD_SHIFT = pb.head_origin(_GUARD) - HEAD_O
_HEAD_SHAPES = pb.head_shapes(_GUARD)
_SCALP_SHAPES = [s for s in _HEAD_SHAPES if s['name'] != 'ear']


def head(P):
    return pb.head_sdf(P + _HEAD_SHIFT, _HEAD_SHAPES)


def scalp(P):
    return pb.head_sdf(P + _HEAD_SHIFT, _SCALP_SHAPES)


def ecap(P, a, b, ra, rb, depth):
    """A round cone whose section is an ellipse: `depth` times as deep (z) as it is wide."""
    S = np.array([1.0, 1.0, 1.0 / depth])
    return capsule(P * S, np.asarray(a, float) * S, np.asarray(b, float) * S, ra, rb) * min(1.0, depth)


def sides(f):
    """A left-side shape on both sides."""
    def both(P):
        M = P.copy(); M[..., 0] = np.abs(M[..., 0])
        return f(M)
    return both


def over(f, zone, grow=.0014):
    """A strip of `f`'s surface, a little proud of it, where `zone` is negative: a cuff, a band, a stripe."""
    return lambda P: smax(f(P) - grow, zone(P), .002)


def arm_frame(side, sport):
    """The arm's frame: origin at the shoulder joint, local -y along the arm."""
    return np.array([side * SHOULDER_X[sport], SHOULDER_Y, 0.0]), rot((0, 0, 1), side * ARM_A)


def arm_local(P, side, sport):
    o, M = arm_frame(side, sport)
    return (P - o) @ M


# ---- the bare body ------------------------------------------------------------------------------------------------

def torso(P, bulk=1.0):
    b = bulk
    d = ellipsoid(P, (0, .975, -.005), (.166 * b, .125, .116 * b))
    d = smin(d, ecap(P, (0, 1.04, 0), (0, 1.23, .006), .132 * b, .15 * b, .72), .05)
    d = smin(d, ellipsoid(P, (0, 1.36, .012), (.176 * b, .178, .122 * b)), .05)
    d = smin(d, ecap(P, (-.135 * b, 1.465, -.016), (.135 * b, 1.465, -.016), .072, .072, .9), .05)
    for sx in (-1, 1):
        d = smin(d, capsule(P, (0, 1.565, -.022), (sx * .135 * b, 1.5, -.02), .05, .042), .04)       # trapezius
        d = smin(d, ellipsoid(P, (sx * .084 * b, 1.385, .066 * b), (.084, .064, .04)), .045)       # chest
        d = smin(d, ellipsoid(P, (sx * .084, .925, -.06 * b), (.09 * b, .105, .082 * b)), .04)      # seat
        d = smin(d, ellipsoid(P, (sx * .088, .835, -.04 * b), (.078 * b, .12, .07 * b)), .05)       # and down into the thigh
    return d


def leg(P, bulk=1.0):
    """The left leg (mirror for the right), hip to ankle."""
    b = bulk
    d = capsule(P, (HIP_X, .93, 0), (HIP_X - .005, KNEE_Y + .01, 0), .094 * b, .06 * b)
    d = smin(d, ellipsoid(P, (HIP_X, .75, .028), (.07 * b, .17, .064 * b)), .04)
    d = smin(d, ellipsoid(P, (HIP_X, .74, -.03), (.068 * b, .16, .06 * b)), .04)
    d = smin(d, ellipsoid(P, (HIP_X - .005, KNEE_Y, .012), (.054 * b, .06, .056 * b)), .03)
    d = smin(d, capsule(P, (HIP_X - .005, KNEE_Y, 0), (HIP_X - .01, .1, -.004), .052 * b, .037), .03)
    d = smin(d, ellipsoid(P, (HIP_X - .007, .37, -.03), (.05 * b, .12, .05 * b)), .03)
    return d


def arm_local_sdf(Q, bulk=1.0):
    """The left arm in its own frame, shoulder to wrist (the hand is its own piece)."""
    b = bulk
    d = ellipsoid(Q, (.004, -.03, 0), (.066 * b, .086, .07 * b))
    d = smin(d, capsule(Q, (0, -.03, 0), (0, -UPPER_ARM, 0), .053 * b, .043 * b), .03)
    d = smin(d, ellipsoid(Q, (0, -.16, .014), (.045 * b, .09, .045 * b)), .03)
    d = smin(d, ellipsoid(Q, (0, -.15, -.018), (.043 * b, .1, .042 * b)), .03)
    d = smin(d, capsule(Q, (0, -UPPER_ARM, -.003), (0, -UPPER_ARM, -.003), .04 * b), .02)
    d = smin(d, capsule(Q, (0, -UPPER_ARM, 0), (0, -UPPER_ARM - WRIST + .005, 0), .042 * b, .028), .025)
    d = smin(d, ellipsoid(Q, (.004, -UPPER_ARM - .085, .004), (.044 * b, .09, .041 * b)), .03)
    return d


def hand_points(Q):
    """Arm-frame points in the hand's own frame (cloudmesh/hand.py): +y to the fingertips, +x the thumb, +z the back."""
    W = Q - np.array([0.0, -UPPER_ARM - WRIST, 0.0])
    return np.stack([W[..., 2], -W[..., 1], W[..., 0]], -1)


def hand_local_sdf(Q, grow=0.0):
    return cm_hand.hand_local_sdf(hand_points(Q), HEIGHT) - grow


def arm(P, side, sport, bulk=1.0):
    Q = arm_local(P, side, sport)
    if side < 0: Q = Q * np.array([-1.0, 1.0, 1.0])
    return arm_local_sdf(Q, bulk)


# ---- what both sports wear ----------------------------------------------------------------------------------------

def boot(P):
    """The left boot: a low-cut upper on a flat sole, the toe a little out."""
    S = np.array([1.0, 1.0 / .78, 1.0])
    d = capsule(P * S, np.array([HIP_X - .012, .036, -.052]) * S, np.array([HIP_X - .004, .028, .15]) * S, .043, .035) * .78
    d = smin(d, capsule(P, (HIP_X - .011, .03, -.022), (HIP_X - .011, .125, -.012), .043, .04), .02)
    d = smax(d, P[..., 1] - .128, .006)
    return smax(d, -P[..., 1], .003)


def trims(name, f, zone, box, tris, region=R['trim'], bind='body', mirror=False, voxel=.003, grow=.0014):
    return dict(name=name, f=over(f, zone, grow), box=box, voxel=voxel, tris=tris, region=region, bind=bind, mirror=mirror,
                base=f)


BOOT = [
    dict(name='boot', f=boot, box=((.02, -.01, -.11), (.16, .15, .2)), voxel=.003, tris=200, region=R['boots'],
         bind='lAnkle', mirror=True),
    trims('sole', boot, lambda P: P[..., 1] - .013, ((.02, -.01, -.11), (.16, .03, .2)), 70, R['sole'], 'lAnkle', True),
]


def sock(P, top, guard=True):
    d = capsule(P, (HIP_X - .005, KNEE_Y, 0), (HIP_X - .01, .1, -.004), .057, .042)
    d = smin(d, ellipsoid(P, (HIP_X - .007, .37, -.03), (.055, .125, .055)), .03)
    if guard: d = smin(d, ellipsoid(P, (HIP_X - .008, .31, .028), (.04, .12, .03)), .025)   # the shin guard under it
    d = smax(d, P[..., 1] - top, .005)
    return smax(d, .1 - P[..., 1], .004)


def eyes(P):
    L = P - HEAD_O
    return sides(lambda M: ellipsoid(M, (.032, .026, .0876), (.0138, .0072, .0102)))(L)


def irises(P):
    L = P - HEAD_O
    return sides(lambda M: ellipsoid(M, (.0315, .0262, .0935), (.0049, .0049, .0046)))(L)


def brows(P):
    L = P - HEAD_O
    def one(M):
        return capsule(M, (.013, .0432, .1035), (.051, .0452, .088), .0042, .003)
    return sides(one)(L)


def lips(P):
    return over(head, lambda X: ellipsoid(X - HEAD_O, (0, -.049, .1), (.019, .0095, .02)), .0006)(P)


FACE = [
    dict(name='eyes', f=eyes, box=(HEAD_O + (-.05, .015, .07), HEAD_O + (.05, .037, .102)), voxel=.0011, tris=140,
         region=R['eyeWhite'], bind='neck'),
    dict(name='irises', f=irises, box=(HEAD_O + (-.04, .019, .086), HEAD_O + (.04, .034, .1)), voxel=.0009, tris=96,
         region=R['eyeDark'], bind='neck'),
    dict(name='brows', f=brows, box=(HEAD_O + (-.058, .035, .08), HEAD_O + (.058, .052, .112)), voxel=.0011, tris=120,
         region=R['hair'], bind='neck', base=head),
    dict(name='lips', f=lips, box=(HEAD_O + (-.03, -.068, .07), HEAD_O + (.03, -.03, .115)), voxel=.0011, tris=70,
         region=R['lips'], bind='neck', base=head),
]


def head_piece(tris, low=1.47):
    def f(P):
        d = smin(head(P), torso(P), .036)
        return smax(d, low - P[..., 1], .004)
    return dict(name='head', f=f, box=((-.13, low - .02, -.13), (.13, HEIGHT + .01, .15)), voxel=.0026, tris=tris,
                region=R['skin'], bind='body')


def arm_piece(sport, bulk, start, tris, region):
    """The bare left arm from `start` down its length to the wrist."""
    def f(P):
        Q = arm_local(P, 1, sport)
        d = arm_local_sdf(Q, bulk)
        d = smax(d, Q[..., 1] + start, .004)
        return smax(d, -(UPPER_ARM + WRIST - .012) - Q[..., 1], .003)
    o, _ = arm_frame(1, sport)
    return dict(name='arm', f=f, box=(o + (-.09, -.62, -.09), o + (.3, .0, .09)), voxel=.004, tris=tris,
                region=region, bind='body', mirror=True)


def hand_piece(sport, tris, grow=0.0, name='hand', region=R['hands'], cuff=0.0):
    """The left hand (`grow` thickens it into a glove, `cuff` adds a glove's wrist)."""
    def f(P):
        Q = arm_local(P, 1, sport)
        d = hand_local_sdf(Q, grow)
        if cuff:
            w = -UPPER_ARM - WRIST
            d = smin(d, capsule(Q, (0, w + cuff, 0), (0, w - .01, 0), .036 + grow, .034 + grow), .012)
            d = smax(d, Q[..., 1] - (w + cuff), .003)
        return d
    o, M = arm_frame(1, sport)
    c = o + M @ np.array([0, -UPPER_ARM - WRIST - .09, 0])
    return dict(name=name, f=f, box=(c - (.1, .16, .085), c + (.1, .16, .085)), voxel=.0017, tris=tris,
                region=region, bind='lElbow', mirror=True)


# ---- soccer -------------------------------------------------------------------------------------------------------

def soccer_shirt(P):
    d = torso(P) - .013
    d = smin(d, ecap(P, (0, 1.33, .006), (0, .96, .004), .164, .214, .64), .06)     # it hangs from the chest
    for s in (-1, 1):
        Q = arm_local(P, s, 'soccer')
        sleeve = capsule(Q, (0, .0, 0), (0, -.2, 0), .074, .068)
        sleeve = smax(sleeve, -.185 - Q[..., 1], .004)
        d = smin(d, sleeve, .03)
    d = smax(d, .935 - P[..., 1], .005)
    d = smax(d, -ellipsoid(P, (0, 1.585, .022), (.072, .06, .08)), .006)          # the neck's opening
    return d


def cuff_zone(sport, above):
    """Negative on the left sleeve's last centimetres."""
    def zone(P):
        Q = arm_local(P, 1, sport)
        return np.maximum(np.maximum(Q[..., 1] + above, np.hypot(Q[..., 0], Q[..., 2]) - .11), SHOULDER_X[sport] - P[..., 0])
    return zone


def soccer_shorts(P):
    d = torso(P) - .009
    leg_ = sides(lambda M: capsule(M, (HIP_X, .93, 0), (HIP_X - .001, .62, .002), .108, .101))(P)
    d = smin(d, leg_, .03)
    d = smax(d, -ellipsoid(P, (0, .7, 0), (.011, .15, .2)), .008)
    d = smax(d, P[..., 1] - 1.035, .005)
    return smax(d, .655 - P[..., 1], .005)


def soccer_thigh(P):
    """The bare leg from under the shorts to under the sock."""
    d = leg(P)
    d = smax(d, P[..., 1] - .7, .004)
    return smax(d, .44 - P[..., 1], .004)




def _hair(thick, keys=None, noise=0.0, cell=.02, seed=7):
    def f(P):
        L = P - HEAD_O
        edge = hairline(L) if keys is None else hairline(L, keys)
        t = thick(L)
        if noise: t = t + noise * value_noise3(L, seed, cell)
        t = .0045 + np.maximum(t - .0045, 0) * smooth(0, .04, -edge)   # thin at the hairline, so it has no brim
        d = scalp(P) - t
        d = smax(d, edge, .004)
        for s in (-1.0, 1.0):   # clear of the ears
            d = smax(d, -ellipsoid(L, (s * .0805, 0, -.015), (.026, .042, .03)), .003)
        return d
    return f


HAIR = {
    # a buzz cut, a short crop fuller on top, a swept-up top with short sides, and loose curls
    'hairBuzz': (_hair(lambda L: .005 + 0 * L[..., 1]), 520),
    'hairCrop': (_hair(lambda L: .006 + .011 * smooth(-.005, .105, L[..., 1])), 560),
    'hairQuiff': (_hair(lambda L: .0065 + .028 * smooth(.035, .115, L[..., 1]) * (.55 + .45 * smooth(-.09, .07, L[..., 2])),
                        noise=.0025, cell=.02), 760),
    'hairCurls': (_hair(lambda L: .012 + .02 * smooth(-.02, .09, L[..., 1]),
                        keys=(84.0, 82.0, 74.0, 46.0, 2.0, -6.0, -22.0, -40.0, -48.0), noise=.007, cell=.021, seed=19), 900),
}


def soccer_pieces():
    pieces = [
        head_piece(1350),
        *FACE,
        dict(name='shirt', f=soccer_shirt, box=((-.36, .9, -.2), (.36, 1.63, .2)), voxel=.005, tris=1150,
             region=R['jersey'], bind='body'),
        trims('collar', soccer_shirt, lambda P: ellipsoid(P, (0, 1.585, .022), (.072, .06, .08)) - .017,
              ((-.12, 1.46, -.1), (.12, 1.63, .13)), 280, voxel=.002),
        trims('cuff', soccer_shirt, cuff_zone('soccer', .16), ((.2, 1.2, -.1), (.36, 1.4, .1)), 120, R['cuff'], mirror=True),
        dict(name='shorts', f=soccer_shorts, box=((-.24, .62, -.2), (.24, 1.07, .18)), voxel=.005, tris=1000,
             region=R['shorts'], bind='body', base=soccer_shirt),
        dict(name='thigh', f=soccer_thigh, box=((0, .42, -.12), (.2, .72, .12)), voxel=.004, tris=230, region=R['skin'],
             bind='body', mirror=True),
        dict(name='sock', f=lambda P: sock(P, .49), box=((.01, .08, -.12), (.18, .51, .1)), voxel=.004, tris=230,
             region=R['socks'], bind='body', mirror=True),
        trims('sockBand', lambda P: sock(P, .49), lambda P: .448 - P[..., 1], ((.01, .43, -.12), (.18, .51, .1)), 60,
              mirror=True),
        *BOOT,
        arm_piece('soccer', 1.0, .14, 300, R['arms']),
        hand_piece('soccer', 430),
    ]
    extra = [dict(name=name, f=f, box=(HEAD_O + (-.13, -.07, -.14), HEAD_O + (.13, .19, .14)), voxel=.0023, tris=tris,
                  region=R['hair'], bind='neck') for name, (f, tris) in HAIR.items()]
    # the keeper's gloves: the hand grown thick, with a wrist
    extra.append(hand_piece('soccer', 380, grow=.0045, name='gloves', cuff=.05))
    return pieces, extra


# ---- football -----------------------------------------------------------------------------------------------------

BULK = 1.07


def pads(P):
    d = ellipsoid(P, (0, 1.485, -.006), (.285, .082, .155))
    d = smin(d, sides(lambda M: ellipsoid(M, (.222, 1.5, 0), (.1, .072, .128)))(P), .04)
    return smin(d, ellipsoid(P, (0, 1.385, .016), (.205, .165, .148)), .05)


def football_shirt(P):
    d = smin(torso(P, BULK) - .013, pads(P), .04)
    for s in (-1, 1):
        Q = arm_local(P, s, 'football')
        sleeve = capsule(Q, (0, .0, 0), (0, -.15, 0), .08, .074)
        sleeve = smax(sleeve, -.135 - Q[..., 1], .004)
        d = smin(d, sleeve, .03)
    d = smax(d, .995 - P[..., 1], .005)
    return smax(d, -ellipsoid(P, (0, 1.6, .02), (.082, .075, .092)), .008)




def football_pants(P):
    d = torso(P, BULK) - .016
    def one(M):
        t = capsule(M, (HIP_X, .93, 0), (HIP_X - .004, .5, .002), .112, .074)
        t = smin(t, ellipsoid(M, (HIP_X, .73, .05), (.062, .105, .042)), .03)      # the thigh pad
        return smin(t, ellipsoid(M, (HIP_X - .004, .53, .03), (.05, .062, .04)), .025)   # the knee pad
    d = smin(d, sides(one)(P), .03)
    d = smax(d, -ellipsoid(P, (0, .66, 0), (.011, .19, .2)), .008)
    d = smax(d, P[..., 1] - 1.05, .005)
    return smax(d, .452 - P[..., 1], .005)


def stripe_zone(P):
    """Negative down the outside of the left leg."""
    lateral = P[..., 0] - HIP_X
    return np.maximum(np.maximum(np.abs(P[..., 2]) - .021, .04 - lateral), P[..., 1] - .99)


HELMET_C = np.array([0, .034, -.004])
HELMET_R = np.array([.108, .128, .131])


def helmet(P):
    L = P - HEAD_O
    d = ellipsoid(L, HELMET_C, HELMET_R)
    d = smin(d, sides(lambda M: ellipsoid(M, (.086, -.062, .036), (.03, .05, .052)))(L), .03)   # the jaw's flaps
    d = smax(d, -ellipsoid(L, HELMET_C, HELMET_R - .011), .004)                                  # hollow
    d = smax(d, -roundbox(L, (0, -.032, .135), (.071, .078, .09), .034), .006)                   # the face's opening
    d = smax(d, (-.108 + .12 * np.maximum(L[..., 2], -.03)) - L[..., 1], .006)                   # open below, lower at the nape
    return smax(d, -sides(lambda M: capsule(M, (.09, .0, -.012), (.13, .0, -.012), .011))(L), .003)   # the ear holes


def helmet_stripe(P):
    L = P - HEAD_O
    d = smax(helmet(P) - .0012, np.abs(L[..., 0]) - .0145, .002)
    return smax(d, -(ellipsoid(L, HELMET_C, HELMET_R) + .005), .002)   # the shell's outside only


def strap(P):
    L = P - HEAD_O
    d = ellipsoid(L, (0, -.1, .083), (.032, .019, .022))
    return smin(d, sides(lambda M: capsule(M, (.026, -.098, .078), (.088, -.075, .04), .0055))(L), .006)


def mask_bars():
    """The facemask's bars as centre lines (head-local): three across the face and two up to the brow."""
    def across(y, reach, tuck=0.0):
        a = np.linspace(-1.42, 1.42, 15)
        return np.stack([.101 * np.sin(a), y + tuck * (1 - np.cos(a)), .05 + reach * np.cos(a)], -1)
    bars = [across(-.022, .1), across(-.064, .106, .012), across(-.102, .1, .03)]
    top = across(-.022, .1)
    for i in (5, 9):
        bars.append(np.array([[top[i][0] * .8, .052, .112], [top[i][0] * .92, .016, top[i][2] - .004], top[i],
                              across(-.064, .106, .012)[i]]))
    return [b + HEAD_O for b in bars]


def football_pieces():
    pieces = [
        head_piece(620, low=1.5),
        *FACE,
        dict(name='shirt', f=football_shirt, box=((-.4, .96, -.22), (.4, 1.66, .22)), voxel=.005, tris=1250,
             region=R['jersey'], bind='body'),
        trims('collar', football_shirt, lambda P: ellipsoid(P, (0, 1.6, .02), (.082, .075, .092)) - .016,
              ((-.13, 1.47, -.12), (.13, 1.66, .15)), 280, voxel=.002),
        trims('cuff', football_shirt, cuff_zone('football', .108), ((.22, 1.28, -.11), (.4, 1.45, .11)), 110, R['cuff'], mirror=True),
        dict(name='pants', f=football_pants, box=((-.26, .43, -.2), (.26, 1.08, .2)), voxel=.005, tris=1700,
             region=R['shorts'], bind='body'),
        trims('belt', football_pants, lambda P: 1.014 - P[..., 1], ((-.26, 1.0, -.2), (.26, 1.08, .2)), 220, voxel=.004),
        trims('stripe', football_pants, stripe_zone, ((.1, .43, -.05), (.26, 1.01, .05)), 220, R['stripe'], mirror=True),
        dict(name='sock', f=lambda P: sock(P, .47, guard=False), box=((.01, .08, -.12), (.18, .49, .1)), voxel=.004,
             tris=200, region=R['socks'], bind='body', mirror=True),
        *BOOT,
        arm_piece('football', BULK, .1, 320, R['arms']),
        hand_piece('football', 430, grow=.0012),
        dict(name='strap', f=strap, box=(HEAD_O + (-.1, -.13, .02), HEAD_O + (.1, -.06, .12)), voxel=.0022, tris=110,
             region=R['strap'], bind='neck'),
    ]
    gloss = [dict(name='helmet', f=helmet, box=(HEAD_O + (-.13, -.14, -.15), HEAD_O + (.13, .18, .15)), voxel=.003,
                  tris=1100, region=R['shell'], bind='neck'),
             dict(name='helmetStripe', f=helmet_stripe, box=(HEAD_O + (-.03, -.14, -.15), HEAD_O + (.03, .18, .15)),
                  voxel=.003, tris=160, region=R['shellStripe'], bind='neck', base=helmet)]
    return pieces, gloss


def bare(sport):
    """The body under the kit as (torso and legs, arm of a side): what a vertex is nearest tells which bones move it."""
    bulk = BULK if sport == 'football' else 1.0
    def trunk(P):
        d = smin(torso(P, bulk), sides(lambda M: leg(M, bulk))(P), .03)
        d = smin(d, head(P), .036)
        return smin(d, pads(P), .03) if sport == 'football' else d
    def limb(P, side):
        Q = arm_local(P, side, sport)
        if side < 0: Q = Q * np.array([-1.0, 1.0, 1.0])
        return np.minimum(arm_local_sdf(Q, bulk), hand_local_sdf(Q))
    return trunk, limb
