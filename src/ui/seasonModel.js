// What the Season pages and the context rail show: the season's games as state-coded tiles (the Journal's strip and
// the Bracket's climb share them), the qualifying gauge and the projected seed, the decision trail's rows, and the
// rail beside Journal, Bracket and Standings on a wide screen. No DOM here, so tests import it; season.js and rail.js draw it. The standings and the place in them are the
// Standings page's own (lists.js standingsRows, recap.js standingsRank), so every page agrees.
import * as E from '../engine.js';
import { standingsRows } from './lists.js';
import { standingsRank } from '../recap.js';
import {
  otherSport,
  opponentRating,
  sessionWords,
  pointsTable,
  tableKey,
  levelWords,
  rowRecord,
} from '../sports/screens.js';
import { seasonTrack } from './scorebug.js';
import { PREP } from '../prepPlan.js';

// ---- The state-coded tile: one game of the season, on the Journal's strip and as a rung of the Bracket's climb ----

// What a tile can be. Detail follows the state: a played game shows its result, the next one is gold and big, one
// still to come shows its date only, and a game the season never reached is grey ('out': the run ended before it, or
// the save says the season is over) or an outline ('missed': the qualifying gate was not met).
export const TILE_STATES = ['won', 'lost', 'next', 'upcoming', 'out', 'missed'];

// One game's state. `result` is its stored result, `isNext` whether it is the game the week leads to, `over` whether
// the season has ended, and `runStatus` the engine's word for a game of the run (E.runBracket), which knows a missed
// gate from a run that ended.
export function tileState({ result = null, isNext = false, over = false, runStatus = null }) {
  if (result) return result.won ? 'won' : 'lost';
  if (runStatus === 'missed' || runStatus === 'out') return runStatus;
  if (over) return 'out';
  return isNext ? 'next' : 'upcoming';
}

// A level game that kicks from the mark decided (only soccer's results have a `shootout`): the kicks as the mark beside
// the score, "PK 4–2", and as they are said: without them a win reads "W 1–1". { short, said }, words with values.
const kicksOf = (sport, r) =>
  sport?.result?.kicks && r?.shootout ? { kicks: sport.result.kicks(r.shootout) } : {};
// The season as tiles, and where the run starts: { runAt, tiles }. A tile is { index, n ("01"), state, run, round
// (its place in the run, else null), opponent, home, date, time, score ({ for, against }, the Kangs' first, or null),
// forfeit }, `replay: false` where the game's result has no replay (another sport's) and `level` on a drawn game.
// `runAt` is the engine's cut
// (E.seasonPlan), so the divider moves with the schedule's length.
export function gameTiles(s) {
  const { cut } = E.seasonPlan(s),
    rounds = E.runBracket(s).rounds,
    track = seasonTrack(s),
    sport = otherSport(s);
  const tiles = s.schedule.map((g, i) => {
    const r = track[i] === 'played' ? (s.results[i] ?? null) : null,
      run = i >= cut;
    return {
      index: i,
      n: String(i + 1).padStart(2, '0'),
      state: tileState({
        result: r,
        isNext: track[i] === 'next',
        over: !!s.finished,
        runStatus: run ? rounds[i - cut].status : null,
      }),
      run,
      round: run ? rounds[i - cut].round : null,
      opponent: g.opponent,
      home: !!g.home,
      date: g.date,
      time: g.time || '',
      score: r ? { for: r.home, against: r.away } : null,
      forfeit: !!r?.forfeit,
      // another sport's past game opens as its result, which has no replay (views/sportResult.js)
      ...(sport && { replay: false }),
      // a level game (only another sport's result is ever `tied`) is no loss: its letter and word, as locale keys
      // (the tile's state stays 'lost' for its shape; views/gameTile.js writes the draw)
      ...(r?.tied && { level: levelWords(sport) }),
      ...kicksOf(sport, r),
    };
  });
  return { runAt: cut, tiles };
}

// The qualifying gate as a gauge, every number the engine's (E.runBracket): `wins` of the `need` it takes, over the
// `of` games that count, `played` of them so far and `left` to play. `fill` and `line` are shares of the gauge's
// length, which is those `of` games: how far the wins reach, and where the cut line stands.
export function qualifyGauge(s) {
  const B = E.runBracket(s);
  return {
    state: B.gate,
    wins: B.wins,
    need: B.need,
    of: B.cut,
    played: B.played,
    left: B.cut - B.played,
    fill: Math.min(1, B.wins / B.cut),
    line: B.need / B.cut,
  };
}

