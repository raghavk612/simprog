# Task 8 report: banners in the gym

Status: DONE_WITH_CONCERNS (see Concerns: the title jib never faces the banner wall)

## What I built

- `src/banners.js` (new, pure: no DOM, no Three):
  - `gymBanners(s) -> { id, text, year }[]`, in this order, at most `BANNER_MAX = 6`:
    - `champion`: `s.champion === true`. The text is "State champions" at Varsity and "Champions" at JV and C Team.
    - `record`: the regular season is complete (`results.length >= seasonPlan(s).cut`) and its wins are at least
      `seasonPlan(s).need`, the engine's qualifying gate (no number repeated). The text is "11–3 regular season".
    - `rivalry`: every game that `gameStakes(s, i)` tags `rivalry` has been played and won, and there are at least two.
      The text is "Swept Juanita" (`RIVAL` from stakes.js).
  - `seasonYear(s)`: the save's season in the season page's format, "2026–27" (equal to `kangs.json` `season`). It is
    built from the first and last schedule dates, so it follows the save rather than the data file. It is '' when the
    dates cannot be read.
  - `bannersKey(list)`: the cache key, built from id, text and year.
  - An old save, a season under way, or nonsense input gives `[]`, and no mesh is added. Goals get no banner.
- `src/arena/gym.js` `hangBanners(list)` plus `BANNER_SLOTS`:
  - All banners are one merged `BufferGeometry`, one quad per banner, with one `CanvasTexture` atlas (320 px a cell, so
    six cells are 1920 px wide) and one `MeshBasicMaterial`. That is one draw call for any number of banners.
  - The UVs are inset by 2 px so filtering never bleeds into the next cell.
  - The gym rebuilds only when the key changes. It then disposes the old texture, geometry and material and removes the
    mesh. An empty list leaves no mesh. Nothing runs per frame.
  - Webfont redraw follows `textTexture`'s pattern (`this.texts`, removed on dispose).
  - Colours come from `KITS.home` in kits.js: dark purple with gold (`accent`) bands and white `ink`. The champions
    banner is gold with `scriptLine` lettering.
  - Placement: the -x end wall, above the baseline stand, to the right of the LAKE WASHINGTON KANGS sign, at z -10,
    -12.4 and -14.8, and y 6.5 at 2 x 2.8, the same size and height as the KANGS 2023/24/25 banners. They read as a
    continuation of that row, which turns the corner (see close-high.png).
  - Slots 4 to 6 (z 10, 12.4, 14.8) are on the sign's near side. One season can earn only 3 banners, so these are not
    reachable today.
- `src/arena.js` `update(s)` calls `this.hangBanners(gymBanners(s))`. `update` runs on every render (save load, result,
  language change), and the key check makes repeat calls free.
- i18n: `banners.state/title/record/rivalry` added to all 7 locales with `scripts/i18n-set.mjs`, with the placeholders
  `{{w}}`, `{{l}}` and `{{opp}}`.
- The existing KANGS 2023/2024/2025 banners and the YOUR SEASON banner are not touched.

### Placement decision

The first version used the +x end wall. Screenshots showed that no game camera faces it: the broadcast, court and auto
cameras sit at +x/+z looking toward -x/-z. Continuing the far wall's row past YOUR SEASON would put the banners behind
the scoreboard. The -x wall beside the sign is visible on the court and broadcast presets and, at moments, in the Auto
director's wide shot.

## Tests

`tests/banners.test.js` (7 tests):
- none for a new season, an old save without results, or bad input
- the year matches `data.season`, plus other date cases
- record at exactly the gate for c, jv and varsity, none one win short, none before the regular season ends
- the rivalry sweep, and no sweep with one rivalry loss or a rivalry game still to play
- the champions banner first, with its level text
- an eliminated run keeps the record banner and gets no champions banner
- `bannersKey` stability
- the gym method, with a stub canvas document:
  - empty: no mesh
  - three banners: one mesh with 4 x n vertices and one canvas
  - the same list five more times: no new canvas
  - a changed list: a new canvas, the old texture and geometry disposed, the mesh removed
  - nine banners: capped at 6
  - `BANNER_SLOTS.length === BANNER_MAX`
  - back to empty: removed

### TDD evidence

- RED: `node --test tests/banners.test.js` failed 4 of 7.
  - The record, sweep and champion text tests failed on the missing i18n keys.
  - The gym test failed with `gym.hangBanners is not a function`.
  - Deviation: `src/banners.js` was written just before the test file, so 3 of the pure tests passed on the first run.
- GREEN: `node --test tests/banners.test.js tests/arena.test.js tests/i18n.test.js` passed 22 of 22, then 9 of 9 after
  the slot assertion.
- Full suite: `npm test` passed 1149 of 1149, with 0 failures. `npm run format:check` passed.

