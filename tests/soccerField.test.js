// The soccer renderer of the 2D field view (src/ui/field2d/soccer.js, soccerPlay.js, soccerDraw.js): who an event
// names and where each stands, the shot's ring sized by its expected goals, the result in a word, the two elevens
// following the ball, and what is painted, read from a stand-in 2D context. Whole seeded matches of the soccer engine
// are drawn through it, so nothing the engine can say is left without a picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as SC from '../src/sports/soccer/engine.js';
import { soccer, soccerScene, SOCCER_SAMPLE } from '../src/ui/field2d/soccer.js';
import { castOf, playResult, bannerOf, shotPoint, decided, isStrike } from '../src/ui/field2d/soccerPlay.js';
import { ringRadius, paintSoccer } from '../src/ui/field2d/soccerDraw.js';
import { SOCCER_LABELS, soccerLabel, soccerKey } from '../src/ui/field2d/soccerLabels.js';
import { soccerLayout } from '../src/ui/field2d/geometry.js';
import { makeLabel } from '../src/ui/field2d/labels.js';
import { PALETTE_NAMES } from '../src/ui/field2d/palette.js';
import { cleanPath, onField, pathDuration } from '../src/ui/field2d/path.js';
import { toFieldEvent, toFieldEvents, shapeOf, rosterOf } from '../src/sports/soccer/ui/fieldEvent.js';

const COLORS = Object.freeze(Object.fromEntries(PALETTE_NAMES.map(name => [name, name])));
const match = (seed, options = {}) =>
  SC.createMatch({
    home: SC.makeOpponent('Lake Washington', 72, seed * 2 + 1),
    away: SC.makeOpponent('Juanita', 70, seed * 2 + 2),
    seed,
    ...options,
  });
// A match played to its end, with every event as the page hands it to the view (its shape as it stood then).
function playOut(seed, options) {
  const m = match(seed, options),
    events = [];
  while (!m.over) events.push(toFieldEvent(m, SC.step(m)));
  return { m, events };
}
/* A match played to its end, once: the tests read the same ones, and nobody changes one. */
const kept = new Map();
function played(seed, options = {}) {
  const key = `${seed} ${!!options.playoff}`;
  if (!kept.has(key)) kept.set(key, playOut(seed, options));
  return kept.get(key);
}
const envOf = m => {
  const roster = rosterOf(m);
  return {
    teams: { home: m.teams.home, away: m.teams.away },
    label: makeLabel(),
    up: s => String(s).toUpperCase(),
    playerOf: id => roster.get(id) ?? null,
  };
};
const frameOf = (env, events, i, patch = {}) => {
  const event = events[i],
    duration = pathDuration(cleanPath(event.path));
  return {
    width: 900,
    height: soccer.heightFor(900),
    model: soccer.model(events.slice(0, i + 1)),
    env,
    event,
    pathTime: duration,
    resolved: true,
    atRest: false,
    fade: 1,
    sinceResolved: 1,
    reduced: false,
    situation: null,
    ...patch,
  };
};
const find = (events, want) => events.findIndex(want);
// The first match from `seed` on that has an event of every kind a test shows.
function playedWith(seed, ...wants) {
  while (wants.some(want => find(played(seed).events, want) < 0)) seed++;
  return played(seed);
}
const isKind = (kind, card) => e => e.kind === kind && e.card === card;

