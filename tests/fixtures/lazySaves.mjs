// The saves the browser checks open (scripts/fixtures.mjs), each built only when a test first reads it. The page tests of
// soccer read three sports' saves, and most of them only the ones a few games into a season: building every save of all
// three, finished seasons too, took each of those files a second.
//
//   const soccer = lazySaves('soccer');   soccer.mid, soccer.finished ... as buildSportSaves(root, 'soccer') gives them
//   const hoops = lazySaves('basketball');   hoops.pre, hoops.mid ... as buildSaves(root) does
//
// The same seeds and the same coach, so the same saves (tests/soccerScreens.test.js holds them to it, in the long run).
// A save is shared by a file's tests: copy it before changing it.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as E from '../../src/engine.js';
import { sportById } from '../../src/sports/index.js';
import '../../src/sports/register.js';
import * as football from '../../src/sports/football/engine.js';
import * as soccer from '../../src/sports/soccer/engine.js';
import { buildSaves, firstSeed } from '../../scripts/fixtures.mjs';
import { prepare } from './soccerSeasons.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = file => JSON.parse(fs.readFileSync(new URL(`../../public/${file}`, import.meta.url), 'utf8'));

function sport(id) {
  const engine = { football, soccer }[id],
    { match, createGame, dataUrl } = sportById(id),
    week = s => {
      prepare(s);
      match.start(s);
      if (!s.match) return; // forfeited at kickoff: already settled
      engine.simToEnd(s.match.m);
      match.finish(s);
    };
  return {
    new: () => createGame(read(dataUrl), 'Taylor', 'standard', 7),
    mid(saves) {
      const s = structuredClone(saves.new);
      for (let n = 0; n < 4; n++) week(s);
      return s;
    },
    finished(saves) {
      const s = structuredClone(saves.mid);
      for (let n = 4; !s.finished && n < 60; n++) week(s);
      return s;
    },
    live(saves) {
      const s = structuredClone(saves.mid);
      prepare(s);
      match.start(s);
      for (let n = 0; n < 60 && !engine.isOver(s.match.m); n++) engine.step(s.match.m);
      return s;
    },
  };
}
const basketball = {
  pre: saves => saves.opener.pre,
  mid: saves => saves.opener.mid,
  opener: () =>
    firstSeed('wins its opener', seed => {
      const pre = E.createGame(read('data/kangs.json'), 'Taylor', 'standard', seed);
      E.autoLineup(pre);
      const mid = structuredClone(pre);
      E.endBreak(mid);
      E.startMatch(mid);
      while (mid.match) E.possession(mid);
      return mid.wins === 1 && { pre, mid };
    }),
  finished: () => buildSaves(root).finished,
  // (not one of the scripts' own: enough of a season for its table, its tiles and its inbox, for a quarter of the time)
  eight(saves) {
    const s = structuredClone(saves.pre);
    return E.playTo(s, 8);
  },
};
export function lazySaves(id) {
  const saves = {};
  for (const [name, build] of Object.entries(id === 'basketball' ? basketball : sport(id)))
    Object.defineProperty(saves, name, {
      configurable: true,
      enumerable: true,
      get() {
        const save = build(saves);
        Object.defineProperty(saves, name, { value: save, enumerable: true });
        return save;
      },
    });
  return saves;
}
