"""Builds the football and soccer athletes: public/models/athletes/<sport>.glb (rigged, one skeleton, the kit as regions).

    # the shipped models: the pieces meshed in Houdini (assets-src/players/houdini/sports/build_athletes_houdini.py
    # writes export/<sport>_<piece>.obj), rigged and written here. Needs numpy only (pillow for --preview).
    python3 assets-src/players/sports/build_athletes.py --from-houdini assets-src/players/houdini/sports/export
    # without Houdini: the same pieces meshed here (pip install numpy scipy scikit-image fast-simplification)
    python3 assets-src/players/sports/build_athletes.py
    # either way: [football|soccer] one sport, --preview DIR a PNG contact sheet each, --out DIR the GLBs elsewhere

The shapes are athlete_sdf.py's signed distance functions. With --from-houdini a piece's mesh and normals are read from
its OBJ as Houdini made them (read_obj); otherwise each piece is sampled on a voxel grid, meshed (marching cubes),
reduced to its triangle budget and snapped back onto its surface (cloudmesh/mesher.py, the basketball players' own
mesher) with the SDF's gradient as its normals. Either way each piece then gets its region per vertex, a baked ambient
shade (how enclosed the vertex is, from the whole athlete's SDF) and its skin weights (hip_weights says how the seat is
shared between the pelvis and the thighs), the number's two patches are laid on the shirt, and the GLB is written.
Deterministic: the same inputs write the same bytes.

What is in a .glb (y up, +z forward, feet at y = 0, metres):
  * the skeleton the stage poses (src/sports/stage/athlete.js): body > spine > neck, spine > l/rShoulder > l/rElbow >
    l/rHand, body > l/rHip > l/rKnee > l/rAnkle. The shoulders rest turned ARM_A out (the A pose the mesh is modelled in),
    so setting a shoulder's rotation to the pose's own angles puts the arm where the box figure's was.
  * skinned meshes sharing it: "figure" (matte: skin, kit, boots, face), "number" (two patches lying on the shirt, front
    and back, UV 0..1 each, for the number's texture), and per sport: football "gloss" (helmet shell, stripe, facemask),
    soccer "hairBuzz", "hairCrop", "hairQuiff", "hairCurls" (one is shown) and "gloves" (the keeper's).
  * vertex attributes POSITION, NORMAL, JOINTS_0, WEIGHTS_0, _REGION (index into extras.regions: the game colours each
    region per team and player) and _AO (0..1, the baked shade).
  * scene extras: regions, triangle counts, height, the generator's name.
"""
import json, math, os, struct, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import athlete_sdf as A  # noqa: E402
from cloudmesh import mesher  # noqa: E402
from cloudmesh.prims import gradient, smooth  # noqa: E402

REPO = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(REPO, 'public', 'models', 'athletes')
BONES = ['body', 'spine', 'neck', 'lShoulder', 'lElbow', 'lHand', 'rShoulder', 'rElbow', 'rHand',
         'lHip', 'lKnee', 'lAnkle', 'rHip', 'rKnee', 'rAnkle']
PARENT = {'spine': 'body', 'neck': 'spine', 'lShoulder': 'spine', 'rShoulder': 'spine', 'lElbow': 'lShoulder',
          'rElbow': 'rShoulder', 'lHand': 'lElbow', 'rHand': 'rElbow', 'lHip': 'body', 'rHip': 'body', 'lKnee': 'lHip',
          'rKnee': 'rHip', 'lAnkle': 'lKnee', 'rAnkle': 'rKnee'}
B = {n: i for i, n in enumerate(BONES)}


def joints(sport):
    """Each bone's world position and rotation (3x3) at rest."""
    I = np.eye(3); out = {'body': (np.array([0, A.HIP_Y, 0.0]), I), 'spine': (np.array([0, A.SPINE_Y, 0.0]), I),
                          'neck': (np.array([0, A.NECK_Y, 0.0]), I)}
    for s, side in (('l', 1), ('r', -1)):
        o, M = A.arm_frame(side, sport)
        out[s + 'Shoulder'] = (o, M)
        out[s + 'Elbow'] = (o + M @ np.array([0, -A.UPPER_ARM, 0]), M)
        out[s + 'Hand'] = (o + M @ np.array([0, -A.UPPER_ARM - A.GRIP, 0]), M)
        out[s + 'Hip'] = (np.array([side * A.HIP_X, A.HIP_Y, 0.0]), I)
        out[s + 'Knee'] = (np.array([side * A.HIP_X, A.KNEE_Y, 0.0]), I)
        out[s + 'Ankle'] = (np.array([side * A.HIP_X, A.ANKLE_Y, 0.0]), I)
    return out


