# Football and soccer athletes, meshed in Houdini (Apprentice is fine): one Geometry node per piece of
# assets-src/players/sports/athlete_sdf.py, each a small network you can look at and adjust. Run with hython 22:
#   hython assets-src/players/houdini/sports/build_athletes_houdini.py [football|soccer] [--obj DIR] [--save FILE.hipnc]
#          [--only collar,belt]      (just those pieces, to try a setting; the scene is not saved)
# With no flags it builds both sports, writes export/<sport>_<piece>.obj next to this file and saves kangs_athletes.hipnc
# (Apprentice writes OBJ and .hipnc, not glTF). Then
#   python3 assets-src/players/sports/build_athletes.py --from-houdini assets-src/players/houdini/sports/export
# reads those OBJs, adds the skeleton, skin weights, regions and baked shade and writes public/models/athletes/*.glb.
#
# A piece's network (kangs_<sport>_<piece>; its "Kangs athlete" tab holds the numbers):
#   sdf            Python SOP: the piece's signed distance function (the numpy function itself) sampled into a volume
#                  "surface" at Voxel scale x the piece's voxel; a trim also gets "base", the garment it lies on
#   iso            Convert Volume: the zero set as polygons
#   level_set      VDB from Polygons: a true narrow-band distance field (the functions blend, so are not exact distances)
#   smooth         VDB Smooth SDF (gaussian, Smooth iterations): takes the voxel stair-steps and blend creases off cloth
#   surface        Convert VDB: the smoothed zero set as polygons
#   depth, visible trims only: a trim is a slab of its garment grown a little, and only its skin outside the garment is
#                  seen. Clip cuts the slab along the garment's own level set, Hide depth inside it, so the whole
#                  triangle budget goes to what shows and the trim ends in one clean border under the cloth
#   islands        Clean: drops specks of a few polygons that a thin piece sheds
#   area, remesh   Remesh to even triangles, Remesh ratio x the budget, so the reduction starts from a regular mesh
#   reduce         PolyReduce to Triangles, holding on to open borders (the edges of the trims)
#   snap           the reduced points back onto the smoothed level set (reduction leaves them a little off it)
#   proud          trims only: Peak, lifted a little so a coarse strip does not dip under the garment's own triangles
#   normals        Normal by vertex with a Cusp angle: the cut edges of cuffs, collar, belt and stripes, the helmet's rim
#                  and the boot's sole stay crisp (cloth and skin are set to 180: no cusps, their hems are rounded)
#   sdf_normals    a corner that is not on a cusp (its normal within Crease tolerance of the point's own) takes the level
#                  set's gradient, smoother than a low-poly mesh's own normals; a corner on a cusp keeps the cusped one
#   OUT, export_obj
# The football facemask is its own node (kangs_football_mask): the bars' centre lines as curves, Sweep to round tubes.
import os, sys

import hou
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else hou.getenv('KANGS_ATHLETES', '')
SPORTS_DIR = os.path.normpath(os.path.join(HERE, '..', '..', 'sports'))
HIP_SPORTS_DIR = '$HIP/../../sports'   # what the saved scene holds, so it opens from any checkout
EXPORT_DIR = os.path.join(HERE, 'export')
HIP_FILE = os.path.join(HERE, 'kangs_athletes.hipnc')
if SPORTS_DIR not in sys.path: sys.path.insert(0, SPORTS_DIR)
import athlete_sdf as A  # noqa: E402

# Per piece: voxel scale, smoothing passes, how far a trim stands proud (m), cusp angle, how deep inside what buries it a
# piece is cut (m), remeshed triangles per triangle of budget. Anything not named is CLOTH; '<sport> <piece>' is for
# that sport's only.
CLOTH = dict(voxel_scale=.7, smooth=2, proud=0.0, cusp=180.0, hide_depth=.012, remesh_ratio=4.0)   # soft, rounded hems
FINE = dict(CLOTH, voxel_scale=.8, smooth=0)      # faces, hands, hair: all detail, and no cusps
TRIM = dict(CLOTH, voxel_scale=.75, smooth=0, proud=.0008, hide_depth=.002, cusp=50.0)   # cut edges: crisp
TINY = dict(FINE, voxel_scale=.5, remesh_ratio=8.0)                # eyes and brows: a few millimetres across
SETTINGS = {
    'head': dict(FINE, smooth=1), 'shorts': dict(CLOTH, remesh_ratio=8.0), 'eyes': TINY, 'irises': TINY, 'brows': dict(TINY, hide_depth=.0015, proud=.0007), 'hand': FINE, 'gloves': FINE,
    'lips': dict(TRIM, cusp=180.0, proud=.0003),
    'hairBuzz': FINE, 'hairCrop': dict(FINE, smooth=1), 'hairQuiff': FINE, 'hairCurls': FINE,
    'collar': dict(TRIM, proud=.0015), 'cuff': TRIM, 'belt': dict(TRIM, proud=.0014), 'stripe': dict(TRIM, proud=.0014), 'sole': dict(TRIM, proud=.0004), 'sockBand': TRIM,
    'helmetStripe': dict(TRIM, voxel_scale=.5, proud=.0012, hide_depth=.004, remesh_ratio=8.0),
    'football brows': dict(TINY, hide_depth=.0015, proud=.0002),     # under the helmet's brow: kept thin
    'helmet': dict(CLOTH, voxel_scale=.6, smooth=1, cusp=40.0),
    'boot': dict(CLOTH, smooth=1, cusp=50.0), 'strap': dict(CLOTH, smooth=1),
}
ISLAND_POLYGONS = 24
CREASE_TOLERANCE = 6.0
MASK_RADIUS, MASK_COLUMNS = .0052, 6

