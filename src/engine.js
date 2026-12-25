import {
  GEAR,
  GEAR_SLOTS,
  GEAR_STATS,
  gearItem,
  gearOwner,
  gearBonus,
  effectiveStat,
  gearStats,
  validGear,
} from './gear.js';
export { GEAR, GEAR_SLOTS, GEAR_STATS, gearItem, gearOwner, gearBonus, effectiveStat, gearStats };
import {
  BASIC_MOVES,
  SKILL_TREE,
  skillNode,
  unlockedMoves,
  canUnlock,
  skillBag,
  validSkills,
  lockedShare,
} from './skills.js';
export { BASIC_MOVES, SKILL_TREE, skillNode, unlockedMoves, canUnlock };
import { SHOTS, choosePlay, describePlay, family, isDunk, MOTION_VERSION } from './basketball.js';
import { CORE_KITS, SPECIAL_KITS, KIT_NAMES } from './kits.js';
import { leagueRound } from './league.js';
import { chartOf, validChart, shotsOf } from './charts.js';
import { pickGoals, validGoals, goalBudget, seasonGoals, GOAL_COUNT } from './goals.js';
export const VERSION = 3;
export const cap = (x, min = 0, max = 100) => Math.max(min, Math.min(max, x));
export const mean = (list, key) => list.reduce((s, p) => s + p[key], 0) / Math.max(1, list.length);
export function random(s) {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
  return s.seed / 4294967296;
}
export const plans = {
  shooting: { name: 'Shooting lab', cost: 90, skill: 3, energy: -10, morale: 1, chem: 1, gpa: -0.03 },
  defense: { name: 'Defensive rotations', cost: 80, skill: 2, energy: -8, morale: 0, chem: 3, gpa: -0.02 },
  recovery: { name: 'Recovery & mobility', cost: 60, skill: 0, energy: 20, morale: 2, chem: 0, gpa: 0 },
  study: { name: 'Study hall', cost: 40, skill: 0, energy: 4, morale: 0, chem: 1, gpa: 0.25 },
  bond: { name: 'Team dinner', cost: 100, skill: 0, energy: 6, morale: 8, chem: 8, gpa: 0 },
  duel: { name: '1v1', cost: 0, skill: 3, energy: -12, morale: 2, chem: 0, gpa: -0.03 },
};
export const staff = [
  { name: 'Development specialist', cost: 300, detail: '+1 skill on skill practices', key: 'development' },
  {
    name: 'Sports recovery coach',
    cost: 300,
    detail: '+8 energy on recovery; lower injury risk',
    key: 'recovery',
  },
  { name: 'Culture builder', cost: 250, detail: '+3 morale and chemistry on team dinners', key: 'culture' },
];
export const TIMEOUTS = 3;
export const PREP_SLOTS = 3; // preparation slots a coach gets each week (Prep)
export const ROSTER_MAX = 15; // players a team may carry (tryouts, walk-ons and transfers stop here)
/* Who may play: the school's 2.0 grade line, healthy, and not exhausted. A team needs five to start a game (NFHS rule
   3-1-1); with fewer the game is a forfeit, recorded 2-0 for the opponent (NFHS rule 5-4). */
export const GPA_LINE = 2;
export const MIN_PLAYERS = 5;
export const FORFEIT_SCORE = { home: 0, away: 2 };
export const eligible = p => p.gpa >= GPA_LINE && p.injury === 0 && p.energy >= 15;
/* Another sport's roster limits, by its id: the most its roster carries and the fewest a coach may keep. Its season
   layer sets them as it loads (src/sports/football/season.js); a basketball save (no `sport`) keeps ROSTER_MAX and
   MIN_PLAYERS. recruit, addWalkOn and release read them, and so do the inbox's walk-ons and the Tryouts page.
   `startMin` is the fewest who must be able to play for a game not to be forfeited, where that is fewer than a coach
   keeps (soccer keeps eleven and may start with seven); without it the two are the same number. */
const SPORT_ROSTERS = new Map();
export function setSportRoster(sport, { rosterMax, minPlayers, startMin = minPlayers }) {
  SPORT_ROSTERS.set(sport, Object.freeze({ rosterMax, minPlayers, startMin }));
}
const otherSport = s => !!s?.sport && s.sport !== 'basketball';
const sportRoster = s => (otherSport(s) ? SPORT_ROSTERS.get(s.sport) : undefined);
/* What a published result's margin is worth in rating points (opponentRating), and the most it moves a rating:
   basketball's points, and another sport's own scale where its season layer sets one (setSportRating: soccer's goals,
   src/sports/soccer/season.js); a sport without one keeps basketball's. */
const RESULT_SCALE = Object.freeze({ perPoint: 0.3, cap: 6 });
const SPORT_SCALES = new Map();
export function setSportRating(sport, { perPoint, cap: most }) {
  SPORT_SCALES.set(sport, Object.freeze({ perPoint, cap: most }));
}
/* Whether a save's sport rates published results on its own scale. */
export const ownResultScale = s => otherSport(s) && SPORT_SCALES.has(s.sport);
export const rosterMax = s => sportRoster(s)?.rosterMax ?? ROSTER_MAX;
export const rosterMin = s => sportRoster(s)?.minPlayers ?? MIN_PLAYERS;
/* The fewest who must be able to play, or the game is a forfeit: basketball's five, another sport's own. */
export const startMin = s => sportRoster(s)?.startMin ?? MIN_PLAYERS;
/* What release says at the team's minimum, in words en.errors translates. */
const KEEP_AT_LEAST = { 5: 'Keep at least five players.', 11: 'Keep at least eleven players.' };
/* How many players the team had when a game was forfeited: `f` is the result's `forfeit` record. */
export const forfeitRoster = f => f.eligible + f.gpa + f.injured + f.tired;
/* What a result does off the floor, for a played game and a forfeit alike: the crowd (never under FANS.floor), the
   locker room's morale, and the energy a player gets back in a game he sits out. */
export const FANS = { floor: 40, win: 80, loss: -15 };
export const WIN_MORALE = 4,
  LOSS_MORALE = -3,
  BENCH_REST = 12;
/* Display names for the three difficulty keys. Keys stay the same so existing saves still load. */
export const DIFFICULTIES = {
  rookie: { label: 'C Team', short: 'C TEAM', blurb: 'Rookie', tier: 'ROOKIE', level: 'c' },
  standard: { label: 'Junior Varsity', short: 'JV', blurb: 'All-Star', tier: 'ALL-STAR', level: 'jv' },
  elite: {
    label: 'Varsity',
    short: 'VARSITY',
    blurb: 'Hall of Fame',
    tier: 'HALL OF FAME',
    level: 'varsity',
  },
};
/* The real team a difficulty coaches. Older single-team data files fall back to their top-level roster. */
export const teamFor = (data, difficulty) =>
  data.levels?.[DIFFICULTIES[difficulty]?.level] ?? {
    label: 'Varsity',
    players: data.players,
    games: data.games,
    source: data.source,
  };
/* Season structure for any schedule length: the last four games are the elimination run; the qualifying bar is 46% wins before it (7 of 14 for an 18-game varsity season). */
export function seasonPlan(s) {
  const n = s.schedule.length,
    cut = Math.max(1, n - 4),
    post = s.schedule.findIndex(g => g.type === 'Postseason'),
    stretch = post > 0 && post < cut ? post : Math.max(0, cut - 6),
    varsity = (s.level ?? 'varsity') === 'varsity';
  return {
    n,
    cut,
    stretch,
    need: Math.ceil(cut * 0.46),
    run: varsity ? 'state run' : 'title run',
    stretchName: varsity ? 'District stretch' : 'League stretch',
    runName: varsity ? 'State run' : 'Title run',
  };
}
/* ---- A season of any length ----
   The schedule is real data, refreshed during the season, and its length changes (the C Team's went from 12 games to
   15). A level is balanced on one length (GRADES.games); what adds up week after week is scaled to the real one
   (seasonScale), so a whole season comes to the same thing however many games it has: the GPA a game and a hard drill
   cost, and the skill a practice builds (three more weeks of drills made a roster the run's opponents could not score
   on). Study hall, energy and morale are not scaled: they answer the week, they do not add up. On the balanced
   length the scale is exactly 1.
   A game costs a rotation player GRADES.game of GPA and a hard drill its plan's cost. */
export const GRADES = { game: 0.07, games: { c: 12, jv: 17, varsity: 18 }, watch: 3 };
export const seasonScale = s => {
  const balanced = GRADES.games[s.level],
    n = s.schedule?.length;
  return balanced && n ? balanced / n : 1;
};
/* What one game costs a rotation player's GPA (the Tutor center halves it). */
export const gameGpaCost = s => (hasUpgrade(s, 'tutor') ? UPG.tutor : GRADES.game) * seasonScale(s);
/* What a practice does to GPA this season: a cost is scaled to the schedule, a gain (study hall) is not. */
export const planGpa = (s, type) => {
  const gpa = plans[type]?.gpa ?? 0;
  return gpa < 0 ? gpa * seasonScale(s) : gpa;
};
/* Fewer than five players who may play: { eligible, need, gpa, injured, tired } (how many are out, by the first reason
   that applies), or null when a five can start. Another sport's save counts to its own minimum (startMin: football's
   eleven, soccer's seven), as its season layer does at kickoff (src/sports/season.js shortRoster). */
export function shortRoster(s) {
  const out = s.players.filter(p => !eligible(p)),
    n = s.players.length - out.length,
    need = startMin(s);
  if (n >= need) return null;
  const gpa = out.filter(p => p.gpa < GPA_LINE).length,
    injured = out.filter(p => p.gpa >= GPA_LINE && p.injury > 0).length;
  return { eligible: n, need, gpa, injured, tired: out.length - gpa - injured };
}
/* The grade watch: each player's GPA projected over the games left, at the faster of the game's cost (for the rotation)
   and what he lost last week (drills included). `near` are the players still eligible who would miss a game within
   GRADES.watch games, `out` those under the line now, and `forfeitIn` is how many games from now fewer than five
   would be academically eligible (0: this week's game; null: not this season at this pace). `level` is 'forfeit'
   (this week), 'danger' (a forfeit within the watch), 'watch' (someone near or under the line) or null. Another sport's
   save counts to its own minimum (startMin), and its rotation is its starters (it keeps no minutes). */
export function gradeWatch(s) {
  const left = s.finished ? 0 : Math.max(0, s.schedule.length - s.week),
    base = gameGpaCost(s),
    need = startMin(s),
    plays = p => p.minutes > 0 || (otherSport(s) && p.starter);
  const rows = s.players.map(p => {
    const g = p.grades,
      lastWeek = g?.length >= 2 ? g.at(-2) - g.at(-1) : 0,
      rate = Math.max(plays(p) ? base : 0, lastWeek),
      room = p.gpa - GPA_LINE,
      // the first game ahead (0: this week's) he would be under the line for
      misses = room < 0 ? 0 : rate > 0 ? Math.floor(room / rate + 1e-9) + 1 : Infinity;
    return { id: p.id, name: p.name, gpa: p.gpa, rate, misses: misses < left ? misses : Infinity };
  });
  const out = rows.filter(r => r.gpa < GPA_LINE),
    near = rows.filter(r => r.gpa >= GPA_LINE && r.misses <= GRADES.watch).sort((a, b) => a.gpa - b.gpa);
  let forfeitIn = null,
    able = rows.length;
  for (let j = 0; j < left && forfeitIn === null; j++) {
    able = rows.filter(r => r.misses > j).length;
    if (able < need) forfeitIn = j;
  }
  const level =
    !left || rows.length < need
      ? null
      : forfeitIn === 0
        ? 'forfeit'
        : forfeitIn !== null && forfeitIn <= GRADES.watch
          ? 'danger'
          : near.length || out.length
            ? 'watch'
            : null;
  return { level, near, out, forfeitIn, able: forfeitIn === null ? null : able, left, perGame: base };
}
// pf, fta and ftm came with the foul rules: older saves' players and lines have none (read as 0).
const STAT_KEYS = ['reb', 'ast', 'stl', 'blk', 'fgm', 'fga', 'tpm', 'tpa', 'tov', 'pf', 'fta', 'ftm'];
const NEWER_STATS = ['pf', 'fta', 'ftm'];
export const blankLine = () => ({
  pts: 0,
  reb: 0,
  ast: 0,
  stl: 0,
  blk: 0,
  fgm: 0,
  fga: 0,
  tpm: 0,
  tpa: 0,
  tov: 0,
  pf: 0,
  fta: 0,
  ftm: 0,
});
const totals = () => Object.fromEntries(STAT_KEYS.map(k => [k, 0]));
/* ESPN-style per-game averages (PPG, RPG, APG, SPG, BPG) from season totals. */
export function perGame(p) {
  const g = p.games || 0,
    f = k => (g ? Math.round(((p[k] || 0) / g) * 10) / 10 : null);
  return {
    gp: g,
    ppg: g ? Math.round((p.points / g) * 10) / 10 : null,
    rpg: f('reb'),
    apg: f('ast'),
    spg: f('stl'),
    bpg: f('blk'),
    fgp: p.fga ? Math.round((p.fgm / p.fga) * 1000) / 10 : null,
    tpp: p.tpa ? Math.round((p.tpm / p.tpa) * 1000) / 10 : null,
  };
}
export function leaders(s, min = 1) {
  const pool = s.players.filter(p => (p.games || 0) >= min);
  // another sport has no estimated lines (they are built from basketball's ratings): nobody leads before a game
  if (!pool.length && otherSport(s)) return { ppg: null, apg: null, rpg: null, bpg: null, spg: null };
  if (!pool.length && s.players.length) {
    const L = estimateLines(s);
    const top = k => {
      const b = [...s.players].sort((a, c) => L[c.id][k] - L[a.id][k])[0];
      return { name: b.name, id: b.id, number: b.number, value: L[b.id][k] };
    };
    return { ppg: top('ppg'), apg: top('apg'), rpg: top('rpg'), bpg: top('bpg'), spg: top('spg'), est: true };
  }
  const top = k => {
    const best = pool
      .map(p => ({ p, v: perGame(p)[k] }))
      .filter(x => x.v > 0)
      .sort((a, b) => b.v - a.v)[0];
    return best ? { name: best.p.name, id: best.p.id, number: best.p.number, value: best.v } : null;
  };
  return { ppg: top('ppg'), apg: top('apg'), rpg: top('rpg'), bpg: top('bpg'), spg: top('spg') };
}
export function createGame(data, name, difficulty = 'standard', seed = Date.now() >>> 0) {
  const team = teamFor(data, difficulty);
  const s = {
    version: VERSION,
    coach: name.trim().slice(0, 32) || 'Coach',
    difficulty,
    seed,
    seed0: seed,
    week: 0,
    tokens: 1000,
    fans: 120,
    chemistry: 58,
    actions: PREP_SLOTS,
    wins: 0,
    losses: 0,
    assistant: null,
    kit: 'home',
    trim: '#e9b858',
    finished: false,
    champion: false,
    scouted: false,
    conversation: false,
    results: [],
    level: DIFFICULTIES[difficulty]?.level ?? 'varsity',
    standings: Object.fromEntries(
      ['Lake Washington', ...new Set(team.games.map(g => g.opponent))].map(name => [
        name,
        { name, w: 0, l: 0 },
      ]),
    ),
    log: [],
    ripples: [],
    match: null,
    players: team.players.map((p, i) => ({
      ...p,
      id: i,
      originalName: p.name,
      ...totals(),
      skill: 64 + ((i * 7) % 15),
      skill0: 64 + ((i * 7) % 15),
      energy: 88,
      morale: 70,
      gpa: 2.8 + (i % 4) * 0.2,
      injury: 0,
      starter: [0, 2, 3, 7, 10].includes(i),
      minutes: [0, 2, 3, 7, 10].includes(i) ? 24 : 0,
      points: 0,
      games: 0,
    })),
    pool: ['Alex Rivera', 'Jordan Lee', 'Sam Taylor', 'Casey Brooks', 'Morgan Ellis', 'Riley Chen'].map(
      (name, i) => ({
        id: 100 + i,
        name,
        originalName: name,
        number: 40 + i,
        position: i % 2 ? 'Forward' : 'Guard',
        height: 'Tryout',
        year: 'Fictional prospect',
        ...totals(),
        skill: 66 + i * 2,
        skill0: 66 + i * 2,
        energy: 90,
        morale: 70,
        gpa: 3,
        injury: 0,
        starter: false,
        minutes: 0,
        points: 0,
        games: 0,
        cost: 150 + i * 45,
      }),
    ),
    schedule: structuredClone(team.games),
    opponents: structuredClone(team.opponents ?? {}),
    sourceChecked: data.checkedAt,
    refPpg: Number.isFinite(team.refPointsPerGame) ? team.refPointsPerGame : null,
  };
  s.goals = pickGoals(s); // the athletic director's three season goals (goals.js)
  return s;
}
// Entries keep their English text and may also carry a key (k) and parameters (p), which the interface uses to show the line in the player's language.
export const LOG_MAX = 120; // the decision trail keeps its newest entries
export const MATCH_START = { tactic: 'balanced', pace: 'steady' }; // the plan and tempo every game starts on
// The plans and tempos a game can be played on (a save's match, and a result's plan, hold one of each).
const MATCH_TACTICS = ['balanced', 'zone', 'pressure', 'perimeter'],
  MATCH_PACES = ['steady', 'fast'];
export function log(s, text, k, p) {
  const entry = { week: s.week + 1, text };
  if (k) {
    entry.k = k;
    if (p) entry.p = p;
  }
  s.log.unshift(entry);
  s.log = s.log.slice(0, LOG_MAX);
  return entry;
}
/* Lifetime counters for achievements. Optional on the save (created on first use) because the 120-entry decision trail is too short to count from: injuries are regular-season only, full = games started with all five starters at 80+ energy. */
const tally = (s, k, n = 1) => {
  s.tally ??= { injuries: 0, perfects: 0, full: 0 };
  s.tally[k] = (s.tally[k] || 0) + n;
};
function open(s) {
  if (s.finished) throw Error('This season is complete. Start a new season to play again.');
  if (s.match) throw Error('Finish the current game first.');
}
function spend(s, cost, action = true) {
  open(s);
  if (s.pendingEvent) throw Error('Answer the coach’s inbox first.');
  if (s.tokens < cost) throw Error('Not enough program tokens.');
  if (action && s.actions < 1) throw Error('Your three preparation slots are used. Play the next game.');
  s.tokens -= cost;
  if (action) s.actions--;
}
/* Skill growth has diminishing returns: a session's gain is scaled by the room left below the ceiling (full gain at or below 'ceil − room', 10% at the top), and one-on-one sessions with a single player are worth more than the same session shared by the whole team. */
export const GROWTH = { ceil: 98, room: 40, min: 0.1, focus: 1.8 };
export const growthRoom = (skill, ceil = GROWTH.ceil) => cap((ceil - skill) / GROWTH.room, GROWTH.min, 1);
/* Hidden traits of a tryout prospect, fixed by the save seed and the prospect id: a skill ceiling (78 to 98) and a work ethic (1 to 5 stars). Scouting only reveals them; they apply to anyone signed from tryouts. Work ethic scales growth from x0.9 to x1.1. */
export const SCOUT_COST = 60;
export const prospectTraits = (seed, id) => ({
  ceil: 78 + (hashStr(`${seed}|${id}|ceil`) % 21),
  work: 1 + (hashStr(`${seed}|${id}|work`) % 5),
});
export const workMult = p =>
  Number.isInteger(p.work) && p.work >= 1 && p.work <= 5 ? 0.9 + (p.work - 1) * 0.05 : 1;
