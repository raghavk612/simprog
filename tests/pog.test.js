import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { setLanguage } from '../src/i18n/index.js';
import { pogHtml } from '../src/ui/views/pog.js';

// The player of the game in the result dialog (views/pog.js): his card, his line, and what an old result can show.
const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const avatar = () => '<svg class="portrait"></svg>';
const played = (seed = 7) => {
  const s = E.createGame(data, 'Pog', 'standard', seed);
  E.autoLineup(s);
  E.endBreak(s);
  E.startMatch(s);
  while (s.match) E.possession(s);
  return s;
};
const html = (s, r = s.results[0]) => pogHtml(r, { state: s, avatar });
// A result as a save from before the award was stored, whose box score had only the scoring.
const oldShaped = s => {
  const r = structuredClone(s.results[0]);
  delete r.pog;
  for (const l of Object.values(r.line)) for (const k of ['reb', 'ast', 'stl', 'blk', 'tov']) delete l[k];
  return r;
};

test('the player of the game is his card, a picture and not a button, beside his line', async () => {
  // Arrange
  await setLanguage('en');
  const s = played(),
    { pog } = s.results[0],
    who = s.players.find(p => p.id === pog.id);
  // Act
  const out = html(s);
  // Assert
  assert.match(
    out,
    new RegExp(`<div class="pog-pc" inert aria-hidden="true"><div class="pc [^"]*" data-id="${who.id}"`),
  );
  assert.match(
    out,
    new RegExp(
      `aria-label="Player of the game: ${who.name} — ${pog.pts} PTS · ${pog.reb} REB · ${pog.ast} AST"`,
    ),
  );
  for (const [k, label] of [
    ['pts', 'PTS'],
    ['reb', 'REB'],
    ['ast', 'AST'],
  ])
    assert.ok(
      out.includes(`<b class="pog-n" data-n="${pog[k]}">${pog[k]}</b><i>${label}</i>`),
      `${label} is a big figure that can count up`,
    );
  assert.ok(out.includes(`<span>${pog.stl} STL</span><span>${pog.blk} BLK</span>`));
});
test('an old result with no award and a box score without rebounds or assists never shows NaN: what is unknown is a dash', async () => {
  // Arrange
  await setLanguage('en');
  const s = played(),
    r = oldShaped(s),
    pick = E.playerOfGame(r.line);
  // Act
  const out = html(s, r);
  // Assert
  assert.doesNotMatch(out, /NaN|undefined|null/);
  assert.ok(out.includes(`data-id="${pick.id}"`), 'the card is the engine’s pick');
  assert.ok(out.includes(`<b class="pog-n" data-n="${pick.pts}">${pick.pts}</b><i>PTS</i>`));
  assert.ok(out.includes('<b class="pog-n">–</b><i>REB</i>'), 'rebounds: a dash, and nothing to count up to');
  assert.ok(out.includes('<b class="pog-n">–</b><i>AST</i>'));
  assert.match(out, / — \d+ PTS · – REB · – AST"/, 'and the name a screen reader hears says the same');
  assert.doesNotMatch(out, /STL|BLK/, 'no chip for a figure the result never had');
  assert.match(out, /\d+-\d+ FG<\/span>/, 'his shooting is still there');
});
test('the engine’s pick from a scoring-only box score is the best of what there is, not whoever comes first', () => {
  // Arrange: the game score with what the line lacks counted as nothing (points, less the missed shots' cost)
  const r = oldShaped(played()),
    score = l => l.pts - 0.3 * (l.fga - l.fgm),
    lines = Object.entries(r.line).filter(([, l]) => l.min > 0),
    best = Math.max(...lines.map(([, l]) => score(l)));
  // Act
  const pick = E.playerOfGame(r.line);
  // Assert
  assert.ok(lines.length > 1 && lines.some(([, l]) => score(l) < best), 'fixture: the lines differ');
  assert.equal(score(r.line[pick.id]), best);
  assert.equal(pick.reb, undefined, 'and what the line never had stays unknown');
});
test('a result with neither an award nor a box score has no card', () => {
  const s = played(),
    r = structuredClone(s.results[0]);
  delete r.pog;
  delete r.line;
  assert.equal(html(s, r), '');
});
test('a player who has left the team keeps the jersey and the line, and a name from the save is escaped', async () => {
  // Arrange
  await setLanguage('en');
  const s = played(),
    id = s.results[0].pog.id;
  const gone = { ...s, players: s.players.filter(p => p.id !== id) },
    renamed = {
      ...s,
      players: s.players.map(p => (p.id === id ? { ...p, name: '<img src=x onerror=alert(1)>' } : p)),
    };
  // Act
  const without = html(gone),
    hostile = html(renamed);
  // Assert
  assert.match(without, /<span class="jersey" aria-hidden="true"><\/span>/);
  assert.doesNotMatch(without, /class="pog-pc"/);
  assert.match(without, /<strong class="pog-name">Former roster player<\/strong>/);
  assert.doesNotMatch(hostile, /<img/);
});
