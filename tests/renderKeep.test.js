// What render() carries across a redraw that lives only in the DOM: the scroll of each table and of each element marked
// data-keep-scroll, both ways.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nthKeys, scrollPlaces, restoreScroll } from '../src/ui/renderKeep.js';

const el = (className, scrollLeft = 0, scrollTop = 0) => ({ className, scrollLeft, scrollTop });

test('elements are keyed by their classes and their place among elements with the same classes', () => {
  const keys = nthKeys([el('table-wrap rv-table'), el('table-wrap'), el('table-wrap')]).map(x => x.key);
  assert.deepEqual(keys, ['table-wrap rv-table#0', 'table-wrap#0', 'table-wrap#1']);
});

test('a table scrolled sideways is scrolled back to the same place after the redraw', () => {
  const before = [el('table-wrap rv-table', 240), el('table-wrap'), el('table-wrap', 90)];
  const saved = scrollPlaces(before);
  const after = [el('table-wrap rv-table'), el('table-wrap'), el('table-wrap')];
  restoreScroll(after, saved);
  assert.deepEqual(
    after.map(x => x.scrollLeft),
    [240, 0, 90],
  );
});

test('a table that is not there any more, or a new one, is left alone', () => {
  const saved = scrollPlaces([el('table-wrap box-score', 120)]);
  const after = [el('table-wrap rv-table')];
  restoreScroll(after, saved);
  assert.equal(after[0].scrollLeft, 0);
});

test('a list scrolled down, or both ways, is scrolled back on both axes', () => {
  const saved = scrollPlaces([el('pb-cards', 0, 449), el('table-wrap', 974, 12), el('table-wrap')]);
  const after = [el('pb-cards'), el('table-wrap'), el('table-wrap')];
  restoreScroll(after, saved);
  assert.deepEqual(
    after.map(x => [x.scrollLeft, x.scrollTop]),
    [
      [0, 449],
      [974, 12],
      [0, 0],
    ],
  );
});

test('an element that was not scrolled is not written to', () => {
  const saved = scrollPlaces([el('pb-cards')]);
  assert.equal(saved.size, 0);
  const after = [Object.freeze(el('pb-cards', 30, 40))];
  restoreScroll(after, saved);
  assert.deepEqual([after[0].scrollLeft, after[0].scrollTop], [30, 40]);
});
