import test from 'node:test';
import assert from 'node:assert/strict';
import { drawJumbotron, scoreboardData } from '../src/scoreboard.js';
import { Arena } from '../src/arena.js';

const context = () => {
  const labels = [];
  return {
    labels,
    ctx: new Proxy(
      {},
      {
        get: (_, key) => {
          if (key === 'fillText') return value => labels.push(String(value));
          if (key === 'measureText') return value => ({ width: String(value).length * 40 });
          if (key === 'createLinearGradient') return () => ({ addColorStop() {} });
          return () => {};
        },
        set: () => true,
      },
    ),
  };
};
const state = {
  week: 0,
  finished: false,
  results: [],
  schedule: [{ opponent: 'Liberty' }],
  players: [],
  match: {
    home: 30,
    away: 28,
    possession: 20,
    timeouts: 2,
    events: [],
    clock: { period: 2, sec: 83 },
    fouls: { home: [0, 0, 0, 0], away: [0, 0, 0, 0] },
  },
};

test('jumbotron displays the current match, then final and next-game states, without reference-image scores', () => {
  const { ctx, labels } = context();
  drawJumbotron(ctx, 2048, 768, scoreboardData(state, 30, 28));
  for (const value of ['KANGS', 'LIBERTY', '30', '28', '1:23', 'PERIOD 2'])
    assert.ok(labels.includes(value), value);
  assert.ok(!labels.includes('12') && !labels.includes('13'), 'no sample/reference scores');
  labels.length = 0;
  drawJumbotron(ctx, 2048, 768, { ...scoreboardData(state, 30, 28), final: true, clock: '0:00' });
  assert.ok(labels.includes('FINAL') && labels.includes('0:00'));
  labels.length = 0;
  drawJumbotron(ctx, 2048, 768, scoreboardData({ ...state, match: null }, 30, 28));
  assert.ok(labels.includes('NEXT GAME') && labels.includes('0'));
  assert.ok(!labels.includes('30') && !labels.includes('28'), 'previous score cannot leak into next game');
});

test('arena jumbotron keeps its score cache and redraws when the presented score changes', () => {
  const { ctx, labels } = context();
  const arena = {
    state,
    jumbotron: {},
    oppAsked: new Set(['Liberty']),
    boardCanvas: { getContext: () => ctx, width: 2048, height: 768 },
    boardTex: { needsUpdate: false },
  };
  Arena.prototype.score.call(arena, 30, 28);
  const count = labels.length;
  assert.ok(count > 0 && arena.boardTex.needsUpdate);
  arena.boardTex.needsUpdate = false;
  Arena.prototype.score.call(arena, 30, 28);
  assert.equal(labels.length, count, 'unchanged board is not painted every frame');
  assert.equal(arena.boardTex.needsUpdate, false);
  Arena.prototype.score.call(arena, 32, 28);
  assert.ok(labels.includes('32') && arena.boardTex.needsUpdate);
});