export function train(s, type, id = 'all', opts = {}) {
  const a = plans[type];
  if (!a) throw Error('Unknown practice');
  const selected = id === 'all' ? s.players : s.players.filter(p => p.id === +id);
  if (!selected.length) throw Error('Choose a player');
  spend(s, 0);
  const perfect = !!opts.perfect,
    gpa = planGpa(s, type);
  const focus = selected.length === 1 && s.players.length > 1 ? GROWTH.focus : 1;
  let gained = 0;
  for (const p of selected) {
    const gain = a.skill
        ? (a.skill + (s.assistant === 'development' ? 1 : 0) + (perfect ? 1 : 0)) *
          focus *
          growthRoom(p.skill, p.ceil) *
          workMult(p) *
          (hasUpgrade(s, 'facility') ? UPG.facility : 1) *
          seasonScale(s)
        : 0,
      before = p.skill;
    p.skill = Math.round(cap(p.skill + gain, 35, Math.max(p.ceil ?? GROWTH.ceil, p.skill)) * 10) / 10;
    gained += p.skill - before;
    p.energy = cap(
      p.energy +
        (a.energy > 0 ? a.energy * focus : a.energy) +
        (s.assistant === 'recovery' && type === 'recovery' ? 8 : 0),
    );
    p.morale = cap(
      p.morale +
        (a.morale > 0 ? a.morale * focus : a.morale) +
        (s.assistant === 'culture' && type === 'bond' ? 3 : 0) +
        (perfect ? 2 : 0),
    );
    p.gpa = cap(p.gpa + (gpa > 0 ? gpa * focus : gpa), 0, 4);
    if (type === 'recovery') p.injury = Math.max(0, p.injury - 1);
  }
  s.chemistry = cap(s.chemistry + a.chem + (s.assistant === 'culture' && type === 'bond' ? 3 : 0));
  const whole = selected.length === s.players.length,
    sign = n => `${n >= 0 ? '+' : ''}${n}`,
    avg = Math.round((gained / selected.length) * 10) / 10,
    p = {
      plan: type,
      who: whole ? '' : selected[0].name,
      whole,
      skill: sign(avg),
      energy: sign(a.energy),
      gpa: sign(gpa.toFixed(2)),
      perfect,
    };
  const text = `${a.name}: ${whole ? 'whole team' : selected[0].name} · skill ${p.skill}, energy ${p.energy}, GPA ${p.gpa}${perfect ? ' · perfect drill bonus' : ''}`;
  if (perfect) tally(s, 'perfects');
  log(s, text, 'train', p);
  s.ripples.unshift({ label: a.name, detail: text, week: s.week, k: 'train', p });
  s.ripples = s.ripples.slice(0, 12);
}
export function recruit(s, id) {
  const p = s.pool.find(p => p.id === +id);
  if (!p) throw Error('Prospect unavailable');
  if (s.players.length >= rosterMax(s)) throw Error('Roster full: release a player before signing.');
  spend(s, p.cost, false);
  s.players.push({ ...p, ...prospectTraits(s.seed, p.id) });
  s.pool = s.pool.filter(x => x.id !== p.id);
  log(s, `${p.name} joined through tryouts for ${p.cost} tokens.`, 'recruit', { name: p.name, cost: p.cost });
}
export function scoutProspect(s, id) {
  const p = s.pool.find(p => p.id === +id);
  if (!p) throw Error('Prospect unavailable');
  if (s.scoutedProspects?.[p.id]) throw Error('Prospect already scouted.');
  spend(s, SCOUT_COST, false);
  (s.scoutedProspects ??= {})[p.id] = true;
  log(s, `Scouted ${p.name}: potential and work ethic revealed for ${SCOUT_COST} tokens.`, 'scoutP', {
    name: p.name,
    cost: SCOUT_COST,
  });
}
export function release(s, id) {
  open(s);
  const keep = rosterMin(s);
  if (s.players.length <= keep) throw Error(KEEP_AT_LEAST[keep] ?? `Keep at least ${keep} players.`);
  const p = s.players.find(p => p.id === +id);
  if (!p) throw Error('Player unavailable');
  s.players = s.players.filter(x => x.id !== p.id);
  if (s.gear) delete s.gear.equipped[p.id];
  if (s.captain === p.id) s.captain = null;
  log(s, `${p.name} released from the active roster.`, 'release', { name: p.name });
}
export function hire(s, key) {
  if (s.assistant) throw Error('One assistant allowed. Dismiss your assistant first.');
  const a = staff.find(a => a.key === key);
  if (!a) throw Error('Coach unavailable');
  spend(s, a.cost, false);
  s.assistant = key;
  log(s, `Hired ${a.name}.`, 'hire', { staff: key });
}
export function talk(s, choice) {
  if (s.conversation) throw Error('This week’s team conversation is complete.');
  spend(s, 0);
  s.conversation = true;
  if (choice === 'listen') {
    s.players.forEach(p => (p.morale = cap(p.morale + 7)));
    s.chemistry = cap(s.chemistry + 5);
    log(s, 'You listened to the bench: morale +7, chemistry +5.', 'talkListen');
  } else if (choice === 'fundraise') {
    s.tokens += CLINIC.tokens;
    s.fans += CLINIC.fans;
    s.players.forEach(p => (p.energy = cap(p.energy + CLINIC.energy)));
    log(s, 'Community clinic: +180 tokens, +40 fans, −5 energy.', 'talkFundraise');
  } else {
    s.players.forEach(p => (p.gpa = cap(p.gpa + 0.18, 0, 4)));
    log(s, 'Academic check-in: every simulated GPA +0.18.', 'talkAcademics');
  }
  s.ripples.unshift({ label: 'Team conversation', detail: s.log[0].text, week: s.week, k: s.log[0].k });
}
/* What the community clinic (a Prep pick) does, and what film study costs without the Film room upgrade. */
export const CLINIC = { tokens: 180, fans: 40, energy: -5 };
export const FILM_COST = 50;
export const filmCost = s => (hasUpgrade(s, 'film') ? 0 : FILM_COST);
export function scout(s) {
  if (s.scouted) throw Error('Opponent already scouted.');
  spend(s, filmCost(s));
  s.scouted = true;
  // another sport has no opponent styles (src/sports): its log names the opponent studied
  const opp = otherSport(s) ? s.schedule[s.week]?.opponent : null;
  if (opp) return void log(s, `Film study on ${opp}: tactical reads improved.`, 'scout', { opp });
  log(s, 'Film study revealed the opponent’s preferred style. Tactical reads improved.', 'scout');
}
/* Token economy. Income per game = base + fans/10 (capped) + win bonus; costs per game = assistant upkeep + travel to away games. Program upgrades are bought once, in the Coach's office. Tokens never go below zero. */
export const ECON = { base: 120, fansPer: 10, fansCap: 60, win: 70, upkeep: 30, travel: 40 };
export const UPG = { facility: 1.1, nutrition: 3, tutor: 0.035 };
/* Skipping the rest of a quarter (or an overtime) in a live game: the live game's "Skip quarter" (skipQuarter below).
   A game pays ECON.base (120) plus up to 60 from the fans and 70 for a win, less upkeep and travel: about 120 to 250,
   so one quarter of a game earns roughly 30 to 60. A skip costs about that, one quarter's pay: less than film study
   (FILM_COST) or scouting a prospect (SCOUT_COST), so it is affordable, yet skipping all four quarters of every game
   (160) costs more than the base pay of a loss, so watching stays the free way and a skip is a real choice. */
export const SKIP_QUARTER_COST = 40;
export const UPGRADES = [
  { key: 'film', name: 'Film room', cost: 250 },
  { key: 'facility', name: 'Training facility', cost: 450 },
  { key: 'nutrition', name: 'Nutrition plan', cost: 350 },
  { key: 'tutor', name: 'Tutor center', cost: 300 },
];
export const hasUpgrade = (s, k) => !!s.upgrades?.includes(k);
export function gameIncome(s, won, g) {
  const base = ECON.base,
    fans = Math.min(ECON.fansCap, Math.floor((s.fans || 0) / ECON.fansPer)),
    bonus = won ? ECON.win : 0,
    upkeep = s.assistant ? ECON.upkeep : 0,
    travel = g && g.home === false ? ECON.travel : 0,
    income = base + fans + bonus;
  return { base, fans, bonus, income, upkeep, travel, net: income - upkeep - travel };
}
export function buyUpgrade(s, key) {
  const u = UPGRADES.find(u => u.key === key);
  if (!u) throw Error('Upgrade unavailable');
  if (hasUpgrade(s, key)) throw Error('You already own that upgrade.');
  spend(s, u.cost, false);
  (s.upgrades ??= []).push(key);
  log(s, `Bought ${u.name} for ${u.cost} tokens.`, 'upgrade', { item: key, cost: u.cost });
}
/* Buying for a player (the Gear page passes whoever it shows) also puts the item on them when that slot is empty, so
   buying is one step; a filled slot is never changed. */
export function buyGear(s, key, wearer) {
  const item = gearItem(key);
  if (!item) throw Error('Gear unavailable.');
  if (s.gear?.owned?.includes(key)) throw Error('You already own this gear.');
  const p = wearer == null ? null : s.players.find(p => p.id === +wearer);
  if (wearer != null && !p) throw Error('Choose a player');
  spend(s, item.cost, false);
  s.gear ??= { owned: [], equipped: {} };
  s.gear.owned.push(key);
  log(s, `Bought ${key} for ${item.cost} tokens.`, 'gearBuy', { item: key, cost: item.cost });
  if (p && !s.gear.equipped[p.id]?.[item.slot]) equipGear(s, p.id, key);
}
/* Learning a move: costs tokens but no preparation slot, and is blocked like any purchase (see canUnlock). */
export function unlockSkill(s, key) {
  const n = skillNode(key);
  if (!n) throw Error('Move unavailable.');
  const c = canUnlock(s, key);
  if (c.reason === 'owned') throw Error('You already know this move.');
  if (c.reason === 'locked') throw Error('Learn the previous move in this branch first.');
  spend(s, n.cost, false);
  (s.skills ??= []).push(key);
  log(s, `Unlocked ${SHOTS[key].label} for ${n.cost} tokens.`, 'skillUnlock', { move: key, cost: n.cost });
}
export function equipGear(s, id, key) {
  open(s);
  const p = s.players.find(p => p.id === +id),
    item = gearItem(key);
  if (!p) throw Error('Choose a player');
  if (!item || !s.gear?.owned?.includes(key)) throw Error('Buy this gear first.');
  for (const slots of Object.values(s.gear.equipped)) if (slots[item.slot] === key) delete slots[item.slot];
  (s.gear.equipped[p.id] ??= {})[item.slot] = key;
  log(s, `Equipped ${key} on ${p.name}.`, 'gearEquip', { item: key, name: p.name });
}
export function unequipGear(s, id, slot) {
  open(s);
  if (!s.players.some(p => p.id === +id) || !GEAR_SLOTS.includes(slot)) throw Error('Choose a player');
  const key = s.gear?.equipped?.[id]?.[slot];
  if (!key) return;
  delete s.gear.equipped[id][slot];
  log(s, `Returned ${key} to team inventory.`, 'gearRemove', { item: key });
}
export function autoLineup(s) {
  if (s.sport && s.sport !== 'basketball') return; // another sport's depth chart is its season layer's (src/sports)
  open(s);
  const list = s.players
    .filter(eligible)
    .sort((a, b) => b.skill + b.energy * 0.2 - (a.skill + a.energy * 0.2));
  s.players.forEach(p => {
    p.starter = false;
    p.minutes = 0;
  });
  list.slice(0, 5).forEach(p => {
    p.starter = true;
    p.minutes = 32;
  });
}
/* A fictional walk-on or transfer joins the roster (up to 15). Ids 110 and up never clash with the tryout pool (100–105). */
export function addWalkOn(s, name, skill = 62) {
  if (typeof name !== 'string' || !name.trim() || name.length > 36) throw Error('Choose a player');
  if (s.players.length >= rosterMax(s)) throw Error('Roster full: release a player before signing.');
  let id = 110;
  while (s.players.some(p => p.id === id) || s.pool.some(p => p.id === id)) id++;
  const used = new Set(s.players.map(p => p.number));
  for (const q of s.pool) used.add(q.number);
  let number = 40;
  while (used.has(number)) number++;
  const p = {
    id,
    name,
    originalName: name,
    number,
    position: id % 2 ? 'Forward' : 'Guard',
    height: 'Tryout',
    year: 'Fictional prospect',
    ...totals(),
    skill,
    skill0: skill,
    energy: 90,
    morale: 75,
    gpa: 3,
    injury: 0,
    starter: false,
    minutes: 0,
    points: 0,
    games: 0,
    custom: true,
  };
  s.players.push(p);
  return p;
}
/* Team captain: the first choice is free; changing it later costs the old captain 4 morale and the team 2 chemistry. While healthy and in good spirits the captain adds 2 chemistry after each game (see finish) and softens bad news from events. */
export const MORALE_HISTORY = 10;
export const CAPTAIN_COST = { morale: 4, chem: 2 };
export function setCaptain(s, id) {
  open(s);
  const p = s.players.find(x => x.id === +id);
  if (!p) throw Error('Choose a player');
  if (s.captain === p.id) return p;
  const old = s.captain == null ? null : s.players.find(x => x.id === s.captain);
  if (old) {
    old.morale = cap(old.morale - CAPTAIN_COST.morale);
    s.chemistry = cap(s.chemistry - CAPTAIN_COST.chem);
  }
  s.captain = p.id;
  log(s, `${p.name} is now team captain.`, 'captain', { name: p.name });
  return p;
}
/* A captain who is healthy, eligible and has morale of 70 or more calms the locker room: bad morale and chemistry news is a quarter smaller. */
export const captainCalm = s => {
  const c = s.captain == null ? null : s.players.find(p => p.id === s.captain);
  return !!c && eligible(c) && c.morale >= 70;
};
/* ---- Special jerseys earned in the season. Unlocks live in the optional s.unlockedKits and are checked after every game result.
   Throwback: a 5-game win streak. Senior Night: the next game is the last home game before the elimination run (and it stays unlocked). Blackout: winning an elimination game. ---- */
export const KIT_STREAK = 5;
export const KIT_UNLOCKS = { throwback: { streak: KIT_STREAK }, seniornight: {}, blackout: {} };
/* Index of the last game in the Kangs' own gym before the elimination run (Senior Night), or -1 if the regular season
   has none. A neutral floor the schedule lists as a home game (venueSide: the ShoWare showcase) is not one. */
