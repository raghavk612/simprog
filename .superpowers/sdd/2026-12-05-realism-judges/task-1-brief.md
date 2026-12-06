### Task 1: Fouls, free throws, turnovers and the clock in the sim

**Files:** Modify `src/engine.js` (`blankLine`, `STAT_KEYS`, `makePlay`, `possession`, `finish`, `TUNING`), `src/basketball.js` (`describePlay` for new outcomes). Test: `tests/rules.test.js` (new), `tests/engine.test.js` (update the shooting-line band test).

**Interfaces — Produces:**
- Box line fields: `pf`, `fta`, `ftm` added to `blankLine()` and `STAT_KEYS`.
- On each play: `foul?: { by: id|null, name: string, kind: 'shooting'|'bonus'|'common' }`, `ft?: { att: number, made: number }`; `outcome` may also be `'turnover'` with `to: 'pass'|'travel'|'shotclock'|'offensive'` (an offensive foul is a turnover and a personal foul on the shooter). `points` includes free throws made.
- On `s.match`: `fouls: { home: number[], away: number[] }` (team fouls per period, index 0–3 plus overtime periods sharing index 3), `pf: { [playerId]: number }`, `clock: { period: number, sec: number }` (seconds left in the period; period 1–4, 5+ overtime of 240 s), `shot: number` (shot clock seconds used on the last home possession).
- `teamFouls(m, team) -> number` and `inBonus(m, team) -> boolean` exported from `src/engine.js` (the defending team's fouls decide the bonus of the other).
- A player with `m.pf[id] >= 5` takes no more shots and defends no more (excluded from shooter/helper/defender picks); `m.out: id[]` lists them.
- Foul trouble: a Kangs player with `pf >= 3` before the 4th quarter or `pf === 4` is picked as shooter/defender with half weight.

- [ ] Write `tests/rules.test.js`: (a) the realism bands from Global Constraints over 40 seeded games per level (rookie, standard, elite); (b) bonus: after the defending team's 5th team foul in a period, a `common` foul yields `ft.att === 2`, before it yields no free throws; fouls reset at periods 2, 3, 4, and overtime shares period 4's count; (c) and-one gives `ft.att === 1`, a missed three's shooting foul `ft.att === 3`; (d) a player reaching 5 fouls never appears again as shooter or defender that game; (e) the clock: `m.clock` starts `{period:1, sec:480}`, reaches period 2 after possession 16, and an overtime period is 240 s; (f) an old save's `match` without `fouls/pf/clock` finishes a game.
- [ ] Run `node --test tests/rules.test.js`; expect failures (no fouls yet).
- [ ] Implement in `makePlay`/`possession`. Foul and turnover chances are new `TUNING` entries (`foulShooting`, `foulCommon`, `turnover`, `ftBase`) tuned to the bands; free-throw percentage from the shooter's skill (Kangs) or `opp.rating` (visitors), mid-60s on average; possession length 8–28 s seeded, a shot-clock violation when it would exceed 30 s. The clock advances so 16 possessions fill a period (scale the seeded lengths per period so the period ends at 0). Keep 64 possessions plus 5-possession overtime blocks as today.
- [ ] Add commentary for fouls, free throws and turnovers in `describePlay` (keys via `scripts/i18n-set.mjs`, all 7 locales).
- [ ] Update `tests/engine.test.js`'s shooting-line band test to the new bands; run `npm test` and `node scripts/balance.mjs`; difficulty bands hold.
- [ ] Commit: `feat: fouls, free throws, turnovers and a real clock (WIAA rules)`.

