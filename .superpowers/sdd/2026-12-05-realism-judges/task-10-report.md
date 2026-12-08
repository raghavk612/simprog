# Task 10 report: the FBLA 2026–27 presentation

Status: DONE_WITH_CONCERNS (one honesty point for the team, below)
BASE: 3da93b7 (`git pull --ff-only`: already up to date). Commit: 140186e `docs: the 2026-27 presentation, in rubric order`.

## What was done

- **`docs/fbla-alignment.md`** rewritten around the official sheet:
  - Timing 3/7/3 (exclusive segments, one-minute warning, no talking to judges in set-up).
  - Preliminary room: about 10' × 10', at most three personal devices, no projector or screen (none may be brought), no
    electricity, no external speakers, internet unreliable, links/QR codes never clicked or scanned by judges, nothing
    left behind, all members take part, 5-point penalties for dress code and lateness.
  - The 110-point rating sheet as 17 rows (Concept & Design 15/5/5/5; Implementation 4 × 5 including the three graphics
    rows; User Experience 4 × 5; Delivery 3 × 10; Protocols 10), each with its "Exceeds" text and where KANGS shows it.
  - The judge demo paragraph (nine steps, cues 0:00–3:25, fits in the 7-minute talk), a before-the-competition checklist,
    and the existing Design rationale kept unchanged. The old "Suggested demonstration" list was replaced by the outline.
- **`docs/presentation-outline.md`** (new): the table set-up per device; the 7:00 talk in rubric order with times and
  Presenter A/B/C; the "Exceeds" lines written to be said aloud (rules to the judges and in game; tool rationale with
  evaluation and improvements; how the graphics were made; user journey, rationale and accessibility); what to do and
  say when the demo cannot run (second device, screenshots, no sound, slow frames); a protocol checklist; 15 Q&A answers,
  each naming the file, test or measured number it rests on; open points for the team.
- **Judge demo copy:** the in-game guide (`demo.*` in the locales, `src/ui/demo.js`) never says "three minutes"; its
  kicker shows a per-step time cue (`DEMO_TIMES`, 0:00–3:25). So **no locale change and no i18n-set run**. The only
  "about three minutes" claim was README line 45 ("eight-step guide timed for about three minutes"), which was also stale
  (the guide has nine steps since the close-finish step). It now says nine steps, cues 0:00–3:25, fits inside the
  7-minute talk, with a link to the outline.

## Sources checked

- FBLA guidelines PDF (the URL already in `docs/sources.md`), downloaded and read with `pdftotext` on 2026-12-08:
  "Updated August 2026", pages 1–8. It **agrees** with the research report on 3/7/3, 110 points, the section totals
  (30/20/20/30/10), the "Exceeds" wording, the prelim limits and the penalties.
- Two things the report did not say, taken from the official text: the protocol row also lists "Avoided use of food or
  live animals"; and the final round's technology list says both that a projector, screen and power are provided in a
  conference room and that "Electricity will not be available". The alignment doc says to plan on battery either way.
- `README.md`, `CLAUDE.md`, `docs/accessibility.md`, `docs/sources.md`, `docs/verification.md`, `docs/realism-log.md`
  (headings and the relevant parts), `docs/perf-baseline.md`, Task 3/4/6/8/9 reports.

## Features verified in code before being claimed

- Rules: `RULES` in `src/engine.js` (quarter 480 s, overtime 240 s, shotClock 30, bonus 5, foulOut 5), `inTrouble`,
  `TIMEOUTS = 3`; score bug strings for the shot clock and "Bonus" (`en.js` 1369–1376).
- `src/stakes.js` (tags run/clinch/rivalry/senior/finale/opener), `src/crowdTension.js` (`CROWD`), `HOME_COURT`
  {base 1, big 1.5} and `venueSide`, `src/advice.js` (`ADVICE`, troubleOut text "One more is a foul-out"),
  `src/goals.js` (`GOAL_TOKENS = 40`), `src/banners.js` (champion/record/rivalry), `src/charts.js` and `E.halftime`
  (Task 9 report).
- `SCOUT_COST = 60`, `PREP_SLOTS = 3`, `ECON`, `UPGRADES`, `eligible` (GPA ≥ 2, no injury, energy ≥ 15),
  `src/ui/lessons.js` "nine short chapters", the title question string (`en.js` 123), 17 `SOUND_KEYS` in `src/audio.js`,
  Houdini Apprentice + `scripts/build_players.py` in the `src/players.js` and script headers, `demoSeason`, `DEMO_TIMES`
  and the nine `demo.steps`.
- Measured numbers are quoted from `docs/verification.md` (bands, 1,200-game cells, practised-season shooting, +11.0 /
  +15.9 / +17.7 win-rate points from practice, Task 5b balance 30/22/12 mix and 52/42/28 scout, 51 → 30 C Team mix,
  D4 one-on-one gap) and the test names in `tests/basketball.test.js` and `tests/demoFast.test.js`.

## Tests

`npm test`: **1155 tests, 1155 pass, 0 fail** (run on the branch before the commit; docs-only change, no code touched).
TDD not applicable. `npm run format` does not cover docs (its globs are src, tests, scripts), so it was not run.

## Self-review

