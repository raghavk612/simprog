// A sport's title reel on its stage: the match scene's stadium and field (./match.js), with one of ours doing his
// signature moves on it in place of the play (./reel.js says what a reel is; the sport's stage/tricks.js has its
// tricks). Only the title shows it: on Home and Overview the scene's own play runs as before.
//
// One clock. A trick is read at one moment of its own time (`u` of the way through it: the reel's ramp only says how
// fast that time is shown), and everything in the picture is of that moment: where each player is, his pose, and
// the ball. Nothing reads the page's clock, so a stride covers the ground it is drawn over however slow the beat.
//
// A trick that is a compiled scene (it carries `perf`: ../motion) is played by a performer (./perform.js): the
// scene has every foot on its footstep and the ball on the boot, a player's root carries only where he is and the
// way he faces, and a man who is down is laid on the turf by ./ground.js on his own skin. Reduce motion and Low
// graphics get one still frame: the reel's chosen moment, with no whip and no ramp.
import * as THREE from 'three';
import { applyPose } from '../motion/index.js';
import { buildAthlete, blobShadow } from './athlete.js';
import { aim } from './camera.js';
import { grounding } from './ground.js';
import { teamPalettes } from './kit.js';
import { nextOpponent } from './match.js';
import { buildPerformer } from './perform.js';
import { reelOrder, reelAt, shotCamera, toField, facingOf, warp } from './reel.js';
import { showReel, hideReel } from './reelOverlay.js';

const ROLES = ['hero', 'mate', 'd1', 'd2', 'keeper'];
const OURS = ['hero', 'mate'];
const NUMBERS = { hero: 10, mate: 12, d1: 4, d2: 5, keeper: 1 };
const FOLLOW_PER_S = 7; // how fast the camera's aim catches up with him inside a shot
const LONG_AGO = 60; // seconds into a shot at which nothing of its cut is left: a still frame
const BLOB_Y = 0.012; // a soft shadow lies this far over the turf
const CATCH_S = 0.1; // LEGACY (see place): a caught ball settles into the hand over this long

/** The player the reel is about, from the save: the name and number on the lower third. `positions` are the ones who
 *  would do these moves, best first; null before a season. */
export function reelStar(state, positions) {
  const players = (state?.players ?? []).filter(p => p?.name);
  for (const pos of positions) {
    const found = players
      .filter(p => p.pos === pos)
      .sort((a, b) => (b.ovr ?? b.skill ?? 0) - (a.ovr ?? a.skill ?? 0))[0];
    if (found) return { name: found.name, number: found.number ?? null };
  }
  return null;
}

/**
 * Wraps a match scene with the sport's reel.
 * @param {object} base buildMatchScene's scene
 * @param {object} o
 * @param {string} o.sport its id: the tricks' names are <sport>.skills.name.<key>
 * @param {string[]} o.keys every trick it has; o.trick(key) builds one
 * @param {string[]} o.showcase the run for a team that has learned none; o.finishers how a run may end
 * @param {{ key: string, r: number }} o.still the moment a still frame shows
 * @param {(actor: object, palettes: object, index: number) => object} o.lookOf a player's kit
 * @param {() => object} o.makeBall the sport's ball
 * @param {string[]} o.positions who does the moves, for the name on the lower third
 * @param {(dents: object | null) => void} [o.dent] what a trick's ball does to the field: called every frame of the
 *   reel with the trick's `net(u)` (soccer's goal nets, pushed out by a finish), or null for a trick without one
 */
