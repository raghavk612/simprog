// Estimated season figures (E.estimateLines) belong to the player, not to the name on the roster: renaming a player
// before any game is played must not change the points, rebounds and percentages the profile shows.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const NEW_NAMES = ['Zed Q', 'A', 'Someone With A Much Longer Name'];

test('renaming a player before the first game keeps their estimated figures', () => {
  // Arrange
  const s = E.createGame(data, 'Estimates', 'standard', 7);
  E.autoLineup(s);
  const before = E.estimateLines(s);

  for (const p of s.players) {
    for (const name of NEW_NAMES) {
      // Act: the profile's rename sets p.name (src/ui/screens/roster.js renamePlayer)
      p.name = name;
      const after = E.estimateLines(s);

      // Assert
      assert.deepEqual(after[p.id], before[p.id], `${p.originalName} renamed to "${name}"`);
    }
    p.name = p.originalName;
  }
});
