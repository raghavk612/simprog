// What football tells the shared coaching screens (docs/multisport/screens.md): the depth chart by position group, a
// player's attributes and season figures, the stat columns and the leaders, the practice sessions, the awards, and
// its skill tree, and the pages football does not have. Data and pure functions of the save: no DOM, no words (every name is a locale
// key). The shared pages read it through the registry (src/sports/screens.js), never from here.
import { RULES } from './rules.js';
import { ATTRS, ROLE_WEIGHTS, OFFENSE, DEFENSE, rated } from './players.js';
import { SPEC, depthChart, kangsTeam } from './season.js';
import { art } from './art.js';
import { COUNTED } from './text.js';
import { help } from './help.js';
import { GAMES } from './drills/games.js';
import { skillBoost } from '../skills.js';
import { SKILLS } from './skills.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
/** The coach's shortcuts football reads: Game day's four (ui/shortcuts.js), and the app's sound, Settings and Help
 *  (keyboard.js). Settings lists only these in a football season (`keys` below). Here, not with the page's keys, so
 *  the season layer stays without the page (src/sports/register.js; tests/sportChunks.test.js). */
export const KEY_ACTIONS = Object.freeze([
  'playPause',
  'nextPlay',
  'timeout',
  'speed',
  'sound',
  'settings',
  'rules',
]);
const round1 = n => Math.round(n * 10) / 10;
const total = (p, key) => p.stats?.[key] || 0;

/* ---- the player ---- */

/** An attribute as it stands now: what the player joined with, moved by what practice has added to his skill since
    (the season layer moves every attribute the same way when it builds the engine's player: season.js), and, where
    the save is handed in (`s`: a player on the roster), by the skills learned for his position (./skills.js). A player the
    shared layer has just added has no attributes until the chart is next drawn: his skill stands in. */
export function attrNow(p, key, s = null) {
  const gain = p.skill - (p.skill0 ?? p.skill),
    learned = s ? skillBoost(SKILLS, s, p.pos, key) : 0;
  return clamp(Math.round((p.attrs?.[key] ?? p.skill) + gain + learned), 1, 99);
}
/** The attributes a player's position is played with, the heaviest first (players.js ROLE_WEIGHTS). */
export const keyAttrs = p =>
  Object.entries(ROLE_WEIGHTS[p.pos] ?? {})
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => key);

/* A stat column: a season total (`key` of STAT_KEYS), or a figure worked out from two (`made`/`tries`, shown "5/7";
   `per`, an average to one decimal). `value` is what a table sorts by and a leader is ranked by; `text` what is shown
   when it is not simply that number. */
const made = (hit, tries) => ({
  value: p => total(p, hit),
  text: p => (total(p, tries) ? `${total(p, hit)}/${total(p, tries)}` : null),
});
const COLUMNS = {
  gp: { value: p => p.games || 0 },
  pts: { value: p => p.points || 0 },
  cmp: made('cmp', 'att'),
  passYds: { value: p => total(p, 'passYds') },
  passTd: { value: p => total(p, 'passTd') },
  int: { value: p => total(p, 'int') },
  rushAtt: { value: p => total(p, 'rushAtt') },
  rushYds: { value: p => total(p, 'rushYds') },
  rushTd: { value: p => total(p, 'rushTd') },
  rec: { value: p => total(p, 'rec') },
  recYds: { value: p => total(p, 'recYds') },
  recTd: { value: p => total(p, 'recTd') },
  tackles: { value: p => total(p, 'tackles') },
  sacks: { value: p => total(p, 'sacks') },
  defInt: { value: p => total(p, 'defInt') },
  fumRec: { value: p => total(p, 'fumRec') },
  fg: made('fgm', 'fga'),
  pat: made('patm', 'pata'),
  punts: { value: p => total(p, 'punts') },
  puntAvg: { value: p => (total(p, 'punts') ? round1(total(p, 'puntYds') / total(p, 'punts')) : 0) },
};
/** A column's figure for a player: { value, text } (`text` null when the number itself is shown). */
export const statOf = (p, col) => ({ value: COLUMNS[col].value(p), text: COLUMNS[col].text?.(p) ?? null });

