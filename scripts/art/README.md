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
planks) and the rug, with the Kangs mark from `public/images/kangs-logo.png` printed on it. The rug is the room's lit
centrepiece: the mark's pink edge and lines and a line of gold down its border glow (the rug's emissive map, `rugGlow`,
which the bloom spreads), a soft purple spot falls on the mark from the ceiling (`rugSpot`), and a purple halo lies on
the floor round it (`rugHalo`). Things are placed by where
they fall in the picture, so the open parts of the page (the band above the mood board, the left edge, the lower
right) show the trophy case, the back wall and the rug. The page's own SVG hangs the mark on the back wall
(`src/ui/views/lockerScene.js`). To re-render, from the repo's root:

    node scripts/art/locker-room.mjs /tmp/locker-room.png
    python3 -c "from PIL import Image; Image.open('/tmp/locker-room.png').convert('RGB').resize((2559, 1250), Image.LANCZOS).save('public/images/ui/locker-room.webp', quality=80, method=6)"

Football and soccer have a plate each, the same room with their ball in the trophy case (the case shows left of
the page on a wide window): `locker-room-football.webp` and `locker-room-soccer.webp`, which a sport's registry entry
names as `art.lockerRoom` (`tests/lockerScene.test.js`). They are the same render with `ball` set, saved the same way:

    node scripts/art/locker-room.mjs /tmp/locker-room-football.png '{"ball":"football"}'
    node scripts/art/locker-room.mjs /tmp/locker-room-soccer.png '{"ball":"soccer"}'

With no `ball` the render is basketball's, byte for byte the plate that ships.

The picture is 2559 × 1250: its middle 1671 × 867 is the view the page was laid out against, and the rest is more
of the room for wider and taller windows (the page draws it at its own size, centred on its column). It renders at
1.5 times that size and is scaled down. Options go as JSON in the second argument (`'{"pitch":18}'`), over
the defaults at the top of the page.

## The Staff page's office

`public/images/ui/staff-office.webp` (2559 × 1250: `SCENE_W` by `SCENE_H` in `src/ui/views/staffScene.js`, which the
script renders at and `tests/staffScene.test.js` holds the page's defaults to; its middle 1671 × 867 the frame the page was laid out against, as
the Locker room's) is the coaches' office behind the Staff page, modelled and lit in `staff-office.html`: a
head-height view from the coach's desk. The back wall is glass from the sill up, onto the practice court (maple, a
purple apron and keys, gold lines, the Kangs mark at centre court and on the far wall, the far basket, banners); the
study shelf, four film screens on a credenza, a drinks fridge and a cup on the sill stand before the glass, and the
training rig is across the court under its sign. The page head's button may lie over the fridge or the rig, by its
label and the window's width, so the page stands that button on an opaque plate (`css/staff.css`) and nothing of the
room shows behind it. Walnut panels below the sill and on the piers (a glass
marker board with two sets drawn on it on the left one, the mark in gold on the right one), dark carpet, and the desk
at the foot under a warm
lamp (about 3000 K) with a purple rim light. The camera is tipped down 12° and the frame is the lower part of its view
(a shifted lens: `pitch`, `top`), so the header's band is the glass and the sill falls where the header ends
(`sillY`), the cards lie over the walnut and the carpet, and uprights stay upright. After the scene's pass come
three's `GTAOPass` (ambient occlusion: it seats the books, the bottles and the desk's things), bloom and the output
transform; then, in a 2D canvas, the hall beyond the glass is softened (`soft`: a blur through a mask of the office
drawn black on white) and a scrim is painted over the cards' part (`dim`, from `dimTop` to `dimOut` down the frame).

Each program upgrade's prop is dark in the plate (the film screens on standby: a dim blue-grey panel with its lamp,
`standbyTex`, so they read as off, not as missing). The page renders once more per upgrade with that prop lit
(`LIT` in the page: the film screens; the rig's light strips, its sign and the wash on the wall; the fridge's; the shelf's lamps and its laptop), keeps what
differs from the plate, and cuts it to its box: `staff-office-film.webp`, `-facility`, `-nutrition`, `-tutor`,
transparent WebP in the plate's pixels, which `src/ui/views/staffScene.js` lays over the plate for the upgrades the
save owns. To re-render, from the repo's root (Chrome encodes the WebP, so nothing else is needed):

    node scripts/art/staff-office.mjs                      # the plate, the four layers, and LIT in staffScene.js
    node scripts/art/staff-office.mjs --check=/tmp '{"lit":"film,tutor"}'   # only /tmp/staff-office.png, to look at

Keep the plate under 150 KB and the four layers under 100 KB together (`quality`, `litQuality`;
`tests/staffScene.test.js` checks both, and that each layer is the size its box says).

## The Jerseys page's kit wall

`public/images/ui/kit-room.webp` (2559 × 1250, the office's size: `SCENE_W` by `SCENE_H` in
`src/ui/views/kitScene.js`) is the team store's wall behind the Jerseys page, modelled and lit in `kit-room.html`: a
square-on view from head height through a shifted lens, the wall drawn at 170 px a metre (`ppm`) with its top at the
picture's top. Along the top, under a purple neon line, the six kits hang on a chrome rail (the game's own jerseys,
painted by `jerseyFace` in `src/jerseys.js`) either side of a lightbox with the white Kangs mark; a gold ledge light
closes that band where the page's header ends (`bandY`). Below it, a slat wall of lit shelves (folded shirts, shoe
boxes, balls) over a row of drawers, darkened by a scrim where the page's plates lie (`dim`, from `dimTop` to
`dimOut`); a glass case with a dressed bust at each end, for a wide window; and a polished floor (a mirror under
dark boards) with a display table and a bench. To re-render, from the repo's root (Chrome encodes the WebP):

    node scripts/art/kit-room.mjs                 # the plate
    node scripts/art/kit-room.mjs --check=/tmp    # only /tmp/kit-room.png, to look at

Keep the plate under 150 KB (`quality`; `tests/kitScene.test.js` checks it, and that it is the size the view says).

## The Gear page's pieces

The six pieces of gear (`public/images/gear/<key>.webp`) are modelled from Three.js shapes in `gearModels.js` (shoes
are an extruded side profile pinched at the toe and heel, sleeves and headbands are lathed) and rendered by `gear.html`:
room light for reflections, a key light, a purple rim and a soft contact shadow on a transparent background, each piece
turned `FRAMES` times about its own axis (`src/gear3d.js` sets `FRAMES` and `FRAME_PX`) and laid side by side in one
strip. To re-render, from the repo's root:

    node scripts/art/gear.mjs

`tests/gear3d.test.js` checks there is a strip of the right size, with transparency, for every piece in `src/gear.js`.
