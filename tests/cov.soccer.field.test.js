// The soccer renderer of the 2D field view as the view itself calls it (src/ui/field2d/soccer.js): the cells under
// the pitch, the pitch in words, draw() on a stand-in context, a lofted ball off its shadow and the match's earlier
// goals as gold rings; and its words (soccerLabels.js) and its reading of one event (soccerPlay.js) at their edges.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as SC from '../src/sports/soccer/engine.js';
import { soccer, soccerScene, SOCCER_SAMPLE } from '../src/ui/field2d/soccer.js';
import {
  castOf,
  playResult,
  bannerOf,
  shotPoint,
  decided,
  isStrike,
  soccerTravel,
} from '../src/ui/field2d/soccerPlay.js';
import { SOCCER_LABELS, soccerLabel, soccerKey } from '../src/ui/field2d/soccerLabels.js';
import { makeLabel } from '../src/ui/field2d/labels.js';
import { PALETTE_NAMES } from '../src/ui/field2d/palette.js';
import { cleanPath, pathDuration } from '../src/ui/field2d/path.js';
import { toFieldEvent, rosterOf } from '../src/sports/soccer/ui/fieldEvent.js';

const COLORS = Object.freeze(Object.fromEntries(PALETTE_NAMES.map(name => [name, name])));
const WIDTH = 900;

// A 2D context that keeps what was painted: { op, fillStyle, strokeStyle, globalAlpha, text? }.
function recorder() {
  const calls = [],
    state = { fillStyle: '', strokeStyle: '', globalAlpha: 1, font: '10px serif', lineWidth: 1 };
  const mark = (op, extra = {}) => calls.push({ op, ...state, ...extra });
  const base = {
    calls,
    fill: () => mark('fill'),
    fillRect: () => mark('fillRect'),
    stroke: () => mark('stroke'),
    ellipse: (...v) => mark('ellipse', { at: v }),
    arc: (...v) => mark('arc', { at: v }),
    fillText: text => mark('text', { text }),
    measureText: text => ({ width: String(text).length * 7 }),
  };
  return new Proxy(base, {
    get: (target, key) => (key in target ? target[key] : key in state ? state[key] : () => {}),
    set: (target, key, value) => ((state[key] = value), true),
  });
}
const envOf = (playerOf = () => null, label = makeLabel()) => ({
  teams: { home: { name: 'Lake Washington', short: 'LW' }, away: { name: 'Juanita', short: 'JUA' } },
  label,
  up: s => String(s).toUpperCase(),
  playerOf,
});
const frameOf = (events, i, patch = {}) => {
  const event = events[i] ?? null;
  return {
    width: WIDTH,
    height: soccer.heightFor(WIDTH),
    model: soccer.model(events.slice(0, i + 1)),
    env: envOf(),
    event,
    pathTime: event?.path ? pathDuration(cleanPath(event.path)) : 0,
    resolved: true,
    atRest: false,
    fade: 1,
    sinceResolved: 1,
    reduced: false,
    situation: null,
    colors: COLORS,
    display: 'Display',
    body: 'Body',
    scale: 1,
    highContrast: false,
    ...patch,
  };
};
// A whole seeded match as the page hands it to the view.
function played(seed) {
  const m = SC.createMatch({
      home: SC.makeOpponent('Lake Washington', 72, seed * 2 + 1),
      away: SC.makeOpponent('Juanita', 70, seed * 2 + 2),
      seed,
    }),
    events = [];
  while (!m.over) events.push(toFieldEvent(m, SC.step(m)));
  return { m, events };
}

test('the cells under the pitch: a dash before the first minute, then the minute and both teams’ shots', () => {
  // Arrange
  const idle = frameOf([], -1, { event: null, model: soccer.model([]) }),
    shotFrame = frameOf(SOCCER_SAMPLE, 2);
  // Act
  const before = soccer.cells(idle),
    after = soccer.cells(shotFrame);
  // Assert
  assert.deepEqual(
    before.map(c => [c.id, c.value]),
    [
      ['minute', '–'],
      ['shots', '0–0'],
      ['onTarget', '0–0'],
    ],
  );
  assert.equal(before[0].label, 'MINUTE', 'the labels in the language’s capitals');
  assert.deepEqual(
    after.map(c => c.value),
    ['7’', '2–1', '2–0'],
    'home’s save and goal, away’s miss: three shots, two on target',
  );
});