/* The three figures on a player's card and the six on his profile, by position: what a box score would list for him.
   A lineman has no line of his own, so his card counts his games. */
const BACK = ['rushYds', 'rushTd', 'rec', 'rushAtt', 'recYds', 'pts'],
  CATCH = ['rec', 'recYds', 'recTd', 'rushYds', 'pts', 'gp'],
  FRONT = ['tackles', 'sacks', 'fumRec', 'defInt', 'pts', 'gp'],
  COVER = ['tackles', 'defInt', 'fumRec', 'sacks', 'pts', 'gp'];
const FIGURES = {
  QB: ['passYds', 'passTd', 'int', 'cmp', 'rushYds', 'rushTd'],
  RB: BACK,
  WR: CATCH,
  TE: CATCH,
  OL: ['gp'],
  DL: FRONT,
  LB: FRONT,
  CB: COVER,
  S: COVER,
  K: ['fg', 'pat', 'pts', 'gp'],
  P: ['punts', 'puntAvg', 'gp'],
};
const CARD_FIGURES = 3;
/** A player's season figures, the ones his position is read by first: [{ key, value, text }]. */
export const figures = p => (FIGURES[p.pos] ?? ['gp']).map(key => ({ key, ...statOf(p, key) }));

/* ---- the depth chart ---- */

const STRINGS = 3; // first, second and third string
const RETURNER = 'KR'; // the kick returner's slot: a role, not a position (the best back who is not the quarterback)
const GROUPS = [
  { id: 'offense', slots: OFFENSE },
  { id: 'defense', slots: DEFENSE },
  { id: 'special', slots: ['K', 'P', RETURNER] },
];
const firstString = depth => ({
  offense: depth?.off ?? [],
  defense: depth?.def ?? [],
  special: depth ? [depth.k, depth.p, depth.kr] : [],
});
const byRating = (a, b) => b.skill - a.skill || a.id - b.id;

/**
 * The depth chart as the save has it (s.depth: drawn at kickoff, after every result and by "Set my best depth
 * chart"), by group and slot:
 *
 *   groups[i]  { id, rows: [{ pos, n, of, ids, away }] }: a slot's position, which of that position's slots it is
 *              (1 of 3 wide receivers), the player ids by string (null where nobody stands), and `away`, the starter's
 *              own position when he fills in out of it
 *   rest       the ids of everyone on the roster the chart has no place for
 *
 * A slot's second and third string are the roster's other players of its position, the best first, dealt across the
 * position's slots. A starter the coach has since released leaves his slot empty until the chart is set again.
 */
export function chart(s) {
  const known = new Map(s.players.map(p => [p.id, p])),
    first = firstString(s.depth),
    placed = new Set();
  const groups = GROUPS.map(({ id, slots }) => {
    const starters = slots.map((_, i) => (known.has(first[id][i]) ? first[id][i] : null)),
      taken = new Set(starters.filter(x => x !== null)),
      reserves = pos =>
        s.players
          .filter(p => p.pos === pos && !taken.has(p.id))
          .sort(byRating)
          .map(p => p.id);
    const rows = slots.map((pos, i) => {
      const same = slots.map((x, j) => (x === pos ? j : -1)).filter(j => j >= 0),
        nth = same.indexOf(i),
        pool = pos === RETURNER ? [] : reserves(pos),
        ids = [
          starters[i],
          ...Array.from({ length: STRINGS - 1 }, (_, k) => pool[nth + k * same.length] ?? null),
        ],
        starter = known.get(starters[i]);
      for (const x of ids) if (x !== null) placed.add(x);
      return {
        pos,
        n: nth + 1,
        of: same.length,
        ids,
        away: starter && pos !== RETURNER && starter.pos !== pos ? (starter.pos ?? null) : null,
      };
    });
    return { id, rows };
  });
  return { groups, rest: s.players.filter(p => !placed.has(p.id)).map(p => p.id) };
}
/* Nothing on the chart can change during a game or once the season is over. */
const chartLocked = s => !!(s.match || s.finished);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Whether the saved chart is the one the roster would be given now (true while it cannot be set again). */
export const chartStands = s => chartLocked(s) || same(s.depth ?? null, depthChart(s));
/** "Set my best depth chart": draws the chart from who may play now. False when it already stands. */
export function setBestChart(s) {
  if (s.match) throw Error('Finish the current game first.');
  if (s.finished) throw Error('This season is complete. Start a new season to play again.');
  if (chartStands(s)) return false;
  SPEC.refresh(s);
  return true;
}
/** The team's rating as the engine reads it, and each eleven's own: { team, units: [{ id, value }] }, numbers to one
    decimal, null where fewer than eleven may play. */
