"""Two short hair styles meshed in the cloud like the afro: a high-top fade and short twists (Task 3 of the players-look
plan). Head-local metres (origin midway between the ear canals, +y up, +z forward, axes = body axes), as afro.py.

Both are a thin layer over the scalp (the head block without the ears), FIT metres thick, cut along the same hairline as
the Houdini short styles (sdf_hi.HAIRLINES['hair_buzz']: the forehead, the temples, over the ears and the nape) with the
same cuts round the ears, so the hairline matches the other styles. The solid is the whole skull above that hairline
grown by the layer; its cut through the skull is buried and dropped (cloudmesh.part_mesh, and build_players again).
  fade     the high top: the layer thickens above the temple line to about TOP_T on the crown, flattened on top, with
           steep sides (a short wall over the faded sides); below the temple line it stays FIT thick and the hair shader
           fades it into the skin (materials.js hairMaterial, fade)
  twists   short twists: TWISTS round cones rooted in the layer, about 12-15 mm across and 25-35 mm long, leaning out and
           back from the crown, seeded per variant so the layout is fixed from build to build
"""
import functools, zlib
import numpy as np

from .prims import capsule, smin, smax, smooth
from .afro import head_sdf, _head

FIT = .003            # the layer over the scalp (m): 2-4 mm off the skull
TOP_T = .024          # the high top's thickness on the crown (m)
WALL = .08            # the high top's walls rise from the head's outline at this head-local height (m)
WALL_Z = -.01         # ... narrowing toward this depth (m)
TAPER = .05           # ... by this fraction at the top
FLAT = .156           # the high top's flat top (m, head-local; the crown of the scalp is at about .134)
INNER = .005          # the solid's inner wall under the scalp (m): buried, dropped
TWISTS = 46
WHORL = np.array([.12, .88, -.46]) / np.linalg.norm([.12, .88, -.46])   # the crown whorl (detail.WHORL)
SEED = 'kangs-twists'
# the Houdini buzz's hairline (sdf_hi.HAIRLINES): head-local height (mm) at 0, 22.5, ... 180 degrees from the front
KEYS = (90.0, 88.0, 80.0, 52.0, 6.0, 0.0, -16.0, -32.0, -38.0)
STYLES = ('hair_fade', 'hair_twists')


def hairline(L, keys=KEYS):
    """> 0 below the hairline (outside the hair): sdf_hi.PlayerSDF.hairline, a Catmull-Rom spline of height over the angle
    round the head from the front."""
    k = np.asarray(keys); n = len(k)
    t = np.clip(np.degrees(np.arctan2(np.abs(L[..., 0]), L[..., 2] - .005)) / 180.0, 0, 1) * (n - 1)
    i = np.minimum(np.floor(t).astype(int), n - 2); u = t - i
    p0 = k[np.where(i == 0, 1, i - 1)]; p1 = k[i]; p2 = k[i + 1]; p3 = k[np.where(i + 2 > n - 1, n - 2, i + 2)]
    h = .5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3)
    return h * .001 - L[..., 1]


def _ell(Q, r):
    q = Q / r; k0 = np.linalg.norm(q, axis=-1); k1 = np.linalg.norm(q / r, axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def earcuts(variant, d, L, t=.003):
    """The ear cuts of the short styles (sdf_hi.PlayerSDF.earcuts)."""
    HW = _head(variant)[2]
    for sd in (-1.0, 1.0):
        d = smax(d, -_ell(L - [sd * (HW + .004), 0, -.015], np.array([.026, .042, .03])), t)
    return d


def _scalp(variant, L):
    return head_sdf(variant, L + _head(variant)[1])


def _shell(d, head):
    """Only the layer: the inside of the skull deeper than INNER is not hair (its wall is buried and dropped)."""
    return smax(d, -(head + INNER), .001)


def fade_local_sdf(variant, L, head=None):
    head = _scalp(variant, L) if head is None else head
    # the top: the head's outline at the temple line carried straight up (narrowing a little), flat on top with rounded
    # edges, so the high top rises from the sides of the head instead of overhanging them
    y = L[..., 1]; up = np.maximum(y - WALL, 0)
    s = 1 + TAPER * up / (FLAT - WALL)
    Q = np.stack([L[..., 0] * s, np.minimum(y, WALL), WALL_Z + (L[..., 2] - WALL_Z) * s], -1)
    top = smax(_scalp(variant, Q) / s - FIT, y - FLAT, .014)
    top = smax(top, WALL - .012 - y, .01)
    d = smin(head - FIT, top, .006)
    d = smax(d, hairline(L), .003)
    return _shell(earcuts(variant, d, L), head)


@functools.lru_cache(maxsize=None)
def twist_layout(variant):
    """Twist roots (head-local, on the scalp), tips and radii at root and tip."""
    seed = zlib.crc32((SEED + variant).encode())
    rng = np.random.default_rng(seed)
    n = 200; i = np.arange(n) + .5
    phi = np.arccos(1 - 2 * i / n); th = np.pi * (1 + 5 ** .5) * i
    u = np.stack([np.sin(phi) * np.cos(th), np.cos(phi), np.sin(phi) * np.sin(th)], -1)
    u = u + rng.normal(scale=.05, size=u.shape); u /= np.linalg.norm(u, axis=1, keepdims=True)
    c = np.array([0, .03, -.012])            # the skull's centre (detail.HAIR_C)
    # the scalp point along each direction: march out from the centre to the surface
    t = np.linspace(0, .2, 401)[:, None, None]
    ray = c + u[None] * t
    inside = _scalp(variant, ray.reshape(-1, 3)).reshape(len(t), len(u)) < 0
    root = c + u * t[np.maximum(len(t) - 1 - np.argmax(inside[::-1], 0), 0), 0]
    keep = hairline(root) < -.014                                    # well inside the hairline
    u, root = u[keep], root[keep]
    order = rng.permutation(len(u))[:TWISTS]
    u, root = u[order], root[order]
    # each twist leans away from the crown whorl (the way the hair grows), raised 18-36 degrees off the scalp
    t = u * (u @ WHORL)[:, None] - WHORL
    tn = np.linalg.norm(t, axis=1, keepdims=True)
    t = np.where(tn > .15, t / np.maximum(tn, 1e-9), 0)
    e = np.radians(rng.uniform(18, 36, len(u)))[:, None]
    e = np.where(tn > .15, e, np.pi / 2)
    lean = np.cos(e) * t + np.sin(e) * u
    lean /= np.linalg.norm(lean, axis=1, keepdims=True)
    length = rng.uniform(.024, .032, len(u))
    r0 = rng.uniform(.0065, .0078, len(u)); r1 = r0 * rng.uniform(.74, .84, len(u))
    root = root - u * .001
    tip = root + lean * length[:, None]
    return root, tip, r0, r1


def twists_local_sdf(variant, L, head=None):
    head = _scalp(variant, L) if head is None else head
    d = smax(head - FIT, hairline(L), .003)
    d = earcuts(variant, d, L)
    for a, b, ra, rb in zip(*twist_layout(variant)):
        d = smin(d, capsule(L, a, b, ra, rb), .004)
    return _shell(d, head)


LOCAL = {'hair_fade': fade_local_sdf, 'hair_twists': twists_local_sdf}


def local_sdf(variant, name, L):
    return LOCAL[name](variant, np.asarray(L, float))


def hair_sdf(variant, name, P):
    """Body-space points."""
    P = np.asarray(P, float)
    return local_sdf(variant, name, P - _head(variant)[1])


def bounds(variant, name):
    O = _head(variant)[1]
    return O + np.array([-.13, -.075, -.14]), O + np.array([.13, .2, .15])
