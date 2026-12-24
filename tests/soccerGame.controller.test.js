// The live soccer page's controller (src/sports/soccer/ui/live.js) on a stub host, in node (no DOM: no listeners, no
// field view): which match it opens. The page in a browser is scripts/e2e/soccerGame.mjs and soccerSeason.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as F from '../src/sports/football/engine.js';
import * as SC from '../src/sports/soccer/engine.js';
import * as K from '../src/sports/soccer/season.js';
import { createSoccerGame } from '../src/sports/soccer/ui/live.js';
import { nextGameOf, planOf, setPlanOf, elevenOf } from '../src/sports/soccer/ui/adapters.js';

const data = JSON.parse(fs.readFileSync(new URL('./fixtures/soccer.json', import.meta.url), 'utf8'));
const t = (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key);

/** The page on `state`, with a host that records what it was asked to do. */
function pageOn(state) {
  const calls = [];
  const host = {
    state: () => state,
    save: () => calls.push('save'),
    render: () => calls.push('render'),
    root: () => ({ querySelector: () => null }),
    match: { start: s => K.match.start(s), finish: s => K.match.finish(s) },
    t,
    up: s => String(s).toUpperCase(),
    number: (v, d = 0) => Number(v).toFixed(d),
    dialog: { el: { open: false }, show: () => calls.push('dialog'), close: () => {} },
    confirm: async () => true,
    announce: () => {},
    notify: text => calls.push(`notify ${text}`),
    settings: () => ({}),
    keys: () => ({}),
    game: s => nextGameOf(s, K.match.team(s)),
    plan: planOf,
    setPlan: setPlanOf,
    eleven: elevenOf,
  };
  return { game: createSoccerGame(host), calls };
}

test('the page opens a soccer match only: a match of another sport in the save is never read as soccer', () => {
  const soccer = K.createGame(data, 'Coach', 'standard', 7);
  K.match.start(soccer);
  const own = pageOn(soccer);
  assert.match(own.game.page(), /data-scg="live"/);
  assert.equal(own.game.live?.m, soccer.match.m, 'its own match is on the page');

  // a football save in the middle of a game, as football's live page keeps it
  const m = F.createMatch({
    home: F.makeOpponent('Lake Washington', 72, 3),
    away: F.makeOpponent('Juanita', 70, 4),
    seed: 5,
  });
  for (let i = 0; i < 20; i++) F.step(m);
  const football = { ...soccer, sport: 'football', match: { m, kangs: 'home' } },
    other = pageOn(football);
  assert.doesNotThrow(() => other.game.mount());
  assert.equal(other.game.live, null, 'no match is opened for it');
  assert.doesNotMatch(other.game.page(), /data-scg="live"/);
});