// A 2D context that keeps what was painted: { op, fillStyle, strokeStyle, globalAlpha, text?, at? }.
function recorder() {
  const calls = [],
    state = { fillStyle: '', strokeStyle: '', globalAlpha: 1, font: '10px serif', lineWidth: 1 };
  let path = [];
  const mark = (op, extra = {}) => calls.push({ op, ...state, ...extra }),
    numbers = (...values) => values.forEach(v => assert.ok(Number.isFinite(v), `a coordinate is ${v}`));
  const base = {
    calls,
    beginPath: () => (path = []),
    moveTo: (x, y) => (numbers(x, y), path.push([x, y])),
    lineTo: (x, y) => (numbers(x, y), path.push([x, y])),
    arc: (x, y, r) => (numbers(x, y, r), assert.ok(r >= 0), path.push([x, y, r])),
    arcTo: (...v) => numbers(...v),
    ellipse: (...v) => numbers(...v.slice(0, 4)),
    fill: () => mark('fill', { path: [...path] }),
    stroke: () => mark('stroke', { path: [...path] }),
    fillRect: (...v) => (numbers(...v), mark('fillRect', { box: v })),
    strokeRect: (...v) => (numbers(...v), mark('strokeRect', { box: v })),
    fillText: (text, x, y) => (numbers(x, y), mark('text', { text, at: [x, y] })),
    measureText: text => ({ width: String(text).length * 7 }),
  };
  return new Proxy(base, {
    get: (target, key) => (key in target ? target[key] : key in state ? state[key] : () => {}),
    set: (target, key, value) => ((state[key] = value), true),
  });
}
const paint = frame => {
  const c = recorder();
  paintSoccer(
    c,
    { ...frame, colors: COLORS, display: 'Display', body: 'Body', scale: 1, highContrast: false },
    soccerScene(frame),
    soccerLayout(frame.width, frame.height),
  );
  return c.calls;
};
const words = calls => calls.filter(call => call.op === 'text').map(call => call.text);

test('every event of whole matches names players the pitch can place: each on his own team, at a point of the path', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 12; seed++) {
    const { m, events } = played(seed, { playoff: seed % 3 === 0 }),
      roster = rosterOf(m),
      sideOf = id => roster.get(id)?.side ?? null;
    for (const event of events) {
      const cast = castOf(event, sideOf);
      if (!onField(event)) {
        assert.deepEqual(cast, [], `${event.kind} has no place on the pitch`);
        continue;
      }
      kinds.add(event.kind);
      const path = cleanPath(event.path);
      assert.equal(new Set(cast.map(c => c.id)).size, cast.length, 'nobody twice');
      assert.ok(cast.length <= event.players.length);
      if (event.kind !== 'kickoff')
        assert.equal(cast.filter(c => c.key).length, 1, `${event.kind}: the play belongs to one player`);
      for (const c of cast) {
        assert.ok(event.players.includes(c.id));
        assert.equal(c.team, roster.get(c.id).side, `${event.kind} ${c.role}: on his own team`);
        assert.ok(c.x >= 0 && c.x <= 100 && c.y >= 0 && c.y <= 100);
        assert.ok(c.t >= 0 && c.t <= path.at(-1).t, `${event.kind} ${c.role}: reached during the play`);
      }
      // who is who: by what the engine's line says of them
      const by = role => cast.find(c => c.role === role),
        named = id => roster.get(id).name,
        { params } = event.text;
      if (isStrike(event)) assert.equal(named((by('shooter') ?? by('kicker')).id), params.name);
      if (event.kind === 'save') assert.equal(named(by('keeper').id), params.keeper);
      if (event.kind === 'block') assert.equal(named(by('defender').id), params.def);
      if (by('maker')) assert.equal(named(by('maker').id), params.from);
      if (['tackle', 'intercept', 'clear'].includes(event.kind))
        assert.equal(named(by('winner').id), params.name);
      if (event.kind === 'foul') assert.equal(named(by('fouler').id), params.name);
      // without the page's roster the engine's order is still read the same way
      assert.deepEqual(
        castOf(event).map(c => [c.id, c.role]),
        cast.map(c => [c.id, c.role]),
        `${event.kind}: the same roles by order alone`,
      );
      assert.ok(decided(event) <= path.at(-1).t);
    }
  }
  for (const kind of ['goal', 'save', 'miss', 'block', 'tackle', 'intercept', 'clear', 'claim', 'offside'])
    assert.ok(kinds.has(kind), `a ${kind} was drawn`);
  assert.ok(kinds.has('foul') && kinds.has('out'), 'and a foul and a ball out');
});

