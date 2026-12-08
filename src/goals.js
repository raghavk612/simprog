// The athletic director's season goals: three goals set when a season starts, read from the save and nothing else (pure,
// no DOM), so the Season page, the breaks' foot and the report card read one answer, and the engine pays for them when
// a break ends (engine.js endBreak).
//
//   run      reach the elimination run: the regular-season wins the qualifying gate needs (seasonPlan need)
//   wins     win N regular-season games (the games before the run, engine.js seasonPlan cut)
//   gpa      team GPA (the roster's average) 3.0 or higher
//   rival    beat Juanita (stakes.js gameStakes says which games are the rivalry): once, or twice for a sweep
//   develop  one player gains 8 skill more than the team's average gain, each player counted from his skill when the
//            season started or when he joined (p.skill0). Against his own start alone every practising team gets there
//            by the midseason break, so the goal asks for a player the coach brings on beyond the rest: one-on-one work.
//   chem     finish with team chemistry 70 or higher
//
// The save keeps the three as `goals: [{ id, target }]` (createGame; a save from before the goals gets them when it
// loads, ensureGoals). They are picked once, seeded by the save's first seed, so a save always shows the same three.
// A level's pool (GOAL_POOL) leaves out a goal any practising coach meets anyway: run and chem only at C Team, where one
// of them is the season's first goal. `docs/verification.md` has how often each goal is met per level.
import { seasonPlan, mean, hashStr } from './engine.js';
import { gameStakes, RIVAL } from './stakes.js';

export const GOAL_IDS = ['run', 'wins', 'gpa', 'rival', 'develop', 'chem'];
export const GOAL_COUNT = 3;
export const GOAL_TOKENS = 40; // per goal met, at the end of each break (preseason, midseason, before the run)
export const GPA_GOAL = 3;
export const CHEM_GOAL = 70;
export const DEVELOP_GOAL = 8;
// Per level: `base` gives the first goal (one of them, when it lists any), `stretch` the rest; `wins` and `rival` are
// those goals' targets there.
export const GOAL_POOL = {
  c: { base: ['run', 'chem'], stretch: ['wins', 'rival', 'gpa', 'develop'], wins: 7, rival: 1 },
  jv: { base: [], stretch: ['wins', 'rival', 'gpa', 'develop'], wins: 10, rival: 2 },
  varsity: { base: [], stretch: ['wins', 'rival', 'gpa', 'develop'], wins: 11, rival: 2 },
};
// Goals that stay met once met (a win cannot be lost); the others hold only while the number does, until the season ends.
const KEPT = new Set(['run', 'wins', 'rival']);

const poolFor = s => GOAL_POOL[s?.level] ?? GOAL_POOL.varsity;
// The seed the pick reads: the save's first seed, or for a save without one a hash of what never changes in it.
const pickSeed = s =>
  Number.isInteger(s?.seed0)
    ? s.seed0
    : hashStr(`${s?.coach ?? ''}|${s?.difficulty ?? ''}|${s?.schedule?.length ?? 0}`);
// The schedule's rivalry games, by index.
const rivalGames = s =>
  (Array.isArray(s?.schedule) ? s.schedule : [])
    .map((_, i) => i)
    .filter(i => gameStakes(s, i).tags.includes('rivalry'));

/* A goal's target for this save (its level's, as GOAL_POOL and the schedule set it). */
export function goalTarget(s, id) {
  const pool = poolFor(s);
  switch (id) {
    case 'run':
      return seasonPlan(s).need;
    case 'wins':
      return Math.min(pool.wins, seasonPlan(s).cut);
    case 'rival':
      return Math.max(1, Math.min(pool.rival, rivalGames(s).length));
    case 'gpa':
      return GPA_GOAL;
    case 'develop':
      return DEVELOP_GOAL;
    default:
      return CHEM_GOAL;
  }
}

/* The three goals for a new save, [{ id, target }]: the level's base goal first (when it has one), then stretch goals,
   in an order the save's seed shuffles. The same save always gets the same three. */
export function pickGoals(s) {
  const pool = poolFor(s);
  let h = pickSeed(s) >>> 0;
  const next = n => {
    h = (Math.imul(h ^ 0x9e3779b9, 1664525) + 1013904223) >>> 0;
    return h % n;
  };
  const ids = pool.base.length ? [pool.base[next(pool.base.length)]] : [],
    rest = [...pool.stretch];
  if (!rivalGames(s).length) rest.splice(rest.indexOf('rival'), 1);
  while (ids.length < GOAL_COUNT && rest.length) ids.push(rest.splice(next(rest.length), 1)[0]);
  return ids.map(id => ({ id, target: goalTarget(s, id) }));
}

