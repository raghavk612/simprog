// Soccer's three playable drills in 3D (the models: ./finishing.js, ./through.js, ./keeper.js; the page: ../../drills/
// shell.js). Each builds a practice ground with the stage's pitch and athletes and gives frame(run, view), which puts
// everyone where the run has them. The athletes are used only through their own interface (a place and a pose).
import { soccerLook, teamPalettes } from '../../stage/kit.js';
import * as P from '../../stage/poses.js';
import { arc, clamp, headingTo, lerp } from '../../drills/geom.js';
import {
  MARK,
  STRIDE,
  UP,
  DOWN,
  cone,
  figure,
  goalRing,
  groundDisc,
  groundLine,
  groundRing,
  moveBall,
  practiceGround,
  show,
} from '../../drills/kit3d.js';
import { buildPitch, buildSoccerBall, HALF, PITCH } from '../stage/pitch.js';
import { keeperAt, keeperDive } from './finishing.js';
import { runnerAt, defenderAt, meetingPoint, offside } from './through.js';
import { ballU } from './keeper.js';
import { loadAthleteModel } from '../../stage/model.js';

// The figures are the stage's athletes, built as a drill is mounted: the model is asked for as the chunk arrives, so
// it is there by then even on a page whose stage never drew (it is one download, shared with the stage).
if (typeof document !== 'undefined') loadAthleteModel('soccer');

const GOAL_LINE = PITCH.long / 2;
const GROUND = { halfLength: HALF.length + 2, halfWidth: HALF.width + 1.5, endStands: true };
const STRIKE_S = 0.3; // a kick's swing

function ground({ nets = true } = {}) {
  const pitch = buildPitch(),
    g = practiceGround({ ground: GROUND, field: pitch }),
    ball = buildSoccerBall(),
    palettes = teamPalettes();
  // seen from behind the goal, its net would be between the lens and the drill
  if (!nets)
    pitch.group.traverse(o => {
      if (o.name === 'net' && o.parent.position.x > 0) o.visible = false;
    });
  g.scene.add(ball.mesh);
  let n = 0;
  const player = (team, number, keeper = false) => {
    const f = figure(soccerLook(palettes[team], { number, skin: (n += 3), hair: n + 1, keeper }));
    g.space.add(f.group);
    return f;
  };
  return { ...g, ball, player };
}
// A keeper stretched for a ball `reach` metres to his side (+z) and `high` up: how he leans and what he does.
function dive(keeper, t, reach, high, how) {
  const k = clamp(Math.abs(reach) / 2.2, 0, 1) * how;
  keeper.lean(Math.sign(reach) * k * (high < 1 ? 1.25 : 0.85));
  keeper.pose(how > 0.05 ? P.blend(P.ready(t, 0.2, 0.75), P.reach(0, 1), how) : P.ready(t, 0.2, 0.75));
}

/* ---- Finishing ---- */

