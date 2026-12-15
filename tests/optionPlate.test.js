// The option plate (src/ui/views/optionPlate.js): the one plate the press room, the inbox, the huddle and the result's
// replays are built from. Its model (which key picks it, its tone, its state) and its markup, with no DOM. What it
// does in a browser is scripts/e2e/dialogs.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  KEY_MAX,
  OPTION_STATES,
  TONES,
  effectHelps,
  toneOf,
  optionModel,
  optionHtml,
} from '../src/ui/views/optionPlate.js';

const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const tag = (h, name) => new RegExp(`<${name}\\b[^>]*>`).exec(h)?.[0] ?? '';
const WORDS = {
  chosen: 'Chosen',
  off: 'Not available right now',
  tone: { up: 'Helps', mixed: 'Trade-off', down: 'Costs' },
};
const plate = (opt, words = WORDS) => optionHtml(optionModel(opt), words);

// ---- The model ----

test('an effect helps when it raises a figure, and when it lowers the opponent’s rating or an injury', () => {
  assert.equal(effectHelps({ k: 'morale', v: 3 }), true);
  assert.equal(effectHelps({ k: 'morale', v: -3 }), false);
  assert.equal(effectHelps({ k: 'oppRating', v: -2 }), true);
  assert.equal(effectHelps({ k: 'oppRating', v: 2 }), false);
  assert.equal(effectHelps({ k: 'injury', v: -1 }), true);
});
test('a tone sums an option’s effects up: all help, all cost, a trade-off, or nothing changes', () => {
  assert.deepEqual(TONES, ['up', 'mixed', 'down', 'none']);
  assert.equal(toneOf([{ k: 'chemistry', v: 3 }]), 'up');
  assert.equal(toneOf([{ k: 'fans', v: -10 }]), 'down');
  assert.equal(
    toneOf([
      { k: 'defense', v: 2 },
      { k: 'morale', v: -3 },
    ]),
    'mixed',
  );
  assert.equal(toneOf([]), 'none');
  assert.equal(toneOf(undefined), 'none');
  assert.equal(toneOf([{ k: 'morale', v: 0 }]), 'none', 'an effect of nothing is no effect');
});
test('the number keys reach the first three options only, and only an option that can be picked', () => {
  assert.equal(KEY_MAX, 3);
  assert.equal(optionModel({ n: 1, name: 'A' }).key, '1');
  assert.equal(optionModel({ n: 3, name: 'A' }).key, '3');
  assert.equal(optionModel({ n: 4, name: 'A' }).key, null, 'a fourth has no key');
  assert.equal(optionModel({ name: 'A' }).key, null, 'an option nobody numbered has none');
  assert.equal(optionModel({ n: 0, name: 'A' }).key, null);
  assert.equal(optionModel({ n: 1.5, name: 'A' }).key, null);
  assert.equal(
    optionModel({ n: 2, name: 'A', state: 'chosen' }).key,
    null,
    'a choice made is not picked again',
  );
  assert.equal(optionModel({ n: 2, name: 'A', state: 'off' }).key, '2', 'one that is off keeps its place');
});
test('a plate is open, advised, chosen or off; anything else is open', () => {
  assert.deepEqual(OPTION_STATES, ['open', 'advised', 'chosen', 'off']);
  for (const state of OPTION_STATES) assert.equal(optionModel({ name: 'A', state }).state, state);
  assert.equal(optionModel({ name: 'A' }).state, 'open');
  assert.equal(optionModel({ name: 'A', state: 'glowing' }).state, 'open');
});
test('only an open or advised plate can be pressed', () => {
  assert.equal(optionModel({ name: 'A' }).pressable, true);
  assert.equal(optionModel({ name: 'A', state: 'advised' }).pressable, true);
  assert.equal(optionModel({ name: 'A', state: 'off' }).pressable, false);
  assert.equal(optionModel({ name: 'A', state: 'chosen' }).pressable, false);
});
test('the model never holds a timer: a choice waits for the coach', () => {
  const m = optionModel({ n: 1, name: 'A', ms: 5000, timer: 5, timeout: 9 });
  for (const k of ['ms', 'timer', 'timeout', 'deadline']) assert.ok(!(k in m), k);
  const src = read('../src/ui/views/optionPlate.js').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(src, /setTimeout|setInterval|animation|countdown/);
});

// ---- The markup ----

