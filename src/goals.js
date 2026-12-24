// The athletic director's season goals: three goals set when a season starts, read from the save and nothing else (pure,
// no DOM), so the Season page, the breaks' foot and the report card read one answer, and the engine pays for them when
// a break ends (engine.js endBreak).
//
//   run      win N games in the elimination run (the last four games, engine.js seasonPlan cut): a stage of the run
//   wins     win N regular-season games (the games before the run)
//   gpa      team GPA (the roster's average) 3.0 or higher, counted from the midseason break on: the team starts at
//            about 3.1 and loses GPA with every game, so a preseason break would pay for nothing done
//   rival    beat Juanita twice (stakes.js gameStakes says which games are the rivalry); not at C Team
//   develop  one player gains 8 skill more than the team's average gain, each player counted from his skill when the
//            season started or when he joined (p.skill0). Against his own start alone every practising team gets there
//            by the midseason break, so the goal asks for a player the coach brings on beyond the rest: one-on-one work.
//   chem     finish with team chemistry 70 or higher. In no level's pool: every coach who practises ends near 100.
//
// The save keeps the three as `goals: [{ id, target }]` (createGame; a save from before the goals gets them when it
// loads, and a stored target is reset to the current one, ensureGoals). They are picked once, seeded by the save's
// first seed, so a save always shows the same three.
// Each target is tuned so the goal is met 30-75 % of the time by the balance bot that plays for it: mix for the goals
// that come with playing well (run, wins, rival), chase for the ones a coach has to aim at (gpa, develop).
// `docs/verification.md` has the rates.
import { seasonPlan, breakWeeks, mean, hashStr } from './engine.js';
import { gameStakes, RIVAL } from './stakes.js';

export const GOAL_IDS = ['run', 'wins', 'gpa', 'rival', 'develop', 'chem'];
export const GOAL_COUNT = 3;
export const GOAL_TOKENS = 40; // per goal met, at the end of each break (preseason, midseason, before the run)
export const GPA_GOAL = 3;
export const CHEM_GOAL = 70;
export const DEVELOP_GOAL = 8;
// Per level: the goals the athletic director picks from, and the targets that differ by level (`run` and `wins` are
// games won, `rival` wins against Juanita, `gpa` the team GPA).
export const GOAL_POOL = {
  // C Team plays Juanita once in the regular season (beaten 78 % of the time by mix) and once in the run (a sweep: 28 %),
  // so its athletic director sets no rivalry goal
  c: { ids: ['run', 'wins', 'gpa', 'develop'], run: 2, wins: 7, rival: 2, gpa: GPA_GOAL },
  jv: { ids: ['run', 'wins', 'rival', 'gpa', 'develop'], run: 2, wins: 10, rival: 2, gpa: GPA_GOAL },
  varsity: { ids: ['run', 'wins', 'rival', 'gpa', 'develop'], run: 2, wins: 11, rival: 2, gpa: GPA_GOAL },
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
      return Math.min(pool.run, seasonPlan(s).n - seasonPlan(s).cut);
    // more than the qualifying gate (which grows with the schedule) and no more than the regular season has games
    case 'wins': {
      const { need, cut } = seasonPlan(s);
      return Math.min(Math.max(pool.wins, need + 1), cut);
    }
    case 'rival':
      return Math.max(1, Math.min(pool.rival, rivalGames(s).length));
    case 'gpa':
      return pool.gpa;
    case 'develop':
      return DEVELOP_GOAL;
    default:
      return CHEM_GOAL;
  }
}

/* The three goals for a new save, [{ id, target }], drawn from the level's pool in an order the save's seed shuffles.
   The same save always gets the same three. */
export function pickGoals(s) {
  let h = pickSeed(s) >>> 0;
  const next = n => {
    h = (Math.imul(h ^ 0x9e3779b9, 1664525) + 1013904223) >>> 0;
    return h % n;
  };
  const ids = [],
    rest = poolFor(s).ids.filter(id => id !== 'rival' || rivalGames(s).length);
  while (ids.length < GOAL_COUNT && rest.length) ids.push(rest.splice(next(rest.length), 1)[0]);
  return ids.map(id => ({ id, target: goalTarget(s, id) }));
}

/* A save's stored goals are well formed: three different known goals, each with a finite target in range. The shape
   only: the target a save gives a goal is not checked here, so a retune of GOAL_POOL or of the rivalry (stakes.js)
   never makes a deployed save invalid. ensureGoals puts the current target back when the save loads, so an edited save
   cannot lower one either. */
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

/* On load: gives a save from before the goals its three, and gives each stored goal the target this save gives it now
   (goalTarget), so a stale target from before a retune, or one lowered by hand, is corrected. The ids are kept. */
export function ensureGoals(s) {
  if (!s || typeof s !== 'object') return s;
  if ('sport' in s && s.sport !== 'basketball') return s; // another sport's season (src/sports): not these goals
  if (s.goals === undefined) s.goals = pickGoals(s);
  else if (validGoals(s.goals))
    for (const g of s.goals) {
      try {
        g.target = goalTarget(s, g.id);
      } catch {}
    }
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
    case 'run': {
      const P = seasonPlan(s),
        run = s.results.filter(r => r.week >= P.cut),
        wins = run.filter(r => r.won).length;
      // a loss in the run, or a gate missed, ends the season: until then every run game is still to win
      return { progress: wins, open: !s.finished && wins + (P.n - P.cut - run.length) >= target };
    }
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
      return {
        progress: floorTo(s.players.length ? mean(s.players, 'gpa') : 0, 2),
        open: true,
        counts: !!s.finished || s.week >= breakWeeks(s).mid,
      };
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
      params: { n: target },
    };
  if (id === 'rival') return { key: target > 1 ? 'goals.g.sweep' : 'goals.g.rival', params: { opp: RIVAL } };
  return { key: `goals.g.${id}`, params: { n: target } };
}

/* The season's goals as they stand: [{ id, key, params, target, progress, done, status, who }].
   done      the goal is met now (what a break pays for)
   status    'met' (met and kept, or met when the season ended), 'holding' (met now, can still slip before the end),
             'open' (not met, still possible) or 'missed' (the season ended without it, or it can no longer be met)
   who       for develop, the player leading it (a name from the save), else null
   later     the goal is not counted yet (GPA before the midseason break)
   A save without stored goals reads the ones it would get, without being changed. */
export function seasonGoals(s) {
  if (!s || !Array.isArray(s.players) || !Array.isArray(s.results) || !Array.isArray(s.schedule)) return [];
  return (validGoals(s.goals) ? s.goals : pickGoals(s)).map(({ id, target }) => goalStanding(s, id, target));
}

/* One goal as seasonGoals reads it, for any goal and target (scripts/balance.mjs reads every goal of a season). */
export function goalStanding(s, id, target = goalTarget(s, id)) {
  const m = measure(s, id, target),
    done = m.counts !== false && m.progress >= target,
    status = done
      ? KEPT.has(id) || s.finished
        ? 'met'
        : 'holding'
      : s.finished || !m.open
        ? 'missed'
        : 'open';
  return {
    id,
    ...labelFor(s, id, target),
    target,
    progress: m.progress,
    done,
    status,
    who: m.who ?? null,
    later: m.counts === false, // GPA before the midseason break: shown, not yet counted
  };
}

/* The tokens the athletic director pays at a break: GOAL_TOKENS for each goal met now. */
export const goalBudget = s => GOAL_TOKENS * seasonGoals(s).filter(g => g.done).length;