export function finishingScene() {
  const g = ground(),
    shooter = g.player('kangs', 9),
    keeper = g.player('opponent', 1, true),
    aimMark = goalRing(0.32, MARK.aim, { fill: 0.25 }),
    spot = groundRing(0.45, MARK.aim, { width: 0.07, opacity: 0.6 });
  g.space.position.set(GOAL_LINE, 0, 0);
  g.space.add(aimMark, spot);
  return {
    ...g,
    eye: (tall, run) => {
      const { out, z } = run.layout;
      return {
        eye: [-out - (tall ? 11 : 8), tall ? 4.2 : 3.5, z * 1.2],
        look: [0, 0.9, z * 0.12],
        v: 30,
        h: tall ? 46 : 40,
      };
    },
    frame(run, { t }) {
      const { layout, play, phase, shot, since } = run,
        away = shot && shot.kind !== 'late',
        from = { x: -layout.out, z: layout.z },
        face = headingTo(from, { x: 0, z: run.aim.z * 0.5 }),
        u = away ? clamp(((phase === 'flight' ? since : shot.flight) - 0.02) / shot.flight, 0, 1) : 0;
      shooter.at(from.x - 0.5 * Math.sin(face), from.z - 0.5 * Math.cos(face) - 0.15, face);
      shooter.pose(
        away
          ? P.kick(clamp((phase === 'flight' ? since : 9) / STRIKE_S + 0.5, 0, 1))
          : run.steps.length
            ? P.kick(0.12)
            : P.ready(t, 0.4),
      );
      spot.position.set(from.x, spot.position.y, from.z);
      aimMark.position.set(-0.06, run.aim.y, run.aim.z);
      show(aimMark, !away);
      // the keeper: along his line, then across it for the ball
      const stands = keeperAt(layout, play),
        z = away ? keeperDive(layout, shot, u) : stands;
      keeper.at(-0.45, z, DOWN);
      dive(keeper, t, away ? shot.to.z - shot.keeper : 0, shot?.to?.y ?? 1, away ? P.ease(u) : 0);
      if (!away) return moveBall(g.ball, g.space, [from.x, 0.11, from.z]);
      const start = [from.x, 0.11, from.z],
        saved = shot.kind === 'saved',
        // a goal ends in the net, a save in his hands, a miss past the frame
        end = [
          saved ? -0.5 : shot.made ? 1.4 : 5,
          shot.to.y * (saved || shot.made ? 1 : 1.35),
          shot.to.z * (shot.made || saved ? 1 : 1.3),
        ];
      moveBall(g.ball, g.space, arc(start, end, u, 0.25 + shot.to.y * 0.15), u * 30);
    },
  };
}

/* ---- The through ball ---- */

export function throughScene() {
  const g = ground(),
    passer = g.player('kangs', 8),
    runner = g.player('kangs', 11),
    defenders = [g.player('opponent', 4), g.player('opponent', 5)],
    line = groundLine(34, MARK.line, { opacity: 0.4 }),
    flag = groundLine(34, MARK.bad, { width: 0.3, opacity: 0.7 }),
    aimMark = groundRing(0.7, MARK.aim, { width: 0.2 }),
    aimDot = groundDisc(0.16, MARK.aim, 0.95),
    meet = groundRing(1, MARK.good, { width: 0.11, opacity: 0.95 }),
    meetFill = groundDisc(1, MARK.good, 0.16);
  g.space.position.set(6, 0, 0);
  g.space.add(line, flag, aimMark, aimDot, meet, meetFill);
  for (const z of [-1.2, 1.2]) {
    const c = cone();
    c.position.set(-0.6, c.position.y, z);
    g.space.add(c);
  }
  return {
    ...g,
    eye: tall => ({
      eye: tall ? [-13, 12.5, 0] : [-10, 9.5, 0],
      look: [tall ? 8 : 9, 0, 0],
      v: 40,
      h: tall ? 56 : 56,
    }),
    frame(run, { t }) {
      const { layout, play, phase, shot, since } = run,
        live = phase === 'set' || phase === 'aim',
        at = runnerAt(layout, play),
        through = shot?.made && phase !== 'flight',
        face = headingTo({ x: 0, z: 0 }, run.aim);
      passer.at(-0.45 * Math.sin(face), -0.45 * Math.cos(face), face);
      passer.pose(
        live ? P.ready(t, 0.3) : P.kick(clamp((phase === 'flight' ? since : 9) / STRIKE_S + 0.4, 0, 1)),
      );
      runner.at(at.x, at.z, at.moving ? at.face : UP);
      runner.pose(
        through
          ? P.celebrate(t, 0.4)
          : at.moving && phase !== 'set'
            ? P.run(play * layout.speed * STRIDE, 1)
            : P.ready(t, 0.6),
      );
      defenders.forEach((d, i) => {
        const p = defenderAt(layout, i, play),
          cut = shot?.kind === 'cut' && shot.cutBy === i && phase !== 'flight';
        d.at(p.x, p.z, DOWN);
        d.pose(cut ? P.celebrate(t, i) : P.ready(t, i * 1.7, 0.5));
      });
      line.position.x = flag.position.x = layout.line;
      show(flag, shot?.kind === 'offside' || (live && offside(layout, play)));
      aimMark.position.set(run.aim.x, aimMark.position.y, run.aim.z);
      aimDot.position.set(run.aim.x, aimDot.position.y, run.aim.z);
      const there = meetingPoint(layout, play, run.aim);
      for (const m of [meet, meetFill]) {
        m.position.set(there.x, m.position.y, there.z);
        m.scale.set(layout.meet, 1, layout.meet);
        m.visible = live;
      }
      if (live || !shot || shot.kind === 'late') return moveBall(g.ball, g.space, [0.25, 0.11, 0]);
      // along the grass to where it was aimed, or as far as the defender who cut it out
      const u = clamp((phase === 'flight' ? since : shot.flight) / Math.max(0.1, shot.flight), 0, 1),
        end = shot.kind === 'cut' ? shot.cross : shot.aim;
      moveBall(g.ball, g.space, [lerp(0.25, end.x, u), 0.11, lerp(0, end.z, u)], u * 60);
    },
  };
}

