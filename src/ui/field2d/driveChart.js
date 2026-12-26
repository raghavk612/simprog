// The football drive chart's logic (the Football GM pattern: one bar per play over the field's own yards). No DOM, so
// node's tests cover it (tests/field2d.test.js); football.js draws what this returns, and a results page can list the
// drives from segmentDrives without the canvas.
//
//   classify(event, before)      what kind of bar a play gets: 'play', 'kick' (grey), 'turnover' (red), 'score' (gold),
//                                and whether a penalty flag goes on it
//   playBar(event, before)       the bar: its parts in yards from the left goal line (geometry.js toFieldX). A play
//                                that changes possession has two parts: the kick or the turnover, then the return
//                                the other way in the other side's colour
//   segmentDrives(events, start) the drives: a change of possession ends one and starts the next
//   nextSituation(event, before) the down, distance and spot the play leaves (for the lines and the words at rest)
//
// `before` is the score before the event ({ home, away }); every function works without it, from the event alone.
//
// What is read from an event (docs/multisport/engine-contract.md): side, kind, yardLine, gain, down, toGo, score,
// chance.made and the actions along `path`. The path actions that matter here:
//   field, intercept, recover   the other side takes the ball there and may return it
//   touchback, faircatch        the other side takes the ball there, with no return
//   kept                        the kicking side recovers its own kickoff or punt (an onside kick, a muffed punt) and
//                               keeps it; a kick that ends any other way (dead, out of bounds, downed) is the
//                               receiving side's ball where it stopped
//   good, miss                  a kick at the posts
//   score, safety               the goal line was crossed
//   flag                        a penalty (as do kind 'penalty' and a truthy event.penalty)
import { FOOTBALL_FIELD, otherSide, toFieldX } from './geometry.js';
import { cleanPath, firstPoint } from './path.js';

export const KICK_KINDS = Object.freeze(['kickoff', 'punt', 'fg', 'pat']);
export const TRY_KINDS = Object.freeze(['pat', 'two-point', 'try']);
const RETURNED = ['field', 'intercept', 'recover'];
const TAKEN = [...RETURNED, 'touchback', 'faircatch'];
const TOUCHDOWN_POINTS = 6;
const END_LINE = FOOTBALL_FIELD.length + FOOTBALL_FIELD.endZone;
const NO_SCORE = Object.freeze({ home: 0, away: 0 });

const isNumber = v => typeof v === 'number' && Number.isFinite(v);
const total = score => (score?.home ?? 0) + (score?.away ?? 0);
const actionsOf = event => new Set(cleanPath(event.path).map(p => p.a));
const lineOf = event => (isNumber(event.yardLine) ? event.yardLine : (cleanPath(event.path)[0]?.x ?? 0));

/** Where the ball is left, in yards from the acting side's own goal: the last point of the path, or the gain. */
export function endSpot(event) {
  const last = cleanPath(event.path).at(-1);
  return last ? last.x : lineOf(event) + (isNumber(event.gain) ? event.gain : 0);
}
// The yards a play gained when it says (`gain`), else what its path says (from the line to where it ends); null when
// it says neither. Every reading of a play's yards goes through it, so its bar, its words and its drive agree.
const knownGain = event => {
  if (isNumber(event.gain)) return event.gain;
  return cleanPath(event.path).length ? endSpot(event) - lineOf(event) : null;
};
/** The yards a play gained: its `gain`, else from its path, else none (0). */
export const gainOf = event => knownGain(event) ?? 0;

/**
 * What a play is, for its bar and for the drive it belongs to. returnTd: the touchdown was scored by the side that
 * took the ball (a kick or a turnover returned all the way), not by the acting side.
 * @returns {{ tone: 'play'|'kick'|'turnover'|'score', penalty: boolean, points: number, touchdown: boolean,
 *   returnTd: boolean, safety: boolean, made: boolean, flips: boolean, downs: boolean, isTry: boolean,
 *   isKick: boolean }}
 */
