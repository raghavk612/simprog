# The soccer match engine

Pure and seeded (`random(m)` from `src/engine.js` only), one event per call to `step(m)`, built to
`docs/multisport/engine-contract.md` with football's engine as the model. Nothing here draws or touches the page.

```js
import * as S from './engine.js';
const m = S.createMatch({ home, away, seed, tactics: { home: { pressing: 'high' } }, playoff: false });
S.setTactic(m, 'home', 'tweaks.pushForward.on');   // 'group.key'; tweaks stack and switch with .on / .off
S.substitute(m, 'home', outId, inId);              // made at the next stoppage; two on the pitch swap at once
const e = S.step(m);                                // or simTo(m, stop), simToEnd(m)
S.result(m); S.winProb(m); S.outcome(m); S.momentum(m);
```

A side with no `tactics` is run by the AI: it picks the formation and width that suit its squad, and changes pressing,
tempo and tweaks with the score and the clock (`tactics.js` `AI_PLAN`; each change is a `tactic` event). The first
`setTactic` for that side hands it to the coach (`m.ai[side]` becomes false): the AI changes nothing back.

| File                                                  | What                                                                                                                                                             |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rules.js`                                            | NFHS / WIAA numbers, each with its rule (quoted from memory: check before relying on one)                                                                        |
| `tactics.js`                                          | every choice a coach has with the numbers it changes; formations as slots; the AI's plan                                                                         |
| `players.js`, `opponent.js`                           | attributes, roles, fit out of position, energy and morale, the eleven, a generated squad                                                                         |
| `sectors.js`                                          | a team as midfield, three attacks and three defences (Hattrick's idea), from its slots                                                                           |
| `grid.js`, `xt.js`, `xg.js`                           | the 12 × 8 grid and move model, its expected-threat values (Karun Singh's method, this engine's own numbers), and a logistic xG on distance, angle and body part |
| `attack.js`, `shot.js`, `setpiece.js`, `shootout.js`  | a phase of open play, the shot and its chance, corners, free kicks, penalties, kicks from the mark                                                               |
| `kicks.js`                                            | when kicks from the mark are decided, and each team's chance of winning them from where they stand (pure)                                                        |
| `subs.js`, `ai.js`, `cast.js`, `chance.js`, `text.js` | substitutions, the AI, who is where, the chance that adds up, lines as keys                                                                                      |
| `stats.js`                                            | the box score, ratings, key moments, win probability, per-minute momentum                                                                                        |
| `strings.json`                                        | every key in seven languages (`node scripts/i18n-set.mjs src/sports/soccer/strings.json`)                                                                        |
| `season.js`, `saveCheck.js`, `report.js`              | the season on the shared layer, the save's check of a live match, the shot map and xG timeline (`docs/multisport/soccer-game.md`)                                |
| `ui/`                                                 | the Game day page: before kick-off, the live match, the results dialog (the same doc)                                                                            |

## What the page reads

- **An event**: the header of `engine.js` lists every field. `side` is the team with the ball; `path` is in pitch
  units with home attacking left to right, and its actions are the ones `src/ui/field2d/soccer.js` draws.
- **"Why that shot?"**: `event.chance` is `{ base, factors: [{ key, pp }], p, made }`; `base` is the xG of the place
  (also `event.xg`; a free kick struck at goal is worth `SHOT.direct` times it, one swung in is a cross like a
  corner's), the factors are `soccer.why.finishing | pressure | tactics | fit | fatigue | morale | limit`, and
  they sum to `p` exactly.
- **`winProb(m)`** is the home team's chance: of winning, plus half the chance of a draw in a league match (a playoff
  has no draw). `outcome(m)` gives the three chances apart. Every event carries `wp`. In a shootout it is worked out
  exactly from each kicker's chance against the keeper he faces (`m.shootout.chance`, `kicks.js`).
- **`momentum(m)`**: `{ home: [...], away: [...] }`, one number from 0 to 1 for each minute played.
- **`result(m)`**: `{ home, away, winner, overtime, shootout?, abandoned?, stats: { team, players }, keyMoments }`. A
  league match can end with `winner: null`; a level playoff goes to two 10-minute golden-goal periods and then kicks,
  and `shootout` is `{ home, away }`.
- **Fewer than seven** (NFHS 3-1-1): a side cut under seven on the pitch (a red card, or a caution with nobody to come
  on) loses the match there as a forfeit. The last event is a `period` whistle with `period: 'abandoned'` and the
  short side as its `side`; the score becomes 1–0 to the other team (`RULES.forfeitGoals`) unless it already led, and
  `result(m).abandoned` names the short side.
- **Changes** are made only at a stoppage. A phase that ends with the ball dead carries `stoppage: { kind, side }`
  (`throwIn`, `goalKick`, `corner` or `goal`; `side` restarts play): at a throw-in or a corner only that side may
  change, and the other only once it has (NFHS 3-3-1); at a goal kick, after a goal, at a caution and between periods
  either may.
- **A caution** takes the player off the field (NFHS 3-3-1): the `card` event is followed at once by a `sub` with
  `forced: true` (the coach's own queued change for him, else the bench player who would play his slot best). With
  nobody on the bench the team plays short until its next stoppage, when he comes back on (`sub.back`). He may not
  come back at the stoppage he left at (`m.lineup[side].wait`).
- `m` is plain JSON and resumes exactly. `m.lineup[side].slots` are the eleven as indexes into the team's players in
  the formation's slot order (`null`: nobody, after a red card); `m.pending[side]` are the coach's changes waiting for
  a stoppage; `m.tactics[side]` is `{ formation, pressing, line, tempo, width, subs, tweaks: [] }`.

## Measured (tests/soccer.realism.test.js, 2,000 seeded matches each)

Equal teams: 1.44 goals and 11.4 shots a team (4.7 on target, 0.123 xG a shot), 26.2% drawn, 4.0 corners, 10.2 fouls,
1.2 cautions and 0.05 players sent off a team, 0.32 penalties a match, possession 5.7 points from 50% on average. Ten
rating points better wins 57.9% and has 63% of the ball; fifteen below wins 11.3%. About 170 events a match, 1.6 ms to
play one. Against the AI neither a low line, nor every defensive choice at once, nor any width is a free win
(tests/soccer.tactics.test.js).
