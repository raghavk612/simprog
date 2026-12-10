# UI art: Houdini models rendered with Three.js

The page-header and empty-state pictures and the token coin in `public/images/ui/` were modelled
procedurally in Houdini 22 (scene `kangs-ui-props.hipnc`, kept with the OBJ exports in the art folder outside this repo:
`~/coding/kangs-assets/houdini/` on the team Mac). Houdini Apprentice watermarks its renders, so Houdini is used for
modelling only: each model is exported as OBJ with named primitive groups (`metal`, `accent`, `accent2`, `white`,
`dark`, `wood`, `ball`, `seam`, `chrome`, `paper`, `leather`) and rendered here with the game's own Three.js
(materials per group, room environment light, a purple rim light, a soft contact shadow, transparent background).

To re-render: put the OBJ files in `scripts/art/models/` (a job's model `url` is relative to `render.html`), make a
`renders/` folder, then from `scripts/art/` run `node render.mjs jobs.json` (each job's `out` is relative to where you
run it). It drives the installed Google Chrome through `playwright-core`, the repo's own dependency, as
`npm run check:ui` does, so nothing is downloaded. Then export the PNGs as AVIF + WebP at 1x/2x (see the sizes in
`docs/superpowers/reports/2026-11-26-game-nav-design.md`, "Custom graphics"). The hardwood band and grain tile are
procedural textures (numpy + Pillow).

## The Locker room's room

`public/images/ui/locker-room.webp` (1671 × 867), the environment behind the Locker room, is modelled and lit in
`locker-room.html` with the same Three.js: a wide room seen from head height, lockers down both walls and across the
back with purple light bays, the trophy case near the camera, the benches and towel, rows of ceiling lights and purple
bars over the back lockers, a glossy hardwood floor (procedural
planks) and the rug, with the Kangs mark from `public/images/kangs-logo.png` printed on it. Things are placed by where
they fall in the picture, so the open parts of the page (the band above the mood board, the left edge, the lower
right) show the trophy case, the back wall and the rug. The page's own SVG hangs the mark on the back wall
(`src/ui/views/lockerScene.js`). To re-render, from the repo's root:

    node scripts/art/locker-room.mjs /tmp/locker-room.png
    python3 -c "from PIL import Image; Image.open('/tmp/locker-room.png').convert('RGB').resize((2559, 1250), Image.LANCZOS).save('public/images/ui/locker-room.webp', quality=80, method=6)"

The picture is 2559 × 1250: its middle 1671 × 867 is the view the page was laid out against, and the rest is more
of the room for wider and taller windows (the page draws it at its own size, centred on its column). It renders at
1.5 times that size and is scaled down. Options go as JSON in the second argument (`'{"pitch":18}'`), over
the defaults at the top of the page.

## The Gear page's pieces

The six pieces of gear (`public/images/gear/<key>.webp`) are modelled from Three.js shapes in `gearModels.js` (shoes
are an extruded side profile pinched at the toe and heel, sleeves and headbands are lathed) and rendered by `gear.html`:
room light for reflections, a key light, a purple rim and a soft contact shadow on a transparent background, each piece
turned `FRAMES` times about its own axis (`src/gear3d.js` sets `FRAMES` and `FRAME_PX`) and laid side by side in one
strip. To re-render, from the repo's root:

    node scripts/art/gear.mjs

`tests/gear3d.test.js` checks there is a strip of the right size, with transparency, for every piece in `src/gear.js`.
