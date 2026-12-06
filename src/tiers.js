/* Rating tiers, the colour scale for single ratings and the weekly trend: data and pure functions, no DOM.

   A player card's frame shows the tier of its overall (TIERS, our own names; card.css draws each). A single rating
   (an attribute on the profile's hexagon, a Tryouts chip, a Full stats cell) is red, amber or green by RATING_BANDS,
   always with its number. The weekly trend is how far the overall has moved since last week, from the history the
   engine already keeps (p.hist: the skill after each game, which is the skill the next week starts on). */
import * as E from './engine.js';

/* The tiers, best first: an overall is in the first tier whose `min` it reaches. Bronze is under 65, Silver 65 to 71,
   Gold 72 to 77, Elite 78 to 83 and Legend 84 and up. */
export const TIERS = Object.freeze([
  Object.freeze({ key: 'legend', min: 84 }),
  Object.freeze({ key: 'elite', min: 78 }),
  Object.freeze({ key: 'gold', min: 72 }),
  Object.freeze({ key: 'silver', min: 65 }),
  Object.freeze({ key: 'bronze', min: 0 }),
]);
/* A single rating's band, best first: green from 75, amber from 60, red below. */
export const RATING_BANDS = Object.freeze([
  Object.freeze({ key: 'high', min: 75 }),
  Object.freeze({ key: 'mid', min: 60 }),
  Object.freeze({ key: 'low', min: 0 }),
]);
export const GLOW_PLAYS = 3; // a Legend card's glow plays at most this often in one visit to a page (the R85 pattern)

// The first row of `table` whose `min` the value reaches; the last row for anything lower, or that is no number.
const bandOf = (table, value) => (table.find(row => Number(value) >= row.min) ?? table.at(-1)).key;
/* The tier of an overall: 'legend', 'elite', 'gold', 'silver' or 'bronze'. */
export const tierOf = ovr => bandOf(TIERS, ovr);
/* The band of a single rating from 0 to 100: 'high', 'mid' or 'low'. Pass the number as it is shown. */
export const ratingBand = value => bandOf(RATING_BANDS, value);

/* How far a player's overall has moved since last week: the overall now, less the overall on the skill he started
   last week with. The history's last entry is the skill this week started on and the one before it last week's, so the
   figure covers last week's work and whatever this week's has added so far. After a single game last week's start is
   the skill the season began on (p.skill0). Null until there is something to compare with: a new season, a player who
   has just signed, or an old save with no history. */
export function weekTrend(p) {
  const hist = Array.isArray(p.hist) ? p.hist.filter(Number.isFinite) : [];
  if (!hist.length) return null;
  const before = hist.length > 1 ? hist.at(-2) : Number.isFinite(p.skill0) ? p.skill0 : null;
  if (before === null) return null;
  return E.ratings(p).ovr - E.ratings({ ...p, skill: before }).ovr;
}

/* Which Legend cards glow after a draw, and what to remember for the next one. `memo` is the last draw's (null before
   the first), `page` the page drawn and `ids` the Legend cards on it now. A card glows when it appears: on the page's
   first draw, or when it was not there on the draw before. Each card glows at most GLOW_PLAYS times in a visit, and a
   visit ends when another page is drawn. Nothing given is changed. */
export function glowStep(memo, page, ids) {
  const same = memo?.page === page,
    plays = new Map(same ? memo.plays : []),
    shown = same ? memo.shown : new Set();
  const glowing = [...new Set(ids)].filter(id => !shown.has(id) && (plays.get(id) ?? 0) < GLOW_PLAYS);
  for (const id of glowing) plays.set(id, (plays.get(id) ?? 0) + 1);
  return { memo: { page, plays, shown: new Set(ids) }, ids: glowing };
}
