// Substitutions: the coach's (made at the next stoppage, NFHS 3-3), the one a caution forces, and the staff's own,
// fresh legs for tired ones.
import { TACTICS } from './tactics.js';
import { FATIGUE, ratingsInMatch, withCondition } from './players.js';
import { RULES, SIDES, other } from './rules.js';

/* The staff's own changes: not before `from` seconds of the first half, no more than `perStoppage` by a team at
   one stoppage and `most` in a match, and never the keeper. */
export const SUBS = { from: 30 * 60, perStoppage: 2, most: 7 };

const indexOf = (m, side, id) => m.teams[side].players.findIndex(p => p.id === id);
/** Free to come on: off the pitch, not sent off, and not a cautioned player at the stoppage he left at
    (`lineup.wait`: he may come back at his team's next one, NFHS 3-3-1). */
export const onBench = (m, side, i) => {
  const { slots, off, wait } = m.lineup[side];
  return !slots.includes(i) && !off.includes(i) && !wait.includes(i);
};
/* How the players of a match's squad would play a role now, legs and spirits included: a function of a player's
   index and the role (the ratings by attributes and fit are the match's remembered table, players.js). */
function ratingNow(players) {
  const table = ratingsInMatch(players);
  return (i, role) => withCondition(table[i][role], players[i]);
}
const roleAt = (m, side, slot) => TACTICS.formation[m.tactics[side].formation].slots[slot].role;
/* The bench player who would play a slot best now: one the coach has not taken off, if there is one; -1: nobody. */
function bestFor(m, side, slot) {
  const { players } = m.teams[side],
    role = roleAt(m, side, slot),
    free = players.map((_, i) => i).filter(i => onBench(m, side, i)),
    unpinned = free.filter(i => !m.lineup[side].pinned.includes(i)),
    now = ratingNow(players),
    rating = i => now(i, role);
  return (unpinned.length ? unpinned : free).reduce(
    (best, i) => (best < 0 || rating(i) > rating(best) ? i : best),
    -1,
  );
}

/** The average rating of the eleven as it stands (an empty slot counts for nothing less: the men short are
    counted apart, stats.js), from attributes and fit; with `now`, as it plays now: tired legs and spirits count. */
export function strengthOf(m, side, now = false) {
  const { players } = m.teams[side],
    table = ratingsInMatch(players),
    shape = TACTICS.formation[m.tactics[side].formation].slots,
    { slots } = m.lineup[side];
  let sum = 0,
    count = 0;
  for (let s = 0; s < slots.length; s++) {
    const i = slots[s];
    if (i === null) continue;
    const rating = table[i][shape[s].role];
    sum += now ? withCondition(rating, players[i]) : rating;
    count++;
  }
  return count ? sum / count : 0;
}
/** The same as the eleven plays now: with its energy and its morale (what win probability reads). */
export const strengthNow = (m, side) => strengthOf(m, side, true);

/**
 * The coach's change. A player on the pitch for one on the bench: made at the next stoppage (a 'sub' event). Two
 * players on the pitch: they swap places at once. Either way the staff's own changes leave both alone afterwards.
 * During kicks from the mark and after the match nothing is changed.
 */
export function substitute(m, side, outId, inId) {
  // a side is one of the two, never a name inherited from Object.prototype ('toString', '__proto__')
  if (!SIDES.includes(side)) throw new Error(`soccer: no side "${side}" (use home or away)`);
  // Once the kicks from the mark begin, and after the final whistle, no change is made: nothing is queued and
  // nobody changes places. Only the players on the field when overtime ends kick (rules.js), and each kicker's
  // chance is already worked out against the keeper he faces (shootout.js: win probability reads it).
  if (m.over || m.phase === 'shootout') return;
  const out = indexOf(m, side, outId),
    into = indexOf(m, side, inId),
    lineup = m.lineup[side];
  if (out < 0 || into < 0) throw new Error(`soccer: no player ${out < 0 ? outId : inId} on the ${side} team`);
  if (out === into) throw new Error('soccer: a player cannot replace himself');
  if (lineup.off.includes(out) || lineup.off.includes(into))
    throw new Error('soccer: a player who was sent off takes no further part');
  const from = lineup.slots.indexOf(out),
    to = lineup.slots.indexOf(into);
  if (from < 0) throw new Error(`soccer: ${m.teams[side].players[out].name} is not on the pitch`);
  lineup.pinned = [...new Set([...lineup.pinned, out, into])];
  if (to >= 0) {
    [lineup.slots[from], lineup.slots[to]] = [into, out];
    m.strength[side] = strengthOf(m, side);
    return;
  }
  m.pending[side] = [...m.pending[side].filter(([o, i]) => o !== out && i !== into), [out, into]];
}

