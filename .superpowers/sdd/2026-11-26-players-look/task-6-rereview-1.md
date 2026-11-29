# Task 6 re-review, fix round 1 (f04df94..8fc530a)

## Finding verdicts

1. Teammates come over/back faster than a human runs: ADDRESSED. `src/reactions.js` COME (top 4.5 u/s = 4.2 m/s, accel 5.4 u/s^2 = 5.0 m/s^2), `comeTime`/`comeAt` trapezoid profile, `reactionPlace` uses it both ways; delay set to `max(own moment, comeTime(reach) - contact)` so he has time to arrive. Seeded test `tests/reactions.test.js` (all seeded made plays, v4) bounds speed <= 5 m/s and accel <= 6 m/s^2, start/contact/return positions. Report shows RED 11.36 m/s then GREEN. Reported peaks 3.5-3.8 m/s, accel 5.0.
2. Side-bend sign pictures: ADDRESSED. `t6-fix-side-euro-hook.jpg`, `t6-fix-side-steal.jpg`, `t6-fix-side-inandout.jpg` opened: before/after pairs are present, differences are subtle but visible in the hook (take-off lean) and in-and-out. Critique added in `docs/realism-log.md`; no data corrected. The other moves (double cross, hesitation, spin, figure eight) were opened but only described, not committed as pictures.
3. Come-over limited to within 4 units, dunk case tested: ADDRESSED. `MATES = 4` for five, bump and clap (`reactions.js` reactionsV4 `near.filter(m => m.d <= MATES)`); test asserts a dunk with the trailer 5.5 away gives exactly `['flex','hipsBig']`; the dunk with a close mate still gives flex + bump. Sheet dunk row uses `contest: 'tight'`.

## New breakage in the fix diff

None Critical or Important.
- Minor: the speed test uses static end-of-play positions. In `playback.js` (`reactionPlaces`, lines ~354-361) `wanted` moves with the run to the other end in the transit, and `reactionPlace` applies the share w to the current line length, so the drawn speed there is the run plus the offset and was not measured.
- Minor: only 2 of 24 seeded made dunks now get a bump (reported by the implementer; follows from the ruling).
- v1-v3: the fix touches only v4 reactions (`reactionsFor` v4 branch, `reactionPlace` reached only for `comes`), the test script and docs. The trace claims (all 22 differ via idle, control identical) are reported, not re-run.

## Out-of-scope observations

0 new (the earlier ledgered minors stand).
