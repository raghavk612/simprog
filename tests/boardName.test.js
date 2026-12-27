// The one name a board prints under a player (src/ui/views/boardName.js): his surname, unless another player of the
// same squad shares it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boardNames, boardLabel } from '../src/ui/views/boardName.js';

test('a surname alone where it is the squad’s only one, else the shortest start of the first name that tells them apart', () => {
  // Arrange
  const parts = boardNames([
      'Paolo Aziz',
      'Jonah Aziz',
      'Grant Merritt',
      'Wei Tuiasosopo',
      'Wyatt Tuiasosopo',
      'Kai Tuiasosopo',
      'Jo Brooks',
      'Jon Brooks',
      'Madonna',
      '  Ana   de  la Cruz ',
    ]),
    nameOf = name => boardLabel(parts(name));
  // Act / Assert
  assert.equal(nameOf('Paolo Aziz'), 'P. Aziz');
  assert.equal(nameOf('Jonah Aziz'), 'J. Aziz');
  assert.equal(nameOf('Grant Merritt'), 'Merritt');
  assert.equal(nameOf('Wei Tuiasosopo'), 'We. Tuiasosopo', 'W. Tuiasosopo would be two players');
  assert.equal(nameOf('Wyatt Tuiasosopo'), 'Wy. Tuiasosopo');
  assert.equal(nameOf('Kai Tuiasosopo'), 'K. Tuiasosopo');
  assert.equal(nameOf('Jo Brooks'), 'Jo Brooks', 'a first name that starts another is said whole');
  assert.equal(nameOf('Jon Brooks'), 'Jon Brooks');
  assert.equal(nameOf('Madonna'), 'Madonna', 'a one-word name is itself');
  assert.equal(nameOf('  Ana   de  la Cruz '), 'Cruz');
  assert.equal(nameOf('Someone Else'), 'Else', 'a name outside the squad is his surname');
  assert.deepEqual(parts('Wyatt Tuiasosopo'), { first: 'Wy.', last: 'Tuiasosopo' });
  assert.deepEqual(parts('Grant Merritt'), { first: '', last: 'Merritt' });
});