/* The keeper's own change, whatever the minute. An outfield player stands in goal (the keeper was sent off) and
   there is a keeper on the bench: he comes on for the outfield player the team loses least in (makeSub puts him in
   goal). Or the better keeper is on the bench (he was cautioned and had to leave, NFHS 3-3-1): he goes back in for
   the one who stood in. Never for tired legs: a keeper's are not. */
function keeperOn(m, side) {
  const lineup = m.lineup[side],
    { players } = m.teams[side],
    shape = TACTICS.formation[m.tactics[side].formation].slots,
    table = ratingsInMatch(players),
    now = ratingNow(players),
    inGoal = lineup.slots[0];
  if (inGoal === null) return null;
  let into = -1,
    out = -1;
  players.forEach((p, i) => {
    if (p.pos !== 'GK' || !onBench(m, side, i) || lineup.pinned.includes(i)) return;
    if (into < 0 || now(i, 'GK') > now(into, 'GK')) into = i;
  });
  if (into < 0) return null;
  if (players[inGoal].pos === 'GK') {
    const better = table[into].GK > table[inGoal].GK && now(into, 'GK') > now(inGoal, 'GK') * FATIGUE.fresher;
    return better && !lineup.pinned.includes(inGoal) ? { side, out: inGoal, into, auto: true } : null;
  }
  for (let s = 1; s < lineup.slots.length; s++) {
    const i = lineup.slots[s];
    if (i === null || lineup.pinned.includes(i)) continue;
    if (out < 0 || now(i, shape[s].role) < now(out, shape[lineup.slots.indexOf(out)].role)) out = i;
  }
  return out < 0 ? null : { side, out, into, auto: true, reshape: true };
}

/* The staff's best change now: the tired player whose slot a rested one would play best, by how much better. */
function autoSub(m, side) {
  const lineup = m.lineup[side],
    { players } = m.teams[side],
    shape = TACTICS.formation[m.tactics[side].formation].slots;
  if (m.tactics[side].subs !== 'auto') return null;
  const keeper = keeperOn(m, side);
  if (keeper) return keeper;
  if (lineup.auto >= SUBS.most) return null;
  if (m.clock.period === 1 && m.clock.sec < SUBS.from) return null;
  const now = ratingNow(players);
  let best = null,
    gain = 0,
    bench = null; // who may come on: the same for every tired player, so listed once, when the first is found
  for (let s = 1; s < lineup.slots.length; s++) {
    const out = lineup.slots[s];
    if (out === null || players[out].energy >= FATIGUE.tired || lineup.pinned.includes(out)) continue;
    bench ??= players.map((_, i) => i).filter(i => onBench(m, side, i) && !lineup.pinned.includes(i));
    const { role } = shape[s],
      tired = now(out, role) * FATIGUE.fresher;
    for (const i of bench) {
      const better = now(i, role) - tired;
      if (better > gain) [best, gain] = [{ side, out, into: i, auto: true }, better];
    }
  }
  return best;
}

/**
 * The change a caution forces (NFHS 3-3-1: the cautioned player leaves the field and may be replaced): the coach's
 * own change for him if one is waiting, else the bench player who would play his slot best now. Returns the change,
 * or null when nobody can come on (the team plays a man short until its next stoppage).
 */
