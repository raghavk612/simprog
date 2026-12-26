// The 2D field's pure helpers at their edges: the geometry (src/ui/field2d/geometry.js) on small and odd-shaped
// canvases, the ball's path (path.js) with points that are missing, single or simultaneous, the palette (palette.js)
// probes and team tokens, the labels (labels.js) with a translator that answers oddly, and the timeline (timeline.js)
// with times that are missing or out of range. tests/field2d.test.js covers the ordinary plays.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FOOTBALL_FIELD,
  SOCCER_PITCH,
  clamp,
  fieldScale,
  fitRect,
  footballHeight,
  footballLayout,
  fromFieldX,
  otherSide,
  soccerHeight,
  soccerLayout,
  toFieldX,
} from '../src/ui/field2d/geometry.js';
import {
  ballAt,
  cleanPath,
  decidedAt,
  firstPoint,
  onField,
  pathDuration,
  trailTo,
} from '../src/ui/field2d/path.js';
import { PALETTE_NAMES, applyTeamTokens, checkTeamTokens, createPalette } from '../src/ui/field2d/palette.js';
import { DEFAULT_LABELS, makeLabel } from '../src/ui/field2d/labels.js';
import { TIMING, frameAt, makeTimeline } from '../src/ui/field2d/timeline.js';

const close = (a, b, eps = 1e-9, what = '') => assert.ok(Math.abs(a - b) <= eps, `${what} ${a} ≈ ${b}`);
const ground = () => ({ mode: 'ground', peak: 0 });
const air = peak => () => ({ mode: 'air', peak });
const jump = () => ({ mode: 'jump', peak: 0 });

// ---- geometry ----

test('clamp holds a value inside its range, and otherSide swaps home and away', () => {
  // Arrange / Act / Assert
  assert.equal(clamp(-3, 0, 10), 0);
  assert.equal(clamp(30, 0, 10), 10);
  assert.equal(clamp(4, 0, 10), 4);
  assert.equal(otherSide('home'), 'away');
  assert.equal(otherSide('away'), 'home');
});

test('a yard line turns for away on any length of field, and turning twice puts it back', () => {
  // Arrange
  const pitch = SOCCER_PITCH.length;

  // Act / Assert
  assert.equal(toFieldX('away', 30, pitch), 70);
  assert.equal(toFieldX('home', 30, pitch), 30);
  assert.equal(fromFieldX('away', toFieldX('away', 12)), 12);
  assert.equal(toFieldX('away', 0), FOOTBALL_FIELD.length);
});

test('a field scale turns units to pixels both ways, and lengths across the field by its own scale', () => {
  // Arrange
  const scale = fieldScale({ x: 10, y: 20, w: 200, h: 100 }, { min: 0, max: 100, width: 50 });

  // Act
  const p = scale.px({ x: 50, y: 25 });

  // Assert
  assert.deepEqual(p, { x: 110, y: 70 });
  assert.equal(scale.yardsX(p.x), 50);
  assert.equal(scale.yardsY(p.y), 25);
  assert.equal(scale.len(10), 20);
  assert.equal(scale.lenY(10), 20);
  assert.ok(Object.isFrozen(scale));
});

test('a rectangle fitted in a box too wide for it is centred across, one too tall is centred down', () => {
  // Arrange / Act
  const wide = fitRect({ x: 0, y: 0, w: 400, h: 100 }, 2),
    tall = fitRect({ x: 0, y: 0, w: 100, h: 400 }, 2);

  // Assert
  assert.deepEqual(wide, { x: 100, y: 0, w: 200, h: 100 });
  assert.deepEqual(tall, { x: 0, y: 175, w: 100, h: 50 });
});

test('a football canvas never pads or gaps less than its floor, and its chart is never shorter than a phone needs', () => {
  // Arrange
  const tiny = 100,
    huge = 4000;

  // Act
  const small = footballLayout(tiny, footballHeight(tiny)),
    big = footballLayout(huge, footballHeight(huge));

  // Assert
  assert.equal(small.pad, 6);
  assert.equal(small.gap, 4);
  assert.equal(small.chart.h, 72);
  assert.equal(big.pad, 14);
  assert.equal(big.gap, 10);
  assert.equal(big.chart.h, 104);
});

