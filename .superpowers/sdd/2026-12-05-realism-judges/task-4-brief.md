### Task 4: Stakes: game nights, themed score bug and a stakes line

**Files:** Create `src/stakes.js`; modify `src/ui/views/gameday.js` (stakes line), `src/ui/screens/game.js` (score bug theme class), `theme.css` (themes as tokens), the ticker, locales. Test: `tests/stakes.test.js`.

**Interfaces — Produces:** `gameStakes(s, weekIndex) -> { tags: ('opener'|'rivalry'|'senior'|'run'|'finale'|'clinch')[], line: {key, params} | null }`.
- `rivalry`: the opponent is Juanita (the other Kirkland high school; it is the most frequent league opponent in `public/data/kangs.json`). Mark it as the game's choice in the credits/sources text, not a claim about the real schools.
- `senior`: the existing Senior Night game (`src/engine.js` 507–535).
- `run`: elimination games; `clinch`: a win reaches the qualifying gate (`need`); `opener`/`finale`: first and last regular-season game.
- Line examples (copy, English): "Crosstown rivals: Juanita", "Senior Night", "Win and you're in the State run", "Win or go home".

- [ ] Test each tag on the Varsity, JV and C-Team schedules; the clinch line appears only when one more win reaches `need`.
- [ ] Implement the score-bug themes (rivalry: a second accent stripe; senior: white; run: gold) as tokens with light-mode and high-contrast values.
- [ ] `npm test`, `npm run check:ui -- --shots`; commit `feat: game nights and stakes on the score bug`.

