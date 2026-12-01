# Crowd audio: a reactive, synthesized gym crowd

Worktree /home/claude/wt/crowd, branch `crowd-audio`, BASE eaa10af (main). Read CLAUDE.md first, then
docs/superpowers/reports/2026-11-30-crowd-audio-research.md (the research this brief follows; its numbers are
untested tuning starting points, not requirements).

## Where things are today

- `src/audio.js`: every sound is synthesized (no audio files). `play(key)`, `preview(key)`, `configureAudio({volume, muted, toggles})`, per-sound switches `SOUND_KEYS` (incl. `cheer`, `groan`, `crowd`), master mute **on by default**. The live-game bed is `startCrowd()`/`stopCrowd()`: looping brown noise, low-passed, with a 0.12 Hz swell.
- `src/ui/shell.js:391`: the bed starts on the game view during a match and stops otherwise. `src/ui/dialogs.js:62` stops it.
- `src/ui/playback.js:117-118`: the only reactions today: home big play or steal → `cheer`; away big play → `groan`.
- `src/settings.js` / `src/settingsDialog.js`: the sound settings (volume, mute, per-sound switches, preview).
- Watched games play at 1×, 2×, 4× and 64× (dev backquote); the arena knows the speed.

## The owner's decision

The owner has no audio files. The research recommends: **improve the synthesized crowd now, built so CC0
recordings can drop in later.** Build that.

## Requirements

1. **Layers** (one module, e.g. `src/crowd.js`, with `src/audio.js` keeping its public API):
   - A **bed** at 5-6 intensity levels, each pre-rendered once (OfflineAudioContext, or a plain Float32Array fill that also runs in node) from several formant-filtered "voice" strands plus low murmur, looped seamlessly (crossfaded seam, two loops of different lengths overlapped, or equivalent). Moving between levels crossfades; it never clicks.
   - **Reactions**: cheer, big roar (three, dunk, and-one), groan, "oooh" (block, near miss), applause (population of independent clappers per the research: short noise bursts through resonant filters with randomised centre/bandwidth/gain), and a short jeer/"aww" for a home turnover. Each is randomised every time (voice count, pitch, onsets staggered 0-250 ms, length), with a no-repeat window and per-type cooldowns, so two in a row never sound the same.
   - A light **student-section** touch at high intensity (e.g. rhythmic clapping or a "de-fense" style two-beat chant made from voice strands), sparing; skip it if it sounds bad.
   - One shared **gym reverb** (synthetic decaying-noise impulse into a ConvolverNode, short to medium) and a **limiter** (DynamicsCompressorNode) on the crowd bus, so nothing peaks suddenly.
   - At most about 12 live voices at once; no AudioWorklet unless you measure a need.
2. **Intensity** (pure, unit-tested function of game state): home/away floor, closeness × time pressure (late and close is loudest), scoring runs (momentum), and big-play spikes; smoothed with fast attack, slow release and hysteresis so it doesn't flutter. It picks the bed level and scales reactions.
3. **Events → reactions** (pure, unit-tested table): made shot, three, dunk, and-one, block, steal, turnover, foul, free throw (crowd hushes a little for the home shooter), timeout (bed dips), quarter-end and final buzzer (applause or groan by result), close final seconds (bed rises). Home and away reactions differ (home cheers for home; a home steal/block is cheered; away scores get a groan or near silence). Wire them where `src/ui/playback.js` reports plays today, with the data the table needs (team, kind, outcome, margin, time left, speed).
4. **Playback speed** (pure, unit-tested): 1× everything; 2× medium and big reactions only; 4× bed plus big reactions only; 64× a quiet steady murmur and no reactions (buzzers may still play). Never pitch-shift or time-stretch.
5. **Settings and accessibility**:
   - Keep the master mute default (on) and the per-sound switches `cheer`, `groan`, `crowd` working (crowd switch off = no bed and no new reactions).
   - Add a **Crowd volume** slider next to the existing volume, saved like the other sound settings, with its strings added via `node scripts/i18n-set.mjs` in all 7 languages.
   - Respect the existing reduced-motion / "Fewer flashes" style preference by lowering crowd dynamics (smaller swings, no sudden roars) if a reduced setting exists; if not, leave it.
   - Autoplay: the AudioContext is still created/resumed only after a user gesture (as today).
6. **Recordings later**: a single map (e.g. `CROWD_RECORDINGS = {}` in one file) from a reaction key to a file path under `public/`; when a key has an entry, that recording (with a small random gain jitter; playback rate stays 1.0, so no pitch shift) plays instead of the synthesized one. It is empty in this change, so the game makes no extra requests. Document in the research doc's folder or src/ui/README.md how to add one and that each file's title, author, URL and licence go in a CREDITS file.
7. **Listening samples** (the research's go/no-go gate; you cannot listen, the owner will): render, in headless Chrome or with the node fill path, short WAV files to `ui-shots/crowd/`: the bed at the lowest, middle and top level (10 s each), each reaction 3 times (different random seeds), and a 30 s "close game, last minute" sequence with a few reactions over a rising bed. Keep them out of git (ui-shots is for looking at); list them in your report. Also render the **old** bed, cheer and groan for comparison.
8. **No regressions**: everything else in `src/audio.js` sounds exactly as before; drills and the title screen are untouched; no new network requests; no measurable frame-time hit (the bed is pre-rendered; check `npm run perf` or a short profile of a watched game at medium graphics and report it).

## Tests and checks

- TDD for the pure parts (intensity, events table, speed gating, no-repeat/cooldown logic, and the fill path: no clipping above the limiter's threshold, loop seam continuity, deterministic with a seed). Record the RED output.
- `npm test` green, `npm run build`, `npm run format:check` (tests/engine.test.js already fails on main; leave it), `npm run check:ui` (the settings dialog change), wrapped in `flock /tmp/kangs-browser.lock` for browser runs.
- Look at the live game once in `npm run dev` (title → Continue → the next-step button), with sound unmuted, at 1×, 4× and 64×: no console errors, the bed starts and stops with the game view, reactions fire on the right plays (log them), the settings slider works.

## Rules

- CLAUDE.md interface rules: one primary button per screen; colours as tokens; font sizes as `calc(Npx * var(--ts, 1) * var(--ls, 1))`; check the light theme and a 390 px phone for the settings change.
- Commit on `crowd-audio` in small steps, explicit `git add` paths (never node_modules, a symlink here; never ui-shots), trailers:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01TJcs3aM2BUb2S8MMdWg1LU
  ```
  `git fetch` then push `crowd-audio` after each commit. Never touch main. Never force push.
- Don't dispatch subagents.
- Write the full report to .superpowers/sdd/crowd-audio/report.md (design, rulings, RED/GREEN, commands and output, the sample file list, perf numbers, what you saw in the live game). Leave it uncommitted. Return only: status, commits, a one-line test summary, concerns.
