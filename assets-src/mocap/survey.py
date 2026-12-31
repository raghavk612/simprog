"""Stick-figure contact sheets of raw trials, to choose which frames become a clip: for each trial a strip of the
skeleton every so often, from the side and from the front (each turned to the way he faces), the frame number under
it, and a line of numbers (length, speed, how low the hips go).

  python3 -I survey.py --raw <folder of subject folders> --out <folder> [trial ...]     e.g. 09_01 127_23
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import argparse
import glob
import numpy as np
from PIL import Image, ImageDraw
from source import Trial, smooth_heading

LEFT, RIGHT, MID = (214, 48, 49), (9, 105, 218), (30, 30, 30)
CHAINS = [
    (MID, ['hips', 'upperBack', 'thorax', 'neck', 'neck1', 'head', 'headTop']),
    (LEFT, ['hips', 'lHip', 'lKnee', 'lAnkle', 'lToe', 'lToeTip']),
    (RIGHT, ['hips', 'rHip', 'rKnee', 'rAnkle', 'rToe', 'rToeTip']),
    (LEFT, ['neck', 'lShoulder', 'lElbow', 'lWrist', 'lFingerTip']),
    (RIGHT, ['neck', 'rShoulder', 'rElbow', 'rWrist', 'rFingerTip']),
]
CELL_W, CELL_H, SCALE = 150, 190, 82      # pixels, pixels per metre


def find(raw, trial):
    hits = glob.glob(os.path.join(raw, '*', trial + '.bvh'))
    if not hits:
        raise SystemExit(f'no {trial}.bvh under {raw}')
    return hits[0]


def stats(trial):
    hips = (trial.pos['lHip'] + trial.pos['rHip']) / 2
    step = np.linalg.norm(np.diff(hips[:, [0, 2]], axis=0), axis=1) * trial.fps
    k = max(1, trial.fps // 4)
    speed = np.convolve(step, np.ones(k) / k, mode='same') if len(step) > k else step
    return dict(seconds=trial.n / trial.fps, path=float(step.sum() / trial.fps), top=float(speed.max()),
                mean=float(speed.mean()), low=float(hips[:, 1].min()), high=float(hips[:, 1].max()),
                leg=trial.leg)


def sheet(trial, name, out, every=None, start=0, stop=None):
    stop = trial.n if stop is None else min(stop, trial.n)
    span = stop - start
    if every is None:
        every = max(6, int(np.ceil(span / 60 / 6)) * 6)
    picks = list(range(start, stop, every))
    cols = min(12, len(picks))
    rows = int(np.ceil(len(picks) / cols))
    img = Image.new('RGB', (cols * CELL_W, rows * CELL_H * 2 + 22), 'white')
    d = ImageDraw.Draw(img)
    head = smooth_heading(trial)
    s = stats(trial)
    d.text((4, 4), f"{name}  {trial.n} frames  {s['seconds']:.2f}s  path {s['path']:.1f}m  mean {s['mean']:.2f} top "
           f"{s['top']:.2f} m/s  hips {s['low']:.2f}-{s['high']:.2f}m  leg {s['leg']:.3f}m  every {every}", fill=MID)
    for n, f in enumerate(picks):
        cx = (n % cols) * CELL_W + CELL_W // 2
        row = n // cols
        c, sn = np.cos(head[f]), np.sin(head[f])
        origin = (trial.pos['lHip'][f] + trial.pos['rHip'][f]) / 2
        for view in (0, 1):
            ground = 22 + row * CELL_H * 2 + view * CELL_H + CELL_H - 18
            d.line([(cx - CELL_W // 2 + 4, ground), (cx + CELL_W // 2 - 4, ground)], fill=(190, 190, 190))
            for colour, chain in CHAINS:
                pts = []
                for j in chain:
                    p = trial.pos[j][f] - origin
                    fwd = p[0] * sn + p[2] * c          # along the way he faces
                    left = p[0] * c - p[2] * sn         # to his left
                    x = fwd if view == 0 else -left     # side: facing right. front: looking at him, his left on our right
                    pts.append((cx + x * SCALE, ground - trial.pos[j][f][1] * SCALE))
                d.line(pts, fill=colour, width=2)
            p = trial.pos['headTop'][f] - origin
        d.text((cx - CELL_W // 2 + 6, 22 + row * CELL_H * 2 + CELL_H * 2 - 14), f'{f}  {f / trial.fps:.2f}s', fill=(90, 90, 90))
    os.makedirs(out, exist_ok=True)
    path = os.path.join(out, f'{name}.png')
    img.save(path)
    return path, s


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--raw', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--every', type=int)
    ap.add_argument('--start', type=int, default=0)
    ap.add_argument('--stop', type=int)
    ap.add_argument('trials', nargs='*')
    a = ap.parse_args()
    names = a.trials or sorted(os.path.basename(p)[:-4] for p in glob.glob(os.path.join(a.raw, '*', '*.bvh')))
    for name in names:
        trial = Trial(find(a.raw, name))
        suffix = f'_{a.start}-{a.stop}' if a.stop else ''
        path, s = sheet(trial, name + suffix, a.out, a.every, a.start, a.stop)
        print(f"{name:8s} {trial.n:5d}f {s['seconds']:6.2f}s path {s['path']:5.1f}m mean {s['mean']:5.2f} top {s['top']:5.2f} "
              f"hips {s['low']:.2f}-{s['high']:.2f} leg {s['leg']:.3f}")


if __name__ == '__main__':
    main()
