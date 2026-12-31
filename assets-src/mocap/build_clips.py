"""Builds src/sports/stage/mocap/clips.js from CMU trials (clips_spec.py says which).

  python3 -I assets-src/mocap/build_clips.py --raw <folder of subject folders of .bvh>
      [--out src/sports/stage/mocap/clips.js] [--only jog,run] [--debug <folder>] [--report <file.json>]

--debug writes, per clip, the capture's own skeleton (scaled to the athlete, in the clip's frame) as JSON for the
viewer (scripts/mocap/viewer.html) to draw beside the athlete. Then `npx prettier --write` the output.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import argparse
import glob
import json
import numpy as np
import clipbuild as cb
import pack
import rig
import sprint
from clips_spec import CLIPS, captured_at
from retarget import Analysis, SIDES, runs
from source import Trial

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
DRAWN = ('hips', 'upperBack', 'thorax', 'neck', 'neck1', 'head', 'headTop', 'lHip', 'lKnee', 'lAnkle', 'lToe',
         'lToeTip', 'rHip', 'rKnee', 'rAnkle', 'rToe', 'rToeTip', 'lShoulder', 'lElbow', 'lWrist', 'lFingerTip',
         'rShoulder', 'rElbow', 'rWrist', 'rFingerTip')

PROBED = ('head', 'lHand', 'rHand', 'lToe', 'rToe', 'lHeel', 'rKnee', 'hips')

_trials = {}


def trial_of(spec):
    """The trial a clip comes from: its own, or that of the cycle it is made from."""
    return spec['trial'] if 'trial' in spec else trial_of(next(c for c in CLIPS if c['name'] == spec['of']))


def analysed(raw, name):
    if name not in _trials:
        hits = glob.glob(os.path.join(raw, '*', name + '.bvh'))
        if not hits:
            raise SystemExit(f'no {name}.bvh under {raw}')
        trial = Trial(hits[0], captured_at(name))
        _trials[name] = (trial, Analysis(trial))
    return _trials[name]


def spans(mask):
    return [[int(a), int(b)] for a, b in runs(np.asarray(mask, dtype=bool))]


def cycle_frames(spec, raw):
    """The trial, its analysis and the turn a cycle's spec names, in the frames everything is worked in."""
    trial, an = analysed(raw, spec['trial'])
    k = trial.per_frame                              # the spec counts the file's frames
    if spec.get('turn'):
        turn = tuple(f * k for f in spec['turn'])
    else:
        lo, hi = spec.get('between', (None, None))
        found = cb.best_turn(an, None if lo is None else lo * k, None if hi is None else hi * k)
        if not found:
            raise SystemExit(f"{spec['name']}: no turn of a cycle between those frames of {spec['trial']}")
        turn = found[:3]
    return trial, an, turn