test('every result and every banner is a word the renderer has, in English here and in the page’s strings', () => {
  const strings = JSON.parse(
      fs.readFileSync(new URL('../src/sports/soccer/ui/strings.json', import.meta.url), 'utf8'),
    ),
    said = new Set();
  for (let seed = 1; seed <= 12; seed++)
    for (const event of played(seed, { playoff: seed % 3 === 0 }).events) {
      const word = onField(event) ? playResult(event) : bannerOf(event);
      if (event.kind === 'kickoff') assert.equal(word, null);
      else assert.ok(word, `${event.kind} says something`);
      if (word) said.add(word.word);
    }
  for (const word of said) assert.ok(SOCCER_LABELS[word], word);
  for (const word of ['goal', 'saved', 'wide', 'blocked', 'offside', 'foul', 'yellow', 'sub', 'half', 'full'])
    assert.ok(said.has(word), `${word} was said`);
  for (const [name, text] of Object.entries(SOCCER_LABELS))
    assert.equal(strings.en[soccerKey(name)], text, `${name}: the page’s English is the fallback`);
  // the page's translator is asked first; a key it lacks falls back to the English here
  const label = soccerLabel({ label: key => (key === soccerKey('goal') ? 'Gol' : key) });
  assert.deepEqual([label('goal'), label('saved')], ['Gol', 'Saved']);
  assert.equal(label('xg', { xg: 0.12 }), '0.12 xG');
});

test('a shot’s ring appears when it is struck, its area the chance’s xG, and turns to a goal’s only when decided', () => {
  const { m, events } = playedWith(3, isKind('goal')),
    env = envOf(m),
    i = find(events, e => e.kind === 'goal'),
    goal = events[i],
    struck = shotPoint(goal),
    at = (time, resolved) => soccerScene(frameOf(env, events, i, { pathTime: time, resolved }));
  assert.equal(at(struck.t - 0.2, false).shot, null, 'no ring before the shot');
  const flying = at(struck.t + 0.1, false).shot;
  assert.deepEqual([flying.x, flying.y, flying.xg], [struck.x, struck.y, goal.xg]);
  assert.equal(flying.goal, false, 'not a goal until it is one');
  assert.equal(at(Infinity, true).shot.goal, true);
  assert.equal(at(Infinity, true).result.word, 'goal');
  assert.equal(at(struck.t + 0.1, false).result, null, 'no word before it is decided');
  // the ring's area goes with xG over a small floor: four times the chance, twice the growth
  const grow = xg => ringRadius(xg) - ringRadius(0);
  assert.ok(Math.abs(grow(0.4) / grow(0.1) - 2) < 1e-9);
  assert.ok(ringRadius(0.02) < ringRadius(0.2) && ringRadius(0.2) < ringRadius(0.8));
  // the earlier shots stay on the pitch; the count takes this one in only once it is decided
  const before = events.slice(0, i).filter(e => ['goal', 'save', 'miss', 'block'].includes(e.kind));
  assert.equal(at(Infinity, true).past.length, before.length);
  const count = scene => scene.tally.home.shots + scene.tally.away.shots;
  assert.equal(count(at(struck.t + 0.1, false)), before.length);
  assert.equal(count(at(Infinity, true)), before.length + 1);
  assert.equal(soccer.snapshot(frameOf(env, events, i)).shot.goal, true);
});

