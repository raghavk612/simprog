// The Roster's formation board for soccer (src/ui/views/pitchBoard.js) at its edges: why a player cannot play in
// each of the three ways, the week's trend either way, a player with no soccer position yet (a walk-on the inbox has
// just added), and an eleven that is short only because it is out of date. A soccer season built from the fixture; English words.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import * as K from '../src/sports/soccer/season.js';
import { pitchBoardHtml, boardModel } from '../src/ui/views/pitchBoard.js';

const data = JSON.parse(fs.readFileSync(new URL('./fixtures/soccer.json', import.meta.url), 'utf8'));
const entry = sportById('soccer');
const avatar = (p, px = 0) => `<i data-avatar="${p.id}" data-px="${px}"></i>`;
const season = () => K.createGame(data, 'Coach', 'standard', 21);
const buttonOf = (html, p) =>
  new RegExp(`<button class="pt-p[^"]*" data-action="player" data-id="${p.id}"[^>]*>`).exec(html)?.[0] ?? '';
// A player's card on the board, from his button's opening tag to its end.
const cardOf = (html, p) => {
  const at = html.indexOf(`data-action="player" data-id="${p.id}"`);
  return at < 0 ? '' : html.slice(at, html.indexOf('</button>', at));
};
const clean = html =>
  assert.doesNotMatch(html, /NaN|undefined|\[object/, 'no NaN, undefined or object in the markup');

test('why a player cannot play: hurt, below the grade line, or worn out, each said on his card', () => {
  // Arrange: three of the bench, each out a different way
  const s = season(),
    [hurt, failing, tired] = s.depth.bench.slice(0, 3).map(id => s.players.find(p => p.id === id));
  hurt.injury = 2;
  failing.gpa = 1.5;
  tired.energy = 5;
  // Act
  const html = pitchBoardHtml(s, entry, { avatar });
  // Assert
  clean(html);
  assert.match(buttonOf(html, hurt), /pt-out/);
  assert.match(html, new RegExp(`aria-label="${hurt.name}[^"]*, Injured\\. Opens profile"`));
  assert.match(html, new RegExp(`aria-label="${failing.name}[^"]*, Ineligible\\. Opens profile"`));
  assert.match(html, new RegExp(`aria-label="${tired.name}[^"]*, Exhausted\\. Opens profile"`));
  assert.ok(html.split('class="pt-warn"').length - 1 >= 3, 'each carries the warning in place of his energy');
});

test('the week’s trend: an arrow up for a player who has grown, down for one who has slipped', () => {
  // Arrange
  const s = season(),
    [up, down] = s.depth.slots.slice(1, 3).map(id => s.players.find(p => p.id === id));
  up.hist = [up.skill - 6, up.skill];
  down.hist = [down.skill + 6, down.skill];
  // Act
  const html = pitchBoardHtml(s, entry, { avatar });
  // Assert
  clean(html);
  assert.match(cardOf(html, up), /<em class="pt-trend up">/);
  assert.match(cardOf(html, down), /<em class="pt-trend down">/);
});

test('a walk-on with no soccer position yet is listed with a dash for his role and said to have no position', () => {
  // Arrange: a player the shared layer added, not yet given a position (that happens at the next kick-off)
  const s = season(),
    walkOn = { ...s.players[0], id: 900, name: 'Walk On', number: 77, pos: 'PG', attrs: undefined, hist: [] };
  s.players.push(walkOn);
  // Act
  const html = pitchBoardHtml(s, entry, { avatar }),
    model = boardModel(s, entry);
  // Assert
  clean(html);
  assert.ok(model.out.includes(900), 'he is not in the eleven or on its bench');
  assert.match(buttonOf(html, walkOn), /aria-label="Walk On[^"]*"/);
  const card = html.slice(html.indexOf('data-id="900"'));
  assert.match(card.slice(0, card.indexOf('</button>')), /<b class="pt-role">—<\/b>/);
});

test('an eleven short only because it is out of date says nothing of starting short: the stale notice says it', () => {
  // Arrange: two starters released since the eleven was picked; plenty can still play
  const s = season();
  s.players = s.players.filter(p => p.id !== s.depth.slots[5] && p.id !== s.depth.slots[6]);
  // Act
  const html = pitchBoardHtml(s, entry, { avatar }),
    model = boardModel(s, entry);
  // Assert
  clean(html);
  assert.equal(model.filled, 9);
  assert.doesNotMatch(html, /pt-short/);
  assert.match(html, /dc-stale/);
});

test('players who share a surname are told apart on the board by an initial; a lone surname stays bare', () => {
  // Arrange: two of the eleven share a surname, and two of the bench share another and their initial too
  const s = season(),
    [a, b] = s.depth.slots.slice(1, 3).map(id => s.players.find(p => p.id === id)),
    [c, d] = s.depth.bench.slice(0, 2).map(id => s.players.find(p => p.id === id)),
    lone = s.players.find(p => p.id === s.depth.slots[0]);
  a.name = 'Paolo Aziz';
  b.name = 'Jonah Aziz';
  c.name = 'Wei Quark';
  d.name = 'Wyatt Quark';
  lone.name = 'Grant Quillfeather'; // no name in the pool
  // Act
  const html = pitchBoardHtml(s, entry, { avatar }),
    shown = p => {
      const [, first, last] =
        /(?:<small class="pt-first">([^<]*)<\/small>\s*)?<b class="pt-name">([^<]*)<\/b>/.exec(
          cardOf(html, p),
        );
      return first ? `${first} ${last}` : last;
    };
  // Assert
  clean(html);
  assert.equal(shown(a), 'P. Aziz');
  assert.equal(shown(b), 'J. Aziz');
  assert.equal(shown(c), 'We. Quark', 'the same initial too: as much of the first name as tells them apart');
  assert.equal(shown(d), 'Wy. Quark');
  assert.equal(shown(lone), 'Quillfeather');
});
