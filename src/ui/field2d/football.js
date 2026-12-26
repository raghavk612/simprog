// The football renderer for the 2D field view (view.js): the field, the play being drawn and the drive chart under it.
// This file is the renderer's logic, with no DOM (tests/field2d.test.js reads its scene); footballDraw.js paints it.
//
// The field never turns round: home defends the left goal and attacks left to right, away the other way
// (geometry.js), so each end zone keeps its team's name and a punt lands where the next drive starts.
//
// What is drawn, all from the event (docs/multisport/engine-contract.md) and the events before it:
//   the field       end zones with the teams' short names, a line every 5 yards, numbers every 10, hash marks, posts
//   the situation   the line of scrimmage and the line to gain
//   the play        the ball along its path (on the ground, or lifted off its shadow when thrown or kicked), the
//                   stretch it has covered, the key players as dots in their team's colour (the acting side round,
//                   the other side diamond-shaped, so colour is never the only cue) and, once it resolves, its result
//   the drive chart one bar per play of the drive the last play belongs to, each under the yards it covered
// Under the canvas the view writes cells(): down and distance, ball on, the drive's plays and yards.
import { FOOTBALL_FIELD, footballHeight, footballLayout, otherSide, toFieldX } from './geometry.js';
import { ballAt, cleanPath, firstPoint, onField, pathDuration, trailTo } from './path.js';
import {
  KICK_KINDS,
  TRY_KINDS,
  nextSituation,
  playBar,
  playCounts,
  revealBar,
  segmentDrives,
} from './driveChart.js';
import { actorsAt, decided, playResult, travel } from './footballPlay.js';
import { paintFootball } from './footballDraw.js';

const NO_SCORE = Object.freeze({ home: 0, away: 0 });
const TAKEN = ['field', 'intercept', 'recover', 'touchback', 'faircatch'];
const LEGEND = ['play', 'loss', 'kick', 'turnover', 'score', 'penalty'];
const EMPTY_CELL = '–';

// The situation a play was snapped in, in nextSituation's shape.
function snapOf(event) {
  const phase = event.kind === 'kickoff' ? 'kickoff' : TRY_KINDS.includes(event.kind) ? 'try' : 'scrimmage',
    yardLine = event.yardLine ?? cleanPath(event.path)[0]?.x ?? 0,
    toGo = event.toGo ?? 0;
  return {
    phase,
    side: event.side,
    down: event.down ?? 0,
    toGo,
    yardLine,
    goal: phase === 'scrimmage' && toGo >= FOOTBALL_FIELD.length - yardLine,
  };
}

// The bar of a play that has not resolved gives nothing away, as the score bug and the result plate wait: a kick's
// tone or the side's own play, and what the other side runs back a return (no turnover cross, no score diamond).
function unresolvedBar(bar) {
  const tone = KICK_KINDS.includes(bar.kind) ? 'kick' : 'play';
  return { ...bar, tone, parts: bar.parts.map(p => ({ ...p, tone: p.side === bar.side ? tone : 'return' })) };
}

/** Everything read from the events so far, worked out once per play: the drives, and what the last play leaves. */
function model(events, start = NO_SCORE) {
  const played = events.filter(onField),
    last = played.at(-1) ?? null,
    before = played.at(-2)?.score ?? start;
  return Object.freeze({
    drives: segmentDrives(played, start),
    last,
    before,
    next: last ? nextSituation(last, before) : null,
  });
}

/**
 * What a frame shows, in yards from the left goal line: the situation and its two lines, the ball, the stretch of
 * path covered, the players, the result once resolved and the drive's bars. Pure, so tests and snapshot() read it.
 */
export function footballScene(shown) {
  // an event with no place on the field: the last play stays as it ended
  const frame = onField(shown.event)
      ? shown
      : { ...shown, event: shown.model.last, pathTime: Infinity, resolved: true, atRest: true },
    { event, model: m } = frame,
    drive = m.drives.at(-1) ?? null;
  if (!event)
    return {
      idle: true,
      situation: null,
      lines: null,
      ball: null,
      trail: [],
      actors: [],
      result: null,
      drive,
      bars: [],
    };
  const path = cleanPath(event.path),
    time = frame.pathTime,
    over = time >= pathDuration(path),
    abs = x => toFieldX(event.side, x),
    at = ballAt(path, time, travel),
    took = firstPoint(path, TAKEN),
    situation = frame.atRest ? (frame.situation ?? m.next) : snapOf(event),
    bar = playBar(event, m.before),
    cut = over || !at ? bar : revealBar(bar, { x: abs(at.x), flipped: !!took && time >= took.t }),
    shownBar = frame.resolved ? cut : unresolvedBar(cut),
    stop = path.find(p => p.t >= decided(event)) ?? path.at(-1),
    // the drive's count does not run ahead of the play: it takes the play in once it resolves
    uncounted = frame.resolved ? null : playCounts(event, m.before),
    shownDrive =
      drive && uncounted
        ? { ...drive, plays: drive.plays - uncounted.plays, yards: drive.yards - uncounted.yards }
        : drive;
  return {
    idle: false,
    situation,
    lines: linesOf(situation),
    ball: at ? { ...at, x: abs(at.x) } : null,
    trail: trailTo(path, time, travel).map(s => ({
      ...s,
      from: { ...s.from, x: abs(s.from.x) },
      to: { ...s.to, x: abs(s.to.x) },
      side: took && s.from.t >= took.t ? otherSide(event.side) : event.side,
    })),
    actors: actorsAt(event, time).map(a => ({ ...a, x: abs(a.x), own: a.team === event.side })),
    result:
      frame.resolved && stop
        ? { ...playResult(event, bar), x: abs(stop.x), y: stop.y, side: event.side }
        : null,
    drive: shownDrive,
    bars: drive ? [...drive.bars.slice(0, -1), shownBar] : [],
  };
}

