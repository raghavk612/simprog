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

| File                                                  | What                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rules.js`                                            | NFHS / WIAA numbers; its header says which were read in the two sources and which (every rule number) are from memory                                                                                                                                                                                                     |
| `tactics.js`                                          | every choice a coach has with the numbers it changes; formations as slots; the AI's plan                                                                                                                                                                                                                                  |
| `players.js`, `opponent.js`                           | attributes, roles, fit out of position, energy and morale, the eleven, a generated squad                                                                                                                                                                                                                                  |
| `sectors.js`                                          | a team as midfield, three attacks and three defences (Hattrick's idea), from its slots                                                                                                                                                                                                                                    |
| `grid.js`, `xt.js`, `xg.js`                           | the 12 × 8 grid and move model, its expected-threat values (Karun Singh's method, this engine's own numbers), and a logistic xG on distance, angle and body part                                                                                                                                                          |
| `attack.js`, `shot.js`, `setpiece.js`, `shootout.js`  | a phase of open play, the shot and its chance, corners, free kicks, penalties, kicks from the mark                                                                                                                                                                                                                        |
| `kicks.js`                                            | when kicks from the mark are decided, and each team's chance of winning them from where they stand (pure)                                                                                                                                                                                                                 |
| `subs.js`, `ai.js`, `cast.js`, `chance.js`, `text.js` | substitutions, the AI, who is where, the chance that adds up, lines as keys                                                                                                                                                                                                                                               |
| `stats.js`                                            | the box score, ratings, key moments, win probability, per-minute momentum                                                                                                                                                                                                                                                 |
| `strings.json`                                        | every key in seven languages (`node scripts/i18n-set.mjs src/sports/soccer/strings.json`)                                                                                                                                                                                                                                 |
| `season.js`, `saveCheck.js`, `report.js`              | the season on the shared layer, the save's check of a live match, the shot map and xG timeline (`docs/multisport/soccer-game.md`)                                                                                                                                                                                         |
| `squad.js`, `squadParts.js`, `cardPortrait.js`        | the squad pictures (Game day's eleven, the Roster's board): a starter's three marks, the links between neighbours, a card's place, the formations to choose from; their markup; the portrait's adapter (`src/sports/stage/portrait.js` `renderPortrait(sport, player)` once it is in the tree, the drawn face until then) |
| `ui/`                                                 | the Game day page: before kick-off, the live match, the results dialog (the same doc)                                                                                                                                                                                                                                     |

## What the page reads

- **An event**: the header of `engine.js` lists every field. `side` is the team with the ball; `path` is in pitch
  units with home attacking left to right, and its actions are the ones `src/ui/field2d/soccer.js` draws.
- **"Why that shot?"**: `event.chance` is `{ base, factors: [{ key, pp }], p, made }`; `base` is the xG of the place
  (also `event.xg`; a free kick struck at goal is worth `SHOT.direct` times it, one swung in is a cross like a
  corner's), the factors are `soccer.why.finishing | pressure | tactics | fit | fatigue | morale | limit`, and
  they sum to `p` exactly.
- **Whose ball next.** A phase leaves `m.next`: a restart or a set piece for a team (`put` says how a dead ball is put
  into play: nobody fouls its taker, and nobody is offside from a kick-off, a throw-in or a goal kick); the keeper's team after a
  save he holds or a claim; `counter` for a ball won high; `won` for one won in the winner's own half (his team
  keeps it `MATCH.keep` of the time, else it is lost straight back there); `loose` for a clearance upfield or a
  blocked shot (the path's last point, `loose`), which the midfields contest where it dropped. An event's `from`
  is still one of `open`, `counter`, `corner`, `freekick`, `penalty`, `shootout`.
- **`winProb(m)`** is the home team's chance: of winning, plus half the chance of a draw in a league match (a playoff
  has no draw). `outcome(m)` gives the three chances apart. Every event carries `wp`. In a shootout it is worked out
  exactly from each kicker's chance against the keeper he faces (`m.shootout.chance`, `kicks.js`).
- **`momentum(m)`**: `{ home: [...], away: [...] }`, one number from 0 to 1 for each minute played.
- **`result(m)`**: `{ home, away, winner, overtime, shootout?, abandoned?, stats: { team, players }, keyMoments }`. A
  league match can end with `winner: null`; a level playoff goes to two 5-minute golden-goal periods and then kicks,
  and `shootout` is `{ home, away }`.
- **Fewer than seven** (NFHS 3-1-1): a side that can no longer field seven (red cards) loses the match there as a
  forfeit. The last event is a `period` whistle with `period: 'abandoned'` and that side as its `side`; the score
  becomes 1–0 to the other team (`RULES.forfeitGoals`) unless it already led, and `result(m).abandoned` names the side.
  A red card once time is up, with no period or penalty still to come, changes nothing: the final score stands. Goals
  scored before it stay in the events, the shots and the players' lines (`conceded(m, side)` counts them). A cautioned
  player is off only until his team's next stoppage, so a side of seven with nobody to send on plays that minute with
  six.
- **Changes** are made only at a stoppage. A phase that ends with the ball dead carries `stoppage: { kind, side }`
  (`throwIn`, `goalKick`, `corner` or `goal`; `side` restarts play): at a throw-in or a corner only that side may
  change, and the other only once it has (NFHS 3-3-1); at a goal kick, after a goal, at a caution and between periods
  either may.
- **A caution** takes the player off the field (NFHS 3-3-1): the `card` event is followed at once by a `sub` with
  `forced: true` (the coach's own queued change for him, else the bench player who would play his slot best). With
  nobody on the bench the team plays short until its next stoppage, when he comes back on (`sub.back`). He may not
  come back at the stoppage he left at (`m.lineup[side].wait`). A team still short for one when overtime ends has
  him back (a `sub.back`) before the whistle that sends the match to kicks.
- **The keeper.** Slot 0 is the goal. A penalty in the match is taken by the best outfield player from the mark; in kicks
  from the mark the keeper kicks last. Sent off, he is replaced in goal by the best hands on the pitch, and the staff
  (`subs: 'auto'`) send the reserve keeper on for an outfield player at that stoppage; a keeper the coach sends on
  goes in goal himself. A cautioned keeper is back in goal at a later stoppage. At a corner or a free kick swung in
  the centre-backs come up (`setpiece.js` `SET.target`).
- **`substitute` and `setTactic` throw** for a change that cannot be made: an unknown player or tactic, a player
  sent off, a new formation during kicks from the mark. Once the kicks begin, and after the final whistle,
  `substitute` changes nothing (nothing is queued, nobody swaps): the kickers' chances are already worked out.
- **A mark out of ten** (`stats.js` `RATING`) is six for a match that is ordinary for the player's position: what
  each position adds up to in an average match (`RATING.par`) is taken off, by the minutes played.
- `m` is plain JSON and resumes exactly. `m.lineup[side].slots` are the eleven as indexes into the team's players in
  the formation's slot order (`null`: nobody, after a red card); `m.pending[side]` are the coach's changes waiting for
  a stoppage; `m.tactics[side]` is `{ formation, pressing, line, tempo, width, subs, tweaks: [] }`.

## Measured (tests/soccer.realism.test.js, 2,000 seeded matches each)

Equal teams: 1.39 goals and 11.6 shots a team (4.7 on target, 0.125 xG a shot), 25.5% drawn, 4.0 corners, 9.6 fouls,
1.1 cautions and 0.05 players sent off a team, 0.40 penalties a match (76% scored), possession 4.4 points from 50%
on average. Ten rating points better wins 56.5% and has 61% of the ball; fifteen below wins 12.2%. About 157 events
a match. A kick from the mark is worth 55% to 88%: 73% of them go in, and the better of two teams twenty points apart
wins the kicks two times in three. Level after 80 minutes of a playoff, 70% go on to kicks, and the better team goes
through 54%, 57% and 65% of the time at 4, 8 and 14 points better.

Tactics (tests/soccer.tactics.test.js): against the AI every single setting is within about 3 points of win rate of
the default, 3-5-2 excepted (+4.9 ± 1.7), and the best stacks a search of all 25,920 found gain about 2. A high press
is a gamble: worth it for a team that is behind, free for a fit squad, dear for an unfit one over a whole match.