export function withReel(
  base,
  { sport, keys, trick, showcase, finishers, still: freeze, lookOf, makeBall, positions, dent },
) {
  const { scene, camera } = base,
    group = new THREE.Group(), // the reel's players and its ball; for a compiled trick, that trick's own frame
    ball = makeBall(),
    aimAt = new THREE.Vector3(),
    was = new THREE.Vector3(),
    hand = new THREE.Vector3(),
    dir = new THREE.Vector3(),
    shows = new Map(); // a compiled trick's performer, made the first time the trick is shown
  group.name = 'reel';
  group.visible = false;
  group.add(ball.mesh);
  scene.add(group);
  let rigs = null,
    opponent = null,
    learned = '',
    run = [],
    star = null,
    clock = 0,
    lastCut = 0,
    roll = 0,
    wasFree = false, // LEGACY: the ball was in the air (or at a foot) on the frame before
    caught = CATCH_S, // LEGACY: seconds since it came to a hand
    moment = 0, // the trick's own time at the frame before, in seconds
    sun = null;

  // The reel's players in the two teams' colours: built again when the opponent changes.
  function dress(name, number) {
    if (rigs) for (const r of Object.values(rigs)) group.remove(r.root);
    shows.clear();
    const palettes = teamPalettes(name);
    rigs = Object.fromEntries(
      ROLES.map((role, i) => {
        const team = OURS.includes(role) ? 'kangs' : 'opponent',
          rig = buildAthlete(
            lookOf(
              {
                team,
                number: role === 'hero' ? number : NUMBERS[role],
                keeper: role === 'keeper',
                id: `reel-${role}`,
              },
              palettes,
              i + 3,
            ),
          );
        rig.blob = blobShadow();
        rig.root.add(rig.blob);
        rig.root.name = `reel-${role}`;
        rig.root.rotation.order = 'YXZ'; // the way he faces first: all a compiled trick ever turns his root by
        group.add(rig.root);
        return [role, rig];
      }),
    );
  }
  function setRun(state) {
    const tree = (state?.sport === sport && Array.isArray(state.skills) ? state.skills : []).filter(k =>
        keys.includes(k),
      ),
      id = tree.join();
    if (run.length && id === learned) return;
    learned = id;
    run = reelOrder({ all: keys, learned: tree, showcase, finishers }).map(trick);
    shows.clear();
    clock = 0;
    lastCut = 0;
  }
  // What the match scene keeps to itself: its cast (hidden while the reel plays), its dip to black and its sun.
  function takeOver(on) {
    for (const name of ['cast']) {
      const found = scene.getObjectByName(name);
      if (found) found.visible = !on;
    }
    group.visible = on;
    if (!on) return;
    const black = camera.getObjectByName('fader');
    if (black) black.visible = false;
    sun ??= scene.getObjectsByProperty('isDirectionalLight', true).find(l => l.castShadow) ?? null;
  }

  // A compiled trick at `u` of it (the trick's own time, `dt` seconds on from the frame before: a frame whose span
  // holds a contact shows the contact). The group is the trick's frame on the field; the performer puts everyone
  // and the ball in it. Returns where the hero is on the field.
  function perform(tr, u, dt, low) {
    const { perf } = tr;
    let show = shows.get(tr);
    if (!show) {
      const cast = perf.actors.map(actor => rigs[actor.id]);
      show = { cast, hero: perf.byId.get('hero') ?? perf.actors[0], performer: null };
      show.performer = buildPerformer({ perf, rigs: cast, ball, blobs: cast.map(rig => rig.blob) });
      shows.set(tr, show);
    }
    group.position.set(tr.at[0], 0, tr.at[1]);
    group.rotation.y = tr.facing;
    for (const role of ROLES) {
      const rig = rigs[role],
        on = show.cast.includes(rig);
      rig.root.visible = on;
      if (!on) continue;
      rig.root.rotation.set(0, 0, 0); // his root carries his heading only (the performer sets it)
      rig.blob.visible = low;
    }
    const frame = show.performer.frame(u * perf.duration, dt),
      hero = frame.actors[show.hero.index];
    return toField(tr, [hero.z, 0, hero.x]);
  }

  // LEGACY, until the last trick is a compiled scene (then this function goes, with `roll`, `was`, `hand`, `wasFree`,
  // `caught`, CATCH_S and `rig.lie`): a trick written as keyed places and drawn poses (./reel.js placeAt, poseAt).
  // Each player's root is placed, lifted and tipped as the trick says, his pose is the trick's at the same moment
  // `u` of it, and ./ground.js lays a man who is tipped onto the turf on it. `stepS` is this frame's seconds.
  // Returns where the hero is on the field.
  function place(tr, u, stepS, low) {
    const placed = {},
      t = u * tr.seconds,
      everyone = [{ role: 'hero', ...tr.hero }, ...(tr.others ?? [])];
    group.position.set(0, 0, 0);
    group.rotation.y = 0;
    for (const role of ROLES) rigs[role].root.visible = everyone.some(who => who.role === role);
    for (const who of everyone) {
      const rig = rigs[who.role],
        p = { rise: 0, pitch: 0, roll: 0, ...who.place(u) },
        [x, , z] = toField(tr, [p.f, 0, p.s]);
      placed[who.role] = p;
      rig.root.position.set(x, p.rise, z);
      rig.root.rotation.set(p.pitch, facingOf(tr, p.yaw), p.roll);
      applyPose(rig.joints, who.pose(u, t));
      (rig.lie ??= grounding(rig))(); // the turf is solid: a man tipped onto it lies on it (./ground.js)
      rig.blob.position.y = BLOB_Y;
      rig.blob.visible = low && !p.rise;
    }
    const b = tr.ball(u, placed);
    was.copy(ball.mesh.position);
    if (b.held) {
      // in his hand: the middle of his right palm, pointed the way he faces
      const rig = rigs[b.held];
      rig.root.updateMatrixWorld(true);
      const palm = rig.joints.rArm.elbow.getObjectByName('rHand');
      if (palm) palm.getWorldPosition(hand);
      else hand.copy(rig.root.position).setY(1.1);
      hand.y += ball.radius * 0.4;
      // a ball caught comes to the hand over a moment: its flight ends near it, not on it
      caught = wasFree ? 0 : caught + stepS;
      ball.mesh.position.copy(
        caught < CATCH_S ? was.lerp(hand, Math.min(1, stepS / (CATCH_S - caught))) : hand,
      );
      wasFree = false;
      const h = rig.root.rotation.y;
      ball.fly([Math.sin(h), 0.25, Math.cos(h)], 0);
    } else {
      wasFree = true;
      ball.mesh.position.set(...toField(tr, b));
      dir.copy(ball.mesh.position).sub(was);
      const moved = dir.length();
      roll += Math.min(0.6, moved) * 6;
      ball.fly(
        moved > 1e-4 && moved < 2 ? dir.toArray() : [Math.sin(tr.facing), 0, Math.cos(tr.facing)],
        roll,
      );
    }
    const hero = rigs.hero.root.position;
    return [hero.x, 0, hero.z]; // the spot he is over: a leap rises through the picture, the camera does not follow it
  }

  return {
    scene,
    camera,
    stillAt: base.stillAt,
    setContext(ctx = {}) {
      base.setContext?.(ctx);
      const state = ctx.state ?? null,
        name = nextOpponent(state),
        who = reelStar(state, positions);
      if (!rigs || name !== opponent || (who?.number ?? null) !== (star?.number ?? null))
        dress(name, who?.number ?? NUMBERS.hero);
      opponent = name;
      star = who;
      setRun(state);
    },
    repaint: () => base.repaint?.(),
    frame(view) {
      const { dt, width, height, shot, still, low } = view;
      if (shot.place !== 'title' || !rigs || !run.length) {
        takeOver(false);
        hideReel();
        return base.frame(view);
      }
      base.frame(view); // the stadium, the bystanders and the lights; its cast and its camera are replaced below
      takeOver(true);
      let at;
      if (still) {
        const tr = run.find(x => x.key === freeze.key) ?? run[0],
          r = tr.key === freeze.key ? freeze.r : 0.5;
        at = { trick: tr, n: 1, since: LONG_AGO, r, u: warp(r, tr.beat, tr.ramp) };
      } else {
        clock += dt;
        at = reelAt(run, clock);
      }
      const tr = at.trick,
        cut = at.n !== lastCut,
        now = at.u * (tr.perf?.duration ?? tr.seconds);
      // (a cut and a still frame are a moment each: nothing is carried into them from the frame before)
      if (still || cut) [wasFree, caught] = [false, CATCH_S];
      const hero = tr.perf
        ? perform(tr, at.u, cut || still ? 0 : Math.abs(now - moment), low)
        : place(tr, at.u, still ? 0 : dt, low);
      moment = now;
      // a new shot starts on him; within one the aim follows him
      if (cut || still || dt === 0) aimAt.set(...hero);
      else aimAt.lerp(dir.set(...hero), Math.min(1, dt * FOLLOW_PER_S));
      lastCut = at.n;
      aim(camera, {
        ...shotCamera(tr, {
          hero: aimAt.toArray(),
          since: at.since,
          r: at.r,
          tall: height > width,
          aspect: width / height,
          n: at.n,
        }),
        width,
        height,
      });
      if (sun) {
        sun.target.position.set(aimAt.x, 0, aimAt.z);
        sun.position.set(aimAt.x - 38, 62, aimAt.z + 40);
      }
      dent?.(tr.net?.(at.u) ?? null); // after the scene's own play has had its say (base.frame)
      if (still) hideReel();
      else showReel({ sport, key: tr.key, n: at.n, since: at.since, who: star });
    },
  };
}
