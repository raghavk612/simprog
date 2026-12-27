// Play-by-play lines are keys, never English: `soccer.pbp.<stem>.<n>` with the names and numbers as params. Each
// kind of line has several phrasings (the count is here; the words are in strings.json), and the same key is never
// used twice in a row.
import { random } from '../../engine.js';

export const PHRASES = {
  kickoff: 2,
  'goal.shot': 3,
  'goal.assist': 3,
  'goal.header': 2,
  'goal.far': 2,
  'goal.counter': 2,
  'goal.freekick': 2,
  'goal.penalty': 2,
  'save.hold': 3,
  'save.corner': 3,
  'save.head': 2, // a header saved, and (cornerHead) turned behind
  'save.cornerHead': 2,
  'save.penalty': 2,
  'miss.shot': 3,
  'miss.header': 2,
  'miss.far': 2,
  'miss.freekick': 2,
  'miss.penalty': 2,
  'block.loose': 2,
  'block.corner': 2,
  'block.head': 2,
  'block.cornerHead': 2,
  tackle: 3,
  intercept: 3,
  out: 2,
  offside: 2,
  'clear.away': 3,
  'clear.behind': 2,
  claim: 2,
  'foul.freekick': 3,
  'foul.penalty': 2,
  'foul.attacker': 2,
  'card.yellow': 2,
  'card.second': 2,
  'card.red': 2,
  sub: 2,
  'sub.back': 2, // a player back on for a team that was a man short for a caution
  'tactic.attack': 2,
  'tactic.defend': 2,
  'tactic.settle': 2,
  'period.half': 2,
  'period.full': 2, // the end of a match that is over
  'period.overtime': 2, // level after 80 minutes of a playoff: golden-goal overtime follows
  'period.overtimeBreak': 2, // between the two overtime periods
  'period.shootout': 2, // still level: kicks from the mark follow
  'period.final': 2, // the end of the kicks
  'period.abandoned': 2, // a team cut under seven: the match ends there (NFHS 3-1-1)
  'pk.goal': 3,
  'pk.save': 2,
  'pk.miss': 2,
};

export function say(m, stem, params = {}) {
  const count = PHRASES[stem];
  let n = 1 + Math.floor(random(m) * count),
    key = `soccer.pbp.${stem}.${n}`;
  if (key === m.lastKey) key = `soccer.pbp.${stem}.${(n = (n % count) + 1)}`;
  m.lastKey = key;
  return { key, params };
}