export function chartRating(s) {
  const { rating, players } = kangsTeam(s),
    byId = new Map(players.map(p => [p.id, p])),
    first = firstString(depthChart(s)),
    unit = (id, roles) => {
      const eleven = first[id].map(x => byId.get(x));
      if (eleven.length < RULES.onField || eleven.some(p => !p)) return null;
      return round1(eleven.reduce((sum, p, slot) => sum + rated(p, roles[slot]), 0) / eleven.length);
    };
  return {
    team: rating,
    units: [
      { id: 'offense', value: unit('offense', OFFENSE) },
      { id: 'defense', value: unit('defense', DEFENSE) },
    ],
  };
}

/* ---- the season's leaders and awards ---- */

/* One card each on the Standings page, in this order. */
const LEADERS = ['passYds', 'rushYds', 'recYds', 'tackles', 'sacks', 'defInt'];
/** The roster's leader in each of LEADERS: [{ stat, id, value }], `id` null while nobody has any. */
export function leaders(s) {
  return LEADERS.map(stat => {
    const best = s.players.reduce((top, p) => {
      const value = statOf(p, stat).value;
      return value > 0 && (!top || value > top.value || (value === top.value && p.id < top.id))
        ? { id: p.id, value }
        : top;
    }, null);
    return { stat, id: best?.id ?? null, value: best?.value ?? 0 };
  });
}
/* A season's worth, for the team's most valuable player: yards, scores and the plays a defender makes, a game. */
const worth = p =>
  (total(p, 'passYds') / 25 +
    (total(p, 'rushYds') + total(p, 'recYds')) / 10 +
    4 * total(p, 'passTd') +
    (p.points || 0) +
    total(p, 'tackles') +
    2 * total(p, 'sacks') +
    4 * (total(p, 'defInt') + total(p, 'fumRec')) -
    2 * (total(p, 'int') + total(p, 'fumbles'))) /
  Math.max(1, p.games || 0);
const stops = p =>
  total(p, 'tackles') + 2 * total(p, 'sacks') + 3 * (total(p, 'defInt') + total(p, 'fumRec'));
/**
 * The season's awards, as basketball's report card lists its own (engine.js awards): the most valuable player, the
 * defensive player, the most improved and the most players of the game. [{ key, id, value }]; a player needs a third
 * of the games for the first two.
 */
export function awards(s) {
  const out = [],
    need = Math.max(1, Math.ceil(s.results.length / 3)),
    played = s.players.filter(p => (p.games || 0) >= need),
    best = (list, f) =>
      list.reduce((b, p) => (!b || f(p) > f(b) || (f(p) === f(b) && p.id < b.id) ? p : b), null);
  const mvp = best(played, worth);
  if (mvp && worth(mvp) > 0) out.push({ key: 'mvp', id: mvp.id, value: round1(worth(mvp)) });
  const def = best(played, stops);
  if (def && stops(def) > 0) out.push({ key: 'defense', id: def.id, value: total(def, 'tackles') });
  const grown = best(
    s.players.filter(p => Number.isFinite(p.skill0)),
    p => p.skill - p.skill0,
  );
  if (grown && grown.skill - grown.skill0 > 0)
    out.push({ key: 'improved', id: grown.id, value: round1(grown.skill - grown.skill0) });
  const counts = {};
  for (const r of s.results) if (r.pog) counts[r.pog.id] = (counts[r.pog.id] || 0) + 1;
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  if (top) out.push({ key: 'pog', id: +top[0], value: top[1] });
  return out;
}

