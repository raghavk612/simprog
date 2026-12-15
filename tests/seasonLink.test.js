// The Journal's tile-to-trail link (src/ui/seasonLink.js) on stand-in elements: the pointer and the keyboard's focus
// each light a game's other element, and each un-lights only what it lit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bindSeasonLink, LIT } from '../src/ui/seasonLink.js';

// A tile and a row for each of two games, and the listeners the module adds.
function page() {
  const heard = {},
    els = [];
  const el = (game, kind) => {
    const classes = new Set(),
      node = {
        kind,
        dataset: { game: String(game) },
        keyboard: true, // whether the browser would draw the focus ring
        matches: sel => (sel === ':focus-visible' ? node.keyboard : true),
        closest: () => node,
        classList: {
          toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
          contains: c => classes.has(c),
        },
      };
    els.push(node);
    return node;
  };
  const root = {
    addEventListener: (type, fn) => (heard[type] = fn),
    querySelectorAll: () => els,
    contains: n => els.includes(n),
  };
  const p = { tile: el(1, 'tile'), row: el(1, 'row'), tile2: el(2, 'tile'), row2: el(2, 'row'), heard, els };
  bindSeasonLink(root);
  return p;
}
const lit = el => el.classList.contains(LIT);

test('pointing at a tile lights its row and only it, and leaving un-lights it', () => {
  const p = page();
  p.heard.pointerenter({ target: p.tile });
  assert.deepEqual(p.els.map(lit), [false, true, false, false]);
  p.heard.pointerleave({ target: p.tile });
  assert.ok(!p.els.some(lit));
  p.heard.pointerenter({ target: p.row2 });
  assert.deepEqual(p.els.map(lit), [false, false, true, false], 'a row lights its tile');
});
test('only the keyboard’s focus lights a row: the focus a press leaves behind lights nothing', () => {
  const p = page();
  p.tile.keyboard = false;
  p.heard.focus({ target: p.tile });
  assert.ok(!p.els.some(lit), 'not :focus-visible');
  p.tile.keyboard = true;
  p.heard.focus({ target: p.tile });
  assert.ok(lit(p.row));
  p.heard.blur({ target: p.tile });
  assert.ok(!lit(p.row));
});
test('the pointer leaving does not un-light a row the keyboard’s focus still holds, and the other way round', () => {
  const p = page();
  p.heard.focus({ target: p.tile });
  p.heard.pointerenter({ target: p.tile });
  p.heard.pointerleave({ target: p.tile });
  assert.ok(lit(p.row), 'focus still holds it');
  p.heard.blur({ target: p.tile });
  assert.ok(!lit(p.row));
  p.heard.pointerenter({ target: p.tile });
  p.heard.focus({ target: p.tile });
  p.heard.blur({ target: p.tile });
  assert.ok(lit(p.row), 'the pointer still holds it');
  // each holds its own game
  p.heard.focus({ target: p.row2 });
  assert.deepEqual(p.els.map(lit), [false, true, true, false]);
  p.heard.pointerleave({ target: p.tile });
  assert.deepEqual(p.els.map(lit), [false, false, true, false]);
});
test('a redraw starts unlit: what was pointed at before it lights nothing in the new page', () => {
  const p = page();
  p.heard.pointerenter({ target: p.tile });
  assert.ok(lit(p.row));
  p.els.splice(p.els.indexOf(p.tile), 1); // render() rebuilt the page: the tile pointed at is gone, with no pointerleave
  p.row.classList.toggle(LIT, false); // and the new row starts unlit
  p.heard.focus({ target: p.row2 });
  assert.deepEqual(
    p.els.map(el => [el.kind, el.dataset.game, lit(el)]),
    [
      ['row', '1', false],
      ['tile', '2', true],
      ['row', '2', false],
    ],
    'only what is held now is lit',
  );
});
