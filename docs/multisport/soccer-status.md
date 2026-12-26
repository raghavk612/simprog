# Soccer: status

Branch `references/multi-sport-soccer`. Nothing is pushed, and nothing is merged into `main`.

**It holds all of `references/multi-sport` too**, at a1e54cc: the seven fix branches (football, basketball, soccer,
shared, i18n, coverage, perf) and what was fixed after they were merged. So `references/multi-sport` fast-forwards to
this branch. `-demo-merge` and `safari-zoom-cq` are in neither. Where both sessions had fixed the same thing, one answer
is kept; the merge commit says which. The one bug that merging could have made (picking this tab's sport again after
another tab picked another stored nothing) has a test that asks as the page does (`tests/sportSaves.test.js`).

## What happened to the two phases

`references/multi-sport` already held a whole soccer mode (engine, season, match page, coaching screens), so the second
engine written for phase 1 was not used. This branch is a check of the shipped mode and the fixes that came out of it:
every page used in Chrome, 2,000-match measurements, random seasons, damaged saves, seven languages proofread, and four
independent reviews.

## Fixed, by what a player would notice

**The match**

- After a save, a tackle or an interception the team that had just lost the ball attacked again half the time. The
  keeper's team now always has it after a save; a ball won stays won 85% of the time and play goes on from there.
- Goalkeepers took penalties, and kicked early in shootouts. The better team won 43 shootouts of 46, because a tired
  kicker's chance fell to 20%; every kick is now worth 55% to 88%.
- A goalkeeper sent off was replaced by a striker while the reserve keeper sat on the bench.
- One header in twelve was described as a shot. Centre-backs almost never scored from corners. Midfielders' marks
  averaged 7.8 and defenders' 6.7; every position now averages about 6.
- Seven players and hard tackling could end in a match that threw an error. A side that red cards leave unable to field
  seven forfeits there, and the result says so.
- The Varsity's own two Postseason matches could end in a draw. A keeper who played outfield got a clean sheet. The player
  who set a goal up was never on the pitch. The three chances could add up to 101%.
- Tactics: a fast tempo was simply best and a high press simply bad. No single setting is now worth more than about 3
  points of win rate either way (3-5-2: 5), and a high press pays for a team that is behind.

**The pages**

- All 20 outfield players jumped at every event; they now walk to their places. A goal is the largest thing on the pitch.
- At the largest text size, and in Spanish, parts of the match page ran over each other.
- Home, Prep, Staff, Gear, Help and Settings showed basketball or nothing. Soccer has its own pictures, handbook, keys
  and gear.
- Game day after the last match was a dead end. A draw was called a loss in the headlines. A match won on kicks read
  "W 1–1".
- One new season in seven started with a full squad, so the first step ("Sign players") could not be done.
- At 4x one press in ten on Pause, Key moments or a speed did nothing: the button was drawn again under the mouse.
- On a phone the results dialog cut off the rating column (Japanese, or the largest text), and held sideways the pitch was
  taller than the window.
- Credits & sources named nothing of soccer's. It cites the schedule, the rule documents and the published methods.

**The season**

- The levels were out of order: a sensible coach won most titles on the JV. See the table below.
- A damaged save could load and then break the game, or write into every object on the page. It is refused. 2,774 real
  saves from four older versions, mid-match ones among them, all load and play on.
- The other schools never drew with each other, so the table was wrong. They do now.
- Film study cost more than it gave. It takes 2, 3 or 4 points off the opponent by level (football's stays 1).

**The words**: about 350 corrections in seven languages, the press room's questions among them. The scorer's questions no
longer call him the match-winner after a loss, or four goals a hat trick.

**The engine** simulates a match in half the time (1.9 ms for 3.6), every match unchanged.

## The tests

`node --test tests/soccer*.test.js` takes 18 to 20 seconds in a four-core Linux sandbox on the owner's Mac, and 33 on two
cores in the cloud (213 before). The brief asks for under about 20; the runs reported before this one were far over it, and
the report did not say so. Every run holds the contract's own limits: 2,000 equal matches, 55% for ten better, 10 to 25%
for fifteen worse. `KANGS_LONG=1` adds the wide samples (each tactic's worth, seasons in bulk, every field of a save) in
two to three minutes. One test asks for that long run whenever a number of the engine changes, and says how.

## Measured on the final code

2,000 matches between equal teams: 1.39 goals and 11.6 shots a team, 25.0% drawn, 9.5 fouls, 1.1 yellow cards. Ten
rating points better wins 57.0%; fifteen below wins 12.3%. The contract asks for 1.1 to 1.9, 8 to 16, 18 to 32%, at least
55%, and 10 to 25%.

| Coach (600 seasons a level)         | Titles, C Team / JV / Varsity | Playoffs     |
| ----------------------------------- | ----------------------------- | ------------ |
| practises sensibly                  | 28 / 21 / 15%                 | 89 / 66 / 48 |
| also hires, buys, scouts and speaks | 53 / 46 / 42%                 | 99 / 87 / 78 |
| does nothing                        | 3 / 0 / 0%                    | 66 / 0 / 0   |

Basketball's sensible coach wins 36 / 20 / 15%. These were measured again on 2026-12-25 after the other session's fix that
rates a school by its real results in goals. With it the C Team became harder to win than the JV, so the JV now starts at
65 (it was 67); the C Team stays at 84 and the Varsity at 55.

## Decided by the owner

**Overtime** is two five-minute golden-goal periods, as in WIAA's 2026 postseason (2026-12-25; the contract had ten).
Seven overtimes in ten now go to kicks from the mark; it was about half. A match saved in one of the longer overtimes
still loads and plays on.

## For the owner to decide

1. **Rule book.** The engine plays NFHS rules, as the contract asks. The same WIAA document names FIFA's Laws, with NFHS
   uniform rules and WIAA changes, as Washington's official rules. The Credits should not say "WIAA rules".
2. **Native speakers.** Spanish mixes Spain and Latin America; the Hindi word for overtime and several short labels, two
   Japanese setting names need one.
3. **A yellow card with exactly seven players.** The cautioned player must go off, and nobody can come on for him. Here
   the side plays on with six until its next stoppage, when he may come back; only red cards end the match, and one
   shown on the last foul leaves the final score as it is. The rule documents that could be read say he may return and
   the team may play short, not what happens at seven.

## Left, with the place to fix it

- `src/engine.js` 437: a scouted prospect's hidden traits change after every match (they read `s.seed`). Basketball too.
- `src/ui/screens/landing.js` `gameLine`: the title's Continue line says "vs" for away games. The table has no goal
  difference (`src/ui/views/standings.js`).
- WIAA ends a match at an eight-goal gap after 60 minutes; the engine does not.
- Tactics have no counters: nothing beats a particular opposing choice by more than about 1.5 points. 4-4-2, the default,
  is the weakest shape by a little, and "Shoot on sight" never quite pays.

## Browsers

The match-page and season scenarios pass in Chrome on this code. In WebKit 26.6 (Safari's engine, on Linux) and in
Firefox 155 they passed on the soccer branch before it was joined with `multi-sport` (b642920), and have not been run
since. The same seed plays the same match in all three (60 of 60 seeds). What only WebKit showed (words low on
the pitch, a chosen chip without its gold bar) is fixed.

## Not checked

A real iPhone, iPad or Mac Safari, and a screen reader. `npm run e2e:screens` times out on the title screen on the machine
without a GPU this was done on; its soccer scenarios pass in a light runner that skips the title. Run it once on a Mac.