SDF_SOP = r'''
import sys, hou, numpy as np
node = hou.pwd(); geo = node.geometry(); top = node.parent()
sports_dir = top.evalParm('sports_dir')
if sports_dir not in sys.path: sys.path.insert(0, sports_dir)
import athlete_sdf as A
pieces, extra = (A.soccer_pieces if top.evalParm('sport') == 'soccer' else A.football_pieces)()
piece = next(p for p in pieces + extra if p['name'] == top.evalParm('piece'))
voxel = piece['voxel'] * top.evalParm('voxel_scale')
PAD = 2                                                              # voxels of outside around the box: it comes out closed
lo = np.asarray(piece['box'][0], float) - PAD * voxel
hi = np.asarray(piece['box'][1], float) + PAD * voxel
n = np.maximum(np.ceil((hi - lo) / voxel).astype(int), 2)
axes = [lo[i] + (np.arange(n[i]) + .5) * voxel for i in range(3)]
Z, Y, X = np.meshgrid(axes[2], axes[1], axes[0], indexing='ij')     # Houdini stores voxels x fastest, then y, then z
P = np.stack([X.ravel(), Y.ravel(), Z.ravel()], -1)
box = hou.BoundingBox(*lo, *(lo + n * voxel))
name = geo.addAttrib(hou.attribType.Prim, 'name', '')
edge = np.ones(tuple(n[::-1]), bool); edge[PAD:-PAD, PAD:-PAD, PAD:-PAD] = False
with np.errstate(all='ignore'):                                      # Accelerate's matmul raises spurious FP flags
    for label in ('surface', 'base'):
        f = piece['f'] if label == 'surface' else piece.get('base')
        if f is None: continue
        d = np.concatenate([f(P[i:i + 400000]) for i in range(0, len(P), 400000)])
        if label == 'surface': d = np.where(edge.ravel(), np.maximum(d, voxel), d)
        vol = geo.createVolume(int(n[0]), int(n[1]), int(n[2]), box)
        vol.setAllVoxelsFromString(d.astype(np.float32).tobytes())
        vol.setAttribValue(name, label)
'''

DEPTH_VEX = 'f@depth = volumesample(1, "base", @P);   // how far outside the garment this point of its trim is'

AREA_VEX = r'''
float total = 0;
for (int i = 0; i < nprimitives(0); i++) total += primintrinsic(0, "measuredarea", i);
f@area = total;
'''

SNAP_VEX = r'''
float band = volumevoxeldiameter(1, 0) * 1.5;
for (int i = 0; i < 3; i++) {
    float d = volumesample(1, 0, @P);
    vector g = volumegradient(1, 0, @P);
    if (abs(d) > band || length2(g) < 1e-8) break;
    @P -= normalize(g) * d;
}
'''

SDF_NORMAL_VEX = r'''
// no cusp at this corner (its normal is the point's own): take the level set's gradient, by central differences a
// voxel and a bit wide so it does not step from voxel to voxel
vector smooth_normal = point(2, "N", @ptnum);
if (dot(normalize(@N), normalize(smooth_normal)) > cos(radians(ch("../crease_tolerance")))) {
    float h = volumevoxeldiameter(1, 0) * 0.75;
    vector g = set(volumesample(1, 0, @P + set(h, 0, 0)) - volumesample(1, 0, @P - set(h, 0, 0)),
                   volumesample(1, 0, @P + set(0, h, 0)) - volumesample(1, 0, @P - set(0, h, 0)),
                   volumesample(1, 0, @P + set(0, 0, h)) - volumesample(1, 0, @P - set(0, 0, h)));
    if (length2(g) > 1e-12 && dot(normalize(g), normalize(smooth_normal)) > 0.5) @N = normalize(g);
}
'''

