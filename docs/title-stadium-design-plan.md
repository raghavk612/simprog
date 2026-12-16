# Title screen and stadium design plan

Status: implemented and verified on `feat/arena-reference-overhaul`, based on `main` at `c6ffaa7`. Scope expanded with the supplied arena and jersey-shop references. The sections below retain the design direction; the verified delivery is recorded at the end.

## Direction

Make Kangs feel like a polished basketball broadcast rooted in a high-school program. The supplied image is the composition target: purple cloth and a large school mark on the left, a bold gold title and clear menu, a lit hardwood court and living crowd on the right, and a slim utility bar across the bottom. Carry that visual identity into games.

Reference image: `/Users/raghav/.codex/attachments/42df431d-7928-49a9-bf40-b08fe0e4a7d5/image-1.png`.

## Research and what to adapt

These are design recommendations informed by the sources, not claims that these games use the exact proposed Kangs layouts. Use original Kangs assets and styling.

| Reference                                                                                                                                           | Evidence                                                                                                                  | Application to Kangs                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| [EA Sports FC 26 — new Play menu](https://www.ea.com/games/ea-sports-fc/fc-26/news/pitch-notes-fc26-fut-deep-dive)                                  | The menu prioritizes relevant modes, continuing play and upcoming events; the article includes a menu screenshot.         | Give Continue season the strongest visual priority, with a compact next-match context line. Keep secondary choices and utilities clearly separated. |
| [NBA 2K26 — presentation](https://newsroom-uk.2k.com/news/latest-presentation-enhancements-bring-lifelike-atmosphere-and-authenticity-to-nbar-2k26) | Lighting, wood-grain floor shading, crowd variety and venue-specific details are key presentation improvements.           | Warm hardwood, neutral player lighting, a darker crowd backdrop, varied fan silhouettes and connected gym architecture.                             |
| [College Football 26 — presentation](https://www.ea.com/games/ea-sports-college-football/college-football-26/news/cfb26-campus-huddle-presentation) | School traditions, student crowds, team entrances and local identity shape the atmosphere.                                | A recognizable Kangs student section, purple/gold banners, school signage and a brief team introduction.                                            |
| [Madden NFL 26 — broadcast packages](https://www.ea.com/games/madden-nfl/madden-nfl-26/news/madden-26-gridiron-notes-franchise-deep-dive)           | Coordinated score bugs, pregame graphics, team wipes and different packages give important games a distinct presentation. | One coherent Kangs score bug, matchup card, replay label and result treatment, with restrained variations for rivalry and playoff games.            |

## Current-state evidence

Inspected local code and the deployed title and Judge Demo match at 1280 × 720. The initial audit used the deployed build. Implementation is now being reviewed locally at 127.0.0.1:5175.

- The title already has the main structure in the reference: crest, italic title, slanted menu plates, scoreboard, court, reel and footer. Refinement is more valuable than replacing this working structure.
- The perforated left texture is much more prominent than the reference. The title/menu's lavender lighting and thick text shadows reduce the crisp purple/gold appearance.
- The scoreboard looks soft at the observed camera distance. Investigate canvas resolution, font readiness, texture filtering and camera scale before selecting a fix.
- The court looks pale and evenly lit. The roof is largely an empty dark region; walls and stands lack structural depth.
- In the observed match, the high camera and visible cutaway make the gym look miniature. An open play-by-play panel covers much of the court. Large upper and lower UI bands further reduce its presence.
- Existing code already provides wood grain, wear, clearcoat/reflections, live scoreboard data, banners, mostly occupied seating, crowd tension, a camera director and graphics tiers. Improve these systems rather than duplicate them.

## 1. Title composition

At a normal desktop text size, target roughly 43–46% of the width for the brand/title/menu, leaving the rest for a deliberately composed court scene. Tune from screenshots at 1280 × 720 and 1600 × 900 rather than imposing fixed pixel sizes.

1. Replace the dominant dotted appearance with fine, low-contrast jersey texture. Shape the left panel as a dark diagonal cloth fold with a narrow gold edge. Keep the court visible through the panel's soft right transition.
2. Refine the crest and wordmark proportions against the supplied image. Give the school name a clean, readable supporting line. Keep enough room around the mark for its silhouette to read immediately.
3. Use a compact white “Road to the” above the larger gold “Championship.” Reduce bulky drop shadows, preserve crisp italic edges and tighten the title-to-menu relationship.
4. Make Continue season the lead plate when a save exists; New season leads otherwise. Use a saturated purple face, thin gold rim and chevron. Keep the next opponent, game number and record subordinate. Put New season and Judge demo beside each other when both exist.
5. Keep tools in one quiet bottom strip on desktop. On phones, place them in an accessible compact arrangement that does not cover the featured player.
6. Hold a strong wide establishing composition on arrival. Keep the scoreboard in the upper-right region, the featured athlete fully visible in the lower-right scene, and a compact player/move nameplate clear of the ball and menu. Slow the reel's pace enough for the composition to register; use close shots selectively.
7. Preserve keyboard/controller navigation, first-run and saved-season behavior, pause-background, reduced motion, high contrast and enlarged text. Use an alternate stacked composition on narrow screens instead of shrinking the desktop poster.

Primary files: `src/ui/screens/landing.js`, `src/ui/css/title.css`, `src/ui/css/title.full.css`, `src/ui/css/title.compact.css`, `src/title.js`, `src/ui/titleReel.js`, `src/arena/cameras.js`.

## 2. Court-first match view

1. Give the court approximately 65–75% of the desktop viewport height at default text size. Use a compact scoreboard at the top and a shallow coaching dock below it.
2. Start full play-by-play collapsed, with a short latest-call strip visible. Keep the transcript one click away and remember the coach's explicit choice. Box score and shot explanation remain accessible drawers.
3. Place the scoreboard so it never covers the active basket or the ball. Use the same team marks, typography and purple/gold accents as the title. Keep scores, period and clock legible at a glance.
4. Introduce a lower broadcast camera with natural perspective and framed far stands. Keep an optional tactical wide camera; make Auto prioritize reading the possession.
5. Use brief establishing and celebration shots only around dead balls. Never cut away from a live shot, rebound or decisive pass. Preserve skip/replay timing.

Primary files: `src/ui/screens/game.js`, `src/ui/css/live.css`, `src/ui/css/live.full.css`, `src/ui/css/live.compact.css`, `src/director.js`, `src/arena/cameras.js`.

## 3. Stadium art and lighting

Build the larger enclosed arena shown in the three supplied references while retaining the regulation court dimensions: two tiers of purple seats, warm concourse windows, branded ribbon displays, a suspended four-face jumbotron, connected roof trusses and banks of lamps.

1. **Structure:** connect roof beams, cross-braces and multi-bulb light banks; add wall pilasters, acoustic panels and believable bleacher supports. Maintain view-dependent cutaways for high cameras so new geometry never blocks play.
2. **Light:** use neutral overhead light on players, warmer court bounce and cooler, darker upper stands. Give roof lights visible fixtures. Add subtle rim separation without washing white uniforms purple. Reduce the dominance of neon rails.
3. **Hardwood:** refine the existing maple's plank variation, finish and directional sheen. Tune under the final lighting. Keep line markings sharp and player contact shadows visible; reflections should read as varnish rather than a mirror.
4. **Arena identity:** compose a live center jumbotron, pointed purple/gold banners, ribbon boards and school lettering as coherent focal areas. Sharpen the board at its actual display distance. All scores and earned achievements remain driven by real game/save data.
5. **Courtside:** improve bench/scorer-table framing, chairs, padding and small venue details visible from match cameras. Prioritize objects that contribute to the actual shots.

Primary files: `src/arena/gym.js`, `src/arena.js`, `src/broadcast.js`, `src/broadcastRig.js`, `src/scoreboard.js`.

## 4. Crowd and game-day identity

The stands are already mostly occupied. Spend the budget on variation and behavior.

1. Add a small set of instanced seated, leaning, clapping and raised-arm silhouettes with deterministic variations in proportions and clothing.
2. Form recognizable purple/gold student-section clusters, quieter family sections and a smaller visitor group.
3. Drive reactions from the existing crowd-tension and resolved-play signals: anticipation during a close possession, a staggered rise after a major basket, and a brief celebration after the final buzzer. Avoid every fan bouncing in sync.
4. Add short, skippable Kangs introductions and tasteful rivalry/playoff presentation variants. Use consistent matchup cards, replay labels and winner graphics.
5. Evaluate existing sound alongside the visuals. Keep the separately parked crowd-audio branch parked unless that scope is explicitly reopened.

Primary files: `src/crowd.js`, `src/seating.js`, `src/crowdTension.js`, existing presentation/director and game-night helpers.

## Build order and review gates

1. Capture fixed baseline frames: title with/without a save, paused wide match, courtside, free throw and replay. Record graphics tier, browser, viewport, seed and camera.
2. Implement title hierarchy and court-first match layout. Compare directly to the supplied composition before adding decorative detail.
3. Build the stadium structure, then tune lighting, court and scoreboard together. Review title and match views, since they share the scene.
4. Add crowd variation and event presentation. Review a complete game, including a close finish.
5. Complete responsive, accessibility, performance and regression checks before release.

## Definition of done

- Side-by-side images show closer reference alignment in title proportions, diagonal panel, typography, button hierarchy, warm court and visible hero framing.
- Live play occupies substantially more of the screen; the court, active basket, ball and players are not obstructed by default panels.
- Roof/light supports visibly connect; scoreboard text is crisp; court materials show controlled variation; fans have visibly different silhouettes.
- Inspect 1280 × 720, 1600 × 900, a narrow phone and phone landscape, with default/enlarged text, reduced motion, high contrast and light theme. Check fresh season, saved season, start form and dialogs.
- Compare High/Medium/Lite/Low on the same hardware. Suggested performance limits: no more than 10% increase in High p95 frame time or 5% in Medium, with absolute results reported alongside these ratios. Keep Auto fallback. Use shared/merged geometry, instanced crowds and few real lights; avoid a shadow-casting light per fixture.
- Run relevant title, arena, seating, courtwood, graphics, scoreboard, banners, director and crowd-tension tests, then the full suite and production build. Validate visually in a browser; automated checks alone cannot establish the visual goal.
- Preserve deterministic gameplay, saves, scoring, court dimensions, replay outcomes and input controls. Every new scene object must participate correctly in disposal and quality settings.

## 5. Jersey showroom

Additional reference research: [FC 26 Clubs](https://www.ea.com/games/ea-sports-fc/fc-26/news/pitch-notes-fc26-clubs-deep-dive) presents progression and earned customization through visual cards; [NBA 2K26 The City](https://newsroom.2k.com/news/compete-for-glory-in-the-city-and-become-basketball-royalty-in-nbar-2k26) emphasizes convenient navigation and earned branded apparel. The adaptation here is a direct category rail, clear owned/equipped states and real unlock goals beside the item preview. The supplied screenshot remains the composition reference.

The new target is the supplied six-card game shop: a locker-room backdrop, category rail, dimensional cloth jerseys, purple equipped state, owned indicators and an equipped-kit detail strip. Match its visual hierarchy while preserving actual game progression (special jerseys are earned, not bought at invented token prices).

- Replace two textured planes with a hollow garment: front/back panels, shoulder bridges, real neck and arm openings, raised binding, draped folds and side seams.
- Use fine textile normals, rough fabric and restrained cloth sheen. [Three.js MeshPhysicalMaterial](https://threejs.org/docs/pages/MeshPhysicalMaterial.html) documents the fabric-oriented sheen response; [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html) documents normal/roughness maps. Nike Team’s 2026 Jordan catalog search evidence describes mesh fabric and ribbed neck/armhole trim; this informs garment construction, not copied marks.
- Rework the front print into Lake / WASHINGTON / number. Preserve personalized names and numbers on the back and all six colorways.
- Keep one WebGL canvas for all previews, deterministic geometry, reduced-motion behavior and complete geometry/material/texture disposal.
- Make the rail real navigation, selected cards purple, owned and locked conditions explicit, and the lower detail area useful for the equipped jersey and player preview. Preserve compact screens, translations and keyboard operation.

The work is complete only after integrated visual, functional and regression checks.

## Verified delivery

Implemented the title styling and establishing camera; expanded arena architecture with upper seating, suites, ribbons, connected roof/lights and a live branded center jumbotron; varied crowd poses; warmer hardwood; clearer live-match overlays; hollow fabric jersey meshes; and the responsive jersey showroom. Special-kit eligibility and gameplay state remain engine-driven.

Validation:

- Production build and offline cache generation pass. Existing large JavaScript chunk warnings remain (index ~984 kB, motion ~729 kB uncompressed).
- `npm run check:ui`: no problems found. Formatting and diff whitespace checks pass.
- Eight jersey browser scenarios pass: wear/locked flows, category navigation, personalized backs, reduced motion, desktop/short laptop layout, light theme and Spanish phone at maximum text size.
- The full initial unit run passed 1,502 of 1,504 tests; the two theme failures were corrected and the affected 120-test suite passed. The final regression run excluding the already-passed long season audit passed 1,498 of 1,499; its sole failure was an existing 50 ms simulation timing gate under parallel load (51.8 ms), and all six play-simulation tests passed when rerun alone. New geometry, jumbotron, arena and title checks pass.
- Browser inspection covered title still/reel, live and courtside camera sightlines, High graphics, jersey desktop at 1600×900 and phone at 390×844. Fixed repeated shader injection and near-deck obstruction discovered in this pass. High AO now excludes invisible bowl geometry in its override pass.

Production performance on this machine, 1366×768 at 1× DPR (one run; not a same-build before/after comparison):

| Quality | Title median / p95 | Live median / p95 | Replay median / p95 |
| ------- | ------------------ | ----------------- | ------------------- |
| High    | 14.8 / 20.2 ms     | 16.8 / 20.1 ms    | 16.4 / 21.9 ms      |
| Medium  | 6.7 / 11.6 ms      | 8.0 / 12.4 ms     | 8.8 / 13.5 ms       |
| Low     | 1.9 / 2.7 ms       | 1.9 / 2.8 ms      | 1.8 / 3.3 ms        |

Raw results: `docs/perf/arena-reference.json`. The performance harness now restores its hidden host before replay and rejects zero-draw samples; an earlier invalid sample was discarded. High does not consistently meet a 16.7 ms frame budget on this machine; the existing Auto/Medium options remain available.