test('the count does not run ahead of the play: a shot not yet decided is left out of the tally', () => {
  // Arrange: the third sample event (a miss) still in the air
  const frame = frameOf(SOCCER_SAMPLE, 2, { resolved: false, pathTime: 1 });
  // Act
  const cells = soccer.cells(frame);
  // Assert
  assert.equal(cells[1].value, '2–0', 'away’s shot is not counted yet');
});

test('the pitch in words: waiting before the first play, then the minute and the shots', () => {
  // Arrange
  const idle = frameOf([], -1, { event: null, model: soccer.model([]) }),
    live = frameOf(SOCCER_SAMPLE, 1),
    noMinute = frameOf([{ ...SOCCER_SAMPLE[0], minute: undefined }], 0);
  // Act / Assert
  const label = makeLabel();
  assert.equal(soccer.summary(idle), `${label('field2d.aria.soccer')} ${label('field2d.aria.waiting')}`);
  assert.match(soccer.summary(live), /Minute: 6’\. Shots: 2–0\./);
  assert.doesNotMatch(soccer.summary(noMinute), /Minute/, 'no minute, no minute in words');
});

test('draw() paints the scene through the renderer: the pitch, a lofted ball over its shadow, earlier goals in gold', () => {
  // Arrange: the sample's goal is an earlier shot when its miss is drawn; a long ball halfway along its flight
  const events = SOCCER_SAMPLE,
    long = events[2],
    path = cleanPath(long.path),
    lofted = path.find(p => p.a === 'long'),
    next = path[path.indexOf(lofted) + 1],
    mid = (lofted.t + next.t) / 2,
    frame = frameOf(events, 2, { pathTime: mid, resolved: false }),
    c = recorder();
  // Act
  soccer.draw(c, frame);
  const scene = soccerScene(frame);
  // Assert
  assert.ok(scene.ball.h > 0, 'the ball is in the air');
  assert.ok(
    c.calls.some(call => call.op === 'ellipse'),
    'its shadow is drawn on the grass',
  );
  assert.ok(
    c.calls.some(call => call.op === 'fill' && call.fillStyle === 'score'),
    'the earlier goal’s ring is filled gold',
  );
  assert.ok(
    c.calls.some(call => call.op === 'stroke' && call.strokeStyle === 'home'),
    'home’s save ring is open',
  );
});

test('a snapshot of a play on the ground and of a whistle: what is drawn, in pitch units', () => {
  // Arrange
  const events = [
      ...SOCCER_SAMPLE,
      {
        n: 3,
        minute: 40,
        side: null,
        kind: 'period',
        period: 'half',
        players: [],
        score: { home: 1, away: 0 },
      },
    ],
    play = frameOf(events, 0),
    whistle = frameOf(events, 3);
  // Act
  const a = soccer.snapshot(play),
    b = soccer.snapshot(whistle);
  // Assert
  assert.equal(a.result, 'soccer.ui.field.saved');
  assert.deepEqual(a.shot, { x: 88, y: 46, xg: 0.14, goal: false });
  assert.equal(b.banner, 'soccer.ui.field.half');
  assert.equal(b.shot, null);
  assert.equal(b.shots, 3, 'the shots so far stay on the pitch');
  assert.deepEqual(soccer.legend(), []);
});

test('the renderer’s words: the page’s translation, else the English here, else the key; placeholders filled', () => {
  // Arrange
  const translated = soccerLabel({
      label: (key, params) => (key === soccerKey('goal') ? `¡Gol! ${params?.n ?? ''}` : key),
    }),
    bare = soccerLabel(undefined),
    silent = soccerLabel({ label: () => 42 });
  // Act / Assert
  assert.equal(translated('goal', { n: 2 }), '¡Gol! 2');
  assert.equal(translated('saved'), SOCCER_LABELS.saved, 'untranslated: the English');
  assert.equal(bare('xg', { xg: '0.31' }), '0.31 xG');
  assert.equal(bare('pair', { home: 1 }), '1–{{away}}', 'a placeholder with no value is left as it is');
  assert.equal(bare('nothing'), 'soccer.ui.field.nothing', 'a word the renderer lacks is its key');
  assert.equal(silent('corner'), 'Corner', 'a translator that answers no text: the English');
});

