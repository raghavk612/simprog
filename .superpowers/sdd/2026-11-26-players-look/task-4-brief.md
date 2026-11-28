## Task 4: Readable at gym distance; variety; a better Low figure

Files: `src/materials.js` (a rim term in the kit and skin shaders per level), `src/kits.js` and `src/players.js` (visitor
wordmark and side panel; build variety), `src/classicBatch.js` and `players.js classicBody` (Low shapes), tests.

- Rim light: a view-dependent rim term on kit and skin (Medium and High; off on Low and on LOD1), tuned so the purple
  Kangs separate from the purple key and the stands. No extra light or pass.
- Visitors: a school wordmark across the chest in the plain lettering (`kitLettering` already prints the name and
  number) and a side panel in their second colour. The Kangs' kits stay as designed.
- Build variety: a per-person shoulder and arm girth within ±4%, applied as a scale that the IK reads (`rest()` measures
  bone lengths, so only girth axes are scaled), so three variants make about nine builds.
- Low: tapered limbs and a shaped torso for the classic figure (capsules and lathe shapes), skin-coloured hands, a hair
  cap in the person's hair colour and team socks, still one instanced mesh per body part.
- Tests first: rim term off on Low and LOD1; the visitor wordmark appears only for visitors and fits the decal box;
  build scales stay within ±4% and leave bone lengths untouched; Low still draws one mesh per part (draw count
  unchanged) and its triangles grow ≤ 20k a frame.
- Acceptance: on the `broadcast` sheet and the live Auto captures (desktop and phone), a mask-based measure: the
  luminance contrast between Kangs player pixels and a 6-pixel ring around them rises by ≥ 25% from before. Low close-up
  `defender-front` reads as a person in a kit. Perf: no new draw calls at any level; Medium frame time within the run's
  spread. Trace identical (Low's trace records instance matrices: unchanged if the parts keep their transforms; any
  change is listed).