## Performance (`npm run perf`)

The full matrix (laptop and retina, repeat 2) did not finish within 40 minutes on this machine's software GL
(SwiftShader, about 1 to 2 s a frame). I ran `--configs laptop --repeat 1`:
- before: dist built at e90b0a4, `docs/perf/banners-before.json`
- after: `docs/perf/banners-after.json`

| laptop | title ms (before → after) | title dc | live ms | live dc |
|---|---|---|---|---|
| high | 1493 → 1497 | 432 → 432 | 1752 → 1867 | 699 → 699 |
| medium | 756 → 765 | 297 → 297 | 836 → 844 | 408 → 408 |
| low | 171 → 174 | 76 → 76 | 168 → 166 | 168 → 168 |

- Draw calls are identical because the perf fixture save (one game played) has no achievements, so no banner hangs.
- The frame time differences are software-renderer noise.
- The replay scene measured 0 draw calls in both runs, so this harness does not reach it here. That is the same before
  and after.

Banner cost measured directly, by `renderer.info.render.calls` for one frame with the banners mesh visible and then
hidden:

| view | with banners | without |
|---|---|---|
| High, court camera, 3 banners | 720 | 718 |
| High, Auto during a play, 1 banner | 708 | 706 |
| Low, court camera, 3 banners | 174 | 173 |
| Low, Auto during a play, 1 banner | 170 | 169 |

At High the extra call is the broadcast look's second pass. Low shows the same banners; they are already one call, so
I did not make a plainer variant. Downloads are unchanged, and the main chunk grew 2 kB.

## Golden / trace

- `tests/golden.test.js` is green as part of `npm test`.
- Banners change no play state: they are a static mesh that `frame()` never touches.
- Trace: I ran `node scripts/arena-trace.mjs --size 480x300 --frames 0.5` with one shared `--fixture`, first at e90b0a4 (a detached worktree) and then at HEAD with `--compare`. The result was 32 scenes and 17444 frames, "identical: every frame of every scene". The trace fixture has no achievements, so this proves that the code path leaves play state unchanged; it does not cover a gym with banners hanging. The banners are a static mesh that `frame()` never reads.

## Looking at it

Screenshots are under `/home/claude/wt/realism/ui-shots/banners/` and are not committed. They were made by a throwaway
Playwright script, `scripts/gym-harness.mjs` helpers, a dev server and Chrome.

| shot | High | Low |
|---|---|---|
| title, finished JV seed 25 (champion + 10–3 + sweep), real jib, three moments | `title-high-1/2/3.png` | `title-low-1/2/3.png` |
| same save on the court preset | `court-high.png` | `court-low.png` |
| close look at the wall | `close-high.png` | `close-low.png` |
| live play staged with `arena.play` on the Auto camera, mid JV seed 1 at the run (record banner "11–2 regular season") | `game-high.png` | `game-low.png` |

What I checked in them:
- The banners read clearly: "CHAMPIONS 2026–27" in gold, "10–3 REGULAR SEASON", "SWEPT JUANITA".
- They sit level with the KANGS 2023 row and the LAKE WASHINGTON KANGS sign, with no clipping into the corner.
- The record banner's two lines come out smaller than the others because "REGULAR SEASON" is long. It is legible in
  the close-up.
- No page errors.

## Files

- `src/banners.js` (new)
- `src/arena/gym.js`
- `src/arena.js`
- `src/i18n/locales/{en,es,fr,hi,it,ja,zh}.js`
- `tests/banners.test.js` (new)
- `docs/perf/banners-before.json` and `docs/perf/banners-after.json`

## Self-review

- `BANNER_MAX` is also enforced inside `hangBanners`, not only in `gymBanners`.
- Unrelated formatting that `npx prettier --write src` applied to two README files was reverted.
- The `GAP` constant was removed when the slots replaced it.

## Concerns

1. **Title screen:** the title jib (`titlePath`) never faces the -x end wall, so the banners do not show on the title
   camera; three moments were checked. It does not show the far wall's KANGS banners for long either. Making them
   visible on the title would mean a wall the jib looks at, like the far wall near ALWAYS RISING, but the scoreboard and
   the office corner leave no room for a row there. That is a placement or design call for the controller.
2. **"A game" shot:** the game shot staged a recorded play with `arena.play` on the title page with the UI hidden, not
   through the Game day UI. The harness `toGame` path landed on the hub with the mid-season save.
3. **Perf scope:** perf ran on the laptop config only with repeat 1, for time on software GL. The perf fixture shows no
   banners, so the banner cost comes from the direct with/without counts above.
4. **Wording:** the JV and C Team champions text is plain "Champions". The game calls that run "Title run", and I did
   not want to name a real tournament. The translations of the four new strings are mine.