export function classify(event, before) {
  const acts = actionsOf(event),
    isKick = KICK_KINDS.includes(event.kind),
    isTry = TRY_KINDS.includes(event.kind),
    kicksAway = event.kind === 'kickoff' || event.kind === 'punt',
    points = before && event.score ? Math.max(0, total(event.score) - total(before)) : 0,
    atPosts = event.kind === 'fg' || isTry,
    // a kick at the posts: the path says, else the score, else the chance that was rolled
    made =
      atPosts &&
      (acts.has('good') || (!acts.has('miss') && (points > 0 || (!before && event.chance?.made === true)))),
    safety = event.kind === 'safety' || acts.has('safety'),
    touchdown =
      !atPosts && !safety && (event.kind === 'td' || acts.has('score') || points >= TOUCHDOWN_POINTS),
    taken = TAKEN.some(a => acts.has(a)),
    penalty = event.kind === 'penalty' || !!event.penalty || acts.has('flag'),
    // a fourth down that fell short; a flag on it replays the down instead
    downs =
      !isKick &&
      !isTry &&
      !touchdown &&
      !taken &&
      !penalty &&
      event.down === 4 &&
      (knownGain(event) ?? Infinity) < event.toGo,
    turnover = event.kind === 'turnover' || acts.has('intercept') || acts.has('recover') || downs,
    scored = touchdown || safety || made;
  return {
    tone: turnover ? 'turnover' : scored ? 'score' : isKick ? 'kick' : 'play',
    penalty,
    points,
    touchdown,
    returnTd: touchdown && taken,
    safety,
    made,
    downs,
    isTry,
    isKick,
    flips:
      !isTry && (taken || turnover || (event.kind === 'fg' && !made) || (kicksAway && !acts.has('kept'))),
  };
}

/**
 * A play's bar. parts: [{ from, to, tone, side }] in yards from the left goal line; tone is the play's own, or
 * 'return' for what the other side ran back.
 */
export function playBar(event, before) {
  const c = classify(event, before),
    { side } = event,
    abs = x => toFieldX(side, x),
    line = lineOf(event),
    took = firstPoint(cleanPath(event.path), TAKEN),
    part = (from, to, tone, owner = side) => ({ from: abs(from), to: abs(to), tone, side: owner });
  let parts;
  if (took) {
    const end = endSpot(event),
      returned = RETURNED.includes(took.a) && end !== took.x;
    parts = [
      part(line, took.x, c.isKick ? 'kick' : 'turnover'),
      ...(returned ? [part(took.x, end, c.touchdown ? 'score' : 'return', otherSide(side))] : []),
    ];
  } else if (event.kind === 'fg' || event.kind === 'pat') parts = [part(line, END_LINE, c.tone)];
  else {
    const to = line + gainOf(event);
    parts = [part(line, c.touchdown ? Math.min(to, FOOTBALL_FIELD.length) : to, c.tone)];
  }
  return Object.freeze({
    n: event.n,
    kind: event.kind,
    side,
    tone: c.tone,
    penalty: c.penalty,
    gain: gainOf(event),
    parts: Object.freeze(parts.map(Object.freeze)),
  });
}

// A part cut where the ball is: nothing of it before the ball leaves its start, all of it once the ball is past its end.
function cutPart(part, x) {
  const span = part.to - part.from,
    done = span ? Math.min(1, Math.max(0, (x - part.from) / span)) : 1;
  return { ...part, to: part.from + span * done };
}

/**
 * The bar of the play being drawn, as far as the ball has come. `ball`: { x (yards from the left goal line),
 * flipped (the other side has taken the ball) }; null for a play that is over, which shows its whole bar.
 */
export function revealBar(bar, ball) {
  if (!ball) return bar;
  const [first, second] = bar.parts;
  if (!second) return { ...bar, parts: [cutPart(first, ball.x)] };
  return { ...bar, parts: ball.flipped ? [first, cutPart(second, ball.x)] : [cutPart(first, ball.x)] };
}

// How a drive ended, from its last play. A touchdown on a return is the other side's: the drive that kicked or lost
// the ball ended in its punt or its turnover (a kickoff's drive is the receiving side's, so its return is that drive's).
function driveResult(event, c) {
  if (c.safety) return 'safety';
  if (c.tone === 'turnover') return c.downs ? 'downs' : 'turnover';
  if (c.returnTd && event.kind !== 'kickoff')
    return event.kind === 'punt' || actionsOf(event).has('punt') ? 'punt' : 'turnover';
  if (c.touchdown) return 'td';
  if (event.kind === 'fg') return c.made ? 'fg' : 'missed-fg';
  if (event.kind === 'punt') return 'punt';
  return null;
}

/**
 * What a play adds to its drive's count: { plays, yards }. Scrimmage plays only: a kick and the try add nothing, and
 * a penalty moves the yards but is not a play.
 */
