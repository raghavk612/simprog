**Status: DONE_WITH_CONCERNS**

**Commits** on `closeout-shot`, each fetched and pushed. None touch main and none were force pushed.
- 9500a57: harness for the close-out, plus the drill exposes `S.cast` and a dev-only spot override.
- 190063b: new `src/drillcloseout.js` (rules, spots, shot timing, camera) and `tests/closeout.test.js`.
- 895fcf2: the drill uses the jump shot and the straight-on camera; rig tests; the canvas label in all 7 languages.
- ce3318d: the harness can play with reduced motion.

(630de3d, "ledger, spot ruling", is the coordinator's own commit in between.)

**Tests:** `npm test` reports `# tests 695`, `# pass 695`, `# fail 0`. tests/engine.test.js passed too; it only fails `format:check`, as it does on main. `npm run build` passes. `format:check` flags only tests/engine.test.js. `npm run check:ui` found no problems. tests/clothFit.test.js did not fail under load.

**Concerns:**
1. **Ruling D costs variety.** The close-out now uses top and both slots only, so every run plays the same three spots in a shuffled order (it was 3 of 5). If the owner wants the wings back, the fallback is option A (a camera behind the shooter down his line) for the wings only. From a wing that shows the board about 62° off square, which is the look he complained about.
2. **At the slots the board is not square.** The camera stands about 19° round from the board's centre line, so the board is 17–19° off square and the camera looks 14.7° off the shooter's line. Both are inside the bounds you set, but the board reads slightly angled there. At the top of the key both angles are 0°.
3. **The shooter is smaller than the old view showed him.** The camera has to fit the backboard, his feet and the floor ring in one picture, so it sits 32 ft behind him with a 30° lens; he stands about 130 px tall in the 1280×800 stage. I searched camera distances of 20–32 ft: moving closer forces a wider lens, and he only grows about 10%. The defender also comes toward the camera now, so he is small at the start and, at the top spot, mostly hidden behind the shooter once he arrives. His run and raised hands stay visible, and he never covers the rim (tested).
4. **There was no pump-fake to keep.** The old code only had a comment saying the shooter pump-fakes after an early close-out; nothing animated it. An early press only delays the release (`st.TR`). I did not add one. What happens now: if the press lands while he is in the dip, he eases back up and waits, then shoots at the delayed release.
5. **From behind, the follow-through still reads as two raised arms.** This is the same shared shot the shooting drill's reviewers flagged.

---

## Report

### What changed and why

**1. `src/drillcloseout.js` (new, no Three.js or DOM).**
- **The rules moved here unchanged:**
  - `pressVerdict(rt, rd)` gives the verdict and the release time; an early press delays it to `max(catchT+0.85, rt+arrive+0.75)`.
  - `launchKind(verdict, round)` picks block, miss or made.
  - `shotResult(kind, spot)` gives the flight of a short miss or a make.
  - `endRound(...)` gives the score and whether the drill is done.
  - None of the verdict or score functions takes a spot.
- **Spots:** `SPOTS = ['top','slotL','slotR']`. `closeoutSpots(shuffle)` still shuffles all five spots and keeps those three, so it makes the same 4 random draws as before and nothing that draws after it moves.
- **Shooter timeline:** `shooterAt(rt, {catchT, TR})` returns the phase:
  - pass: the hands show a target;
  - hold: the jab bob;
  - dip: 0.4 s, the bob fading out;
  - rise: let go at `TR − RISE`, ball released at `TR`;
  - after.
- **Camera:** `closeoutCamera(spot)` sits 32 ft behind the shooter at 10 ft high, turned at most 19° round from the board's centre line, looking at 70% of the way from him to the rim, 3.5 ft up, with a 30° lens. `minAspect` is 1.0, so a phone widens the lens. `closeoutView` only tilts the view up toward the ball (12%); it never turns to the side.

**2. `src/drillscenes.js` closeout3d.**
- **The shot:**
  - The shooter is posed every frame with `shotFrame` and `poseShot`. Low and the figure use the figure's own places (`figure: !shooter.athlete`).
  - The dip depth is eased (rate 18/s), so a release delayed mid-dip doesn't pop him upright.
  - Up to the release the frame is clamped at `RISE − 1e-4`, so the ball stays in his hand.
  - At `rt ≥ st.TR` the hand position becomes the launch point. The flight joins it the way shot3d's `launch()` does: the closest point in the first 0.15 s, with the gap fading over 0.14 s. Sounds and events follow the joined flight time.
  - The round still ends on the time since launch, exactly as before.
- **The pass** flies into the hand target that `poseShot` gives, keeping the same arc and spin.
- **The camera:**
  - `st.swung`, `resPos` and `resLook` are removed.
  - Each round cuts to its spot instead of panning, because a pan between spots would pass through angled views.
  - With reduced motion there is no tilt and no tween.
- The stage uses `CO_CAMERA.fov` and `minAspect`. The unused local `RISE` was removed.
- The defender, the ring, the result banners, the block's flight (`toss`) and all timings are unchanged.

**3. Canvas label.** `drill.d3.canvasCloseout` is updated in all 7 locales via `scripts/i18n-set.mjs`. English: "Gym in 3D, seen from behind a shooter, facing the basket, as your defender closes out on him." French uses "votre", matching the rest of that file.

**4. `scripts/drill-sheet.mjs`.**
- `--mode cosheet`: `--press late|hit|early|none`, `--spot`, `--size`, `--zoom N`. It replays the round from its start, because the clock ran while the athletes loaded.
- `--mode coshots`: the drill at 1280×800 and 390×844, dark and light, Low and Medium.
- `--mode colive`: on-time, early and late presses on the drill's own clock (Space, then a button click), plus `--reduced`.
- Close-out output goes to `ui-shots/closeout/`.

### Rulings, with their cost if wrong
- **D (yours):** spots are top and the slots. Cost: variety; the fallback is above.
- **Rounds cut instead of panning.** Cost: if the owner liked the old one-second glide, a pan would break the 15° bound partway through.
- **No pump-fake added** (concern 4). Cost: roughly 30 lines if it is wanted, for example a ball-to-chest fake on an early press.
- **Camera height 10 ft.** At 6 ft the contesting athlete's hands reach the rim's height on screen (rim 0.487 against his reach 0.409, and the test wants a clearer gap). Cost: a slightly more top-down look.
- **Per-spot test bounds:** top 2° for both his line and the board; slots 15° off his line and 20° off square.

### TDD: failing first, then passing
- **The new test file before the module existed:** `ERR_MODULE_NOT_FOUND: Cannot find module '.../src/drillcloseout.js'` (pass 0, fail 1).
- **The rules pin:** the digest `90dc041c…b894` was taken from a verbatim transcription of the old inline code at b3586a4. The new module matches it on the first run.
- **The release test failed at first:** "gone at TR", true !== false, a rounding error in `u` at exactly `TR`. Fixed by making `u ≥ RISE` once `rt ≥ TR`.
- **Camera at the slots failed at first:** "set: 15.8 degrees off his line" (bearing 18°, lookAt 0.7). Then 15.5° at lookAt 0.75 and 15.2° at 0.8. It passes at bearing 19°, lookAt 0.7.
- **Defender-below-the-rim test,** run with the camera at 6 ft: `athlete at top 1.78: rim 0.487, his reach 0.409`. It passes at 10 ft.
- **The old camera's angles, for comparison:**
  - Start view, behind the defender: 175° off the shooter's line; the board 175° (top), 143° (slots) and 113° (wings) off square.
  - Result view (the swing): 57° off his line; the board 57°, 89° and 119° off square.

**Now passing:**
- `tests/closeout.test.js`, 11 tests:
  - the rules pin;
  - no spot in verdict or score;
  - spots and random draws;
  - release at `st.TR`;
  - in hand from the catch to the release, fully dipped at let-go;
  - catch and jab;
  - the camera bound at each spot at every moment, including the flight's tilt;
  - everything in the picture (feet, ball at release, rim, net, board, the green band all round, the defender), desktop and phone;
  - the ball in frame to the rim.
- Two new tests in `tests/drillshotRig.test.js`:
  - on the real figure and athlete, the hand stays on the ball from the catch to `TR` with the bob, worst gap under 0.03 ft;
  - the contesting defender stays at least 4% of the frame below the rim from the drill camera, desktop and phone.
- The shooting drill's tests (drillshot and drillshotRig) are green and unchanged.

### Played through the UI (title → Continue → Prep → Defense card → Run the week), drill clock running
- **Medium:**
  - round 1 on time, pressed 2.286 s (window 2.03–2.47): "Hand up, on time. Contest!";
  - round 2 early, 0.663 s: "Too early: he saw you coming and blew by.";
  - round 3 late, clicked at 2.137 s (window 1.67–1.93): "Too late: he got the shot off.";
  - result 1 of 3, not unlocked. No console errors.
- **Low:** the same verdicts (2.274, 0.658, 2.015 s). No console errors.
- **Reduced motion:** the same verdicts (2.288, 0.678, 2.040 s). No console errors.

### Images (ui-shots/closeout/, not committed)
**Before:**
- `cosheet-medium-late-before.png`, `cosheet-low-late-before.png`, `cosheet-medium-hit-before.png`
- `before-defense-{1280x800,390x844}-{dark,light}-{low,medium}.png`

**After:**
- `cosheet-medium-late-zoom-a2.png`, `cosheet-low-late-zoom-a2.png`: the drill camera, and the same camera with a 2.5× narrower lens.
- `cosheet-medium-early-a2.png` (slotR), `cosheet-medium-hit-a2.png` (slotL, block), `cosheet-medium-hit-390x844-after.png` (phone).
- `after-defense-{1280x800,390x844}-{dark,light}-{low,medium}.png`
- `colive-{0-hit,1-early,2-late}-{after,after-low,after-reduced}.png`

Sheet rows: pass, catch, jab, dip, let go, set point, release, follow-through, landing, ball rising, ball at the rim, result.

**What I saw in the player's view:**
- **Board:** square at the top spot; slightly angled at the slots.
- **The shot, from behind:** the ball comes from the side into his hands, and the set point is above and right of his head. At the release the ball sits apart from the rim. The ball flight stays in frame up to the rim, and the result is visible.
- **Phone:** shows the board, the shooter, the defender and the ring. The old phone view at slotR showed mostly floor.
- **Low:** the figure's ball is clear of its head at the set point and release.

### Commands and timings
- `npm test`: 1 min 5 s.
- `npm run build`: the drill chunk is now 66.97 kB; I did not build the base.
- `check:ui`: 6 min 12 s.
- Time to the first frame (headless, software rendering, shared machine):

| | Low | Medium |
|---|---|---|
| before | 129–152 ms | 167–277 ms |
| after | 149–169 ms | 170–276 ms, one outlier at 447 ms |

Live runs: 299 ms (Medium), 163 ms (Low), 172 ms (reduced motion).

---

**Status: DONE_WITH_CONCERNS**

**Commit:** 07f50c2 on `closeout-shot` ("review round 1: the result banner sits low, clear of the board and the rim"), on top of f1dc1a2. Fetched and pushed. Main untouched, no force push.

**Tests:**
- tests/closeout.test.js + tests/drillshotRig.test.js: `# tests 18`, `# pass 18`, `# fail 0`.
- Full `npm test`: `# tests 696`, `# pass 696`, `# fail 0`.
- `npm run build` passes. `format:check` flags only tests/engine.test.js, as on main. `npm run check:ui` (inside flock): "no problems found".

**Concerns:**
- **On a phone the banner now covers the shooter's lower legs** (and the defender's after an early close-out) for the ~1.6 s the result shows. There is no empty floor on a 4:5 stage between the board, at 23–33% of its height, and the shooter. I chose the board and rim over his feet.
- **Very large text on a phone can still reach the board.** At the 1.8× text-size maximum, a phone banner can wrap tall enough to reach it. The test covers default text, the smallest stages, 1.5× on desktop and 1.25× on a phone.
- **Live screenshots miss the banner under load.** On this machine a page screenshot during the real-time run (`colive`) sometimes lands after the banner has gone. The result evidence therefore comes from a new stopped-clock mode, `coresult`; `colive` now measures the banner and says when its screenshot missed.