def mirror(V, F, N):
    M = np.array([-1.0, 1.0, 1.0])
    return V * M, F[:, ::-1], N * M


SAME_NORMAL = .9995   # cosine: corners of one point whose normals agree this well are one vertex


def read_obj(path):
    """A Houdini OBJ of triangles with vertex normals as (V, F, N). A point that carries two normals (a cusp: a hem, a rim)
    becomes two vertices at one place, so the crease stays sharp and both follow the same bones."""
    points, normals, corners = [], [], []
    for line in open(path):
        tag, _, rest = line.partition(' ')
        if tag == 'v': points.append([float(v) for v in rest.split()[:3]])
        elif tag == 'vn': normals.append([float(v) for v in rest.split()[:3]])
        elif tag == 'f':
            face = [tuple(int(i) - 1 for i in corner.split('/')[::2]) for corner in rest.split()]
            if len(face) != 3 or any(len(c) != 2 for c in face): raise ValueError(f'{path}: not triangles with normals: {line!r}')
            corners.append(face)
    if not corners: raise ValueError(f'{path}: no faces')
    points, normals = np.array(points), np.array(normals)
    seen, V, N, F = {}, [], [], []      # point -> [(normal, vertex)]: Houdini writes a normal per corner, most of them equal
    for face in corners:
        tri = []
        for point, normal in face:
            n = normals[normal]
            vertex = next((v for m, v in seen.setdefault(point, []) if m @ n > SAME_NORMAL), None)
            if vertex is None:
                vertex = len(V); V.append(points[point]); N.append(n); seen[point].append((n, vertex))
            tri.append(vertex)
        F.append(tri)
    V, N, F = np.array(V), np.array(N), np.array(F)
    if not (np.isfinite(V).all() and np.isfinite(N).all()): raise ValueError(f'{path}: a vertex is not a number')
    N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    facing = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    if np.einsum('ij,ij->', facing, N[F].sum(1)) < 0: F = F[:, ::-1]      # counter-clockwise seen from outside
    return V, F, N


def mesh_piece(p, houdini=None):
    """A piece's mesh: from its Houdini OBJ (`houdini` = (folder, sport)), or meshed here."""
    if houdini:
        V, F, N = read_obj(os.path.join(houdini[0], f"{houdini[1]}_{p['name']}.obj"))
    else:
        lo, hi = np.asarray(p['box'][0], float), np.asarray(p['box'][1], float)
        V, F, N = mesher.mesh(p['f'], lo, hi, p['voxel'], p['tris'])
    reg = p['region'](V) if callable(p['region']) else np.full(len(V), p['region'])
    out = [dict(V=V, F=F, N=N, region=np.asarray(reg, int), bind=p['bind'])]
    if p.get('mirror'):
        V2, F2, N2 = mirror(V, F, N)
        bind = p['bind'] if p['bind'] == 'body' else 'r' + p['bind'][1:]
        out.append(dict(V=V2, F=F2, N=N2, region=out[0]['region'].copy(), bind=bind))
    return out