test('the two elevens follow the ball, and a named player leaves his place for it as it reaches him', () => {
  const longSave = e => e.kind === 'save' && cleanPath(e.path).length >= 4,
    { m, events } = playedWith(5, longSave),
    env = envOf(m),
    i = find(events, longSave),
    event = events[i],
    path = cleanPath(event.path),
    scene = time => soccerScene(frameOf(env, events, i, { pathTime: time, resolved: time >= path.at(-1).t }));
  assert.equal(event.shape.home.length, 11);
  assert.equal(event.shape.away.length, 11);
  assert.equal(scene(0).dots.length, 22);
  // the shapes follow the ball up and down the pitch: everybody the way it goes, nobody off the pitch, a team
  // falling back closing up towards its own goal and a keeper hardly moving
  const cast = castOf(event, id => env.playerOf(id).side),
    late = path.at(-1).t,
    sweep = {
      ...event,
      players: [],
      kind: 'kickoff',
      path: [
        { x: 4, y: 50, t: 0, a: 'pass' },
        { x: 96, y: 50, t: 4, a: 'pass' },
      ],
    },
    at = time => soccerScene({ event: sweep, pathTime: time, resolved: false, env }).dots,
    [deep, high] = [at(0), at(4)],
    depth = (dots, side) => {
      const xs = dots.filter(d => d.team === side).map(d => d.x);
      return Math.max(...xs) - Math.min(...xs);
    };
  assert.equal(deep.length, 22);
  for (const [i, d] of deep.entries()) {
    const moved = high[i].x - d.x,
      keeper = event.shape[d.team].find(p => p.id === d.id).keeper;
    assert.ok(moved > 0, 'everybody follows the ball');
    assert.ok(
      keeper ? moved < 8 : moved > 15,
      `${keeper ? 'a keeper stays by his goal' : 'an outfield player goes with it'} (${moved})`,
    );
    for (const dot of [d, high[i]]) assert.ok(dot.x >= 2 && dot.x <= 98 && dot.y >= 2 && dot.y <= 98);
  }
  assert.ok(depth(deep, 'home') < depth(high, 'home') * 0.75, 'home closes up when the ball is by its goal');
  assert.ok(depth(high, 'away') < depth(deep, 'away') * 0.75, 'and away when it is by theirs');
  // the shooter is at the spot of the shot when the ball gets there, and was on his way before
  const shooter = cast.find(c => c.role === 'shooter'),
    there = scene(shooter.t).dots.find(d => d.id === shooter.id);
  assert.deepEqual([there.x, there.y, there.key, there.there], [shooter.x, shooter.y, true, true]);
  const early = scene(Math.max(0, shooter.t - 0.6)).dots.find(d => d.id === shooter.id);
  assert.equal(early.there, false);
  assert.ok(Math.hypot(early.x - shooter.x, early.y - shooter.y) > 0.01, 'still on his way');
  // his name is written once the ball is with him; the keeper's once the save is made
  assert.deepEqual(
    scene(shooter.t).tags.map(tag => tag.name),
    [env.playerOf(shooter.id).name],
  );
  assert.equal(scene(late).tags.length, 2);
  // an event with no shape (the preview's samples) still shows whom it names
  const bare = soccerScene({ event: SOCCER_SAMPLE[0], pathTime: 4.8, resolved: true, env });
  assert.deepEqual(
    bare.dots.map(d => [d.id, d.role, d.team]),
    [
      [9, 'shooter', 'home'],
      [7, 'keeper', 'away'],
    ],
  );
});

test('between two events nobody jumps: an event opens with both elevens where the last one left them, and they walk to their places', () => {
  // The engine's events are phases with play between them that is not told: the next one starts 12 m from where the
  // last ended on average, and after an interception about 37 m. Drawn as given, 20 players jumped at every event.
  const SETTLED_S = 1.2,
    NEAR = 0.6,
    byId = dots => new Map(dots.map(d => [d.id, d])),
    reach = (a, b) => Math.hypot((a.x - b.x) * 1.05, (a.y - b.y) * 0.68);
  let pairs = 0,
    worst = 0,
    moved = 0;
  for (const seed of [3, 5, 8]) {
    const { m, events } = played(seed),
      env = envOf(m);
    let last = -1;
    for (const [i, event] of events.entries()) {
      if (!onField(event)) continue;
      const before = last;
      last = i;
      if (before < 0 || !event.shape) continue;
      if (JSON.stringify(events[before].shape) !== JSON.stringify(event.shape)) continue; // a change was made between
      const left = byId(soccerScene(frameOf(env, events, before)).dots),
        open = soccerScene(frameOf(env, events, i, { pathTime: 0, resolved: false, sinceResolved: 0 })).dots,
        duration = pathDuration(cleanPath(event.path)),
        own = byId(soccerScene({ ...frameOf(env, events, i), model: soccer.model([event]) }).dots),
        end = byId(soccerScene(frameOf(env, events, i)).dots),
        still = byId(
          soccerScene(frameOf(env, events, i, { pathTime: 0, resolved: true, reduced: true })).dots,
        );
      for (const dot of open) {
        const was = left.get(dot.id);
        if (!was) continue;
        pairs++;
        worst = Math.max(worst, reach(was, dot));
        assert.ok(
          reach(was, dot) <= NEAR,
          `seed ${seed} event ${event.n}: ${dot.id} jumps ${reach(was, dot).toFixed(1)} m`,
        );
        moved += reach(was, end.get(dot.id)) > 3 ? 1 : 0;
      }
      // by the end of the event (and by SETTLED_S of a long one) everybody is where the event itself puts him
      for (const [id, dot] of end)
        assert.ok(reach(dot, own.get(id)) < 0.01, `event ${event.n}: ${id} never arrives`);
      if (duration >= SETTLED_S + 0.1) {
        const mid = byId(soccerScene(frameOf(env, events, i, { pathTime: SETTLED_S, resolved: false })).dots),
          alone = byId(
            soccerScene({
              ...frameOf(env, events, i, { pathTime: SETTLED_S, resolved: false }),
              model: soccer.model([event]),
            }).dots,
          );
        for (const [id, dot] of mid)
          assert.ok(reach(dot, alone.get(id)) < 0.01, `event ${event.n}: ${id} still walking`);
      }
      // reduced motion: nothing travels, so nobody walks either
      const stillAlone = byId(
        soccerScene({
          ...frameOf(env, events, i, { pathTime: 0, resolved: true, reduced: true }),
          model: soccer.model([event]),
        }).dots,
      );
      for (const [id, dot] of still)
        assert.ok(reach(dot, stillAlone.get(id)) < 0.01, `event ${event.n}: ${id} walks in reduced motion`);
    }
  }
  assert.ok(pairs > 5000, `${pairs} players compared`);
  assert.ok(moved > pairs / 4, 'the comparison is of events that do move the elevens');
  assert.ok(worst <= NEAR);
});