/* ---- The keeper's save ---- */

const RUN_UP = Object.freeze({ s: 0.9, m: 3.2 });

export function keeperScene() {
  const g = ground({ nets: false }),
    me = g.player('kangs', 1, true),
    striker = g.player('opponent', 10),
    gloves = goalRing(0.5, MARK.aim, { width: 0.05, fill: 0.14 }),
    target = goalRing(0.3, MARK.bad, { width: 0.06, opacity: 0.9 });
  g.space.position.set(GOAL_LINE, 0, 0);
  g.space.add(gloves, target);
  return {
    ...g,
    eye: tall => ({ eye: tall ? [9, 3.8, 0] : [6.6, 3.2, 0], look: [-7, 1, 0], v: 30, h: tall ? 56 : 62 }),
    frame(run, { t }) {
      const { layout, play, phase, shot } = run,
        from = { x: -layout.from.out, z: layout.from.z },
        u = clamp(ballU(layout, play), 0, 1),
        struck = play >= layout.fire,
        // he comes at the ball over the last moments before he hits it
        back = clamp((layout.fire - play) / RUN_UP.s, 0, 1) * RUN_UP.m,
        face = headingTo(from, { x: 0, z: layout.to.z * 0.3 });
      striker.at(from.x - (0.5 + back) * Math.sin(face), from.z - (0.5 + back) * Math.cos(face), face);
      striker.pose(
        struck
          ? P.kick(clamp((play - layout.fire) / STRIKE_S + 0.5, 0, 1))
          : back < RUN_UP.m && phase !== 'set'
            ? P.run((RUN_UP.m - back) * STRIDE, 0.7)
            : P.ready(t, 0.5),
      );
      // the keeper's body goes most of the way with his gloves
      me.at(-0.5, run.aim.z * 0.72, DOWN);
      dive(me, t, run.aim.z, run.aim.y, clamp(Math.abs(run.aim.z) / 1.4, 0, 1));
      gloves.position.set(-0.12, run.aim.y, run.aim.z);
      gloves.scale.setScalar(layout.save / 0.5);
      target.position.set(-0.1, layout.to.y, layout.to.z);
      show(target, struck);
      const start = [from.x, 0.11, from.z];
      if (shot)
        return moveBall(
          g.ball,
          g.space,
          shot.made ? [-0.2, run.aim.y, run.aim.z] : [1.3, layout.to.y * 0.6, layout.to.z],
        );
      moveBall(
        g.ball,
        g.space,
        struck ? arc(start, [-0.1, layout.to.y, layout.to.z], u, 0.4) : start,
        u * 30,
      );
    },
  };
}

export const SCENES = Object.freeze({
  finishing: finishingScene,
  through: throughScene,
  keeper: keeperScene,
});
