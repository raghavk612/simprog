// The Roster screen's court model, with no DOM so node's tests can run it: where the starting five stand on the half
// court, who is on the bench, the order profiles flip through, and how the starting five rates. Engine only.
import * as E from '../../engine.js';

const ovr = p => E.ratings(p).ovr;
const byOvr = (a, b) => ovr(b) - ovr(a);
const END_SPOTS = [0, 4];
const FILL_ORDER = [2, 1, 3, 0, 4];
const oneDecimal = n => Math.round(n * 10) / 10;
const avgOvr = players => (players.length ? players.reduce((sum, p) => sum + ovr(p), 0) / players.length : 0);

/* Forwards, best first, take the end spots; the rest, best first, fill 2, 1, 3, 0, 4 skipping what is taken. */
export function courtOrder(s) {
  const starters = s.players.filter(p => p.starter).sort(byOvr);
  const forwards = starters.filter(p => E.bio(p).position === 'Forward').slice(0, END_SPOTS.length);
  const spots = Array(5).fill(null);
  forwards.forEach((p, i) => (spots[END_SPOTS[i]] = p));
  const rest = starters.filter(p => !forwards.includes(p));
  for (const spot of FILL_ORDER) {
    if (spots[spot] === null && rest.length) spots[spot] = rest.shift();
  }
  const bench = s.players.filter(p => !p.starter).sort(byOvr);
  return { starters: spots, bench };
}

/* Player ids in the order profiles flip: court spots 0–4, then the bench. */
export function flipOrder(s) {
  const { starters, bench } = courtOrder(s);
  return [...starters, ...bench].filter(Boolean).map(p => p.id);
}

/* The starters' mean OVR, whether they are what autoLineup would pick, and how far below that best mean they sit. */
export function lineupRating(s) {
  const mine = s.players.filter(p => p.starter);
  const clone = structuredClone(s);
  E.autoLineup(clone);
  const picked = clone.players.filter(p => p.starter);
  const pickedIds = new Set(picked.map(p => p.id));
  const avg = oneDecimal(avgOvr(mine));
  return {
    avg,
    best: mine.length === picked.length && mine.every(p => pickedIds.has(p.id)),
    gap: Math.max(0, oneDecimal(oneDecimal(avgOvr(picked)) - avg)),
  };
}

/* Sit one starter and start another. Nothing changes during a live game. */
export function swapStarter(s, outId, inId) {
  if (s.match) throw Error('Finish the current game first.');
  E.setStarter(s, outId, false);
  E.setStarter(s, inId, true);
}
