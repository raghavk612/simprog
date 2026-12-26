// The live football page's controller (src/sports/football/ui/live.js) on a stub host, in node (no DOM: no listeners,
// no field view): which match it opens. One page session keeps football's controller once its Game day has been drawn,
// and it watches every redraw of the page, so a soccer match played after a switch of sport must never be read as
// football's (soccer's own page guards the same way: tests/soccerGame.controller.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as F from '../src/sports/football/season.js';
import * as K from '../src/sports/soccer/season.js';
import { createFootballGame } from '../src/sports/football/ui/live.js';
import { nextGameOf, planOf, setPlanOf } from '../src/sports/football/ui/adapters.js';

const read = name => JSON.parse(fs.readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const t = (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key);

/** The page on `state`, with a host that records what it was asked to do. */
function pageOn(state) {
  const calls = [];
  const host = {
    state: () => state,
    save: () => calls.push('save'),
    render: () => calls.push('render'),
    root: () => ({ querySelector: () => null }),
    match: { start: s => F.match.start(s), finish: s => F.match.finish(s) },
    t,
    up: s => String(s).toUpperCase(),
    number: (v, d = 0) => Number(v).toFixed(d),
    dialog: { el: { open: false }, show: () => calls.push('dialog'), close: () => {} },
    confirm: async () => true,
    announce: () => {},
    notify: text => calls.push(`notify ${text}`),
    settings: () => ({}),
    keys: () => ({}),
    game: s => nextGameOf(s, F.match.team(s)),
    plan: planOf,
    setPlan: setPlanOf,
  };
  return { game: createFootballGame(host), calls };
}

test('the page opens a football match only: a soccer match in the save is never read as football', () => {
  const football = F.createGame(read('football'), 'Coach', 'standard', 7);
  F.match.start(football);
  const own = pageOn(football);
  own.game.mount();
  assert.equal(own.game.live?.m, football.match.m, 'its own match is on the page');
  own.game.dispose();

  // a soccer save in the middle of a match, after a switch of sport in the same session
  const soccer = K.createGame(read('soccer'), 'Coach', 'standard', 7);
  K.match.start(soccer);
  const other = pageOn(soccer);
  assert.doesNotThrow(() => other.game.mount());
  assert.equal(other.game.live, null, 'no match is opened for it');
  assert.deepEqual(other.calls, [], 'and nothing is saved or drawn');
  other.game.dispose();
});
