# SDD ledger — plan: .superpowers/sdd/demo-fast/brief.md
BASE b121e74
Task demo-fast: review 1 (b121e74..591b5bb): Needs fixes — 1 Important (ui.fastNote/keyMoments leak into the real game after leaving the demo); 4 same-area minors folded in
minor (deferred): "real game unchanged" unit test reads game.js source, not a render (e2e covers the render)
minor (deferred): demoClose fallback (no close game on refreshed data) loses the result's "What changed"
Task demo-fast: fix round 1/5 (5 addressed, 0 open; commits 6869da1..c70c874)
Task demo-fast: complete (commits b121e74..c70c874, review clean after 1 fix round)
minor (deferred): no automated check for the stale Key-moments count fix
minor (deferred): 390 px: the collapsed Demo guide pill overlaps the score bug (pre-existing)