export function lastHomeGame(s) {
  const cut = seasonPlan(s).cut;
  return s.schedule.findLastIndex((_, i) => i < cut && venueSide(s, i) === 'home');
}
export function winStreak(s) {
  let best = 0,
    run = 0;
  for (const r of s.results || []) {
    run = r.won ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}
/* Which special kits the season has earned so far (does not change the save). */
export function earnedKits(s) {
  const out = [],
    P = seasonPlan(s),
    home = lastHomeGame(s);
  if (winStreak(s) >= KIT_STREAK) out.push('throwback');
  if (home >= 0 && s.week >= home) out.push('seniornight');
  if ((s.results || []).some((r, i) => i >= P.cut && r.won)) out.push('blackout');
  return out;
}
export const kitUnlocked = (s, k) =>
  CORE_KITS.includes(k) || (SPECIAL_KITS.includes(k) && !!s.unlockedKits?.includes(k));
/* Adds newly earned kits to s.unlockedKits and returns just the new ones. */
export function updateKits(s) {
  if (otherSport(s)) return []; // the jersey wall is basketball's: another sport hides it, so unlocks none (src/sports)
  const fresh = earnedKits(s).filter(k => !s.unlockedKits?.includes(k));
  if (fresh.length) {
    s.unlockedKits = [...(s.unlockedKits || []), ...fresh];
    for (const k of fresh) log(s, `Jersey unlocked: ${KIT_NAMES[k]}.`, 'kitUnlocked', { kit: k });
  }
  return fresh;
}
/* Wear a kit. Special kits only once they are unlocked. */
export function setKit(s, kit) {
  if (!kitUnlocked(s, kit)) throw Error('That kit is still locked.');
  s.kit = kit;
  return kit;
}
const MOD_LIMITS = { chem: 8, morale: 8, energy: 8, fans: 40, offense: 4, defense: 4, oppRating: 4 };
/* Modifiers for the next game (from press answers and events). They are summed, clamped, applied once at tip-off and then cleared. */
export function addMods(s, mods) {
  const cur = {
    chem: 0,
    morale: 0,
    energy: 0,
    fans: 0,
    offense: 0,
    defense: 0,
    oppRating: 0,
    ...(s.nextMods || {}),
  };
  for (const [k, v] of Object.entries(mods || {})) {
    if (k in MOD_LIMITS) cur[k] = cap(cur[k] + v, -MOD_LIMITS[k], MOD_LIMITS[k]);
  }
  s.nextMods = cur;
  return cur;
}
/* Toggling a starter keeps the rotation consistent: a player who stops starting leaves it, and a new starter takes whatever minutes are still unassigned (up to 32). */
export function setStarter(s, id, on) {
  open(s);
  const p = s.players.find(x => x.id === +id);
  if (!p) throw Error('Choose a player');
  on = !!on;
  if (p.starter === on) return p;
  p.starter = on;
  if (!on) p.minutes = 0;
  else if (p.minutes === 0)
    p.minutes = Math.max(0, Math.min(32, 160 - s.players.reduce((a, x) => a + x.minutes, 0)));
  return p;
}
/* Who in the rotation cannot play, and why: the reason is 'injured', 'gpa' or 'tired' (the first that applies). */
export function lineupIssues(s) {
  if (s.sport && s.sport !== 'basketball') return []; // another sport fills its own lineup at kickoff (src/sports)
  return s.players
    .filter(p => (p.starter || p.minutes > 0) && !eligible(p))
    .map(p => ({ id: p.id, name: p.name, reason: p.injury > 0 ? 'injured' : p.gpa < 2 ? 'gpa' : 'tired' }));
}
/* Plays games with sensible preparation (recover when tired, study when grades slip, otherwise bond or shoot) until the season reaches the given week. Used by the judge demo and its "jump ahead" button. */
export function playTo(s, week) {
  s.pendingEvent = null;
  if (s.press) s.press.done = true;
  s.breaksDone = [...BREAK_IDS];
  let guard = 0;
  const stop = Math.min(week, s.schedule.length);
  while (!s.finished && s.week < stop && guard++ < s.schedule.length + 1) {
    if (s.match) while (s.match) possession(s);
    if (s.week >= stop) break;
    demoPrep(s);
    startMatch(s);
    let k = 0;
    while (s.match && k++ < 500) possession(s);
  }
  return s;
}
/* The week before a game as playTo prepares it: recover when tired, study when grades slip, otherwise bond or shoot;
   the best five; the press room done. The judge demo's close fourth quarter (ui/fastsim.js) prepares the same way. */
export function demoPrep(s) {
  if (mean(s.players, 'energy') < 70 && s.actions > 0) train(s, 'recovery');
  if (mean(s.players, 'gpa') < 2.7 && s.actions > 0) train(s, 'study');
  while (s.actions > 0) train(s, s.chemistry < 85 ? 'bond' : 'shooting');
  autoLineup(s);
  if (pressPending(s)) s.press = { week: s.week, questions: [], done: true }; // the demo coach did talk to the press
}
/* The season shown in the judge demo: a Junior Varsity campaign played to the middle of the schedule. It uses the first seed whose story suits a demonstration (4–5 wins by mid-season, then qualifying for the final run and winning it with the same sensible preparation), so it stays repeatable even after the schedule data is refreshed. */
export const DEMO = { difficulty: 'standard', week: 7, seeds: 400 };
export function demoSeason(data) {
  // the demo coach has already learned the slasher branch through the dunk, so judges see the skill tree and dunks in the games
  const start = seed => {
    const g = createGame(data, 'Judge', DEMO.difficulty, seed);
    g.skills = ['euro', 'dunk'];
    return playTo(g, DEMO.week);
  };
  for (let seed = 1; seed <= DEMO.seeds; seed++) {
    const s = start(seed),
      P = seasonPlan(s);
    if (s.wins < 4 || s.wins > 5) continue;
    const t = playTo(structuredClone(s), P.cut);
    if (t.wins < P.need) continue;
    if (playTo(t, t.schedule.length).champion) return s;
  }
  return start(1);
}
export function validateLineup(s) {
  if (s.sport && s.sport !== 'basketball') return true; // another sport's lineup rules are its own (src/sports)
  const active = s.players.filter(p => p.minutes > 0);
  if (s.players.filter(p => p.starter).length !== 5) throw Error('Select exactly five starters.');
  if (s.players.some(p => p.starter && p.minutes === 0)) throw Error('Each starter needs playing time.');
  if (active.some(p => !eligible(p)))
    throw Error('An assigned player is injured, exhausted, or below the game’s 2.0 GPA threshold.');
  if (s.players.some(p => !Number.isInteger(p.minutes) || p.minutes < 0 || p.minutes > 32))
    throw Error('Minutes must be whole numbers from 0 to 32.');
  if (active.reduce((a, p) => a + p.minutes, 0) !== 160)
    throw Error('Allocate exactly 160 player-minutes (five players × 32 minutes).');
  return true;
}
/* The opponent's real roster for this level (or flagged fictional names when none is published). */
export function oppRoster(s, name) {
  const r = s.opponents?.[name]?.players;
  return r?.length ? r : [4, 11, 12, 22, 30, 8, 24].map(n => ({ number: n, name: `${name} #${n}` }));
}
/* How strong an opponent plays: a school keeps the same standing from season to season (a fixed spread of about ±4.5 around 72), unless Lake Washington's real result against it is already published, in which case that result sets it (a 10-point real loss makes the opponent about 3 points stronger, capped at ±6). The last four games, the elimination run, are TUNING.runEdge (2) points tougher. */
export function opponentRating(s, g = s.schedule[s.week], week = s.week) {
  // another sport's generated playoff row has no real result: it plays at the standing it was drawn by, with the run's
  // edge (src/sports/season.js playoffGames, ratingOf)
  if (otherSport(s) && Number.isFinite(g.standing))
    return Math.round((g.standing + (week >= seasonPlan(s).cut ? TUNING.runEdge : 0)) * 10) / 10;
  const real = Number.isInteger(g.points) && Number.isInteger(g.against),
    scale = (otherSport(s) && SPORT_SCALES.get(s.sport)) || RESULT_SCALE,
    spread = real
      ? cap((g.against - g.points) * scale.perPoint, -scale.cap, scale.cap)
      : ((hashStr(g.opponent) % 11) - 5) * 0.9;
  return Math.round((72 + spread + (week >= seasonPlan(s).cut ? TUNING.runEdge : 0)) * 10) / 10;
}
/* ---- Home court: the crowd is worth a little to the side it cheers for ----
   The Kangs' rival (src/stakes.js re-exports it for the game nights), here so the home-court term needs no import back. */
export const RIVAL = 'Juanita';
// Arenas in the data where the schedule lists the Kangs as the home side but neither school plays at home (the Kent
// ShoWare Center's showcase dates), and `neutral: true` on a game, give neither side the home court.
export const NEUTRAL_VENUES = ['ShoWare Center'];
export const HOME_COURT = { base: 1, big: 1.5 }; // percentage points; `big` for a rivalry or an elimination game
/* Where game `week` is played: 'home', 'away' or 'neutral' (no game: 'neutral'). */
export function venueSide(s, week = s.week) {
  const g = s?.schedule?.[week];
  if (!g || g.neutral === true || NEUTRAL_VENUES.includes(g.venue)) return 'neutral';
  return g.home === false ? 'away' : 'home';
}
/* The home court's size for game `week`, whoever has it: 1.5 for Juanita or an elimination game, else 1. */
const courtSize = (s, week) =>
  s.schedule[week].opponent === RIVAL || week >= seasonPlan(s).cut ? HOME_COURT.big : HOME_COURT.base;
/* Percentage points the home court adds to the Kangs' shot chance in game `week`: +1.0 at home, +1.5 at home against
   Juanita or in an elimination game, 0 away or on a neutral floor. */
export const homeCourt = (s, week = s.week) => (venueSide(s, week) === 'home' ? courtSize(s, week) : 0);
/* The same for the visitors: on the Kangs' away games the home team gets the same-sized term (+1.0, +1.5 for Juanita
   or an elimination game); 0 when the Kangs are at home or on a neutral floor. */
export const visitorCourt = (s, week = s.week) => (venueSide(s, week) === 'away' ? courtSize(s, week) : 0);
/* How the opponent of game `week` likes to play: the three styles in turn, week by week. On the schedule length a
   level is balanced on (GRADES.games) that is the week modulo 3, as it always was. On a real schedule that is longer
   or shorter the regular season still counts from the opener, and the elimination run counts back from the last game,
   so the run's four opponents meet the Kangs with the same styles however many games there are (the turn skips or
   repeats once, where the run starts). By the week alone, one more game gave every run opponent another style, and
   the run's box scores moved with the schedule's length: a perimeter team takes more threes and makes fewer of its
   shots, and a C Team run that opens against one holds its opponents about a point of FG% lower. */
export const STYLES = ['perimeter', 'paint', 'transition'];
export function opponentStyle(s, week = s.week) {
  const { n, cut } = seasonPlan(s),
    extra = n - (GRADES.games[s.level] ?? n),
    turn = week < cut ? week : week - extra;
  return STYLES[((turn % STYLES.length) + STYLES.length) % STYLES.length];
}
export function opponent(s) {
  const g = s.schedule[s.week];
  return {
    ...g,
    roster: oppRoster(s, g.opponent),
    realRoster: !!s.opponents?.[g.opponent]?.real,
    rating: opponentRating(s, g),
    style: opponentStyle(s),
  };
}
export function startMatch(s) {
  open(s);
  if (s.pendingEvent) throw Error('Answer the coach’s inbox first.');
  // fewer than five who may play: no lineup can be legal, so the game is forfeited instead of started (never a throw)
  const short = shortRoster(s);
  if (!short) validateLineup(s);
  endBreak(s);
  const nm = short ? null : s.nextMods;
  // Tipping off with the press room still pending costs what skipping it costs (skipPress in press.js), so the two paths agree.
  if (pressPending(s)) {
    s.fans = Math.max(FANS.floor, s.fans - PRESS_SKIP_FANS);
    log(s, 'Skipped the press conference. Fans −10.', 'pressSkip');
  }
  if (s.press) s.press.done = true;
  if (short) return forfeit(s, short);
  if (nm) {
    s.chemistry = cap(s.chemistry + (nm.chem || 0));
    for (const p of s.players) {
      p.morale = cap(p.morale + (nm.morale || 0));
      p.energy = cap(p.energy + (nm.energy || 0));
    }
    s.fans = Math.max(FANS.floor, s.fans + (nm.fans || 0));
  }
  s.nextMods = null;
  s.match = {
    mods: nm
      ? { offense: nm.offense || 0, defense: nm.defense || 0, oppRating: nm.oppRating || 0 }
      : undefined,
    possession: 0,
    home: 0,
    away: 0,
    ...MATCH_START,
    timeouts: TIMEOUTS,
    boost: 0,
    feed: [],
    box: Object.fromEntries(s.players.map(p => [p.id, 0])),
    line: Object.fromEntries(
      s.players.map(p => [p.id, { ...blankLine(), min: p.minutes, start: p.starter ? 1 : 0 }]),
    ),
    events: [],
    seedStart: s.seed,
    feedMeta: [],
    // the rules (WIAA/NFHS): team fouls per period (overtime shares the 4th's), personal fouls by player id, the clock
    fouls: { home: [0, 0, 0, 0], away: [0, 0, 0, 0] },
    pf: {},
    out: [],
    clock: { period: 1, sec: RULES.quarter },
  };
  log(s, `Tip-off vs ${opponent(s).opponent}.`, 'tipoff', { opp: opponent(s).opponent });
}
// A timeout huddle: calm adds energy, belief adds morale, to every player; either lifts the next possessions.
export const HUDDLE = { calm: { stat: 'energy', gain: 4 }, belief: { stat: 'morale', gain: 3 }, boost: 8 };
export function timeout(s, message) {
  const m = s.match;
  if (!m || m.timeouts <= 0) throw Error('No timeouts remaining.');
  m.timeouts--;
  m.boost = HUDDLE.boost;
  const h = message === 'calm' ? HUDDLE.calm : HUDDLE.belief;
  s.players.forEach(p => (p[h.stat] = cap(p[h.stat] + h.gain)));
  m.feed.unshift(
    `TIMEOUT · ${message === 'calm' ? `Breathe. Settle. Execute. Energy +${HUDDLE.calm.gain}.` : `Trust each other. Morale +${HUDDLE.belief.gain}.`}`,
  );
  m.feedMeta?.unshift({ t: 't', m: message === 'calm' ? 'calm' : 'belief' });
}
/* ---- quarter breaks: a pause in the interface after possessions 16, 32 and 48. Nothing here touches the simulation; applying a suggestion only sets the same tactic or pace the sideline menu sets. ---- */
export const BREAKS = [16, 32, 48];
export const HALFTIME = BREAKS[1]; // the break after the 2nd quarter: the halftime report
export const COUNTER = { perimeter: 'zone', paint: 'pressure', transition: 'balanced' };
/* What the game plan changes, as the possession model counts it (makePlay, playPossession), named so Game day's
   preview shows the same numbers: the energy a player on the floor loses each possession at each tempo, what the
   counter system takes off the visitors' shot chance, and the visitors' chance of having the ball stolen, under
   pressure and otherwise. */
export const PLAN_FX = { drain: { steady: 0.1, fast: 0.22 }, counter: 0.035, steal: 0.035, pressSteal: 0.1 };
const sideStats = (m, i) => {
  const r = { fgm: 0, fga: 0, tpm: 0, tpa: 0 };
  for (const e of m.events || []) {
    const c = e.plays?.[i];
    if (!c || c.outcome === 'steal' || c.outcome === 'turnover') continue;
    // a shooting foul on a missed shot is no attempt (free throws are not field goals)
    if (!(c.foul?.kind === 'shooting' && c.outcome === 'miss')) {
      r.fga++;
      if (c.three) r.tpa++;
    }
    if (c.putback) r.fga++; // the putback after a block is a second attempt
    if (c.outcome === 'made') {
      r.fgm++;
      if (c.three) r.tpm++;
    } else if (c.putback === 'made') r.fgm++;
  }
  return r;
};
/* What a side did with the ball over a game, counted from every play: its field goals (sideStats), its free throws, and
   its turnovers (a steal against it, or a turnover of its own: a bad pass, a travel, an offensive foul, the shot clock). */
const sideTotals = (m, i) => {
  const r = { ...sideStats(m, i), fta: 0, ftm: 0, tov: 0 };
  for (const e of m.events || []) {
    const c = e.plays?.[i];
    if (!c) continue;
    if (c.outcome === 'steal' || c.outcome === 'turnover') r.tov++;
    r.fta += c.ft?.att || 0;
    r.ftm += c.ft?.made || 0;
  }
  return r;
};
const TOTAL_KEYS = ['fgm', 'fga', 'tpm', 'tpa', 'fta', 'ftm', 'tov'];
// The Kangs' totals from their box-score lines: a figure only where some line has it (older lines have fewer).
const lineTotals = line =>
  line &&
  Object.fromEntries(
    TOTAL_KEYS.filter(k => Object.values(line).some(l => Number.isFinite(l?.[k]))).map(k => [
      k,
      Object.values(line).reduce((n, l) => n + (l?.[k] || 0), 0),
    ]),
  );
/* Both teams' totals in a game, for a head-to-head: `g` is the match being played or a stored result. Field goals, free
   throws and turnovers are counted from every play of a match, and read from a result's `shots` (finish() counts them,
   since a result keeps only its last plays). A result from before that has the Kangs' from their lines and none for the
   visitors, but for its turnovers when it was played before the foul rules: a turnover was then always the other side's
   steal. Rebounds, assists, steals and blocks are the game's stats. A figure nobody stored is left out (undefined),
   never guessed; every figure given is a number, whatever the save held. Null without stats. */
export function teamTotals(g) {
  const st = g?.stats;
  if (!st?.home || !st?.away) return null;
  const n = v => (Number.isFinite(v) && v >= 0 ? v : 0),
    live = Number.isInteger(g.possession),
    stored = live
      ? { home: sideTotals(g, 0), away: sideTotals(g, 1) }
      : { home: { ...lineTotals(g.line), ...g.shots?.home }, away: { ...g.shots?.away } },
    // before the rules (no possession carries a clock) the only turnover was a steal
    stealsOnly = !live && !(g.events || []).some(e => e?.clock);
  const side = (k, other) => {
    const own = Object.fromEntries(
      TOTAL_KEYS.filter(x => Number.isFinite(stored[k][x])).map(x => [x, n(stored[k][x])]),
    );
    return {
      ...own,
      ...(own.tov === undefined && stealsOnly ? { tov: n(st[other].steals) } : {}),
      reb: n(st[k].rebounds),
      ast: n(st[k].assists),
      stl: n(st[k].steals),
      blk: n(st[k].blocks),
    };
  };
  return { home: side('home', 'away'), away: side('away', 'home') };
}
/* Both teams' numbers so far (shots from the stored plays, the rest from match.stats) and up to three suggested adjustments, each {id,p,tactic?,pace?}. Returns null outside a game. */
export function quarterReport(s) {
  const m = s?.match;
  if (!m) return null;
  const st = m.stats || {},
    row = (k, i) => ({
      ...sideStats(m, i),
      reb: st[k]?.rebounds || 0,
      ast: st[k]?.assists || 0,
      stl: st[k]?.steals || 0,
      blk: st[k]?.blocks || 0,
    });
  const home = row('home', 0),
    away = row('away', 1),
    active = s.players.filter(p => p.minutes > 0),
    energy = Math.round(mean(active.length ? active : s.players, 'energy')),
    lead = m.home - m.away;
  const out = [],
    add = (id, p, fx) => {
      if (out.length < 3) out.push({ id, p, ...fx });
    };
  const style = s.scouted ? opponent(s).style : null,
    counter = COUNTER[style];
  if (counter && m.tactic !== counter) add('counter', { style, tactic: counter }, { tactic: counter });
  if (away.tpa >= 5 && away.tpm / away.tpa >= 0.45 && m.tactic !== 'zone')
    add('threes', { made: away.tpm, att: away.tpa }, { tactic: 'zone' });
  if (energy < 60 && m.pace === 'fast') add('tired', { energy }, { pace: 'steady' });
  if (away.reb - home.reb >= 3 && m.tactic !== 'pressure')
    add('boards', { us: home.reb, them: away.reb }, { tactic: 'pressure' });
  if (lead <= -6 && m.tactic !== 'pressure') add('trailing', { n: -lead }, { tactic: 'pressure' });
  if (energy >= 75 && m.pace === 'steady' && lead < 6) add('push', { energy }, { pace: 'fast' });
  if (out.length < 2 && m.tactic !== 'balanced') add('balanced', {}, { tactic: 'balanced' });
  return {
    quarter: Math.max(1, Math.min(4, Math.ceil(m.possession / 16))),
    possession: m.possession,
    home: m.home,
    away: m.away,
    tactic: m.tactic,
    pace: m.pace,
    energy,
    teams: { home, away },
    suggestions: out,
  };
}
/* The halftime report, at the break after possession HALFTIME (null at any other moment, so it never reads a play
   past the one the gym has drawn): the Kangs' leaders in points, rebounds and assists so far ({k, id, name, n}, a
   category nobody has a stat in left out), each side's team fouls in the half (the 1st and 2nd quarters' counts) and
   the Kangs' field-goal attempts (charts.js shotsOf). */
export function halftime(s) {
  const m = s?.match;
  if (!m || m.possession !== HALFTIME) return null;
  const lead = k => {
    let best = null;
    for (const p of s.players) {
      const n = m.line?.[p.id]?.[k] || 0;
      if (n > 0 && (!best || n > best.n)) best = { k, id: p.id, name: p.name, n };
    }
    return best;
  };
  const half = team => (m.fouls?.[team] || []).slice(0, 2).reduce((a, b) => a + b, 0);
  return {
    leaders: ['pts', 'reb', 'ast'].map(lead).filter(Boolean),
    fouls: { home: half('home'), away: half('away') },
    shots: shotsOf(m.events.filter(e => e.number <= HALFTIME)),
  };
}
/* Applies one suggestion from the current report (so a stale or forged id does nothing) and writes the decision-trail line. */
export function applyAdjustment(s, id) {
  const r = quarterReport(s),
    sg = r?.suggestions.find(x => x.id === id);
  if (!sg) throw Error('That adjustment is no longer available.');
  const m = s.match;
  if (sg.tactic) m.tactic = sg.tactic;
  if (sg.pace) m.pace = sg.pace;
  return sg.tactic
    ? log(s, `Quarter ${r.quarter} adjustment: switched to ${sg.tactic}.`, 'adjustTactic', {
        q: r.quarter,
        tactic: sg.tactic,
      })
    : log(s, `Quarter ${r.quarter} adjustment: pace set to ${sg.pace}.`, 'adjustPace', {
        q: r.quarter,
        pace: sg.pace,
      });
}
/* The best plays in a list of stored events: made baskets score their points (+2 dunk, +1 three) and the Kangs' blocks and steals score 3 and 2.5. Ties go to the later play; one play per possession. Returns up to n of {i,score,kind,player,shot,home,away,points}. */
export function highlights(events, n = 3) {
  const found = [];
  (events || []).forEach((e, i) => {
    const o = e.plays?.[0],
      d = e.plays?.[1],
      score = { home: e.home, away: e.visitor };
    if (o?.outcome === 'made' && o.points) {
      const kind = o.three ? 'three' : isDunk(o.kind) ? 'dunk' : 'two';
      found.push({
        i,
        score: o.points + (kind === 'dunk' ? 2 : kind === 'three' ? 1 : 0),
        kind,
        player: o.player,
        shot: o,
        points: o.points,
        ...score,
      });
    }
    if (d && (d.outcome === 'block' || d.outcome === 'steal'))
      found.push({
        i,
        score: d.outcome === 'block' ? 3 : 2.5,
        kind: d.outcome,
        player: d.defender,
        shot: d,
        points: 0,
        ...score,
      });
  });
  const seen = new Set();
  return found
    .sort((a, b) => b.score - a.score || b.i - a.i)
    .filter(h => !seen.has(h.i) && seen.add(h.i))
    .slice(0, n);
}
/* Shot tuning: every shot is a little harder (miss), threes harder still (threeMiss), and blocks are more common. Measured with scripts/balance.mjs and the shooting-line check in the tests.
   repertoire: a predictable offense is easier to defend, so the Kangs lose this much shot chance with the whole skill tree locked (less as moves are learned, none with all of them).
   The rules (tests/rules.test.js holds the box score to high-school bands): foulShooting is the chance a shot is fouled
   (more at the rim and when tight, less from three), foulCommon a foul on the rebound of a miss, turnover a lost ball
   that is not a steal (a bad pass, a travel or a charge), ftBase the free-throw percentage of an average shooter, and
   packed the seconds a packed defense (the visitors' paint style, the Kangs' zone) adds to a possession. */
export const TUNING = {
  miss: -0.075,
  threeMiss: -0.045,
  block3: 0.035,
  blockTight: 0.15,
  block: 0.06,
  repertoire: 0.025,
  foulShooting: 0.17,
  foulCommon: 0.33,
  turnover: 0.182,
  careful: 0.15,
  oppThree: 0.02,
  oppFouls: 0.85,
  // the level's turnover edge (the Kangs this much surer with the ball, the visitors this much less). Smaller since
  // Task 5b: a practised roster's ball security (work.ball) now does part of that, and both sides' turnovers stay in
  // the band; the Varsity has none
  levelTurnover: { rookie: 0.029, standard: 0.03, elite: 0.02 },
  scoutTurnover: 0.015,
  ftBase: 0.65,
  packed: 2.5,
  // the elimination run's opponents are tougher with the ball, not as shooters (box scores stay in the bands): in the
  // run, their turnover chance is `ball` lower, the Kangs' is `forced` higher, and they win back `boards` more of their
  // own blocked shots (the sim's only offensive rebounds); `level` scales all three per level
  runPressure: { ball: 0.04, forced: 0.02, boards: 0.15, level: { rookie: 0.5, standard: 0.8, elite: 1.1 } },
  // how much tougher the elimination run's opponents are (rating points, opponentRating). 7 before Task 5b; at 3 a new
  // C Team roster's threes in the run and a practised one's spread wider than the band (docs/verification.md)
  runEdge: 2,
  // free throws: the shooter's touch (shotChance) counts in full up to the knee, then with diminishing returns that never
  // reach the ceiling (both in chance units), so a practised shooter makes about 70 %, not 79 % (tests/realismSeason.test.js).
  // Every starter of a practised roster ends near skill 87-95, so there is no skill gap left for a star to show at the line.
  shotCurve: { knee: 0.03, ceiling: 0.045 },
  // shots: the same curve on the shooter's edge, the skill, morale, chemistry and energy factors together (formCurvePP),
  // so a practised roster shoots like a good high-school team, not 52 % (docs/verification.md, Task 5b). Energy is in it
  // (`energy: 'all'`) because the mix practice's recovery days otherwise swing a practised team's shooting by 4 points
  // from one game of the run to the next, past the band at home; past the knee a tired or fresh roster shoots alike.
  formCurve: { knee: 0.035, ceiling: 0.062, energy: 'all' },
  // what practice builds past the curve's knee goes to the other end of the floor (workPP): per point of edge that the
  // curve would take off a player's shot against an average player, the visitors' shots get this much harder when he
  // guards (defense), the Kangs lose the ball this much less often when he has it (ball, in turnover chance per pp) and
  // the visitors win back this much less of their blocked shots (boards, in recovery chance per pp). On a three the
  // defense counts `three` as much: a closeout changes a three less than help at the rim changes a two. The edge is
  // measured against an average high-school player (workRating), so it does not shrink against the run's stronger
  // opponents; against them it is about 1 pp more than the shot curve counts, a small double credit. Chemistry also
  // counts twice in the Kangs' turnovers: in the edge (work.ball) and in turnoverChance's own chemistry term, at most
  // about 0.003 a possession.
  work: { defense: 0.5, three: 0.2, ball: 0.001, boards: 0.02 },
  workRating: 72,
};
/* A chance from everything else (base) and the shooter's edge (both 0–1 units): the edge counts in full up to the
   curve's knee, then saturates towards its ceiling (slope 1 at the knee, so the curve has no corner). Pure. Free throws
   use it with TUNING.shotCurve; shots with TUNING.formCurve when it is set (formCurvePP). */
export function shotChance(base, skillEdge, { knee, ceiling } = TUNING.shotCurve) {
  if (!(skillEdge > knee)) return base + skillEdge;
  const room = ceiling - knee;
  return base + knee + room * (1 - Math.exp(-(skillEdge - knee) / room));
}
// The curve's own factor on a shot, in percentage points (0 or negative): what shotChance takes off the shooter's edge,
// the skill, morale and chemistry factors together, and energy as the curve's `energy` says ('all': in full; 'fresh':
// only above the mid, so tiredness still counts in full; unset: left out). Over a season the bonding sessions lift
// morale and chemistry as much as the shooting sessions lift skill, so a curve on skill alone would not hold a
// practised team's shooting.
export const formCurvePP = (
  { skill = 0, morale = 0, chemistry = 0, energy = 0 },
  curve = TUNING.formCurve,
) => {
  if (!curve) return 0;
  const fresh = curve.energy === 'all' ? energy : curve.energy === 'fresh' ? Math.max(0, energy) : 0;
  const edge = skill + morale + chemistry + fresh;
  return shotChance(0, edge / 100, curve) * 100 - edge || 0;
};
/* What a Kangs player's practice builds past the shot curve's knee, in percentage points (0 or more): the part of his
   edge (skill against an average player's rating, TUNING.workRating, morale, chemistry) that the curve would take off his
   shot (formCurvePP). It pays off at the other end instead: defense, ball security and the boards (TUNING.work). Players have no separate defense,
   handling or rebounding ratings, so it comes from the same edge. */
export function workPP(s, p, rating = TUNING.workRating, curve = TUNING.formCurve) {
  if (!curve || !p) return 0;
  return -formCurvePP(
    {
      skill: (effectiveStat(s, p, 'skill') - rating) * 0.55,
      morale: (effectiveStat(s, p, 'morale') - 65) * 0.1,
      chemistry: (s.chemistry - 60) * 0.1,
    },
    curve,
  );
}
/* Washington high-school rules: 8-minute quarters, 4-minute overtimes, a 30-second shot clock, two shots from the 5th
   team foul of a period, five personal fouls to foul out. The sim plays 16 possessions a quarter and 5 an overtime. */
export const RULES = {
  quarter: 480,
  overtime: 240,
  perQuarter: 16,
  regulation: 64,
  perOvertime: 5,
  shotClock: 30,
  bonus: 5,
  foulOut: 5,
};
/* The period of the possession after n have been played: 1–4, then 5, 6... for overtimes. */
export const periodOf = n =>
  n < RULES.regulation
    ? Math.floor(n / RULES.perQuarter) + 1
    : 5 + Math.floor((n - RULES.regulation) / RULES.perOvertime);
const foulSlot = n => Math.min(3, periodOf(n) - 1); // overtime keeps counting the 4th quarter's team fouls
const otherTeam = t => (t === 'home' ? 'away' : 'home');
/* Team fouls a side has committed in the current period (0 for a match from before the rules). */
export const teamFouls = (m, team) => m?.fouls?.[team]?.[foulSlot(m.possession || 0)] || 0;
/* Whether a side shoots two on every foul: its opponent has 5 team fouls in this period. */
export const inBonus = (m, team) => teamFouls(m, otherTeam(team)) >= RULES.bonus;
/* A player in foul trouble (three before the 4th quarter, or four) plays half as much and defends carefully. Kangs are
   counted by id, visitors by name. */
export const inTrouble = (n, m) => n >= RULES.foulOut - 1 || (n >= 3 && periodOf(m.possession) < 4);
const troubled = (m, id) => inTrouble(m.pf?.[id] || 0, m);
const oppTroubled = (m, name) => inTrouble(m.oppPf?.[name] || 0, m);
/* The possession count at which the period being played ends: the next quarter break, the end of regulation, or the
   end of this overtime (n: possessions played). At a break it is the end of the quarter about to start. */
export const periodEnd = n =>
  n < RULES.regulation
    ? (Math.floor(n / RULES.perQuarter) + 1) * RULES.perQuarter
    : RULES.regulation + (Math.floor((n - RULES.regulation) / RULES.perOvertime) + 1) * RULES.perOvertime;
/* The live game's "Skip quarter": the rest of the period for SKIP_QUARTER_COST tokens. It plays the same possessions
   through possession(), one after another, so the score, the box score, the fouls, the clock, the energy, the
   play-by-play, the result and the random state are exactly those of watching them (the gym only draws a possession
   already decided). It stops at the period's end, where a quarter break, overtime or the result comes as after a
   watched possession. Nothing new is stored on the save but the tokens and the decision trail's line. Returns the
   possessions played. */
export function skipQuarter(s) {
  const m = s.match;
  if (!m) throw Error('No game in progress');
  if (!(s.tokens >= SKIP_QUARTER_COST)) throw Error('Not enough program tokens.');
  const period = periodOf(m.possession),
    end = periodEnd(m.possession);
  s.tokens -= SKIP_QUARTER_COST;
  if (period <= 4)
    log(s, `Skipped the rest of quarter ${period} for ${SKIP_QUARTER_COST} tokens.`, 'skipQuarter', {
      n: period,
      cost: SKIP_QUARTER_COST,
    });
  else
    log(s, `Skipped the rest of overtime for ${SKIP_QUARTER_COST} tokens.`, 'skipOvertime', {
      cost: SKIP_QUARTER_COST,
    });
  const events = [];
  while (s.match && s.match.possession < end) events.push(possession(s));
  return events;
}
/* The clock of a match from before the rules, from the possessions played: an even share of the period is left. */
export function clockFor(n) {
  const reg = n < RULES.regulation,
    per = reg ? RULES.perQuarter : RULES.perOvertime,
    done = reg ? n % per : (n - RULES.regulation) % per,
    len = reg ? RULES.quarter : RULES.overtime;
  return { period: periodOf(n), sec: Math.round((len * (per - done)) / per) };
}
// The expected seconds of one home and one away possession together, which spreads a period's time over its possessions.
const EVENT_SECONDS = 34;
/* Runs the clock for the possession just played (n before it, w its two possessions' seconds): the period's time is
   shared out so its last possession ends at 0:00, and the next period starts full. */
function runClock(m, n, w) {
  const c = (m.clock ??= clockFor(n)),
    reg = n < RULES.regulation,
    left = reg
      ? RULES.perQuarter - (n % RULES.perQuarter)
      : RULES.perOvertime - ((n - RULES.regulation) % RULES.perOvertime);
  const next = n + 1;
  if (
    next < RULES.regulation
      ? next % RULES.perQuarter === 0
      : (next - RULES.regulation) % RULES.perOvertime === 0
  ) {
    const spent = c.sec;
    c.period = periodOf(next);
    c.sec = next < RULES.regulation ? RULES.quarter : RULES.overtime;
    return spent;
  }
  const used = Math.round((c.sec * w) / (w + (left - 1) * EVENT_SECONDS)),
    sec = Math.max(left - 1, c.sec - Math.max(1, used)),
    spent = c.sec - sec;
  c.sec = sec;
  return spent;
}
/* Game seconds played after n possessions, for a match from before the clock (every possession an even share). */
const elapsedFor = n =>
  n < RULES.regulation
    ? (n * RULES.quarter) / RULES.perQuarter
    : 4 * RULES.quarter + ((n - RULES.regulation) * RULES.overtime) / RULES.perOvertime;
/* The box score's MIN from the seconds each player was on the floor (m.secs): whole minutes that add up to five
   players' share of the time played (largest remainders round up). Anyone who was on the floor or has a stat shows at
   least 1, taken from whoever has the most, so a line never reads 0 MIN next to a rebound. */
export function setMinutes(m) {
  const ids = Object.keys(m.line || {}),
    secs = ids.map(id => (m.secs?.[id] || 0) / 60),
    whole = secs.map(Math.floor),
    total = Math.round(secs.reduce((a, b) => a + b, 0));
  let extra = total - whole.reduce((a, b) => a + b, 0);
  secs
    .map((x, i) => [x - whole[i], i])
    .sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .forEach(([, i]) => extra-- > 0 && whole[i]++);
  const played = (id, i) => secs[i] > 0 || STAT_KEYS.some(k => m.line[id][k] > 0) || m.line[id].pts > 0;
  ids.forEach((id, i) => {
    if (whole[i] > 0 || !played(id, i)) return;
    const most = whole.indexOf(Math.max(...whole));
    if (whole[most] < 2) return;
    whole[most]--;
    whole[i] = 1;
  });
  ids.forEach((id, i) => (m.line[id].min = whole[i]));
}
/* The part of a possession each player is on the floor: five at a time, by share, nobody more than all of it (what a
   player cannot take goes to the others). */
function floorTime(floor, share) {
  const f = new Map();
  let left = 5,
    pool = floor;
  while (pool.length) {
    const total = pool.reduce((a, p) => a + share(p), 0),
      full = pool.filter(p => total && (left * share(p)) / total >= 1);
    if (!full.length) {
      for (const p of pool) f.set(p, total ? (left * share(p)) / total : 0);
      break;
    }
    for (const p of full) f.set(p, 1);
    left -= full.length;
    pool = pool.filter(p => !full.includes(p));
  }
  return f;
}
/* A substitution or foul-out line for the play-by-play, in English (narrative.js feedLines says it in any language). */
export const SUB_TEXT = {
  sit: '{{a}} sits with {{pf}} fouls; {{b}} checks in.',
  back: '{{a}} checks back in for {{b}}.',
  out: '{{a}} fouls out; {{b}} checks in.',
  gone: '{{a}} fouls out.',
  on: '{{a}} has five fouls, but nobody can come in: he plays on.',
  stay: '{{a}} fouls out; {{b}} stays in.',
  oppOut: '{{a}} fouls out.',
};
const subLine = note =>
  `${note.k === 'oppOut' ? 'VISITORS' : 'KANGS'} · ${SUB_TEXT[note.k].replace(/\{\{(\w+)\}\}/g, (x, k) => note[k] ?? x)}`;
/* The repertoire factor in percentage points for the Kangs (||0 keeps a complete tree at 0, not −0). */
const repertoirePP = s => -TUNING.repertoire * lockedShare(s) * 100 || 0;
const INSIDE = ['drive', 'dunk', 'roll', 'hook', 'floater'];
function makePlay(s, team, shooter, helper, defender, opp, m, reboundFouler, oppPool = opp.roster) {
  const home = team === 'home',
    rng = () => random(s),
    last = m.events.at(-1)?.plays?.find(p => p.team === team)?.kind;
  // The Kangs draw only from the moves they have learned (skills.js); visitors use the whole bag.
  const kind = home
    ? choosePlay(rng, m.tactic, m.pace, last, skillBag(s, m.tactic, m.pace))
    : choosePlay(
        rng,
        opp.style === 'perimeter' ? 'perimeter' : 'balanced',
        opp.style === 'transition' ? 'fast' : 'steady',
        last,
      );
  const spec = SHOTS[kind],
    separation = rng(),
    contest = separation > 0.68 ? 'open' : separation < 0.3 ? 'tight' : 'contested';
  const mods = m.mods || {},
    orating = opp.rating + (mods.oppRating || 0),
    skill = home ? effectiveStat(s, shooter, 'skill') : orating,
    energy = home ? effectiveStat(s, shooter, 'energy') : 78,
    chemistry = home ? s.chemistry : 65;
  const counter = { perimeter: 'zone', paint: 'pressure', transition: 'balanced' }[opp.style];
  const tactical = home
    ? (s.scouted ? 0.025 : 0) + (mods.offense || 0) * 0.01
    : (m.tactic === counter ? -PLAN_FX.counter : 0) - (mods.defense || 0) * 0.01;
  const impacts = {
    skill: (skill - (home ? orating : 74)) * 0.55,
    energy: (energy - 65) * 0.15,
    morale: home ? (effectiveStat(s, shooter, 'morale') - 65) * 0.1 : 0,
    chemistry: (chemistry - 60) * 0.1,
    shotType: spec.base * 100,
    space: (separation - 0.5) * 17,
    tactics: tactical * 100,
    ...(home ? { repertoire: repertoirePP(s) } : {}),
  };
  // the shooter's edge (skill, morale, chemistry) past the curve's knee counts less (shotChance): stored as its own
  // factor, so a play below the knee stores no key and the chance stays the plain sum of the impacts
  const curve = formCurvePP(impacts);
  if (curve) impacts.curve = curve;
  // practice at the other end (workPP): the Kangs defender makes a visitor's shot harder (its own factor, so a play
  // without it stores no key), the Kangs shooter keeps the ball more often (turnoverChance below)
  const work = workPP(s, home ? shooter : defender),
    guard = home ? 0 : -work * TUNING.work.defense * (spec.three ? TUNING.work.three : 1);
  if (guard) impacts.defense = guard;
  // the home court (homeCourt, visitorCourt): only on the side that has it, so a play without it stores no key
  const court = home ? homeCourt(s) : visitorCourt(s);
  if (court) impacts.court = court;
  const chance = cap(
    0.43 +
      TUNING.miss +
      (spec.three ? TUNING.threeMiss : 0) +
      Object.values(impacts).reduce((a, b) => a + b, 0) / 100 +
      (home && m.boost > 0 ? 0.04 : 0) +
      // the level moves the Kangs' shots (MODEL.diff) and the visitors' (MODEL.oppDiff), so that both sides' lines look
      // like high school at every level
      ((home ? MODEL.diff : MODEL.oppDiff)[s.difficulty] ?? 0) +
      (!home && spec.three ? TUNING.oppThree : 0),
    0.16,
    0.86,
  );
  const stealChance = home
    ? 0.035 + (contest === 'tight' ? 0.04 : 0) + (100 - energy) * 0.0004
    : m.tactic === 'pressure'
      ? PLAN_FX.pressSteal
      : PLAN_FX.steal;
  const blockChance = spec.three
    ? TUNING.block3
    : (contest === 'tight' ? TUNING.blockTight : TUNING.block) + (isDunk(kind) ? 0.02 : 0);
  // a lost ball that is not a steal: tired legs and a team that does not know each other give more, pressure too
  // (the level makes the Kangs surer with the ball than the visitors on the lower levels, and so does scouting: the
  // Kangs know the visitors' sets and where their passes go)
  // the elimination run's opponents (TUNING.runPressure) take better care of the ball, force more Kangs turnovers and
  // crash the boards
  const lean = s.week >= seasonPlan(s).cut ? (TUNING.runPressure.level[s.difficulty] ?? 1) : 0,
    press = lean
      ? {
          ball: TUNING.runPressure.ball * lean,
          forced: TUNING.runPressure.forced * lean,
          boards: TUNING.runPressure.boards * lean,
        }
      : null;
  const turnoverChance =
    (press ? (home ? press.forced : -press.ball) : 0) +
    TUNING.turnover +
    (home ? -1 : 1) * ((TUNING.levelTurnover[s.difficulty] ?? 0) + (s.scouted ? TUNING.scoutTurnover : 0)) +
    (home ? (60 - chemistry) * 0.001 + (75 - energy) * 0.0005 : m.tactic === 'pressure' ? 0.02 : 0) -
    (home ? work * TUNING.work.ball : 0);
  let outcome =
    rng() < stealChance
      ? 'steal'
      : rng() < turnoverChance
        ? 'turnover'
        : rng() < blockChance
          ? 'block'
          : rng() < chance
            ? 'made'
            : 'miss';
  // How long the possession took (seconds of the 30-second shot clock): 8–28 seeded, quicker at a fast pace or against
  // a transition team's habits, longer against a packed defense. One that would run past 30 is a shot-clock violation.
  let sec =
    (8 + 20 * rng()) * ((home ? m.pace === 'fast' : opp.style === 'transition') ? 0.85 : 1) +
    ((home ? opp.style === 'paint' : m.tactic === 'zone') ? TUNING.packed : 0);
  let to = null;
  if (outcome === 'turnover') {
    const r = rng();
    to = r < 0.5 ? 'pass' : r < 0.75 ? 'travel' : 'offensive';
  } else if (outcome !== 'steal' && sec > RULES.shotClock) {
    outcome = 'turnover';
    to = 'shotclock';
  }
  sec =
    to === 'shotclock'
      ? RULES.shotClock
      : Math.max(4, Math.round(outcome === 'steal' || outcome === 'turnover' ? sec * 0.6 : sec));
  // Fouls. A shot can be fouled (more at the rim and when tight, rarely from three); a miss can draw a foul on the
  // rebound, which is two shots once the defense has 5 team fouls in the period. A charge is the shooter's own foul.
  const defTeam = home ? 'away' : 'home',
    fam = family(kind);
  let foul = null,
    ft = null;
  // a defender in foul trouble stays down on the shot and keeps his hands back (TUNING.careful)
  const careful = (home ? oppTroubled(m, defender.name) : troubled(m, defender.id)) ? TUNING.careful : 1;
  if (outcome === 'made' || outcome === 'miss') {
    const shooting =
      TUNING.foulShooting *
      { open: 0.4, contested: 1, tight: 1.6 }[contest] *
      (spec.three ? 0.5 : INSIDE.includes(fam) ? 1.35 : 0.8) *
      (home ? TUNING.oppFouls : m.tactic === 'pressure' ? 1.2 : 1) *
      careful;
    if (rng() < shooting) {
      foul = { kind: 'shooting', by: home ? null : defender.id, name: defender.name, team: defTeam };
      ft = { att: outcome === 'made' ? 1 : spec.three ? 3 : 2, made: 0 };
    } else if (outcome === 'miss' && rng() < TUNING.foulCommon) {
      // a foul in the fight for the rebound: anyone boxing out, players in foul trouble least (reboundFouler)
      const bonus = teamFouls(m, defTeam) + 1 >= RULES.bonus,
        who = reboundFouler ? reboundFouler(rng()) : { by: home ? null : defender.id, name: defender.name };
      // Before the bonus it changes nothing on the floor: the sim's possessions are fixed (home, then away), so the
      // offense keeping the ball after it is not played out. That is deliberate; do not add a possession for it.
      foul = { kind: bonus ? 'bonus' : 'common', by: who.by, name: who.name, team: defTeam };
      if (bonus) ft = { att: 2, made: 0 };
    }
  } else if (to === 'offensive')
    foul = { by: home ? shooter.id : null, name: shooter.name, kind: 'common', team };
  if (ft) {
    // the shooter's touch (the Kangs' skill, the visitors' rating): mid-60s for an average high-school player
    const pct = cap(shotChance(TUNING.ftBase, (skill - 72) * 0.006), 0.4, 0.9);
    for (let i = 0; i < ft.att; i++) if (rng() < pct) ft.made++;
  }
  // A blocked shot is a loose ball. The shooting team wins it about a quarter of the time, more when it is the better side
  // (its shot chance stands in for the matchup); then a teammate (the helper) goes straight back up with it.
  let recovery = null,
    putback = null;
  if (outcome === 'block') {
    // (a practised Kangs defender boxes out: workPP)
    recovery =
      rng() <
      cap(
        0.27 + (chance - 0.45) * 0.8 + (home ? 0 : (press?.boards ?? 0) - work * TUNING.work.boards),
        0.15,
        0.45 + (home ? 0 : (press?.boards ?? 0)),
      )
        ? 'offense'
        : 'defense';
    if (recovery === 'offense') putback = rng() < cap(chance + 0.08, 0.2, 0.75) ? 'made' : 'miss';
  }
  const points = (outcome === 'made' ? (spec.three ? 3 : 2) : putback === 'made' ? 2 : 0) + (ft?.made || 0),
    assisted = outcome === 'made' && ['catch', 'dunk'].includes(fam); // a putback is nobody's assist
  const play = {
    team,
    kind,
    label: spec.label,
    player: shooter.name,
    id: shooter.id,
    jersey: shooter.number,
    helper: helper.name,
    helperId: helper.id,
    defender: defender.name,
    defenderId: defender.id,
    rebounder: home ? oppPool[Math.floor(rng() * oppPool.length)].name : defender.name, // not a fouled-out visitor
    lane: rng() > 0.5 ? 1 : -1,
    contest,
    points,
    outcome,
    ...(recovery ? { recovery } : {}),
    ...(putback ? { putback } : {}),
    ...(to ? { to } : {}),
    ...(foul ? { foul } : {}),
    ...(ft ? { ft } : {}),
    sec,
    three: !!spec.three,
    assisted,
    shotChance: Math.round(chance * 100),
    impacts,
    v: MOTION_VERSION, // how the 3D gym moves the players for it (basketball.js sampleClip); no effect on the outcome
  };
  const said = describePlay(play, rng);
  play.commentary = said.text;
  play.cm = said.cm;
  return play;
}
/* Weighted pick: forwards and players with more minutes defend (and rebound) more often. `mins` gives a player's share
   (a fill-in's is the fouled-out player's minutes, and foul trouble halves it). */
function weighted(list, r, mins = p => p.minutes) {
  const w = list.map(
    p => Math.max(1, mins(p)) * (p.position === 'Forward' || p.position === 'Center' ? 1.8 : 1),
  );
  let x = r * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) {
    x -= w[i];
    if (x <= 0) return list[i];
  }
  return list.at(-1);
}
/* An item of a list by weight (r in 0–1). */
function pickBy(list, r, w) {
  let x = r * list.reduce((a, p) => a + w(p), 0);
  for (const p of list) if ((x -= w(p)) <= 0) return p;
  return list.at(-1);
}
/* A foul goes on the books: the team's count for the period and the player's personal fouls. */
function chargeFoul(m, play) {
  const f = play.foul;
  if (!f) return;
  m.fouls[f.team][foulSlot(m.possession)]++;
  if (f.team === 'home') m.pf[f.by] = (m.pf[f.by] || 0) + 1;
  else {
    m.oppPf ??= {};
    m.oppPf[f.name] = (m.oppPf[f.name] || 0) + 1;
  }
}
/* Kangs players with five fouls leave the game. A bench player who can play comes in with the fouled-out player's
   minutes; with nobody left who can, he plays on (m.playOn) so the floor is never short. A bench player covering for
   one in foul trouble just leaves, and one already on the floor for a player who fouls out stays on in his place. */
