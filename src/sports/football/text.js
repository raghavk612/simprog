// Play-by-play lines are keys, never English: `football.pbp.<stem>.<n>` with the numbers and names as params.
// Each kind of line has several phrasings (the count is here; the words are in strings.json), and the same key is
// never used twice in a row.
import { random } from '../../engine.js';

export const PHRASES = {
  'run.inside': 3,
  'run.outside': 3,
  'run.none': 2,
  'run.loss': 2,
  'pass.short': 3,
  'pass.deep': 3,
  'pass.screen': 2,
  'pass.none': 2,
  'pass.loss': 2,
  'incomplete.miss': 3,
  'incomplete.defended': 2,
  sack: 3,
  int: 3,
  'int.td': 2,
  fumble: 2,
  'punt.away': 2,
  'punt.return': 2,
  'punt.downed': 2, // angled out or downed inside the 10: no return
  'punt.touchback': 2,
  'punt.td': 2,
  'kickoff.return': 3,
  'kickoff.touchback': 2,
  'kickoff.onside': 2,
  'kickoff.recovered': 2,
  'kickoff.td': 2,
  'fg.good': 3,
  'fg.miss': 3,
  'pat.good': 2,
  'pat.miss': 2,
  'two.good': 2,
  'two.fail': 2,
  'td.run': 3,
  'td.pass': 3,
  safety: 2,
  kneel: 2,
  timeout: 2,
  'period.quarter': 2,
  'period.half': 2,
  'period.final': 2,
  'period.overtime': 2, // the first overtime, after regulation
  'period.overtimeAgain': 2, // the second and later
};

/** The number a line's words change with, where they do ("from 1 yard", "from 2 yards"): such a line is a block of
    its language's plural forms in strings.json, and its yards pick one when it is shown (src/i18n lineText). */
export const COUNTED = 'yards';

export function say(m, stem, params = {}) {
  const count = PHRASES[stem];
  let n = 1 + Math.floor(random(m) * count),
    key = `football.pbp.${stem}.${n}`;
  if (key === m.lastKey) key = `football.pbp.${stem}.${(n = (n % count) + 1)}`;
  m.lastKey = key;
  return { key, params };
}
