// One soccer event as the pitch shows it: how the ball travels, when it is decided, who is named in it and where
// each of them stands, the shot's marker, and its result in a word. Pure and without a DOM (tests/soccerField.test.js
// reads it); soccer.js turns it into a scene for a moment of the play and soccerDraw.js paints that.
//
// Units are the engine contract's: the pitch is 0 to 100 long and 0 to 100 wide and home attacks left to right all
// match, so a path is read as it is given (no turning by side, unlike football).
//
// An event names its players by what it is (docs/multisport/engine-contract.md; the soccer engine's order):
//   goal            the scorer, then whoever set it up
//   save, block     the shooter, the keeper or the defender who stopped it, whoever set it up
//   miss            the shooter, whoever set it up
//   pk              the kicker, the keeper
//   tackle, intercept, clear, claim   the player who won it, the player who lost it
//   foul            the player who fouled, the player fouled
//   offside         the runner, the passer;   out   the passer
// `sideOf(id)` says which team a player is on when the page knows (env.playerOf(id).side); without it the order alone
// is trusted.
import { clamp } from './geometry.js';
import { cleanPath, decidedAt } from './path.js';
import { soccerKey } from './soccerLabels.js';
import { SHOT_KINDS, other } from '../../sports/soccer/rules.js';

const DECIDING = new Set([
  ...['goal', 'save', 'miss', 'block', 'out', 'offside', 'foul'],
  ...['tackle', 'intercept', 'clear', 'claim'],
]);
const LOFTED = new Set(['cross', 'long', 'clear', 'corner', 'goalkick', 'lob']);
const LOFT_SHARE = 0.16; // how high a lofted ball goes, as a share of how far it flies
const BESIDE = 2.4; // two players at one spot stand this far apart, in pitch units
const GOAL_MOUTH = { near: 1.5, far: 98.5 };

/** How the ball gets from one path point to the next (path.js `travel`). */
export const soccerTravel = (from, to, dist) =>
  LOFTED.has(from.a) ? { mode: 'air', peak: clamp(dist * LOFT_SHARE, 2, 10) } : { mode: 'ground', peak: 0 };

/** When the play is decided, in seconds along its path: at the first point whose action ends it. */
export const decided = event => decidedAt(cleanPath(event.path), DECIDING);

/** Anything struck at goal, which the pitch marks where it was struck: a shot in play or a kick of the shootout (the
    report's isShot, its shots of the match, leaves the kicks out). */
export const isStrike = event => SHOT_KINDS.includes(event?.kind) || event?.kind === 'pk';

// The point a shot was struck from in a cleaned path: its last 'shot' point, else the one before the end.
const struckIn = path => path.findLast(p => p.a === 'shot') ?? path.at(-2) ?? path.at(-1) ?? null;

/** Where a shot was struck from and when: the path's last 'shot' point (null for an event that is no shot). */
export function shotPoint(event) {
  return isStrike(event) ? struckIn(cleanPath(event.path)) : null;
}

// The ids after the first, told apart by side: the first on the other team stopped it, the first on the shooter's
// own set it up. Without sides the engine's order is trusted (the stopper before the maker).
function helpers(event, sideOf) {
  const rest = event.players.slice(1),
    known = rest.map(id => sideOf(id)).every(Boolean);
  if (!known) return event.kind === 'goal' || event.kind === 'miss' ? [null, rest[0]] : [rest[0], rest[1]];
  return [rest.find(id => sideOf(id) !== event.side), rest.find(id => sideOf(id) === event.side)];
}
const beside = (point, dx) => ({ x: clamp(point.x + dx, 0, 100), y: point.y });

/**
 * Who is named in the event and where: [{ id, role, team, x, y, t, key }]. `t` is when the ball reaches him (seconds
 * along the path) and `key` marks the one the play belongs to (his name is drawn first). `team` is the side he plays
 * for: read from `sideOf` when it knows, else from his role. An event with no path names nobody on the pitch.
 */
