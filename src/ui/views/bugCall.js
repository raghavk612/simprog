// The score bug's second row, as data and markup only (no DOM, so node's tests run it; ui/bugCall.js shows it and
// css/live.css draws it). For a moment the bug grows a row that calls what just happened: a made three with its
// shooter's points so far, a run of unanswered points, a timeout. Every figure is counted from the game's own plays.
import { t, formatNumber } from '../../i18n/index.js';
import { esc, html } from '../html.js';

export const RUN_MIN = 6; // unanswered points that make a run worth calling (a 6–0 run or better)
export const CALL_HOLD_MS = 3600; // how long the row stays before the bug is itself again
export const QUEUE_MAX = 1; // calls that wait behind the one showing; a newer one takes the oldest's place
export const RUN_SAID = [6, 10, 15]; // a run is read out as it first reaches each of these, not every time it grows
export const CALL_AGE_MAX = 1; // possessions a waiting call may be behind the game and still be shown

// Who a play's points belong to: a putback is the helper's basket (engine.js possession), anything else the shooter's.
const scorer = c =>
  c.putback === 'made' ? { id: c.helperId, name: c.helper } : { id: c.id, name: c.player };
// The Kangs are told apart by id; every visitor shares one, so they are told apart by name.
const sameScorer = (a, b, side) => (side === 0 ? a.id === b.id : a.name === b.name);
const pointsSoFar = (events, side, who) =>
  events.reduce((sum, e) => {
    const c = e.plays?.[side];
    return c?.points && sameScorer(scorer(c), who, side) ? sum + c.points : sum;
  }, 0);
// The game's plays in the order they happened, up to the one just resolved: each possession is the Kangs' play, then
// the visitors' (`side` is 0 or 1 within the last possession).
const playsThrough = (events, side) =>
  events.flatMap((e, i) => (i === events.length - 1 ? (e.plays ?? []).slice(0, side + 1) : (e.plays ?? [])));
// The run as the plays stand: the team that scored last, and its points since the other side last scored.
function trailingRun(plays) {
  let team = null,
    n = 0;
  for (let i = plays.length - 1; i >= 0; i--) {
    if (!plays[i]?.points) continue;
    if (team && plays[i].team !== team) break;
    team = plays[i].team;
    n += plays[i].points;
  }
  return { team, n };
}

// The calls the play just resolved has earned, in the order they show: `events` are the game's possessions up to the
// one on the court, and `side` is which of its two plays resolved (0 the Kangs', 1 the visitors').
export function playCalls(events, side) {
  const play = events?.at(-1)?.plays?.[side];
  if (!play) return [];
  const calls = [];
  if (play.three && play.outcome === 'made')
    calls.push({
      kind: 'three',
      team: play.team,
      player: play.player,
      pts: pointsSoFar(events, side, scorer(play)),
    });
  // a run is called by the play that adds to it (never by an empty trip), and `said` when that play took it to a mark
  const run = play.points ? trailingRun(playsThrough(events, side)).n : 0;
  if (run >= RUN_MIN)
    calls.push({
      kind: 'run',
      team: play.team,
      n: run,
      said: RUN_SAID.some(mark => run - play.points < mark && mark <= run),
    });
  return calls;
}
// Whether a call that waited behind another is still worth showing, with the game where it is now: `events` are the
// possessions shown so far and `side` the last of their plays to resolve. A call more than CALL_AGE_MAX possessions old
// (`call.at` is the possession that earned it, where the caller knows it) is stale; a run must still stand, so "6–0" is
// never shown once the other team has answered.
export function callStands(call, events, side) {
  const now = events?.at(-1)?.number;
  if (Number.isFinite(call.at) && Number.isFinite(now) && now - call.at > CALL_AGE_MAX) return false;
  if (call.kind !== 'run') return true;
  const run = trailingRun(playsThrough(events ?? [], side));
  return run.team === call.team && run.n >= call.n;
}
// The Kangs' timeout (the visitors call none), with how many they have left.
export const timeoutCall = left => ({ kind: 'timeout', team: 'home', left });

// A call's words: the tag on its gold plate, the line beside it, and what a screen reader is told on top of the play's
// own commentary ('' when that already says it, and for a run between its marks). `names` are the two teams,
// { us, them }.
export function callWords(call, { us, them }) {
  const team = call.team === 'home' ? us : them;
  if (call.kind === 'three')
    return {
      tag: t('box.tp'),
      text: t('bug.call.scorer', { player: call.player, pts: formatNumber(call.pts) }),
      say: '',
    };
  if (call.kind === 'run') {
    const n = formatNumber(call.n);
    return {
      tag: `${n}–0`,
      text: t('bug.call.run', { team }),
      say: call.said ? t('bug.call.runSay', { team, n }) : '',
    };
  }
  return { tag: t('timeout.title'), text: t('bug.call.left', { team, n: formatNumber(call.left) }), say: '' };
}

// The row itself, always in the bug so a call has somewhere to land: empty and out of sight with no call, and with one
// (`call` carries its kind, team, tag and text) the plate that shows. Decoration: the play is announced where it
// resolves (playback.js reportPlay), so a screen reader is not told twice.
export function callRowHtml(call) {
  if (!call) return '<span class="bug-call" aria-hidden="true"></span>';
  return html`
    <span class="bug-call on bug-call-${call.team === 'home' ? 'home' : 'away'}" data-kind="${esc(call.kind)}" aria-hidden="true">
      <b class="bug-call-tag">${esc(call.tag)}</b><span class="bug-call-text">${esc(call.text)}</span><i class="bug-call-glint"></i>
    </span>`;
}

// What waits behind the call showing, with `item` added: never more than QUEUE_MAX, the oldest making room.
export const queued = (waiting, item) => [...waiting, item].slice(-QUEUE_MAX);