test('a football canvas with no room left for the field draws none, without negative sizes', () => {
  // Arrange / Act
  const layout = footballLayout(300, 50),
    zero = footballLayout(0, 0);

  // Assert
  assert.equal(layout.field.w, 0);
  assert.equal(layout.field.h, 0);
  assert.ok(zero.field.w >= 0 && zero.chart.w >= 0);
  assert.equal(footballHeight(0) > 0, true, 'the pads and the chart still want their room');
});

test('a soccer canvas is as tall as a 105 by 68 m pitch needs, and a short one fits the pitch inside, centred', () => {
  // Arrange
  const width = 1050;

  // Act
  const height = soccerHeight(width),
    fitted = soccerLayout(width, height),
    short = soccerLayout(width, 200);

  // Assert
  close(fitted.pitch.w / fitted.pitch.h, 105 / 68, 1e-2);
  close(fitted.pitch.x, fitted.pad, 1, 'the rounded height leaves at most a pixel either side');
  assert.ok(short.pitch.h <= 200 - 2 * short.pad + 1e-9);
  assert.ok(short.pitch.x > short.pad, 'centred across');
  assert.equal(short.scale.x(0), short.pitch.x);
  assert.equal(short.scale.x(SOCCER_PITCH.length), short.pitch.x + short.pitch.w);
  assert.equal(soccerLayout(0, 0).pitch.w, 0);
});

// ---- path ----

test('cleanPath: anything that is not a list is no path, and a point’s action is kept only when it is words', () => {
  // Arrange
  const raw = [null, { x: 1, y: 2, t: 5, a: 7 }, { x: 'a', y: 2, t: 6 }, { x: 3, y: 4, t: 6, a: 'catch' }];

  // Act
  const path = cleanPath(raw);

  // Assert
  assert.deepEqual(cleanPath(undefined), []);
  assert.deepEqual(cleanPath('path'), []);
  assert.deepEqual(cleanPath([{ x: NaN, y: 0, t: 0 }]), []);
  assert.deepEqual(path, [
    { x: 1, y: 2, t: 0, a: '' },
    { x: 3, y: 4, t: 1, a: 'catch' },
  ]);
  assert.ok(Object.isFrozen(path[0]));
});

test('an empty path lasts nothing, has no ball and is decided at once', () => {
  // Arrange
  const empty = [];

  // Act / Assert
  assert.equal(pathDuration(empty), 0);
  assert.equal(ballAt(empty, 1, ground), null);
  assert.deepEqual(trailTo(empty, 1, ground), []);
  assert.equal(decidedAt(empty, new Set(['tackle'])), 0);
  assert.equal(firstPoint(empty, ['tackle']), null);
});

test('a path of one point holds the ball there whatever the time', () => {
  // Arrange
  const path = cleanPath([{ x: 40, y: 20, t: 3, a: 'spot' }]);

  // Act
  const at = ballAt(path, -1, air(9));

  // Assert
  assert.deepEqual(at, { x: 40, y: 20, h: 0, air: false, i: 0, a: 'spot' });
});

test('a ball in the air is highest half way, on the ground at each end; two points at one time are a step', () => {
  // Arrange
  const path = cleanPath([
    { x: 0, y: 0, t: 0, a: 'pass' },
    { x: 10, y: 0, t: 1, a: 'catch' },
    { x: 20, y: 0, t: 1, a: 'out' },
    { x: 30, y: 0, t: 2 },
  ]);

  // Act
  const start = ballAt(path, 0, air(4)),
    middle = ballAt(path, 0.5, air(4)),
    step = trailTo(path, 1.5, ground);

  // Assert
  assert.equal(start.air, false, 'not yet thrown');
  assert.equal(start.h, 0);
  assert.equal(middle.air, true);
  assert.equal(middle.h, 4);
  assert.equal(middle.a, 'pass');
  assert.equal(step[1].u, 1, 'a segment with no time is covered at once');
  assert.equal(step.length, 3);
});

test('a ball set down at the next spot (a jump) stays where it was until its time comes', () => {
  // Arrange
  const path = cleanPath([
    { x: 0, y: 0, t: 0, a: 'incomplete' },
    { x: 25, y: 10, t: 1 },
  ]);

  // Act
  const at = ballAt(path, 0.9, jump),
    after = ballAt(path, 1, jump);

  // Assert
  assert.deepEqual(at, { x: 0, y: 0, h: 0, air: false, i: 0, a: 'incomplete' });
  assert.deepEqual([after.x, after.y], [25, 10]);
});

