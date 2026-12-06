// The saves the browser checks open (scripts/ui-check.mjs, scripts/screens-e2e.mjs), built from the engine so they
// follow the season file as it changes. Every one is a season the game accepts (tests/fixtures.test.js). Each call
// builds its own, so a check may change the ones it was given.
//
//   pre       preseason: the first break is open and the best five start
//   mid       one game into the season
//   live      mid, tipped off, ten possessions into its second game
//   finished  a season played to the end of the schedule: pre's, or the next seed's whose season wins the title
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

// `root` is the repo's folder.
export function buildSaves(root) {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'public/data/kangs.json'), 'utf8'));
  const pre = E.createGame(data, COACH, 'standard', SEED);
  E.autoLineup(pre);
  const mid = structuredClone(pre);
  E.endBreak(mid);
  E.startMatch(mid);
  while (mid.match) E.possession(mid);

  const live = structuredClone(mid);
  E.startMatch(live);
  for (let i = 0; i < LIVE_POSSESSIONS; i++) E.possession(live);

  // the whole schedule is played only by a season that wins the run, so the first seed from SEED whose season does
  // (its saves do not depend on the shot model's luck in any one game)
  let finished;
  for (let seed = SEED; seed < SEED + 200 && !(finished?.week >= finished?.schedule.length); seed++) {
    const s = E.createGame(data, COACH, 'standard', seed);
    E.autoLineup(s);
    finished = E.playTo(s, s.schedule.length);
  }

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
