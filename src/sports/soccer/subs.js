// Substitutions: the coach's (made at the next stoppage, NFHS 3-3) and the staff's own, fresh legs for tired ones.
import { TACTICS } from './tactics.js';
import { FATIGUE, ratedNow, rated } from './players.js';
import { SIDES } from './rules.js';

/* The staff's own changes: not before `from` seconds of the first half, no more than `perStoppage` by a team at
   one stoppage and `most` in a match, and never the keeper. */
export const SUBS = { from: 30 * 60, perStoppage: 2, most: 7 };

const indexOf = (m, side, id) => m.teams[side].players.findIndex(p => p.id === id);
export const onBench = (m, side, i) => !m.lineup[side].slots.includes(i) && !m.lineup[side].off.includes(i);

/** The average rating of the eleven as it stands (an empty slot counts for nothing less: the men short are
    counted apart, stats.js). */
export function strengthOf(m, side) {
  const { players } = m.teams[side],
    shape = TACTICS.formation[m.tactics[side].formation].slots;
  let sum = 0,
    count = 0;
  m.lineup[side].slots.forEach((i, s) => {
    if (i === null) return;
    sum += rated(players[i], shape[s].role);
    count++;
  });
  return count ? sum / count : 0;
}

/**
 * The coach's change. A player on the pitch for one on the bench: made at the next stoppage (a 'sub' event). Two
 * players on the pitch: they swap places at once. Either way the staff's own changes leave both alone afterwards.
 */
export function substitute(m, side, outId, inId) {
  // a side is one of the two, never a name inherited from Object.prototype ('toString', '__proto__')
  if (!SIDES.includes(side)) throw new Error(`soccer: no side "${side}" (use home or away)`);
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

/* The staff's best change now: the tired player whose slot a rested one would play best, by how much better. */
function autoSub(m, side) {
  const lineup = m.lineup[side],
    { players } = m.teams[side],
    shape = TACTICS.formation[m.tactics[side].formation].slots;
  if (m.tactics[side].subs !== 'auto' || lineup.auto >= SUBS.most) return null;
  if (m.clock.period === 1 && m.clock.sec < SUBS.from) return null;
  let best = null,
    gain = 0;
  for (let s = 1; s < lineup.slots.length; s++) {
    const out = lineup.slots[s];
    if (out === null || players[out].energy >= FATIGUE.tired || lineup.pinned.includes(out)) continue;
    const now = ratedNow(players[out], shape[s].role) * FATIGUE.fresher;
    for (let i = 0; i < players.length; i++) {
      if (!onBench(m, side, i) || lineup.pinned.includes(i)) continue;
      const better = ratedNow(players[i], shape[s].role) - now;
      if (better > gain) [best, gain] = [{ side, out, into: i, auto: true }, better];
    }
  }
  return best;
}

/** The next change to make at this stoppage, or null: the coach's first, then the staff's. */
export function nextSub(m) {
  for (const side of ['home', 'away']) {
    while (m.pending[side].length) {
      const [out, into] = m.pending[side][0];
      m.pending[side] = m.pending[side].slice(1);
      // a change overtaken by events (the player was sent off, or has already come off) is dropped
      if (m.lineup[side].slots.includes(out) && onBench(m, side, into))
        return { side, out, into, auto: false };
    }
  }
  // each bench has its own turn at a stoppage: the one that has changed least so far goes first
  const order = m.subsNow.away < m.subsNow.home ? ['away', 'home'] : ['home', 'away'];
  for (const side of order) {
    const sub = m.subsNow[side] < SUBS.perStoppage ? autoSub(m, side) : null;
    if (sub) return sub;
  }
  return null;
}

/** Makes the change: the new player takes the slot. Returns the two players, [on, off]. */
export function makeSub(m, { side, out, into, auto }) {
  const lineup = m.lineup[side],
    { players } = m.teams[side];
  lineup.slots[lineup.slots.indexOf(out)] = into;
  if (auto) lineup.auto++;
  m.subsNow[side]++;
  m.strength[side] = strengthOf(m, side);
  return [players[into], players[out]];
}