test('the trail stops before a stretch the ball has not reached, and decided is the first deciding point', () => {
  // Arrange
  const path = cleanPath([
    { x: 0, y: 0, t: 0, a: 'snap' },
    { x: 5, y: 0, t: 1, a: 'run' },
    { x: 9, y: 0, t: 2, a: 'tackle' },
  ]);

  // Act / Assert
  assert.deepEqual(trailTo(path, 0, ground), []);
  assert.equal(trailTo(path, 1, ground).length, 1);
  assert.equal(decidedAt(path, new Set(['tackle'])), 2);
  assert.equal(decidedAt(path, new Set(['fumble'])), 2, 'nothing decides it early: the end');
  assert.equal(firstPoint(path, ['run', 'tackle']).a, 'run');
  assert.equal(firstPoint(path, ['kick']), null);
});

test('onField: an event with a path or a line of scrimmage is on the field; a timeout, or nothing, is not', () => {
  // Arrange / Act / Assert
  assert.equal(onField(null), false);
  assert.equal(onField({ kind: 'timeout' }), false);
  assert.equal(onField({ yardLine: 0 }), true);
  assert.equal(onField({ path: [{ x: 1, y: 1, t: 0 }] }), true);
  assert.equal(onField({ path: [{ x: 1 }] }), false);
});

// ---- palette ----

// Just enough page for the probes: elements that hold children and a computed style per probe.
function probePage({ width = '100px', contrast = false } = {}) {
  const make = () => {
    const el = {
      className: '',
      style: { cssText: '', props: {}, setProperty: (k, v) => (el.style.props[k] = v) },
      attributes: {},
      children: [],
      parent: null,
      setAttribute: (k, v) => (el.attributes[k] = v),
      append: (...kids) => {
        for (const k of kids) k.parent = el;
        el.children.push(...kids);
      },
      remove: () => {
        if (el.parent) el.parent.children = el.parent.children.filter(c => c !== el);
      },
      closest: sel => (contrast && sel === '.a11y-high-contrast' ? {} : null),
    };
    return el;
  };
  const doc = {
    createElement: make,
    defaultView: {
      getComputedStyle: el => ({
        color: el.style.cssText,
        fontFamily: el.className,
        width: el.className.includes('scale') ? width : '',
      }),
    },
  };
  const root = make();
  root.ownerDocument = doc;
  return root;
}

test('the palette has one hidden probe per colour, and reads each as the page computes it', () => {
  // Arrange
  const root = probePage();

  // Act
  const palette = createPalette(root),
    read = palette.read();

  // Assert
  const holder = root.children[0];
  assert.equal(holder.className, 'f2d-probes');
  assert.equal(holder.attributes['aria-hidden'], 'true');
  assert.equal(holder.children.length, PALETTE_NAMES.length + 3);
  assert.equal(read.colors.turf, 'color: var(--f2d-turf)');
  assert.equal(read.colors['ball-edge'], 'color: var(--f2d-ball-edge)');
  assert.match(read.display, /f2d-probe-display/);
  assert.match(read.body, /f2d-probe-body/);
  assert.equal(read.scale, 1);
  assert.equal(read.highContrast, false);
  palette.remove();
  assert.equal(root.children.length, 0, 'remove takes the probes away');
});

test('a scale probe with no width reads as no text-size change; high contrast is read from the page', () => {
  // Arrange
  const blank = createPalette(probePage({ width: 'auto' })),
    bigger = createPalette(probePage({ width: '125px', contrast: true }));

  // Act / Assert
  assert.equal(blank.read().scale, 1);
  assert.equal(bigger.read().scale, 1.25);
  assert.equal(bigger.read().highContrast, true);
});

test('team colours: token names are set on the view, nothing given sets nothing, anything else is refused', () => {
  // Arrange
  const root = probePage();

  // Act
  applyTeamTokens(root, 'home', { color: '--sec-week', ink: '--ink' });
  applyTeamTokens(root, 'away', undefined);
  applyTeamTokens(root, 'away', { color: null });

  // Assert
  assert.deepEqual(root.style.props, { '--f2d-home': 'var(--sec-week)', '--f2d-home-ink': 'var(--ink)' });
  assert.doesNotThrow(() => checkTeamTokens(undefined));
  assert.doesNotThrow(() => checkTeamTokens({ home: { color: '--a' } }));
  for (const bad of [42, 'red', '--bad token', '#fff', '--x;color:red'])
    assert.throws(
      () => checkTeamTokens({ away: { ink: bad } }),
      /teams\.away\.ink must be a theme token name/,
      String(bad),
    );
});