export function playCounts(event, before) {
  const c = classify(event, before),
    scrimmage = !c.isKick && !c.isTry;
  return {
    plays: scrimmage && event.kind !== 'penalty' ? 1 : 0,
    yards: scrimmage ? gainOf(event) : 0,
  };
}

/**
 * The drives of these events, in order. A drive: { side, bars, plays, yards, result, open }. bars has one bar per
 * event (kicks and the try included); plays and yards count scrimmage plays only (a penalty moves the yards, not the
 * plays). A kickoff opens the receiving side's drive; a try stays with its side's touchdown drive; anything else that
 * follows a punt, a turnover, a score or a change of `side` starts a new drive. A touchdown on a punt return or a
 * turnover ends the drive that lost the ball ('punt', 'turnover'), and the scoring side's try is a drive of its own,
 * closed, with result 'return-td'. result: 'td', 'fg', 'missed-fg', 'punt', 'turnover', 'downs', 'safety',
 * 'return-td', or null while the drive is open or when the half ended it.
 */
export function segmentDrives(events, start = NO_SCORE) {
  const drives = [];
  let before = start,
    returnScorer = null; // the side that has just scored on a return, whose try is a drive of its own
  for (const event of events) {
    const c = classify(event, before),
      last = drives.at(-1),
      joinsTry = c.isTry && last?.result === 'td' && last.side === event.side,
      returnTry = c.isTry && !joinsTry && event.side === returnScorer,
      opens = !last || event.kind === 'kickoff' || (!joinsTry && (!last.open || event.side !== last.side)),
      drive = opens
        ? {
            side: event.kind === 'kickoff' ? otherSide(event.side) : event.side,
            bars: [],
            plays: 0,
            yards: 0,
            result: null,
            open: true,
          }
        : last,
      result = joinsTry ? drive.result : returnTry ? 'return-td' : driveResult(event, c),
      counts = playCounts(event, before),
      next = {
        ...drive,
        bars: [...drive.bars, playBar(event, before)],
        plays: drive.plays + counts.plays,
        yards: drive.yards + counts.yards,
        result,
        open: !result,
      };
    if (opens) drives.push(next);
    else drives[drives.length - 1] = next;
    if (event.score) before = event.score;
    returnScorer = c.returnTd ? otherSide(event.side) : null;
  }
  return drives;
}

const scrimmage = (side, yardLine, down = 1, toGo = null) => {
  const toGoal = FOOTBALL_FIELD.length - yardLine,
    need = toGo ?? Math.min(10, toGoal);
  return { phase: 'scrimmage', side, down, toGo: need, yardLine, goal: need >= toGoal };
};

/**
 * What a play leaves: { phase: 'scrimmage' | 'try' | 'kickoff', side, down, toGo, yardLine, goal }. yardLine is
 * counted from that side's own goal. It is read from the event alone, by the plain rules (a first down is ten yards,
 * or the goal line when that is nearer; a missed field goal and a touchback come out to the 20); the engine knows
 * better, so a page that has the match gives the view the real one (view.situation).
 */
export function nextSituation(event, before) {
  const c = classify(event, before),
    { side } = event,
    other = otherSide(side),
    took = firstPoint(cleanPath(event.path), TAKEN),
    kickoff = (kicker, yardLine = FOOTBALL_FIELD.kickoffLine) => ({
      phase: 'kickoff',
      side: kicker,
      down: 0,
      toGo: 0,
      yardLine,
      goal: false,
    });
  if (c.safety) return kickoff(side, FOOTBALL_FIELD.touchback);
  if (c.touchdown)
    return {
      phase: 'try',
      side: took ? other : side,
      down: 0,
      toGo: 0,
      yardLine: FOOTBALL_FIELD.tryLine,
      goal: false,
    };
  if (c.isTry || (event.kind === 'fg' && c.made)) return kickoff(side);
  if (event.kind === 'fg') return scrimmage(other, FOOTBALL_FIELD.touchback);
  if (c.flips) return scrimmage(other, FOOTBALL_FIELD.length - endSpot(event));
  // what is left of a kickoff or a punt is one its own side kept
  if (event.kind === 'kickoff' || event.kind === 'punt') return scrimmage(side, endSpot(event));
  const gain = gainOf(event),
    yardLine = lineOf(event) + gain,
    left = (event.toGo ?? 10) - gain;
  if (left <= 0) return scrimmage(side, yardLine);
  return scrimmage(side, yardLine, c.penalty ? event.down : (event.down ?? 0) + 1, left);
}
