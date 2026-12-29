// Each new sport's chunk (src/sports/chunks/<sport>.js, the code the app downloads when that sport is played) adds its
// own Game day page to the registry. The real pages need the browser (the app's markup reads import.meta.env, the
// ticker listens on window), so this file runs the chunks themselves with their page modules stood in for (a resolve
// hook, for the imports a chunk makes and no other): what is checked is the registration, not the pages. node --test
// runs each file in its own process, so the hook reaches no other test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const STAND_INS = {
  'football/ui/game.js': "export const game = { standIn: 'football' };",
  // soccer's page module also carries the Roster board's action and its squad pictures' watch (chunks/soccer.js)
  'soccer/ui/game.js':
    "export const game = { standIn: 'soccer' }; export const actions = { 'roster-formation': () => {} }; export const startSquad = () => {};",
};
const CHUNK = /\/src\/sports\/chunks\/(football|soccer)\.js$/;
registerHooks({
  resolve(specifier, context, next) {
    if (CHUNK.test(context.parentURL ?? '')) {
      const page = Object.keys(STAND_INS).find(k => specifier.endsWith(k));
      if (page)
        return {
          url: `data:text/javascript,${encodeURIComponent(STAND_INS[page])}`,
          shortCircuit: true,
        };
    }
    return next(specifier, context);
  },
});

const { sportById } = await import('../src/sports/index.js');
await import('../src/sports/register.js');
const before = { football: sportById('football'), soccer: sportById('soccer') };
await import('../src/sports/chunks/football.js');
await import('../src/sports/chunks/soccer.js');

test('the chunks give football and soccer their own Game day page under the route "game"', () => {
  // Arrange: the chunks were imported above, after the season layers registered

  // Act
  const football = sportById('football'),
    soccer = sportById('soccer');

  // Assert
  assert.deepEqual(Object.keys(football.pages), ['game']);
  assert.equal(football.pages.game.standIn, 'football');
  assert.deepEqual(Object.keys(soccer.pages), ['game']);
  assert.equal(soccer.pages.game.standIn, 'soccer');
});

test('adding the pages keeps what the season layer registered and replaces the entry instead of changing it', () => {
  // Arrange
  const football = sportById('football'),
    soccer = sportById('soccer');

  // Act / Assert: a new frozen record, the season layer's own parts carried over
  assert.notEqual(football, before.football, 'the entry is replaced, never changed in place');
  assert.ok(Object.isFrozen(football));
  assert.deepEqual(before.football.pages, {}, 'the entry before had no page of its own');
  for (const [entry, old] of [
    [football, before.football],
    [soccer, before.soccer],
  ]) {
    assert.equal(entry.ready, true);
    assert.equal(entry.createGame, old.createGame);
    assert.equal(entry.validSave, old.validSave);
    assert.equal(entry.saveKey, old.saveKey);
  }
});

test('basketball keeps the shell’s own pages: no chunk registers a page for it', () => {
  // Arrange / Act
  const basketball = sportById('basketball');

  // Assert
  assert.deepEqual(basketball.pages, {});
});