/* A save's stored goals are well formed: three different known goals with a numeric target. */
export const validGoals = g =>
  Array.isArray(g) &&
  g.length === GOAL_COUNT &&
  new Set(g.map(x => x?.id)).size === GOAL_COUNT &&
  g.every(
    x =>
      !!x &&
      typeof x === 'object' &&
      Object.keys(x).every(k => k === 'id' || k === 'target') &&
      GOAL_IDS.includes(x.id) &&
      Number.isFinite(x.target) &&
      x.target >= 0 &&
      x.target <= 100,
  );

/* Gives a save from before the goals its three (nothing else changes); a save that has them keeps them. */
export function ensureGoals(s) {
  if (s && typeof s === 'object' && s.goals === undefined) s.goals = pickGoals(s);
  return s;
}

const floorTo = (n, d) => Math.floor(n * 10 ** d + 1e-9) / 10 ** d;

// Regular-season wins so far and the regular-season games still to play.
function regular(s) {
  const cut = seasonPlan(s).cut,
    played = s.results.filter(r => r.week < cut);
  return { wins: played.filter(r => r.won).length, left: s.finished ? 0 : cut - played.length };
}
// The player who has gained the most over the team's average gain, and by how much (one decimal).
function standout(s) {
  const grown = s.players.filter(p => Number.isFinite(p.skill0) && Number.isFinite(p.skill));
  if (!grown.length) return { gain: 0, who: null };
  const avg = mean(grown, 'skill') - mean(grown, 'skill0');
  let best = null;
  for (const p of grown) if (!best || p.skill - p.skill0 > best.skill - best.skill0) best = p;
  return { gain: Math.max(0, floorTo(best.skill - best.skill0 - avg, 1)), who: best.name };
}

/* One goal's standing: progress (a number on the target's scale), how many it can still get (null where nothing is
   counted down), and any parameter its line names. */
function measure(s, id, target) {
  switch (id) {
    case 'run':
    case 'wins': {
      const r = regular(s);
      return { progress: r.wins, open: r.wins + r.left >= target };
    }
    case 'rival': {
      const games = rivalGames(s),
        wins = s.results.filter(r => r.won && games.includes(r.week)).length,
        left = s.finished ? 0 : games.filter(i => i >= s.results.length).length;
      return { progress: wins, open: wins + left >= target };
    }
    case 'gpa':
      return { progress: floorTo(s.players.length ? mean(s.players, 'gpa') : 0, 2), open: true };
    case 'develop': {
      const d = standout(s);
      return { progress: d.gain, open: true, who: d.who };
    }
    default:
      return { progress: Math.floor((s.chemistry ?? 0) + 1e-9), open: true };
  }
}

// The goal's line (a locale key; the view calls t()) and its parameters.
function labelFor(s, id, target) {
  if (id === 'run')
    return {
      key: (s.level ?? 'varsity') === 'varsity' ? 'goals.g.runState' : 'goals.g.runTitle',
      params: {},
    };
  if (id === 'rival') return { key: target > 1 ? 'goals.g.sweep' : 'goals.g.rival', params: { opp: RIVAL } };
  return { key: `goals.g.${id}`, params: { n: target } };
}

/* The season's goals as they stand: [{ id, key, params, target, progress, done, status, who }].
   done      the goal is met now (what a break pays for)
   status    'met' (met and kept, or met when the season ended), 'holding' (met now, can still slip before the end),
             'open' (not met, still possible) or 'missed' (the season ended without it, or it can no longer be met)
   who       for develop, the player leading it (a name from the save), else null
   A save without stored goals reads the ones it would get, without being changed. */
export function seasonGoals(s) {
  if (!s || !Array.isArray(s.players) || !Array.isArray(s.results) || !Array.isArray(s.schedule)) return [];
  return (validGoals(s.goals) ? s.goals : pickGoals(s)).map(({ id, target }) => goalStanding(s, id, target));
}

/* One goal as seasonGoals reads it, for any goal and target (scripts/balance.mjs reads every goal of a season). */
export function goalStanding(s, id, target = goalTarget(s, id)) {
  const m = measure(s, id, target),
    done = m.progress >= target,
    status = done
      ? KEPT.has(id) || s.finished
        ? 'met'
        : 'holding'
      : s.finished || !m.open
        ? 'missed'
        : 'open';
  return { id, ...labelFor(s, id, target), target, progress: m.progress, done, status, who: m.who ?? null };
}

/* The tokens the athletic director pays at a break: GOAL_TOKENS for each goal met now. */
export const goalBudget = s => GOAL_TOKENS * seasonGoals(s).filter(g => g.done).length;
