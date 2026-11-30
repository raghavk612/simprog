# Follow-up batch 2 re-review (fix round, 00760a7..1cfc28b)

### Finding Verdicts

1. **Suite time target missed** — ADDRESSED (judged against the ruling: accepted at about 58 s, runner concurrency unchanged, no bound loosened).
   - `package.json` `"test": "node --test tests/*.test.js"` is untouched, so the runner's concurrency is unchanged.
   - The store of simulated plays (`tests/motionStore.js`, `src/basketball.js:1315,1490,1597`), the `sendsOver` skip (`tests/comeover.test.js:52`) and the allocation-free `runApart` (`src/motion.js`) are the time savings.
   - Report: per-file before/after table, and `npm test` 58.1 s warm / 59.7 s cold (52f7d07), 58.8 s at 1cfc28b.
   - No suite bound was loosened. The comeover bounds (jump, p99, 5 m/s, 6 m/s², left < 0.02, leftDrawn < 0.3) are unchanged. `apart >= 0.25` was replaced under the Important 2 ruling.
   - The slow-motion test's cross-speed check was reformulated: see Minor 1 below.

2. **Bodies pass into each other in the v4 run, and the floor is set at the measured value** — ADDRESSED (judged against the two-tier ruling).
   - The bounds are as ruled, both taken from body size. `tests/transit.test.js:13` sets `BODY = 0.5`. `closeness()` at `:83` counts consecutive game time (the sum of `frameDt`) for every pair, come-over bodies included, against two tiers:
     - hard: below 0.5;
     - soft: below `allow - 0.02`, where `allow` is SPACE.min or the reaction's PAIR gap (recorded in `tests/playbackHarness.js` `partners`).
   - Assertions:
     - hard bound at 1×: `S.body[1] <= 0.1` (`:178`);
     - soft bound at 1× and 4×: `S.space[speed] <= 1.0` (`:179`);
     - hard bound at 4×: a node:test `todo` subtest (`:181-190`). Its limit is still 0.1, it calls `st.diagnostic(body(4))`, and the todo reason names the joint planner.
   - The new check is stricter than the old one: it no longer exempts the next play's contacts or the handler/defender pair.
   - I confirmed the todo by running it myself: `KANGS_MOTION_STORE=0 SHOW=1 node --test tests/transit.test.js`.
     - Output: `not ok 1 - at 4x, closer than a body width for at most 0.1 s in a row # TODO a joint planner ...` and `# closer than a body's width for 0.333 s (4x dunk/made 1-6 f659)`, then `pass 2, fail 0, todo 1`.
     - Measured: 1× body 0.067 s, space 0.45 s; 4× body 0.333 s, space 0.80 s.
   - Nothing hides a failure. The todo is the only non-asserted bound, and it prints its value and the error in every run.
   - Docs: `docs/motion-log.md:457-486` ("Spacing in the run") states:
     - the two bounds and where they come from;
     - the 4× gap (0.333 s, pair 1-6);
     - its cause (runApart never plans come-over paths, and keepApart's paced push shoves the crossed body into a third);
     - the three 1×/4× input differences;
     - the joint planner as the fix.

3. **Start-spot guarantee fails when a come-over rides a fast trip** — ADDRESSED.
   - `src/arena/playback.js:233-241` hands each come-over teammate's trip an `offset`, `comeOverPath` (`:272`), which replays `reactionPlaces`' cap and `comeStep`.
   - `src/motion.js:370` `runKeeps` holds trip plus offset to `TRANSIT.carry`/`carryAccel` (9 m/s, 11 m/s², `:238`), under the follower's 9.3 / 11.5.
   - The failing seeds are pinned in `tests/comeover.test.js:120-142` (pool 253 and 270). The report shows them RED on 00760a7 (0.911 and 0.520 behind his run) and GREEN.
   - The report also shows `PLAYS=160` output with every bound holding (leftDrawn 0.0022).
   - The batch-1 comment is restored at `:58`, and the `.superpowers` path is gone.
   - `transit.test.js:180` `gap < 0.02` still holds: I measured 0.00003.

4. **`runFits` jumps to an 8.4 s run when anyone starts faster than plan** — ADDRESSED.
   - `src/motion.js:251-252` caps the trip's set-off speed to `TRANSIT.plan` inside `runAt`. Every evaluation (`runKeeps`, `runApart`, the drawn run) sees the same capped trip, and `paced` absorbs the braking.
   - Unit test: `tests/transit.test.js:193` (v0 = 8.6, 9.0 and 9.3 m/s, each within 0.3 s of the run at 8.3).
     - Report RED: `from 8.6 m/s: 8.40 s against 5.83 s at 8.3`.
     - GREEN: confirmed in my run.
   - 5.84 s for a 30-unit trip from rest to rest is the geometric minimum: 1.5·30 / (T - 0.8) ≤ 8.93 u/s.

### New Breakage in the Fix Diff

**Critical:** none. **Important:** none.

Minor:
1. **The slow-motion test no longer pins the run's length across frame rates.** `tests/comeover.test.js:173-189`.
   - The old check was `|game(slow) - game(full)| <= 0.1`. The new one checks that each run lasts its own planned `dur` to two frames.
   - The new check still catches the clock bug: the report shows it RED on the old clock (1.300 against 5.199 planned).
   - But it no longer checks that slow motion and full speed plan the same run. The report says the plans now differ by 0.1-0.2 s, because `comeOverPath` starts from the come-over state, which is integrated frame by frame.
   - Related: the `runFits` header (`src/motion.js:394`) still says "the same run at any playback speed, whatever frame it starts on". That is no longer true for runs with a come-over.
   - Suggest: keep a looser cross-speed bound (for example 0.25 s), and correct the comment.
2. **`tests/motionStore.test.js` is close to a tautology on a warm store.**
   - Importing `pack`/`unpack` from `./motionStore.js` also installs the store. On a warm run, `B.motionOf(clip)` returns `unpack(file)`, and the test only checks that a second round trip is stable.
   - It checks real fidelity (NaN, -0, undefined, Map) only on a cold store. CI is always cold, because `npm ci` recreates node_modules.
   - Suggest: compute `m` with the store off (`setMotionStore(null)` around the call), or move pack/unpack into a module with no side effect.
3. **`codeHash()` runs outside the `try`.** `tests/motionStore.js:53`.
   - An unreadable `src/` path aborts every test file that imports the store, instead of falling back as the comment at `:80` promises.
   - Example causes: a URL-encoded `.pathname` with a space in the checkout path, or a Windows drive path.
   - The same `.pathname` pattern already exists elsewhere (`tests/kitTopology.test.js:73`, scripts), so this is low risk. Moving the call inside the `try` costs nothing.

### Named-risk checks

**The on-disk store**
- **The game and the build cannot use it.**
  - `setMotionStore` is called only in `tests/motionStore.js`, and nothing under `src/` or `scripts/` imports that file. `motion:qa` and `trace` therefore run without it.
  - With `STORE = null`, `motionOf` is byte-identical: `stored` is null, `?? simulatePlay(...)` runs as before, and `STORE?.set` is a no-op. Vite builds from `src/`.
- **It cannot feed a wrong result.**
  - Entries are keyed by `playKey`, the same key the in-memory `MOTIONS` cache already trusts, under a hash of every `.js/.mjs/.json` file in `src/` plus the Node version.
  - playsim, ballsim, choreo and basketball import only from `src/`, so no outside dependency escapes the hash.
  - `sim` and `ball` are always stored together, so a hit never calls `simulateBall`. `sim.authoredAt` (functions, which JSON drops) is read only by `simulateBall`'s closures.
  - Writes go to a temporary file, then a rename (atomic). A failed read or parse returns null and the play is computed again.
  - `m.ms` drops to about 0 on a hit. Its only check (`tests/playsim.test.js:86`) runs in a file that does not import the store.
- **GitHub CI** (`pages.yml`: `setup-node cache: npm` caches ~/.npm, then `npm ci`):
  - `node_modules/.cache` never survives between runs, so CI is always cold and `mkdirSync` creates the folder.
  - If the folder cannot be written, `set` swallows the error, and if `mkdir` fails the store is never installed. Either way it is only slower.
  - The retry step (`npm test || (... && npm test)`) runs warm, on the same src.
- **Observation: the cache is shared between checkouts.**
  - Here `node_modules` is a symlink to `/home/claude/simprog/node_modules` (48 MB, 502 entries now).
  - Worktrees whose src differs delete each other's store folder on every import. That makes runs slower, never wrong: the misses are computed again, and writes into a removed folder fail and are swallowed.

**The comeover skip**
- **Pool and plays are unchanged.** The pool is drawn from `L.rng(11)` before any skip, and the last test still draws `later` from `r` whether or not it runs. `sendsOver` calls `reactionsFor` exactly as `resolvePlay` does for v4 (`playback.js:346-347`), and `comes` is `role === 'mate'`, so `sendsOver` false means nobody can be sent over.
- **Probe** (scratch script, not committed): over the same pool(96), each of the 45 skipped possessions run in full produced no `comes` on any frame. In the last test, each of the 7 skipped possessions left no `userData.come` at the end.
- **Counts are unchanged.** Test 1 still picks the same 24 plays, because `S.plays` only counts possessions with mates. `keptAt1`'s skip on `plays[0]` is exact: play 1's reactions cannot start before `toNext` stops.

### Out-of-Scope Observations
- The fix keeps `comeOverPath` an approximation of what is drawn:
  - It reads the partner's trip without his detour or keepApart, because `runFits` runs before `runApart`.
  - It omits the `fresh` flag that `reactionPlaces` passes to `comeStep`.
  - The PLAYS=160 and pinned results show it is good enough. The joint planner (batch 3) is where it should become exact.
- The previous review's Minors are deferred in the ledger.
  - Minor 3 (the .superpowers path in a test comment) is now resolved by the restored comment at `tests/comeover.test.js:58`.

### Verdict
**Fix round:** All findings addressed, no new Critical/Important breakage. Three Minors, listed above.
