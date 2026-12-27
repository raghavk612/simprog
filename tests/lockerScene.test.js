// The Locker room's room (src/ui/views/lockerScene.js): one still plate behind the page and the mark hung on its back
// wall. The plate's trophy case holds the sport's ball, so football and soccer bring a plate of their own
// (art.lockerRoom, rendered by scripts/art/locker-room.html with `ball`); basketball's room is as it always was.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { lockerSceneHtml, SCENE_W, SCENE_H } from '../src/ui/views/lockerScene.js';

const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8');
const image = name => fs.readFileSync(new URL(`../public/images/ui/${name}.webp`, import.meta.url));
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const attr = (tag, name) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1];
const plateOf = html => html.match(/<img class="lr-plate"[^>]*>/)[0];
// A lossy WebP's size, from its first frame's header (the plates are saved without an extended header).
const sizeOf = file => {
  assert.equal(file.toString('latin1', 0, 4) + file.toString('latin1', 8, 16), 'RIFFWEBPVP8 ');
  return [file.readUInt16LE(26) & 0x3fff, file.readUInt16LE(28) & 0x3fff];
};
const BASKETBALL = 'locker-room';
const OTHER_SPORTS = ['football', 'soccer'];

test('basketball’s Locker room is the room it has on main: the same markup and the same picture', () => {
  // Act
  const html = lockerSceneHtml('/base/');

  // Assert
  assert.equal(sha(html), '8f953b6adebc255bdead2977a7b91b19f6926fd5dd205011343b00c407fa27c9');
  assert.equal(attr(plateOf(html), 'src'), '/base/images/ui/locker-room.webp');
  assert.equal(lockerSceneHtml('/base/', undefined), html, 'a save with no plate of its own is basketball’s');
  assert.equal(
    sha(image(BASKETBALL)),
    'f2ec7c8c62d984b51e20a733e7e78a73368b350c27a0539bb068d1786df01de1',
    'basketball’s plate, byte for byte',
  );
  assert.equal(
    sportById('basketball').art?.lockerRoom,
    undefined,
    'basketball names no plate: the room’s default',
  );
});

for (const id of OTHER_SPORTS) {
  test(`${id}’s Locker room is its own plate, with its ball in the trophy case and no basketball`, () => {
    // Arrange
    const plate = sportById(id).art.lockerRoom;

    // Act
    const html = lockerSceneHtml('/base/', plate),
      img = plateOf(html);

    // Assert
    assert.equal(plate, `locker-room-${id}`);
    assert.equal(attr(img, 'src'), `/base/images/ui/locker-room-${id}.webp`);
    assert.equal(html.match(/<img[^>]*>/g).length, 1, 'one plate, so basketball’s is never downloaded');
    assert.doesNotMatch(html, /locker-room\.webp/);
    assert.equal(
      html.replace(`locker-room-${id}.webp`, 'locker-room.webp'),
      lockerSceneHtml('/base/'),
      'the rest of the room is the shared one',
    );
  });

  test(`${id}’s plate is a picture of the room’s own size, and not basketball’s picture`, () => {
    // Act
    const file = image(`locker-room-${id}`);

    // Assert: css/lockers.css draws every plate at SCENE_W by SCENE_H
    assert.deepEqual(sizeOf(file), [SCENE_W, SCENE_H]);
    assert.notEqual(sha(file), sha(image(BASKETBALL)));
    assert.ok(file.length < 160 * 1024, `${file.length} bytes: about the weight of basketball’s`);
  });
}

test('the three plates differ only by what stands in the case: the same size, each its own file', () => {
  // Act
  const files = [BASKETBALL, ...OTHER_SPORTS.map(id => `locker-room-${id}`)].map(image);

  // Assert
  for (const file of files) assert.deepEqual(sizeOf(file), [SCENE_W, SCENE_H]);
  assert.equal(new Set(files.map(sha)).size, files.length);
});

test('the Locker room page draws the plate of the save’s sport', () => {
  // Assert
  assert.match(
    read('../src/ui/screens/lockers.js'),
    /lockerSceneHtml\(import\.meta\.env\.BASE_URL, otherSport\(state\)\?\.art\?\.lockerRoom\)/,
  );
});

test('the renderer draws basketball’s balls unless it is asked for another sport’s', () => {
  // Arrange
  const page = read('../scripts/art/locker-room.html');

  // Assert: the two sports' balls are branches of their own, and the default is the one the shipped plate came from
  assert.match(page, /if \(P\.ball === 'football'\) \{/);
  assert.match(page, /\} else if \(P\.ball === 'soccer'\) \{/);
  assert.match(
    page,
    /\} else \{\n {2}const ball = new THREE\.Mesh\(new THREE\.SphereGeometry\(0\.12, 64, 32\)/,
  );
});