test('an event with no place on the pitch leaves the ball where it stopped and says its word across the middle', () => {
  const { m, events } = playedWith(7, isKind('card', 'yellow')),
    env = envOf(m),
    i = find(events, isKind('card', 'yellow')),
    card = events[i],
    scene = soccerScene(frameOf(env, events, i)),
    foul = events.slice(0, i).findLast(onField),
    end = cleanPath(foul.path).at(-1);
  assert.deepEqual([scene.ball.x, scene.ball.y], [end.x, end.y]);
  assert.deepEqual(scene.trail, []);
  assert.equal(scene.result, null);
  assert.deepEqual(
    [scene.banner.word, scene.banner.tone, scene.banner.name],
    ['yellow', 'card-yellow', env.playerOf(card.players[0]).name],
  );
  assert.equal(scene.dots.length, card.shape.home.length + card.shape.away.length);
  const whistle = find(events, e => e.kind === 'period' && e.period === 'half');
  assert.equal(soccerScene(frameOf(env, events, whistle)).banner.word, 'half');
  assert.deepEqual(soccer.plan(card), { duration: 0, decidedAt: 0 });
  // before the first play: nothing but the pitch
  const idle = soccerScene({ event: null, model: soccer.model([]), env });
  assert.deepEqual([idle.idle, idle.dots.length, idle.ball], [true, 0, null]);
  assert.match(soccer.summary({ event: null, model: soccer.model([]), env }), /No play yet\.$/);
});

test('a kick of the shootout shows the kicker and the keeper alone, and is no shot of the match', () => {
  let seed = 1,
    game = played(seed, { playoff: true });
  while (!game.m.shootout) game = played(++seed, { playoff: true });
  const { m, events } = game,
    env = envOf(m),
    i = find(events, e => e.kind === 'pk'),
    kick = events[i],
    scene = soccerScene(frameOf(env, events, i));
  assert.equal(kick.shape, undefined, 'no elevens at the kicks');
  assert.deepEqual(scene.dots.map(d => d.role).sort(), ['keeper', 'kicker']);
  assert.ok(['pkGoal', 'pkSave', 'pkMiss'].includes(scene.result.word));
  assert.equal(scene.shot.goal, kick.chance.made);
  assert.ok(!soccer.model(events).shots.some(shot => events[shot.n].kind === 'pk'));
  assert.equal(soccer.model(events).shots.length, events.filter(e => e.chance && e.kind !== 'pk').length);
});

