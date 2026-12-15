import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ROUTES } from '../src/ui/nav.js';
import { READING_PAGES, STAGES, stageOf } from '../src/ui/stage.js';

const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');

test('every game screen is a game stage, dark in both themes; only the reading pages are read', () => {
  // Arrange
  const routes = [...ROUTES, 'landing'];
  // Act
  const reading = routes.filter(v => stageOf(v) === 'read');
  // Assert
  assert.deepEqual(reading, ['data'], 'the Real Kangs data page is the one page that light mode lightens');
  assert.deepEqual(reading, READING_PAGES);
  for (const v of routes) assert.ok(STAGES.includes(stageOf(v)), v);
  for (const v of ['hub', 'home', 'practice', 'game', 'roster', 'lockers', 'season', 'bracket', 'standings'])
    assert.equal(stageOf(v), 'game', v);
  for (const v of ['recruit', 'staff', 'skills', 'gear', 'locker', 'landing'])
    assert.equal(stageOf(v), 'game', v);
});
test('a route nobody has heard of is a game screen, so nothing is light by accident', () => {
  assert.equal(stageOf('a-page-added-later'), 'game');
  assert.equal(stageOf(undefined), 'game');
});
test('every reading page is a real route', () => {
  for (const v of READING_PAGES) assert.ok(ROUTES.includes(v), v);
});
test('render() writes the stage on <body>, the page starts as a game stage, and the theme keys its dark tokens on it', () => {
  const theme = read('../src/theme.css');
  assert.match(read('../src/ui/shell.js'), /document\.body\.dataset\.stage = stageOf\(view\);/);
  assert.match(read('../index.html'), /<body data-stage="game">/, 'dark before the first render');
  const scopes = /(:root,\s*#arena[^{]*)\{/
    .exec(theme)[1]
    .split(',')
    .map(x => x.trim());
  assert.ok(scopes.includes("body[data-stage='game']"), 'one mechanism: a game stage is a dark scope');
  assert.ok(scopes.includes('.gbar') && scopes.includes('.ghead'), 'one bar: dark on every page');
  assert.ok(!scopes.some(x => /data-view=/.test(x)), 'no page is named one by one');
  // a dialog is part of the game wherever it opens (the press room, a profile, Settings, a confirm, the result), so
  // it is dark over the light Data page too; Help is the one dialog light mode names (the test below)
  assert.ok(scopes.includes('#modal'), 'a dialog is a dark scope on every page');
  // the confirm is a dialog of its own, appended to <body> outside #modal (ui/confirm.js)
  assert.match(read('../src/ui/confirm.js'), /d\.className = 'confirm-dlg';/);
  assert.ok(
    scopes.includes('dialog.confirm-dlg'),
    'and so is the confirm, which opens over the light Data page too',
  );
  // every scope that gets the dark tokens gets the dark ink as its own colour
  const inked = /\nbody,\s*#arena[^{]*\{\s*color: var\(--ink\);/.exec(theme)[0];
  for (const scope of ['#modal', 'dialog.confirm-dlg', "body[data-stage='game']"])
    assert.ok(inked.includes(`${scope},`), `${scope} takes the dark ink`);
  // the window behind a game stage is dark too (the root's own background is outside <body>'s tokens)
  assert.match(
    theme,
    /:root:has\(> body\[data-stage='game'\]\)\s*\{[^}]*color-scheme:\s*dark;[^}]*background:\s*var\(--stage-floor\)/,
  );
});
test('light mode reaches what is read: the reading stage through <html>, and the Help dialog by name', () => {
  const theme = read('../src/theme.css');
  const head = /([^{}]*)html\.theme-light:not\(\.a11y-high-contrast\)\s*\{/.exec(theme)[1];
  assert.match(head, /html\.theme-light:not\(\.a11y-high-contrast\) #modal:has\(\.rule-tabs\),\s*$/);
  assert.match(read('../src/ui/handbook.js'), /class="rule-tabs"/, 'Help is the dialog with the rule tabs');
  // no stylesheet turns a single page dark or light on its own any more
  for (const f of fs.readdirSync(new URL('../src/ui/css/', import.meta.url)))
    assert.doesNotMatch(read(`../src/ui/css/${f}`), /theme-light/, f);
});
test('high contrast names the same scopes, the dialog among them', () => {
  const a11y = read('../src/a11y.css');
  const HC = /html\.a11y-high-contrast,\s*html\.a11y-high-contrast\s+:is\(([^)]*)\)/;
  const hc = `${HC.exec(a11y)[1]},${HC.exec(read('../src/theme.css'))[1]}`;
  assert.equal(hc.split('dialog.confirm-dlg').length, 3, 'in both high-contrast lists');
  for (const scope of ["body[data-stage='game']", '#modal', 'dialog.confirm-dlg', '.gbar', '.ghead'])
    assert.ok(
      hc
        .split(',')
        .map(x => x.trim())
        .includes(scope),
      scope,
    );
});
test('the stripes beside a page header are mixed in every dark scope, not once at the root', () => {
  const theme = read('../src/theme.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const dark = /:root,\s*#arena[^{]*\{([^}]*)\}/.exec(theme)[1];
  assert.match(
    dark,
    /--stripe:\s*color-mix\(in srgb, var\(--ink\)/,
    'the dark block mixes them from its own ink',
  );
  const elsewhere = [...theme.matchAll(/([^{}]*)\{([^{}]*--stripe:[^{}]*)\}/g)].map(m => m[1].trim());
  assert.equal(
    elsewhere.length,
    2,
    `the dark block and light mode only: ${elsewhere.map(x => x.slice(-40))}`,
  );
});