// The line of scrimmage and the line to gain, in yards from the left goal line; null where there is none.
function linesOf(situation) {
  if (!situation || situation.phase === 'kickoff') return null;
  const scrimmage = toFieldX(situation.side, situation.yardLine),
    toGain = situation.phase === 'scrimmage' && !situation.goal && situation.toGo > 0;
  return { scrimmage, gain: toGain ? toFieldX(situation.side, situation.yardLine + situation.toGo) : null };
}

const downText = (situation, { label }) => {
  if (!situation) return EMPTY_CELL;
  if (situation.phase === 'kickoff') return label('field2d.kickoff');
  if (situation.phase === 'try') return label('field2d.try');
  const down = label(`field2d.down${Math.min(4, Math.max(1, situation.down))}`);
  return situation.goal
    ? label('field2d.downGoal', { down })
    : label('field2d.downDistance', { down, toGo: Math.round(situation.toGo) });
};
const ballOnText = (situation, { label, teams }) => {
  if (!situation) return EMPTY_CELL;
  const yard = Math.round(situation.yardLine),
    half = FOOTBALL_FIELD.length / 2;
  if (yard === half) return label('field2d.midfield');
  return yard < half
    ? label('field2d.ballOn', { team: teams[situation.side].short, yard })
    : label('field2d.ballOn', {
        team: teams[otherSide(situation.side)].short,
        yard: FOOTBALL_FIELD.length - yard,
      });
};
const driveText = (drive, { label, teams }) => {
  if (!drive) return label('field2d.none');
  const count =
    drive.plays === 1
      ? label('field2d.driveOne', { yards: drive.yards })
      : label('field2d.drive', { plays: drive.plays, yards: drive.yards });
  return `${teams[drive.side].short} · ${count}`;
};

export const football = Object.freeze({
  id: 'football',
  heightFor: footballHeight,
  /** A play's seconds along its path, and when its outcome is decided. */
  plan: event => ({ duration: pathDuration(cleanPath(event.path)), decidedAt: decided(event) }),
  model,
  draw(c, frame) {
    paintFootball(c, frame, footballScene(frame), footballLayout(frame.width, frame.height));
  },
  /** The cells under the field: down and distance, ball on, the drive. */
  cells(frame) {
    const { situation, drive } = footballScene(frame),
      { label, up } = frame.env;
    return [
      { id: 'down', label: up(label('field2d.cell.down')), value: downText(situation, frame.env) },
      { id: 'ballOn', label: up(label('field2d.cell.ballOn')), value: ballOnText(situation, frame.env) },
      { id: 'drive', label: up(label('field2d.cell.drive')), value: driveText(drive, frame.env) },
    ];
  },
  legend: ({ label }) => LEGEND.map(id => ({ id, label: label(`field2d.legend.${id}`) })),
  /** The field in words, for the canvas's label: whose ball, the down and distance, where, and the drive. */
  summary(frame) {
    const { situation, drive } = footballScene(frame),
      { label, teams } = frame.env;
    if (!situation) return `${label('field2d.aria.football')} ${label('field2d.aria.waiting')}`;
    return [
      label('field2d.aria.football'),
      `${label('field2d.possession', { team: teams[situation.side].name })}.`,
      `${downText(situation, frame.env)}, ${label('field2d.cell.ballOn')} ${ballOnText(situation, frame.env)}.`,
      `${label('field2d.cell.drive')}: ${driveText(drive, frame.env)}.`,
    ].join(' ');
  },
  /** What is drawn, in yards from the left goal line: for tests and for checking a play by hand. */
  snapshot(frame) {
    const scene = footballScene(frame);
    return {
      n: frame.event?.n ?? null,
      pathTime: frame.pathTime,
      resolved: frame.resolved,
      ball: scene.ball ? { x: scene.ball.x, y: scene.ball.y, h: scene.ball.h } : null,
      lines: scene.lines,
      situation: scene.situation,
      bars: scene.bars.length,
      driveSide: scene.drive?.side ?? null,
      result: scene.result?.key ?? null,
      actors: scene.actors.map(a => ({ role: a.role, team: a.team, x: a.x, y: a.y })),
    };
  },
});