test('one event read: the kicker and the keeper of a penalty, a penalty saved or missed, and the whistles’ words', () => {
  // Arrange
  const pk = made => ({
      n: 5,
      side: 'home',
      kind: 'pk',
      players: [9, 1],
      chance: { made },
      path: [
        { x: 89, y: 50, t: 0, a: 'shot' },
        { x: 100, y: 46, t: 0.6, a: made ? 'goal' : 'save' },
      ],
    }),
    wide = { ...pk(false), path: [pk(false).path[0], { x: 100, y: 70, t: 0.6, a: 'miss' }] };
  // Act / Assert: the keeper on his line unless he reached it
  const saved = castOf(pk(false));
  assert.deepEqual(
    saved.map(c => [c.id, c.role, c.team]),
    [
      [9, 'kicker', 'home'],
      [1, 'keeper', 'away'],
    ],
  );
  assert.deepEqual([saved[1].x, saved[1].y], [100, 46], 'he reached it');
  const missed = castOf(wide);
  assert.deepEqual([missed[1].x, missed[1].y], [98.5, 50], 'on his line in the goal’s mouth');
  assert.equal(playResult(pk(true)).word, 'pkGoal');
  assert.equal(playResult(pk(false)).word, 'pkSave');
  assert.equal(playResult(wide).word, 'pkMiss');
  assert.equal(isStrike(pk(true)), true, 'a kick of the shootout is struck at goal');
  assert.equal(shotPoint({ kind: 'tackle', path: [] }), null, 'no shot, no point');
  // the whistles and changes
  assert.equal(bannerOf({ kind: 'sub', players: [4], side: 'home' }).word, 'subBack');
  assert.equal(bannerOf({ kind: 'sub', players: [4, 5], side: 'home' }).word, 'sub');
  assert.equal(bannerOf({ kind: 'card', card: 'red', players: [3], side: 'away' }).tone, 'card-red');
  assert.equal(bannerOf({ kind: 'tactic', side: 'home' }).word, 'tactic');
  assert.equal(bannerOf({ kind: 'period', period: 'full' }).id, null);
  assert.equal(bannerOf({ kind: 'period' }), null, 'a period with no name says nothing');
  assert.equal(bannerOf({ kind: 'kickoff' }), null);
  assert.equal(playResult({ kind: 'kickoff', side: 'home' }), null);
});

