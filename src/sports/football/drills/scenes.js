// Football's three playable drills in 3D (the models: ./passing.js, ./shed.js, ./kick.js; the page: ../../drills/
// shell.js). Each builds a practice ground with the stage's field and athletes and gives frame(run, view), which puts
// everyone where the run has them. The athletes are used only through their own interface (a place and a pose).
import * as THREE from 'three';
import { footballLook, teamPalettes } from '../../stage/kit.js';
import * as P from '../../stage/poses.js';
import { arc, clamp, lerp } from '../../drills/geom.js';
import {
  MARK,
  STRIDE,
  UP,
  DOWN,
  figure,
  groundDisc,
  groundLine,
  groundRing,
  moveBall,
  practiceGround,
  show,
} from '../../drills/kit3d.js';
import { buildFootballField, buildFootball, FIELD, HALF, YD } from '../stage/field.js';
import { receiverAt, chaserAt, meetingPoint } from './passing.js';
import { blockerShift, gapOpen } from './shed.js';
import { loadAthleteModel } from '../../stage/model.js';

// The figures are the stage's athletes, built as a drill is mounted: the model is asked for as the chunk arrives, so
// it is there by then even on a page whose stage never drew (it is one download, shared with the stage).
if (typeof document !== 'undefined') loadAthleteModel('football');

const END_LINE = (FIELD.long / 2) * YD;
const GROUND = { halfLength: HALF.length + 2, halfWidth: HALF.width + 1.5, endStands: true };

function ground(low) {
  const g = practiceGround({ ground: GROUND, field: buildFootballField({ quality: low ? 'low' : 'high' }) }),
    ball = buildFootball(),
    palettes = teamPalettes();
  g.scene.add(ball.mesh);
  let n = 0;
  const player = (team, number) => {
    const f = figure(footballLook(palettes[team], { number, skin: (n += 3) }));
    g.space.add(f.group);
    return f;
  };
  return { ...g, ball, player };
}
const runPose = (at, metres) => (at.moving ? P.run(metres * STRIDE, 1) : null);

/* ---- Passing ---- */