def tube(path, radius, sides=6):
    """A closed tube along a polyline: rings of `sides` vertices, capped by a fan at each end."""
    path = np.asarray(path, float); n = len(path)
    T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    ref = np.array([0.0, 1.0, 0.0])
    V, N, F = [], [], []
    for i in range(n):
        u = np.cross(T[i], ref)
        if np.linalg.norm(u) < 1e-4: u = np.cross(T[i], [1.0, 0, 0])
        u /= np.linalg.norm(u); v = np.cross(T[i], u)
        for k in range(sides):
            a = 2 * math.pi * k / sides; d = math.cos(a) * u + math.sin(a) * v
            V.append(path[i] + radius * d); N.append(d)
    for i in range(n - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            F += [[a, b, a + sides], [b, b + sides, a + sides]]
    for end, sign in ((0, -1), (n - 1, 1)):
        c = len(V); V.append(path[end] + sign * T[end] * radius * .6); N.append(sign * T[end])
        for k in range(sides):
            a, b = end * sides + k, end * sides + (k + 1) % sides
            F.append([c, b, a] if sign < 0 else [c, a, b])
    V, F, N = np.array(V), np.array(F), np.array(N)
    if mesher.signed_volume(V, F) < 0: F = F[:, ::-1]
    return V, F, N


# The hips. A thigh takes a vertex over between two heights: a short way in front (the groin's crease), a long way
# behind, so the seat is stretched from the pelvis to the thigh, not carried off whole by it. Above the fork the
# midline is the pelvis's and each thigh's hold fades towards it over CLEFT; were the two thighs to share the midline
# (as they do below the fork, an INSEAM apart, where the legs are two surfaces), a stride would shear the seat in two.
GROIN = (.86, .985)    # y: all thigh below, none above, in front
SEAT = (.76, 1.0)      # the same behind
HIP_FRONT = .05        # z: front to back over twice this
FORK = (.76, .87)      # y: where the two legs become one pelvis
INSEAM = .01           # x: half the width the legs are told apart over, below the fork
CLEFT = .1             # x: how far from the midline a thigh's hold is whole, above the fork


def number_patches(shirt, spec):
    """Two patches on the shirt's surface, chest and back, a little proud of it: the number's texture goes on them."""
    w, y0, y1, nx, ny = spec['w'], spec['y0'], spec['y1'], 9, 7
    V, UV, F = [], [], []
    for face in (1, -1):
        xs = np.linspace(-w / 2, w / 2, nx); ys = np.linspace(y0, y1, ny)
        X, Y = np.meshgrid(xs, ys)
        P = np.stack([X.ravel(), Y.ravel(), np.full(X.size, face * .3)], -1)
        for _ in range(60):   # march in along z to the shirt
            P[:, 2] -= face * np.maximum(shirt(P), 0) * .8
        P[:, 2] += face * .004
        base = len(V) and sum(len(v) for v in V)
        V.append(P)
        u = .5 + face * X.ravel() / w
        UV.append(np.stack([u, (Y.ravel() - y0) / (y1 - y0)], -1))
        for j in range(ny - 1):
            for i in range(nx - 1):
                a = base + j * nx + i; b, c, d = a + 1, a + nx, a + nx + 1
                F += [[a, b, d], [a, d, c]] if face > 0 else [[a, d, b], [a, c, d]]
    V = np.concatenate(V)
    return V, np.array(F), gradient(shirt, V), np.concatenate(UV)


def hip_weights(x, y, z):
    """How much of a vertex each thigh moves, as (left, right); what is left of 1 is the pelvis's (the body bone)."""
    back = 1 - smooth(-HIP_FRONT, HIP_FRONT, z)
    legs = 1 - smooth(GROIN[0] + (SEAT[0] - GROIN[0]) * back, GROIN[1] + (SEAT[1] - GROIN[1]) * back, y)
    fork = smooth(*FORK, y)   # 0 where the legs are two, 1 where they are one pelvis
    lo, hi = -INSEAM * (1 - fork), INSEAM + (CLEFT - INSEAM) * fork
    return legs * smooth(lo, hi, x), legs * smooth(lo, hi, -x)


def skin_weights(V, bind, sport, trunk, limb):
    """15 weights per vertex. A rigid piece follows its bone; the rest blend by where the vertex is."""
    W = np.zeros((len(V), len(BONES)))
    if bind != 'body':
        W[:, B[bind]] = 1
        return W
    x, y, z = V[:, 0], V[:, 1], V[:, 2]
    dt = trunk(V)
    arm = np.zeros((2, len(V)))
    for k, (s, side) in enumerate((('l', 1), ('r', -1))):
        a = smooth(-.012, .03, dt - limb(V, side))
        Q = A.arm_local(V, side, sport)
        a = a * smooth(-.07, .03, -Q[:, 1])
        fore = smooth(A.UPPER_ARM - .05, A.UPPER_ARM + .05, -Q[:, 1])
        W[:, B[s + 'Shoulder']] = a * (1 - fore); W[:, B[s + 'Elbow']] = a * fore
        arm[k] = a
    rest = 1 - np.clip(arm.sum(0), 0, 1)
    shin = 1 - smooth(A.KNEE_Y - .05, A.KNEE_Y + .05, y)
    foot = 1 - smooth(.09, .15, y)
    thighs = hip_weights(x, y, z)
    for s, leg in zip('lr', thighs):
        W[:, B[s + 'Hip']] = rest * leg * (1 - shin)
        W[:, B[s + 'Knee']] = rest * leg * shin * (1 - foot)
        W[:, B[s + 'Ankle']] = rest * leg * shin * foot
    up = rest * (1 - thighs[0] - thighs[1])
    spine = smooth(.97, 1.13, y)
    neck = smooth(1.5, 1.6, y) * (1 - smooth(.07, .11, np.hypot(x, z + .01)) * (1 - smooth(1.58, 1.62, y)))
    neck = np.maximum(neck, smooth(.048, .072, z) * smooth(1.545, 1.57, y))   # the jaw and chin are the head's, whole
    W[:, B['body']] = up * (1 - spine)
    W[:, B['spine']] = up * spine * (1 - neck)
    W[:, B['neck']] = up * spine * neck
    return W / W.sum(1, keepdims=True)


def shade(V, N, union):
    """How open a vertex is, 0..1: the SDF a few steps out along the normal against how far out the step is."""
    occ = 0
    steps = (.012, .03, .06, .11)
    for h in steps:
        occ = occ + np.clip(h - union(V + N * h), 0, h) / h
    return np.clip(1 - .85 * occ / len(steps), .25, 1)


def build(sport, houdini_dir=None):
    pieces, extra = (A.soccer_pieces if sport == 'soccer' else A.football_pieces)()
    trunk, limb = A.bare(sport)
    shirt = A.soccer_shirt if sport == 'soccer' else A.football_shirt
    houdini = (houdini_dir, sport) if houdini_dir else None

    def side_fs(ps):
        fs = []
        for p in ps:
            fs.append(p['f'])
            if p.get('mirror'): fs.append(lambda P, f=p['f']: f(P * np.array([-1.0, 1.0, 1.0])))
        return fs
    body_fs = side_fs(pieces) + ([e['f'] for e in extra if e['name'] == 'helmet'])
    def union(P):
        d = body_fs[0](P)
        for f in body_fs[1:]: d = np.minimum(d, f(P))
        return d

    def finish(parts):
        """Merges pieces into one mesh's arrays."""
        V = np.concatenate([p['V'] for p in parts]); N = np.concatenate([p['N'] for p in parts])
        off = np.cumsum([0] + [len(p['V']) for p in parts[:-1]])
        F = np.concatenate([p['F'] + o for p, o in zip(parts, off)])
        reg = np.concatenate([p['region'] for p in parts])
        W = np.concatenate([skin_weights(p['V'], p['bind'], sport, trunk, limb) for p in parts])
        return dict(V=V, N=N, F=F, region=reg, W=W, ao=shade(V, N, union))

    meshes = {}
    body = []
    for p in pieces:
        body += mesh_piece(p, houdini)
        print(f'  {sport} {p["name"]}: {sum(len(m["F"]) for m in body[-(2 if p.get("mirror") else 1):])} triangles', flush=True)
    meshes['figure'] = finish(body)
    if sport == 'football':
        gloss = mesh_piece(extra[0], houdini) + mesh_piece(extra[1], houdini)
        if houdini:   # the facemask's bars, swept in Houdini
            gloss += mesh_piece(dict(name='mask', region=A.R['mask'], bind='neck'), houdini)
        for path in ([] if houdini else A.mask_bars()):
            V, F, N = tube(path, .0052)
            gloss.append(dict(V=V, F=F, N=N, region=np.full(len(V), A.R['mask']), bind='neck'))
        meshes['gloss'] = finish(gloss)
    else:
        for e in extra:
            meshes[e['name']] = finish(mesh_piece(e, houdini))
    spec = dict(w=.28, y0=1.16, y1=1.37) if sport == 'football' else dict(w=.24, y0=1.18, y1=1.36)
    V, F, N, UV = number_patches(shirt, spec)
    meshes['number'] = dict(V=V, N=N, F=F, region=np.full(len(V), A.R['jersey']), ao=np.ones(len(V)), UV=UV,
                            W=skin_weights(V, 'body', sport, trunk, limb))
    return meshes


# ---- glTF ---------------------------------------------------------------------------------------------------------

def quat(M):
    """A rotation about z only (all this rig needs) as a glTF quaternion."""
    a = math.atan2(M[1, 0], M[0, 0])
    return [0.0, 0.0, math.sin(a / 2), math.cos(a / 2)]


def write_glb(path, sport, meshes, mesher_name='cloudmesh'):
    J = joints(sport)
    blob = bytearray(); views = []; accessors = []

    def acc(arr, ctype, kind, target=None, minmax=False, normalized=False):
        arr = np.ascontiguousarray(arr)
        while len(blob) % 4: blob.append(0)
        view = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': arr.nbytes}
        if target: view['target'] = target
        views.append(view); blob.extend(arr.tobytes())
        a = {'bufferView': len(views) - 1, 'componentType': ctype, 'count': len(arr), 'type': kind}
        if normalized: a['normalized'] = True
        if minmax: a['min'] = arr.min(0).tolist(); a['max'] = arr.max(0).tolist()
        accessors.append(a)
        return len(accessors) - 1

    nodes = [{'name': 'athlete', 'children': [1]}]
    for name in BONES:
        pos, M = J[name]
        if name in PARENT:
            ppos, pM = J[PARENT[name]]
            local, lrot = pM.T @ (pos - ppos), pM.T @ M
        else:
            local, lrot = pos, M
        node = {'name': name, 'translation': [round(float(v), 6) for v in local]}
        if not np.allclose(lrot, np.eye(3)): node['rotation'] = [round(v, 7) for v in quat(lrot)]
        nodes.append(node)
    for name, parent in PARENT.items():
        nodes[1 + B[parent]].setdefault('children', []).append(1 + B[name])
    ibm = []
    for name in BONES:
        pos, M = J[name]
        world = np.eye(4); world[:3, :3] = M; world[:3, 3] = pos
        ibm.append(np.linalg.inv(world).T.astype(np.float32))   # column-major
    skin = {'joints': [1 + i for i in range(len(BONES))], 'skeleton': 1,
            'inverseBindMatrices': acc(np.array(ibm).reshape(-1, 16), 5126, 'MAT4')}
    gl_meshes = []; counts = {}
    for name, m in meshes.items():
        order = np.argsort(-m['W'], axis=1)[:, :4]
        w = np.take_along_axis(m['W'], order, 1); w[w < .02] = 0; w /= w.sum(1, keepdims=True)
        order = np.where(w > 0, order, 0)
        N = m['N'] / np.maximum(np.linalg.norm(m['N'], axis=1, keepdims=True), 1e-9)
        attrs = {'POSITION': acc(m['V'].astype(np.float32), 5126, 'VEC3', 34962, minmax=True),
                 'NORMAL': acc(N.astype(np.float32), 5126, 'VEC3', 34962),
                 'JOINTS_0': acc(order.astype(np.uint8), 5121, 'VEC4', 34962),
                 'WEIGHTS_0': acc(w.astype(np.float32), 5126, 'VEC4', 34962),
                 '_REGION': acc(m['region'].astype(np.float32), 5126, 'SCALAR', 34962),
                 '_AO': acc(m['ao'].astype(np.float32), 5126, 'SCALAR', 34962)}
        if 'UV' in m: attrs['TEXCOORD_0'] = acc(m['UV'].astype(np.float32), 5126, 'VEC2', 34962)
        idx = acc(m['F'].astype(np.uint16).reshape(-1), 5123, 'SCALAR', 34963)
        gl_meshes.append({'name': name, 'primitives': [{'attributes': attrs, 'indices': idx, 'material': 0}]})
        nodes.append({'name': name, 'mesh': len(gl_meshes) - 1, 'skin': 0})
        nodes[0]['children'].append(len(nodes) - 1)
        counts[name] = int(len(m['F']))
    gltf = {'asset': {'version': '2.0', 'generator': f'kangs build_athletes.py ({mesher_name} meshes)'}, 'scene': 0,
            'scenes': [{'nodes': [0], 'extras': {'sport': sport, 'regions': list(A.REGIONS), 'triangles': counts,
                                                 'height': A.HEIGHT, 'armRest': round(A.ARM_A, 6)}}],
            'nodes': nodes, 'meshes': gl_meshes, 'skins': [skin],
            'materials': [{'name': 'athlete', 'pbrMetallicRoughness': {'baseColorFactor': [.8, .8, .8, 1], 'metallicFactor': 0, 'roughnessFactor': .8}}],
            'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(gltf, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    while len(blob) % 4: blob.append(0)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js \
        + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(out)
    return counts, len(out)


# ---- looking at it ------------------------------------------------------------------------------------------------

HAIR_SHOWN = 'hairQuiff'
PREVIEW = {'skin': '#b97c52', 'jersey': '#4b2a8c', 'shorts': '#f6f2ff', 'socks': '#4b2a8c', 'boots': '#15151a',
           'trim': '#f5b82e', 'hair': '#17120f', 'eyeWhite': '#f2efe9', 'eyeDark': '#1b1412', 'lips': '#99573f',
           'hands': '#b97c52', 'shell': '#4b2a8c', 'shellStripe': '#f5b82e', 'mask': '#d7dae0', 'sole': '#e8e8e8',
           'arms': '#b97c52', 'stripe': '#4b2a8c', 'strap': '#f2f2f2', 'cuff': '#f5b82e'}


def preview(sport, meshes, out):
    from cloudmesh import render
    from PIL import Image
    pal = dict(PREVIEW)
    if sport == 'football': pal.update(shorts='#dfa32a', hands='#f2f2f2')
    rgb = np.array([[int(pal[r][i:i + 2], 16) / 255 for i in (1, 3, 5)] for r in A.REGIONS])
    use = ['figure', 'gloss'] if sport == 'football' else ['figure', HAIR_SHOWN]
    V = np.concatenate([meshes[n]['V'] for n in use]); N = np.concatenate([meshes[n]['N'] for n in use])
    off = np.cumsum([0] + [len(meshes[n]['V']) for n in use[:-1]])
    F = np.concatenate([meshes[n]['F'] + o for n, o in zip(use, off)])
    reg = np.concatenate([meshes[n]['region'] for n in use]); ao = np.concatenate([meshes[n]['ao'] for n in use])
    col = rgb[reg[F[:, 0]]] * ao[F].mean(1)[:, None]
    views = {'front': [(0, 0, 1)], 'side': [(1, 0, 0)], 'back': [(0, 0, -1)], 'quarter': [(.6, .25, .75)]}
    tiles = [render.raster(V, F, N, render.look(v), size=560, colors=col, wire=False) for v in views.values()]
    head = V[:, 1] > 1.44
    keep = head[F].all(1)
    lo = np.array([-.3, 1.44]); hi = np.array([.3, 1.9])
    for v in ('front', 'quarter', 'side'):
        cam = render.look(views[v])
        tiles.append(render.raster(V, F[keep], N, cam, size=560, colors=col[keep], wire=False, bounds=(lo, hi)))
    sheet = np.concatenate([np.concatenate(tiles[:4], 1), np.concatenate(tiles[4:] + [np.ones_like(tiles[0])], 1)], 0)
    os.makedirs(out, exist_ok=True)
    Image.fromarray((np.clip(sheet, 0, 1) * 255).astype(np.uint8)).save(os.path.join(out, f'{sport}.png'))


if __name__ == '__main__':
    flag = lambda name: sys.argv[sys.argv.index(name) + 1] if name in sys.argv else None
    out, houdini_dir, glb_dir = flag('--preview'), flag('--from-houdini'), flag('--out') or OUT
    args = [a for a in sys.argv[1:] if not a.startswith('--') and a not in (out, houdini_dir, flag('--out'))]
    for sport in args or ['football', 'soccer']:
        meshes = build(sport, houdini_dir)
        counts, size = write_glb(os.path.join(glb_dir, f'{sport}.glb'), sport, meshes, 'Houdini' if houdini_dir else 'cloudmesh')
        print(sport, counts, f'{size / 1024:.0f} KB', flush=True)
        if out: preview(sport, meshes, out)
