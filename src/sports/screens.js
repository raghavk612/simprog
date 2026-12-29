// What the shared coaching screens ask of the sport being played (docs/multisport/screens.md): each sport's registry
// entry (index.js) carries its part as data and pure functions (its positions, roster shape, stat columns, practice
// sessions, awards, the pages it does not have), and the pages read it through here. Basketball's pages are the
// shell's own: `otherSport(s)` is how a shared page asks whether another sport's drawing takes its place. No DOM.
import { shortRoster } from '../engine.js';
import { gearNameKey as sharedGearKey } from '../gear.js';
import { t, has, counted, formatNumber, localeTag } from '../i18n/index.js';
import { DEFAULT_SPORT, sportById } from './index.js';
import { matchRating } from './season.js';

/** The registry entry of the save's sport; a save with no `sport` (every basketball save) or an unknown one is
    basketball's. */
export const sportEntry = s => sportById(s?.sport ?? DEFAULT_SPORT) ?? sportById(DEFAULT_SPORT);
/** The entry of a save that is another sport's than basketball, else null: the shared pages' guard. */
export function otherSport(s) {
  const entry = sportEntry(s);
  return entry.id === DEFAULT_SPORT ? null : entry;
}
/** The title's next game (title.js titleMatchup) before a season exists counts the level's published games, but
 *  another sport's season adds its playoff rounds to them (season.js createSeason): its count is that of `preview`, the
 *  season the title would start (landing.js titlePreview), as its hub counts once it has. A season under way, or
 *  basketball's preview, gives `m` back as it is. */
export function titleCount(m, preview) {
  if (m.continuing || !otherSport(preview) || !preview.schedule?.length) return m;
  return { ...m, games: preview.schedule.length };
}
/** A locale key in the sport's own block: nameKey(entry, 'pos', 'QB') is 'football.pos.QB'. */
export const nameKey = (entry, kind, id) => `${entry.names}.${kind}.${id}`;
/** The Roster's words a sport says its own way (<names>.chart.<word>, with <names>.chart.string.<i> for each string
    its chart shows): what its chart is called, and so its button, its notices, its note, the way back to it and a
    player who is not on it. */
export const CHART_WORDS = Object.freeze([
  'best',
  'set',
  'stands',
  'stale',
  'note',
  'back',
  'weakUnit',
  'offChart',
]);

/** "Set my best depth chart" as the Roster runs it (the sport's roster.setBest), with what to tell the coach:
    { outcome, changed }. `outcome` is 'set' (picked again), 'stands' (already the best) or 'short' (fewer than the
    sport's minimum may play, so no chart can be picked: a stale one is cleared); `changed` whether the save changed.
    Throws during a game and once the season is over. */
export function pickBestChart(s) {
  const changed = otherSport(s).roster.setBest(s);
  if (shortRoster(s)) return { outcome: 'short', changed };
  return { outcome: changed ? 'set' : 'stands', changed };
}

/** A player the shared layer has just added (an inbox walk-on: engine.js addWalkOn) gets the sport's position and
    attributes at once (its roster.adopt), so his profile and rating are the sport's before the next kickoff. The
    depth chart is left as it stands (it is picked at kickoff). Basketball's players need nothing. */
export function adoptNewcomers(s) {
  otherSport(s)?.roster.adopt?.(s);
}

/** The pages the sport has no use for: { [route]: reason } (the reason is the sport's own: <names>.hidden.<reason>). */
export const hiddenPages = s => sportEntry(s).hidden ?? {};
/** A section's pages (nav.js NAV rows) without the ones the save's sport hides. */
export const shownPages = (s, pages) => pages.filter(v => !Object.hasOwn(hiddenPages(s), v));
/** Whether the assistant coach's lessons (and the first-game walkthrough) are this sport's: they are basketball's. */
export const hasLessons = s => sportEntry(s).lessons !== false;
/** The practice sessions the sport's Prep lists, in order, and whether each is earned in a drill. */
export const practiceOf = s => sportEntry(s).practice;
/** The sport's playable drill for a practice session, or null when the session runs as it is planned: the mount its
    chunk registers (`drill`: src/sports/chunks/<sport>.js; `drill(root, key, onDone)` returns its teardown as
    basketball's mountDrill does, or null where it cannot be played), for the sessions its `practice.game` lists.
    Basketball's drills are its own (src/drills.js). `entry` is for node's tests. */
export function sportDrill(s, key, entry = otherSport(s)) {
  return entry?.practice.game?.includes(key) && typeof entry.drill === 'function' ? entry.drill : null;
}
/** Whether the sport's Prep earns this session in a playable drill of its own (its card says so). */
export const hasSportDrill = (s, key) => !!otherSport(s)?.practice.game?.includes(key);
/** What a drill's result trains, basketball's and another sport's alike: a pass runs the session, with the engine's
    perfect-drill bonus for a perfect one; a miss runs nothing, and its card stays in its day. Returns whether the
    session ran. `train` is the engine's. */