export function passingScene({ low }) {
  const g = ground(low),
    qb = g.player('kangs', 12),
    receiver = g.player('kangs', 81),
    chaser = g.player('opponent', 24),
    safety = g.player('opponent', 31),
    zone = groundDisc(1, MARK.bad, 0.26),
    zoneEdge = groundRing(1, MARK.bad, { width: 0.05, opacity: 0.8 }),
    aimMark = groundRing(0.7, MARK.aim, { width: 0.2 }),
    aimDot = groundDisc(0.16, MARK.aim, 0.95),
    meet = groundRing(1, MARK.good, { width: 0.11, opacity: 0.95 }),
    meetFill = groundDisc(1, MARK.good, 0.16),
    scrimmage = groundLine(40, MARK.aim, { opacity: 0.45 });
  g.space.position.set(-30, 0, 0);
  g.space.add(zone, zoneEdge, aimMark, aimDot, meet, meetFill, scrimmage);
  qb.at(0, 0, UP);
  return {
    ...g,
    eye: tall => ({
      eye: tall ? [-14, 12.5, 0] : [-11.5, 9.5, 0],
      look: [tall ? 7 : 9, 0, 0],
      v: 40,
      h: tall ? 56 : 58,
    }),
    frame(run, { t }) {
      const { layout, play, phase, shot, since } = run,
        live = phase === 'set' || phase === 'aim',
        at = receiverAt(layout, play),
        ch = chaserAt(layout, play),
        caught = shot?.made && phase !== 'flight';
      receiver.at(at.x, at.z, at.moving ? at.face : DOWN);
      receiver.pose(
        caught
          ? P.celebrate(t, 0.3)
          : phase === 'flight' && since > shot.flight - 0.45
            ? P.reach(play * layout.speed * STRIDE, (since - shot.flight + 0.45) / 0.45)
            : (runPose(at, play * layout.speed) ?? P.ready(t, 0.2)),
      );
      chaser.at(ch.x + 0.5, ch.z + 0.6, ch.moving ? ch.face : UP);
      chaser.pose(runPose(ch, Math.max(0, play - layout.lag) * layout.speed) ?? P.ready(t, 0.7));
      // the man in the zone goes for a ball thrown into it
      const grab = shot?.kind === 'picked' ? clamp(phase === 'flight' ? since / shot.flight : 1, 0, 1) : 0;
      safety.at(
        lerp(layout.zone.x, shot?.aim.x ?? 0, grab),
        lerp(layout.zone.z, shot?.aim.z ?? 0, grab),
        DOWN,
      );
      safety.pose(grab >= 1 ? P.celebrate(t, 1.1) : grab > 0 ? P.reach(t * 9, grab) : P.ready(t, 1.4, 0.3));
      qb.pose(live ? P.setToThrow(t) : P.throwing(phase === 'flight' ? since / 0.4 : 1));
      for (const m of [zone, zoneEdge]) {
        m.position.x = layout.zone.x;
        m.position.z = layout.zone.z;
        m.scale.set(layout.zone.r, 1, layout.zone.r);
      }
      aimMark.position.set(run.aim.x, aimMark.position.y, run.aim.z);
      aimDot.position.set(run.aim.x, aimDot.position.y, run.aim.z);
      const there = meetingPoint(layout, play, run.aim);
      for (const m of [meet, meetFill]) {
        m.position.set(there.x, m.position.y, there.z);
        m.scale.set(layout.catch, 1, layout.catch);
        m.visible = live;
      }
      show(aimMark, phase !== 'result' || !shot?.made);
      // the ball: in his hands, through the air, then with whoever has it or on the grass
      const hands = [0.12, 1.3, 0.24];
      if (live || !shot || shot.kind === 'late') moveBall(g.ball, g.space, hands);
      else {
        const u = clamp((since - 0.2) / Math.max(0.1, shot.flight - 0.2), 0, 1),
          far = Math.hypot(shot.aim.x, shot.aim.z),
          end = [shot.aim.x, shot.made || shot.kind === 'picked' ? 1.5 : 0.1, shot.aim.z];
        moveBall(
          g.ball,
          g.space,
          phase === 'flight' ? arc([0.3, 1.95, 0.25], end, u, 1.2 + far * 0.1) : end,
          u * 40,
        );
      }
    },
  };
}

/* ---- Shedding a block ---- */

const LINE_X = 1.05; // where the blocker stands, a yard off the defender
const GAP_Z = 1.55;
const BAG = Object.freeze({ x: 6, tall: 1.5 });

