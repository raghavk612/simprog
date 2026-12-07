// A possession in the gym (Arena methods, mixed into Arena.prototype by src/arena.js: `this` is the Arena).
// play(event) takes a possession from the engine: two plays (event.plays, home then away; an old save's event without
// them gets two plain plays, so old saves still replay). The play clock (playTime, 0 to 2 x CLIP_SECONDS) runs at the
// playback speed, slowed around a block's contact (slowMo); between the plays, if anyone is far from his spot, the clock
// waits while everyone runs there (startTransit; from motion version 4 a run a body can make, motion.js TRANSIT). snapshot
// and blend ease everyone from where they are drawn into the next pose instead of jumping. presentation() is what the UI
// is told: which play, its phase, the score shown, resolved.
// playFrame is the per-frame body of a play (called by Arena.frame). A play with the rules' stoppages (src/freeThrows.js)
// is followed by a scene the play clock waits for (startScene, sceneFrame): its free throws after it ends, or the dead
// ball after a turnover's whistle (the play stops there). Plays from before the rules have none: every line of theirs
// runs as it always did.
import * as THREE from 'three';
import {
  CLIP_SECONDS,
  SHOTS,
  sampleClip,
  isDunk,
  shotTiming,
  dribbleAt,
  DRIBBLE,
  blockHit,
  blockPlan,
  flightPath,
  motionOf,
  presentClip,
} from '../basketball.js';
import {
  keepApart,
  SPACE,
  clearBall,
  mixAngle,
  follow,
  TRANSIT,
  runAt,
  runFits,
  runPlan,
  planEase,
  PLAN,
  followPath,
  detourAt,
} from '../motion.js';
import { finishFrame, putbackFrame } from '../finishes.js';
import { actionFrames } from '../actions.js';
import {
  reactionsFor,
  reactionFrame,
  reactionPlace,
  PAIR,
  REACTIONS,
  comeStep,
  comeTime,
  comeReach,
  COME,
} from '../reactions.js';
import { changePerform } from '../moves/stage.js';
import {
  freeThrowScene,
  freeThrowFrame,
  deadBallScene,
  deadBallFrame,
  shownScore,
  madeBy,
  shotsBy,
  cutStart,
} from '../freeThrows.js';

const FT_HELD = 1.5; // seconds of the visitors' play the call holds the Kangs' free throws (presentation: ftHeld)

/* Where the play has put a player, without a version 4 come-over's offset (reactionPlaces): what the run between plays and
   the ease into the next play start from, so the offset is never counted twice. */
const ownSpot = p => {
  const c = p.userData.come;
  return c ? { x: p.position.x - c.x, z: p.position.z - c.z } : p.position;
};

const smooth01 = x => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x));
/* Version 4's game-time grid (seconds): a come-over is worked out at these moments of its reaction's clock, whatever the
   frame rate (comeGrid, comePlan); and how far back the run between plays looks for how a player was moving (ownPace). */
const COME_H = 1 / 60,
  PACE_BACK = 0.2,
  PACE_SKIP = 4 / 60;
/* How a player was moving as the play before ended, for version 4's run between plays: where his own spot (ownSpot) was
   then ({x, z}) and how fast it moved ([vx, vz], units a game second), the same at any frame rate. The play's own motion
   is taken at its end (end: [{x, z}] his spot in it at its end, and STEP before); what was drawn on top of it (keepApart's
   pushes) over PACE_BACK game seconds that end PACE_SKIP before the play does (the last 4x frame), from the spots
   playFrame keeps (userData.trail: the game clock, where he was drawn, his come-over and the play's spot), and carried on
   for `back` seconds (from the last frame drawn to the play's end). Null if those spots are not where he is now (none
   kept, or he was put down somewhere new). */
const ownPace = (p, own, end, STEP, back) => {
  const t = p.userData.trail,
    L = t ? t.length - 7 : -1,
    // (his own spot then: where he was drawn less his come-over, if it is still on: one called off is his own now)
    on = p.userData.come ? 1 : 0;
  if (L < 7 || Math.hypot(t[L + 1] - on * t[L + 3] - own.x, t[L + 2] - on * t[L + 4] - own.z) > 1e-9)
    return null;
  // (where he was drawn less where the play had him, at a moment of the game clock: between the spots kept)
  const off = when => {
      let k = L - 7;
      while (k > 0 && t[k] > when) k -= 7;
      const c = t[k] < when ? Math.min(1, (when - t[k]) / (t[k + 7] - t[k])) : 0,
        at = j => t[k + j] + (t[k + 7 + j] - t[k + j]) * c;
      return [at(0), at(1) - on * at(3) - at(5), at(2) - on * at(4) - at(6)];
    },
    // (the same stretch of game time at any playback speed: up to the last frame any of them draws before the end)
    [t1, x1, z1] = off(Math.min(t[L], t[L] + back - PACE_SKIP)),
    [t0, x0, z0] = off(t1 - PACE_BACK),
    span = t1 - t0;
  if (!(span > 1e-9)) return null;
  // (the push's own pace: how he was drawn moving less how the play moved him)
  const dx = (x1 - x0) / span,
    dz = (z1 - z0) / span;
  return {
    x: own.x + end[0].x - t[L + 5] + dx * back,
    z: own.z + end[0].z - t[L + 6] + dz * back,
    v: [(end[0].x - end[1].x) / STEP + dx, (end[0].z - end[1].z) / STEP + dz],
  };
};
/* One frame of a version 4 come-over in a play: its state goes on at the moments of COME_H on its reaction's clock (s.back
   and s.grid: the last moment up to `now`, reaction seconds, and the next one after it), toward the offset wanted
   between last frame's and this frame's (tx, tz, taken between them in a straight line, and carried on to the next
   moment), and he is drawn (s.x, s.z) on the straight line between the two, as comeStep moves him. fresh: the wanted
   offset jumped. */
function comeGrid(s, now, tx, tz, fresh, clear = null) {
  const G = s.grid;
  s.fresh ||= fresh;
  const [pt, px, pz] = s.fresh || !s.prev ? [now, tx, tz] : s.prev;
  while (G.t < now - 1e-9) {
    const tg = (G.k + 1) * COME_H,
      w = now > pt ? Math.max(0, (tg - pt) / (now - pt)) : 1,
      // (and kept clear of everyone at that moment: steerClear, clear)
      [ux, uz] = (clear || ((t, x, z) => [x, z]))(tg, px + (tx - px) * w, pz + (tz - pz) * w, G);
    s.back = { x: G.x, z: G.z, vx: G.vx, vz: G.vz, k: G.k, t: G.t };
    comeStep(G, ux, uz, tg - G.t, s.fresh);
    s.fresh = false;
    [G.k, G.t] = [G.k + 1, tg];
  }
  s.prev = [now, tx, tz];
  const B = s.back || G,
    e = Math.max(0, now - B.t);
  [s.x, s.z, s.vx, s.vz] = [B.x + G.vx * e, B.z + G.vz * e, G.vx, G.vz];
}
/* A come-over's wanted offset (tx, tz) kept clear of everyone else on the way (version 4): SPACE.min and 0.15 from each of
   `others` ([{x, z, vx, vz}]: where they are and how they move), and further while he closes on one, by as far as the jog
   needs to stop, as keepApart holds him off them. me: his own spot and pace ({x, z, vx, vz}); c: his come-over now ({x, z,
   vx, vz}). In a play (reactionPlaces) and in the run's plan (comePlan) alike, so he turns before either asks it. */
function steerClear(tx, tz, me, c, others) {
  if (Math.hypot(tx, tz) <= 0.01) return [tx, tz];
  for (const o of others) {
    const ex = me.x + c.x - o.x,
      ez = me.z + c.z - o.z,
      d = Math.hypot(ex, ez);
    if (d > SPACE.min + 4 || d < 1e-6) continue;
    const closing = -(((me.vx + c.vx - o.vx) * ex) / d + ((me.vz + c.vz - o.vz) * ez) / d),
      R = SPACE.min + 0.15 + (closing > 0 ? (closing * closing) / (2 * COME.brake) : 0),
      fx = me.x + tx - o.x,
      fz = me.z + tz - o.z,
      f = Math.hypot(fx, fz);
    if (f < R && f > 1e-6) [tx, tz] = [tx + (fx / f) * (R - f), tz + (fz / f) * (R - f)];
  }
  return [tx, tz];
}
/* How fast a player was drawn moving last frame ([vx, vz], units a game second; Arena drawn, kept by playFrame), at most a
   sprint (a body put down somewhere new has no speed to carry). */
