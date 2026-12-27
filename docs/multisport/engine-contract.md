# Multi-sport: the match-engine contract (football and soccer)

KANGS adds an American football mode and a soccer mode, picked on the title screen. Basketball stays exactly as it is:
no change to `src/engine.js` behaviour, its saves or its tests. The coaching layer (season, schedule, tryouts, training,
practice, morale, academics, economy, inbox events, bracket, journal) is shared later by the foundation work; this file
fixes only what each new sport's **match engine** must provide, so the two sports can be built at the same time by
different sessions without touching each other's files.

## Where things live

| Path | Owner | What |
| --- | --- | --- |
| `src/sports/football/**`, `tests/football*.test.js` | football session | football rules, engine, field adapter |
| `src/sports/soccer/**`, `tests/soccer*.test.js` | soccer session | soccer rules, engine, pitch adapter |
| `src/sports/registry.js`, `src/sports/field2d.js`, title picker, `state.sport`, per-sport saves, shared UI | foundation (football session) | shared seam |
| `src/i18n/locales/*.js` | foundation only | sport sessions write their strings to `src/sports/<sport>/strings.json` (the `scripts/i18n-set.mjs` format, all 7 locales); the foundation applies them, so two sessions never edit the same locale file |

Never edit: `src/engine.js` behaviour, `src/arena.js`, `src/arena/*`, motion code, `src/drills*.js`, `src/drill1v1.js`,
`src/drillscenes.js`, `src/drillGym.js`, `src/skipQuarter.js`, title-screen files (another session owns them; the
foundation makes the one small, flagged hook for the picker).

## Rules for an engine

- **Pure and seeded.** No DOM, no Three.js, no `Math.random`, no `Date`. Randomness only through `random(m)` from
  `src/engine.js` (it advances `m.seed`: `(Math.imul(seed, 1664525) + 1013904223) >>> 0`). The same inputs and seed
  give the same match, event for event. Functions take the match object `m` and update it in place, the way
  `src/engine.js` does with the save.
- **One record per event.** The play-by-play line, the 2D field animation, the box score and the "Why" panel are all
  read from the same event, so they can never disagree (players of other management games complain most about
  commentary that contradicts the match).
- **No English in the engine.** Every line of play-by-play is `{ key, params }` with keys under `football.` or
  `soccer.`; the UI translates them. Numbers stay numbers. Vary phrasing with several keys per kind, and never repeat
  the same key twice in a row.