export function shedScene({ low }) {
  const g = ground(low),
    me = g.player('kangs', 55),
    blocker = g.player('opponent', 72),
    // the men either side, locked up for the whole drill
    pairs = [-3.5, 3.5].map((z, i) => {
      const ours = g.player('kangs', 90 + i),
        theirs = g.player('opponent', 60 + i);
      ours.at(0.05, z, UP);
      theirs.at(LINE_X, z, DOWN);
      return [ours, theirs];
    }),
    gaps = [-1, 1].map(side => {
      const disc = groundDisc(0.85, MARK.good, 0.5),
        edge = groundRing(0.85, MARK.line, { width: 0.06, opacity: 0.5 });
      disc.position.set(LINE_X, disc.position.y, side * GAP_Z);
      edge.position.set(LINE_X, edge.position.y, side * GAP_Z);
      g.space.add(disc, edge);
      return { side, disc };
    }),
    bag = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.34, BAG.tall, 16).translate(0, BAG.tall / 2, 0),
      new THREE.MeshStandardMaterial({ color: MARK.aim, roughness: 0.7 }),
    );
  bag.castShadow = true;
  g.ball.mesh.visible = false; // no ball in this drill
  bag.position.set(BAG.x, 0, 0);
  g.space.position.set(-8, 0, 0);
  g.space.add(bag, groundLine(12, MARK.line, { opacity: 0.35 }));
  return {
    ...g,
    eye: tall => ({
      eye: tall ? [-6.4, 3.6, 0] : [-4.6, 2.6, 0],
      look: [2.4, 0.95, 0],
      v: 30,
      h: tall ? 52 : 46,
    }),
    frame(run, { t }) {
      const { layout, play, phase, shot, since } = run,
        shift = blockerShift(layout, phase === 'set' ? 0 : play),
        open = phase === 'aim' && gapOpen(layout, play),
        through = shot?.made ? clamp(phase === 'flight' ? since / shot.flight : 1, 0, 1) : 0,
        stuffed = phase === 'flight' && !shot.made ? Math.sin(clamp(since / 0.5, 0, 1) * Math.PI) : 0;
      blocker.at(LINE_X + stuffed * 0.1, shift * 0.95 + stuffed * (shot?.aim.side ?? 0) * 0.5, DOWN);
      blocker.pose(P.block(t, 0.5));
      // through the gap in an arc round him, to the bag
      const k = P.ease(through),
        bend = Math.sin(k * Math.PI) * layout.gap * GAP_Z,
        x = through ? lerp(0, BAG.x - 0.55, k) : stuffed * 0.35,
        z = through ? bend : stuffed * (shot?.aim.side ?? 0) * 0.5;
      me.at(x, z, through && through < 1 ? Math.atan2(1, Math.cos(k * Math.PI) * layout.gap * 0.9) : UP);
      me.pose(
        through >= 1 ? P.celebrate(t, 0.2) : through > 0 ? P.run(k * BAG.x * STRIDE, 1) : P.block(t, 0),
      );
      bag.rotation.z = -P.ease(clamp((through - 0.85) / 0.15, 0, 1)) * 1.45;
      pairs.forEach(([ours, theirs], i) => {
        ours.pose(P.block(t, 1.3 + i));
        theirs.pose(P.block(t, 2.1 + i));
      });
      for (const gap of gaps) show(gap.disc, open && gap.side === layout.gap);
    },
  };
}

/* ---- Kicking ---- */

const KICK_S = 0.36; // the leg's swing

export function kickScene({ low }) {
  const g = ground(low),
    kicker = g.player('kangs', 3),
    holder = g.player('kangs', 9),
    spot = groundRing(0.5, MARK.aim, { width: 0.08, opacity: 0.7 }),
    tee = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.05, 0.16),
      new THREE.MeshStandardMaterial({ color: '#ff6a1a', roughness: 0.6 }),
    );
  tee.position.y = 0.025;
  g.space.add(spot, tee);
  return {
    ...g,
    // from behind his right shoulder, so he stands left of the posts' line and the meters over the picture hide neither
    eye: tall => ({
      eye: tall ? [-12, 5.6, 3.4] : [-9.5, 4.2, 3.2],
      look: [10, tall ? 2.6 : 1.9, -1.2],
      v: 31,
      h: tall ? 42 : 38,
    }),
    frame(run, { t }) {
      const { layout, phase, shot, since } = run,
        // he kicks at the middle of the posts from his hash; the drill's space turns with him
        toPosts = Math.atan2(-layout.z, layout.dist),
        away = shot && shot.kind !== 'late',
        swing = away ? clamp((phase === 'flight' ? since : 9) / KICK_S, 0, 1) : 0;
      g.space.position.set(END_LINE - layout.dist, 0, layout.z);
      kicker.at(-0.55, -0.32, UP - toPosts);
      kicker.pose(away ? P.kick(swing) : run.steps.length ? P.kick(0) : P.stand(t, 0.3));
      holder.at(0.1, 0.75, Math.PI);
      holder.pose(P.threePoint(t, 0.4));
      if (!away) return moveBall(g.ball, g.space, [0, 0.2, 0]);
      const u = clamp(
          ((phase === 'flight' ? since : shot.flight) - KICK_S * 0.6) / (shot.flight - KICK_S * 0.6),
          0,
          1,
        ),
        way = toPosts + shot.dev,
        reach = Math.min(shot.carry, layout.dist + 9) * u,
        high = 4 * (reach / shot.carry) * (1 - reach / shot.carry) * (5 + shot.carry * 0.14);
      moveBall(g.ball, g.space, [Math.cos(way) * reach, 0.2 + high, Math.sin(way) * reach], -u * 30);
    },
  };
}

export const SCENES = Object.freeze({ passing: passingScene, shed: shedScene, kick: kickScene });