MASK_SOP = r'''
import sys, hou, numpy as np
node = hou.pwd(); geo = node.geometry(); top = node.parent()
sports_dir = top.evalParm('sports_dir')
if sports_dir not in sys.path: sys.path.insert(0, sports_dir)
import athlete_sdf as A
for path in A.mask_bars():
    poly = geo.createPolygon(is_closed=False)
    for p in path:
        point = geo.createPoint(); point.setPosition(hou.Vector3(*map(float, p))); poly.addVertex(point)
'''


def kangs_tab(top, sport, piece_name, floats=(), ints=()):
    group = top.parmTemplateGroup()
    folder = hou.FolderParmTemplate('kangs', 'Kangs athlete')
    folder.addParmTemplate(hou.StringParmTemplate('sport', 'Sport', 1, default_value=(sport,)))
    folder.addParmTemplate(hou.StringParmTemplate('piece', 'Piece', 1, default_value=(piece_name,)))
    folder.addParmTemplate(hou.StringParmTemplate('sports_dir', 'SDF folder', 1, default_value=(SPORTS_DIR,)))
    for name, label, value in floats:
        folder.addParmTemplate(hou.FloatParmTemplate(name, label, 1, default_value=(float(value),)))
    for name, label, value in ints:
        folder.addParmTemplate(hou.IntParmTemplate(name, label, 1, default_value=(int(value),)))
    group.append(folder); top.setParmTemplateGroup(group)


def fresh(name):
    old = hou.node('/obj/' + name)
    if old: old.destroy()
    return hou.node('/obj').createNode('geo', name)


def finish(top, last, sport, piece_name):
    out = top.createNode('null', 'OUT'); out.setInput(0, last)
    out.setDisplayFlag(True); out.setRenderFlag(True)
    rop = top.createNode('rop_geometry', 'export_obj'); rop.setInput(0, out)
    rop.parm('sopoutput').set(f'$HIP/export/{sport}_{piece_name}.obj')
    top.layoutChildren()
    return out


def wrangle(top, name, code, inputs, run_over):
    node = top.createNode('attribwrangle', name)
    for i, source in enumerate(inputs): node.setInput(i, source)
    node.parm('class').set(run_over); node.parm('snippet').set(code)
    return node


def build_piece(sport, piece):
    s = SETTINGS.get(f"{sport} {piece['name']}") or SETTINGS.get(piece['name'], CLOTH)
    top = fresh(f"kangs_{sport}_{piece['name']}")
    kangs_tab(top, sport, piece['name'],
              floats=(('voxel_scale', 'Voxel scale', s['voxel_scale']), ('remesh_ratio', 'Remesh ratio', s['remesh_ratio']),
                      ('hide_depth', 'Hide depth', s['hide_depth']), ('proud', 'Proud', s['proud']),
                      ('cusp', 'Cusp angle', s['cusp']), ('crease_tolerance', 'Crease tolerance', CREASE_TOLERANCE)),
              ints=(('smooth', 'Smooth iterations', s['smooth']), ('triangles', 'Triangles', piece['tris'])))
    sdf = top.createNode('python', 'sdf'); sdf.parm('python').set(SDF_SOP)
    iso = top.createNode('convertvolume', 'iso'); iso.setInput(0, sdf)
    iso.parm('group').set('@name=surface'); iso.parm('iso').set(0)
    level = top.createNode('vdbfrompolygons', 'level_set'); level.setInput(0, iso)
    level.parm('voxelsize').setExpression(f'{piece["voxel"]!r}*ch("../voxel_scale")')
    smooth = top.createNode('vdbsmoothsdf', 'smooth'); smooth.setInput(0, level)
    smooth.parm('operation').set('gaussian'); smooth.parm('iterations').setExpression('ch("../smooth")')
    surface = top.createNode('convertvdb', 'surface'); surface.setInput(0, smooth)
    surface.parm('conversion').set('poly'); surface.parm('isovalue').set(0)
    last = surface
    if piece.get('base'):
        depth = wrangle(top, 'depth', DEPTH_VEX, (surface, sdf), 2)
        last = top.createNode('clip::2.0', 'visible'); last.setInput(0, depth)
        last.parm('attrib').set('depth'); last.parm('clipop').set('above'); last.parm('dist').setExpression('-ch("../hide_depth")')
    islands = top.createNode('clean', 'islands'); islands.setInput(0, last)
    for name in ('fusepts', 'deldegengeo', 'fixoverlap', 'deleteoverlap', 'orientpoly', 'make_manifold'):
        islands.parm(name).set(0)                                   # only the specks: at this scale the rest eats faces
    islands.parm('delete_small').set(1); islands.parm('prim_count').set(ISLAND_POLYGONS)
    area = wrangle(top, 'area', AREA_VEX, (islands,), 0)
    remesh = top.createNode('remesh::2.0', 'remesh'); remesh.setInput(0, area)
    remesh.parm('targetsize').setExpression(
        'sqrt(detail("../area", "area", 0) / (ch("../triangles") * ch("../remesh_ratio") * 0.433))')
    remesh.parm('iterations').set(3)
    reduce = top.createNode('polyreduce::2.0', 'reduce'); reduce.setInput(0, remesh)
    reduce.parm('target').set(2); reduce.parm('finalcount').setExpression('ch("../triangles")')   # 2: polygon count
    reduce.parm('boundaryweight').set(4.0)
    snap = wrangle(top, 'snap', SNAP_VEX, (reduce, smooth), 2)
    last = snap
    if piece.get('base'):
        last = top.createNode('peak', 'proud'); last.setInput(0, wrangle(top, 'gradient', '@N = normalize(volumegradient(1, 0, @P));', (snap, smooth), 2))
        last.parm('dist').setExpression('ch("../proud")')
    normal = top.createNode('normal', 'normals'); normal.setInput(0, last)
    normal.parm('type').set('typevertex'); normal.parm('cuspangle').setExpression('ch("../cusp")')
    point_normal = top.createNode('normal', 'point_normals'); point_normal.setInput(0, last)
    point_normal.parm('type').set('typepoint'); point_normal.parm('cuspangle').set(180)
    sdf_normals = wrangle(top, 'sdf_normals', SDF_NORMAL_VEX, (normal, smooth, point_normal), 3)
    return finish(top, sdf_normals, sport, piece['name'])