/* ---- what the registry carries ---- */

/* Full stats: the columns by the part of the game they count. */
const TABLE = [
  { id: 'passing', columns: ['cmp', 'passYds', 'passTd', 'int'] },
  { id: 'rushing', columns: ['rushAtt', 'rushYds', 'rushTd'] },
  { id: 'receiving', columns: ['rec', 'recYds', 'recTd'] },
  { id: 'defense', columns: ['tackles', 'sacks', 'defInt'] },
  { id: 'kicking', columns: ['fg', 'pat'] },
];
/* The practice sessions football has: the shared ones (engine.js plans, the clinic and film study) without
   basketball's 1v1. Each keeps its effects and none is one of basketball's drills (`drills: false`): three are
   earned in a playable drill of football's own (`game`: ./drills/games.js, mounted by football's chunk) or run as
   planned, and the others run as they are planned. The two skill sessions are named in football's words (`named`). */
const SESSIONS = ['shooting', 'defense', 'recovery', 'study', 'bond', 'fundraise', 'film'];

export const screens = {
  names: 'football', // the locale block: <names>.pos.<position>, .attr.<attribute>, .stat.<column>, .group.<group>...
  roster: {
    starters: RULES.onField,
    strings: STRINGS,
    groups: GROUPS.map(g => g.id),
    chart,
    stands: chartStands,
    setBest: setBestChart,
    rating: chartRating,
    adopt: SPEC.adopt,
  },
  player: { attrs: ATTRS, attr: attrNow, keyAttrs, figures, cardFigures: CARD_FIGURES },
  /* `lower`: the columns where less is better (interceptions thrown), never bold in Full stats for being the most */
  stats: { first: ['gp', 'pts'], groups: TABLE, lower: ['int'], stat: statOf, leaders },
  practice: { sessions: SESSIONS, drills: false, named: ['shooting', 'defense'], game: Object.keys(GAMES) },
  awards,
  /* The panels' and Prep's pictures: football's own, and the shared drawings that fit it (./art.js). */
  art,
  /* The Skill tree's tree (./skills.js): position skills, each a few points of one attribute (src/sportSkillsView.js
     draws it on the shared page). */
  skills: { tree: SKILLS },
  /* Pages basketball has and football does not, each with the reason it gives (<names>.hidden.<reason>). */
  hidden: { locker: 'noJerseys' },
  lessons: false,
  /* Help in football's words (./help.js) in place of the handbook's basketball topics: its rotation, its court rules and
     its gym's keys are not football's. */
  help,
  /* The shortcuts football's pages read (Game day's, and the app's sound, Settings and Help): Settings lists only
     these. */
  keys: KEY_ACTIONS,
  /* A past game's dialog (the Journal's): the two teams' lines head to head, read from a result's `stats`. Total
     yards are net of sacks, as the results dialog counts them (ui/summary.js teamRow). */
  result: {
    counted: COUNTED, // a key moment's words change with its yards: "from 1 yard", "from 2 yards"
    rows: [
      { key: 'totalYards', of: line => (line.rushYds || 0) + (line.passYds || 0) - (line.sackYds || 0) },
      { key: 'firstDowns', of: line => line.firstDowns },
      { key: 'rushing', of: line => line.rushYds },
      { key: 'passing', of: line => line.passYds },
      { key: 'turnovers', lower: true, of: line => line.turnovers },
    ],
  },
  /* Basketball's trophy football cannot earn: there is no five to start at full energy. (A perfect drill it can: one
     of its own, ./drills.) */
  noTrophies: ['fullStrength'],
};