test('one event read: the plays that are not shots, each with its two players where the play put them', () => {
  // Arrange
  const path = [
      { x: 40, y: 50, t: 0, a: 'pass' },
      { x: 55, y: 40, t: 1, a: 'clear' },
      { x: 70, y: 30, t: 2, a: 'out' },
    ],
    event = (kind, extra = {}) => ({ n: 1, side: 'home', kind, players: [7, 8], path, ...extra });
  // Act / Assert
  assert.deepEqual(
    castOf(event('tackle')).map(c => [c.role, c.team, c.x]),
    [
      ['winner', 'away', 70],
      ['loser', 'home', 67.6],
    ],
    'the tackled player beside the tackle, on his own side of it',
  );
  assert.deepEqual(castOf({ ...event('tackle'), side: 'away' })[1].x, 72.4);
  assert.deepEqual(
    castOf(event('intercept')).map(c => c.role),
    ['winner', 'loser'],
  );
  assert.deepEqual(
    castOf(event('clear')).map(c => [c.role, c.x]),
    [
      ['winner', 55],
      ['loser', 40],
    ],
  );
  assert.deepEqual(
    castOf({ ...event('clear'), path: path.slice(0, 1) }).map(c => c.role),
    ['winner', 'loser'],
  );
  assert.deepEqual(
    castOf(event('claim')).map(c => c.role),
    ['keeper', 'loser'],
  );
  assert.deepEqual(
    castOf(event('offside')).map(c => c.role),
    ['runner', 'passer'],
  );
  assert.deepEqual(
    castOf(event('out')).map(c => c.role),
    ['passer'],
  );
  assert.deepEqual(
    castOf(event('foul', { foulBy: 'home' })).map(c => [c.role, c.team]),
    [
      ['fouler', 'home'],
      ['fouled', 'away'],
    ],
  );
  assert.deepEqual(castOf(event('kickoff')), [], 'a kick-off names nobody');
  assert.deepEqual(castOf({ ...event('tackle'), path: [] }), [], 'no path, nobody on the pitch');
  assert.deepEqual(castOf(null), []);
  // the words of each
  assert.equal(playResult(event('foul', { penalty: true })).word, 'penalty');
  assert.equal(playResult(event('foul')).side, 'home', 'a foul by the defence: the moment is the attack’s');
  assert.equal(playResult(event('out', { stoppage: { kind: 'goalKick' } })).word, 'goalKick');
  assert.equal(playResult(event('out')).word, 'throwIn');
  assert.equal(playResult(event('clear', { stoppage: { kind: 'corner' } })).word, 'corner');
  assert.equal(playResult(event('clear')).word, 'clear');
  assert.equal(playResult(event('offside')).tone, 'whistle');
  assert.equal(playResult(event('block')).word, 'blocked');
  assert.equal(playResult(event('miss')).tone, 'dead');
  assert.ok(decided(event('tackle')) <= 2);
  assert.deepEqual(soccerTravel({ a: 'pass' }, {}, 30), { mode: 'ground', peak: 0 });
  assert.deepEqual(soccerTravel({ a: 'cross' }, {}, 100), { mode: 'air', peak: 10 }, 'never higher than 10');
});

// A blocked shot set up by a pass: the shooter (home), the passer who set it up (home) and the defender (away).
const SIDES_OF = { 9: 'home', 4: 'away', 7: 'home' };
const BLOCK = Object.freeze({
  n: 2,
  side: 'home',
  kind: 'block',
  players: [9, 7, 4],
  path: [
    { x: 60, y: 50, t: 0, a: 'pass' },
    { x: 80, y: 45, t: 1, a: 'shot' },
    { x: 84, y: 47, t: 1.3, a: 'block' },
  ],
});

test('a shot’s stopper by side when the page knows them, and by the engine’s order when it does not', () => {
  // Arrange
  const sideOf = id => SIDES_OF[id] ?? null;
  // Act
  const known = castOf(BLOCK, sideOf).filter(c => c.role !== 'maker'),
    unknown = castOf(BLOCK).filter(c => c.role !== 'maker');
  // Assert: by side, the defender is the away player whatever the order
  assert.deepEqual(
    known.map(c => [c.id, c.role, c.team]),
    [
      [9, 'shooter', 'home'],
      [4, 'defender', 'away'],
    ],
  );
  // without sides the engine's order is trusted: the stopper first
  assert.deepEqual(
    unknown.map(c => [c.id, c.role]),
    [
      [9, 'shooter'],
      [7, 'defender'],
    ],
  );
});

// BUG: castOf finds the point before the shot by identity in its own cleanPath() copy, while
// shotPoint() cleans the path again into new objects, so indexOf is always -1 and the player who set the shot up is
// never placed on the pitch. Kept as a todo: it passes once soccerPlay.js looks the point up in the same path.
test(
  'the player who set a shot up runs to the point he played it from',
  { todo: 'bug: src/ui/field2d/soccerPlay.js:79 looks the set-up point up in another copy of the path' },
  () => {
    // Arrange
    const sideOf = id => SIDES_OF[id] ?? null;
    // Act
    const known = castOf(BLOCK, sideOf),
      missed = castOf({ ...BLOCK, kind: 'miss', players: [9, 7] });
    // Assert
    assert.deepEqual(
      known.map(c => [c.id, c.role]),
      [
        [9, 'shooter'],
        [4, 'defender'],
        [7, 'maker'],
      ],
    );
    assert.deepEqual([known[2].x, known[2].y], [60, 50], 'from where he passed');
    assert.deepEqual(
      missed.map(c => c.role),
      ['shooter', 'maker'],
      'a miss names no stopper: the second set it up',
    );
  },
);

