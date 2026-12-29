// The live game's sideline on a phone (src/ui/css/live.compact.css): the bar under the gym with the system and the
// tempo, the speed, Watch live, Next play, Timeout and Skip quarter. scripts/e2e/picker.mjs ("on a phone the live
// game's system and tempo are two triggers side by side ...") measures it in a browser at 390 x 844; this says where
// each rule holds.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = f => fs.readFileSync(new URL(`../src/ui/css/${f}`, import.meta.url), 'utf8');
const UPRIGHT = '@media (max-width: 620px)';
const SPEED_NAME = '.live-match .right-rail .playback-controls > span';
const LAST_ROW = ".live-match .right-rail :is([data-action='timeout'], .skip-q)";

// The stylesheet's block for an upright phone, and the rest of it.
function upright(sheet) {
  const at = sheet.indexOf(UPRIGHT);
  assert.ok(at >= 0, `${UPRIGHT} holds the upright phone's rules`);
  let depth = 0,
    end = sheet.indexOf('{', at);
  for (; end < sheet.length; end++) {
    if (sheet[end] === '{') depth++;
    if (sheet[end] === '}' && --depth === 0) break;
  }
  return { inside: sheet.slice(at, end + 1), outside: sheet.slice(0, at) + sheet.slice(end + 1) };
}
const rule = (sheet, selector) => {
  const at = sheet.indexOf(`${selector} {`);
  return at < 0 ? null : sheet.slice(at, sheet.indexOf('}', at) + 1);
};

test('on an upright phone the speed’s name is for a screen reader only, outside the judge demo', () => {
  const { inside } = upright(read('live.compact.css')),
    hidden = rule(inside, `:root[data-mode='compact']:not(.demo-on) ${SPEED_NAME}`);
  assert.ok(hidden, 'the rule is there, the demo left out');
  assert.match(hidden, /position: absolute;/);
  assert.match(
    hidden,
    /clip: rect\(0, 0, 0, 0\);/,
    'clipped, not display: none, so it still names the speed',
  );
  assert.doesNotMatch(hidden, /display: none|visibility: hidden/);
});

test('on an upright phone Timeout and Skip quarter share the last row, half of it each, level at its foot', () => {
  const { inside } = upright(read('live.compact.css')),
    row = rule(inside, `:root[data-mode='compact']:not(.demo-on) ${LAST_ROW}`),
    basis = Number(/flex: 1 1 (\d+)%;/.exec(row ?? '')?.[1]);
  assert.ok(row, 'the rule is there, the demo left out');
  assert.ok(basis < 50, `two of them and the gap fit one row (${basis}%)`);
  assert.match(
    rule(
      inside,
      `:root[data-mode='compact']:not(.demo-on) .live-match .right-rail [data-action='timeout']`,
    ) ?? '',
    /align-self: flex-end;/,
    'Timeout stands level with Skip quarter’s button, under its line',
  );
});

test('a phone turned sideways and a short laptop window keep their sideline as it was', () => {
  // wider than an upright phone the sideline stays as style.css and theme.css lay it out
  const { outside } = upright(read('live.compact.css'));
  assert.ok(!outside.includes(SPEED_NAME), 'the speed keeps its name in sight');
  assert.ok(
    !outside.includes('.skip-q') && !outside.includes("[data-action='timeout']"),
    'Skip quarter as it was',
  );
});

test('the sideline’s foot is as deep as its head on a phone', () => {
  const foot = /\.live-match \.game-layout > \.right-rail \{\s*padding-bottom: (\d+)px;/.exec(
      read('live.compact.css'),
    ),
    head = /\.live-match \.game-layout > \.right-rail \{\s*padding-top: (\d+)px;/.exec(
      read('picker.compact.css'),
    );
  assert.ok(foot && head);
  assert.equal(foot[1], head[1]);
});