export function foulOuts(s, m, rotation, covering) {
  const note = n => (m.news = [...(m.news || []), n]); // said at the next dead ball (the next possession's lines)
  for (const p of covering)
    if ((m.pf[p.id] || 0) >= RULES.foulOut && !m.out.includes(p.id)) {
      m.out.push(p.id);
      note({ k: 'gone', a: p.name });
    }
  for (const p of rotation) {
    if ((m.pf[p.id] || 0) < RULES.foulOut || m.out.includes(p.id) || m.playOn?.includes(p.id)) continue;
    const share = p.minutes || m.subs?.[p.id] || 0,
      staying = rotation.filter(x => x.id !== p.id && !m.out.includes(x.id));
    if (staying.length >= 5) {
      m.out.push(p.id);
      note({ k: 'gone', a: p.name });
      continue;
    }
    const cover = m.sitting?.[p.id],
      inFor = covering.find(
        x => x.id === cover && !m.out.includes(x.id) && (m.pf[x.id] || 0) < RULES.foulOut,
      );
    if (inFor) {
      m.out.push(p.id);
      m.subs = { ...m.subs, [inFor.id]: share };
      delete m.sitting[p.id];
      if (!Object.keys(m.sitting).length) delete m.sitting;
      note({ k: 'stay', a: p.name, b: inFor.name });
      continue;
    }
    const sub = s.players
      .filter(
        x =>
          !(x.minutes > 0) &&
          !m.subs?.[x.id] &&
          !m.out.includes(x.id) &&
          !Object.values(m.sitting || {}).includes(x.id) &&
          eligible(x),
      )
      .sort((a, b) => b.skill - a.skill)[0];
    if (sub) {
      m.out.push(p.id);
      m.subs = { ...m.subs, [sub.id]: share };
      note({ k: 'out', a: p.name, b: sub.name });
    } else {
      m.playOn = [...(m.playOn || []), p.id];
      note({ k: 'on', a: p.name });
    }
  }
}
export function possession(s) {
  const m = s.match;
  if (!m) throw Error('No game in progress');
  // a match from before the rules starts its fouls now
  m.fouls ??= { home: [0, 0, 0, 0], away: [0, 0, 0, 0] };
  m.pf ??= {};
  m.out ??= [];
  m.clock ??= clockFor(m.possession);
  // seconds on the floor (the box score's MIN); a match from before them starts from the coach's minutes
  m.secs ??= Object.fromEntries(s.players.map(p => [p.id, (p.minutes / 32) * elapsedFor(m.possession)]));
  const opp = opponent(s),
    byId = id => s.players.find(p => p.id === +id),
    base = p => p.minutes || m.subs?.[p.id] || 0,
    // the rotation: the coach's minutes and any fill-ins for fouled-out players, less the fouled-out
    rotation = s.players.filter(p => (p.minutes > 0 || m.subs?.[p.id]) && !m.out.includes(p.id)),
    bench = s.players
      .filter(p => !(p.minutes > 0) && !m.subs?.[p.id] && !m.out.includes(p.id) && eligible(p))
      .sort((a, b) => b.skill - a.skill);
  // A player in foul trouble sits half his time and the best bench player who can play takes it (m.sitting: who
  // covers whom, kept while the trouble lasts; m.bench: everyone who came in). The play-by-play says so (notes).
  const notes = m.news || [],
    was = m.sitting || {},
    sitting = {},
    taken = new Set();
  delete m.news;
  for (const p of rotation)
    if (troubled(m, p.id) && bench.some(b => b.id === was[p.id])) {
      sitting[p.id] = was[p.id];
      taken.add(was[p.id]);
    }
  for (const p of rotation) {
    const b = troubled(m, p.id) && !(p.id in sitting) && bench.find(x => !taken.has(x.id));
    if (!b) continue;
    sitting[p.id] = b.id;
    taken.add(b.id);
    notes.push({ k: 'sit', a: p.name, b: b.name, pf: m.pf[p.id] });
  }
  for (const [pid, bid] of Object.entries(was)) {
    const p = byId(pid);
    if (!(pid in sitting) && p && !m.out.includes(p.id))
      notes.push({ k: 'back', a: p.name, b: byId(bid)?.name ?? '' });
  }
  if (Object.keys(sitting).length) m.sitting = sitting;
  else delete m.sitting;
  const cover = Object.fromEntries(Object.entries(sitting).map(([pid, bid]) => [bid, base(byId(pid)) / 2]));
  const floor = [...rotation, ...s.players.filter(p => cover[p.id])],
    share = p => cover[p.id] ?? base(p) * (troubled(m, p.id) ? 0.5 : 1),
    shares = floor.reduce((a, p) => a + share(p), 0),
    onFloor = floorTime(floor, share);
  for (const id of Object.keys(cover).map(Number))
    if (!m.bench?.includes(id)) m.bench = [...(m.bench || []), id];
  // with the full rotation and no foul trouble the shares add up to 160, the same pick as before the rules
  let pick = random(s) * shares,
    shooter = floor.at(-1);
  for (const p of floor) {
    pick -= share(p);
    if (pick <= 0) {
      shooter = p;
      break;
    }
  }
  const teammates = floor.filter(p => p.id !== shooter.id),
    helper = teammates[Math.floor(random(s) * teammates.length)],
    defender = weighted(teammates, random(s), share);
  const oppOut = m.oppOut || [],
    oppAll = opp.roster,
    oppList = oppAll.length - oppOut.length >= 3 ? oppAll.filter(x => !oppOut.includes(x.name)) : oppAll,
    g1 = pickBy(oppList, random(s), x => (oppTroubled(m, x.name) ? 0.5 : 1)),
    g2 = oppList.filter(x => x !== g1)[Math.floor(random(s) * Math.max(1, oppList.length - 1))] ?? g1;
  let guest = { name: g1.name, id: -1, number: g1.number },
    guestHelper = { name: g2.name, id: -2, number: g2.number };
  // who commits a foul on the rebound: weighted by playing time, a player in foul trouble a quarter as often
  const kangsFouler = r => {
      const p = pickBy(floor, r, x => share(x) * (troubled(m, x.id) ? 0.2 : 1));
      return { by: p.id, name: p.name };
    },
    oppFouler = r => ({ by: null, name: pickBy(oppList, r, x => (oppTroubled(m, x.name) ? 0.25 : 1)).name });
  // a visitor with five fouls leaves the game while five are left to play (a smaller roster plays on)
  const oppFoulOut = play => {
    const f = play.foul;
    if (f?.team !== 'away' || (m.oppPf?.[f.name] || 0) < RULES.foulOut || m.oppOut?.includes(f.name)) return;
    if (oppAll.length - (m.oppOut?.length || 0) <= 5) return;
    m.oppOut = [...(m.oppOut || []), f.name];
    m.news = [...(m.news || []), { k: 'oppOut', a: f.name }];
  };
  const home = makePlay(s, 'home', shooter, helper, guest, opp, m, oppFouler, oppList);
  chargeFoul(m, home);
  oppFoulOut(home);
  // a visitor who fouled out on that play takes no part in the visitors' own possession: a teammate does
  const gone = x => !!m.oppOut?.includes(x.name);
  if (gone(g1) || gone(g2)) {
    const left = oppList.filter(x => !gone(x));
    let sh = g1,
      hp = g2;
    if (gone(sh)) sh = hp !== sh && !gone(hp) ? hp : (left[0] ?? sh);
    if (gone(hp) || hp === sh) hp = left.find(x => x !== sh) ?? hp;
    guest = { name: sh.name, id: -1, number: sh.number };
    guestHelper = { name: hp.name, id: -2, number: hp.number };
  }
  const away = makePlay(s, 'away', guest, guestHelper, defender, opp, m, kangsFouler, oppList);
  chargeFoul(m, away);
  oppFoulOut(away);
  m.home += home.points;
  m.away += away.points;
  m.box[(home.putback === 'made' ? helper : shooter).id] += home.points; // a putback is the helper's basket
  m.stats ??= {
    home: { assists: 0, blocks: 0, steals: 0, rebounds: 0 },
    away: { assists: 0, blocks: 0, steals: 0, rebounds: 0 },
  };
  for (const p of [home, away]) {
    const other = p.team === 'home' ? 'away' : 'home';
    if (p.assisted) m.stats[p.team].assists++;
    if (p.outcome === 'block') m.stats[other].blocks++;
    if (p.recovery === 'offense') m.stats[p.team].rebounds++; // the shooting team won the loose ball
    if (p.outcome === 'steal') m.stats[other].steals++;
    // a miss, a block they lost, or a putback that missed (a turnover, or a foul that stops play, has no rebound)
    else if (p.outcome !== 'turnover' && !(p.points - (p.ft?.made || 0)) && !p.foul)
      m.stats[other].rebounds++;
  }
  m.line ??= Object.fromEntries(s.players.map(p => [p.id, blankLine()]));
  const L = id => (m.line[id] ??= blankLine()),
    add = (l, k, n = 1) => (l[k] = (l[k] || 0) + n); // lines from before the rules have no pf, fta or ftm
  const sl = L(shooter.id);
  if (home.outcome === 'steal' || home.outcome === 'turnover') sl.tov++;
  else {
    // a shooting foul on a missed shot is no field-goal attempt
    if (!(home.foul?.kind === 'shooting' && home.outcome === 'miss')) {
      sl.fga++;
      if (home.three) sl.tpa++;
    }
    if (home.outcome === 'made') {
      sl.fgm++;
      if (home.three) sl.tpm++;
    }
    if (home.outcome !== 'block') sl.pts += home.points;
  }
  if (home.ft) {
    add(sl, 'fta', home.ft.att);
    add(sl, 'ftm', home.ft.made);
  }
  if (home.foul?.team === 'home') add(sl, 'pf'); // a charge
  if (home.assisted && helper) L(helper.id).ast++;
  if (home.recovery === 'offense' && helper) {
    // the putback: the helper's offensive rebound and shot
    const hl = L(helper.id);
    hl.reb++;
    hl.fga++;
    if (home.putback === 'made') {
      hl.fgm++;
      hl.pts += 2;
    }
  }
  const dl = L(defender.id);
  if (away.outcome === 'steal') dl.stl++;
  else if (away.outcome !== 'turnover') {
    if (away.outcome === 'block') dl.blk++;
    // he takes the rebound unless the visitors kept the loose ball (and scored, or he got the miss), or a foul stopped play
    if (away.recovery === 'offense' ? away.putback === 'miss' : !away.points && !away.foul) dl.reb++;
  }
  if (away.foul?.team === 'home') add(L(away.foul.by), 'pf'); // the defender, or whoever fouled on the rebound
  const lineup = [...new Map([shooter, helper, defender, ...floor].map(p => [p.id, p])).values()]
    .slice(0, 5)
    .map(p => ({ id: p.id, name: p.name, number: p.number }));
  foulOuts(
    s,
    m,
    rotation,
    floor.filter(p => cover[p.id]),
  );
  // where the clock stood when this possession ended (0:00 when it ended the period) and the period's team fouls then
  const period = m.clock.period,
    tf = ['home', 'away'].map(t => m.fouls[t][foulSlot(m.possession)]);
  const spent = runClock(m, m.possession, home.sec + away.sec);
  for (const p of floor) m.secs[p.id] = (m.secs[p.id] || 0) + spent * onFloor.get(p);
  m.shot = home.sec;
  m.possession++;
  m.boost = Math.max(0, m.boost - 1);
  const event = {
    player: shooter.name,
    id: shooter.id,
    jersey: shooter.number,
    shotChance: home.shotChance,
    impacts: home.impacts,
    points: home.points,
    away: away.points,
    three: home.three,
    home: m.home,
    visitor: m.away,
    explanation: home.commentary,
    tactic: m.tactic,
    number: m.possession,
    plays: [home, away],
    lineup,
    clock: { period, sec: period === m.clock.period ? m.clock.sec : 0 },
    tf,
  };
  m.events.push(event);
  // substitutions first (they happened at the dead ball before this possession), then its two plays on top
  m.feed.unshift(
    `VISITORS · ${away.commentary}`,
    `KANGS · ${home.commentary}`,
    ...notes.map(subLine).reverse(),
  );
  m.feed = m.feed.slice(0, 8);
  // A parallel record of what each feed line is, so it can be rebuilt in another language. Older saves have none.
  if (m.feedMeta)
    m.feedMeta = [
      { t: 'p', team: 'away', n: m.possession },
      { t: 'p', team: 'home', n: m.possession },
      ...notes.map(x => ({ t: 's', ...x })).reverse(),
      ...m.feedMeta,
    ].slice(0, 8);
  // tiring by the part of the possession each player was on the floor (the whole of it for a 32-minute player)
  floor.forEach(
    p => (p.energy = cap(p.energy - PLAN_FX.drain[m.pace === 'fast' ? 'fast' : 'steady'] * onFloor.get(p))),
  );
  const n = m.possession - RULES.regulation;
  if (n >= 0 && m.home !== m.away && n % RULES.perOvertime === 0) finish(s);
  return event;
}
function finish(s) {
  const m = s.match,
    opp = opponent(s),
    won = m.home > m.away;
  if (m.secs && m.line) setMinutes(m); // the box score's MIN as played (the live box shows none)
  const result = {
    ...opp,
    home: m.home,
    away: m.away,
    won,
    // the plan in force at the final buzzer: Game day's pick and a sideline change are never logged
    plan: { tactic: m.tactic, pace: m.pace },
    box: { ...m.box },
    line: structuredClone(m.line ?? {}),
    stats: m.stats,
    // both teams' field goals, free throws and turnovers for the whole game: only its last plays are kept
    shots: { home: sideTotals(m, 0), away: sideTotals(m, 1) },
    events: m.events.slice(-12),
    chart: chartOf(m.events), // the whole game's shot chart and margin graph (charts.js): events keeps only the last plays
    ripples: s.ripples.filter(r => r.week === s.week),
    reason: `${s.scouted ? 'Scouting prepared your defensive reads. ' : ''}Team chemistry ${Math.round(s.chemistry)}; average energy ${Math.round(mean(s.players, 'energy'))}.`,
    why: {
      chem: Math.round(s.chemistry),
      energy: Math.round(mean(s.players, 'energy')),
      scouted: !!s.scouted,
    },
    week: s.week,
  };
  const pog = playerOfGame(m.line);
  if (pog) result.pog = pog;
  s.results.push(result);
  won ? s.wins++ : s.losses++;
  updateStandings(s, opp.opponent, won);
  const bud = gameIncome(s, won, s.schedule[s.week]);
  s.tokens = Math.max(0, s.tokens + bud.net);
  s.fans = Math.max(FANS.floor, s.fans + (won ? FANS.win : FANS.loss));
  {
    const st = s.players.filter(p => p.starter);
    if (st.length === 5 && st.every(p => p.energy >= 80)) tally(s, 'full');
  }
  for (const p of s.players) {
    for (const k of NEWER_STATS) p[k] ??= 0; // players from before the foul rules start their counts
    // The game costs by the minutes played (m.secs): a rotation player who played all his minutes loses 8 energy, one who
    // sat with fouls or fouled out less; a bench player who came in rests less and minds sitting less.
    const cameIn = !(p.minutes > 0) && !!(m.subs?.[p.id] || m.bench?.includes(p.id)),
      played = (m.secs?.[p.id] ?? p.minutes * 60) / 60;
    if (p.minutes > 0 || cameIn) {
      p.points += m.box[p.id];
      const ln = m.line?.[p.id];
      if (ln) for (const k of STAT_KEYS) p[k] = (p[k] || 0) + (ln[k] || 0);
      p.games++;
    }
    if (p.minutes > 0) {
      p.energy = cap(p.energy - 8 * Math.min(1, played / p.minutes));
      p.gpa = cap(p.gpa - gameGpaCost(s), 0, 4);
      if (random(s) < (p.energy < 45 ? 0.14 : 0.025) * (s.assistant === 'recovery' ? 0.5 : 1)) {
        p.injury = 2;
        if (s.week < seasonPlan(s).cut) tally(s, 'injuries');
        log(s, `${p.name}: simulated ankle strain. Recovery or rest required.`, 'injury', { name: p.name });
      }
    } else {
      const f = cameIn ? Math.min(1, played / 32) : 0;
      p.energy = cap(p.energy + BENCH_REST - 20 * f);
      p.morale = cap(p.morale - 2 * (1 - f));
    }
    p.morale = cap(p.morale + (won ? WIN_MORALE : LOSS_MORALE));
    p.injury = Math.max(0, p.injury - 1);
    if (hasUpgrade(s, 'nutrition')) p.energy = cap(p.energy + UPG.nutrition);
    weekMarks(p);
  }

  const cap0 = s.captain == null ? null : s.players.find(p => p.id === s.captain);
  if (cap0) {
    if (eligible(cap0) && cap0.morale >= 60) s.chemistry = cap(s.chemistry + 2);
    if (!won && m.away - m.home >= 15) cap0.morale = cap(cap0.morale - 3);
  }
  s.moraleHistory = [...(s.moraleHistory || []), Math.round(mean(s.players, 'morale'))].slice(
    -MORALE_HISTORY,
  );
  log(s, `${won ? 'WIN' : 'LOSS'} ${m.home}–${m.away} vs ${opp.opponent}. ${result.reason}`, 'result', {
    won,
    home: m.home,
    away: m.away,
    opp: opp.opponent,
    ...result.why,
  });
  log(
    s,
    `Budget: +${bud.income} income, −${bud.upkeep} assistant, −${bud.travel} travel (net ${bud.net}).`,
    'budget',
    { inc: bud.income, upkeep: bud.upkeep, travel: bud.travel, net: bud.net },
  );
  closeWeek(s, result, won);
}
/* A player's end-of-week marks, a week a point: skill, form and GPA (the grade watch reads the last two GPAs). */
const WEEK_MARKS = 40;
export function weekMarks(p) {
  p.hist = [...(p.hist || []), Math.round(p.skill * 10) / 10].slice(-WEEK_MARKS);
  p.form = [...(p.form || []), Math.round((p.energy + p.morale) / 2)].slice(-WEEK_MARKS);
  p.grades = [...(p.grades || []), Math.round(p.gpa * 1000) / 1000].slice(-WEEK_MARKS);
}
/* A game the Kangs cannot start (shortRoster): a loss by FORFEIT_SCORE with its reason, no box score and no plays.
   Nobody played, so the week is a rest (the bench's energy, BENCH_REST, and an injury a week nearer its end) and costs
   no GPA; the locker room takes it as a loss, the crowd too, and there is no gate. Uses no dice. */