test('an open plate is a button with data-pick, its key cap, its name, its tone as words and its consequence line', () => {
  const h = plate({
    n: 2,
    name: 'Call out the defensive effort',
    tone: 'mixed',
    line: '<span class="chip good">+2 defense</span>',
    attrs: 'data-action="pick-press" data-a="effort"',
  });
  const b = tag(h, 'button');
  assert.match(b, /type="button"/);
  assert.match(b, /class="op op-open"/);
  assert.match(b, /\sdata-pick(?=[\s>])/);
  assert.match(b, /data-action="pick-press" data-a="effort"/);
  assert.doesNotMatch(b, /disabled/);
  assert.match(h, /<kbd class="key op-key">2<\/kbd>/);
  assert.match(h, /<strong class="op-name">Call out the defensive effort<\/strong>/);
  assert.match(
    h,
    /<span class="op-tone op-tone-mixed">[^<]*<span[^>]*aria-hidden="true"[^>]*>[^<]+<\/span>Trade-off<\/span>/,
  );
  assert.match(h, /<span class="op-line"><span class="chip good">\+2 defense<\/span><\/span>/);
});
test('each tone has its own mark as well as its word, so it never reads by colour alone', () => {
  const marks = ['up', 'mixed', 'down'].map(
    tone => /op-tone-\w+">\s*<span[^>]*>([^<]+)<\/span>/.exec(plate({ name: 'A', tone }))[1],
  );
  assert.equal(new Set(marks).size, 3, marks.join(' '));
  assert.doesNotMatch(plate({ name: 'A', tone: 'none' }), /op-tone/, 'nothing changes: no tone chip');
  assert.doesNotMatch(plate({ name: 'A' }), /op-tone/);
});
test('a tone the caller words itself (the huddle’s Advised) is shown as written', () => {
  const h = plate({ name: 'Calm the team', state: 'advised', tone: { kind: 'advised', text: 'Advised' } });
  assert.match(h, /class="op op-advised"/);
  assert.match(h, /<span class="op-tone op-tone-advised">.*Advised<\/span>/);
});
test('a chosen plate says so in words and with a tick, is not a button and takes no key', () => {
  const h = plate({ n: 1, name: 'Take the blame', state: 'chosen', line: 'x' });
  assert.equal(tag(h, 'button'), '', 'not a button');
  assert.match(tag(h, 'div'), /class="op op-chosen"/);
  assert.doesNotMatch(h, /data-pick|<kbd/);
  assert.match(h, /<span class="op-mark"><span aria-hidden="true">✓<\/span> Chosen<\/span>/);
});
test('a plate that is off is disabled, keeps its key cap’s place and says why in words', () => {
  const h = plate({ n: 3, name: 'Sign him', state: 'off', line: 'ignored' });
  assert.match(tag(h, 'button'), /\sdisabled(?=[\s>])/);
  assert.match(tag(h, 'button'), /class="op op-off"/);
  assert.match(h, /<kbd class="key op-key">3<\/kbd>/);
  assert.match(h, /<span class="op-line"><span class="chip bad">Not available right now<\/span><\/span>/);
});
test('a plate that is off shows no tone: its effects are not on show, so nothing sums them up', () => {
  const h = plate({
    n: 1,
    name: 'Sign him',
    state: 'off',
    tone: 'mixed',
    line: '<span class="chip good">+1</span>',
  });
  assert.doesNotMatch(h, /op-tone/);
  assert.doesNotMatch(h, /Trade-off|\+1/);
  assert.match(
    plate({ n: 1, name: 'Sign him', tone: 'mixed' }),
    /op-tone-mixed/,
    'the same option, available, has it',
  );
});
test('a plate with no number has no key cap, and may carry a lead, a quote and an end piece', () => {
  const h = plate({
    name: 'Wylie Davis',
    lead: '<i class="hl-rank">1</i>',
    quote: 'Breathe.',
    end: '<b>▶</b>',
    cls: 'hl-card dunk',
  });
  assert.doesNotMatch(h, /<kbd/);
  assert.match(tag(h, 'button'), /class="op op-open hl-card dunk"/);
  assert.match(h, /<span class="op-lead"><i class="hl-rank">1<\/i><\/span>/);
  assert.match(h, /<span class="op-quote">Breathe\.<\/span>/);
  assert.match(h, /<span class="op-end"><b>▶<\/b><\/span>/);
});
test('a plate escapes its name, its quote and its words', () => {
  const h = plate(
    { n: 1, name: '<b>"A"</b>', quote: '<i>', tone: { kind: 'advised', text: '<u>' }, state: 'chosen' },
    { ...WORDS, chosen: '<s>' },
  );
  assert.doesNotMatch(h, /<b>"A"<\/b>|<i>|<u>|<s>/);
  assert.match(h, /&lt;b&gt;&quot;A&quot;&lt;\/b&gt;/);
});

// ---- Where it stands ----

test('the press room, the inbox, the huddle and the result’s replays are all built from the plate', () => {
  for (const f of ['../src/ui/postgame.js', '../src/ui/playback.js', '../src/ui/screens/results.js'])
    assert.match(read(f), /optionPlateHtml\(/, f);
  const all = ['postgame.js', 'playback.js', 'screens/results.js']
    .map(f => read(`../src/ui/${f}`))
    .join('\n');
  assert.doesNotMatch(
    all,
    /class="(inbox-option|huddle-option|choice)[ "]/,
    'no plate of a dialog’s own is left',
  );
});
test('the view runs under node: it imports only html.js', () => {
  const imports = [...read('../src/ui/views/optionPlate.js').matchAll(/from '([^']+)'/g)].map(m => m[1]);
  assert.deepEqual(imports, ['../html.js']);
});
test('the number keys pick in any dialog that numbers its options, by data-pick', () => {
  assert.match(read('../src/ui/keyboard.js'), /querySelectorAll\('\[data-pick\]'\)\[\+e\.key - 1\]/);
  assert.match(read('../src/ui/keyboard.js'), /\/\^\[1-3\]\$\//);
});
test('a held number key picks once, and a digit typed into a field is the field’s', () => {
  const src = read('../src/ui/keyboard.js'),
    pick = src.slice(src.indexOf('export function pickWithNumberKeys'));
  assert.match(pick, /e\.repeat/, 'repeats are ignored');
  assert.match(pick, /TYPING\.includes\(e\.target\?\.tagName\)/);
  assert.match(pick, /isContentEditable/);
  assert.match(src, /const TYPING = \['INPUT', 'SELECT', 'TEXTAREA'\]/);
});
test('a notification leaves in the time its stylesheet takes: both are the screen token', async () => {
  const { MOTION_MS } = await import('../src/ui/uiMotion.js');
  assert.match(read('../src/ui/toast.js'), /OUT_MS = MOTION_MS\.screen/);
  assert.match(
    read('../src/ui/css/choices.css'),
    /\.toast-card\.out\s*\{[^}]*animation:\s*toast-out var\(--t-screen\)/,
  );
  assert.match(read('../src/ui/css/game.css'), new RegExp(`--t-screen:\\s*${MOTION_MS.screen}ms`));
});
