// The game's pickers as markup (src/ui/views/picker.js): the segmented row is a radiogroup, the dropdown a select-only
// combobox with its listbox; their keys as arithmetic; and where they stand, with no <select> left outside the title
// screen. What they do in a browser is scripts/e2e/picker.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as E from '../src/engine.js';
import { MOTION_MS } from '../src/ui/uiMotion.js';
import {
  segmentedHtml,
  tabsHtml,
  tabStep,
  dropdownHtml,
  stepIndex,
  typeaheadIndex,
  TWO_COLUMNS_FROM,
  STAND_IN,
} from '../src/ui/views/picker.js';
import { gearBody } from '../src/gearView.js';
import { lockerBody } from '../src/locker.js';

const root = new URL('..', import.meta.url).pathname;
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const data = JSON.parse(read('public/data/kangs.json'));
const season = () => {
  const s = E.createGame(data, 'Picker', 'standard', 7);
  E.autoLineup(s);
  return s;
};
const tags = (h, name) => [...h.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'g'))].map(m => m[0]);
const attr = (tag, name) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1];
const has = (tag, name) => new RegExp(`\\s${name}(?=[\\s>])`).test(tag);
const TACTICS = [
  { value: 'balanced', label: 'Balanced', desc: 'Organised at both ends.' },
  { value: 'zone', label: 'Zone / closeouts', desc: 'Closes out on shooters.' },
  { value: 'pressure', label: 'Pressure defense', desc: 'Raises your chance of a steal.' },
];
const plates = h => tags(h, 'button').filter(b => attr(b, 'role') === 'radio');
const rows = h => tags(h, 'button').filter(b => attr(b, 'role') === 'option');
const PLAYERS = [
  { value: 7, label: 'Mitchell Balser', num: 3 },
  { value: 9, label: 'Malhar Pawar', num: 11, note: 'C', noteLabel: 'Captain' },
  { value: 4, label: 'Noah Citron', num: 21 },
];

// ---- The segmented row ----

