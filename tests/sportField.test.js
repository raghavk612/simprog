// The field another sport's pages stand on in the gym's place (src/ui/views/sportField.js): a football field with its
// yard lines, hashes and numbers, a soccer pitch with its circle, boxes and spots, both drawn to scale.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sportFieldHtml } from '../src/ui/views/sportField.js';

const count = (html, re) => (html.match(re) ?? []).length;

test('football stands on a field with a line every five yards, a hash every yard and its numbers 10 to 50 and back', () => {
  // Arrange / Act
  const html = sportFieldHtml('football', 'title-arena');
  // Assert
  assert.match(html, /^<div class="sport-field title-arena" data-sport="football" aria-hidden="true">/);
  const lines = /<g class="sf-lines">(.*?)<\/g>/s.exec(html)[1];
  // 19 yard lines between the goal lines, full width; 80 other yards, each with 4 ticks (sidelines and hashes)
  assert.equal(count(lines, /<path d="M\d+ 0L\d+ 533\.3"\/>/g), 19);
  assert.equal(count(lines, /<path /g), 19 + 80 * 4);
  const numbers = [...html.matchAll(/<text x="\d+" y="[\d.]+"[^>]*>(\d+)<\/text>/g)].map(m => +m[1]);
  assert.deepEqual(numbers, [10, 10, 20, 20, 30, 30, 40, 40, 50, 50, 40, 40, 30, 30, 20, 20, 10, 10]);
  assert.equal(count(html, /class="sf-zone /g), 2, 'two end zones');
});

test('soccer stands on a 105 by 68 m pitch with its centre circle, two boxes, two goal areas and three spots', () => {
  // Arrange / Act
  const html = sportFieldHtml('soccer', 'hub-arena');
  // Assert
  assert.match(html, /data-sport="soccer"/);
  assert.match(html, /<rect x="0" y="0" width="1050" height="680"\/>/, 'the touchlines and goal lines');
  assert.match(html, /<circle cx="525" cy="340" r="91\.5"\/>/, 'the centre circle, 9.15 m');
  assert.equal(count(html, /width="165" height="403\.2"/g), 2, 'the penalty areas');
  assert.equal(count(html, /width="55" height="183\.2"/g), 2, 'the goal areas');
  assert.equal(count(/<g class="sf-spots">(.*?)<\/g>/s.exec(html)[1], /<circle /g), 3);
});

test('a sport with no field drawn gets the night and the turf alone, and the page class is escaped', () => {
  // Arrange / Act
  const html = sportFieldHtml('curling', 'a"b');
  // Assert
  assert.equal(
    html,
    '<div class="sport-field a&quot;b" data-sport="curling" aria-hidden="true"><div class="sf-ground"></div></div>',
  );
});
