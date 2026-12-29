# Football and soccer athletes in Houdini (Apprentice is fine): one Geometry node per piece of assets-src/players/sports/
# athlete_sdf.py, each a small network you can look at and adjust:
#   Python SOP "sdf"   samples the piece's signed distance function (the same numpy function the game's build uses)
#                      into a Houdini volume, density = -distance, so the surface is the 0 iso
#   Convert VDB        to a VDB, then to polygons at iso 0
#   PolyReduce         down to the piece's triangle budget
#   Normal             smooth vertex normals
# Run it with hython, or from Houdini's Python Shell:
#   hython assets-src/players/houdini/sports/build_athletes_houdini.py [football|soccer] [--save athletes.hipnc] [--obj DIR]
#   exec(open('<repo>/assets-src/players/houdini/sports/build_athletes_houdini.py').read())
# --obj writes each piece as OBJ (Apprentice can export OBJ, not glTF), to compare with the shipped meshes.
#
# STATUS: NOT YET RUN IN HOUDINI. When this was written the machine's Apprentice licence had expired (hython: "No
# licenses could be found"), so the node names and parameters below are from the Houdini 20-22 documentation and the
# basketball builder next door (../build_players.py), and have not been executed. The shipped GLBs
# (public/models/athletes/*.glb) come from the same SDFs through assets-src/players/sports/build_athletes.py, which
# meshes with the basketball players' own Python mesher (marching cubes + quadric reduction) and adds the skeleton,
# skin weights, regions and baked shade. Renew the licence (Houdini > License Administrator > File > Install Houdini
# Apprentice License), run this once and fix what it reports before relying on it.
import os, sys

import hou
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else hou.getenv('KANGS_ATHLETES', '')
SPORTS_DIR = os.path.normpath(os.path.join(HERE, '..', '..', 'sports'))
if SPORTS_DIR not in sys.path: sys.path.insert(0, SPORTS_DIR)
import athlete_sdf as A  # noqa: E402

SDF_SOP = r'''
import sys, hou, numpy as np
node = hou.pwd(); geo = node.geometry(); top = node.parent()
sys.path.insert(0, top.evalParm('sports_dir'))
import athlete_sdf as A
pieces, extra = (A.soccer_pieces if top.evalParm('sport') == 'soccer' else A.football_pieces)()
piece = next(p for p in pieces + extra if p['name'] == top.evalParm('piece'))
lo, hi = np.asarray(piece['box'][0], float), np.asarray(piece['box'][1], float)
voxel = piece['voxel'] * top.evalParm('voxel_scale')
n = np.maximum(np.ceil((hi - lo) / voxel).astype(int), 2)
axes = [lo[i] + (np.arange(n[i]) + .5) * voxel for i in range(3)]
Z, Y, X = np.meshgrid(axes[2], axes[1], axes[0], indexing='ij')     # Houdini stores voxels x fastest, then y, then z
P = np.stack([X.ravel(), Y.ravel(), Z.ravel()], -1)
d = np.concatenate([piece['f'](P[i:i + 400000]) for i in range(0, len(P), 400000)])
box = hou.BoundingBox(*lo, *(lo + n * voxel))
vol = geo.createVolume(int(n[0]), int(n[1]), int(n[2]), box)
vol.setAllVoxels(tuple((-d).astype(float)))
'''


def build_piece(sport, piece):
    name = f"kangs_{sport}_{piece['name']}"
    old = hou.node('/obj/' + name)
    if old: old.destroy()
    top = hou.node('/obj').createNode('geo', name)
    group = top.parmTemplateGroup()
    folder = hou.FolderParmTemplate('kangs', 'Kangs athlete')
    folder.addParmTemplate(hou.StringParmTemplate('sport', 'Sport', 1, default_value=(sport,)))
    folder.addParmTemplate(hou.StringParmTemplate('piece', 'Piece', 1, default_value=(piece['name'],)))
    folder.addParmTemplate(hou.StringParmTemplate('sports_dir', 'SDF folder', 1, default_value=(SPORTS_DIR,)))
    folder.addParmTemplate(hou.FloatParmTemplate('voxel_scale', 'Voxel scale', 1, default_value=(1.0,), min=.25, max=4))
    folder.addParmTemplate(hou.IntParmTemplate('triangles', 'Triangles', 1, default_value=(int(piece['tris']),)))
    group.append(folder); top.setParmTemplateGroup(group)
    sdf = top.createNode('python', 'sdf'); sdf.parm('python').set(SDF_SOP)
    vdb = top.createNode('convertvdb', 'to_vdb'); vdb.setInput(0, sdf); vdb.parm('conversion').set('vdb')
    poly = top.createNode('convertvdb', 'to_polygons'); poly.setInput(0, vdb)
    poly.parm('conversion').set('poly'); poly.parm('isoValue').set(0)
    tri = top.createNode('divide', 'triangles'); tri.setInput(0, poly)
    reduce = top.createNode('polyreduce::2.0', 'reduce'); reduce.setInput(0, tri)
    reduce.parm('target').set('output_count'); reduce.parm('finalcount').setExpression('ch("../triangles")')
    normal = top.createNode('normal', 'normals'); normal.setInput(0, reduce)
    normal.setDisplayFlag(True); normal.setRenderFlag(True)
    top.layoutChildren()
    return normal


def build(sport, obj_dir=None):
    pieces, extra = (A.soccer_pieces if sport == 'soccer' else A.football_pieces)()
    for piece in pieces + extra:
        out = build_piece(sport, piece)
        try:
            geo = out.geometry()
            print(f"{sport} {piece['name']}: {len(geo.prims())} polygons (budget {piece['tris']})")
            if obj_dir:
                os.makedirs(obj_dir, exist_ok=True)
                geo.saveToFile(os.path.join(obj_dir, f"{sport}_{piece['name']}.obj"))
        except hou.Error as error:   # say which node, and go on to the next piece
            print(f"{sport} {piece['name']}: FAILED in Houdini: {error}")
    hou.node('/obj').layoutChildren()


args = [a for a in sys.argv[1:] if not a.startswith('--')]
flag = lambda name: sys.argv[sys.argv.index(name) + 1] if name in sys.argv else None
for value in (flag('--save'), flag('--obj')):
    if value in args: args.remove(value)
for sport in args or ['football', 'soccer']:
    build(sport, flag('--obj'))
if flag('--save'): hou.hipFile.save(flag('--save'))