- **Explainable.** Every scoring chance (a soccer shot; a football play's outcome) carries `chance`: named
  contributions in percentage points that add up, with the base, to the probability used:
  `{ base: 0.11, factors: [{ key: 'soccer.why.finishing', pp: 3.2 }, ...], p: 0.142, made: true }`. The UI shows them
  in "Why that shot?" / "Why that play?" the way basketball does. Never show a number the engine did not use.
- **Fit matters.** A player out of position (a keeper up front, a lineman at receiver) must perform clearly worse.
- **High-school rules (WIAA / NFHS).** Football: four 12-minute quarters, 11 a side, 4 downs to make 10 yards,
  kickoffs, punts, field goals, PAT kick (1) or run/pass (2), safeties, 3 timeouts per half. Soccer: two 40-minute
  halves, 11 a side, substitutions at stoppages, yellow/red cards, corners, free kicks, penalties; a playoff tie goes
  to two 5-minute golden-goal overtime periods (WIAA's postseason; the owner's decision of 2026-12-25, ten before),
  then penalty kicks. Cite the rule in a comment where a number comes from one.
- **No pay-to-win.** Every edge in a match comes from ratings, fitness, morale and the coach's choices.

## The interface each sport exports (`src/sports/<sport>/engine.js`)

```js
/** Team in: from the save (the Kangs) or generated (an opponent). Ratings 0–100. */
// { name, short, side: 'home' | 'away', rating, players: [{ id, name, number, pos, ovr, attrs: { ... }, energy, morale }] }

export const SPORT = 'soccer' | 'football';
export const RULES = { ... };                 // periods, period length (s), roster size, on-field count, positions, timeouts…
export const TACTICS = { ... };               // the coach's choices, each with the numbers it changes (like E.PLAN_FX)
export function makeOpponent(name, rating, seed) -> team      // a full, deterministic roster for a rating
export function createMatch({ home, away, seed, tactics, playoff }) -> m
export function step(m) -> event              // advance one event (soccer: one phase of play; football: one snap)
export function isOver(m) -> boolean
export function simTo(m, stop) -> event[]     // step until stop(m, event) is true or the match is over
export function simToEnd(m) -> event[]
export function setTactic(m, side, key) -> void
export function substitute(m, side, outId, inId) -> void        // soccer; football may rotate or no-op
export function callTimeout(m, side) -> void                    // football; soccer may omit
export function result(m) -> { home, away, winner: 'home'|'away'|null, shootout?, stats: { team: {...}, players: { [id]: {...} } }, keyMoments: event[] }
```

`m` holds at least: `{ sport, seed, seedStart, clock: { period, sec }, score: { home, away }, events: [], tactics: { home, away }, stats, over }`.

Football's defensive call (e.g. blitz / zone / prevent) and soccer's pressing level and line height are tactics the
coach sets for the opponent's possessions too, so the player always has a say on defence.

### An event (what the live view, play-by-play, box score and "Why" read)

```js
{
  n: 41,                                   // index in m.events
  clock: { period: 2, sec: 1312 },          // seconds left in the period (football) or elapsed in the half (soccer)
  side: 'home',                             // the team in possession / acting
  kind: 'shot' | 'goal' | 'pass' | 'tackle' | 'save' | 'foul' | 'card' | 'corner' | 'sub' | ...   // soccer
      | 'run' | 'pass' | 'sack' | 'punt' | 'fg' | 'pat' | 'kickoff' | 'turnover' | 'td' | ...     // football
  text: { key: 'soccer.pbp.goal.1', params: { name: 'J. Ortiz', min: 67 } },
  players: [12, 7],                         // ids involved (scorer, assist / passer, receiver)
  score: { home: 1, away: 0 },              // after the event
  chance: { base, factors, p, made },       // when a chance was resolved (see Explainable)
  path: [{ x, y, t, a }],                   // for the 2D field: ball points in field units with time (s) and action
  // football extras: down, toGo, yardLine (0–100 from the acting side's own goal), gain
  // soccer extras: xg, zone
}
```

Field units for `path`: soccer pitch 0–100 long × 0–100 wide, `home` attacking left→right; football 0–100 yards goal
line to goal line from the acting side's own goal, y 0–53.3 across. A football play's `path` ends where the next
snap's line of scrimmage is (a test checks it).

## Acceptance (each sport's tests)

- Determinism: same seed → identical `events` (deep-equal); different seeds differ.
- Realism over 2,000 seeded matches between equal teams (state the measured numbers in the test):
  - Soccer: goals per team 1.1–1.9, shots per team 8–16, regulation draw rate 18–32%, a +10 rating edge wins ≥ 55%.
  - Football: points per team 17–30, total snaps 110–150, a +10 rating edge wins ≥ 65%.
- Upsets stay believable over 1,000 seeded seasons: a team rated 15 below wins 10–25% of meetings.
- Every tactic measurably changes what it says it changes (a test per tactic).
- Every `chance` satisfies `p = base + Σ pp / 100` (within 1e-9) and `0 < p < 1`.
- Every `text.key` exists in `src/sports/<sport>/strings.json` with all 7 locales and the same placeholders. A line
  whose words change with a number (football's yards: "from 1 yard", "from 2 yards") is a block of plural forms,
  `<key>.one` and `<key>.other`, picked by that number when it is shown (`src/i18n` `lineText`).