const drawnSpeed = u => {
  const d = u.drawn,
    v = d ? Math.hypot(d.vx, d.vz) : 0,
    k = v > TRANSIT.limit ? TRANSIT.limit / v : 1;
  return d ? [d.vx * k, d.vz * k] : [0, 0];
};

export const playbackMethods = {
  play(event, { replay = false } = {}) {
    this.event = event;
    this.reactions = null;
    this.dropComeOvers();
    this.replaying = replay;
    this.director?.reset();
    this.run++;
    this.playTime = 0;
    this.paused = false;
    this.clipIndex = -1;
    this.presentKey = '';
    this.transit = null;
    this.settling = false;
    for (const p of this.people || []) p.userData.pace = null;
    // Previous saves still replay; old events have no detailed action record. A play with free throws or a turnover is
    // shown as the motion knows it (presentClip); every other play is the engine's own object.
    const shown = event.plays?.length === 2 ? event.plays.map(presentClip) : null;
    this.clips =
      event.plays?.length === 2
        ? shown.every((c, i) => c === event.plays[i])
          ? event.plays
          : shown
        : [
            {
              team: 'home',
              kind: event.three ? 'catch' : 'pullup',
              player: event.player,
              id: event.id,
              jersey: event.jersey || 11,
              lane: 1,
              contest: 'contested',
              outcome: event.points ? 'made' : 'miss',
              points: event.points,
              commentary: event.explanation,
            },
            {
              team: 'away',
              kind: 'pullup',
              player: 'Visitors',
              jersey: 12,
              lane: -1,
              contest: 'contested',
              outcome: event.away ? 'made' : 'miss',
              points: event.away || 0,
              commentary: 'Visitors complete their possession.',
            },
          ];
    // after a steal the stealer already has the ball: the next play starts with him, not with a pass in to him
    // (otherwise he dribbles up the floor and then the ball goes back to the passer)
    if (this.clips[0]?.outcome === 'steal') this.clips[1] = { ...this.clips[1], afterSteal: true };
    // the stoppages a play with the rules' fields brings (its free throws, a turnover's whistle): none for older plays
    this.stop = null;
    const scenes = shown
      ? this.clips.map(c => (c.source ? freeThrowScene(c.source) || deadBallScene(c) : null))
      : null;
    this.stops = scenes?.some(Boolean) ? scenes : null;
    // motion version 3 works each play out once (basketball.js motionOf, a few milliseconds): the first now, as the
    // possession starts, the second while the first plays, so neither lands in the middle of a frame
    const clips = this.clips;
    if ((clips[0]?.v ?? 1) >= 3) {
      motionOf(clips[0]);
      const later = () => this.clips === clips && motionOf(clips[1]);
      if (typeof requestIdleCallback === 'function') requestIdleCallback(later, { timeout: 1500 });
      else setTimeout(later, 200);
    }
  },
  clear() {
    this.endFly();
    this.reactions = null;
    this.dropComeOvers();
    this.transit = null;
    this.settling = false;
    for (const p of this.people || [])
      [p.userData.pace, p.userData.drawn, p.userData.trail] = [null, null, null];
    [this.gameClock, this.drawnAt, this.endClip, this.ended, this.playSpots] = [0, null, null, null, null];
    this.event = null;
    this.replaying = false;
    this.director?.reset();
    this.clips = null;
    [this.stop, this.stops] = [null, null];
    this.playTime = 0;
    this.paused = false;
    this.clipIndex = -1;
    this.ballFrom = null;
    this.focusRing && (this.focusRing.visible = false);
    if (this.people.length === 10) this.cast(this.state?.players.filter(p => p.starter) || []);
  },
  isPlaying() {
    return !!this.event && this.playTime < CLIP_SECONDS * 2;
  },
  presentation() {
    if (!this.event) return null;
    const index = Math.min(1, Math.floor(this.playTime / CLIP_SECONDS)),
      clip = this.clips[index],
      time = Math.min(CLIP_SECONDS, this.playTime - index * CLIP_SECONDS),
      pose = sampleClip(clip, time),
      e = this.event;
    this.presented = { clip, time, pose }; // (playFrame draws this moment too: sampled once)
    if (this.stops) {
      // a play with a stoppage: resolved once its scene has begun (a turnover's play stops before its shot); its free
      // throws count on the board as each one goes through the net (never before the ball), all of them once the scene
      // is over (or never drawn: without WebGL)
      const S = this.stop?.i === index ? this.stop : null,
        resolved = pose.resolved || !!S,
        pending = [0, 1].map(i => {
          const sc = this.stops[i];
          if (sc?.kind !== 'ft' || index > i || this.failed) return 0;
          const s = this.stop?.i === i ? this.stop : null;
          return s ? (s.done ? 0 : sc.madeTotal - madeBy(sc, s.t)) : sc.madeTotal;
        });
      return {
        index,
        clip,
        phase: pose.phase,
        done: !this.isPlaying(),
        ...shownScore(e, index, resolved, pending),
        resolved,
        // the play's free throws are still to be drawn: the play call and the feed keep how they went until the last
        // one is at the rim (src/ui/views/playFeed.js)
        ftAhead: this.stops[index]?.kind === 'ft' && !(S && shotsBy(S.sc, S.t) >= S.sc.att),
        // the Kangs' free throws are over and the visitors' play is on its way (the run to it, then its first moments):
        // the call holds the Kangs' play, how its free throws went included, long enough to read
        ftHeld:
          index === 1 && this.stops[0]?.kind === 'ft' && !resolved && (!!this.transit || time < FT_HELD),
        // (the stoppage being drawn: its kind, the free throws that have reached the rim and the ones through the net)
        stoppage: S && {
          kind: S.sc.kind,
          shots: S.sc.kind === 'ft' ? shotsBy(S.sc, S.t) : 0,
          made: S.sc.kind === 'ft' ? madeBy(S.sc, S.t) : 0,
          done: S.done,
        },
      };
    }
    return {
      index,
      clip,
      phase: pose.phase,
      done: !this.isPlaying(),
      home: e.home - e.points + (index > 0 || pose.resolved ? e.points : 0),
      away: e.visitor - e.away + (index === 1 && pose.resolved ? e.away : 0),
      resolved: pose.resolved,
    };
  },
  /* Broadcast slow motion around a block's contact (so the swat can be seen at any playback speed): the play slows to a
     quarter of the playback speed (and never faster than real time) for about half a second either side, easing in and
     out. 1 otherwise, and with reduced motion. */
  slowMo() {
    if (!this.motion || !this.clips) return 1;
    const i = Math.min(1, Math.floor(this.playTime / CLIP_SECONDS)),
      c = this.clips[i];
    if (c?.outcome !== 'block') return 1;
    const u = (this.playTime - i * CLIP_SECONDS) / CLIP_SECONDS,
      d = Math.abs(u - blockHit(c.kind)) * CLIP_SECONDS, // seconds of play from the contact
      k = Math.max(0, Math.min(1, (d - 0.12) / 0.4)),
      slow = Math.min(0.25, 1 / Math.max(1, this.speed || 1));
    return slow + (1 - slow) * k * k * (3 - 2 * k);
  },
  /* Before a play, if anyone is far from his starting spot (the other end after a basket or a rebound), the play clock waits
    while everyone runs there at a game pace: about 5.5 units a second on average (a run, quicker in the middle of the trip),
    each player at his own distance, the new ball handler dribbling it up. Presentation only: the play itself is unchanged.
    From motion version 4 (of the play the run leads into) it is a run a body can make (motion.js TRANSIT), on the game
    clock (frameDt, as the reactions and keepApart): it lasts as long as the longest trip needs at a body's pace, and
    every trip goes on from the way he was moving (drawn) and comes onto his spot as the play starts, moving as the play
    starts him (each body starts its play on the move). His plan is the path he can follow toward his trip from how he was
    drawn on the last frame (motion.js followPath), and he is drawn following it at no more than a sprint (paced). */
  startTransit(clip, index) {
    if (!this.motion || !this.posed) return false;
    const start = sampleClip(clip, 0).actors,
      RUN = 5.5,
      MAX = 4.2,
      human = (clip.v ?? 1) >= 4,
      STEP = 0.02, // (seconds of the play: how it starts him moving)
      next = human ? sampleClip(clip, STEP).actors : null,
      // version 4: a run is planned from the moment the play before it ended (game seconds: `over` of this frame came after
      // it, and the last frame was drawn `back` before it), so it is the same run whatever frame it starts on. Between the
      // plays of a possession that is this frame's; for a possession's first run, the moment the last one ended, when its
      // last frame was drawn then (else everyone has stood since: from where they stand, as they were drawn moving)
      clock = this.gameClock || 0,
      drawn = this.drawnAt ?? clock - (this.frameDt || 0), // (the game moment last drawn)
      fresh = !index && this.ended?.frame === drawn,
      ended = index
        ? clock - Math.max(0, this.playTime - index * CLIP_SECONDS)
        : fresh
          ? this.ended.at
          : drawn,
      over = human ? clock - ended : 0,
      back = human ? Math.max(0, ended - drawn) : 0,
      // (the play before: everyone's spot in it at its end, and STEP before)
      ends =
        human && (index || fresh) && this.endClip
          ? [CLIP_SECONDS, CLIP_SECONDS - STEP].map(t => sampleClip(this.endClip, t).actors)
          : null;
    let longest = 0;
    this.people.forEach((p, i) => {
      const q = ownSpot(p);
      if (start[i]) longest = Math.max(longest, Math.hypot(start[i].x - q.x, start[i].z - q.z));
    });
    if (longest < 1.5) return false; // close enough: the usual quick ease
    let dur = Math.min(MAX, longest / RUN) + 0.2;
    this.people.forEach((p, i) => {
      const a = start[i],
        q = ownSpot(p),
        d = a ? Math.hypot(a.x - q.x, a.z - q.z) : 0,
        u = p.userData;
      u.from = {
        x: q.x,
        y: p.position.y,
        z: q.z,
        yaw: p.rotation.y,
        t0: 0,
        dur: Math.min(dur - 0.2, Math.max(0.35, d / RUN)),
      };
      u.pace = null;
      if (!human || !a) return;
      // (his own way of moving, as ownSpot: without a come-over's, which goes on on top of his run; as the play before
      // ended: ownPace)
      const e = u.slot != null && ends?.[0][u.slot] ? [ends[0][u.slot], ends[1][u.slot]] : null,
        m = (e && ownPace(p, q, e, STEP, back)) || { x: q.x, z: q.z, v: drawnSpeed(u) };
      Object.assign(u.from, {
        human,
        x: m.x,
        z: m.z,
        v0: m.v,
        v1: [(next[i].x - a.x) / STEP, (next[i].z - a.z) / STEP],
      });
    });
    // version 4: every trip ends as the play starts, and the run lasts as long as the longest needs at a body's pace; the
    // trips, the come-overs on top of them and the ways round each other are planned together (motion.js runPlan)
    let plans = null;
    if (human) {
      const o = clip.team === 'home' ? 0 : 5,
        contacts = sampleClip(clip, 0).contacts || [],
        trips = this.people
          .map(({ userData: { from: f } }, i) => {
            if (!f.human) return null;
            return { a: f, b: start[i], v0: f.v0, v1: f.v1, slot: i, from: f };
          })
          .filter(Boolean),
        // a teammate still coming over to the scorer, or on his way back: his come-over, as the run will draw it on top of
        // his trip (comePlan: towards the scorer on his own trip, at a jog, clear of the others, back on his run before
        // the way in, within what the trip leaves of a body's caps), is planned with it
        comers = () => {
          for (const r of trips) {
            const p = this.people[r.slot],
              re = this.reactions?.find(x => x.comes && x.partner && x.player === p),
              now = p.userData.come,
              // (as it is now: the run's frames go on changing it)
              c = now && { ...now, grid: { ...now.grid }, prev: now.prev && [...now.prev] },
              mate = re && trips.find(q => this.people[q.slot] === re.partner),
              made = new Map(),
              rt0 = clock - over - (c?.t0 ?? re?.t0 ?? 0); // (his reaction's clock as the play before ended)
            r.offset =
              mate || c
                ? T => {
                    if (!made.has(T)) made.set(T, this.comePlan(mate ? re : null, c, r, mate, T, rt0, trips));
                    return made.get(T).at;
                  }
                : null;
            r.plan = r.offset && (T => (r.offset(T), made.get(T)));
          }
        };
      comers();
      dur = runFits(trips, dur);
      // a teammate coming over who cannot be over and back before the next play is called off (trimReactions: game
      // seconds, as the reactions' clock; the run ends on the next play's way in, which he is back before) and goes back
      const kept = this.reactions?.length;
      this.trimReactions(dur - (TRANSIT.lead - 0.5));
      if (this.reactions?.length !== kept) comers();
      plans = new Map();
      for (const r of trips)
        if (r.plan) {
          const P = r.plan(dur);
          r.come = P.at;
          plans.set(this.people[r.slot], P);
        }
      const plan = i => plans.get(this.people[i]),
        // keepApart's gap for two players at a moment of the run (playFrame's): a reaction's two at its PAIR gap, a
        // teammate off his run SPACE.min from everyone, the next play's contacts, its ball handler and his man
        partners = (i, j) => {
          const c = this.people[i].userData.come,
            re = this.reactions?.find(x => x.comes && x.player === this.people[i]);
          return (
            (re?.partner === this.people[j] && (PAIR[re.kind]?.gap ?? SPACE.min)) ||
            (c?.partner === this.people[j] && c.gap) ||
            0
          );
        },
        gaps = new Map(),
        pairGap = (i, j) => {
          const key = i * 10 + j;
          if (!gaps.has(key)) gaps.set(key, partners(i, j) || partners(j, i));
          return gaps.get(key);
        },
        need = (i, j, tau) => {
          const g = pairGap(i, j);
          if (g && g < SPACE.min) return g;
          if (plan(i)?.coming(tau) || plan(j)?.coming(tau)) return SPACE.min;
          return (
            contacts.find(([a, b]) => (a === i && b === j) || (a === j && b === i))?.[2] ??
            ((i === o && j === 5 - o) || (i === 5 - o && j === o)
              ? clip.outcome === 'block'
                ? SPACE.block
                : SPACE.contest
              : SPACE.min)
          );
        };
      // every body's own path toward his trip and come-over (motion.js followPath): from where and how he was drawn on
      // the last frame, at what a body can do, so the plan takes him over as he was (a possession's first run too, its
      // trips from the play's own end: his last frame there may have stopped short) and asks no more of him than he can
      const last = drawn - ended; // (the moment last drawn, seconds of the run)
      for (const r of trips) {
        const u = this.people[r.slot].userData,
          v = drawnSpeed(u),
          p = this.people[r.slot].position;
        r.own = tau => {
          const q = runAt(r.a, r.b, r.v0, r.v1, dur, tau),
            c = r.come?.(tau);
          return [q.x + (c ? c[0] : 0), q.z + (c ? c[1] : 0)];
        };
        r.s0 = { x: p.x, z: p.z, vx: v[0], vz: v[1] };
        r.path = followPath(r.own, r.s0, last, dur);
      }
      runPlan(trips, dur, need, (i, j) => !!pairGap(i, j));
      // and his way round the others on top of it, kept to what he can do too: the plan is that path (motion.js
      // followPath); what it asks of him beyond his trip, his come-over and his detour is his hand-off (from.hand)
      for (const r of trips) {
        const d = r.detour,
          way = d ? tau => detourAt(d, tau) : () => [0, 0],
          path = d
            ? followPath(
                tau => {
                  const [x, z] = r.path(tau),
                    [dx, dz] = way(tau);
                  return [x + dx, z + dz];
                },
                r.s0,
                last,
                dur,
              )
            : r.path;
        r.from.detour = d;
        r.from.hand = tau => {
          const [x, z] = path(tau),
            [ox, oz] = r.own(tau),
            [dx, dz] = way(tau);
          return [x - ox - dx, z - oz - dz];
        };
      }
      for (const p of this.people) if (p.userData.from.human) p.userData.from.dur = dur;
    }
    const b = this.ball.position;
    this.ballFrom = { x: b.x, y: b.y, z: b.z, t0: 0 };
    // (version 4: its clock is the game clock, from the moment the play before ended)
    // (and where everyone was drawn as it began: keepApart's start in it, playFrame)
    this.transit = human
      ? {
          t: over,
          c0: (this.gameClock || 0) - over,
          dur,
          human,
          come: plans,
          start: this.people.map(p => [p.position.x, p.position.z]),
        }
      : { t: 0, dur };
    return true;
  },
  /* Version 4's run between plays and the start of the play after it: where player p is drawn, following where the frame
     puts him (at: keepApart's spot for him) at no more than TRANSIT's sprint, from the way he was drawn moving as the run
     began. */
  paced(p, at) {
    const u = p.userData,
      v = u.pace ? null : drawnSpeed(u),
      // (the spot he followed last frame: where he was drawn, as his plan starts, startTransit)
      s = (u.pace ??= {
        x: p.position.x,
        z: p.position.z,
        vx: v[0],
        vz: v[1],
        tx: p.position.x,
        tz: p.position.z,
      });
    follow(s, at.x, at.z, this.frameDt || 0, TRANSIT, false, true);
    return { x: s.x, z: s.z };
  },
  /* A come-over in a run between plays T seconds long (version 4), worked out at the moments of COME_H on its reaction's
     clock as reactionPlaces draws it in a play (comeGrid): toward his partner on the partner's trip, followed at the jog
     (comeStep), never further off his trip than he can jog back from before the way in; without a reaction (called
     off), back onto his run. re: the reaction (or null); c: his come-over as it is now (or none: a reaction yet to set
     him off); me, mate: the two trips; rt0: his reaction's clock as the play before ended (the run's clock starts there).
     Returns {at(tau): his offset [x, z] tau seconds into the run, coming(tau): off his run then, put(s, tau): his
     come-over state s as it is then, to draw him and go on from after the run}. */
  comePlan(re, c, me, mate, T, rt0, others = []) {
    // (from the last moment of it worked out, and the next one, already set: comeGrid)
    const B0 = c?.back || c?.grid || { x: 0, z: 0, vx: 0, vz: 0, k: 0, t: 0 },
      G = c?.back ? { ...c.grid } : { ...B0 },
      k0 = B0.k,
      from = c?.back ? 2 : 1,
      steps = Math.max(from, Math.ceil((rt0 + T) / COME_H) - k0 + 1),
      S = new Float64Array((steps + 1) * 7), // (x, z, vx, vz, the offset wanted, and when, at each moment)
      put = (k, X) => S.set([X.x, X.z, X.vx, X.vz, X.tx ?? 0, X.tz ?? 0, X.t ?? (k0 + k) * COME_H], k * 7);
    let fresh = !!c && c.on !== !!re && c.grid?.tx != null;
    put(0, { ...B0, tx: c?.prev?.[1], tz: c?.prev?.[2] });
    if (from === 2) put(1, G);
    for (let k = from; k <= steps; k++) {
      const tg = (k0 + k) * COME_H,
        tau = tg - rt0;
      let tx = 0,
        tz = 0;
      // (on top of his trip, no faster than a body has left over it, TRANSIT.carry less the trip's own speed then; and
      // after the hand-off no harder either, carryAccel less the trip's acceleration, but always a little)
      const [p0, p1, p2] = [-COME_H, 0, COME_H].map(d => runAt(me.a, me.b, me.v0, me.v1, T, tau + d)),
        trip = Math.hypot(p2.x - 2 * p1.x + p0.x, p2.z - 2 * p1.z + p0.z) / (COME_H * COME_H),
        caps = {
          limit: Math.min(
            COME.limit,
            Math.max(0.5, TRANSIT.carry - 0.1 - Math.hypot(p2.x - p0.x, p2.z - p0.z) / (2 * COME_H)),
          ),
          brake:
            tau > TRANSIT.handoff
              ? Math.min(COME.brake, Math.max(3, TRANSIT.carryAccel - 0.3 - trip))
              : COME.brake,
        };
      // (never further off his trip than he can jog back from before the way in)
      const most = comeReach(T - tau - TRANSIT.lead - Math.hypot(G.vx, G.vz) / COME.brake);
      if (re) {
        const b = runAt(mate.a, mate.b, mate.v0, mate.v1, T, tau),
          at = reactionPlace(re.kind, tg, re.delay, p1, b, re.reach);
        [tx, tz] = [at.x - p1.x, at.z - p1.z];
        // (never through anyone else on the way, their trips: steerClear)
        const pace = (q, a) => {
          const n = runAt(q.a, q.b, q.v0, q.v1, T, tau + COME_H);
          return { x: a.x, z: a.z, vx: (n.x - a.x) / COME_H, vz: (n.z - a.z) / COME_H };
        };
        [tx, tz] = steerClear(
          tx,
          tz,
          { x: p1.x, z: p1.z, vx: (p2.x - p0.x) / (2 * COME_H), vz: (p2.z - p0.z) / (2 * COME_H) },
          G,
          others.filter(q => q !== me && q !== mate).map(q => pace(q, runAt(q.a, q.b, q.v0, q.v1, T, tau))),
        );
      }
      const l = Math.hypot(tx, tz);
      if (l > most) [tx, tz] = [(tx / l) * most, (tz / l) * most];
      follow(G, tx, tz, tg - S[(k - 1) * 7 + 6], caps, fresh);
      fresh = false;
      put(k, { ...G, tx, tz, t: tg });
    }
    // (tau seconds into the run: the last moment up to then, k, and how far past it)
    const idx = tau => {
        const rt = rt0 + tau;
        let k = Math.max(0, Math.min(steps - 1, Math.floor(rt / COME_H - k0 + 1e-9)));
        if (k > 0 && S[k * 7 + 6] > rt) k--;
        return [k, Math.max(0, Math.min(S[(k + 1) * 7 + 6] - S[k * 7 + 6], rt - S[k * 7 + 6]))];
      },
      // (on the straight line between two moments, as comeStep moves him: at the later one's pace)
      at = tau => {
        const [k, e] = idx(tau),
          q = (k + 1) * 7;
        return [S[k * 7] + S[q + 2] * e, S[k * 7 + 1] + S[q + 3] * e];
      };
    return {
      at,
      coming: tau => {
        const [x, z] = at(tau),
          q = (idx(tau)[0] + 1) * 7;
        return Math.hypot(x, z) > 0.01 || Math.hypot(S[q + 2], S[q + 3]) > 0.05;
      },
      put(s, tau) {
        const [k, e] = idx(tau),
          [x, z] = at(tau),
          [b, q] = [k * 7, (k + 1) * 7],
          span = S[q + 6] - S[b + 6];
        [s.x, s.z, s.vx, s.vz] = [x, z, S[q + 2], S[q + 3]];
        s.back = { x: S[b], z: S[b + 1], vx: S[b + 2], vz: S[b + 3], k: k0 + k, t: S[b + 6] };
        s.grid = {
          x: S[q],
          z: S[q + 1],
          vx: S[q + 2],
          vz: S[q + 3],
          k: k0 + k + 1,
          t: S[q + 6],
          // (comeStep's memory of the offset it followed, and how fast that moved)
          tx: S[q + 4],
          tz: S[q + 5],
          tvx: (S[q + 4] - S[b + 4]) / span,
          tvz: (S[q + 5] - S[b + 5]) / span,
        };
        const w = e / span;
        s.prev = [rt0 + tau, S[b + 4] + (S[q + 4] - S[b + 4]) * w, S[b + 5] + (S[q + 5] - S[b + 5]) * w];
        s.fresh = false;
      },
    };
  },
  /* Everyone drawn by paced is on the spot the frame puts him, moving as it moves him. */
  caughtUp() {
    return this.people.every(p => {
      const s = p.userData.pace;
      return (
        !s || (Math.hypot(s.tx - s.x, s.tz - s.z) < 0.005 && Math.hypot(s.tvx - s.vx, s.tvz - s.vz) < 0.05)
      );
    });
  },
  // Remember where everything is drawn right now; the next poses ease out of it instead of jumping.
  snapshot(t0) {
    if (!this.posed) return;
    this.people.forEach(p => {
      const q = ownSpot(p);
      p.userData.from = { x: q.x, y: p.position.y, z: q.z, yaw: p.rotation.y, t0 };
    });
    const b = this.ball.position;
    this.ballFrom = { x: b.x, y: b.y, z: b.z, t0 };
  },
  blend(from, pose, t) {
    if (!from || !this.motion) return pose;
    const dx = pose.x - from.x,
      dz = pose.z - from.z,
      d = Math.hypot(dx, dz, pose.y - from.y);
    from.dur ??= Math.min(1.35, Math.max(0.3, d / 8));
    const w = Math.max(0, (t - from.t0) / from.dur);
    if (w >= 1 || d < 1e-4) return pose;
    // (version 4's run between plays: a body's trip, motion.js runAt)
    const s = w * w * (3 - 2 * w),
      turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k,
      trip = Math.min(1, d / 2) * Math.sin(w * Math.PI),
      at = from.human ? runAt(from, pose, from.v0, from.v1, from.dur, t - from.t0, from.detour) : null;
    // (and his hand-off: on his plan, the path he can follow, startTransit)
    if (at && from.hand) {
      const [hx, hz] = from.hand(t - from.t0);
      [at.x, at.z] = [at.x + hx, at.z + hz];
    }
    return {
      ...pose,
      x: at ? at.x : from.x + dx * s,
      y: from.y + (pose.y - from.y) * s,
      z: at ? at.z : from.z + dz * s,
      yaw: turn(turn(from.yaw, pose.yaw, s), Math.atan2(dx, dz), trip * 0.9),
      run: Math.max(pose.run, trip),
    };
  },
  /* The moment a play resolves (once per play): who reacts to it (src/reactions.js), kept by player, not by slot, since
     bodies are re-ordered for the next play; the home crowd's cheer; the camera's impact shake. o: the offence's first slot. */
  resolvePlay(clip, o, clipTime = 0) {
    const roles = {
      shooter: this.people[o],
      helper: this.people[o + 1],
      marker: this.people[5 - o],
      winner:
        clip.outcome === 'block' && clip.recovery === 'offense'
          ? this.people[blockPlan(clip, this.releasePoint(clip)).win.i]
          : null,
    };
    // version 4 sends teammates over to the scorer and pairs them up: the ones near him where the play ends (by slot;
    // the five comes after the end), from wherever they are then
    const who = r => (!r ? null : r.role === 'mate' ? this.people[r.slot] : roles[r.role]),
      end = (clip.v ?? 1) >= 4 ? sampleClip(clip, CLIP_SECONDS).actors : null;
    this.reactions = reactionsFor(clip, end && { pos: end, o })
      .map(r => ({
        player: who(r),
        kind: r.kind,
        t: 0,
        delay: r.delay || 0,
        partner: who(r.partner),
        comes: r.role === 'mate', // he goes over to his partner (reactionPlace), this far
        reach: r.reach ?? null,
      }))
      .filter(r => r.player && (!r.partner || r.partner !== r.player));
    // version 4: each reaction's clock is the game clock from the moment the play resolved (between the last frame and
    // this one: found to a thousandth of a frame), whatever the frame rate; t: where that clock is now (a teammate is on
    // his spot then, as he was drawn: his come-over starts there)
    if (end) {
      let lo = Math.max(0, clipTime - (this.frameDt || 0)),
        hi = clipTime;
      for (let k = 0; k < 12 && hi - lo > 1e-6; k++) {
        const mid = (lo + hi) / 2;
        if (sampleClip(clip, mid).resolved) hi = mid;
        else lo = mid;
      }
      for (const r of this.reactions)
        [r.t0, r.t, r.start] = [(this.gameClock || 0) - (clipTime - hi), clipTime - hi, clipTime - hi];
    }
    // the home crowd jumps up for a Kangs basket (longest for a three or a dunk) and for a stop on defence
    const big = SHOTS[clip.kind]?.three || isDunk(clip.kind);
    if (clip.points && clip.team === 'home') this.cheer = big ? 1.6 : 1;
    else if (clip.team === 'away' && (clip.outcome === 'block' || clip.outcome === 'steal')) this.cheer = 1;
    if (isDunk(clip.kind) && clip.points) this.shake = 0.24;
    else if (clip.outcome === 'block') this.shake = 0.18;
  },
  /* Version 4 reactions that bring a teammate over to the scorer (src/reactions.js reactionPlace): his wanted spot (changed
     in place) taken toward his partner's. Returns the pairs [i, j, gap] that keepApart lets come as close as the
     reaction stands them (a chest bump: SPACE.contest). */
  reactionPlaces(wanted) {
    const pairs = [],
      tr = this.transit,
      plans = tr?.human ? tr.come : null,
      // (where the play has everyone a moment d from now, and COME_H on: steerClear's view of them in a play; the play's
      // spots at each moment kept for the next, Arena.playSpots)
      clip = this.clips?.[this.clipIndex],
      clipNow = this.playTime - this.clipIndex * CLIP_SECONDS,
      spots = (this.playSpots = this.playSpots?.clip === clip ? this.playSpots : { clip, at: new Map() }),
      spotsAt = t => {
        const key = Math.round(Math.max(0, Math.min(CLIP_SECONDS, t)) * 1e5);
        if (!spots.at.has(key)) {
          if (spots.at.size > 64) spots.at.clear();
          spots.at.set(key, sampleClip(clip, key / 1e5).actors);
        }
        return spots.at.get(key);
      },
      playAt = d => [spotsAt(clipNow + d), spotsAt(clipNow + d + COME_H)],
      pace = (a, b) => ({ x: a.x, z: a.z, vx: (b.x - a.x) / COME_H, vz: (b.z - a.z) / COME_H });
    this.people.forEach((p, i) => {
      const r = this.reactions?.find(x => x.comes && x.partner && x.player === p),
        j = r ? this.people.indexOf(r.partner) : -1,
        c = p.userData.come;
      if (!r && !c) return;
      // the offset the come-over wants now (none once it is over or called off), followed at a jog (comeStep) at the
      // moments of its reaction's game clock (comeGrid): kept apart from where the play puts him, so the run between plays
      // starts from his own spot (startTransit, snapshot); (the play it started in, and its reaction's clock)
      const s = (p.userData.come ??= {
          x: 0,
          z: 0,
          vx: 0,
          vz: 0,
          clip: this.clipIndex,
          t0: r.t0,
          // (from the frame the play resolved in, where he was drawn on his spot, nothing wanted of him yet)
          on: true,
          prev: [r.start, 0, 0],
          grid: {
            x: 0,
            z: 0,
            vx: 0,
            vz: 0,
            k: Math.floor(r.start / COME_H),
            t: r.start,
            tx: 0,
            tz: 0,
            tvx: 0,
            tvz: 0,
          },
        }),
        fresh = s.on !== !!r && s.grid.tx != null,
        plan = plans?.get(p);
      s.on = !!r;
      if (plan)
        plan.put(s, tr.t); // (version 4's run between plays: as it was planned, startTransit)
      else {
        const now = (this.gameClock || 0) - s.t0,
          at = j >= 0 ? reactionPlace(r.kind, now, r.delay, wanted[i], wanted[j], r.reach) : wanted[i];
        let tx = at.x - wanted[i].x,
          tz = at.z - wanted[i].z;
        // (clear of everyone else on the way at each moment of its grid, where the play has them and as it moves them:
        // steerClear, from the play itself at that moment, so the same at any frame rate)
        const clear =
          j >= 0 && !tr && clip
            ? (tg, ax, az, G) => {
                const [p0, p1] = playAt(tg - now);
                return steerClear(
                  ax,
                  az,
                  pace(p0[i], p1[i]),
                  G,
                  p0.map((q, k) => (k !== i && k !== j ? pace(q, p1[k]) : null)).filter(Boolean),
                );
              }
            : null;
        if (tr) {
          // in a run between plays, never further off his own run than he can jog back from before the next play starts
          // (less the time to stop and turn round if he is moving: his offset's own speed over the jog's braking)
          const most = comeReach(
              tr.dur - tr.t - (tr.human ? TRANSIT.lead : 0.5) - Math.hypot(s.vx, s.vz) / COME.brake,
            ),
            l = Math.hypot(tx, tz);
          if (l > most) [tx, tz] = [(tx / l) * most, (tz / l) * most];
        }
        comeGrid(s, now, tx, tz, fresh, clear);
      }
      wanted[i] = { ...wanted[i], x: wanted[i].x + s.x, z: wanted[i].z + s.z };
      // a pair that stands closer than SPACE.min (the chest bump) keeps that allowance until he is back on his spot
      if (r) [s.partner, s.gap] = [r.partner, PAIR[r.kind]?.gap ?? SPACE.min];
      const k = s.partner ? this.people.indexOf(s.partner) : -1;
      if (k >= 0 && s.gap < SPACE.min) pairs.push([i, k, s.gap]);
      // back on his spot and still: done
      if (!r && Math.hypot(s.x, s.z) < 1e-4 && Math.hypot(s.vx, s.vz) < 1e-3) p.userData.come = null;
    });
    return pairs;
  },
  /* A possession over (play, clear): a come-over still under way stays where it is drawn, and nothing of it is carried
     into the next possession (its start, and the idle gym, take everyone from where they are drawn). */
  dropComeOvers() {
    for (const p of this.people || []) if (p.userData.come) p.userData.come = null;
  },
  /* At the start of the next play: a come-over (and the scorer's half of it) that cannot be over and back before that play
     begins (`avail` seconds of the run between them, 0 without one) is called off; he jogs back to his own run at once. */
  trimReactions(avail) {
    const late = new Set();
    for (const r of this.reactions || [])
      if (
        r.comes &&
        r.t < r.delay + (REACTIONS[r.kind] || 0) + comeTime(r.reach ?? 0) &&
        r.delay + (REACTIONS[r.kind] || 0) - r.t + comeTime(r.reach ?? 0) > avail - 0.4
      )
        late.add(r.player);
    if (late.size) this.reactions = this.reactions.filter(r => !late.has(r.player) && !late.has(r.partner));
  },
  /* Where the ball is drawn in a play (playFrame): the play's ball, but held by the handler (or the stealer) while he is
     still easing into his spot, carried up the floor in the run between plays, on a finish's own path, and scaled with a
     player drawn taller or shorter than his model; passed along an arc when it changes hands (blendBall). o: the
     offence's first slot; fin: the shooter's finish frame (src/finishes.js) or null; tr: the run between plays or null. */
  placePlayBall({ pose, clip, o, clipTime, fin, tr }) {
    // motion version 3: the ball is where its own physics puts it (src/ballsim.js), from where it was as the play began
    if (pose.ballModel === 'physical' && !tr) {
      const b = this.blendBall(pose.ball, clipTime);
      this.ball.position.set(b.x, b.y, b.z);
      // version 4: the dribbled ball drawn clear of the dribbler's legs as he is posed this frame (motion.js clearBall),
      // its offset from the play's ball changing no faster than SELF.ballStep a frame (this.ballClear keeps it)
      clearBall(this.holder, this.ball.position, pose.ballRadius || 0.13, {
        version: this.bodyVersion,
        state: (this.ballClear ??= {}),
        dribbling: !!pose.dribble && !!this.holder,
      });
      return;
    }
    this.ballClear = null; // the version 4 dribble offset (above) starts afresh with the next physical ball
    const u = clipTime / CLIP_SECONDS;
    // While a player is still easing into place the ball stays in his hands (the handler, or the defender after a steal).
    const sm = x => ((x = Math.max(0, Math.min(1, x))), x * x * (3 - 2 * x)),
      off = j => [this.people[j].position.x - pose.actors[j].x, this.people[j].position.z - pose.actors[j].z],
      a = off(o),
      b = off(5 - o),
      st = clip.outcome === 'steal' ? sm((u - 0.27) / 0.09) : 0,
      hold = 1 - sm((u - shotTiming(clip.kind).release + 0.06) / 0.06);
    // in transition the new ball handler dribbles it up the floor (after a short pass to him if it is elsewhere)
    const h = this.people[o],
      hy = h.rotation.y,
      carried = {
        x: h.position.x - Math.cos(hy) * 0.38 + Math.sin(hy) * 0.3,
        y: dribbleAt(this.gait / DRIBBLE.period).ball,
        z: h.position.z + Math.sin(hy) * 0.38 + Math.cos(hy) * 0.3,
      };
    // a ball in the hands of a player drawn taller or shorter than his model is drawn scaled about his feet with him
    // (presentation only: the play's ball is untouched, and the flight starts where it always did)
    const held = {
        x: pose.ball.x + (a[0] + (b[0] - a[0]) * st) * hold,
        y: pose.ball.y,
        z: pose.ball.z + (a[1] + (b[1] - a[1]) * st) * hold,
      },
      k = fin?.ball ? 0 : (h.scale.x - 1) * hold * (1 - st); // a finish scales its own path
    if (k) {
      held.x += (held.x - h.position.x) * k;
      held.y += (held.y - pose.actors[o].y) * k;
      held.z += (held.z - h.position.z) * k;
    }
    if (fin?.ball) {
      held.x = fin.ball[0];
      held.y = fin.ball[1];
      held.z = fin.ball[2];
    }
    const ball = this.blendBall(tr ? carried : held, tr ? tr.t : clipTime);
    this.ball.position.set(ball.x, ball.y, ball.z);
  },
  /* A play's stoppage begins (playFrame), t seconds into it: free throws (src/freeThrows.js freeThrowFrame) or a
     turnover's whistle (deadBallFrame). Everyone starts it from where he is drawn, moving as he was; whatever was left of
     the play's reactions stops. */
  startScene(i, sc, t = 0) {
    const ppl = this.people,
      b = this.ball.position;
    this.stop = {
      i,
      sc,
      t,
      done: false,
      spacing: {},
      start: ppl.map(p => {
        const [vx, vz] = drawnSpeed(p.userData);
        return { x: p.position.x, z: p.position.z, vx, vz, yaw: p.rotation.y };
      }),
      ball: { x: b.x, y: b.y, z: b.z },
      holder: this.holder ? ppl.indexOf(this.holder) : -1,
      version: this.bodyVersion || 0,
    };
    // the ball goes to the shooter as everyone walks to his place; with Auto's camera, which cuts to the free-throw
    // angle (src/director.js; the classic one, arena/cameras.js autoDirector), the walk starts nearer the places, as a
    // broadcast cuts past it (freeThrows.js cutStart)
    if (sc.kind === 'ft') {
      this.ballFrom = { x: b.x, y: b.y, z: b.z, t0: 0, dur: 0.55 };
      if (this.motion && this.mode === 'auto') this.stop.from = cutStart(sc, this.stop.start);
    }
    this.reactions = null;
    this.dropComeOvers();
    [this.transit, this.settling] = [null, false];
    for (const p of ppl) p.userData.pace = null;
    // the home crowd likes a visitors' turnover
    if (sc.kind === 'whistle' && sc.team === 'away') this.cheer = 1;
  },
  /* A stoppage over: the play clock goes on to the next play (or the possession ends, the gym held where the scene left
     it); the run to the next play starts from where everyone is drawn. */
  endScene() {
    const S = this.stop,
      over = S.t - S.sc.duration;
    [S.t, S.done] = [S.sc.duration, true];
    this.playTime = (S.i + 1) * CLIP_SECONDS;
    if (S.i === 1) this.ended = { at: (this.gameClock || 0) - over, frame: this.gameClock || 0 };
  },
  /* One frame of a stoppage (playFrame): everyone where the scene puts him (kept apart; the player with the ball never
     pushed), the shooter's hands on his shot, the ball, the nets, the score as drawn so far, and onPresentation. */
  sceneFrame(dt) {
    const S = this.stop,
      sc = S.sc,
      o = sc.o,
      still = !this.motion,
      f =
        sc.kind === 'ft'
          ? freeThrowFrame(sc, S.t, S.start, { still, from: S.from || S.start })
          : deadBallFrame(sc, S.t, S.start, { ball: S.ball, holder: S.holder, still });
    this.ballPhysical = false;
    this.bodyVersion = S.version;
    this.dribble = f.dribble || dribbleAt(this.gait / DRIBBLE.period);
    this.dribbleHand = this.dribble.hand;
    this.holder = f.holder >= 0 ? this.people[f.holder] : null;
    const ease = still ? 1 : this.paused ? 0 : 1 - Math.exp(-dt * this.speed * 22),
      kept = keepApart(S.spacing, f.actors, {
        pinned: new Set([f.holder >= 0 ? f.holder : o]),
        dt: still ? 0 : this.frameDt,
      }),
      sh = this.people[o],
      scale = sh.scale.x,
      feet = (this.shooterFeet ??= new THREE.Vector3()).set(kept[o].x, 0, kept[o].z);
    f.actors.forEach((a, i) => {
      const q = { ...a, x: kept[i].x, z: kept[i].z };
      if (i === o && f.shotHands) q.perform = this.shotPerform(f.shotHands, feet, scale);
      this.posePlayer(this.people[i], q, this.gait, ease);
    });
    // the ball: in the shooter's hands it is drawn scaled with a player drawn taller or shorter than his model (as a
    // play's is), down to his own size by the release; the first one comes to him on a pass from wherever it was
    let b = f.ball;
    const a0 = sc.kind === 'ft' ? sc.attempts[f.shot] : null,
      k =
        a0 && f.holder === o && !f.dribble && scale !== 1
          ? (scale - 1) * (1 - smooth01((S.t - a0.release + 0.25) / 0.25))
          : 0;
    if (k) b = { x: b.x + (b.x - feet.x) * k, y: b.y * (1 + k), z: b.z + (b.z - feet.z) * k };
    if (sc.kind === 'ft') b = this.blendBall(b, S.t);
    this.ball.position.set(b.x, b.y, b.z);
    this.spinBall(f.flying);
    this.nets.forEach(n => (n.mesh.rotation.y = n.side === sc.dir ? f.net : 0));
    this.trail.forEach(d => (d.visible = false));
    this.focusRing.visible = true;
    this.focusRing.position.x = sh.position.x;
    this.focusRing.position.z = sh.position.z;
    const presentation = this.presentation();
    this.score(presentation.home, presentation.away, presentation.index, presentation.resolved);
    // how fast everyone is drawn moving, for the run to the next play (startTransit); the play's own record of where it
    // had them (trail, endClip) does not reach past a stoppage
    const step = this.frameDt || 0;
    for (const p of this.people) {
      const d = (p.userData.drawn ??= { x: p.position.x, z: p.position.z, vx: 0, vz: 0 });
      if (step > 0) [d.vx, d.vz] = [(p.position.x - d.x) / step, (p.position.z - d.z) / step];
      [d.x, d.z] = [p.position.x, p.position.z];
      p.userData.trail = null;
    }
    [this.drawnAt, this.endClip] = [this.gameClock, null];
    const st = presentation.stoppage,
      key = `${presentation.index}|${sc.kind}|${st.shots}|${st.made}|${presentation.ftAhead}|${presentation.done}`;
    if (key !== this.presentKey) {
      this.presentKey = key;
      this.onPresentation?.(presentation);
    }
  },
  /* One frame of a play (frame): the play clock and the run between plays (transit), the cast re-ordered for each play,
     every player's pose (the play's spot kept apart, a finish, an action, a reaction), the ball, its trail and the nets,
     the score, the reactions and the crowd when the play resolves, and onPresentation for the UI. */
  playFrame(dt) {
    // the game clock (game seconds: frameDt, the playback speed and slow motion): version 4's reactions and its run
    // between plays keep time by it
    this.gameClock = (this.gameClock || 0) + (this.frameDt || 0);
    for (const r of this.reactions || []) if (r.t0 != null) r.t = this.gameClock - r.t0;
    // Between clips the play clock waits while everyone runs to the next play at a game pace (see startTransit); during a
    // stoppage (startScene) it waits for the scene.
    if (!this.paused) {
      const tr = this.transit,
        S = this.stop;
      if (S && !S.done && S.i === this.clipIndex) {
        S.t += dt * this.speed;
        if (S.t >= S.sc.duration) this.endScene();
      } else if (tr) {
        // (version 4: on the game clock, the reactions' and keepApart's: in slow motion too)
        if (tr.human) tr.t = this.gameClock - tr.c0;
        else tr.t += dt * this.speed;
        if (tr.t >= tr.dur) {
          this.transit = null;
          this.people.forEach(p => (p.userData.from = null));
          const b = this.ball.position;
          this.ballFrom = { x: b.x, y: b.y, z: b.z, t0: 0 };
          // version 4: the play starts where the run leaves off (its clock takes the part of this frame after the run), and
          // anyone not quite on its path yet catches up with it at the run's pace (paced, until caughtUp)
          if (tr.human) [this.playTime, this.settling] = [this.playTime + tr.t - tr.dur, true];
        }
      } else {
        const was = this.playTime,
          to = this.playTime + dt * this.speed * this.slowMo();
        this.playTime = Math.min(CLIP_SECONDS * 2, to);
        // the play being drawn reaches its stoppage: the play clock holds there while the scene plays
        const i = this.clipIndex,
          sc = this.stops?.[i];
        if (sc && this.stop?.i !== i && to >= i * CLIP_SECONDS + sc.at) {
          this.playTime = i * CLIP_SECONDS + sc.at;
          this.startScene(i, sc, to - this.playTime);
        }
        // (the moment the possession's last play ended, on the game clock, and the frame it ended in: version 4's next run)
        if (was < CLIP_SECONDS * 2 && this.playTime >= CLIP_SECONDS * 2)
          this.ended = { at: (this.gameClock || 0) - (to - CLIP_SECONDS * 2), frame: this.gameClock || 0 };
      }
    }
    // a stoppage is drawn by its own frame, and the last one of a possession holds where it ended
    if (this.stop && this.stop.i === Math.min(1, Math.floor(this.playTime / CLIP_SECONDS)))
      return this.sceneFrame(dt);
    let presentation = this.presentation(),
      clip = presentation.clip,
      index = presentation.index,
      clipTime = Math.min(CLIP_SECONDS, this.playTime - index * CLIP_SECONDS);
    // New clip: re-order bodies (never re-dress them) so the clip's defender is people[0], then ease everyone from where they stand.
    if (index !== this.clipIndex) {
      this.spacing = {}; // bodies are re-ordered for the new play; it starts from where everyone is drawn
      this.clipIndex = index;
      this.settling = false;
      const lineup = this.event.lineup || this.state?.players.filter(p => p.starter) || [];
      let home = [...lineup];
      if (index === 1 && clip.defenderId !== undefined)
        home.sort((a, b) => (a.id === clip.defenderId ? -1 : b.id === clip.defenderId ? 1 : 0));
      this.cast(home, true);
      this.castVisitors();
      this.trail.forEach(d => (d.visible = false));
      if (this.startTransit(clip, index)) {
        this.playTime = index * CLIP_SECONDS;
        clipTime = 0;
        presentation = this.presentation();
      } else this.snapshot(clipTime);
      // version 4: a teammate coming over is back on his own spot before the next play starts (game seconds, as the
      // reactions' clock; version 4's run trims them itself, as it plans them: startTransit)
      const tr = this.transit;
      if (!tr?.human) this.trimReactions(tr ? tr.dur : 0);
    } else if (this.motion !== this.blendMotion) this.snapshot(clipTime);
    this.blendMotion = this.motion;
    // (as a rule the moment presentation() sampled this frame: basketball.js sampleClip is pure, so once is enough)
    const when = this.motion ? clipTime : presentation.resolved ? CLIP_SECONDS : 0,
      seen = this.presented,
      pose = seen?.clip === clip && seen.time === when ? seen.pose : sampleClip(clip, when);
    // the play's motion version for the bodies (motion.js: from version 4 they keep out of themselves); older plays none
    this.bodyVersion = pose.bodyVersion || 0;
    if (!this.transit) {
      // in a play the hand keeps the play's beat; motion version 3 dribbles a real bounce (src/ballsim.js) and says
      // where the hand is
      this.dribble = pose.dribble ?? dribbleAt(pose.bounce);
      this.dribbleHand = this.dribble.hand;
      // and who has the ball (version 3 knows; the old plays leave Arena.frame's guess, the nearest player)
      if (pose.holder !== undefined) this.holder = pose.holder >= 0 ? this.people[pose.holder] : null;
    }
    this.ballPhysical = !this.transit && pose.ballModel === 'physical';
    const o = clip.team === 'home' ? 0 : 5,
      ease = !this.motion ? 1 : this.paused ? 0 : 1 - Math.exp(-dt * this.speed * 22);
    const tr = this.transit;
    // where the play wants everyone, then personal space (motion.js keepApart): about 3 ft apart, going round each other
    // instead of through; the ball handler is never pushed, and the defender contesting him may come a little closer
    const wanted = pose.actors.map((p, i) =>
        this.blend(
          this.people[i].userData.from,
          tr ? { ...p, arms: i === o ? 'dribble' : 'run' } : p,
          tr ? tr.t : clipTime,
        ),
      ),
      pairs = this.reactionPlaces(wanted),
      // a teammate coming over keeps SPACE.min from everyone through the play he started in and the run after it, until
      // he is back on his own run (offset and its speed next to nothing: the end of the run is the next play's own way in);
      // once the next play starts, its own allowances (a contest, a screen) hold again
      coming = p => {
        const c = p.userData.come;
        return (
          !!c &&
          (Math.hypot(c.x, c.z) > 0.01 || Math.hypot(c.vx, c.vz) > 0.05) &&
          (!!this.transit || c.clip === this.clipIndex)
        );
      },
      mk = 5 - o,
      // (version 4's run between plays: where the plan eases a pair's allowance, so does keepApart, as motion.js planEase
      // says: as the run starts toward how far apart the play before left them, on the way in toward how far apart the
      // plan has them, never below PLAN.body, and a reaction's two not at the start. It backs the plan up and holds the
      // body-width line wherever the plan does not)
      [ks, kw] = tr?.human ? planEase(tr.t, tr.dur) : [0, 0],
      // (a reaction's two: never eased at the start)
      tight = new Set(
        ks
          ? this.people.flatMap((p, i) => {
              const k = this.people.indexOf(p.userData.come?.partner);
              return k >= 0 ? [i * 10 + k, k * 10 + i] : [];
            })
          : [],
      ),
      eased = (i, j, g) => {
        if (!ks && !kw) return g;
        const [a, b] = [tr.start[i], tr.start[j]],
          s = tight.has(i * 10 + j)
            ? g
            : g + (Math.min(g, Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), PLAN.body)) - g) * ks,
          d = kw ? Math.hypot(wanted[i].x - wanted[j].x, wanted[i].z - wanted[j].z) : 0;
        return kw ? s + (Math.min(s, Math.max(d, PLAN.body)) - s) * kw : s;
      },
      spaced = keepApart((this.spacing ??= {}), wanted, {
        pinned: new Set([o]),
        dt: this.motion ? this.frameDt : 0,
        // (version 4's run between plays: over a few frames, and none by its end, on the next play's own way in)
        pace: tr?.human ? TRANSIT.keep : null,
        fade: tr?.human ? smooth01((tr.t - tr.dur + TRANSIT.lead) / TRANSIT.lead) : 0,
        // motion version 3 keeps players apart itself and says which pairs may come closer (pose.contacts: a contest,
        // a block, a steal's reach, a screen); this frame-by-frame push only covers the ease from the last play's spots
        // (a teammate coming over to the scorer is not in the play's contacts: he keeps his distance from everyone, so no
        // allowance runs out under him when the next play starts)
        gap: (i, j) =>
          eased(
            i,
            j,
            pairs.find(([a, b]) => (a === i && b === j) || (a === j && b === i))?.[2] ??
              (coming(this.people[i]) || coming(this.people[j])
                ? SPACE.min
                : pose.contacts?.find(([a, b]) => (a === i && b === j) || (a === j && b === i))?.[2]) ??
              ((i === o && j === mk) || (i === mk && j === o)
                ? clip.outcome === 'block'
                  ? SPACE.block
                  : SPACE.contest
                : SPACE.min),
          ),
      }),
      // version 4's run between plays and the start of the play after it: everyone drawn where a body can be (paced)
      kept = tr?.human || this.settling ? spaced.map((k, i) => this.paced(this.people[i], k)) : spaced;
    if (this.settling && (this.caughtUp() || clipTime > 1)) {
      this.settling = false;
      for (const p of this.people) p.userData.pace = null;
    }
    // a jump shooter's arms take the shot's form (basketball.js shotHands: the title jumper's), his legs their own jump
    const feet = (this.shooterFeet ??= new THREE.Vector3()).set(kept[o].x, pose.actors[o].y, kept[o].z),
      shooterArms =
        pose.shotHands && !tr ? this.shotPerform(pose.shotHands, feet, this.people[o].scale.x) : null,
      blockerArm = pose.blockHands && !tr ? this.shotPerform(pose.blockHands, null, 1, 0.9) : null; // spread hands swat
    // a finish at the rim (src/finishes.js): the shooter's hands, body, legs in the air, turn, the euro's side step, the
    // dunk's elevation and rim hang, and the ball on the finish's path; the putback's dip and two-hand rise
    const rel = !tr ? this.releasePoint(clip) : null,
      sh = this.people[o],
      fin = rel
        ? finishFrame(
            clip,
            clipTime,
            { x: kept[o].x, z: kept[o].z, yaw: pose.actors[o].yaw, y: pose.actors[o].y, scale: sh.scale.x },
            pose.ball,
            rel,
          )
        : null,
      pb = rel ? putbackFrame(clip, clipTime, rel) : null,
      // passes, catches, steals, rebounds and contests (src/actions.js), one per player at most
      acts = new Map();
    if (!tr) for (const a of actionFrames(clip, clipTime, pose)) if (!acts.has(a.actor)) acts.set(a.actor, a);
    this.finish = fin;
    wanted.forEach((w, i) => {
      const f = i === o ? fin : null,
        q = {
          ...w,
          x: kept[i].x + (f?.shift?.[0] || 0),
          y: w.y + (f?.lift || 0),
          z: kept[i].z + (f?.shift?.[2] || 0),
          ...(i === o && shooterArms ? { perform: shooterArms } : {}),
          ...(i === mk && blockerArm ? { perform: blockerArm } : {}),
        };
      const act = acts.get(i);
      if (act && !f && !(i === mk && blockerArm) && !(pb && i === pb.actor)) {
        q.perform = this.finishPerform(act);
        q.y += act.lift || 0;
        if (act.legs) q.airLegs = act.legs;
        if (act.arms) q.arms = act.arms;
      }
      // version 4: the ball handler's body performs the change of hands the play's ball makes (src/moves/stage.js)
      if (!q.perform && !tr && pose.changes) {
        const P = this.people[i],
          cp = changePerform(
            pose.changes,
            i,
            clipTime,
            { x: q.x, z: q.z, yaw: P.rotation.y },
            P.scale.x,
            this.ball.position,
          );
        if (cp) q.perform = cp;
      }
      // a reaction to the last play (src/reactions.js), when nothing else is moving his arms: it plays over his jog
      // (version 4: a player can have two, one after the other: the scorer's own moment, then the five with a teammate)
      if (!q.perform)
        for (const re of this.reactions || []) {
          if (re.player !== this.people[i]) continue;
          const P = this.people[i],
            pp = re.partner?.position,
            rf = reactionFrame(
              re.kind,
              re.t - re.delay,
              { x: q.x, z: q.z, y: q.y, yaw: P.rotation.y, scale: P.scale.x },
              pp ? { x: pp.x, z: pp.z, y: pp.y, scale: re.partner.scale.x } : null,
            );
          if (!rf) continue;
          q.perform = this.finishPerform(rf);
          if (rf.face != null) q.yaw = mixAngle(q.yaw, rf.face, rf.weight); // the two turn to each other
          q.y += rf.lift || 0;
          break;
        }
      if (f)
        Object.assign(q, {
          perform: this.finishPerform(f),
          yawAdd: f.yaw,
          airLegs: f.legs,
          airLead: f.legSide,
        });
      if (pb && i === pb.actor)
        Object.assign(q, {
          perform: this.finishPerform({ body: pb.body }),
          airLegs: pb.legs,
          airLead: 'R',
        });
      this.posePlayer(this.people[i], q, this.gait, ease);
    });
    this.placePlayBall({ pose, clip, o, clipTime, fin, tr });
    this.spinBall(pose.flying);
    this.focusRing.visible = true;
    this.focusRing.position.x = this.people[o].position.x;
    this.focusRing.position.z = this.people[o].position.z;
    this.nets.forEach(n => (n.mesh.rotation.y = n.side === (clip.team === 'home' ? 1 : -1) ? pose.net : 0));
    const flight = pose.flying ? flightPath(clip) : null; // the shot's parabola (no re-sampling of the play)
    this.trail.forEach((d, i) => {
      d.visible = this.motion && !!flight;
      if (d.visible) {
        const previous = flight(Math.max(0, clipTime - i * 0.025));
        d.position.set(previous.x, previous.y, previous.z);
      }
    });
    this.score(presentation.home, presentation.away, presentation.index, presentation.resolved);
    // how fast everyone is drawn moving (units a game second): what version 4's run between plays starts from
    const k = this.frameDt || 0;
    for (const p of this.people) {
      const d = (p.userData.drawn ??= { x: p.position.x, z: p.position.z, vx: 0, vz: 0 });
      if (k > 0) [d.vx, d.vz] = [(p.position.x - d.x) / k, (p.position.z - d.z) / k];
      [d.x, d.z] = [p.position.x, p.position.z];
    }
    // and where everyone is drawn, his come-over and the play's spot for him at the game clock, for the last few tenths of
    // a second, and his place in the play (version 4's run between plays: ownPace)
    this.people.forEach((p, i) => {
      const c = p.userData.come,
        at = tr ? ownSpot(p) : pose.actors[i],
        t = (p.userData.trail ??= []),
        e = [p.position.x, p.position.z, c?.x || 0, c?.z || 0, at.x, at.z];
      if (k > 0 || !t.length) t.push(this.gameClock, ...e);
      else t.splice(t.length - 6, 6, ...e);
      // (what is older than twice PACE_BACK goes, a few at a time)
      if (t[0] < this.gameClock - 2 * PACE_BACK && t.length > 70) {
        let k = 0;
        while (k < t.length - 14 && t[k] < this.gameClock - 2 * PACE_BACK) k += 7;
        t.splice(0, k);
      }
      p.userData.slot = i;
    });
    [this.drawnAt, this.endClip] = [this.gameClock, tr ? null : clip];
    const impact = `${this.run}|${index}`;
    for (const r of this.reactions || []) if (r.t0 == null) r.t += this.frameDt || 0;
    if (presentation.resolved && this.impactKey !== impact) {
      this.impactKey = impact;
      this.resolvePlay(clip, o, clipTime);
    }
    // (a possession with stoppages: also when the call stops holding the Kangs' free throws)
    const key = `${index}|${pose.phase}|${presentation.resolved}|${presentation.done}${this.stops ? `|${presentation.ftHeld}` : ''}`;
    if (key !== this.presentKey) {
      this.presentKey = key;
      this.onPresentation?.(presentation);
    }
  },
};
