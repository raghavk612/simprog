// Screen state that belongs to one season but is not in its save (src/ui/screenState.js): the Data page's team, whose
// loadout Gear shows and its filter. A new save (a new season, a loaded file, the judge demo in or out) starts fresh.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { perSeason, resetPerSeason } from '../src/ui/screenState.js';

test('a new save opens Data on the team being coached again, and Gear on its first player and every piece', () => {
  assert.deepEqual(perSeason, { dataLevel: null, gearPlayer: null, gearFilter: 'all' });
  // a Varsity season looked at the JV's data, a player's loadout and the owned pieces
  Object.assign(perSeason, { dataLevel: 'varsity', gearPlayer: 7, gearFilter: 'owned' });
  resetPerSeason();
  assert.deepEqual(perSeason, { dataLevel: null, gearPlayer: null, gearFilter: 'all' });
});
test('every way a save is replaced goes through setState, which resets it', () => {
  const read = f => fs.readFileSync(new URL(`../src/ui/${f}`, import.meta.url), 'utf8');
  assert.match(read('store.js'), /export function setState\(value\) \{[^}]*resetPerSeason\(\);/);
  for (const f of ['screens/season.js', 'screens/breaks.js'])
    assert.doesNotMatch(read(f), /^let (dataLevel|gearPlayer|gearFilter)\b|^\s+gearFilter = 'all'/m, f);
});