def build(spec, raw, made):
    """A clip from its spec. `made` holds the cycles' tracks built so far, for the clips that are made from one."""
    if spec['kind'] == 'sprint':
        base = next(c for c in CLIPS if c['name'] == spec['of'])
        trial, an, (first, last, zero) = cycle_frames(base, raw)
        track, what = made[spec['of']]
        track, what, zero_at, facts = sprint.sprint(track, what)
        pose, info = cb.cycle_pose(track, what, zero_at)
        frames = np.arange(first, last)
    elif spec['kind'] == 'cycle':
        trial, an, (first, last, zero) = cycle_frames(spec, raw)
        track, what = cb.cycle_track(an, first, last)
        made[spec['name']] = (track, what)
        pose, info = cb.cycle_pose(track, what, zero - first, lock=spec.get('lock', True))
        frames = np.arange(first, last)
    else:
        trial, an = analysed(raw, spec['trial'])
        k = trial.per_frame
        first, last = (f * k for f in spec['frames'])
        rate = spec.get('rate', 1.0)
        straighten = spec.get('straighten')
        pose, info = cb.oneshot(an, first, last, rate, spec.get('lock', True),
                                None if straighten is None else straighten * k)
        step = an.fps / cb.OUT_FPS * rate
        frames = np.round(first + np.arange(len(pose['height'])) * step).astype(int)
        zero = first
    k = trial.per_frame
    channels = pack.channels_of(pose)
    loop = spec['kind'] != 'oneshot'
    text, keys, worst = pack.pack(channels, loop)
    count = len(pose['height'])
    seen = pack.pose_of(pack.unpack(text, count, loop))
    slide = cb.skate(seen, info, loop)
    points, _ = rig.forward(seen)
    meta = {'fps': round(info['fps'], 4), 'frames': count, 'loop': loop, 'src': trial_of(spec),
            'from': int(first // k), 'to': int(last // k), 'about': spec['about'],
            'contacts': {sd: spans(info['contacts'][sd]) for sd, _ in SIDES}}
    if loop:
        meta.update(stride=round(info['stride'], 4), back=info['back'])
    else:
        meta['travel'] = [round(float(seen['moveX'][-1]), 3), round(float(seen['moveZ'][-1]), 3),
                          round(float(seen['turn'][-1]), 3)]
        meta['marks'] = {name: round((f * k - first) / an.fps / spec.get('rate', 1.0), 3)
                         for name, f in spec.get('marks', {}).items()}
    at = sorted({0, count // 3, (2 * count) // 3, count - 1})
    probe = {'frames': at, 'joints': {j: np.round(points[j][at], 4).tolist() for j in PROBED}}
    report = {'name': spec['name'], 'keys': keys, 'chars': len(text), 'slide': slide, 'probe': probe,
              'lowest': float(rig.lowest(points).min()), 'worst': max(worst.values()), 'zero': int(zero),
              'seconds': count / info['fps']}
    return meta, text, report, (trial, an, frames, info, zero)


def source_json(spec, built):
    """The capture's skeleton for the viewer: [frame][joint][x, y, z] in the clip's frame, at the athlete's scale."""
    trial, an, frames, info, zero = built
    first = frames[0]
    phase0, fps = 0.0, float(cb.OUT_FPS)
    if spec['kind'] != 'oneshot':
        last = frames[-1] + 1
        travel = an.hips[last, [0, 2]] - an.hips[first, [0, 2]]
        way = np.arctan2(travel[0], travel[1]) + (np.pi if info['back'] else 0)
        ride = (-1 if info['back'] else 1) * info['stride'] * (frames - first) / (last - first)
        phase0, fps = ((zero - first) % (last - first)) / (last - first), an.fps
    else:
        way, ride = an.heading[first], 0 * frames
    c, s = np.cos(-way), np.sin(-way)
    floor = float(np.mean(list(an.ankle_level.values())))
    origin = (trial.pos['lHip'][first] + trial.pos['rHip'][first]) / 2
    out = []
    for j in DRAWN:
        p = (trial.pos[j][frames] - [origin[0], floor, origin[2]]) * an.scale
        x, z = c * p[:, 0] + s * p[:, 2], -s * p[:, 0] + c * p[:, 2] - ride
        out.append(np.stack([x, p[:, 1] + rig.ANKLE_HEIGHT, z], axis=1))
    frames_out = np.stack(out, axis=1)
    if spec['kind'] != 'oneshot':    # over the frame's origin on average, as the athlete is
        hips = frames_out[:, DRAWN.index('lHip')] / 2 + frames_out[:, DRAWN.index('rHip')] / 2
        frames_out[:, :, 0] -= hips[:, 0].mean()
        frames_out[:, :, 2] -= hips[:, 2].mean()
    return {'joints': DRAWN, 'zero': phase0, 'fps': fps, 'frames': np.round(frames_out, 3).tolist()}


def js(clips):
    lines = ['// Motion-capture clips for the stage athletes, retargeted and packed by assets-src/mocap/build_clips.py: do not',
             '// edit by hand. ./sample.js reads them; docs/sport-mocap.md says where each came from and how to rebuild.',
             '//',
             '// The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding',
             '// from NSF EIA-0196217.',
             'export const CLIPS = {']
    for name, (meta, text) in clips.items():
        lines.append(f'  {name}: {{')
        for k, v in meta.items():
            lines.append(f'    {k}: {json.dumps(v)},')
        lines.append(f"    data: '{text}',")
        lines.append('  },')
    lines.append('};')
    return '\n'.join(lines) + '\n'


def table(path, clips, reports):
    """Rewrites the clip table of docs/sport-mocap.md (between its two markers)."""
    rows = ['| Clip | CMU trial, frames | Length | Loop | Stride, speed | What it is |', '| --- | --- | --- | --- | --- | --- |']
    for (name, (meta, _text)), report in zip(clips.items(), reports):
        stride = f"{meta['stride']:.2f} m, {meta['stride'] / report['seconds']:.2f} m/s" if meta['loop'] else ''
        rows.append(f"| `{name}` | {meta['src']}, {meta['from']}-{meta['to']} | {report['seconds']:.2f} s, "
                    f"{meta['frames']} frames | {'yes' if meta['loop'] else ''} | {stride} | {meta['about']} |")
    with open(path) as f:
        text = f.read()
    start, end = '<!-- clips:start -->', '<!-- clips:end -->'
    a, b = text.index(start) + len(start), text.index(end)
    with open(path, 'w') as f:
        f.write(text[:a] + '\n' + '\n'.join(rows) + '\n' + text[b:])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--raw', required=True)
    ap.add_argument('--out', default=os.path.join(REPO, 'src', 'sports', 'stage', 'mocap', 'clips.js'))
    ap.add_argument('--only')
    ap.add_argument('--debug')
    ap.add_argument('--report')
    ap.add_argument('--probe', default=os.path.join(REPO, 'tests', 'fixtures', 'mocapProbe.json'))
    ap.add_argument('--doc', default=os.path.join(REPO, 'docs', 'sport-mocap.md'))
    a = ap.parse_args()
    only = a.only.split(',') if a.only else None
    clips, reports = {}, []
    made = {}
    for spec in CLIPS:
        if only and spec['name'] not in only and not any(c.get('of') == spec['name'] and c['name'] in only for c in CLIPS):
            continue
        meta, text, report, built = build(spec, a.raw, made)
        if only and spec['name'] not in only:
            continue
        clips[spec['name']] = (meta, text)
        reports.append(report)
        slide = report['slide']
        print(f"{spec['name']:14s} {trial_of(spec):7s} {meta['frames']:4d}f {report['seconds']:5.2f}s keys {report['keys']:5d} "
              f"{report['chars'] / 1024:5.1f}KB slide L{slide['l'] * 1000:5.1f} R{slide['r'] * 1000:5.1f}mm "
              f"under {slide['under'] * 1000:4.1f}mm lowest {report['lowest'] * 1000:6.1f}mm"
              + (f" stride {meta['stride']:.3f}m {meta['stride'] / report['seconds']:.2f}m/s" if meta['loop'] else ''))
        if a.debug:
            os.makedirs(a.debug, exist_ok=True)
            where = os.path.join(a.debug, spec['name'] + '.json')
            if spec['kind'] == 'sprint':       # made, not captured: there is no skeleton of the capture to lay over it
                if os.path.exists(where):
                    os.remove(where)
                continue
            with open(where, 'w') as f:
                json.dump(source_json(spec, built), f, separators=(',', ':'))
    text = js(clips)
    if not only:
        os.makedirs(os.path.dirname(a.out), exist_ok=True)
        with open(a.out, 'w') as f:
            f.write(text)
        table(a.doc, clips, reports)
        with open(a.probe, 'w') as f:      # what tests/sportMocap.test.js holds the game's own sampler to
            json.dump({r['name']: r['probe'] for r in reports}, f, separators=(',', ':'))
            f.write('\n')
    print(f'{len(clips)} clips, {len(text) / 1024:.1f} KB of JavaScript' + ('' if not only else ' (not written: --only)'))
    if a.report:
        with open(a.report, 'w') as f:
            json.dump(reports, f, indent=1)


if __name__ == '__main__':
    main()
