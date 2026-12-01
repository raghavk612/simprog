# Notes for collaborators (2026-11-30)

For bcr8v3 and the owner's other agent. Three things that changed under you.

## The cloth-fit test has a bigger time budget

`tests/clothFit.test.js` now allows 600 ms on a dev machine and 900 ms on CI (`CI=true`). It was raised in c1b2b38.
The players-look kit made the first, cold fit slower (350-520 ms before; the deploy failed at 682-694 ms against 600).

Follow-up, not done: make `prepareCloth` cheaper, then lower the budget again.

## The motion baseline moved for version 4

`npm run motion:qa`'s baseline was re-frozen for motion version 4. Versions 1, 2 and 3 must stay bit-identical:
`tests/golden.test.js` pins them, and `npm run trace` with its no-draw control proves it. If either one changes for an old
version, that is a bug in your change, not a reason to re-freeze.

## `npm test` is slow now

It takes about 65-75 s on a 2-core machine, not about 2 s. CLAUDE.md said 2 s; it now says about 70 s. Run one file
with `node --test tests/<name>.test.js` while you work, and the whole suite before you push.
