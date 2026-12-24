// The football engine's field adapter: an engine event as the 2D field view reads it (docs/multisport/field2d.md, "What
// the engine's field adapter should provide"). The engine names what happened in its own words (a 'td' point, an
// 'int', a 'land'); the view draws from a small set of path actions and kinds. Nothing is added or invented: the same
// record, with the view's names. Pure, and the engine's event is never changed.
//
//   toFieldEvent(event)   the event for view.play() and view.reset()
//   toFieldEvents(events) the same for a list
//   situationOf(m)        what the next snap is, for view.situation: { phase, side, down, toGo, yardLine, goal }
//   rosterOf(m)           id -> { number, name }, for the dots on the field
const KICKED_AWAY = ['kickoff', 'punt'];
const KIND = { two: 'two-point' };
// engine action -> the view's, wherever it means the same on every play
const ACTION = { td: 'score', int: 'intercept', fumble: 'recover', downed: 'down', kneel: 'down' };

const isSpot = p => p.a === 'spot';
const lastLive = path => path.findLastIndex(p => !isSpot(p));

// A kick that is not at the posts: the kicker's own action, and who has the ball where it comes down.
function kickAction(event, point, i, path) {
  if (point.a === 'kick' && event.kind === 'punt') return 'punt';
  const returned = path.slice(i + 1).some(p => !isSpot(p));
  if (point.a === 'land') return returned ? 'field' : 'down';
  if (point.a === 'catch') return 'field';
  if (point.a === 'recover') return 'kept'; // an onside kick the kicking side got back
  return ACTION[point.a] ?? point.a;
}

/** An engine event in the field view's words. An event with no path (a timeout, a whistle) comes back as it is. */
export function toFieldEvent(event) {
  if (!Array.isArray(event?.path)) return event;
  const kicked = KICKED_AWAY.includes(event.kind),
    dead = lastLive(event.path),
    path = event.path.map((point, i) => {
      // a fumble is lost where the man went down, whatever stopped him there (a tackle, a sack)
      if (event.turnover === 'fumble' && i === dead) return { ...point, a: 'recover' };
      const a = kicked ? kickAction(event, point, i, event.path) : (ACTION[point.a] ?? point.a);
      return a === point.a ? point : { ...point, a };
    });
  return { ...event, kind: KIND[event.kind] ?? event.kind, path };
}
export const toFieldEvents = events => events.map(toFieldEvent);

/** The next snap as the match has it (the engine knows better than a reading of the last play). */
export function situationOf(m) {
  if (m.over || (!m.ball && !m.kick)) return null;
  if (m.phase === 'kickoff')
    return { phase: 'kickoff', side: m.kick.side, down: 0, toGo: 0, yardLine: m.kick.from, goal: false };
  if (m.phase === 'try')
    return { phase: 'try', side: m.ball.side, down: 0, toGo: 0, yardLine: m.ball.yardLine, goal: false };
  if (m.phase !== 'scrimmage') return null;
  const { side, down, toGo, yardLine } = m.ball;
  return { phase: 'scrimmage', side, down, toGo, yardLine, goal: toGo >= 100 - yardLine };
}

/** Every player of the match by id: { number, name, side }. */
export function rosterOf(m) {
  const roster = new Map();
  for (const side of ['home', 'away'])
    for (const p of m.teams[side].players) roster.set(p.id, { number: p.number, name: p.name, side });
  return roster;
}