test('painting: the pitch, both shapes of dot, a gold ring and the word for a goal, on a laptop and on a phone', () => {
  const { m, events } = playedWith(3, isKind('goal'), isKind('save'), isKind('card', 'yellow')),
    env = envOf(m),
    i = find(events, e => e.kind === 'goal'),
    scorer = env.playerOf(events[i].players[0]);
  for (const width of [364, 948]) {
    const calls = paint(frameOf(env, events, i, { width, height: soccer.heightFor(width) })),
      said = words(calls);
    assert.ok(calls.length > 100, `${width}: ${calls.length} marks`);
    assert.ok(said.includes('GOAL'), `${width}: the result is a word (${said.join(' | ')})`);
    assert.ok(said.includes(scorer.name.toUpperCase()), `${width}: the scorer is named`);
    assert.ok(
      said.some(w => / XG$/.test(w)),
      `${width}: the chance’s xG is written`,
    );
    assert.ok(said.includes('LW') && said.includes('JUA'), `${width}: each half carries its team’s letters`);
    assert.ok(
      calls.some(call => call.op === 'fill' && call.fillStyle === 'score'),
      `${width}: a goal’s ring is filled gold`,
    );
    for (const side of ['home', 'away'])
      assert.ok(
        calls.filter(call => call.op === 'fill' && call.fillStyle === side).length >= 11,
        `${width}: ${side}’s eleven is drawn`,
      );
    // home's dots are circles (an arc) and away's diamonds (four corners): never colour alone
    const shapeOfDot = (drawn, side) =>
      drawn.find(call => call.op === 'fill' && call.fillStyle === side && call.path.length).path.length;
    assert.deepEqual([shapeOfDot(calls, 'home'), shapeOfDot(calls, 'away')], [1, 4]);
    // a team's own shape wins: the coach's team away from home is round, as the page's charts draw it
    const away = {
        ...env,
        teams: {
          home: { ...env.teams.home, shape: 'diamond' },
          away: { ...env.teams.away, shape: 'round' },
        },
      },
      swapped = paint(frameOf(away, events, i, { width, height: soccer.heightFor(width) }));
    assert.deepEqual([shapeOfDot(swapped, 'home'), shapeOfDot(swapped, 'away')], [4, 1]);
    for (const call of calls.filter(x => x.op === 'text')) {
      const px = Number(/([\d.]+)px/.exec(call.font)[1]);
      assert.ok(px >= 9, `${width}: "${call.text}" is ${px}px`);
    }
    const numbered = said.filter(w => /^\d{1,2}$/.test(w)).length;
    assert.equal(numbered > 0, width > 700, `${width}: shirt numbers only where a dot has room`);
  }
  // a goal is a moment: its word is written half as large again as any other result's
  const sizeOf = (drawn, word) => Number(/([\d.]+)px/.exec(drawn.find(call => call.text === word).font)[1]),
    saved = find(events, e => e.kind === 'save');
  assert.ok(
    sizeOf(paint(frameOf(env, events, i)), 'GOAL') >=
      1.5 * sizeOf(paint(frameOf(env, events, saved)), 'SAVED'),
    'GOAL is the largest word on the pitch',
  );
  // reduced motion: the play fades in, the pitch does not
  const faded = paint(frameOf(env, events, i, { fade: 0.25, reduced: true }));
  assert.ok(faded.some(call => call.fillStyle === 'turf' && call.globalAlpha === 1));
  assert.ok(faded.filter(call => call.text === 'GOAL').every(call => call.globalAlpha <= 0.25));
  // a card is the card's own shape in its colour, beside its word
  const card = find(events, isKind('card', 'yellow')),
    drawn = paint(frameOf(env, events, card));
  assert.ok(words(drawn).some(w => w.startsWith('YELLOW CARD · ')));
  assert.ok(drawn.some(call => call.op === 'fill' && call.fillStyle === 'flag'));
});

/* Browsers do not agree on the canvas's 'middle' baseline. Measured with the game's fonts: Chrome and Firefox put the
   letters' own baseline a third of the type's size under the point they are given, WebKit (Safari) 0.4 of it, so there
   every word sat low on its plate and the letters on the grass 6 px under the middle of the pitch. */