export function castOf(event, sideOf = () => null) {
  const path = cleanPath(event?.path),
    ids = Array.isArray(event?.players) ? event.players : [];
  if (!path.length || !ids.length) return [];
  const end = path.at(-1),
    before = path.at(-2) ?? end,
    attack = event.side,
    defence = other(attack),
    cast = [],
    add = (id, role, team, point, key = false) => {
      if (id == null || cast.some(c => c.id === id)) return;
      cast.push({ id, role, team: sideOf(id) ?? team, x: point.x, y: point.y, t: point.t ?? end.t, key });
    };
  if (isStrike(event)) {
    // found in this path, not in another cleaned copy (cleanPath returns new points), so the one before it is there
    const struck = struckIn(path),
      setUp = path[path.indexOf(struck) - 1] ?? null,
      [stopper, maker] = helpers(event, sideOf),
      mouth = { x: end.x > 50 ? GOAL_MOUTH.far : GOAL_MOUTH.near, y: 50, t: end.t };
    add(ids[0], event.kind === 'pk' ? 'kicker' : 'shooter', attack, struck, true);
    // a kick from the mark: the keeper is on his line unless he reached it
    if (event.kind === 'pk') add(ids[1], 'keeper', defence, end.a === 'save' ? end : mouth);
    else if (event.kind === 'save') add(stopper, 'keeper', defence, end);
    else if (event.kind === 'block') add(stopper, 'defender', defence, end);
    if (setUp) add(maker, 'maker', attack, setUp);
    return cast;
  }
  switch (event.kind) {
    case 'tackle':
      add(ids[0], 'winner', defence, end, true);
      add(ids[1], 'loser', attack, { ...beside(end, attack === 'home' ? -BESIDE : BESIDE), t: end.t });
      break;
    case 'intercept':
      add(ids[0], 'winner', defence, end, true);
      add(ids[1], 'loser', attack, before);
      break;
    case 'clear': {
      const cleared = path.findLast(p => p.a === 'clear') ?? end;
      add(ids[0], 'winner', defence, cleared, true);
      add(ids[1], 'loser', attack, path[path.indexOf(cleared) - 1] ?? cleared);
      break;
    }
    case 'claim':
      add(ids[0], 'keeper', defence, end, true);
      add(ids[1], 'loser', attack, before);
      break;
    case 'offside':
      add(ids[0], 'runner', attack, end, true);
      add(ids[1], 'passer', attack, before);
      break;
    case 'out':
      add(ids[0], 'passer', attack, before, true);
      break;
    case 'foul': {
      const fouler = event.foulBy ?? defence;
      add(ids[0], 'fouler', fouler, { ...beside(end, fouler === 'home' ? -BESIDE : BESIDE), t: end.t }, true);
      add(ids[1], 'fouled', other(fouler), end);
      break;
    }
    default:
  }
  return cast;
}

/**
 * The play's result in a word, for the plate over the spot where it was decided: { word, key, tone, side } (word:
 * its name in soccerLabels.js; side: the team
 * the moment went to, whose colour edges the plate). Null for an event that says nothing of its own on the pitch
 * (a kick-off). Tones: 'score' (a goal), 'whistle' (a foul, offside, a penalty), 'dead' (out of play), 'play'.
 */
export function playResult(event) {
  const attack = event.side,
    defence = other(attack),
    word = (name, tone = 'play', side = attack) => ({ word: name, key: soccerKey(name), tone, side });
  switch (event.kind) {
    case 'goal':
      return word('goal', 'score');
    case 'save':
      return word('saved', 'play', defence);
    case 'miss':
      return word('wide', 'dead', defence);
    case 'block':
      return word('blocked', 'play', defence);
    case 'pk':
      return event.chance?.made
        ? word('pkGoal', 'score')
        : word(event.path?.at(-1)?.a === 'save' ? 'pkSave' : 'pkMiss', 'dead', defence);
    case 'offside':
      return word('offside', 'whistle', defence);
    case 'foul':
      return word(event.penalty ? 'penalty' : 'foul', 'whistle', other(event.foulBy ?? defence));
    case 'out':
      return word(event.stoppage?.kind === 'goalKick' ? 'goalKick' : 'throwIn', 'dead', defence);
    case 'clear':
      return event.stoppage?.kind === 'corner' ? word('corner', 'dead') : word('clear', 'play', defence);
    case 'tackle':
    case 'intercept':
    case 'claim':
      return word(event.kind, 'play', defence);
    default:
      return null;
  }
}

/**
 * What an event with no place on the pitch says across it: { key, tone, id } (id: the player it is about, named under
 * the words). A card, a change, a whistle; null for anything else.
 */
export function bannerOf(event) {
  const word = (name, tone = 'play') => ({
    word: name,
    key: soccerKey(name),
    tone,
    id: event.players?.[0] ?? null,
    side: event.side ?? null,
  });
  if (event.kind === 'card') return word(event.card === 'yellow' ? 'yellow' : 'red', `card-${event.card}`);
  if (event.kind === 'sub') return word(event.players?.length > 1 ? 'sub' : 'subBack');
  if (event.kind === 'tactic') return word('tactic');
  if (event.kind === 'period' && event.period) return { ...word(event.period, 'whistle'), id: null };
  return null;
}