---

## Fix report, round 1

### The finding: the result banner covered the board and the rim
- **CSS (src/style.css, after `.d3-banner.bad`):** a new rule `.d3-co .d3-banner { top: auto; bottom: 4%; width: max-content; }`. It adds no new colour or size tokens.
  - `width: max-content` keeps `max-width: 84%`, but stops the centred banner from wrapping at half the stage's width. "Too early: he saw you coming and blew by." now takes 1 line on desktop instead of 2, and 2 on a phone instead of 4. That shortens the banner and covers less of the shooter.
- **Scene:** only the close-out's stage gets the class (`d3-stage d3-co` in drillscenes.js). The shared `.d3-banner` rule is unchanged, and the shooting drill's and the recovery drill's stages don't have the class, so their banners are unchanged.
- **Test (tests/closeout.test.js), "the result banner leaves the board, the rim and the net in sight…":**
  - It reads where the close-out banner sits from style.css: its own rule, otherwise the shared `top: 15%`.
  - It models the banner's height from its font, line count, padding and border, on these stages:
    - desktop 885×414;
    - desktop at its smallest, 391×220;
    - phone 306×383;
    - phone at its smallest, 224×280;
    - desktop with 1.5× text;
    - phone with 1.25× text.
  - The line counts allowed are twice what was measured.
  - It checks the projected board corners, rim and net against that band (2% margin), at every spot and every tilt the camera takes after the ball.
  - **Failing first (old CSS):** `desktop at top: the rim at 24% under the banner (15-26%)`. With the rule disabled to test the final version, it fails with `the board at 28% under the banner (15-37%)`. It passes with the new rule.

