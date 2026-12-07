### Task 6: Assistant coach advice at timeouts and quarter breaks

**Files:** Modify `src/engine.js` (`suggestions` at 729–807: attribute to the assistant, add reasons), the timeout dialog (`src/ui/…` where `TIMEOUTS` choices render), locales. Test: `tests/advice.test.js`.

**Interfaces — Produces:** `advice(s) -> { who: assistantName, items: { key, params, action, reason }[] }` reading score margin, team fouls/bonus, players in foul trouble, energy below 55, the opponent's run, and the time left; at most 3 items, the most urgent first. Examples: "Sit #12, three fouls before the half", "They're in the bonus — no reaching", "Down 6 with 2:00 left — press".

- [ ] Test each trigger on built match states; no advice repeats the action already in force.
- [ ] Show the advice in the timeout dialog and quarter-break card with the assistant's name; one tap applies an item's action where one exists.
- [ ] Commit: `feat: the assistant's advice reads the game`.