export function trainDrilled(train, s, key, r) {
  if (!r.passed) return false;
  train(s, key, 'all', { perfect: !!r.perfect && !r.skipped });
  return true;
}
/** The words of another sport's drill result on the run's card, as locale keys: { msg, badge }. `msg` takes
    {{name}}, {{log}}, {{made}} and {{total}}. */
export function sportDrillWords(r) {
  if (!r.passed) return { msg: 'sportDrills.missed', badge: 'sportDrills.badgeMissed' };
  return r.perfect
    ? { msg: 'sportDrills.perfect', badge: 'practice.badgePerfect' }
    : { msg: 'sportDrills.passed', badge: 'sportDrills.badgePassed' };
}
/** A practice session's locale keys where the sport has its own words for it (football's two skill sessions), else
    null: { name, desc }. The session and its effects are the shared one's (engine.js plans). */
export function sessionWords(s, key) {
  const entry = otherSport(s);
  return entry?.practice.named?.includes(key)
    ? { name: nameKey(entry, 'prep', `${key}.name`), desc: nameKey(entry, 'prep', `${key}.desc`) }
    : null;
}
/** The name of a piece of gear as a locale key: the sport's own for the pieces it calls its own way (its entry's `gear`:
    soccer's cleats and gloves, <names>.gear.<piece>), else the shared one. */
export const gearNameKey = (s, key) =>
  otherSport(s)?.gear?.includes(key)
    ? nameKey(otherSport(s), 'gear', key)
    : sharedGearKey(key, !!otherSport(s)); // cleats and a sleeve for any sport but basketball
/** The words of an inbox event (src/events.js) as a locale key: `part` is 'title', 'text' or 'o.<choice>'. The sport's own
    for the ones it says its own way (its entry's `events`: ['shots.title', ...], <names>.ev.<event>.<part>), else the
    shared ones. */
export const eventKey = (s, id, part) =>
  otherSport(s)?.events?.includes(`${id}.${part}`)
    ? nameKey(otherSport(s), 'ev', `${id}.${part}`)
    : `ev.${id}.${part}`;
/** The rating another sport's next opponent plays at this week, film study and the one-game edges taken off (the
    shared season layer's matchRating), rounded as the pages show a rating; null for basketball, whose pages show its
    own model's, and once the season is over. */
export const opponentRating = s =>
  otherSport(s) && !s.finished && s.schedule[s.week] ? Math.round(matchRating(s)) : null;
/** How the sport's league table counts, where it counts points: { points: { win, draw } } (soccer: three for a win,
    one for a draw); null for a table ranked by winning percentage (basketball's, football's). */
export const pointsTable = s => otherSport(s)?.table ?? null;
/** A word of the league table or the record in the sport's own block where its table counts points
    (<names>.table.<word>: soccer's "Draw", "W–D–L"), else the shared key every other sport's pages use. */
export const tableKey = (entry, word, shared) => (entry?.table ? nameKey(entry, 'table', word) : shared);
/** A level game's letter and word, as locale keys, in the sport's own words: a points table's draw ("D", "Draw"),
    else a tie ("T", "Tie"). */
export const levelWords = entry => ({
  letter: tableKey(entry, 'col.d', 'sportScreens.col.t'),
  word: tableKey(entry, 'draw', 'sportScreens.tie'),
});
/** A school's record from its row of the standings ({ w, l, t? }), in the order the save's sport writes a record:
    wins and losses, with another sport's ties after them, or wins, draws, losses where its table counts points. */
export function rowRecord(s, row) {
  if (pointsTable(s)) return [row.w, row.t ?? 0, row.l];
  return otherSport(s) ? [row.w, row.l, row.t ?? 0] : [row.w, row.l];
}
/** The coached team's record as its pages count it: [wins, losses], and the ties after them where the sport's table
    has a ties' column (another sport's, drawn games or none; a basketball save has no ties). A points table's record
    reads wins, draws, losses. */
export function recordOf(s) {
  if (pointsTable(s)) return [s.wins, s.ties ?? 0, s.losses];
  return otherSport(s) || s.ties > 0 ? [s.wins, s.losses, s.ties ?? 0] : [s.wins, s.losses];
}
/** The season's awards as the sport names them: [{ key, id, value }]. */
export const awardsOf = s => sportEntry(s).awards(s);
/** An award's figure as another sport's report card writes it (the {{v}} of <names>.awardValue.<key>): in the
    reader's number format, to one decimal where it has one ("8.1", "8,1"), as the leaders write it. */
export const awardFigure = v =>
  Number.isInteger(v)
    ? formatNumber(v)
    : Number(v).toLocaleString(localeTag(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** An award's line under its winner on another sport's report card: its figure in <names>.awardValue.<key>, and where
    the line counts something, in that count's plural form ("1 tackle", "12 tackles"). */
export function awardValueText(entry, key, v) {
  const line = nameKey(entry, 'awardValue', key),
    params = { v: awardFigure(v) };
  return has(`${line}.other`) ? counted(line, v, params) : t(line, params);
}
/** The practice sessions another sport's season ran, as its report card counts them. */
export const practiceText = sessions =>
  counted('sportScreens.reportPractice', sessions, { n: formatNumber(sessions) });