test('a segmented row is a radiogroup named by its caption, with one radio per option', () => {
  // Arrange, Act
  const h = segmentedHtml({ id: 'tactic', label: 'System', value: 'zone', options: TACTICS });
  // Assert
  const group = tags(h, 'div').find(d => attr(d, 'role') === 'radiogroup');
  assert.ok(group, 'a radiogroup');
  assert.equal(attr(group, 'aria-labelledby'), 'tactic-label');
  assert.match(h, /<span class="pk-cap" id="tactic-label">System<\/span>/);
  assert.equal(attr(group, 'data-picker'), 'tactic');
  assert.deepEqual(
    plates(h).map(b => attr(b, 'data-key')),
    ['balanced', 'zone', 'pressure'],
  );
  for (const b of plates(h)) {
    assert.equal(attr(b, 'type'), 'button');
    assert.equal(attr(b, 'data-action'), 'pick', 'a click goes through the action system');
    assert.equal(attr(b, 'data-pk'), 'tactic');
  }
});
test('only the chosen plate is checked, and only it is in the Tab order (roving tabindex)', () => {
  const h = segmentedHtml({ id: 'tactic', label: 'System', value: 'zone', options: TACTICS });
  assert.deepEqual(
    plates(h).map(b => attr(b, 'aria-checked')),
    ['false', 'true', 'false'],
  );
  assert.deepEqual(
    plates(h).map(b => attr(b, 'tabindex')),
    ['-1', '0', '-1'],
  );
});
test('a value that is no option checks nothing and leaves the first plate in the Tab order', () => {
  const h = segmentedHtml({ id: 'tactic', label: 'System', value: 'gone', options: TACTICS });
  assert.ok(plates(h).every(b => attr(b, 'aria-checked') === 'false'));
  assert.equal(attr(tags(h, 'input')[0], 'value'), undefined, 'and the row has no value');
  assert.deepEqual(
    plates(h).map(b => attr(b, 'tabindex')),
    ['0', '-1', '-1'],
  );
});
test('the row keeps the select’s id and value on a hidden input, with the attributes its reader needs', () => {
  const h = segmentedHtml({
    id: 's-a11y.playbackSpeed',
    labelledby: 'l-speed',
    describedby: 'd-speed',
    value: 0.75,
    options: [0.5, 0.75, 1].map(v => ({ value: v, label: `${v * 100}%` })),
    attrs: 'data-s-select="a11y.playbackSpeed"',
    optionAttrs: o => `data-fk="select:speed:${o.value}"`,
  });
  const [input] = tags(h, 'input');
  assert.equal(attr(input, 'type'), 'hidden');
  assert.equal(attr(input, 'id'), 's-a11y.playbackSpeed');
  assert.equal(attr(input, 'value'), '0.75');
  assert.equal(attr(input, 'data-s-select'), 'a11y.playbackSpeed');
  const group = tags(h, 'div').find(d => attr(d, 'role') === 'radiogroup');
  assert.equal(attr(group, 'aria-labelledby'), 'l-speed', 'the page’s own label names it');
  assert.equal(attr(group, 'aria-describedby'), 'd-speed');
  assert.doesNotMatch(h, /pk-cap/, 'and no second caption is drawn');
  assert.deepEqual(
    plates(h).map(b => attr(b, 'aria-checked')),
    ['false', 'true', 'false'],
    'a number matches its option',
  );
  assert.equal(attr(plates(h)[1], 'data-fk'), 'select:speed:0.75');
});
test('the chosen option’s line stands under the row and describes the group', () => {
  const h = segmentedHtml({ id: 'tactic', label: 'System', value: 'zone', options: TACTICS });
  assert.match(h, /<small class="pk-desc" id="tactic-desc">Closes out on shooters\.<\/small>/);
  const group = tags(h, 'div').find(d => attr(d, 'role') === 'radiogroup');
  assert.equal(attr(group, 'aria-describedby'), 'tactic-desc');
  assert.equal(attr(plates(h)[0], 'data-desc'), 'Organised at both ends.', 'each plate carries its own line');
  const plain = segmentedHtml({ id: 'x', label: 'X', value: 'a', options: [{ value: 'a', label: 'A' }] });
  assert.doesNotMatch(plain, /pk-desc|aria-describedby/, 'no line where no option has one');
});
test('a disabled row says so and disables every plate', () => {
  const h = segmentedHtml({ id: 'tactic', label: 'System', value: 'zone', options: TACTICS, disabled: true });
  const group = tags(h, 'div').find(d => attr(d, 'role') === 'radiogroup');
  assert.equal(attr(group, 'aria-disabled'), 'true');
  assert.ok(plates(h).every(b => has(b, 'disabled')));
  assert.equal(attr(plates(h)[1], 'aria-checked'), 'true', 'the choice still shows');
  const enabled = segmentedHtml({ id: 'tactic', label: 'System', value: 'zone', options: TACTICS });
  assert.ok(!plates(enabled).some(b => has(b, 'disabled')));
  assert.doesNotMatch(enabled, /aria-disabled/);
});
test('a segmented row escapes its labels, lines, values and ids', () => {
  const h = segmentedHtml({
    id: 'a"b',
    label: '<b>Sys</b>',
    value: '"><i>',
    options: [{ value: '"><i>', label: 'Zone <script>', desc: 'A & "B"' }],
  });
  assert.doesNotMatch(h, /<script>|<i>|<b>Sys/);
  assert.match(h, /Zone &lt;script&gt;/);
  assert.match(h, /data-desc="A &amp; &quot;B&quot;"/);
  assert.match(h, /data-key="&quot;&gt;&lt;i&gt;"/);
  assert.match(h, /id="a&quot;b"/);
});

// ---- The tabs: the same row of plates as a tablist ----