test('the whistles and cards are painted across the pitch with the player they are about', () => {
  // Arrange
  const events = [
      ...SOCCER_SAMPLE,
      {
        n: 3,
        minute: 20,
        side: 'away',
        kind: 'card',
        card: 'yellow',
        players: [19],
        score: { home: 1, away: 0 },
      },
      {
        n: 4,
        minute: 40,
        side: null,
        kind: 'period',
        period: 'half',
        players: [],
        score: { home: 1, away: 0 },
      },
      { n: 5, minute: 41, side: 'home', kind: 'sub', players: [12, 9], score: { home: 1, away: 0 } },
    ],
    env = envOf(
      id => ({ 19: { name: 'L. Haas', side: 'away' }, 12: { name: 'K. Ito', side: 'home' } })[id] ?? null,
    );
  // Act
  const said = [3, 4, 5].map(i => {
    const c = recorder();
    soccer.draw(c, frameOf(events, i, { env }));
    return c.calls.filter(call => call.op === 'text').map(call => call.text);
  });
  // Assert
  assert.ok(
    said[0].some(w => w.startsWith('YELLOW CARD')),
    said[0].join(' | '),
  );
  assert.ok(
    said[0].some(w => w.includes('L. HAAS') || w.includes('L. Haas')),
    said[0].join(' | '),
  );
  assert.ok(
    said[1].some(w => w.startsWith('HALFTIME')),
    said[1].join(' | '),
  );
  assert.ok(
    said[2].some(w => w.startsWith('SUBSTITUTION')),
    said[2].join(' | '),
  );
  assert.equal(playResult({ kind: 'save', side: 'away' }).side, 'home', 'a save is the keeper’s moment');
});

test('whole matches through the renderer: every frame a scene, every summary words, the cells always three', () => {
  // Arrange
  const { m, events } = played(9),
    roster = rosterOf(m),
    env = envOf(id => roster.get(id) ?? null);
  // Act / Assert
  for (let i = 0; i < events.length; i += 7) {
    const frame = frameOf(events, i, { env });
    assert.equal(soccer.cells(frame).length, 3);
    assert.equal(typeof soccer.summary(frame), 'string');
    assert.doesNotThrow(() => soccer.draw(recorder(), frame));
  }
});

test('painting in high contrast, at no text scale, with nothing played yet, and a red card across the pitch', () => {
  // Arrange
  const events = [
      ...SOCCER_SAMPLE,
      {
        n: 3,
        minute: 60,
        side: 'home',
        kind: 'card',
        card: 'red',
        players: [9],
        score: { home: 1, away: 0 },
      },
    ],
    idle = frameOf([], -1, { event: null, model: soccer.model([]), highContrast: true }),
    red = frameOf(events, 3, { scale: 0, highContrast: true });
  // Act
  const blank = recorder(),
    card = recorder();
  soccer.draw(blank, idle);
  soccer.draw(card, red);
  const snap = soccer.snapshot(idle);
  // Assert
  assert.ok(
    blank.calls.some(call => call.op === 'fillRect' && call.fillStyle === 'turf'),
    'the pitch is drawn with nothing on it',
  );
  assert.ok(
    !blank.calls.some(call => call.op === 'text' && /GOAL|SAVED/.test(call.text)),
    'no play, no result',
  );
  assert.ok(
    card.calls.some(call => call.op === 'text' && call.text.startsWith('RED CARD')),
    'the card’s word',
  );
  assert.ok(
    card.calls.some(call => call.op === 'fill' && call.fillStyle === 'turnover'),
    'a red card in its colour',
  );
  assert.deepEqual([snap.n, snap.ball, snap.result, snap.banner, snap.shot], [null, null, null, null, null]);
});