const MIDDLE_EM = { 'Chrome and Firefox': 1 / 3, WebKit: 0.4 };
test('painting: every word sits at the same height in every browser, the letters on the grass in the middle of it', () => {
  const { m, events } = played(3),
    env = envOf(m),
    layout = soccerLayout(900, soccer.heightFor(900)),
    middle = layout.scale.y(50);
  for (const kind of ['goal', 'card']) {
    const texts = paint(
      frameOf(
        env,
        events,
        find(events, e => e.kind === kind),
      ),
    ).filter(call => call.op === 'text');
    assert.ok(texts.length >= 4, `${kind}: ${texts.length} words`);
    for (const call of texts) {
      const px = Number(/([\d.]+)px/.exec(call.font)[1]),
        [chrome, webkit] = Object.values(MIDDLE_EM).map(
          em => call.at[1] + (call.textBaseline === 'middle' ? em * px : 0),
        );
      assert.ok(
        Math.abs(chrome - webkit) < 0.01,
        `${kind}: "${call.text}" is ${(webkit - chrome).toFixed(1)} px lower in WebKit`,
      );
      // a capital is 0.7 of the type's size tall: half of that over its baseline is where the eye reads the word
      if (['LW', 'JUA'].includes(call.text))
        assert.ok(
          Math.abs(chrome - 0.35 * px - middle) < 0.04 * px,
          `"${call.text}" is ${(chrome - 0.35 * px - middle).toFixed(1)} px off the middle`,
        );
    }
  }
});

test('the adapter: an event with its shape as it stood, in pitch units, and never a change to the engine’s record', () => {
  const m = match(9),
    raw = SC.step(m),
    copy = JSON.stringify(raw),
    event = toFieldEvent(m, raw);
  assert.equal(JSON.stringify(raw), copy, 'the engine’s event is not changed');
  assert.equal(raw.shape, undefined);
  assert.deepEqual({ ...event, shape: undefined }, { ...raw, shape: undefined });
  const shape = shapeOf(m);
  assert.deepEqual(event.shape, shape);
  for (const side of ['home', 'away']) {
    assert.equal(shape[side].length, 11);
    assert.equal(shape[side].filter(p => p.keeper).length, 1);
    const ids = new Set(m.lineup[side].slots.map(i => m.teams[side].players[i].id));
    assert.ok(shape[side].every(p => ids.has(p.id) && p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100));
  }
  // home defends the left goal and away the right
  assert.ok(shape.home.find(p => p.keeper).x < 10 && shape.away.find(p => p.keeper).x > 90);
  assert.ok(
    shape.home.reduce((sum, p) => sum + p.x, 0) < shape.away.reduce((sum, p) => sum + p.x, 0),
    'home’s shape sits to the left of away’s',
  );
  // a red card leaves ten: the shape has no dot for a slot nobody stands in
  m.lineup.home.slots[10] = null;
  assert.equal(shapeOf(m).home.length, 10);
  // before the first event: one record with no words and no place on the pitch, the two elevens lined up
  const fresh = match(9),
    [lineUp, ...none] = toFieldEvents(fresh);
  assert.deepEqual([none.length, lineUp.kind, lineUp.side, lineUp.text], [0, 'lineup', null, undefined]);
  assert.deepEqual(lineUp.shape, shapeOf(fresh));
  const waiting = soccerScene({
    event: lineUp,
    model: soccer.model([lineUp]),
    pathTime: 0,
    resolved: true,
    env: envOf(fresh),
  });
  assert.deepEqual(
    [waiting.dots.length, waiting.ball, waiting.banner, waiting.result],
    [22, null, null, null],
  );
  assert.equal(fresh.events.length, 0, 'and nothing is added to the match');
  // a list for view.reset: only the last event carries the shape (the pitch at rest shows nothing older)
  SC.simTo(m, x => x.events.length >= 30);
  const list = toFieldEvents(m);
  assert.equal(list.length, m.events.length);
  assert.ok(list.slice(0, -1).every((e, i) => e === m.events[i]));
  assert.deepEqual(list.at(-1).shape, shapeOf(m));
  assert.equal(rosterOf(m).get(m.teams.away.players[3].id).side, 'away');
});
