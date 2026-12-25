# Soccer: status

Branch `references/multi-sport-soccer`, built on `references/multi-sport` at 50ef9d0. Nothing is pushed and nothing is
merged into `references/multi-sport` or `main`.

## What happened to the two phases

`references/multi-sport` already held a whole soccer mode (engine, season, match page, coaching screens), so the second
engine written for phase 1 was not used. This branch is a check of the shipped mode and the fixes that came out of it:
every page used in Chrome, 2,000-match measurements, random seasons, damaged saves, seven languages proofread, and two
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
- Seven players and hard tackling could end in a match that threw an error. It plays on.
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
- A damaged save could load and then break the game, or write into every object on the page. It is refused.
- Film study cost more than it gave. It takes 2, 3 or 4 points off the opponent by level (football's stays 1).

**The words**: about 350 corrections in seven languages, the press room's questions among them. The scorer's questions no
longer call him the match-winner after a loss, or four goals a hat trick.

**The engine** simulates a match in half the time (1.9 ms for 3.6), every match unchanged.

## The tests

`node --test tests/soccer*.test.js` takes 18 to 20 seconds in a four-core Linux sandbox on the owner's Mac, and 33 on two
cores in the cloud (213 before). The brief asks for under about 20; the runs reported before this one were far over it, and
the report did not say so. Every run holds the contract's own limits: 2,000 equal matches, 55% for ten better, 10 to 25%
for fifteen worse. `KANGS_LONG=1` adds the wide samples (each tactic's worth, seasons in bulk, every field of a save) in
about three minutes. One test asks for that long run whenever a number of the engine changes, and says how.

## Measured on the final code

2,000 matches between equal teams: 1.39 goals and 11.6 shots a team, 25.5% drawn, 9.6 fouls, 1.1 yellow cards. Ten
rating points better wins 56.5%; fifteen below wins 12.2%. The contract asks for 1.1 to 1.9, 8 to 16, 18 to 32%, at least
55%, and 10 to 25%.

| Coach (300 seasons a level)         | Titles, C Team / JV / Varsity | Playoffs     |
| ----------------------------------- | ----------------------------- | ------------ |
| practises sensibly                  | 37 / 26 / 15%                 | 95 / 67 / 44 |
| also hires, buys, scouts and speaks | 60 / 51 / 46%                 | 99 / 91 / 76 |
| does nothing                        | 3 / 0 / 0%                    | 59 / 1 / 0   |

## Decided by the owner

**Overtime** is two five-minute golden-goal periods, as in WIAA's 2026 postseason (2026-12-25; the contract had ten).
Seven overtimes in ten now go to kicks from the mark; it was about half. A match saved in one of the longer overtimes
still loads and plays on.

## For the owner to decide

1. **Rule book.** The engine plays NFHS rules, as the contract asks. The same WIAA document names FIFA's Laws, with NFHS
   uniform rules and WIAA changes, as Washington's official rules. The Credits should not say "WIAA rules".
2. **Native speakers.** Spanish mixes Spain and Latin America; the Hindi word for overtime and several short labels, two
   Japanese setting names and "Mezzala" on every Italian midfielder's card need one.

## Left, with the place to fix it

- `src/title.js:21`, `src/ui/views/title.js:56`: the Continue line leaves out draws ("0–2" for 0–2–2) and says "vs" for
  away games. Title-screen files were out of bounds for this branch.
- `src/league.js`, `src/engine.js`: the other schools never draw with each other, and the table has no goal difference.
- `src/engine.js` 437: a scouted prospect's hidden traits change after every match (they read `s.seed`). Basketball too.
- `src/sports/season.js`: football's table has the damaged-save hole soccer's had (an unknown school throws).
- Football has the blank panels and the basketball words soccer had. The registry keys in `screens.md` fix them.
- A team cut below seven by red cards plays on; the rules would forfeit the match. WIAA also ends a match at an
  eight-goal gap after 60 minutes; the engine does not.
- Tactics have no counters: nothing beats a particular opposing choice by more than about 1.5 points. 4-4-2, the default,
  is the weakest shape by a little, and "Shoot on sight" never quite pays.

## Browsers

15 match-page and 6 season scenarios pass in Chrome, in WebKit 26.6 (Safari's engine, on Linux) and in Firefox 155. The
same seed plays the same match in all three (60 of 60 seeds). What only WebKit showed (words low on the pitch, a chosen
chip without its gold bar) is fixed.

## Not checked

A real iPhone, iPad or Mac Safari, and a screen reader. `npm run e2e:screens` times out on the title screen on the machine
without a GPU this was done on; its soccer scenarios pass in a light runner that skips the title. Run it once on a Mac.
