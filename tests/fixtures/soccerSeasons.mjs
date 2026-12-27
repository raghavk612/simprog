// What the soccer season tests share: seeded seasons on the test schedule, a coach who practises sensibly, and matches
// that end the way a test is about, so that no test has to search season after season for one.
import fs from 'node:fs';
import * as E from '../../src/engine.js';
import * as SC from '../../src/sports/soccer/engine.js';
import * as K from '../../src/sports/soccer/season.js';

export const data = JSON.parse(fs.readFileSync(new URL('./soccer.json', import.meta.url), 'utf8'));
export const DIFFICULTIES = ['rookie', 'standard', 'elite'];
export const season = (difficulty = 'standard', seed = 7) =>
  K.createGame(data, 'Soccer test', difficulty, seed);
export const roundTrip = s => JSON.parse(JSON.stringify(s));

/** A coach who practises sensibly (as tests/footballSeason.test.js): recover when tired, study when grades slip,
    otherwise build chemistry and then skill. */
export function prepare(s) {
  if (E.mean(s.players, 'energy') < 70 && s.actions > 0) E.train(s, 'recovery');
  if (E.mean(s.players, 'gpa') < 2.7 && s.actions > 0) E.train(s, 'study');
  while (s.actions > 0) E.train(s, s.chemistry < 85 ? 'bond' : 'shooting');
}

/** Plays the match just kicked off (`s.match`) until `stop(m)`, or to its end, with other luck again and again until it
    is what a test is about: `want(m, us)`, `us` being the Kangs' side. A win, a draw or a shootout is a few tries away. */
export function playUntil(s, want, stop = () => false) {
  const kickoff = JSON.stringify(s.match.m);
  for (let luck = 0; luck < 1000; luck++) {
    const m = luck ? JSON.parse(kickoff) : s.match.m;
    m.seed = (m.seed ^ Math.imul(luck, 0x9e3779b1)) >>> 0;
    SC.simTo(m, stop);
    if (!want(m, s.match.kangs)) continue;
    s.match.m = m;
    return m;
  }
  throw Error('no such match in 1,000');
}
/** The Kangs win (a `want` for playUntil and playGame). */
export const theyWin = (m, us) => SC.result(m).winner === us;
/** Plays the week's match to its end and settles it. With `want`, it ends so. */
export function playGame(s, want = () => true) {
  K.match.start(s);
  if (!s.match) return null;
  playUntil(s, want);
  return K.match.finish(s);
}
const ready = new Map();
/** A season of `difficulty` with its league won and its first playoff match to play (the caller's own copy). */
export function atThePlayoffs(difficulty) {
  if (!ready.has(difficulty)) {
    const s = season(difficulty, 1),
      { cut } = E.seasonPlan(s);
    while (s.week < cut) {
      prepare(s);
      playGame(s, theyWin);
    }
    prepare(s);
    ready.set(difficulty, JSON.stringify(s));
  }
  return JSON.parse(ready.get(difficulty));
}