### Measured in the browser (stage px, y down)
**Before**, rule disabled, `colive --label r1before`:
- Desktop: banner 62–117 / 62–152 px; board, rim and net 66–122 px of 414. OVERLAP on all three verdicts.
- Phone: banner 57–157 / 57–183 px; board, rim and net 87–128 px of 383. OVERLAP on all three.

**After**, `coresult --label r1`:

| stage | banner | board/rim/net | result |
|---|---|---|---|
| 1280×800 dark medium | 335–397 px | 66–122 of 414 | clear, all three verdicts |
| 1280×800 light low | 335–388 px | 66–122 | clear |
| 390×844 dark medium | 288–358 px | 87–128 of 383 | clear |
| 390×844 light low | 288–358 px | 87–128 | clear |

`colive --label r1` gave the same "clear" for every round at these sizes and themes, with no console errors and the same verdicts as before.

### Evidence (ui-shots/closeout/, not committed)
- `r1-result-{1280x800-dark-medium,1280x800-light-low,390x844-dark-medium,390x844-light-low}-{hit,early,late}.png`: page screenshots during the result, banner showing. I looked at them: the board, rim and net are visible above the banner in all four.
- `r1-colive-*.png` and `r1before-colive-*.png`: from the real-time runs. Some of the 1280 dark-medium ones caught the screen after the banner had gone, as noted above.