function forfeit(s, short) {
  const opp = opponent(s),
    blank = { fgm: 0, fga: 0, tpm: 0, tpa: 0, fta: 0, ftm: 0, tov: 0 },
    result = {
      ...opp,
      ...FORFEIT_SCORE,
      won: false,
      forfeit: { eligible: short.eligible, gpa: short.gpa, injured: short.injured, tired: short.tired },
      box: {},
      line: {},
      shots: { home: { ...blank }, away: { ...blank } },
      events: [],
      chart: chartOf([]),
      ripples: s.ripples.filter(r => r.week === s.week),
      reason: `Only ${short.eligible} of ${s.players.length} players could play; a team needs ${MIN_PLAYERS} to start.`,
      week: s.week,
    };
  s.results.push(result);
  s.losses++;
  updateStandings(s, opp.opponent, false);
  s.fans = Math.max(FANS.floor, s.fans + FANS.loss);
  for (const p of s.players) {
    p.energy = cap(p.energy + BENCH_REST + (hasUpgrade(s, 'nutrition') ? UPG.nutrition : 0));
    p.morale = cap(p.morale + LOSS_MORALE);
    p.injury = Math.max(0, p.injury - 1);
    weekMarks(p);
  }
  s.moraleHistory = [...(s.moraleHistory || []), Math.round(mean(s.players, 'morale'))].slice(
    -MORALE_HISTORY,
  );
  log(
    s,
    `FORFEIT ${FORFEIT_SCORE.home}–${FORFEIT_SCORE.away} vs ${opp.opponent}. ${result.reason}`,
    'forfeit',
    { opp: opp.opponent, n: short.eligible, need: MIN_PLAYERS, gpa: short.gpa, ...FORFEIT_SCORE },
  );
  closeWeek(s, result, false);
  return result;
}
/* The week ends on a result: the run ends on an elimination loss or a qualifying target missed, the season on its last
   game; then the next week's preparation opens. */
