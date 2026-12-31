"""Reads a BVH motion file (text) and works out where every joint is in every frame.

Only numpy; nothing here runs or imports anything from beside the data. A BVH is a skeleton (HIERARCHY: joints, each an
OFFSET from its parent and the CHANNELS it has) and a table of numbers (MOTION: one line per frame, a number per
channel). Rotations are degrees and compose in the order the channels are listed (Z Y X channels: R = Rz Ry Rx).
"""
import numpy as np


class Skeleton:
    def __init__(self, names, parents, offsets, channels, ends):
        self.names = names            # joint names, parents before children
        self.parents = parents        # index of each joint's parent (-1: the root)
        self.offsets = offsets        # (J, 3) each joint's offset from its parent, in the file's units
        self.channels = channels      # per joint: its channel names, in the file's order
        self.ends = ends              # joint index -> offset of its End Site (the tip of a hand, a toe, the head)
        self.index = {n: i for i, n in enumerate(names)}


def _axis(name, angle):
    """(N, 3, 3) rotations by `angle` (radians, N of them) about the axis a channel names."""
    c, s = np.cos(angle), np.sin(angle)
    R = np.zeros((len(angle), 3, 3))
    a = 'XYZ'.index(name[0])
    b, d = (a + 1) % 3, (a + 2) % 3
    R[:, a, a] = 1
    R[:, b, b] = c
    R[:, b, d] = -s
    R[:, d, b] = s
    R[:, d, d] = c
    return R


def read_bvh(path):
    """-> (Skeleton, frames (N, channels) as floats, seconds per frame)."""
    with open(path, 'r', encoding='ascii', errors='strict') as f:
        tokens = f.read().split()
    names, parents, offsets, channels, ends = [], [], [], [], {}
    stack, i, current = [], 0, -1
    if tokens[0] != 'HIERARCHY':
        raise ValueError(f'{path}: not a BVH file')
    while tokens[i] != 'MOTION':
        t = tokens[i]
        if t in ('ROOT', 'JOINT'):
            names.append(tokens[i + 1])
            parents.append(stack[-1] if stack else -1)
            offsets.append((0.0, 0.0, 0.0))
            channels.append([])
            current = len(names) - 1
            i += 2
        elif t == 'End':            # "End Site"
            current = -2
            i += 2
        elif t == '{':
            stack.append(current if current != -2 else ('end', stack[-1]))
            i += 1
        elif t == '}':
            stack.pop()
            i += 1
        elif t == 'OFFSET':
            xyz = tuple(float(v) for v in tokens[i + 1:i + 4])
            top = stack[-1]
            if isinstance(top, tuple):
                ends[top[1]] = xyz
            else:
                offsets[top] = xyz
            i += 4
        elif t == 'CHANNELS':
            n = int(tokens[i + 1])
            channels[stack[-1]] = tokens[i + 2:i + 2 + n]
            i += 2 + n
        else:
            i += 1
    if tokens[i + 1] != 'Frames:' or tokens[i + 3] != 'Frame' or tokens[i + 4] != 'Time:':
        raise ValueError(f'{path}: unexpected MOTION header')
    count, dt = int(tokens[i + 2]), float(tokens[i + 5])
    width = sum(len(c) for c in channels)
    data = np.array(tokens[i + 6:], dtype=np.float64)
    if data.size != count * width:
        raise ValueError(f'{path}: {data.size} numbers for {count} frames of {width} channels')
    return Skeleton(names, parents, np.array(offsets), channels, ends), data.reshape(count, width), dt


def forward(skel, frames):
    """World position (N, J, 3) and rotation (N, J, 3, 3) of every joint in every frame, in the file's units."""
    N, J = len(frames), len(skel.names)
    pos = np.zeros((N, J, 3))
    rot = np.zeros((N, J, 3, 3))
    col = 0
    for j in range(J):
        local = np.tile(np.eye(3), (N, 1, 1))
        move = np.zeros((N, 3))
        for name in skel.channels[j]:
            values = frames[:, col]
            col += 1
            if name.endswith('position'):
                move[:, 'XYZ'.index(name[0])] = values
            else:
                local = local @ _axis(name, np.radians(values))
        p = skel.parents[j]
        if p < 0:
            pos[:, j] = move + skel.offsets[j]
            rot[:, j] = local
        else:
            pos[:, j] = pos[:, p] + np.einsum('nij,j->ni', rot[:, p], skel.offsets[j]) + move
            rot[:, j] = rot[:, p] @ local
    return pos, rot


def end_positions(skel, pos, rot):
    """World position (N, 3) of each End Site, by the name of the joint it ends."""
    return {skel.names[j]: pos[:, j] + np.einsum('nij,j->ni', rot[:, j], np.array(off))
            for j, off in skel.ends.items()}