- Every outline claim and Q&A answer names a file, constant, test or verification table; no statistic was invented.
  The talk's segment times are targets and the outline says so; they were not rehearsed.
- Presenters are A/B/C only. The README names the creators, but the outline does not.
- The outline tells the team to say the test count from their last run (1,155 on 2026-12-08), so it does not go stale
  silently.

## Concerns

1. **AI disclosure.** The in-game credits (`en.js` line 907, all locales) say "Developed with AI coding assistance
   (OpenAI Codex)", and `docs/sources.md` the same, while 657 commit messages on this branch carry
   "Co-Authored-By: Claude". Q&A answer 14 is written neutrally ("AI coding assistants were used and are disclosed in the
   credits") and the outline's "Open points" asks the team to make the credits match what they used. I did not change the
   credits: that is the owner's call, and it is a string change in 7 locales.
2. The fallback screenshots (`npm run check:ui -- --shots`) go to `ui-shots/`, which is gitignored; the team has to make
   them on the presenting laptop.
3. Washington's own state FBLA guidelines were not checked (as in the research report); flagged in both docs.

## Fix round 1

Base: 803ac1f (`git pull --ff-only`). Review: `task-10-review.md`.

### I1: the talk overran

The talk section of `docs/presentation-outline.md` was rewritten so that **only block-quote lines (`>`) are spoken**; what
to do and the sources sit outside the quotes. The demo actions are listed per segment ("Do:"), and the segment table at
the top of the section gives slot, spoken words, speaking time at 140 wpm and the time left for actions. The four
"Exceeds" lines are still said aloud: the rules (Rules segment), the tools with what worked, what didn't and what next
(Tools), how the graphics were made (Graphics), and the journey, rationale and accessibility (Title screen and journey,
Accessibility).

Spoken words per segment (counted after the edit):

| Segment | Slot | Words | At 140 wpm | Left for actions |
| --- | --- | --- | --- | --- |
| Opening | 20 s | 31 | 13 s | 7 s |
| Topic | 50 s | 72 | 31 s | 19 s |
| Rules | 40 s | 62 | 27 s | 13 s |
| A close finish | 60 s | 63 | 27 s | 33 s |
| Outcomes and innovation | 40 s | 52 | 22 s | 18 s |
| Tools (rationale, evaluation, improvements) | 60 s | 103 | 44 s | 16 s |
| How the graphics were made | 30 s | 45 | 19 s | 11 s |
| Consistency and design | 15 s | 24 | 10 s | 5 s |
| Title screen and journey | 35 s | 55 | 24 s | 11 s |
| Accessibility | 40 s | 45 | 19 s | 21 s |
| Close | 30 s | 32 | 14 s | 16 s |
| **Total** | 7:00 | **584** | **4:10** | **2:50** |

That is under the requested ~800, which leaves the most time to the segments with the most demo work (the close finish
has 33 s for C, D, a timeout, one advice tap, the last possession and "Why that shot?").

Method: a word is a whitespace-separated token on a `>` line with the `>` removed; a segment runs from its `###` heading
or bold lead-in to the next. Per segment, a scratch Python script did that split
(`/tmp/claude-0/-home-claude/cb80eacb-e80a-585a-a0c4-d5d0d4758d8e/scratchpad/count.py`, not committed). The total was
checked with the command printed in the outline:
`sed -n '/^## The talk/,/^## If the demo/p' docs/presentation-outline.md | grep '^>' | sed 's/^>//' | wc -w` → **584**.

### I2: Q&A 14 was untrue

Rewritten so it is true today. It names both assistants, OpenAI Codex and Anthropic's Claude (through Claude Code), and
says they wrote much of the code. It grounds that in the git history (`git log --format=%an | sort | uniq -c`: 459
commits authored by Claude; 148 + 74 + 14 = 236 from the team's own accounts; 663 "Co-Authored-By: Claude …" lines). It
says what the team did: the game's concept and rules, the real data and logos (`docs/sources.md`), the trade-off calls
("the owner ruled", `docs/verification.md` Task 5b), and checking by play and tests. It no longer claims the credits
disclose anything. A note under the answer (marked not to be said) tells the team the credits name only Codex today.
The "Open points" item now says, first and in bold, to update the in-game credits (all seven locales) and
`docs/sources.md` before the competition. Credits and locales are unchanged.

### Minors also fixed

- M1: the outcomes segment now goes in the order the game allows: the close game's result (charts), "Why that shot?" is
  opened during the close finish, and only then **J** (refused mid-game).
- M2: the outline says the steps are visited out of order, to Hide the guide in set-up, and to drive with the tabs and
  keys.
- M3: Q&A 5 now says "the same team after a season of practice … than it would before it practised".
- M4: fbla-alignment.md's controls row: "every action one click from Home" replaced with the rebindable keys
  (`src/keys.js`) and Home's one next-step button (Design rationale).
- M5: Q&A 4 separates the sourced Washington/NFHS rules (30-second clock, WIAA since 2020–21; two shots from the fifth
  team foul, no one-and-one) from the standard NFHS figures the research did not re-check (8-minute quarters, 4-minute
  overtime, five fouls).
- Also corrected two key paths cited in the outline (`bug.shotTitle`, `bug.bonus`, `landing.ask`).

### Check

`npm test`: 1155 tests, 1155 pass, 0 fail (docs only; unchanged).
