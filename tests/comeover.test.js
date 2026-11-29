// Motion version 4: a teammate who comes over to the scorer (src/reactions.js), as the Arena draws him through the end of
// the play, the run to the next play's spots (playback.js startTransit / blend) and into the next play. The Arena's
// playback methods run here on ten plain bodies (no drawing, no skeleton): his drawn path with the reactions on, less his
// drawn path with them off, is the come-over alone.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { playbackMethods } from '../src/arena/playback.js';
import { poseMethods } from '../src/arena/pose.js';
import { CLIP_SECONDS } from '../src/basketball.js';
import * as L from '../scripts/motion-lib.mjs';

const dt = 1 / 60,
  M = L.M; // metres per game unit

/* The Arena's playback on ten bodies: posePlayer puts each where the frame wants him. */
function gym(reactions = true) {
  const g = Object.assign(Object.create({ ...playbackMethods, ...poseMethods }), {
    people: Array.from({ length: 10 }, () => {
      const p = new THREE.Group();
      p.userData = {};
      return p;
    }),
    ball: new THREE.Group(),
    trail: [],
    nets: [],
    focusRing: { visible: false, position: new THREE.Vector3() },
    motion: true,
    posed: true,
    speed: 1,
    frameDt: dt,
    gait: 0,
    run: 0,
    state: null,
    cast() {},
    castVisitors() {},
    score() {},
    spinBall() {},
    endFly() {},
    placePlayBall({ pose }) {
      this.ball.position.set(pose.ball.x, pose.ball.y, pose.ball.z);
    },
    blendBall: b => b,
    posePlayer(p, q) {
      p.position.set(q.x, q.y, q.z);
      p.rotation.set(0, q.yaw, 0);
    },
  });
  if (!reactions) {
    const resolve = g.resolvePlay;
    g.resolvePlay = function (clip, o) {
      resolve.call(this, clip, o);
      this.reactions = [];
    };
  }
  return g;
}
/* Every frame of a possession: each body's drawn spot, the clip, whether the run between plays is on, the come-overs. */
function run(event, reactions) {
  const g = gym(reactions),
    out = [];
  g.play(event);
  for (let f = 0; f < 60 * (2 * CLIP_SECONDS + 6) && g.playTime < 2 * CLIP_SECONDS; f++) {
    g.playFrame(dt);
    out.push({
      at: g.people.map(p => [p.position.x, p.position.z]),
      clip: g.clipIndex,
      transit: !!g.transit,
      comes: (g.reactions || []).filter(r => r.comes).map(r => g.people.indexOf(r.player)),
      come: g.people.map(p => (p.userData.come ? [p.userData.come.x, p.userData.come.z] : [0, 0])),
    });
  }
  return out;
}

test('version 4: a teammate comes over and back at a jog through the end of the play and the run to the next one', () => {
  const made = L.clipSet().filter(x => x.clip.outcome === 'made' && x.clip.team === 'home'),
    next = L.clipSet().filter(x => x.clip.team === 'away'),
    r = L.rng(11),
    stats = { plays: 0, jump: 0, speed: 0, accel: 0, left: 0 };
  for (let n = 0; n < 40 && stats.plays < 14; n++) {
    const { clip } = made[Math.floor(r() * made.length)],
      event = {
        home: 10,
        visitor: 10,
        points: clip.points,
        away: 0,
        lineup: [],
        plays: [
          { ...clip, v: 4 },
          { ...next[Math.floor(r() * next.length)].clip, v: 4 },
        ],
      },
      on = run(event, true);
    const mates = new Set(on.flatMap(f => f.comes));
    if (!mates.size) continue;
    stats.plays++;
    const off = run(event, false);
    for (const i of mates) {
      // where he is drawn less where he would be drawn without it: no jump from one frame to the next (keepApart's
      // pushes off the others he passes are in it too: a fraction of a metre at most, never a pop)
      const o = on.map((f, k) => [f.at[i][0] - off[k].at[i][0], f.at[i][1] - off[k].at[i][1]]);
      for (let k = 1; k < o.length; k++)
        stats.jump = Math.max(stats.jump, Math.hypot(o[k][0] - o[k - 1][0], o[k][1] - o[k - 1][1]));
      // the come-over itself (his offset from his own run): a jog
      let v0 = null;
      for (let k = 1; k < on.length; k++) {
        const a = on[k - 1].come[i],
          b = on[k].come[i],
          v = [(b[0] - a[0]) / dt, (b[1] - a[1]) / dt];
        stats.speed = Math.max(stats.speed, Math.hypot(...v) * M);
        if (v0) stats.accel = Math.max(stats.accel, (Math.hypot(v[0] - v0[0], v[1] - v0[1]) / dt) * M);
        v0 = v;
      }
      // back on his own run by the time the next play starts (its first frame after the run between plays), and drawn
      // within keepApart's give of where he would be without the come-over
      const start = on.findIndex(f => f.clip === 1 && !f.transit);
      stats.left = Math.max(stats.left, Math.hypot(...on[start].come[i]));
      stats.drawn = Math.max(stats.drawn ?? 0, Math.hypot(...o[start]));
    }
  }
  if (process.env.SHOW) console.log(JSON.stringify(stats));
  assert.ok(stats.plays >= 8, `plays with a teammate coming over: ${stats.plays}`);
  // no pop (it was 0.24-0.88 in a frame): the jog itself moves him at most 0.08 a frame; keepApart's pushes off the
  // others he passes add a little
  assert.ok(stats.jump < 0.15, `no jump: at most ${stats.jump.toFixed(3)} in a frame`);
  assert.ok(stats.speed <= 5, `his come-over at most 5 m/s (${stats.speed.toFixed(2)})`);
  assert.ok(stats.accel <= 6, `and 6 m/s^2 (${stats.accel.toFixed(2)})`);
  assert.ok(
    stats.left < 0.02,
    `back on his own run when the next play starts (${stats.left.toFixed(3)} off)`,
  );
  assert.ok(stats.drawn < 0.15, `drawn where he would be without it (${stats.drawn.toFixed(3)} off)`);
});
