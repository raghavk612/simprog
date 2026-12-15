import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { kitSceneHtml, SCENE_W, SCENE_H } from '../src/ui/views/kitScene.js';
import * as office from '../src/ui/views/staffScene.js';
import { stageOf } from '../src/ui/stage.js';
// The Jerseys page's kit wall (src/ui/views/kitScene.js): one still plate behind the page, laid out by the Staff
// page's rules for its office.
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const plate = new URL('../public/images/ui/kit-room.webp', import.meta.url);
const attr = (tag, name) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1];

test('the kit wall is decoration: hidden from assistive technology, its picture without words, nothing to focus', () => {
  // Act
  const html = kitSceneHtml('/base/'),
    img = html.match(/<img[^>]*>/g);
  // Assert
  assert.match(html, /^<div class="so-scene kr-scene" aria-hidden="true">/);
  assert.equal(img.length, 1);
  assert.equal(attr(img[0], 'src'), '/base/images/ui/kit-room.webp');
  assert.equal(attr(img[0], 'alt'), '');
  assert.equal(attr(img[0], 'decoding'), 'async');
  assert.ok(!/<(button|a|input)\b|tabindex/.test(html), 'nothing in it takes focus');
});

test('it is laid out by the office’s rules, so its plate is the office’s size', () => {
  // Act
  const html = kitSceneHtml();
  // Assert: the classes staff.css draws at --so-w by --so-h, and the size said on the picture
  assert.match(html, /class="so-room"><img class="so-plate"/);
  assert.equal(SCENE_W, office.SCENE_W);
  assert.equal(SCENE_H, office.SCENE_H);
  assert.match(html, new RegExp(` width="${SCENE_W}" height="${SCENE_H}"`));
  assert.equal(attr(html, 'src'), '/images/ui/kit-room.webp');
});

test('the plate has one size: the art script and the art page take SCENE_W by SCENE_H, and the picture is that size', () => {
  // Arrange
  const script = read('../scripts/art/kit-room.mjs'),
    page = read('../scripts/art/kit-room.html'),
    file = fs.readFileSync(plate);
  // Assert: the script renders at the view's constants, and the page's own defaults are the same
  assert.match(script, /ew = opt\.ew \?\? SCENE_W,/);
  assert.match(script, /eh = opt\.eh \?\? SCENE_H;/);
  assert.match(page, new RegExp(`\\{ ew: ${SCENE_W}, eh: ${SCENE_H},`));
  // Chrome writes an extended WebP (VP8X): its canvas size is 24 bits each at bytes 24 and 27, less one
  assert.equal(file.toString('ascii', 0, 4), 'RIFF');
  assert.equal(file.toString('ascii', 12, 16), 'VP8X');
  assert.equal(file.readUIntLE(24, 3) + 1, SCENE_W, 'width');
  assert.equal(file.readUIntLE(27, 3) + 1, SCENE_H, 'height');
});

test('the plate stays small: under 150 KB', () => {
  // Act
  const size = fs.statSync(plate).size;
  // Assert
  assert.ok(size < 150 * 1024, `plate ${size}`);
});

test('the Jerseys page takes the room’s rules with the Staff page: dark tokens, the header’s scrim, hidden in high contrast', () => {
  // Arrange
  const bare = css => css.replace(/\/\*[\s\S]*?\*\//g, ''),
    theme = bare(read('../src/theme.css')),
    a11y = bare(read('../src/a11y.css')),
    staff = bare(read('../src/ui/css/staff.css'));
  const both = "body:is([data-view='staff'], [data-view='locker'])";
  // Assert: the bar over the room is dark in both themes, and reaches high contrast, on both pages. Both are game
  // screens (ui/stage.js), and a game stage and the bar are dark scopes in the theme and in high contrast, so neither
  // page is named one by one any more
  for (const v of ['staff', 'locker']) assert.equal(stageOf(v), 'game', v);
  for (const css of [theme, a11y]) {
    assert.ok(css.includes("body[data-stage='game']"), 'a game stage is a dark scope');
    // in the same list of scopes as the game stage, whatever else is named between them (the dialogs)
    assert.ok(/body\[data-stage='game'\],[^{}]*\.gbar,/.test(css), 'and so is the bar, on every page');
    assert.ok(!css.includes("body[data-view='locker'] .gbar"), 'no page is turned dark on its own');
  }
  assert.ok(staff.includes(`${both} .workspace`));
  assert.ok(staff.includes(`${both} .content`));
  assert.ok(staff.includes(`${both} .page-head::before`));
  assert.ok(a11y.includes(`.a11y-high-contrast ${both} .workspace`));
  assert.match(a11y, /\.a11y-high-contrast \.so-scene \{\s*display: none;/);
});
