**Status: DONE_WITH_CONCERNS**

I could not write `.superpowers/sdd/crowd-audio/report.md`. The harness refused the write with "Subagents should return findings as text, not write report files", so the full report follows the contract below. Please save it to that path if you want it on disk.

**Commits** on `crowd-audio`, all pushed, tree clean:
- 0f798fa: the research doc
- 78c367c: crowd logic
- 7775786: synth
- 195313c: engine and the samples script
- 05bc065: wiring the crowd into the game, plus Settings and the 7 locales
- 9c6125c: README
- 204775c: a fix to bed automation
- f82309e: keep the crowd through the last possession; reactions quieter
- 4cfc2f6: `check:ui` now also checks Settings > Sound
- e72448c: the final buzzer uses the right venue; reaction levels retuned

9ca98ea (the brief) was already on the branch when I started.

**Tests:** `npm test` 689/689 pass (36 new crowd tests plus 1 crowd-volume test). `npm run build` passes with no new download files. `format:check` only flags `tests/engine.test.js`, as on main. `check:ui` ran twice with "no problems found"; the second run includes Settings > Sound.

**Concerns:**
1. **Realism is unproven.** I can't hear anything. The bed, reactions, applause and the "DE-FENSE" chant were tuned only from spectrograms. The listening samples are the go/no-go check. If the chant sounds bad, deleting the `defense` case in `crowdReaction` (`src/crowdAudioLogic.js`) turns it off.
2. **The live game check ran in headless Chrome at about 2–7 fps** (software graphics). So 1× covered only a few plays: one roar with applause, the timeout dip, and 4× gating. 64× was checked over whole games. I did not listen to a real watched game.
3. **The frame-time numbers come from that same software-rendering machine** (585 ms frames at medium, 150 ms at low). Medians with the crowd on are 1–2% higher. That is inside run-to-run noise, but it was higher in 5 of 6 pairs, which fits the audio thread competing for 2 saturated cores. A machine with a real GPU should be checked.
4. **Reactions are about 17 dB louder than the old cheer.** A late roar now peaks around -11 dBFS at default volumes; the old cheer peaked at -28. Loudness needs tuning by ear.
5. **Fouls, free throws and and-ones are in the reaction table and tested, but the simulation never produces them,** so they never play.
6. Two 404 console errors show up in dev on every page load. They don't come from the game's page requests (likely the browser's favicon request) and are probably unrelated to this change.

---

# Full report (for `.superpowers/sdd/crowd-audio/report.md`)

## What was built

The audio files are named `crowdAudio*` because `src/crowd.js` already exists: it draws the 3D seated fans. I overwrote it by mistake early on and restored it before any commit.

- **`src/crowdAudioLogic.js`** (pure functions, tested):
  - **Intensity:** `crowdTarget` is home or away floor, plus closeness × time pressure (steepest in the last two minutes), plus scoring runs, plus a big-play spike. Blowouts go quiet.
  - **Bed level:** `nextLevel` picks one of 6 levels with hysteresis of 0.04. `smoothIntensity` uses about 0.7 s attack and 6 s release.
  - **Reactions:** `updateRun`, `decaySpike`, the event table `crowdReaction`, the speed rules `allowedAtSpeed` / `bedAtSpeed`, and `reactionGainDb`.
  - **Variety:** `ReactionPicker` gives a no-repeat window of 3 and a cooldown per kind (cheer 0.9 s, roar 2.5 s, chant 45 s). `layerPlan` varies voice count, 0–250 ms onsets, gain and length.
- **`src/crowdAudioSynth.js`** (fills Float32Arrays at 24 kHz; runs in node and in the worker):
  - **Voices:** a sawtooth plus breath noise through three vowel formant filters, with syllable envelopes, pitch drift, a distance low-pass and a little hiss.
  - **Bed:** 6 levels, each two seamless loops (6.3 s and 8.9 s) joined by a 1.2 s equal-power crossfade, over a layer of crowd noise and room rumble.
  - **Reactions:** cheer, roar (with finger whistles), groan, oooh, aww.
  - **Applause:** 30–55 independent clappers. Each has its own resonance (450–2600 Hz, Q 3–10, lognormal gain), tempo, and moments to join and stop.
  - **Chant:** "DE-FENSE" plus two claps, three times.
  - **Reverb:** a stereo gym impulse with early reflections at 11–70 ms and a 1.1 s / 0.6 s tail.
  - **Levels:** every buffer is normalised per kind and kept under the -6 dB limiter threshold.
- **`src/crowdAudioWorker.js`:** renders the buffers off the main thread. It is bundled inline (`import.meta.glob` with `?worker&inline`), so there is no extra download; the offline cache stays at 123 assets.
- **`src/crowdAudio.js`** (the Web Audio engine):
  - Equal-power crossfades between bed levels.
  - Reactions are layered voices, each with its own gain, pan, attack and length.
  - A **12-voice cap** that counts everything playing, bed loops included. The oldest reactions fade in 40 ms and new ones start after.
  - One shared reverb and a limiter (-6 dB, ratio 20).
  - Bed dips: dialog -8 dB, timeout -6 dB, free-throw hush, and -12 dB at 64×.
  - Each variant is re-rendered with a new seed after 3 plays.
  - Recordings replace synthesized sounds when listed. Time is passed in explicitly, so the samples script drives the same engine offline.
  - In dev, `window.__kangsCrowd.log` records what each event got.
- **`src/crowdAudioRecordings.js`:** `CROWD_RECORDINGS = {}`. How to add a recording, and the CREDITS line each needs, is in `src/ui/README.md` under "The crowd's sound".
- **`src/audio.js`:**
  - Keeps its public API.
  - `startCrowd(info)` now takes game info.
  - Adds `updateCrowd`, `crowdEvent`, `previewCrowd`, and `crowdVolume` in `configureAudio`.
  - Every other sound is unchanged code. The old brown-noise bed is gone; the samples script renders it from eaa10af.
- **Wiring** (`playback.js`, `shell.js`, `dialogs.js`):
  - Every resolved play, quarter end, final, timeout and visitors' possession goes to the crowd with `crowdInfo()`: venue, the score the gym shows, possessions played, `arena.speed`, reduced motion, and whether a dialog is open.
  - `show(..., { crowd: 'dip' })` keeps the crowd on but quieter under the timeout and quarter-break dialogs.
  - Settings > Sound has a Crowd volume slider: default 60%, saved in `kangs_sound`, previews a cheer.
  - New and updated strings in all 7 languages via `i18n-set`.

## Decisions I made (and what each costs if wrong)

1. **Names are `crowdAudio*`.** Cost: a rename.
2. **The crowd supports the venue's team.** At an away game the crowd is the opponents': they roar for their plays and groan at the Kangs', with a few Kangs fans cheering at -14 dB, and the floor is lower (0.22 vs 0.30). Cost: one boolean in `crowdReaction`.
3. **Fixed an old bug.** The old reaction treated the clip's team as the crowd's side, but the clip's team is the offence, so a Kangs turnover got a cheer. Now a Kangs turnover gets an "aww" and a Kangs steal gets a cheer.
4. **Fouls, free throws and and-ones** are in the table but unreachable (see concern 5).
5. **Timeout and quarter-break dialogs dip the bed instead of stopping it** (-8 dB, plus -6 dB for a timeout). Other dialogs still stop it. Cost: remove two `{ crowd: 'dip' }` arguments.
6. **Replays have no crowd.** The old cheer and groan used to play in replays.
7. **"Reduced dynamics" follows the Reduced motion setting,** not "Fewer flashes" (which is about photosensitivity). It halves the swings (the bed stays at level 3 or below), drops spikes, turns roars into cheers, uses 250 ms attacks and slower crossfades. Cost: one line in `crowdInfo`.
8. **Per-sound switches:** `cheer` controls cheer, roar, applause and chant. `groan` controls groan, oooh and aww. `crowd` off means no bed and no reactions. The old `SOUNDS.cheer/groan/crowd` stay in `audio.js` for the API but the game no longer calls them.
9. **Loudness at default volumes:**
   - The middle bed is -42.2 dBFS RMS against the old bed's -43.8. It has more mid-range, so it may sound a little louder.
   - A late roar peaks around -11 dBFS; the old cheer peaked at -28.
   - A home two-pointer gets a small cheer, about 3–5 dB over the bed.
   - Tuning knobs: `FX_TRIM_DB` (-10), `BED_TRIM_DB` (-7), the table gains, and the per-kind dB values in the synth.
10. **The student-section chant is kept but rare:** home gym only, bed level 4 or higher, 1× only, at most once per 45 s, never with reduced motion.
11. **Rendering and memory:** 24 kHz mono buffers; the reverb impulse is rendered at the context's rate because the convolver requires it. Fully rendered, the crowd holds roughly 19 MB (about 9 MB of beds, 10 MB of reactions). Cost on low-memory phones: lower `POOL` from 6.
12. **No pitch shift anywhere,** including the research's suggested 3–5%. Variety comes from seeds and the layer plan.
13. **Intensity uses the score the gym is showing,** not the simulation's score, which is one play ahead.
14. **The crowd stays on through the last possession** (`ui.closingMatch`), and the match's venue is remembered for its final buzzer. Both were bugs the live check found.

## TDD record

**RED, before each module existed:**
- `Cannot find module '/home/claude/wt/crowd/src/crowdLogic.js'`
- `Cannot find module '.../src/crowdSynth.js'`
- Both files were later renamed to `crowdAudio*`.

**Crowd volume setting:** the new accessibility test failed against the old `settings.js` ("not ok 2 - the crowd has its own volume…") and passed after the change.

**Engine tests:** I wrote these after the engine, so I checked them by breaking the code instead.
- With the voice cap disabled, the cap test fails ("15 voices").
- That also caught a real bug: the first cap counted only reactions, and actual overlap reached 16.

**GREEN:**
- `crowdAudioLogic`: 22 tests
- `crowdAudioSynth`: 7 tests. They cover:
  - every level and kind stays under the -6 dB threshold
  - each bed level is louder than the one below
  - the same seed gives the same sound, a different seed a different one
  - the loop seam has no jump and no dip or bump in loudness
  - reactions start and end at rest
  - a roar is longer and louder than an aww; a groan is darker than a cheer
  - applause is spikier than a groan
  - the reverb decays more than 20 dB and its two channels differ
- `crowdAudio` (engine, with a stand-in AudioContext): 7 tests. They cover:
  - speed gating, including the 64× buzzer
  - the voice cap
  - the switches
  - the timeout dip
  - reduced dynamics
  - recordings: none listed means no fetch; a listed one plays at rate 1

## Commands

- `npm test`: 689/689.
- `npm run build`: no new chunks; offline cache 123 assets.
- `npm run format:check`: only `tests/engine.test.js`, as on main.
- `npm run check:ui -- --shots`: run twice, "no problems found".
- I looked at Settings > Sound in desktop dark, desktop light and a 390 px phone (dark). There is no overflow, the slider sits under Master volume, and Done stays the only purple button.

## Listening samples (`ui-shots/crowd/`, not in git)

Render them with `node scripts/crowd-samples.mjs`, which uses the real engine on an OfflineAudioContext in Chrome.

- **Bed levels, 10 s each:**
  - `bed-0-hush.wav`
  - `bed-1-murmur.wav`
  - `bed-2-buzz.wav`
  - `bed-3-loud.wav`
  - `bed-4-roar.wav`
  - `bed-5-frenzy.wav`
- **Each reaction three times, different seeds** (cheer, roar, groan, oooh, aww, applause, chant):
  - `cheer-1.wav`, `cheer-2.wav`, `cheer-3.wav`
  - `roar-1.wav` … `roar-3.wav`
  - `groan-1.wav` … `groan-3.wav`
  - `oooh-1.wav` … `oooh-3.wav`
  - `aww-1.wav` … `aww-3.wav`
  - `applause-1.wav` … `applause-3.wav`
  - `chant-1.wav` … `chant-3.wav`
- **`close-game-last-minute.wav` (30 s):** a tied home game from possession 57; reactions to 7 plays plus the final.
- **The same mid-game events at three speeds, 20 s each:**
  - `midgame-1x.wav`
  - `midgame-4x.wav`: big plays and the quarter buzzer only
  - `midgame-64x.wav`: a quiet murmur and only the quarter buzzer
- **The old sounds, for comparison:** `old-bed.wav`, `old-cheer.wav`, `old-groan.wav`
- `samples.json` holds each sample's peak and what the engine did per event.

Measured levels (RMS / peak, dBFS):

| Sample | RMS | Peak |
| --- | --- | --- |
| old bed | -43.8 | -30.6 |
| old cheer | -49.7 | -27.7 |
| bed-0 | -51.3 | -32.9 |
| bed-2 | -42.2 | -26.8 |
| bed-5 | -33.5 | -19.4 |
| close-game | -31.0 | -11.1 |
| midgame-64x | -51.3 | -23.8 |

## Performance

`npm run perf` keeps sound muted, so it can't show the crowd. Instead I measured a watched game on the built game (1366×768, Watch live at 1×), timing 20 s starting 3 s after tip-off, with the crowd switch off vs on, in alternating runs.

| Graphics | Frame time, crowd off (ms) | Frame time, crowd on (ms) | Long tasks (ms, off → on) | Notes |
| --- | --- | --- | --- | --- |
| Medium | 584, 585 | 591, 593 | 20,447 → 19,537 and 20,503 → 19,679 | — |
| Low | 152, 158, 148 | 161, 158, 151 | about 19,600 both | One crowd-on p99 was 283 ms |

- No requests after tip-off and no audio files in any run.
- The software renderer saturates both cores, so these frame times can't be compared to a 16 ms budget. See concern 3.

## The live game (`npm run dev`, Chrome, title → Continue → Game day → Tip off → Watch live)

- **Before any press:** the crowd engine doesn't exist. The AudioContext is made on the Tip off click and is "running".
- **At tip-off:** the bed starts at level 2.
- **1×:** a Kangs basket got roar×2 plus applause×3. The timeout dialog dipped the bed (`hold` -6, dialog true) and the huddle cleared it.
- **4×:** small and medium reactions were held back (logged as "small at 4x", "medium at 4x").
- **64×:**
  - The bed holds level 1, ducked.
  - Every play was gated except the quarter buzzers: groan×1–2 when trailing, applause when leading.
  - Quarter-break dialogs kept the crowd running with dialog true.
- **Game end:**
  - First run: the final roared after an 11-point loss (fixed in e72448c). Before f82309e the final reaction was dropped entirely.
  - Last run: groan×2 plus applause×3.
  - After that the crowd stopped and nothing was left playing.
- **Settings slider:** moving it to 30% saved `crowdVolume: 0.3` and the readout showed "30%".
- **Errors:** no script errors. Two 404 console messages per load, not from the game's requests (see concern 6).
- **Requests during the game:** only the existing `kangs.json` and opponent image.


---

# Fix round 1 (owner: voices sound like syllables)

**Status: DONE_WITH_CONCERNS**

**Commits:** 547668e on `crowd-audio`, fetched and pushed, tree clean.

**Tests:** `npm test` 690/690 pass, including a new no-speech test and a new gain test. `npm run build` passes, offline cache still 123 assets. `format:check` flags only `tests/engine.test.js`, as on main.

**Concerns:**
1. **Nobody has listened to the new sound yet.** I tuned it from spectrograms and level numbers only. It may read as "noise" or "wind" rather than people; the owner said that is acceptable as long as no voice or vowel pops out.
2. **The difference between a quiet gym and a big moment is now small.** A roar rises about 6–10 dB over the middle bed, and a home two-pointer about 3 dB.
3. **The loudest point is about 11 dB over the old cheer,** slightly past the ~10 dB asked for. In the close-game sample the peak is -16.9 dBFS against the old cheer's -28.2; the loudest 50 ms is +10 dB. Most of that is the top bed level itself (`bed-5-frenzy` alone peaks at -16.9). If it is too loud, lower `BED_TRIM_DB` or the frenzy level.
4. **I did not repeat the live-game browser run.** Since the last full run, only two code paths in the game changed (removing the chant event and the tick guard). The samples script still drove the real engine end to end with no errors.

---

## Fix report

### What I removed
- **Every voice.** No sawtooth source, no vowel table, no formant filters, no syllable envelopes, no shout contours. That code is deleted from `src/crowdAudioSynth.js`.
- **The "DE-FENSE" chant, completely:**
  - its render function
  - the `chant` reaction key
  - the `defense` case in the event table, plus its cooldown, length and speed rule
  - its sound-switch entry and its pool in the engine
  - the visitors'-possession trigger in `src/ui/playback.js`
  - its mentions in the recordings comment and in `src/ui/README.md`

### What replaced it (all in `src/crowdAudioSynth.js`)
- **Bed (6 levels, two seamless loops each, same crossfade seam as before):**
  - Many short, heavily overlapped noise grains: 160 a second at hush up to 820 at frenzy.
  - Each grain is 30–120 ms of white noise through its own broad band-pass (Q 0.7–1.5), centred anywhere between 220 Hz and 1.5–3 kHz. There is no pitch and no two-peak formant pattern.
  - Underneath: a pink-noise mass whose band drifts slowly, plus the room rumble, with a slow rise and fall of overall chatter.
- **Cheer and roar:** pink noise whose band-pass rises (about 600 Hz up to 1.3–1.8 kHz) while the top end lifts as it swells, with a little flutter. Grains inside give it texture. Finger whistles are kept: they are pure tones, not voices.
- **Groan and aww:** the same kind of swell with the band falling (about 900 down to 350 Hz), darker, with a slower attack.
- **Oooh:** the band bends up then down (about 440 → 700 → 380 Hz).
- **Applause:** unchanged (the population of independent clappers).

### Levels
- The engine's reaction trim is now -17 dB (it was -10).
- Reaction gains keep 60% of the table's spread, so small reactions still clear the bed.

### Reviewer's minors I fixed (in `src/crowdAudio.js`)
- The 250 ms tick is wrapped in try/catch, so a failure no longer throws four times a second.
- Browsers without StereoPannerNode (Safari before 14.1) now play the crowd unpanned instead of failing.
- A bed or reaction render that fails 3 times is not asked for again.
- An evicted voice now stops at about 5 time constants of its fade (65 ms); new voices start after it.

The other minors are still open, as deferred in the ledger: about 19 MB of buffers kept after the game, possible clicks when the bed stops during a fade-in, and the wording/comment fixes.

### Tests
- **New speech-catching test (RED, then GREEN).** Every ~85 ms window is checked for peaks: the spectrum is compared with its own average over ±470 Hz, and its flatness between 250 and 1400 Hz must stay above 0.38. The test covers both loops of all 6 bed levels and every swell reaction at 3 seeds. Applause is left out because each clap rings at its clapper's resonance by design.
  - Against the old voices it failed: `not ok 8 - no speech… error: 'bed level 0 part 0: flatness 0.121'` (the voices measured about 0.12–0.3).
  - The new sound passes: the worst window is 0.39–0.51, and most windows are around 0.55, the same as white noise.
- **Kept and passing:** under the limiter threshold, louder level by level, the same seed gives the same sound, the loop seam has no jump or dip, reactions start and end silent, a roar is longer and louder than an aww, groan darker than cheer, applause spikier than the swells, and the reverb decays.
- **New gain test (RED, then GREEN):** a reaction 10 dB down in the table must play no lower than -6.5 dB. It failed with `-10` before the change.
- **Result lines:**
  - Crowd tests: `# pass 37`, `# fail 0`
  - `npm test`: `# tests 690`, `# pass 690`, `# fail 0`

### Levels table (dBFS at default volumes, rendered through the real engine)

| Sample | RMS | Peak | Loudest 50 ms |
|---|---|---|---|
| old-cheer | -49.7 | -28.2 | -38.8 |
| old-bed | -43.5 | -28.9 | -39.7 |
| bed-0-hush | -51.3 | -33.8 | -47.1 |
| bed-2-buzz | -42.5 | -27.5 | -39.0 |
| bed-5-frenzy | -33.5 | -16.9 | -29.7 |
| cheer-1 / -2 | -42.5 / -43.1 | -22.7 / -23.5 | -34.9 / -35.2 |
| roar-1 / -2 | -42.4 / -41.5 | -22.7 / -22.5 | -35.2 / -34.3 |
| groan-1 / -2 | -45.0 / -43.7 | -23.0 / -23.2 | -35.3 / -35.0 |
| oooh-1 / -2 | -44.6 / -44.0 | -21.2 / -22.7 | -34.5 / -34.8 |
| aww-1 / -2 | -47.2 / -47.2 | -23.1 / -24.4 | -36.3 / -35.9 |
| applause-1 / -2 | -47.1 / -46.2 | -25.0 / -23.6 | -40.9 / -39.1 |
| close-game-last-minute | -33.7 | -16.9 | -28.8 |
| midgame-1x | -38.0 | -20.3 | -32.7 |
| midgame-4x | -38.3 | -19.5 | -33.1 |
| midgame-64x | -54.6 | -28.2 | -44.9 |

The single reaction samples are played at full gain on silence. Each one peaks 3.5–7 dB over the old cheer's peak.

### Samples in `ui-shots/crowd/v2/` (not in git)
- `bed-0-hush.wav`, `bed-2-buzz.wav`, `bed-5-frenzy.wav` (10 s each)
- `cheer-1.wav`, `cheer-2.wav`
- `roar-1.wav`, `roar-2.wav`
- `groan-1.wav`, `groan-2.wav`
- `oooh-1.wav`, `oooh-2.wav`
- `aww-1.wav`, `aww-2.wav`
- `applause-1.wav`, `applause-2.wav`
- `close-game-last-minute.wav` (30 s)
- `midgame-1x.wav`
- Extras: `midgame-4x.wav`, `midgame-64x.wav`, `old-bed.wav`, `old-cheer.wav`, `old-groan.wav`, and `samples.json` (what the engine did for each event)

The engine logs in the samples match the event table and the speed rules. `close-game-last-minute` goes groan, roar + applause, cheer, oooh, cheer + applause, roar + applause, applause, then roar + applause at the final. In `midgame-4x` only the big plays and the quarter buzzer play; in `midgame-64x` only the quarter buzzer.

The previous (voice) samples are still in `ui-shots/crowd/` for comparison.
