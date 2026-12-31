// A sport's title reel on its stage: the match scene's stadium and field (./match.js), with one of ours doing his
// signature moves on it in place of the play (./reel.js says what a reel is; the sport's stage/tricks.js has its
// tricks). Only the title shows it: on Home and Overview the scene's own play runs as before.
//
// The players are stage athletes (./athlete.js buildAthlete) moved by their roots and posed with setPose, as a play's
// cast is (./cast.js), and the ball is the sport's own ({ mesh, radius, fly }). Reduce motion and Low graphics get one
// still frame: the reel's chosen moment, with no whip and no ramp.
import * as THREE from 'three';
import { buildAthlete, blobShadow } from './athlete.js';
import { aim } from './camera.js';
import { grounding } from './ground.js';
import { teamPalettes } from './kit.js';
import { nextOpponent } from './match.js';
import { reelOrder, reelAt, shotCamera, toField, facingOf, warp } from './reel.js';
import { showReel, hideReel } from './reelOverlay.js';

const ROLES = ['hero', 'mate', 'd1', 'd2', 'keeper'];
const OURS = ['hero', 'mate'];
const NUMBERS = { hero: 10, mate: 12, d1: 4, d2: 5, keeper: 1 };
const FOLLOW_PER_S = 7; // how fast the camera's aim catches up with him inside a shot
const CATCH_S = 0.1; // a caught ball settles into the hand over this long
const LONG_AGO = 60; // seconds into a shot at which nothing of its cut is left: a still frame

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
    group = new THREE.Group(),
    ball = makeBall(),
    hand = new THREE.Vector3(),
    aimAt = new THREE.Vector3(),
    was = new THREE.Vector3(),
    dir = new THREE.Vector3();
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
    wasFree = false, // the ball was in the air (or at a foot) on the frame before
    caught = CATCH_S, // seconds since it came to a hand
    stepS = 0, // this frame's seconds
    sun = null;

  // The reel's players in the two teams' colours: built again when the opponent changes.
  function dress(name, number) {
    if (rigs) for (const r of Object.values(rigs)) group.remove(r.root);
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
        rig.settle = grounding(rig);
        rig.root.add(rig.blob);
        rig.root.name = `reel-${role}`;
        rig.root.rotation.order = 'YXZ'; // the way he faces, then tipped forward, then onto his side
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

  // Everyone of a trick at `u` of it, and the ball. Returns where the hero stands on the field.
  function place(tr, u, t, low) {
    const placed = {},
      everyone = [{ role: 'hero', ...tr.hero }, ...(tr.others ?? [])];
    for (const role of ROLES) rigs[role].root.visible = everyone.some(who => who.role === role);
    for (const who of everyone) {
      const rig = rigs[who.role],
        p = { rise: 0, pitch: 0, roll: 0, ...who.place(u) },
        [x, , z] = toField(tr, [p.f, 0, p.s]);
      placed[who.role] = p;
      rig.root.position.set(x, p.rise, z);
      rig.root.rotation.set(p.pitch, facingOf(tr, p.yaw), p.roll);
      rig.setPose(who.pose(u, t));
      rig.settle(); // the turf is solid: a man tipped onto it lies on it (./ground.js)
      rig.blob.visible = low && !p.rise;
    }
    const b = tr.ball(u, placed);
    was.copy(ball.mesh.position);
    if (b.held) {
      // in his hand, as a play's cast holds it (./cast.js)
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
        at = { trick: tr, n: 1, since: LONG_AGO, r, u: warp(r, tr.beat) };
      } else {
        clock += dt;
        at = reelAt(run, clock);
      }
      stepS = still ? 0 : dt;
      if (still || at.n !== lastCut) [wasFree, caught] = [false, CATCH_S]; // a cut never eases the ball across it
      const tr = at.trick,
        hero = place(tr, at.u, still ? 0 : clock, low),
        cut = at.n !== lastCut;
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