### Optional items (all taken)
- **Eased dip:** the easing is now a pure function, `easeCrouch(cur, target, dt)` with `CROUCH_EASE = 18`, in drillcloseout.js, and drillscenes.js uses it. The test "as drawn, the ball is in his hands from the catch to the release…" steps the drawn values at 120 frames per second, with no press and with three early presses (one during the dip, one before it, one before the catch). It checks:
  - the ball is held every frame;
  - it moves less than 0.35 ft a frame;
  - the eased depth at the moment he lets go is above 0.85, deep enough for the ball to start from the shooting pocket.
- **`S.cast` is dev-only** (`import.meta.env?.DEV`), like the spot override. The harness runs on the dev server and still uses it.
- **The rules pin now says its scope:** it hashes drillcloseout.js's functions; the scene's use of them is checked by playing the drill (`--mode colive`).

### Harness (scripts/drill-sheet.mjs)
- **New `--mode coresult`** (`--size`, `--theme`, `--level`, `--spot`): the result of an on-time, an early and a late close-out on the stopped clock. The drill's own timers are held back while it is looked at. It prints whether the banner overlaps the board, the rim or the net.
- **`colive`** takes `--size` and `--theme`, measures the banner the same way, and names its screenshots `<label>-colive-<size>-<theme>-<level>-<round>-<verdict>.png`.

### Timings
- coresult: about 40 s per opening.
- colive: about 40 s per run.
- check:ui: 5 min 52 s.
- npm test: about 65 s.