// The Bracket's climb: the run's games as rungs, bottom first, the gauge under them, the projected seed beside it
// (null once the run is real) and the trophy over them: 'won', 'lost' (the season ended without it) or still 'ahead'.
export function climbModel(s) {
  return {
    rungs: gameTiles(s).tiles.filter(x => x.run),
    gauge: qualifyGauge(s),
    seed: bracketSeed(s),
    trophy: s.champion ? 'won' : s.finished ? 'lost' : 'ahead',
  };
}

// The season's three phases in order, each 'done', 'current' or 'ahead' by the week (E.seasonPlan's stretch and cut).
export function seasonPhases(s) {
  const P = E.seasonPlan(s),
    at = s.week >= P.cut ? 2 : s.week >= P.stretch ? 1 : 0;
  return ['regular', 'stretch', 'run'].map((key, i) => ({
    key,
    state: i < at ? 'done' : i === at ? 'current' : 'ahead',
  }));
}

// ---- The decision trail: one row a game ----

// The log's entries that a row's plates say, by what they are; the rest of a week's entries are its `more`.
const SESSION_OF = { scout: 'film', talkFundraise: 'fundraise' },
  TACTIC_KEYS = ['adjustTactic', 'adviceTactic'],
  PACE_KEYS = ['adjustPace', 'advicePace'],
  // (another sport's game is started by a kick-off, and a level one is logged as resultTie: src/sports/season.js)
  SAID = [
    'train',
    'tipoff',
    'kickoff',
    'result',
    'resultTie',
    'forfeit',
    'budget',
    ...TACTIC_KEYS,
    ...PACE_KEYS,
  ],
  // Entries the engine logs once the week has turned (closeWeek adds one to the week, then says the season is over and
  // unlocks jerseys; a save's late jerseys are unlocked as it loads): each carries the next game's week, and belongs
  // to the game before it.
  AFTER_THE_GAME = ['kitUnlocked', 'champions', 'seasonComplete'],
  // Entries that record what happened, not what the coach decided. Everything else is a decision (an entry without a
  // kind, from an old save, counts as one). They are listed with a week's entries but never make a row by themselves.
  NOT_DECISIONS = [...AFTER_THE_GAME, 'injury', 'runEnds', 'goalPay'];
// The game an entry belongs to, as the week it is filed under (1 for the first game).
const weekOf = l => (AFTER_THE_GAME.includes(l.k) ? Math.max(1, l.week - 1) : l.week);
const isDecision = l => !NOT_DECISIONS.includes(l.k);
// The Prep session an entry records, or null: only a session Prep knows (a save's log is data, not trusted).
const known = key => (PREP.includes(key) ? key : null);
const sessionOf = l => known(l.k === 'train' ? l.p?.plan : SESSION_OF[l.k]);
// Sessions counted in the order first played: [{ key, n }].
const countSessions = keys => {
  const seen = new Map();
  for (const k of keys) seen.set(k, (seen.get(k) ?? 0) + 1);
  return [...seen].map(([key, n]) => ({ key, n }));
};

// One row per played game, newest first, and over them the week now once the coach has decided something in it (a
// prep session, or any entry that is a decision: a jersey unlocked or a goal paid makes no row):
// { index, n, state ('won', 'lost' or 'next'), opponent, date, score, forfeit, result (the stored one), sessions ([{ key, n }]: the prep
// sessions played), plan ({ tactic, pace }: the one the game ended on), budget ({ net, entry }), more (the game's
// other entries, newest first: decisions and what happened, each under the game it belongs to, weekOf) }. A plate nobody can fill is null, never a guess: the log keeps its newest
// E.LOG_MAX entries, so an old game's budget goes with them (its result, its prep and its plan are in the result; a
// result from before the plan was kept has it only while the log does), and a forfeit had neither.
export function trailRows(s) {
  const log = Array.isArray(s.log) ? s.log : [],
    // every entry of week `w` is still in the log: it never filled, or an older week's entry is still there
    whole = w => log.length < E.LOG_MAX || weekOf(log.at(-1)) < w,
    { tiles } = gameTiles(s);
  const row = (tile, r) => {
    const w = tile.index + 1,
      kept = whole(w),
      entries = kept ? log.filter(l => weekOf(l) === w) : [], // newest first
      last = keys => entries.find(l => keys.includes(l.k)),
      budget = entries.find(l => l.k === 'budget'),
      played = !!r && !r.forfeit;
    const sessions = kept
      ? entries.map(sessionOf).filter(Boolean).reverse()
      : (r?.ripples ?? []).map(x => (x.k === 'train' ? known(x.p?.plan) : null)).filter(Boolean);
    return {
      index: tile.index,
      n: tile.n,
      state: r ? tile.state : 'next',
      opponent: tile.opponent,
      date: tile.date,
      score: tile.score,
      forfeit: tile.forfeit,
      ...(tile.replay === false && { replay: false }),
      ...(r && tile.level && { level: tile.level }),
      ...(tile.kicks && { kicks: tile.kicks }),
      result: r ?? null,
      // a session another sport names in its own words carries that name's key (src/sports/screens.js sessionWords)
      sessions: countSessions(sessions).map(x => {
        const words = sessionWords(s, x.key);
        return words ? { ...x, words: words.name } : x;
      }),
      // the result's own (the plan the game ended on); an older save's is the last one its log still says was called
      // (the plan is basketball's system and tempo: another sport's game has none to show here)
      plan:
        !played || otherSport(s)
          ? null
          : r.plan
            ? { tactic: r.plan.tactic, pace: r.plan.pace }
            : kept
              ? {
                  tactic: last(TACTIC_KEYS)?.p?.tactic ?? E.MATCH_START.tactic,
                  pace: last(PACE_KEYS)?.p?.pace ?? E.MATCH_START.pace,
                }
              : null,
      budget: played && Number.isFinite(budget?.p?.net) ? { net: budget.p.net, entry: budget } : null,
      more: entries.filter(l => !SAID.includes(l.k) && !sessionOf(l)),
    };
  };
  const rows = s.results.map((r, i) => tiles[i] && row(tiles[i], r)).filter(Boolean),
    now = !s.finished && tiles[s.week] ? row(tiles[s.week], null) : null;
  if (now && (now.sessions.length || now.more.some(isDecision))) rows.push(now);
  return rows.reverse();
}