export function cautionChange(m, side, out) {
  const queued = m.pending[side].find(([o, i]) => o === out && onBench(m, side, i));
  if (queued) {
    m.pending[side] = m.pending[side].filter(change => change !== queued);
    return { side, out, into: queued[1], auto: false, forced: true };
  }
  const into = bestFor(m, side, m.lineup[side].slots.indexOf(out));
  return into < 0 ? null : { side, out, into, auto: false, forced: true };
}

/* A team a man short for a caution, not a red card: the best free player comes (back) on into the empty slot. */
function backOn(m, side) {
  const { slots } = m.lineup[side],
    empty = slots.indexOf(null);
  if (empty < 0) return null;
  const on = slots.filter(i => i !== null).length;
  if (on >= RULES.onField - m.reds[side]) return null;
  const into = bestFor(m, side, empty);
  return into < 0 ? null : { side, out: null, into, auto: false, back: true };
}

/** The end of overtime with the match level is a stoppage like the end of any period: a team short for a caution
    has its player back on before the kicks from the mark (only those on the field then may kick, rules.js).
    Returns the change, or null. */
export function backForKicks(m) {
  for (const side of SIDES) m.lineup[side].wait = [];
  for (const side of SIDES) {
    const back = backOn(m, side);
    if (back) return back;
  }
  return null;
}

/* Who may change at this stoppage (NFHS 3-3-1): at a throw-in or a corner kick only the team with the ball, and
   its opponent once it has; at a goal kick, after a goal, at a caution and between periods either team. */
const RESTRICTED = ['throwIn', 'corner'];
function mayChange(m, side) {
  const stop = m.stoppage;
  return !stop || !RESTRICTED.includes(stop.kind) || side === stop.side || m.subsNow[stop.side] > 0;
}
/* The order the two benches are asked in: the team with the ball first at a throw-in or a corner, else `order`. */
function turns(m, order) {
  const stop = m.stoppage,
    first = stop && RESTRICTED.includes(stop.kind) ? stop.side : null;
  return (first ? [first, other(first)] : order).filter(side => mayChange(m, side));
}

/** The next change to make at this stoppage, or null: a team short for a caution back to its number first, then
    the coach's, then the staff's, each by the sides that may change now. */
export function nextSub(m) {
  const inTurn = turns(m, SIDES);
  for (const side of inTurn) {
    const back = backOn(m, side);
    if (back) return back;
  }
  for (const side of inTurn) {
    if (!m.pending[side].length) continue; // the coach has asked for nothing
    const { slots, off } = m.lineup[side],
      // a change overtaken by events (the player was sent off, has already come off or is already on) is dropped;
      // one that brings on a cautioned player waits for the next stoppage
      live = m.pending[side].filter(
        ([out, into]) => slots.includes(out) && !slots.includes(into) && !off.includes(into),
      ),
      ready = live.findIndex(([, into]) => onBench(m, side, into));
    m.pending[side] = live.filter((_, k) => k !== ready);
    if (ready >= 0) return { side, out: live[ready][0], into: live[ready][1], auto: false };
  }
  // each bench has its own turn at a stoppage: the one that has changed least so far goes first
  for (const side of turns(m, m.subsNow.away < m.subsNow.home ? ['away', 'home'] : ['home', 'away'])) {
    const sub = m.subsNow[side] < SUBS.perStoppage ? autoSub(m, side) : null;
    if (sub) return sub;
  }
  return null;
}

/** Makes the change: the new player takes the slot (an empty one when he comes back on for nobody). Returns the
    two players, [on, off] (off: null for nobody). */
export function makeSub(m, { side, out, into, auto }) {
  const lineup = m.lineup[side],
    { players } = m.teams[side],
    slot = lineup.slots.indexOf(out),
    inGoal = lineup.slots[0];
  lineup.slots[slot] = into;
  // a keeper who comes on while an outfield player stands in goal takes the goal: the stand-in plays where he came on
  if (slot > 0 && players[into].pos === 'GK' && inGoal !== null && players[inGoal].pos !== 'GK')
    [lineup.slots[0], lineup.slots[slot]] = [into, inGoal];
  if (auto) lineup.auto++;
  m.subsNow[side]++;
  m.strength[side] = strengthOf(m, side);
  return [players[into], out === null ? null : players[out]];
}
