// What soccer tells the shared coaching screens (docs/multisport/screens.md): the starting eleven on the pitch by
// formation with its bench, a player's attributes and season figures, the stat columns and the leaders, the practice
// sessions, the awards, how its league table counts, and the pages soccer does not have. Data and pure functions of
// the save: no DOM, no words (every name is a locale key; a figure with a decimal is written in the reader's number
// format). The shared pages read it through the registry (src/sports/screens.js), never from here.
import { localeTag } from '../../i18n/index.js';
import { RULES } from './rules.js';
import { TACTICS } from './tactics.js';
import { ATTRS, ROLE_WEIGHTS, rated } from './players.js';
import { SPEC, depthChart, kangsTeam, planOf } from './season.js';
import { art } from './art.js';
import { credits } from './credits.js';
import { controls, help } from './help.js';
import { pitchMarks, PITCH_VIEW } from './pitch.js';
import { GAMES } from './drills/games.js';
import { boardSquad } from './squad.js';
import { glyphHtml, linksHtml, pipsHtml } from './squadParts.js';
import { portraits } from './cardPortrait.js';
import { skillBoost } from '../skills.js';
import { SKILLS } from './skills.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const round1 = n => Math.round(n * 10) / 10;
const total = (p, key) => p.stats?.[key] || 0;
/* A figure with one decimal as the reader's language writes it ("7.4", "7,4"). */
const decimal = n =>
  Number(n).toLocaleString(localeTag(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/* ---- the player ---- */

/** An attribute as it stands now: what the player joined with, moved by what practice has added to his skill since
    (the season layer moves every attribute the same way when it builds the engine's player: season.js), and, where
    the save is handed in (`s`: a player on the roster), by the skills learned for his position (./skills.js). A player the
    shared layer has just added has no attributes until the eleven is next picked: his skill stands in. */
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

/* A player's average mark out of ten over the matches he played: 0 before his first. */
const average = p => (p.games ? round1(total(p, 'rating') / p.games) : 0);
/* A stat column: a season total (a key of the season's STAT_KEYS) or a figure worked out from them. `value` is what
   a table sorts by and a leader is ranked by; `text` what is shown when it is not simply that number (a figure with
   a decimal, once there is one to show). */
const count = key => ({ value: p => total(p, key) });
const tenths = value => ({ value, text: p => (value(p) ? decimal(value(p)) : null) });
const COLUMNS = {
  gp: { value: p => p.games || 0 },
  min: count('minutes'),
  avg: tenths(average),
  goals: count('goals'),
  assists: count('assists'),
  shots: count('shots'),
  xg: tenths(p => round1(total(p, 'xg'))),
  tackles: count('tackles'),
  interceptions: count('interceptions'),
  saves: count('saves'),
  cleanSheets: count('cleanSheets'),
  conceded: count('conceded'),
  yellow: count('yellow'),
  red: count('red'),
};
/** A column's figure for a player: { value, text } (`text` null when the number itself is shown). */
export const statOf = (p, col) => ({ value: COLUMNS[col].value(p), text: COLUMNS[col].text?.(p) ?? null });

/* The three figures on a player's card and the six on his profile, by position: what a match report would say of
   him. His average mark is always among the card's three. */
const BACK = ['tackles', 'interceptions', 'avg', 'goals', 'assists', 'min'],
  CREATOR = ['goals', 'assists', 'avg', 'shots', 'xg', 'min'];
const FIGURES = {
  GK: ['saves', 'cleanSheets', 'avg', 'conceded', 'min', 'gp'],
  CB: BACK,
  FB: BACK,
  DM: BACK,
  CM: CREATOR,
  AM: CREATOR,
  W: CREATOR,
  ST: ['goals', 'shots', 'avg', 'assists', 'xg', 'min'],
};
const CARD_FIGURES = 3;
/** A player's season figures, the ones his position is read by first: [{ key, value, text }]. */
export const figures = p => (FIGURES[p.pos] ?? ['gp']).map(key => ({ key, ...statOf(p, key) }));

/* ---- the starting eleven ---- */

const LINES = ['keeper', 'defense', 'midfield', 'attack']; // the pitch's lines, from the own goal
const UNITS = ['defense', 'midfield', 'attack']; // the lines that are rated: the keeper counts with the defense
const UNIT_OF = { keeper: 'defense' };
/**
 * Which line each of a formation's slots stands in, by the formation's own name: tactics.js lists the slots from the
 * back, so "4-2-3-1" is the keeper, four defenders, five in midfield and one up front. Returns slot index → line.
 */
export function linesOf(formation) {
  const sizes = TACTICS.formation[formation].label.split('-').map(Number),
    backs = sizes[0],
    forwards = sizes.at(-1);
  return slot =>
    slot === 0
      ? 'keeper'
      : slot <= backs
        ? 'defense'
        : slot >= RULES.onField - forwards
          ? 'attack'
          : 'midfield';
}
/**
 * The starting eleven as the save has it (s.depth: picked at kick-off, after every result and by "Pick my best
 * eleven"), in the shape every sport's chart has, with where each slot stands on the pitch:
 *
 *   formation, label  the formation's key and its name ("f442", "4-4-2")
 *   groups[i]         { id, rows: [{ pos, n, of, ids, away, x, y }] }: a line's slots. `pos` is the slot's role, `n`
 *                     of `of` which of the line's slots of that role it is, `ids` the one player in it (null where
 *                     nobody stands), `away` his own position when he fills in out of it, and `x`, `y` the slot's
 *                     place (x: 0 the own goal line, 100 the opponent's; y: 0 the left touchline, 100 the right)
 *   bench             the ids of the substitutes, the best first
 *   rest              everyone not in the eleven: the bench, then those the eleven was picked without (who cannot
 *                     play, or who joined since)
 *
 * A starter the coach has since released leaves his slot empty until the eleven is picked again. With no eleven
 * saved (fewer than seven could dress) every slot of the standing formation is empty.
 */
export function chart(s) {
  const known = new Map(s.players.map(p => [p.id, p])),
    formation = s.depth?.formation ?? planOf(s).formation,
    shape = TACTICS.formation[formation],
    lineOf = linesOf(formation),
    starters = shape.slots.map((_, i) => (known.has(s.depth?.slots[i]) ? s.depth.slots[i] : null)),
    on = new Set(starters.filter(id => id !== null)),
    bench = (s.depth?.bench ?? []).filter(id => known.has(id) && !on.has(id)),
    listed = new Set([...on, ...bench]);
  const rows = shape.slots.map(({ role, x, y }, i) => {
    const alike = shape.slots.flatMap((slot, j) =>
        slot.role === role && lineOf(j) === lineOf(i) ? [j] : [],
      ),
      starter = known.get(starters[i]);
    return {
      line: lineOf(i),
      row: {
        pos: role,
        n: alike.indexOf(i) + 1,
        of: alike.length,
        ids: [starters[i]],
        away: starter && starter.pos !== role ? (starter.pos ?? null) : null,
        x,
        y,
      },
    };
  });
  return {
    formation,
    label: shape.label,
    groups: LINES.map(id => ({ id, rows: rows.filter(r => r.line === id).map(r => r.row) })),
    bench,
    rest: [...bench, ...s.players.filter(p => !listed.has(p.id)).map(p => p.id)],
  };
}
/* Nothing about the eleven can change during a match or once the season is over. */
const chartLocked = s => !!(s.match || s.finished);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** Whether the saved eleven is the one the squad and the standing formation would give now (true while it cannot be
    picked again). */
export const chartStands = s => chartLocked(s) || same(s.depth ?? null, depthChart(s));
/** "Pick my best eleven": picks it from who may play now, in the standing formation. False when it already stands. */
export function setBestChart(s) {
  if (s.match) throw Error('Finish the current game first.');
  if (s.finished) throw Error('This season is complete. Start a new season to play again.');
  if (chartStands(s)) return false;
  SPEC.refresh(s);
  return true;
}
/** The eleven's rating as the engine reads it, and each line's own (the keeper with the defense):
    { team, units: [{ id, value }] }, numbers to one decimal, null where fewer than seven may play. */
export function chartRating(s) {
  const { rating, players } = kangsTeam(s),
    eleven = depthChart(s);
  if (!eleven) return { team: null, units: UNITS.map(id => ({ id, value: null })) };
  const byId = new Map(players.map(p => [p.id, p])),
    shape = TACTICS.formation[eleven.formation].slots,
    lineOf = linesOf(eleven.formation),
    unit = id => {
      const marks = eleven.slots.flatMap((pid, slot) =>
        pid !== null && (UNIT_OF[lineOf(slot)] ?? lineOf(slot)) === id
          ? [rated(byId.get(pid), shape[slot].role)]
          : [],
      );
      return marks.length ? round1(marks.reduce((sum, mark) => sum + mark, 0) / marks.length) : null;
    };
  return { team: rating, units: UNITS.map(id => ({ id, value: unit(id) })) };
}

/* ---- the season's leaders and awards ---- */

/* One card each on the Standings page, in this order. */
const LEADERS = ['goals', 'assists', 'avg', 'tackles', 'saves', 'cleanSheets'];
/* A share of the team's matches a player needs for a figure that is an average, or for the season's best player:
   one good afternoon is not a season. */
const REGULAR = 1 / 3;
const regulars = s => {
  const need = Math.max(1, Math.ceil(s.results.length * REGULAR));
  return s.players.filter(p => (p.games || 0) >= need);
};
/* The best of `list` by `worth`: the higher figure, then the lower id, so it is the same every time. */
const best = (list, worth) =>
  list.reduce(
    (top, p) => (!top || worth(p) > worth(top) || (worth(p) === worth(top) && p.id < top.id) ? p : top),
    null,
  );
/** The squad's leader in each of LEADERS: [{ stat, id, value, text }], `id` null while nobody has any. An average
    (the rating) is led by a regular. */
export function leaders(s) {
  return LEADERS.map(stat => {
    const pool = stat === 'avg' ? regulars(s) : s.players,
      top = best(pool, p => statOf(p, stat).value),
      figure = top ? statOf(top, stat) : null;
    return figure?.value > 0
      ? { stat, id: top.id, value: figure.value, text: figure.text }
      : { stat, id: null, value: 0, text: null };
  });
}
/**
 * The season's awards, as basketball's report card lists its own (engine.js awards): the player of the season (the
 * best average mark among the regulars), the Golden Boot (the most goals, then assists), the Golden Glove (the most
 * clean sheets), the most improved and the most players of the match. [{ key, id, value }].
 */
export function awards(s) {
  const out = [],
    give = (key, p, value) => {
      if (p && value > 0) out.push({ key, id: p.id, value });
    };
  const mvp = best(regulars(s), average);
  give('mvp', mvp, mvp ? average(mvp) : 0);
  const boot = best(s.players, p => total(p, 'goals') + total(p, 'assists') / 1000);
  give('boot', boot, boot ? total(boot, 'goals') : 0);
  const glove = best(s.players, p => total(p, 'cleanSheets'));
  give('glove', glove, glove ? total(glove, 'cleanSheets') : 0);
  const grown = best(
    s.players.filter(p => Number.isFinite(p.skill0)),
    p => p.skill - p.skill0,
  );
  give('improved', grown, grown ? round1(grown.skill - grown.skill0) : 0);
  const counts = {};
  for (const r of s.results) if (r.pog) counts[r.pog.id] = (counts[r.pog.id] || 0) + 1;
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  if (top) out.push({ key: 'pog', id: +top[0], value: top[1] });
  return out;
}

/* ---- what the registry carries ---- */

/* Full stats: after his games, minutes and average mark, the columns by the part of the match they count. */
const TABLE = [
  { id: 'attack', columns: ['goals', 'assists', 'shots', 'xg'] },
  { id: 'defense', columns: ['tackles', 'interceptions'] },
  { id: 'keeper', columns: ['saves', 'cleanSheets', 'conceded'] },
  { id: 'cards', columns: ['yellow', 'red'] },
];
/* The practice sessions soccer has: the shared ones (engine.js plans, the clinic and film study) without
   basketball's 1v1. Each keeps its effects and none is one of basketball's drills (`drills: false`): three are
   earned in a playable drill of soccer's own (`game`: ./drills/games.js, mounted by soccer's chunk) or run as planned,
   and the others run as they are planned. The two skill sessions are named in soccer's words (`named`). */
const SESSIONS = ['shooting', 'defense', 'recovery', 'study', 'bond', 'fundraise', 'film'];

/* The kicks from the mark in words, the Kangs' first, as every page writes a score. */
const saidKicks = ({ us, them }) => ['soccer.ui.res.kicks', { home: us, away: them }];

export const screens = {
  names: 'soccer', // the locale block: <names>.pos.<position>, .attr.<attribute>, .stat.<column>, .group.<line>...
  roster: {
    view: 'pitch', // the Roster draws the eleven on a pitch (ui/views/pitchBoard.js), not a table a group
    starters: RULES.onField,
    strings: 1,
    groups: LINES,
    chart,
    stands: chartStands,
    setBest: setBestChart,
    rating: chartRating,
    adopt: SPEC.adopt,
    /* The board's squad picture (squad.js): the formations to choose from, the links between neighbours, each
       starter's marks and the team's chemistry, drawn with `parts`; and a card's portrait (cardPortrait.js: the
       designed player once he is drawn, till then the face the screen draws, `fallback`). */
    squad: boardSquad,
    parts: { glyph: glyphHtml, links: linksHtml, pips: pipsHtml },
    portrait: (s, p, px, fallback) => portraits.html('soccer', p, px, fallback, s.kit ?? ''),
  },
  /* The pitch's markings as the match pages draw them (./pitch.js), for the Roster's board: `view` its viewBox,
     `marks(options)` the SVG elements. */
  pitch: { view: PITCH_VIEW, marks: pitchMarks },
  /* `cardNames`: a player card's plate names his position in short words (<names>.posCard.<position>): "Central
     midfielder" and its like do not fit the small card */
  player: { attrs: ATTRS, attr: attrNow, keyAttrs, figures, cardFigures: CARD_FIGURES, cardNames: true },
  /* `lower`: the columns where less is better (goals let in, cards), never bold in Full stats for being the most */
  stats: {
    first: ['gp', 'min', 'avg'],
    groups: TABLE,
    lower: ['conceded', 'yellow', 'red'],
    stat: statOf,
    leaders,
  },
  practice: {
    sessions: SESSIONS,
    drills: false,
    named: ['shooting', 'defense'],
    game: Object.keys(GAMES), // the sessions earned in a playable drill of soccer's own (./drills)
    film: 'soccer.prep.filmDesc', // soccer has no styles to learn: film takes its level's points off the opponent
    next: 'soccer.prep.next', // the run's button between two sessions, which are no drills
  },
  /* The log's lines soccer says its own way, by the entry's kind (src/narrative.js logText). */
  log: { scout: 'soccer.log.scout' },
  awards,
  /* The panels' and Prep's pictures: soccer's own, and the shared drawings that fit it (./art.js). */
  art,
  /* Real Kangs data has soccer's schedules and scores, and no real player's name (scripts/refresh-sport-data.py). */
  realData: {
    intro: 'soccer.data.intro',
    noRoster: 'soccer.data.noRoster',
    footer: 'soccer.data.footer', // under Settings and on the saved report card
  },
  /* The inbox's words soccer says its own way (<names>.ev.<event>.<part>): the shared ones run a basketball play. */
  events: ['shots.title', 'shots.text', 'shots.o.plays'],
  /* The pieces of gear soccer has its own names (<names>.gear.<piece>) and pictures (art.own.gear) for: the shared ones
     are basketball's shoes and a shooter's sleeve. What each gives is the shared piece's. */
  gear: ['courtshoes', 'speedshoes', 'shootingsleeve'],
  /* The Skill tree's tree (./skills.js): position skills, each a few points of one attribute (src/sportSkillsView.js
     draws it on the shared page). */
  skills: { tree: SKILLS },
  /* Pages basketball has and soccer does not, each with the reason it gives (<names>.hidden.<reason>). */
  hidden: { locker: 'noJerseys' },
  lessons: false,
  /* Help in soccer's words (./help.js) in place of the handbook's basketball topics, and the keys Settings lists. */
  help,
  keys: controls,
  /* The lines soccer adds to Credits & sources (./credits.js): its schedule, its rules and its methods. */
  credits,
  /* The league table counts points, three for a win and one for a draw, and so a record reads W–D–L (the table's
     and the record's words are <names>.table.<word>). */
  table: { points: { win: 3, draw: 1 } },
  /* A past match's dialog (the Journal's): the two teams' lines head to head, read from a result's `stats`; how a
     level playoff went on, under the score; the key moments, each with its minute and never without a goal, a
     sending-off (the only cards among them) or the whistle that ended it early. `kicks` is the mark beside the score
     wherever a match is one line (a tile, the trail, the rail). */
  result: {
    always: ['goal', 'card', 'period'], // (the one whistle among them ends a match abandoned for a side under seven)
    never: ['pk'],
    minute: 'soccer.ui.minute',
    after: r => (r.shootout ? saidKicks(r.shootout) : r.overtime ? ['soccer.ui.res.overtime'] : null),
    kicks: ({ us, them }) => ({
      short: ['soccer.result.kicks', { us, them }],
      said: saidKicks({ us, them }),
    }),
    rows: [
      { key: 'possession', of: line => line.possession },
      { key: 'shots', of: line => line.shots },
      { key: 'onTarget', of: line => line.onTarget },
      { key: 'xg', of: line => round1(line.xg), text: decimal },
      { key: 'corners', of: line => line.corners },
      { key: 'fouls', lower: true, of: line => line.fouls },
    ],
  },
  /* Basketball's trophy soccer cannot earn: there is no five to start at full energy. (A perfect drill it can: one of
     its own, ./drills.) */
  noTrophies: ['fullStrength'],
};