export function closeWeek(s, result, won) {
  const plan = seasonPlan(s);
  if ((s.week >= plan.cut && !won) || (s.week === plan.cut - 1 && s.wins < plan.need)) {
    s.finished = true;
    s.champion = false;
    log(s, 'The championship run ends this season. Review your decisions and try again.', 'runEnds');
  }
  s.week++;
  if (s.week === s.schedule.length) {
    s.finished = true;
    s.champion = won;
    log(
      s,
      won ? 'STATE CHAMPIONS. One season. Your program.' : 'Season complete.',
      won ? 'champions' : 'seasonComplete',
    );
  }
  s.actions = PREP_SLOTS;
  s.scouted = false;
  s.conversation = false;
  s.match = null;
  {
    const fresh = updateKits(s);
    if (fresh.length) result.kits = fresh;
  }
}
export function updateStandings(s, opponent, won) {
  s.standings ??= Object.fromEntries(
    ['Lake Washington', ...new Set(s.schedule.map(g => g.opponent))].map(name => [
      name,
      { name, w: 0, l: 0 },
    ]),
  );
  // the Kangs' game, then the other schools' games of the round (league.js, which can tell the rounds again)
  for (const [winner, loser] of leagueRound(Object.keys(s.standings), s.week, opponent, won)) {
    s.standings[winner].w++;
    s.standings[loser].l++;
  }
}
/* The elimination run as a bracket: the last four games, each one win-or-go-home. 'gate' says whether the qualifying games before it have been won ('qualified', possibly clinched early), are still open, or were failed. Each round is 'won', 'lost', 'next', 'upcoming', 'out' (an earlier round was lost) or 'missed' (never reached). */
export function runBracket(s) {
  const P = seasonPlan(s),
    early = s.results.slice(0, P.cut).filter(r => r.won).length,
    done = Math.min(s.results.length, P.cut);
  const gate = early >= P.need ? 'qualified' : done >= P.cut ? 'failed' : 'open';
  let alive = true;
  const rounds = s.schedule.slice(P.cut).map((g, i) => {
    const idx = P.cut + i,
      r = s.results[idx];
    let status;
    if (r) {
      status = r.won ? 'won' : 'lost';
      if (!r.won) alive = false;
    } else if (gate === 'failed') status = 'missed';
    else if (!alive) status = 'out';
    else status = idx === s.week && !s.finished && s.week >= P.cut ? 'next' : 'upcoming';
    return {
      round: i,
      opponent: g.opponent,
      date: g.date,
      time: g.time || '',
      status,
      home: r?.home,
      away: r?.away,
      forfeit: !!r?.forfeit,
    };
  });
  return { rounds, gate, wins: early, need: P.need, cut: P.cut, played: done };
}
/* ---- end-of-season report: player of the game, awards and a coach grade that shows its working ---- */
// A figure an older save's line never had counts as nothing, so such a line still ranks (never NaN).
const gameScore = l => {
  const n = k => l[k] || 0;
  return (
    n('pts') +
    1.2 * n('reb') +
    1.5 * n('ast') +
    2 * (n('stl') + n('blk')) -
    n('tov') -
    0.3 * (n('fga') - n('fgm'))
  );
};
/* The Kangs player with the best all-round line in a game: points, rebounds, assists, steals and blocks, minus turnovers and missed shots. */
export function playerOfGame(line) {
  let best = null;
  for (const [id, l] of Object.entries(line || {})) {
    if (!(l.min > 0)) continue;
    const sc = gameScore(l);
    if (!best || sc > best.sc || (sc === best.sc && +id < best.id)) best = { id: +id, sc, l };
  }
  return (
    best && {
      id: best.id,
      pts: best.l.pts,
      reb: best.l.reb,
      ast: best.l.ast,
      stl: best.l.stl,
      blk: best.l.blk,
    }
  );
}
const impact = p => {
  const g = p.games || 0;
  return g ? (p.points + 1.2 * (p.reb || 0) + 1.5 * (p.ast || 0) + 2 * ((p.stl || 0) + (p.blk || 0))) / g : 0;
};
const r1 = n => Math.round(n * 10) / 10;
/* Season awards: team MVP, best defender, most improved (needs the starting skill kept on newer saves) and the most Player of the Game awards. */
export function awards(s) {
  const out = [],
    played = s.players.filter(p => (p.games || 0) >= Math.max(1, Math.ceil(s.results.length / 3)));
  const best = (list, f) =>
    list.reduce((b, p) => (!b || f(p) > f(b) || (f(p) === f(b) && p.id < b.id) ? p : b), null);
  const mvp = best(played, impact);
  if (mvp) out.push({ key: 'mvp', id: mvp.id, value: r1(impact(mvp)) });
  const stops = p => ((p.stl || 0) + (p.blk || 0)) / p.games,
    def = best(played, stops);
  if (def && stops(def) > 0) out.push({ key: 'defense', id: def.id, value: r1(stops(def)) });
  const imp = best(
    s.players.filter(p => Number.isFinite(p.skill0)),
    p => p.skill - p.skill0,
  );
  if (imp && imp.skill - imp.skill0 > 0)
    out.push({ key: 'improved', id: imp.id, value: r1(imp.skill - imp.skill0) });
  const counts = {};
  for (const r of s.results) if (r.pog) counts[r.pog.id] = (counts[r.pog.id] || 0) + 1;
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  if (top) out.push({ key: 'pog', id: +top[0], value: top[1] });
  return out;
}
export const GRADE_POINTS = { wins: 45, postseason: 25, development: 15, academics: 10, chemistry: 5 };
const LETTERS = [
  [97, 'A+'],
  [93, 'A'],
  [90, 'A-'],
  [87, 'B+'],
  [83, 'B'],
  [80, 'B-'],
  [77, 'C+'],
  [73, 'C'],
  [70, 'C-'],
  [67, 'D+'],
  [63, 'D'],
  [60, 'D-'],
];
/* Coach grade out of 100: wins 45, postseason 25 (10 for reaching the final run plus 3 per win in it, all 25 for the title), player development 15 (average skill gain of 12 earns it all), academics 10 (average GPA from 2.0 to 3.5) and team chemistry 5. */
export function coachGrade(s) {
  const P = seasonPlan(s),
    played = s.results.length,
    winPct = played ? s.wins / played : 0;
  const finalWins = s.results.filter(r => r.week >= P.cut && r.won).length,
    post = s.champion ? 25 : s.week >= P.cut ? Math.min(24, 10 + 3 * finalWins) : 0;
  const grown = s.players.filter(p => Number.isFinite(p.skill0)),
    gain = grown.length ? mean(grown, 'skill') - mean(grown, 'skill0') : 0;
  const parts = {
    wins: Math.round(45 * winPct),
    postseason: post,
    development: Math.round(15 * cap(gain / 12, 0, 1)),
    academics: Math.round(10 * cap((mean(s.players, 'gpa') - 2) / 1.5, 0, 1)),
    chemistry: Math.round(5 * cap(s.chemistry / 100, 0, 1)),
  };
  const total = Object.values(parts).reduce((a, b) => a + b, 0);
  return { total, letter: (LETTERS.find(([min]) => total >= min) || [0, 'F'])[1], parts, gain: r1(gain) };
}
export function seasonReport(s) {
  // a forfeit is in the record, but it was not played: no score to average and never the best win or toughest loss
  const done = s.results.filter(r => !r.forfeit),
    g = done.length || 1,
    margin = r => r.home - r.away,
    line = r => ({ opponent: r.opponent, home: r.home, away: r.away, week: r.week });
  const wins = done.filter(r => r.won).sort((a, b) => margin(b) - margin(a)),
    losses = done.filter(r => !r.won).sort((a, b) => margin(a) - margin(b));
  // a forfeited week's practice still happened
  const sessions = s.results.flatMap(r => r.ripples || []).filter(x => x.k === 'train');
  return {
    record: [s.wins, s.losses],
    champion: s.champion,
    eliminated: s.finished && !s.champion && s.results.length < s.schedule.length,
    games: s.results.length,
    forfeits: s.results.length - done.length,
    ppg: r1(done.reduce((a, r) => a + r.home, 0) / g),
    oppg: r1(done.reduce((a, r) => a + r.away, 0) / g),
    grade: coachGrade(s),
    awards: awards(s),
    bestWin: wins[0] ? line(wins[0]) : null,
    toughestLoss: losses[0] ? line(losses[0]) : null,
    sessions: sessions.length,
    perfect: sessions.filter(x => x.p?.perfect).length,
  };
}
/* Optional progression fields: tally, seenAch, scoutedProspects, unlockedKits, moraleHistory, result.kits, and per-player hist, form, grades, ceil, work. Never throws. */
function progressOk(s) {
  const int = (n, a, b) => Number.isInteger(n) && n >= a && n <= b,
    obj = o => !!o && typeof o === 'object' && !Array.isArray(o),
    series = (a, lo, hi) =>
      a === undefined ||
      (Array.isArray(a) && a.length <= 40 && a.every(n => Number.isFinite(n) && n >= lo && n <= hi));
  if (
    s.tally !== undefined &&
    !(
      obj(s.tally) &&
      Object.keys(s.tally).every(
        k => ['injuries', 'perfects', 'full'].includes(k) && int(s.tally[k], 0, 1000),
      )
    )
  )
    return false;
  if (
    s.seenAch !== undefined &&
    !(
      Array.isArray(s.seenAch) &&
      s.seenAch.length <= 30 &&
      s.seenAch.every(v => typeof v === 'string' && /^[a-zA-Z0-9]{1,24}$/.test(v))
    )
  )
    return false;
  if (
    s.scoutedProspects !== undefined &&
    !(
      obj(s.scoutedProspects) &&
      Object.keys(s.scoutedProspects).length <= 30 &&
      Object.entries(s.scoutedProspects).every(([k, v]) => /^\d{1,4}$/.test(k) && v === true)
    )
  )
    return false;
  if (
    s.unlockedKits !== undefined &&
    !(
      Array.isArray(s.unlockedKits) &&
      s.unlockedKits.length <= SPECIAL_KITS.length &&
      new Set(s.unlockedKits).size === s.unlockedKits.length &&
      s.unlockedKits.every(k => SPECIAL_KITS.includes(k))
    )
  )
    return false;
  if (
    s.moraleHistory !== undefined &&
    !(
      Array.isArray(s.moraleHistory) &&
      s.moraleHistory.length <= MORALE_HISTORY &&
      s.moraleHistory.every(n => Number.isFinite(n) && n >= 0 && n <= 100)
    )
  )
    return false;
  if (
    Array.isArray(s.results) &&
    s.results.some(
      r =>
        obj(r) &&
        r.kits !== undefined &&
        !(
          Array.isArray(r.kits) &&
          r.kits.length <= SPECIAL_KITS.length &&
          r.kits.every(k => SPECIAL_KITS.includes(k))
        ),
    )
  )
    return false;
  return [...(Array.isArray(s.players) ? s.players : []), ...(Array.isArray(s.pool) ? s.pool : [])].every(
    p =>
      !obj(p) ||
      (series(p.hist, 0, 100) &&
        series(p.form, 0, 100) &&
        series(p.grades, 0, 4) &&
        (p.ceil === undefined || (Number.isFinite(p.ceil) && p.ceil >= 35 && p.ceil <= 100)) &&
        (p.work === undefined || int(p.work, 1, 5))),
  );
}
export function validSave(s) {
  // A save of another sport (football, soccer: src/sports) is never a basketball season. Basketball saves have no field.
  if (s && typeof s === 'object' && 'sport' in s && s.sport !== 'basketball') return false;
  if (s && typeof s === 'object' && (!progressOk(s) || !validGear(s) || !validSkills(s))) return false;
  const extras = x => {
    const id = v => typeof v === 'string' && /^[a-z0-9]{1,24}$/.test(v),
      obj = o => !!o && typeof o === 'object' && !Array.isArray(o),
      only = (o, keys) => obj(o) && Object.keys(o).every(k => keys.includes(k));
    // Parameters are short plain values: no markup characters, so nothing in a save can become HTML.
    const small = o =>
      obj(o) &&
      Object.keys(o).length <= 8 &&
      Object.entries(o).every(
        ([k, v]) =>
          /^[a-zA-Z0-9]{1,12}$/.test(k) &&
          (typeof v === 'boolean' ||
            (typeof v === 'number' && Number.isFinite(v)) ||
            (typeof v === 'string' && v.length <= 60 && !/[<>"&`]/.test(v))),
      );
    const mods = m =>
      m == null ||
      (small(m) &&
        Object.entries(m).every(
          ([k, v]) => Object.hasOwn(MOD_LIMITS, k) && typeof v === 'number' && Math.abs(v) <= MOD_LIMITS[k],
        ));
    return (
      Array.isArray(x.players) &&
      (x.captain == null || x.players.some(p => p.id === x.captain)) &&
      mods(x.nextMods) &&
      (x.match == null || mods(x.match.mods)) &&
      (x.pendingEvent == null ||
        (only(x.pendingEvent, ['id', 'params']) &&
          id(x.pendingEvent.id) &&
          small(x.pendingEvent.params || {}))) &&
      (x.eventLog === undefined ||
        (Array.isArray(x.eventLog) &&
          x.eventLog.length <= 60 &&
          x.eventLog.every(
            e =>
              only(e, ['week', 'id', 'choice']) &&
              Number.isInteger(e.week) &&
              e.week >= 0 &&
              e.week <= 41 &&
              id(e.id) &&
              id(e.choice),
          ))) &&
      (x.upgrades === undefined ||
        (Array.isArray(x.upgrades) &&
          x.upgrades.length <= UPGRADES.length &&
          new Set(x.upgrades).size === x.upgrades.length &&
          x.upgrades.every(k => UPGRADES.some(u => u.key === k)))) &&
      (x.seed0 === undefined || (Number.isInteger(x.seed0) && x.seed0 >= 0 && x.seed0 <= 4294967295)) &&
      (x.press == null ||
        (only(x.press, ['week', 'questions', 'done']) &&
          typeof x.press.done === 'boolean' &&
          Array.isArray(x.press.questions) &&
          x.press.questions.length <= 5 &&
          x.press.questions.every(
            q =>
              only(q, ['id', 'params', 'answer']) &&
              id(q.id) &&
              small(q.params || {}) &&
              (q.answer == null || id(q.answer)),
          ))) &&
      (x.breaksDone === undefined ||
        (Array.isArray(x.breaksDone) &&
          x.breaksDone.length <= BREAK_IDS.length &&
          x.breaksDone.every(k => BREAK_IDS.includes(k)))) &&
      (x.deferPre === undefined || typeof x.deferPre === 'boolean') &&
      (x.goals === undefined || validGoals(x.goals)) &&
      (x.pregame == null ||
        (only(x.pregame, ['week', 'questions', 'done']) &&
          Number.isInteger(x.pregame.week) &&
          x.pregame.week >= 0 &&
          x.pregame.week <= 41 &&
          typeof x.pregame.done === 'boolean' &&
          Array.isArray(x.pregame.questions) &&
          x.pregame.questions.length <= 3 &&
          x.pregame.questions.every(
            q =>
              only(q, ['id', 'params', 'answer']) &&
              id(q.id) &&
              small(q.params || {}) &&
              (q.answer == null || id(q.answer)),
          )))
    );
  };
  const num = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
  const text = (v, max = 200) => typeof v === 'string' && v.length <= max;
  // Optional structured text: a short key plus a few scalar parameters.
  const scalar = v => typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || text(v, 100);
  const meta = o =>
    o.k === undefined ||
    (typeof o.k === 'string' &&
      /^[a-zA-Z]{1,24}$/.test(o.k) &&
      (o.p === undefined ||
        (!!o.p &&
          typeof o.p === 'object' &&
          !Array.isArray(o.p) &&
          Object.keys(o.p).length <= 8 &&
          Object.entries(o.p).every(([k, v]) => /^[a-zA-Z]{1,12}$/.test(k) && scalar(v)))));
  const details = e =>
    !e.plays ||
    (Array.isArray(e.plays) &&
      e.plays.length === 2 &&
      e.plays[0].team === 'home' &&
      e.plays[1].team === 'away' &&
      e.plays.every(
        c =>
          Object.hasOwn(SHOTS, c.kind) &&
          text(c.player, 100) &&
          text(c.helper, 100) &&
          text(c.defender, 100) &&
          text(c.rebounder, 100) &&
          text(c.commentary, 500) &&
          text(c.label, 100) &&
          num(c.jersey, 0, 99) &&
          [1, -1].includes(c.lane) &&
          ['open', 'tight', 'contested'].includes(c.contest) &&
          ['made', 'miss', 'block', 'steal', 'turnover'].includes(c.outcome) &&
          (c.to === undefined || ['pass', 'travel', 'shotclock', 'offensive'].includes(c.to)) &&
          (c.foul === undefined ||
            (!!c.foul &&
              (c.foul.by === null || num(c.foul.by, 0, 200)) &&
              text(c.foul.name, 100) &&
              ['shooting', 'bonus', 'common'].includes(c.foul.kind) &&
              ['home', 'away'].includes(c.foul.team))) &&
          (c.ft === undefined ||
            (!!c.ft &&
              Number.isInteger(c.ft.att) &&
              num(c.ft.att, 1, 3) &&
              Number.isInteger(c.ft.made) &&
              num(c.ft.made, 0, c.ft.att))) &&
          (c.sec === undefined || num(c.sec, 0, RULES.shotClock)) &&
          (c.recovery === undefined || ['offense', 'defense'].includes(c.recovery)) &&
          (c.putback === undefined || ['made', 'miss'].includes(c.putback)) &&
          (c.v === undefined || (Number.isInteger(c.v) && c.v >= 1 && c.v <= 9)) &&
          num(c.points, 0, 4) && // an and-one three
          num(c.shotChance, 0, 100) &&
          (c.cm === undefined ||
            (Array.isArray(c.cm) &&
              c.cm.length <= 2 &&
              c.cm.every(n => Number.isInteger(n) && n >= 0 && n <= 9))),
      ) &&
      Array.isArray(e.lineup) &&
      e.lineup.length === 5 &&
      e.lineup.every(p => num(p.id, 0, 200) && num(p.number, 0, 99) && text(p.name, 36)));
  // where the clock stood after a possession and the period's team fouls then (none before the rules)
  const ruled = e =>
    (e.clock === undefined ||
      (!!e.clock &&
        Number.isInteger(e.clock.period) &&
        num(e.clock.period, 1, 200) &&
        num(e.clock.sec, 0, RULES.quarter))) &&
    (e.tf === undefined || (Array.isArray(e.tf) && e.tf.length === 2 && e.tf.every(n => num(n, 0, 100))));
  // the rules' match fields (all optional: a game from before them has none)
  const counts = (o, key) =>
    o === undefined ||
    (!!o &&
      typeof o === 'object' &&
      !Array.isArray(o) &&
      Object.keys(o).length <= 40 &&
      Object.entries(o).every(([k, n]) => key(k) && num(n, 0, 40)));
  const ids = a => a === undefined || (Array.isArray(a) && a.length <= 15 && a.every(n => num(n, 0, 200)));
  const subNote = f =>
    !!f &&
    Object.hasOwn(SUB_TEXT, f.k) &&
    text(f.a, 100) &&
    (f.b === undefined || text(f.b, 100)) &&
    (f.pf === undefined || num(f.pf, 0, 10));
  const rulesOk = m =>
    (m.fouls === undefined ||
      (!!m.fouls &&
        ['home', 'away'].every(
          t => Array.isArray(m.fouls[t]) && m.fouls[t].length === 4 && m.fouls[t].every(n => num(n, 0, 100)),
        ))) &&
    counts(m.pf, k => /^\d{1,3}$/.test(k)) &&
    counts(m.subs, k => /^\d{1,3}$/.test(k)) &&
    counts(m.oppPf, k => text(k, 100)) &&
    ids(m.out) &&
    ids(m.playOn) &&
    ids(m.bench) &&
    (m.sitting === undefined ||
      (!!m.sitting &&
        typeof m.sitting === 'object' &&
        Object.entries(m.sitting).every(([k, n]) => /^\d{1,3}$/.test(k) && num(n, 0, 200)))) &&
    (m.secs === undefined ||
      (!!m.secs &&
        typeof m.secs === 'object' &&
        Object.keys(m.secs).length <= 40 &&
        Object.values(m.secs).every(n => num(n, 0, 100000)))) &&
    (m.news === undefined || (Array.isArray(m.news) && m.news.length <= 12 && m.news.every(subNote))) &&
    (m.oppOut === undefined ||
      (Array.isArray(m.oppOut) && m.oppOut.length <= 40 && m.oppOut.every(x => text(x, 100)))) &&
    (m.clock === undefined ||
      (!!m.clock &&
        Number.isInteger(m.clock.period) &&
        num(m.clock.period, 1, 200) &&
        num(m.clock.sec, 0, RULES.quarter))) &&
    (m.shot === undefined || num(m.shot, 0, RULES.shotClock));
  const lineOk = l =>
    l === undefined ||
    (l &&
      typeof l === 'object' &&
      Object.values(l).every(x => x && typeof x === 'object' && Object.values(x).every(n => num(n, 0, 300))));
  // A game's team stats or shots: older saves have none; otherwise both teams, each a few bounded numbers.
  const group = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const teamsOk = o =>
    o === undefined ||
    (group(o) && ['home', 'away'].every(k => group(o[k]) && Object.values(o[k]).every(n => num(n, 0, 1000))));
  const oppOk = o =>
    o === undefined ||
    (o &&
      typeof o === 'object' &&
      Object.values(o).every(
        t =>
          t &&
          Array.isArray(t.players) &&
          t.players.length <= 40 &&
          t.players.every(x => text(x.name, 80) && num(x.number, 0, 99)),
      ));
  const player = p =>
    p &&
    Number.isInteger(p.id) &&
    num(p.number, 0, 99) &&
    text(p.name, 36) &&
    text(p.originalName, 80) &&
    text(p.position, 40) &&
    text(p.year, 40) &&
    text(p.height, 40) &&
    ['skill', 'energy', 'morale'].every(k => num(p[k], 0, 100)) &&
    num(p.gpa, 0, 4) &&
    Number.isInteger(p.injury) &&
    num(p.injury, 0, 10) &&
    (p.skill0 === undefined || num(p.skill0, 0, 100)) &&
    typeof p.starter === 'boolean' &&
    Number.isInteger(p.minutes) &&
    num(p.minutes, 0, 32) &&
    num(p.points, 0, 100000) &&
    num(p.games, 0, 40) &&
    STAT_KEYS.every(k => (NEWER_STATS.includes(k) && p[k] === undefined) || num(p[k], 0, 100000));
  return !!(
    s &&
    s.version === VERSION &&
    extras(s) &&
    typeof s.finished === 'boolean' &&
    typeof s.champion === 'boolean' &&
    text(s.coach, 32) &&
    ['rookie', 'standard', 'elite'].includes(s.difficulty) &&
    (CORE_KITS.includes(s.kit) ||
      (SPECIAL_KITS.includes(s.kit) && Array.isArray(s.unlockedKits) && s.unlockedKits.includes(s.kit))) &&
    /^#[0-9a-f]{6}$/i.test(s.trim) &&
    Number.isInteger(s.seed) &&
    Array.isArray(s.players) &&
    s.players.length >= 5 &&
    s.players.length <= 15 &&
    s.players.every(player) &&
    new Set(s.players.map(p => p.id)).size === s.players.length &&
    Array.isArray(s.pool) &&
    s.pool.length <= 6 &&
    s.pool.every(p => player(p) && num(p.cost, 0, 1000)) &&
    Array.isArray(s.schedule) &&
    s.schedule.length >= 8 &&
    s.schedule.length <= 40 &&
    s.schedule.every(
      g =>
        text(g.opponent, 100) &&
        /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(g.date) &&
        text(g.venue, 200) &&
        ((g.points === null && g.against === null) ||
          (Number.isInteger(g.points) &&
            Number.isInteger(g.against) &&
            num(g.points, 0, 300) &&
            num(g.against, 0, 300))),
    ) &&
    Number.isInteger(s.week) &&
    num(s.week, 0, s.schedule.length) &&
    ['varsity', 'jv', 'c'].includes(s.level) &&
    oppOk(s.opponents) &&
    (s.refPpg == null || num(s.refPpg, 0, 300)) &&
    num(s.tokens, 0, 100000) &&
    num(s.fans, 0, 1000000) &&
    num(s.chemistry, 0, 100) &&
    num(s.actions, 0, PREP_SLOTS) &&
    num(s.wins, 0, 40) &&
    num(s.losses, 0, 40) &&
    [null, ...staff.map(a => a.key)].includes(s.assistant) &&
    (!s.standings ||
      Object.values(s.standings).every(t => text(t.name, 100) && num(t.w, 0, 40) && num(t.l, 0, 40))) &&
    Array.isArray(s.results) &&
    s.results.length === s.week &&
    s.results.every(
      r =>
        text(r.opponent, 100) &&
        text(r.date, 20) &&
        num(r.home, 0, 300) &&
        num(r.away, 0, 300) &&
        Array.isArray(r.events) &&
        r.events.length <= 500 &&
        r.events.every(
          e =>
            details(e) &&
            ruled(e) &&
            text(e.player, 36) &&
            text(e.explanation, 500) &&
            num(e.id, 0, 200) &&
            num(e.points, 0, 4) &&
            (!e.impacts || Object.values(e.impacts).every(n => num(n, -100, 100))),
        ) &&
        Array.isArray(r.ripples) &&
        r.ripples.every(x => text(x.detail, 500) && meta(x)) &&
        (r.pog === undefined ||
          (!!r.pog &&
            Object.keys(r.pog).every(k => ['id', 'pts', 'reb', 'ast', 'stl', 'blk'].includes(k)) &&
            Number.isInteger(r.pog.id) &&
            ['pts', 'reb', 'ast', 'stl', 'blk'].every(k => num(r.pog[k], 0, 300)))) &&
        (r.forfeit === undefined ||
          (!!r.forfeit &&
            typeof r.forfeit === 'object' &&
            Object.keys(r.forfeit).every(k => ['eligible', 'gpa', 'injured', 'tired'].includes(k)) &&
            Number.isInteger(r.forfeit.eligible) &&
            num(r.forfeit.eligible, 0, MIN_PLAYERS - 1) &&
            ['gpa', 'injured', 'tired'].every(
              k => Number.isInteger(r.forfeit[k]) && num(r.forfeit[k], 0, ROSTER_MAX),
            ))) &&
        (r.plan === undefined ||
          (!!r.plan && MATCH_TACTICS.includes(r.plan.tactic) && MATCH_PACES.includes(r.plan.pace))) &&
        (r.why === undefined ||
          (!!r.why &&
            num(r.why.chem, 0, 100) &&
            num(r.why.energy, 0, 100) &&
            typeof r.why.scouted === 'boolean')) &&
        r.box &&
        typeof r.box === 'object' &&
        Object.values(r.box).every(n => num(n, 0, 300)) &&
        lineOk(r.line) &&
        validChart(r.chart) &&
        teamsOk(r.stats) &&
        teamsOk(r.shots),
    ) &&
    Array.isArray(s.log) &&
    s.log.every(l => text(l.text, 500) && num(l.week, 0, 41) && meta(l)) &&
    Array.isArray(s.ripples) &&
    s.ripples.every(r => text(r.label, 100) && text(r.detail, 500) && num(r.week, 0, 40) && meta(r)) &&
    (s.match === null ||
      (s.match &&
        num(s.match.possession, 0, 500) &&
        num(s.match.home, 0, 300) &&
        num(s.match.away, 0, 300) &&
        num(s.match.timeouts, 0, 3) &&
        num(s.match.boost, 0, 8) &&
        MATCH_TACTICS.includes(s.match.tactic) &&
        MATCH_PACES.includes(s.match.pace) &&
        Array.isArray(s.match.feed) &&
        s.match.feed.every(t => text(t, 500)) &&
        (s.match.feedMeta === undefined ||
          (Array.isArray(s.match.feedMeta) &&
            s.match.feedMeta.length <= 12 &&
            s.match.feedMeta.every(
              f =>
                !!f &&
                (f.t === 't'
                  ? ['calm', 'belief'].includes(f.m)
                  : f.t === 's'
                    ? subNote(f)
                    : f.t === 'p' &&
                      ['home', 'away'].includes(f.team) &&
                      Number.isInteger(f.n) &&
                      f.n >= 1 &&
                      f.n <= 500),
            ))) &&
        rulesOk(s.match) &&
        Array.isArray(s.match.events) &&
        s.match.events.every(
          e =>
            details(e) &&
            ruled(e) &&
            text(e.player, 36) &&
            text(e.explanation, 500) &&
            num(e.id, 0, 200) &&
            num(e.points, 0, 4) &&
            (!e.impacts || Object.values(e.impacts).every(n => num(n, -100, 100))),
        ) &&
        s.match.box &&
        Object.values(s.match.box).every(n => num(n, 0, 300)) &&
        s.players.every(p => num(s.match.box[p.id], 0, 300)) &&
        lineOk(s.match.line) &&
        teamsOk(s.match.stats)))
  );
}

/* Season export (B14): no indentation, and each finished game keeps only the 5 defining plays the result card can show (play-by-play events dominate the size). The save is not modified; the output still passes validSave. The game being played keeps all of its events: basketball's in s.match.events, another sport's in its engine's match, s.match.m.events (src/sports). */
export const EXPORT_EVENTS = 5;
export function exportJson(s) {
  const live = s.match ? [s.match.events, s.match.m?.events] : [];
  return JSON.stringify(s, (k, v) =>
    k === 'events' && Array.isArray(v) && v.length > EXPORT_EVENTS && !live.includes(v)
      ? v.slice(-EXPORT_EVENTS)
      : v,
  );
}
// ---- Scouting ratings, bios and generated stat lines (no placeholders) ----
export function hashStr(str) {
  let h = 2166136261;
  for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
const pick = (h, shift, n) => (h >>> shift) % n;
export function bio(p) {
  const listed = p.position && p.position !== 'Not listed',
    hasHeight = p.height && /\d/.test(p.height);
  const h = hashStr(p.originalName || p.name);
  const pos = listed ? p.position : ['Guard', 'Guard', 'Forward', 'Forward', 'Center'][pick(h, 3, 5)];
  const base = { Guard: 69, Forward: 73, Center: 75 }[pos] ?? 71;
  const inches = hasHeight ? null : base - 2 + pick(h, 9, 5) - (p.year === 'Freshman' ? 1 : 0);
  return {
    position: pos,
    height: hasHeight ? p.height : `${Math.floor(inches / 12)}' ${inches % 12}"`,
    assigned: !listed || !hasHeight,
  };
}
/* Another sport's player (he carries the `pos` and `attrs` his season layer gave him: src/sports) is rated by that
   sport: his overall is his saved rating, every one of basketball's five ratings reads as it, and his archetype is his
   position. The sport's own attributes are its pages' to show (src/sports/screens.js). */
const sportRatings = p => {
  const ovr = Math.round(p.skill);
  return { ovr, ins: ovr, mid: ovr, tpt: ovr, perd: ovr, insd: ovr, archetype: p.pos, attrs: [] };
};
export function ratings(p) {
  if (p.pos && p.attrs) return sportRatings(p);
  const h = hashStr((p.originalName || p.name) + '#' + p.number),
    pos = bio(p).position,
    sk = p.skill;
  const tilt = { Guard: [-3, 2, 4, 3, -6], Forward: [3, 0, -2, -1, 3], Center: [7, -3, -9, -5, 8] }[pos] || [
    0, 0, 0, 0, 0,
  ];
  const jit = i => pick(h, i * 5, 9) - 4;
  const v = tilt.map((t, i) => Math.max(35, Math.min(99, Math.round(sk + t + jit(i)))));
  const [ins, mid, tpt, perd, insd] = v;
  const ovr = Math.round(((ins + mid + tpt + perd + insd) / 5) * 0.55 + Math.max(...v) * 0.45);
  const top = ['ins', 'mid', 'tpt', 'perd', 'insd'][v.indexOf(Math.max(...v))];
  const archetype = {
    ins: pos === 'Guard' ? 'Slashing Playmaker' : 'Post Scorer',
    mid: 'Mid-Range Maestro',
    tpt: pos === 'Guard' ? 'Sharpshooter' : 'Stretch Forward',
    perd: 'Lockdown Defender',
    insd: pos === 'Center' ? 'Rim Protector' : 'Glass Cleaner',
  }[top];
  const stars = a => (a >= 82 ? 3 : a >= 72 ? 2 : 1);
  const attrs = [
    ['Inside scoring', ins],
    ['Mid-range', mid],
    ['Three-point', tpt],
    ['Perimeter D', perd],
    ['Interior D', insd],
  ]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([n, a]) => ({ name: n, stars: stars(a) }));
  return { ovr, ins, mid, tpt, perd, insd, archetype, attrs };
}
// Estimated per-game line built from the team's points per game split by role and ratings: this season's final scores when any exist, else the previous season's average (refPpg), else 55.
export function estimateLines(s) {
  // another sport has no such estimate (it is split by basketball's positions and ratings): its lines are empty until
  // games are played, never a number that was not counted
  if (otherSport(s))
    return Object.fromEntries(
      s.players.map(p => [
        p.id,
        { gp: 0, ppg: 0, rpg: 0, apg: 0, spg: 0, bpg: 0, fgp: null, tpp: null, est: true },
      ]),
    );
  const games = s.schedule || [],
    real = games.filter(g => Number.isInteger(g.points));
  const teamPpg = real.length
    ? real.reduce((a, g) => a + g.points, 0) / real.length
    : s.refPpg > 0
      ? s.refPpg
      : 55;
  const ranked = [...s.players].sort((a, b) => b.skill - a.skill || a.id - b.id),
    role = new Map(ranked.map((p, i) => [p.id, i < 5 ? 1 : i < 8 ? 0.5 : 0.3]));
  const w = s.players.map(p => {
    const r = ratings(p);
    return [p, Math.pow(Math.max(5, (r.ins + r.mid + r.tpt) / 3 - 40), 1.35) * role.get(p.id)];
  });
  const tot = w.reduce((a, [, x]) => a + x, 0) || 1;
  const out = {};
  for (const [p, x] of w) {
    const pos = bio(p).position,
      r = ratings(p),
      ro = role.get(p.id),
      h = hashStr((p.originalName || p.name) + 'line'), // the player's own, so a rename keeps the figures (as bio and ratings do)
      j = k => 0.85 + pick(h, k * 4, 31) / 100,
      q = v => Math.max(0.1, Math.round(v * 10) / 10);
    const reb = { Guard: 2.4, Forward: 4.8, Center: 6.4 }[pos] * ro * (0.6 + r.insd / 150) * j(1),
      ast = { Guard: 2.6, Forward: 1.4, Center: 0.9 }[pos] * ro * (0.6 + r.mid / 160) * j(2),
      stl = { Guard: 1.3, Forward: 0.9, Center: 0.6 }[pos] * ro * (0.6 + r.perd / 160) * j(3),
      blk = { Guard: 0.2, Forward: 0.6, Center: 1.3 }[pos] * ro * (0.6 + r.insd / 160) * j(4);
    out[p.id] = {
      gp: 0,
      ppg: q((teamPpg * x) / tot),
      rpg: q(reb),
      apg: q(ast),
      spg: q(stl),
      bpg: q(blk),
      fgp: Math.round((38 + r.ins / 10 + pick(h, 20, 8)) * 10) / 10,
      tpp: Math.round((24 + r.tpt / 9 + pick(h, 24, 8)) * 10) / 10,
      est: true,
    };
  }
  return out;
}
export function statLine(s, p) {
  return p.games ? { ...perGame(p), est: false } : estimateLines(s)[p.id];
}

/* ---- Season code: KNG-<C|J|V>-<seed in base 36>. It rebuilds the same starting roster, schedule and random stream (seed0 is the seed the season began with; s.seed moves on as games are played). ---- */
const CODE_LEVEL = { rookie: 'C', standard: 'J', elite: 'V' };
export const seasonCode = s =>
  Number.isInteger(s?.seed0) && s.seed0 >= 0 && s.seed0 <= 4294967295 && CODE_LEVEL[s.difficulty]
    ? `KNG-${CODE_LEVEL[s.difficulty]}-${s.seed0.toString(36).toUpperCase()}`
    : null;
/* Strict: exactly KNG-, one level letter, then 1 to 7 base-36 digits without leading zeros that fit in 32 bits. Case and surrounding spaces are forgiven. Returns {difficulty,seed} or null. */
export function parseSeasonCode(text) {
  const m = /^KNG-([CJV])-([0-9A-Z]{1,7})$/.exec(
    String(text ?? '')
      .trim()
      .toUpperCase(),
  );
  if (!m || (m[2].length > 1 && m[2][0] === '0')) return null;
  const seed = parseInt(m[2], 36);
  if (!(seed >= 0 && seed <= 4294967295)) return null;
  return { difficulty: Object.keys(CODE_LEVEL).find(k => CODE_LEVEL[k] === m[1]), seed };
}
/* ---- "What should I do now?": one prioritised suggestion. id picks the sentence, view or action says where the button goes. Order: season over, game in progress, unanswered inbox or press questions, fewer than five who may play (the forfeit), ineligible players in the rotation, preparation slots (practice first while all are free, scout while some are left, practice again once scouted), a lineup that is not legal, then tip-off. ---- */
/* The season's three breaks: the game stops at each to walk the coach through the Shop (tryouts, staff, skill tree, gear,
   jerseys), which is open at any time. When game 1 is the tutorial, preseason waits until that game is played. A break
   still open at tip-off ends there, so one skipped from Game day never comes back. */
export const BREAK_IDS = ['pre', 'mid', 'playoff'];
export function breakWeeks(s) {
  const cut = seasonPlan(s).cut;
  return { pre: s.deferPre ? 1 : 0, mid: Math.max(2, Math.floor(cut / 2)), playoff: cut };
}
export function breakDue(s) {
  if (s.finished || s.match) return null;
  const w = breakWeeks(s);
  return BREAK_IDS.find(id => w[id] === s.week && !s.breaksDone?.includes(id)) ?? null;
}
export function endBreak(s) {
  const id = breakDue(s);
  if (id) {
    (s.breaksDone ??= []).push(id);
    // the athletic director pays for each season goal met as the break ends (goals.js)
    const pay = goalBudget(s);
    if (pay) {
      const n = seasonGoals(s).filter(g => g.done).length;
      s.tokens += pay;
      log(s, `Athletic director: +${pay} tokens, ${n} of ${GOAL_COUNT} season goals met.`, 'goalPay', {
        n,
        total: GOAL_COUNT,
        tokens: pay,
      });
    }
  }
  return id;
}
/* The press room is pending once a game has been played and this week's questions are neither answered nor skipped.
   Skipping it, or tipping off without it, costs PRESS_SKIP_FANS fans. A forfeit was not played: no press room. */
export const PRESS_SKIP_FANS = 10;
export const pressPending = s =>
  s.results.length > 0 && !s.results.at(-1).forfeit && (!s.press || s.press.week !== s.week || !s.press.done);
/* Game day before tip-off: why tip-off cannot happen yet (blocked: 'inbox', 'short' (fewer than five may play, so the
   game would be a forfeit), 'issues' or 'lineup'), and what tipping off
   now would leave undone for good: unused prep slots (they reset after the game), the press room, an open break. */
export function tipoffSkips(s) {
  let blocked = s.pendingEvent
    ? 'inbox'
    : shortRoster(s)
      ? 'short'
      : lineupIssues(s).length
        ? 'issues'
        : null;
  if (!blocked)
    try {
      validateLineup(s);
    } catch {
      blocked = 'lineup';
    }
  const skips = [],
    pause = breakDue(s);
  if (s.actions > 0) skips.push({ id: 'slots', n: s.actions });
  if (pressPending(s)) skips.push({ id: 'press', n: PRESS_SKIP_FANS });
  if (pause) skips.push({ id: 'break', break: pause });
  return { blocked, skips };
}
export function nextStep(s) {
  if (s.finished) return { id: 'finished', view: 'season' };
  if (s.match) return { id: 'live', view: 'game' };
  if (s.pendingEvent) return { id: 'inbox', action: 'inbox-open' };
  if (pressPending(s)) return { id: 'press', action: 'press-open' };
  const pause = breakDue(s);
  if (pause) return { id: 'break', view: 'recruit', break: pause };
  // fewer than five may play: Prep while a day is left (study hall, recovery), then Game day, where the forfeit is
  const short = shortRoster(s);
  if (short)
    return s.actions > 0
      ? { id: 'short', view: 'practice', n: short.eligible }
      : { id: 'forfeit', view: 'game', n: short.eligible };
  const bad = lineupIssues(s);
  if (bad.length) return { id: 'issues', view: 'roster', n: bad.length };
  if (s.actions > 0 && (s.actions === 3 || s.scouted))
    return { id: 'practice', view: 'practice', n: s.actions };
  if (s.actions > 0 && !s.scouted) return { id: 'scout', view: 'practice', n: s.actions };
  try {
    validateLineup(s);
  } catch {
    return { id: 'lineup', view: 'roster' };
  }
  return { id: 'tipoff', view: 'game' };
}
/* What comes after the next step, in order. A game week runs prepare, play, postgame; a break sits in front of the game it falls before. */
export function roadmap(s, count = 4) {
  if (s.finished) return [];
  const id = nextStep(s).id,
    ahead = [],
    w = breakWeeks(s),
    first = ['press', 'inbox'].includes(id)
      ? 0
      : id === 'break'
        ? 1
        : ['tipoff', 'live', 'forfeit'].includes(id)
          ? 3
          : 2;
  for (let g = s.week, part = first; g < s.schedule.length && ahead.length < count; g++, part = 0) {
    const opp = s.schedule[g].opponent;
    if (part < 1)
      for (const b of BREAK_IDS) if (w[b] === g && !s.breaksDone?.includes(b)) ahead.push({ id: b });
    if (part < 2) ahead.push({ id: 'prepare', opp });
    if (part < 3) ahead.push({ id: 'play', opp });
    ahead.push({ id: 'post' });
  }
  return (ahead.length < count ? [...ahead, { id: 'end' }] : ahead).slice(0, count);
}
// What the timeout dialog shows: timeouts left, and the rotation's average energy and morale now and after each message.
export function huddlePreview(s) {
  const m = s.match,
    act = s.players.filter(p => p.minutes > 0),
    pool = act.length ? act : s.players;
  const avg = (stat, gain = 0) =>
    Math.round(
      mean(
        pool.map(p => ({ [stat]: effectiveStat(s, { ...p, [stat]: cap(p[stat] + gain) }, stat) })),
        stat,
      ),
    );
  const side = h => ({ stat: h.stat, gain: h.gain, now: avg(h.stat), after: avg(h.stat, h.gain) });
  return {
    left: m?.timeouts ?? 0,
    total: TIMEOUTS,
    boost: HUDDLE.boost,
    calm: side(HUDDLE.calm),
    belief: side(HUDDLE.belief),
  };
}
/* ---- Tip-off preview: what the coach knows before the game starts. ---- */
export function tipoffPreview(s) {
  const o = opponent(s),
    act = s.players.filter(p => p.minutes > 0),
    pool = act.length ? act : s.players,
    nm = s.nextMods || {};
  return {
    rating: o.rating,
    effective: Math.round((o.rating + (nm.oppRating || 0)) * 10) / 10,
    scouted: !!s.scouted,
    style: s.scouted ? o.style : null,
    energy: Math.round(
      mean(
        pool.map(p => ({ ...p, energy: effectiveStat(s, p, 'energy') })),
        'energy',
      ),
    ),
    morale: Math.round(
      mean(
        pool.map(p => ({ ...p, morale: effectiveStat(s, p, 'morale') })),
        'morale',
      ),
    ),
    chemistry: Math.round(s.chemistry),
    timeouts: TIMEOUTS,
    away: o.home === false,
    travel: gameIncome(s, false, o).travel,
    mods: Object.entries(nm).filter(([, v]) => v),
  };
}
/* ---- The shot model written out (mirrors makePlay above; tests check that it reproduces the chance of simulated plays). Each factor adds or subtracts percentage points to the base chance. ---- */
export const MODEL = {
  base: 0.43,
  skillW: 0.55,
  oppDefault: 74,
  energyMid: 65,
  energyW: 0.15,
  moraleMid: 65,
  moraleW: 0.1,
  chemMid: 60,
  chemW: 0.1,
  spaceW: 17,
  scout: 0.025,
  boost: 0.04,
  min: 0.16,
  max: 0.86,
  // the level's terms, set with the home court so regular-season home and away games stay in the bands
  // (tests/rules.test.js), each side
  diff: { rookie: 0.01, standard: 0.005, elite: 0.009 },
  oppDiff: { rookie: 0.011, standard: 0.026, elite: 0.031 }, // the visitors' shots
};
export function modelChance(impacts, { three = false, boost = false, difficulty = 'standard' } = {}) {
  return cap(
    MODEL.base +
      TUNING.miss +
      (three ? TUNING.threeMiss : 0) +
      Object.values(impacts).reduce((a, b) => a + b, 0) / 100 +
      (boost ? MODEL.boost : 0) +
      (MODEL.diff[difficulty] ?? 0),
    MODEL.min,
    MODEL.max,
  );
}
/* The factors with the program's current numbers (next game, the rotation that will play, next-game modifiers included). pp values are percentage points. */
export function modelSnapshot(s) {
  const o = s.finished ? null : opponent(s),
    nm = s.nextMods || {},
    act = s.players.filter(p => p.minutes > 0),
    use = act.length ? act : s.players.filter(p => p.starter),
    pool = use.length ? use : s.players;
  const buffed = pool.map(p => ({
      ...p,
      skill: effectiveStat(s, p, 'skill'),
      energy: effectiveStat(s, p, 'energy'),
      morale: effectiveStat(s, p, 'morale'),
    })),
    skill = mean(buffed, 'skill'),
    energy = cap(mean(buffed, 'energy') + (nm.energy || 0)),
    morale = cap(mean(buffed, 'morale') + (nm.morale || 0)),
    chem = cap(s.chemistry + (nm.chem || 0)),
    rating = (o ? o.rating : MODEL.oppDefault) + (nm.oppRating || 0);
  const pp = {
    skill: (skill - rating) * MODEL.skillW,
    energy: (energy - MODEL.energyMid) * MODEL.energyW,
    morale: (morale - MODEL.moraleMid) * MODEL.moraleW,
    chemistry: (chem - MODEL.chemMid) * MODEL.chemW,
    tactics: ((s.scouted ? MODEL.scout : 0) + (nm.offense || 0) * 0.01) * 100,
    repertoire: repertoirePP(s),
    court: homeCourt(s), // 0 on the road, on a neutral floor or once the season is over
  };
  if (TUNING.formCurve) pp.curve = formCurvePP(pp);
  // practice at the other end (workPP) for the same rotation, against an average player: what its defense does to a
  // visitor's two (not a Kangs shot factor, so it is not in pp)
  const work = TUNING.formCurve
    ? -formCurvePP({
        skill: (skill - TUNING.workRating) * MODEL.skillW,
        morale: pp.morale,
        chemistry: pp.chemistry,
      })
    : 0;
  const R = n => Math.round(n * 10) / 10,
    diff = R((MODEL.diff[s.difficulty] ?? 0) * 100),
    types = Object.values(SHOTS).map(x => x.base * 100);
  return {
    skill,
    energy,
    morale,
    chem,
    rating,
    pp,
    diff,
    // the level's other side: the visitors' shots, and the turnovers it moves a game (two sides, 64 possessions each)
    opp: R((MODEL.oppDiff[s.difficulty] ?? 0) * 100),
    oppCourt: visitorCourt(s), // the home team's court when the Kangs are on the road
    toEdge: Math.round((TUNING.levelTurnover[s.difficulty] ?? 0) * 2 * RULES.regulation),
    // per team: the visitors this many more turnovers a game, the Kangs this many fewer
    scoutTo: Math.round(TUNING.scoutTurnover * RULES.regulation),
    level: s.difficulty,
    before: Math.round(
      cap(
        MODEL.base + TUNING.miss + Object.values(pp).reduce((a, b) => a + b, 0) / 100 + diff / 100,
        MODEL.min,
        MODEL.max,
      ) * 100,
    ),
    shotLo: R(Math.min(...types)),
    shotHi: R(Math.max(...types)),
    defense: R(-work * TUNING.work.defense) || 0,
    knee: R((TUNING.formCurve?.knee ?? 0) * 100),
    ceil: R((TUNING.formCurve?.ceiling ?? 0) * 100),
    space: R(MODEL.spaceW / 2),
    scout: R(MODEL.scout * 100),
    boost: R(MODEL.boost * 100),
    base: R(MODEL.base * 100),
    miss: R(TUNING.miss * 100),
    threeMiss: R(TUNING.threeMiss * 100),
    min: R(MODEL.min * 100),
    max: R(MODEL.max * 100),
  };
}