// "Your seed if the season ended today": the place in the standings, while the regular season is still being played.
// Once the run starts (or the season is over) the bracket is real, so there is no projection.
export function bracketSeed(s) {
  if (s.finished || s.week >= E.seasonPlan(s).cut) return null;
  const { rank, of } = standingsRank(s);
  return rank == null ? null : { seed: rank, of };
}

// The pages with the context rail (320 px beside the page from 1440 px wide, under it below that).
export const RAIL_VIEWS = ['season', 'bracket', 'standings'];
const TOP = 4;

// The rail: the next game, the last result and the top four. Each card is left out on the page that already shows it
// (Journal lists the results, Standings is the table). It never repeats a number the bar or Home shows (the Kangs' record, tokens,
// slots, the game count), and its links are secondary: never the page the purple way forward opens, never the page
// it is on. A card's `link` is a route or null.
export function railModel(s, v) {
  if (!RAIL_VIEWS.includes(v)) return null;
  const way = E.nextStep(s).view,
    usable = l => (l && l !== way && l !== v ? l : null),
    g = s.finished ? null : s.schedule[s.week];
  let next = null;
  if (g) {
    const rec = s.standings?.[g.opponent],
      scout = !s.scouted && s.actions > 0;
    next = {
      name: g.opponent,
      home: !!g.home,
      date: g.date,
      time: g.time || '',
      // (another sport's counts its ties: `all` is the record in the order that sport writes one)
      record: rec ? { w: rec.w, l: rec.l, ...(otherSport(s) && { all: rowRecord(s, rec) }) } : null,
      style: s.scouted ? E.opponent(s).style : null,
      // another sport has no playing styles: its card says the rating the opponent plays at instead
      ...(otherSport(s) && { rating: opponentRating(s) }),
      // the way to scout while a slot is left, else the game's own page
      link: usable(scout ? 'practice' : null) || usable('game'),
    };
  }
  const r = v !== 'season' ? s.results.at(-1) : null,
    last = r
      ? {
          index: s.results.length - 1,
          opponent: r.opponent,
          won: r.won,
          for: r.home,
          against: r.away,
          date: r.date,
          ...(r.forfeit ? { forfeit: true } : {}),
          ...(otherSport(s) && { replay: false }),
          // a level game (only another sport's result is ever `tied`): its letter and word, as a tile's
          ...(r.tied && { level: levelWords(otherSport(s)) }),
          ...kicksOf(otherSport(s), r),
        }
      : null;
  let top = null;
  if (v !== 'standings' && s.standings) {
    // another sport's table that counts points is ranked by them, and its rows show them (`pts`, named by `ptsLabel`
    // for a screen reader and `ptsUnit` on screen)
    const table = pointsTable(s),
      rows = standingsRows(s.standings, undefined, table?.points).slice(0, TOP);
    top = {
      // the place, the name and the winning percentage: never the Kangs' record, which Home's Season line shows
      rows: rows.map(x => ({
        rank: x.rank,
        name: x.name,
        you: x.you,
        pct: x.pct,
        ...(table && { pts: x.pts }),
      })),
      ...(table && {
        ptsLabel: tableKey(otherSport(s), 'col.ptsFull'),
        ptsUnit: tableKey(otherSport(s), 'col.pts'),
      }),
      place: rows.some(x => x.you) ? null : standingsRank(s),
      link: usable('standings'),
    };
  }
  return { next, last, top };
}
