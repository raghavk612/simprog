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
import fs from 'node:fs';
import path from 'node:path';
import * as E from '../src/engine.js';
import { SKILL_TREE } from '../src/skills.js';

const COACH = 'Taylor',
  SEED = 7,
  LIVE_POSSESSIONS = 10,
  HURT_GAMES = 2,
  RICH_TOKENS = 5000;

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

  return { pre, mid, live, finished, full, hurt, rich };
}