const TABS = [
  { id: 'tab-sound', label: 'Sound', controls: 'panel-sound', attrs: 'data-s-tab="sound"' },
  {
    id: 'tab-a11y',
    label: 'Accessibility',
    controls: 'panel-a11y',
    badge: { text: 2, label: '2 options on' },
  },
  { id: 'tab-game', label: '<Game>', controls: 'panel-game' },
];
const tabButtons = h => tags(h, 'button').filter(b => attr(b, 'role') === 'tab');
test('a row of tabs is a tablist named by its label, with one tab per plate that names its panel', () => {
  const h = tabsHtml({ label: 'Settings "sections"', selected: 'tab-a11y', tabs: TABS });
  const list = tags(h, 'div')[0];
  assert.equal(attr(list, 'role'), 'tablist');
  assert.equal(attr(list, 'aria-label'), 'Settings &quot;sections&quot;');
  assert.match(attr(list, 'class'), /\bpk-seg\b.*\bpk-tabs\b/, 'the segmented row’s plates');
  const tabs = tabButtons(h);
  assert.equal(tabs.length, 3);
  assert.deepEqual(
    tabs.map(b => attr(b, 'aria-controls')),
    ['panel-sound', 'panel-a11y', 'panel-game'],
  );
  assert.ok(tabs.every(b => attr(b, 'type') === 'button' && /\bpk-opt\b/.test(attr(b, 'class'))));
  assert.doesNotMatch(
    h,
    /role="radio"|data-action="pick"|type="hidden"/,
    'not a radiogroup, and no value of its own',
  );
});
test('only the open tab is selected, and only it is in the Tab order', () => {
  const tabs = tabButtons(tabsHtml({ label: 'S', selected: 'tab-a11y', tabs: TABS }));
  assert.deepEqual(
    tabs.map(b => attr(b, 'aria-selected')),
    ['false', 'true', 'false'],
  );
  assert.deepEqual(
    tabs.map(b => attr(b, 'tabindex')),
    ['-1', '0', '-1'],
  );
});
test('a tab carries its own attributes and its badge, said in words, and escapes its label', () => {
  const h = tabsHtml({ label: 'S', selected: 'tab-sound', tabs: TABS });
  assert.match(tabButtons(h)[0], /data-s-tab="sound"/);
  assert.match(h, /<span class="badge" aria-label="2 options on">2<\/span>/);
  assert.match(h, /&lt;Game&gt;/);
  assert.doesNotMatch(h, /<Game>/);
});
test('a tablist’s ← and → wrap round its ends, Home and End reach them, and no other key is its own', () => {
  assert.equal(tabStep('ArrowRight', 0, 3), 1);
  assert.equal(tabStep('ArrowRight', 2, 3), 0);
  assert.equal(tabStep('ArrowLeft', 0, 3), 2);
  assert.equal(tabStep('Home', 2, 3), 0);
  assert.equal(tabStep('End', 0, 3), 2);
  for (const key of ['ArrowDown', 'ArrowUp', 'PageDown', 'Enter', 'a'])
    assert.equal(tabStep(key, 1, 3), undefined, key);
  assert.equal(tabStep('ArrowRight', 0, 0), undefined);
});
test('Settings and Help draw their tabs with the shared row, and both follow the arrow keys', () => {
  for (const f of ['src/settingsDialog.js', 'src/ui/handbook.js']) assert.match(read(f), /tabsHtml\(/, f);
  assert.match(read('src/settingsDialog.js'), /tabStep\(/);
  assert.match(read('src/ui/keyboard.js'), /tabStep\(/);
});

// ---- The dropdown ----

test('a dropdown is a select-only combobox: its trigger carries the id and value and controls a listbox', () => {
  // Arrange, Act
  const h = dropdownHtml({ id: 'jersey-player', labelledby: 'jp-label', value: 9, options: PLAYERS });
  // Assert
  const trigger = tags(h, 'button').find(b => attr(b, 'role') === 'combobox');
  assert.ok(trigger, 'a combobox');
  assert.equal(attr(trigger, 'id'), 'jersey-player', 'the select’s id');
  assert.equal(attr(trigger, 'value'), '9', 'and its value');
  assert.equal(attr(trigger, 'aria-haspopup'), 'listbox');
  assert.equal(attr(trigger, 'aria-expanded'), 'false');
  assert.equal(attr(trigger, 'aria-controls'), 'jersey-player-list');
  assert.equal(attr(trigger, 'aria-labelledby'), 'jp-label');
  assert.equal(attr(trigger, 'data-action'), 'pick-open');
  const list = tags(h, 'div').find(d => attr(d, 'role') === 'listbox');
  assert.equal(attr(list, 'id'), 'jersey-player-list');
  assert.equal(attr(list, 'aria-labelledby'), 'jp-label');
  const pop = tags(h, 'div').find(d => attr(d, 'class') === 'pk-pop');
  assert.ok(has(pop, 'hidden'), 'the panel starts closed');
});
test('each row is an option out of the Tab order; only the chosen one is selected, and the trigger shows it', () => {
  const h = dropdownHtml({ id: 'jp', labelledby: 'jp-label', value: 9, options: PLAYERS });
  assert.deepEqual(
    rows(h).map(b => attr(b, 'aria-selected')),
    ['false', 'true', 'false'],
  );
  assert.ok(rows(h).every(b => attr(b, 'tabindex') === '-1' && attr(b, 'data-action') === 'pick-item'));
  assert.deepEqual(
    rows(h).map(b => attr(b, 'id')),
    ['jp-opt-0', 'jp-opt-1', 'jp-opt-2'],
    'ids for aria-activedescendant',
  );
  assert.deepEqual(
    rows(h).map(b => attr(b, 'data-key')),
    ['7', '9', '4'],
  );
  const shown = /<span class="pk-value">(.*?)<\/span><svg class="pk-chev"/.exec(h)[1];
  assert.match(shown, /<b class="pk-num">11<\/b><span class="pk-label">Malhar Pawar<\/span>/);
  assert.match(
    shown,
    /<i class="pk-note" aria-hidden="true">C<\/i><span class="sr-only"> \(Captain\)<\/span>/,
  );
});
test('a value that is no option shows the first row', () => {
  const h = dropdownHtml({ id: 'jp', labelledby: 'l', value: 999, options: PLAYERS });
  assert.equal(attr(tags(h, 'button')[0], 'value'), '7');
  assert.deepEqual(
    rows(h).map(b => attr(b, 'aria-selected')),
    ['true', 'false', 'false'],
  );
});
test('a disabled dropdown disables its trigger', () => {
  const on = dropdownHtml({ id: 'jp', labelledby: 'l', value: 9, options: PLAYERS }),
    off = dropdownHtml({ id: 'jp', labelledby: 'l', value: 9, options: PLAYERS, disabled: true });
  assert.ok(!has(tags(on, 'button')[0], 'disabled'));
  assert.ok(has(tags(off, 'button')[0], 'disabled'));
});
test('a dropdown escapes names, numbers and tags, and passes a portrait through as markup', () => {
  const h = dropdownHtml({
    id: 'jp',
    labelledby: 'l',
    value: 1,
    options: [
      {
        value: 1,
        label: 'Liam <O\'Hare> & "Co"',
        num: '<3>',
        note: '<C>',
        noteLabel: '<Captain>',
        lead: '<svg class="avatar"></svg>',
      },
    ],
  });
  assert.doesNotMatch(h, /<O'Hare>|<3>|<C>|<Captain>/);
  assert.match(h, /Liam &lt;O&#39;Hare&gt; &amp; &quot;Co&quot;/);
  assert.match(h, /<span class="pk-lead" aria-hidden="true"><svg class="avatar"><\/svg><\/span>/);
  assert.match(h, /data-search="liam &lt;o&#39;hare&gt; &amp; &quot;co&quot;\|&lt;3&gt;"/);
});
test('a long list stands in two columns, filled down each', () => {
  const many = n => Array.from({ length: n }, (_, i) => ({ value: i, label: `P${i}` }));
  const list = h => tags(h, 'div').find(d => attr(d, 'role') === 'listbox');
  const short = list(
      dropdownHtml({ id: 'a', labelledby: 'l', value: 0, options: many(TWO_COLUMNS_FROM - 1) }),
    ),
    long = list(dropdownHtml({ id: 'a', labelledby: 'l', value: 0, options: many(15) }));
  assert.equal(attr(short, 'data-cols'), '1');
  assert.equal(attr(long, 'data-cols'), '2');
  assert.equal(attr(long, 'style'), '--pk-rows:8', '15 players: eight rows, then seven');
});

test('a row of a dropdown with a line shows its name over the line', () => {
  const h = dropdownHtml({
    id: 'plan',
    labelledby: 'l',
    value: 'zone',
    options: [
      { value: 'zone', label: 'Zone', desc: 'Closes out on <shooters>.' },
      { value: 'fast', label: 'Fast break' },
    ],
  });
  assert.match(
    h,
    /<span class="pk-text"><span class="pk-label">Zone<\/span><span class="pk-line">Closes out on &lt;shooters&gt;\.<\/span><\/span>/,
  );
  assert.match(
    h,
    /<span class="pk-body"><span class="pk-label">Fast break<\/span><\/span>/,
    'a row without one is as before',
  );
});

// ---- A row's stand-in for a phone ----

test('a row with a sheet also draws its stand-in: a dropdown of the same options, named by the same caption', () => {
  // Arrange, Act
  const h = segmentedHtml({ id: 'tactic', label: 'System', value: 'zone', options: TACTICS, sheet: true });
  // Assert: the row is whole, and keeps the id and the value
  assert.match(h, /^<div class="pk-field pk-swap">/);
  assert.equal(plates(h).length, 3);
  const inputs = tags(h, 'input');
  assert.equal(inputs.length, 1);
  assert.equal(attr(inputs[0], 'id'), 'tactic');
  assert.equal(attr(inputs[0], 'value'), 'zone');
  // the stand-in: a combobox with its own id, which says whose it is
  const trigger = tags(h, 'button').find(b => attr(b, 'role') === 'combobox');
  assert.equal(attr(trigger, 'id'), `tactic${STAND_IN}`);
  assert.equal(attr(trigger, 'data-for'), 'tactic');
  assert.equal(attr(trigger, 'value'), 'zone');
  assert.equal(attr(trigger, 'aria-labelledby'), 'tactic-label', 'the caption names both');
  assert.equal(attr(trigger, 'aria-haspopup'), 'listbox');
  assert.deepEqual(
    rows(h).map(r => [attr(r, 'data-key'), attr(r, 'aria-selected')]),
    [
      ['balanced', 'false'],
      ['zone', 'true'],
      ['pressure', 'false'],
    ],
  );
  assert.equal(
    [...h.matchAll(/class="pk-line"/g)].length,
    4,
    'each row has its line (and the trigger its choice’s)',
  );
  const ids = [...h.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'no id is repeated');
});
test('the page’s own description (why a row is off) describes the row and its stand-in', () => {
  const h = segmentedHtml({
    id: 'tactic',
    label: 'System',
    value: 'zone',
    options: TACTICS,
    sheet: true,
    disabled: true,
    describedby: 'why',
  });
  const group = tags(h, 'div').find(d => attr(d, 'role') === 'radiogroup'),
    trigger = tags(h, 'button').find(b => attr(b, 'role') === 'combobox');
  assert.equal(attr(group, 'aria-describedby'), 'why tactic-desc');
  assert.equal(attr(trigger, 'aria-describedby'), 'why');
  const plain = dropdownHtml({ id: 'jp', labelledby: 'l', value: 9, options: PLAYERS });
  assert.doesNotMatch(plain, /aria-describedby/, 'none where the page gives none');
});
test('a row without a sheet has no stand-in, and a disabled row disables its stand-in too', () => {
  const plain = segmentedHtml({ id: 'tactic', label: 'System', value: 'zone', options: TACTICS });
  assert.doesNotMatch(plain, /pk-swap|combobox|data-for/);
  const off = segmentedHtml({
    id: 'tactic',
    label: 'System',
    value: 'zone',
    options: TACTICS,
    sheet: true,
    disabled: true,
  });
  assert.ok(
    has(
      tags(off, 'button').find(b => attr(b, 'role') === 'combobox'),
      'disabled',
    ),
  );
});
test('the stand-in shows on a phone only, in place of the plates, and the live game asks for it', () => {
  const base = read('src/ui/css/picker.css'),
    compact = read('src/ui/css/picker.compact.css');
  assert.match(base, /\.pk-swap > \.pk-drop \{\s*display: none;/);
  assert.match(
    compact,
    /:root\[data-mode=['"]compact['"]\] \.pk-swap > :is\(\.pk-seg, \.pk-desc\) \{\s*display: none;/,
  );
  assert.match(compact, /:root\[data-mode=['"]compact['"]\] \.pk-swap > \.pk-drop \{\s*display: block;/);
  assert.match(read('src/ui/screens/game.js'), /sheet: true/);
  assert.match(read('src/ui/picker.js'), /trigger\.dataset\.for/, 'a choice in the sheet is the row’s own');
});

// ---- The keys ----

test('a radiogroup’s arrows wrap round its ends', () => {
  const wrap = { wrap: true };
  assert.equal(stepIndex('ArrowRight', 0, 4, wrap), 1);
  assert.equal(stepIndex('ArrowDown', 3, 4, wrap), 0);
  assert.equal(stepIndex('ArrowLeft', 0, 4, wrap), 3);
  assert.equal(stepIndex('ArrowUp', 2, 4, wrap), 1);
});
test('a listbox’s arrows stop at its ends; Home, End and the page keys reach them', () => {
  assert.equal(stepIndex('ArrowDown', 0, 12), 1);
  assert.equal(stepIndex('ArrowDown', 11, 12), 11);
  assert.equal(stepIndex('ArrowUp', 0, 12), 0);
  assert.equal(stepIndex('Home', 7, 12), 0);
  assert.equal(stepIndex('End', 7, 12), 11);
  assert.equal(stepIndex('PageDown', 1, 12, { page: 10 }), 11);
  assert.equal(stepIndex('PageUp', 4, 12, { page: 10 }), 0);
});
test('in two columns ← and → cross to the other column, and stay put where it has no row', () => {
  const across = { across: 8 }; // 15 rows: 8 and 7
  assert.equal(stepIndex('ArrowRight', 2, 15, across), 10);
  assert.equal(stepIndex('ArrowLeft', 10, 15, across), 2);
  assert.equal(stepIndex('ArrowRight', 7, 15, across), 7, 'the second column is one short');
  assert.equal(stepIndex('ArrowLeft', 3, 15, across), 3);
  assert.equal(stepIndex('ArrowRight', 3, 6), undefined, 'one column: not a key of the list');
});
test('a key that moves nothing is not the picker’s, and an empty list has no keys', () => {
  assert.equal(stepIndex('a', 0, 4), undefined);
  assert.equal(stepIndex('Enter', 0, 4), undefined);
  assert.equal(stepIndex('ArrowDown', 0, 0), undefined);
});
test('typing finds the next row whose name or number starts with it', () => {
  const texts = [
    'karter martin|1',
    'mitchell balser|3',
    'malhar pawar|11',
    'noah torgenrud|15',
    'noah citron|21',
  ];
  assert.equal(typeaheadIndex(texts, 'm', 0), 1, 'the first M after the row the keys are on');
  assert.equal(typeaheadIndex(texts, 'M', 1), 2, 'case does not matter, and the next M is found');
  assert.equal(typeaheadIndex(texts, 'm', 2), 1, 'round to the first again');
  assert.equal(typeaheadIndex(texts, 'mm', 1), 2, 'the same letter again steps on');
  assert.equal(typeaheadIndex(texts, 'ma', 0), 2, 'more letters narrow it');
  assert.equal(typeaheadIndex(texts, 'no', 3), 3, 'a longer word keeps the row it is on');
  assert.equal(typeaheadIndex(texts, 'noah c', 0), 4);
  assert.equal(typeaheadIndex(texts, '2', 0), 4, 'a jersey number finds its player');
  assert.equal(typeaheadIndex(texts, '15', 0), 3);
  assert.equal(typeaheadIndex(texts, '#15', 0), 3, 'with or without its #');
  assert.equal(typeaheadIndex(texts, 'z', 0), -1);
  assert.equal(typeaheadIndex(texts, '', 0), -1);
  assert.equal(typeaheadIndex([], 'm', 0), -1);
});

// ---- Where they stand ----

const sourceFiles = dir =>
  fs
    .readdirSync(path.join(root, dir), { withFileTypes: true })
    .flatMap(e =>
      e.isDirectory()
        ? sourceFiles(`${dir}/${e.name}`)
        : /\.(js|css|html)$/.test(e.name)
          ? [`${dir}/${e.name}`]
          : [],
    );
test('no <select> is left anywhere in src', () => {
  const ALLOWED = [];
  const withSelect = sourceFiles('src').filter(f => /<select\b/i.test(read(f)));
  assert.deepEqual(withSelect, ALLOWED);
});
test('the picker’s markup runs under node: it imports only html.js', () => {
  const imports = [...read('src/ui/views/picker.js').matchAll(/from '([^']+)'/g)].map(m => m[1]);
  assert.deepEqual(imports, ['../html.js']);
});
test('Gear’s player list is a dropdown that keeps the select’s id, value and label', () => {
  const s = season(),
    p = s.players[2];
  const h = gearBody(s, p.id, 'all', { avatar: () => '<svg class="avatar"></svg>' });
  const trigger = tags(h, 'button').find(b => attr(b, 'id') === 'gear-player');
  assert.equal(attr(trigger, 'role'), 'combobox');
  assert.equal(attr(trigger, 'value'), String(p.id));
  assert.equal(attr(trigger, 'aria-labelledby'), 'gear-player-label');
  assert.match(h, /<label for="gear-player" id="gear-player-label">/);
  // the page's other dropdown is the shop filter's stand-in on a phone
  const players = rows(h).filter(r => attr(r, 'data-pk') === 'gear-player');
  assert.equal(players.length, s.players.length);
  assert.equal(
    attr(
      players.find(r => attr(r, 'aria-selected') === 'true'),
      'data-key',
    ),
    String(p.id),
  );
  assert.match(h, new RegExp(`<b class="pk-num">#${p.number}</b>`));
  assert.match(h, /<svg class="avatar">/, 'with the portraits the screen passes in');
  assert.doesNotMatch(gearBody(s, p.id), /pk-lead/, 'and none without');
});
test('Jerseys’ player list is a dropdown in jersey-number order that marks the captain', () => {
  const s = season();
  s.captain = s.players[4].id;
  const h = lockerBody({ state: s, avatar: () => '<svg class="avatar"></svg>', jerseyId: s.players[1].id });
  const trigger = tags(h, 'button').find(b => attr(b, 'id') === 'jersey-player');
  assert.equal(attr(trigger, 'role'), 'combobox');
  assert.equal(attr(trigger, 'value'), String(s.players[1].id));
  assert.match(h, /<label for="jersey-player" id="jersey-player-label">/);
  const numbers = [...h.matchAll(/class="pk-item"[^>]*>.*?<b class="pk-num">(\d+)<\/b>/g)].map(m => +m[1]);
  assert.equal(numbers.length, s.players.length);
  assert.deepEqual(
    numbers,
    [...numbers].sort((a, b) => a - b),
  );
  const captain = rows(h).findIndex(r => attr(r, 'data-key') === String(s.captain));
  assert.match(h.split('class="pk-item"')[captain + 1], /class="pk-note"/);
});
test('the live game’s system and tempo, and Settings’ choices, are segmented rows that keep their ids', () => {
  const game = read('src/ui/screens/game.js'),
    settings = read('src/settingsDialog.js'),
    actions = read('src/ui/actions.js');
  assert.match(game, /planPicker\('tactic', TACTICS, m\)/);
  assert.match(game, /planPicker\('pace', PACES, m\)/);
  assert.match(game, /const planLocked = \(\) => !state\.match;/, 'off once the match is over');
  assert.match(game, /disabled: planLocked\(\)/);
  assert.match(
    game,
    /describedby: planLocked\(\) \? PLAN_WHY_ID : ''/,
    'and the line that says why describes them',
  );
  assert.match(game, /t\('game\.planLocked'\)/);
  assert.match(settings, /segmentedHtml\(\s*\{\s*id: `s-\$\{key\}`/);
  assert.match(settings, /data-s-select="\$\{esc\(key\)\}"/);
  assert.match(
    actions,
    /el\.id === 'tactic' \|\| el\.id === 'pace'/,
    'the change handler reads the same ids',
  );
  assert.match(actions, /el\.id === 'jersey-player'/);
});
test('the pickers are wired through the action and keyboard system', () => {
  const actions = read('src/ui/actions.js'),
    main = read('src/main.js');
  for (const a of ['pick', "'pick-open'", "'pick-item'"]) assert.match(actions, new RegExp(`\\n  ${a}: `), a);
  assert.match(main, /bindPickers\(document\)/);
  const keys = [...main.matchAll(/addEventListener\('keydown', (\w+)\)/g)].map(m => m[1]);
  assert.ok(keys.includes('onPickerKey'));
  assert.ok(keys.indexOf('onPickerKey') < keys.indexOf('onShortcut'), 'before the shortcut keys');
  assert.ok(
    keys.indexOf('onPickerKey') < keys.indexOf('onCoachKey'),
    'and before Escape answers a coach card',
  );
});
test('a typed space is part of the word, a resize keeps the panel unless the width changed, and no rule waits on a select', () => {
  const picker = read('src/ui/picker.js');
  assert.match(picker, /e\.key === ' ' && typing\(\)\) typeTo\(e\.key\)/);
  assert.ok(
    picker.indexOf("e.key === ' ' && typing()") < picker.indexOf("e.key === 'Enter' || e.key === ' '"),
    'checked before Space takes the row',
  );
  // the width the panel opened at decides (pickerHold.js resized, tests/pickerHold.test.js)
  assert.match(picker, /if \(next\.act === 'close'\) closePicker\(\);\s*else placeAgain\(\);/);
  assert.doesNotMatch(read('src/ui/playback.js'), /SELECT|lastInteract/);
  assert.doesNotMatch(read('src/ui/store.js') + read('src/main.js'), /lastInteract/);
});
test('the highlight slides within 160 ms and the panel opens within 180 ms, as tokens', () => {
  const css = read('src/ui/css/picker.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(MOTION_MS.pick <= 160);
  assert.ok(MOTION_MS.drop <= 180);
  assert.doesNotMatch(css, /\d+m?s\b/, 'no literal duration: the motion tokens only');
  assert.match(css, /animation: pk-drop var\(--t-drop\)/);
  assert.match(css, /animation-duration: var\(--t-drop\)/, 'the phone’s sheet too');
  assert.match(read('src/ui/picker.js'), /duration: MOTION_MS\.pick/);
  assert.match(read('src/ui/picker.js'), /reducedMotion\(\)\) return/, 'and nothing under reduced motion');
});
test('the picker’s colours are tokens: no hex in its stylesheets', () => {
  for (const f of ['picker.css', 'picker.full.css', 'picker.compact.css'])
    assert.doesNotMatch(read(`src/ui/css/${f}`), /#[0-9a-fA-F]{3,8}\b/, f);
});
