// The saves the browser checks open (scripts/ui-check.mjs, scripts/screens-e2e.mjs), built from the engine so they
// follow the season file as it changes. Every one is a season the game accepts (tests/fixtures.test.js). Each call
// builds its own, so a check may change the ones it was given.
//
//   pre       preseason: the first break is open and the best five start
//   mid       one game into the season, a win (pre is the first seed from SEED whose opener the Kangs win)
//   live      mid, tipped off, ten possessions into its second game
//   finished  a season played to the end of the schedule: the first seed's from SEED whose season wins the title
//   full      pre with the roster topped up to ROSTER_MAX by walk-ons
//   hurt      mid with one starter out for two games, so the lineup no longer stands
//   rich      mid with 5,000 tokens and every move in the skill tree
//   grades    mid with the whole team a few games from the 2.0 GPA line: the grade watch warns of a forfeit
//   short     mid with only four who may play and no prep day left: Game day offers the forfeit
//   forfeit   short, forfeited: a 0–2 loss in the journal, the table and the trail
//
// Another sport's saves (buildSportSaves: football, soccer) are four, built through the registry (src/sports) the same way:
//
//   new       a new season, before its first game
//   mid       SPORT_MID_GAMES games in, with a practised week before each, so the totals, the table and the trends
//             have something to show
//   finished  a season played until it ended (the title, or the game that ended it)
//   live      mid, kicked off, SPORT_LIVE_EVENTS events into its next game
import fs from 'node:fs';
import path from 'node:path';
import * as E from '../src/engine.js';
import { SKILL_TREE } from '../src/skills.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import * as football from '../src/sports/football/engine.js';
import * as soccer from '../src/sports/soccer/engine.js';

const COACH = 'Taylor',
  SEED = 7,
  LIVE_POSSESSIONS = 10,
  HURT_GAMES = 2,
  RICH_TOKENS = 5000,
  GRADES_ROOM = [0.2, 0.3, 0.4], // how far over the grade line the `grades` roster sits, player by player
  GRADES_PACE = 0.16, // and what each lost last week (three shooting drills and a game)
  SHORT_ELIGIBLE = 4, // the players who may still play in `short`
  SPORT_MID_GAMES = 4,
  SPORT_LIVE_EVENTS = 60,
  SPORT_MOST_WEEKS = 60;
// The match engines the other sports' saves are played with (docs/multisport/engine-contract.md: step, simToEnd).
const SPORT_ENGINES = { football, soccer };
export const SPORT_SAVES = Object.keys(SPORT_ENGINES);

// What `build(seed)` returns for the first of `tries` seeds from `from` where it returns something; it throws, naming
// `what`, when none does (so a retune that leaves no such seed fails here, not in a check that reads the save).
export function firstSeed(what, build, from = SEED, tries = 200) {
  for (let seed = from; seed < from + tries; seed++) {
    const got = build(seed);
    if (got) return got;
  }
  throw new Error(`fixtures: no seed from ${from} to ${from + tries - 1} ${what}`);
}

// `root` is the repo's folder.
export function buildSaves(root) {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'public/data/kangs.json'), 'utf8'));
  // pre and mid come from the first seed from SEED whose opener the Kangs win, so mid reads as a win (1–0, top of the
  // table) whatever one game's luck under the shot model
  const { pre, mid } = firstSeed('wins its opener', seed => {
    const pre = E.createGame(data, COACH, 'standard', seed);
    E.autoLineup(pre);
    const mid = structuredClone(pre);
    E.endBreak(mid);
    E.startMatch(mid);
    while (mid.match) E.possession(mid);
    return mid.wins === 1 && { pre, mid };
  });

  const live = structuredClone(mid);
  E.startMatch(live);
  for (let i = 0; i < LIVE_POSSESSIONS; i++) E.possession(live);

  // the whole schedule is played only by a season that wins the run, so the first seed from SEED whose season does
  // (its saves do not depend on the shot model's luck in any one game)
  const finished = firstSeed('plays its season to the end', seed => {
    const s = E.createGame(data, COACH, 'standard', seed);
    E.autoLineup(s);
    const f = E.playTo(s, s.schedule.length);
    return f.week >= f.schedule.length && f;
  });

  const full = structuredClone(pre);
  for (let n = 1; full.players.length < E.ROSTER_MAX; n++) E.addWalkOn(full, `Walk-on ${n}`);

  const hurt = structuredClone(mid);
  hurt.players.find(p => p.starter).injury = HURT_GAMES;

  const rich = structuredClone(mid);
  rich.tokens = RICH_TOKENS;
  rich.skills = Object.values(SKILL_TREE)
    .flat()
    .map(n => n.key);

  // the grade watch reads the last two weeks' GPAs: here the team lost GRADES_PACE in the week just played
  const grades = structuredClone(mid);
  grades.players.forEach((p, i) => {
    p.gpa = E.GPA_LINE + GRADES_ROOM[i % GRADES_ROOM.length];
    p.grades = [p.gpa + GRADES_PACE, p.gpa];
  });

  const short = structuredClone(mid);
  short.players.forEach((p, i) => {
    if (i >= SHORT_ELIGIBLE) p.gpa = E.GPA_LINE - 0.1;
  });
  short.actions = 0;
  short.press = { week: short.week, questions: [], done: true };

  const forfeit = structuredClone(short);
  E.startMatch(forfeit);

  return { pre, mid, live, finished, full, hurt, rich, grades, short, forfeit };
}

// A coach who practises sensibly, on the shared coaching rules (as tests/footballSeason.test.js `prepare`): rest when
// tired, study when grades slip, otherwise build chemistry and then skill.
function practise(s) {
  if (E.mean(s.players, 'energy') < 70 && s.actions > 0) E.train(s, 'recovery');
  if (E.mean(s.players, 'gpa') < 2.7 && s.actions > 0) E.train(s, 'study');
  while (s.actions > 0) E.train(s, s.chemistry < 85 ? 'bond' : 'shooting');
}

// Another sport's saves (the list at the top). `root` is the repo's folder, `sport` one of SPORT_SAVES.
export function buildSportSaves(root, sport) {
  const entry = sportById(sport),
    engine = SPORT_ENGINES[sport];
  if (!entry?.ready || !engine) throw new Error(`fixtures: no saves for the sport ${sport}`);
  const data = JSON.parse(fs.readFileSync(path.join(root, 'public', entry.dataUrl), 'utf8')),
    week = s => {
      practise(s);
      entry.match.start(s);
      if (!s.match) return; // forfeited at kickoff: already settled
      engine.simToEnd(s.match.m);
      entry.match.finish(s);
    };
  const fresh = entry.createGame(data, COACH, 'standard', SEED);

  const mid = structuredClone(fresh);
  for (let n = 0; n < SPORT_MID_GAMES; n++) week(mid);

  const finished = structuredClone(fresh);
  for (let n = 0; !finished.finished && n < SPORT_MOST_WEEKS; n++) week(finished);

  const live = structuredClone(mid);
  practise(live);
  entry.match.start(live);
  for (let n = 0; n < SPORT_LIVE_EVENTS && !engine.isOver(live.match.m); n++) engine.step(live.match.m);

  return { new: fresh, mid, finished, live };
}