// ---- labels ----

test('labels: no translator, or one that does not answer in words, gets the English kept with the view', () => {
  // Arrange
  const none = makeLabel(),
    notAFunction = makeLabel('t'),
    numbers = makeLabel(() => 42);

  // Act / Assert
  assert.equal(none('field2d.kickoff'), DEFAULT_LABELS['field2d.kickoff']);
  assert.equal(notAFunction('field2d.kickoff'), 'Kickoff');
  assert.equal(numbers('field2d.kickoff'), 'Kickoff');
});

test('labels: a key the view does not know is handed back, and a placeholder with no value stays as written', () => {
  // Arrange
  const label = makeLabel(key => key);

  // Act / Assert
  assert.equal(label('field2d.unknown'), 'field2d.unknown');
  assert.equal(label('field2d.drive', { plays: 3 }), '3 plays, {{yards}} yd');
  assert.equal(label('field2d.drive', { plays: 0, yards: -2 }), '0 plays, -2 yd');
  assert.equal(label('field2d.none'), 'None yet', 'a key with no placeholders, no params');
});

test('labels: the page’s own words are used whenever it has them', () => {
  // Arrange
  const label = makeLabel((key, params) => `fr:${key}:${params?.n ?? ''}`);

  // Act / Assert
  assert.equal(label('field2d.result.gain', { n: 4 }), 'fr:field2d.result.gain:4');
});

// ---- timeline ----

test('a timeline with no duration or a negative one has no travel, and is decided when its lead-in ends', () => {
  // Arrange / Act
  const none = makeTimeline({}),
    negative = makeTimeline({ duration: -3, decidedAt: 2 });

  // Assert
  assert.equal(none.travel, 0);
  assert.equal(none.resolveAt, TIMING.lead);
  assert.equal(none.total, TIMING.lead + TIMING.tail);
  assert.equal(negative.travel, 0);
  assert.equal(negative.resolveAt, TIMING.lead, 'never decided after the path is done');
});

test('a play decided before its start, or with no decision given, is decided at the start or the end of its path', () => {
  // Arrange / Act
  const early = makeTimeline({ duration: 2, decidedAt: -1 }),
    unsaid = makeTimeline({ duration: 2 }),
    late = makeTimeline({ duration: 2, decidedAt: 9 });

  // Assert
  assert.equal(early.resolveAt, TIMING.lead);
  assert.equal(unsaid.resolveAt, TIMING.lead + 2);
  assert.equal(late.resolveAt, TIMING.lead + 2);
});

test('frames before the snap hold the ball at its start; after the tail the play is done', () => {
  // Arrange
  const tl = makeTimeline({ duration: 2, decidedAt: 1 });

  // Act
  const before = frameAt(tl, 0.1),
    during = frameAt(tl, TIMING.lead + 1.5),
    done = frameAt(tl, tl.total + 5);

  // Assert
  assert.deepEqual(before, { pathTime: 0, resolved: false, done: false, fade: 1 });
  assert.deepEqual(during, { pathTime: 1.5, resolved: true, done: false, fade: 1 });
  assert.equal(done.pathTime, 2);
  assert.equal(done.done, true);
});

test('reduced motion: the end state fades in from the first frame and is held, already resolved', () => {
  // Arrange
  const tl = makeTimeline({ duration: 3, decidedAt: 1, reduced: true });

  // Act
  const first = frameAt(tl, 0),
    half = frameAt(tl, TIMING.fade / 2),
    negative = frameAt(tl, -1),
    held = frameAt(tl, TIMING.reducedHold);

  // Assert
  assert.equal(tl.resolveAt, 0);
  assert.equal(tl.lead, 0);
  assert.deepEqual(first, { pathTime: 3, resolved: true, done: false, fade: 0 });
  close(half.fade, 0.5);
  assert.equal(negative.fade, 0);
  assert.equal(held.done, true);
  assert.equal(held.fade, 1);
});
