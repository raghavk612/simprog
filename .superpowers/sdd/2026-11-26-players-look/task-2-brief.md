## Task 2: Feet and legs: team socks, shoe colourways, a sole you can see

Files: `src/materials.js` (shoe shader zones, sock band in the skin shader), `src/clothFit.js` (shoe zones from the rest
pose, the sock line per variant), `src/players.js` (`lookFor` / `lookKey`: `socks`, `shoe`; the colourway from the
team), `src/kits.js` (team sock and shoe colours, visitors from their school colours), `src/classicBatch.js` (Low: a sock
band and shoe colour on the instanced parts), tests.

- Socks: a crew sock drawn by the skin shader (no geometry) from the shoe collar to a line 0.12–0.16 units above the
  ankle, with a ribbed cuff (the existing triplanar bump), in team white, black or the team colour. Per player: crew,
  mid or ankle; about 1 in 6 wear a leg sleeve over it (that rule already exists).
- Shoes: zones computed once per variant in the rest pose (`shoeZones`: upper, toe box, heel counter, side panel,
  midsole, outsole), coloured in the shoe shader from a 4-colour colourway. Colourways follow the team: home in white,
  purple and gold, or black and purple; visitors in their school colours; at least 3 different colourways on a 10-man
  floor. The midsole gets a visible band; the outsole is gum or dark.
- Tests first: `lookFor` gives each of 3+ colourways and the 3 sock heights over 200 seeds; colourways for a visitor
  come only from that visitor's kit colours; `shoeZones` puts the heel counter behind the ankle and the midsole band
  0.01–0.03 units above the floor on every variant; the Low batch keeps one draw per body part.
- Acceptance: live `feet` and `defender-front` captures and the `locomotion` sheet show socks and coloured shoes; at the
  Auto camera the shoes no longer read as identical white blobs (the mean luminance difference between shoe pixels and the
  floor around them stays ≥ the before value, and the hue varies between teams). Draw calls unchanged at every level.
  Trace identical.