def build_mask(sport):
    top = fresh(f'kangs_{sport}_mask')
    kangs_tab(top, sport, 'mask', floats=(('radius', 'Bar radius', MASK_RADIUS),), ints=(('columns', 'Columns', MASK_COLUMNS),))
    bars = top.createNode('python', 'bars'); bars.parm('python').set(MASK_SOP)
    sweep = top.createNode('sweep::2.0', 'tubes'); sweep.setInput(0, bars)
    sweep.parm('surfaceshape').set('tube'); sweep.parm('radius').setExpression('ch("../radius")')
    sweep.parm('cols').setExpression('ch("../columns")'); sweep.parm('endcaptype').set('single')
    tri = top.createNode('divide', 'triangles'); tri.setInput(0, sweep)
    normal = top.createNode('normal', 'normals'); normal.setInput(0, tri)
    normal.parm('type').set('typevertex'); normal.parm('cuspangle').set(60)
    return finish(top, normal, sport, 'mask')


def export(out, sport, name, obj_dir, budget=None):
    """Cooks a piece and writes its OBJ. Returns whether it came out."""
    try:
        geo = out.geometry()
        count = len(geo.prims())
        if not count or any(len(prim.vertices()) != 3 for prim in geo.prims()):
            raise hou.Error('no triangles' if not count else 'not all triangles')
        problems = [m for node in out.parent().children() for m in node.errors() + node.warnings()]
        print(f"{sport} {name}: {count} triangles" + (f' (budget {budget})' if budget else '')
              + (f'  !! {problems}' if problems else ''), flush=True)
        if obj_dir:
            os.makedirs(obj_dir, exist_ok=True)
            geo.saveToFile(os.path.join(obj_dir, f'{sport}_{name}.obj'))
        return True
    except hou.Error as error:   # say which piece, and go on to the next
        print(f'{sport} {name}: FAILED in Houdini: {error}', flush=True)
        return False


def build(sport, obj_dir=None, only=None):
    pieces, extra = (A.soccer_pieces if sport == 'soccer' else A.football_pieces)()
    wanted = [piece for piece in pieces + extra if not only or piece['name'] in only]
    done = [export(build_piece(sport, piece), sport, piece['name'], obj_dir, piece['tris']) for piece in wanted]
    if sport == 'football' and (not only or 'mask' in only): done.append(export(build_mask(sport), sport, 'mask', obj_dir))
    hou.node('/obj').layoutChildren()
    return all(done)


def save(path):
    for top in hou.node('/obj').children():
        if top.parm('sports_dir'): top.parm('sports_dir').set(HIP_SPORTS_DIR)
    hou.hipFile.save(path)


def main(argv):
    flag = lambda name, fallback: argv[argv.index(name) + 1] if name in argv else fallback
    values = [argv[i + 1] for i, a in enumerate(argv[:-1]) if a.startswith('--')]
    sports = [a for a in argv if not a.startswith('--') and a not in values] or ['football', 'soccer']
    only = flag('--only', None)
    ok = all([build(sport, flag('--obj', EXPORT_DIR), only and only.split(',')) for sport in sports])
    if not only or '--save' in argv: save(flag('--save', HIP_FILE))   # a partial build is not the whole scene
    return 0 if ok else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
