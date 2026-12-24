// What the football renderer paints (src/ui/field2d/footballDraw.js), read from a stand-in 2D context that records
// every fill, stroke and word with the colour, alpha and font it was drawn in. Each palette colour is its own name
// ('score', 'turnover', ...), so a test can ask what was drawn in it. Sizes are CSS px, as the view hands them over.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { football } from '../src/ui/field2d/football.js';
import { footballLayout } from '../src/ui/field2d/geometry.js';
import { makeLabel } from '../src/ui/field2d/labels.js';
import { PALETTE_NAMES } from '../src/ui/field2d/palette.js';

const fixture = JSON.parse(
  fs.readFileSync(new URL('./fixtures/footballEvents.json', import.meta.url), 'utf8'),
);
const PHONE_PX = 364; // the canvas on a 390 px phone (the preview's page and plate take the rest)
const LAPTOP_PX = 948;
const COLORS = Object.freeze(Object.fromEntries(PALETTE_NAMES.map(name => [name, name])));
const env = {
  teams: fixture.teams,
  label: makeLabel(),
  up: s => s.toUpperCase(),
  playerOf: id => fixture.players[id] ?? null,
};

// A 2D context that keeps a list of what was painted: { op, fillStyle, strokeStyle, globalAlpha, font, box | text }.
function recorder() {
  const calls = [],
    saved = [];
  let state = {
      fillStyle: '',
      strokeStyle: '',
      globalAlpha: 1,
      font: '10px serif',
      lineWidth: 1,
      textAlign: 'start',
      textBaseline: 'alphabetic',
      lineCap: 'butt',
      lineJoin: 'miter',
    },
    path = [];
  const px = () => Number(/([\d.]+)px/.exec(state.font)[1]);
  const box = () => {
    const xs = path.map(p => p[0]),
      ys = path.map(p => p[1]),
      x = Math.min(...xs),
      y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  };
  const record = (op, extra) => calls.push({ op, ...state, ...extra });
  const c = {
    calls,
    save: () => saved.push({ ...state }),
    restore: () => (state = saved.pop() ?? state),
    beginPath: () => (path = []),
    moveTo: (x, y) => path.push([x, y]),
    lineTo: (x, y) => path.push([x, y]),
    arcTo: (x1, y1, x2, y2) => path.push([x1, y1], [x2, y2]),
    arc: (x, y, r) => path.push([x - r, y - r], [x + r, y + r]),
    ellipse: (x, y, rx, ry) => path.push([x - rx, y - ry], [x + rx, y + ry]),
    closePath() {},
    clip() {},
    setTransform() {},
    clearRect() {},
    translate() {},
    rotate() {},
    setLineDash() {},
    fill: () => record('fill', { box: box() }),
    stroke: () => record('stroke', { box: box() }),
    fillRect: (x, y, w, h) => record('fillRect', { box: { x, y, w, h } }),
    strokeRect: (x, y, w, h) => record('strokeRect', { box: { x, y, w, h } }),
    fillText: (text, x, y) => record('fillText', { text: String(text), x, y, px: px() }),
    measureText: text => ({ width: String(text).length * px() * 0.6 }),
  };
  for (const key of Object.keys(state))
    Object.defineProperty(c, key, {
      get: () => state[key],
      set: value => {
        state = { ...state, [key]: value };
      },
    });
  return c;
}

/** Paints the field after `events` (the last of them at its end, at rest) and returns what was drawn and where. */
function paint(events, { width = PHONE_PX, scale = 1, highContrast = false, ...rest } = {}) {
  const c = recorder(),
    event = events.at(-1) ?? null,
    frame = {
      width,
      height: football.heightFor(width),
      model: football.model(events),
      env,
      event,
      pathTime: event ? football.plan(event).duration : 0,
      resolved: !!event,
      atRest: true,
      fade: 1,
      sinceResolved: 1,
      reduced: false,
      situation: null,
      colors: COLORS,
      display: 'Display',
      body: 'Body',
      scale,
      highContrast,
      ...rest,
    };
  football.draw(c, frame);
  return { calls: c.calls, layout: footballLayout(frame.width, frame.height) };
}
const inside = (r, call) => {
  const y = call.box ? call.box.y + call.box.h / 2 : call.y;
  return y >= r.y && y <= r.y + r.h;
};
const at = (x, t, a, y = 26) => ({ x, y, t, a });
const BAR_FILLS = ['home', 'kick', 'score', 'turnover']; // a home drive's bars (away's return strips are thinner)
const barsIn = (calls, chart) =>
  calls.filter(
    c => c.op === 'fillRect' && BAR_FILLS.includes(c.fillStyle) && inside(chart, c) && c.box.h < chart.h - 1,
  );

// A home drive after away's kickoff (a touchback): `runs` runs of 3 yards from the home 20, then the plays given.
function drive(runs, ...last) {
  const kickoff = {
      side: 'away',
      kind: 'kickoff',
      yardLine: 40,
      gain: 0,
      score: { home: 0, away: 0 },
      path: [at(40, 0, 'kick'), at(103, 4, 'touchback'), at(80, 5, 'spot')],
    },
    plays = Array.from({ length: runs }, (_, i) => ({
      side: 'home',
      kind: 'run',
      down: (i % 3) + 1,
      toGo: 10 - 3 * (i % 3),
      yardLine: 20 + 3 * i,
      gain: 3,
      score: { home: 0, away: 0 },
      path: [at(20 + 3 * i, 0, 'snap'), at(23 + 3 * i, 2, 'tackle')],
    }));
  return [kickoff, ...plays, ...last].map((e, n) => ({ ...e, n }));
}

test('on a phone a drive of ten plays still shows its turnover cross, score diamond and penalty flag', () => {
  const flag = {
      side: 'home',
      kind: 'penalty',
      down: 1,
      toGo: 10,
      yardLine: 41,
      gain: -5,
      score: { home: 0, away: 0 },
      path: [at(41, 0, 'flag'), at(36, 1, 'spot')],
    },
    td = {
      side: 'home',
      kind: 'td',
      down: 1,
      toGo: 15,
      yardLine: 36,
      gain: 64,
      score: { home: 6, away: 0 },
      path: [at(36, 0, 'snap'), at(30, 2, 'throw'), at(90, 4, 'catch'), at(100, 5, 'score')],
    },
    pick = {
      side: 'home',
      kind: 'pass',
      down: 2,
      toGo: 4,
      yardLine: 44,
      gain: 0,
      score: { home: 0, away: 0 },
      path: [at(44, 0, 'snap'), at(38, 1.5, 'throw'), at(60, 3, 'intercept'), at(55, 5, 'tackle')],
    };
  for (const [what, events, tone, op] of [
    ['a touchdown', drive(7, flag, td), 'score', 'fill'],
    ['a penalty', drive(7, flag, td), 'flag', 'fill'],
    ['an interception', drive(8, pick), 'turnover', 'stroke'],
  ]) {
    const { calls, layout } = paint(events),
      chart = layout.chart,
      bars = barsIn(calls, chart);
    assert.equal(football.model(events).drives.at(-1).bars.length, 10, what);
    assert.ok(bars.length >= 8, `${what}: the bars are drawn (${bars.length})`);
    for (const b of bars)
      assert.ok(b.box.h >= 5, `${what}: a bar ${b.box.h.toFixed(1)} px tall has room for its mark`);
    assert.ok(
      calls.some(
        c => c.op === op && c[op === 'fill' ? 'fillStyle' : 'strokeStyle'] === tone && inside(chart, c),
      ),
      `${what}: its mark is drawn`,
    );
  }
});

test('a drive longer than the chart has rows for shows its latest plays, and says how many came before', () => {
  const events = drive(19),
    bars = football.model(events).drives.at(-1).bars.length;
  for (const width of [PHONE_PX, LAPTOP_PX]) {
    const { calls, layout } = paint(events, { width }),
      chart = layout.chart,
      drawn = barsIn(calls, chart),
      note = calls.find(c => c.op === 'fillText' && inside(chart, c));
    assert.ok(
      drawn.every(b => b.box.h >= 5),
      `${width}: every bar drawn has room for its mark`,
    );
    assert.ok(drawn.length < bars - 1, `${width}: not all ${bars} bars fit (${drawn.length} drawn)`);
    assert.ok(note, `${width}: the earlier plays are counted`);
    assert.equal(note.text, `+${bars - drawn.length} earlier`, `${width}: and the note says how many`);
    assert.ok(note.px >= 8, `${width}: readable (${note.px} px)`);
  }
  // a drive that fits is drawn whole, with no note
  const short = paint(drive(6));
  assert.equal(short.calls.filter(c => c.op === 'fillText' && inside(short.layout.chart, c)).length, 0);
});

test('a loss of yards is faded with an outline, a penalty is solid with its flag, and the legend names both', () => {
  const { events } = fixture,
    look = count => {
      const { calls, layout } = paint(events.slice(0, count), { width: LAPTOP_PX }),
        last = barsIn(calls, layout.chart).at(-1);
      return {
        alpha: last.globalAlpha,
        outlined: calls.some(
          c => c.op === 'strokeRect' && c.strokeStyle === 'home' && Math.abs(c.box.y - last.box.y) < 1,
        ),
        flagged: calls.some(c => c.op === 'fill' && c.fillStyle === 'flag' && inside(layout.chart, c)),
      };
    };
  assert.equal(events[4].kind, 'sack');
  assert.deepEqual(look(5), { alpha: 0.5, outlined: true, flagged: false }, 'the sack: a loss');
  assert.equal(events[10].kind, 'penalty');
  assert.deepEqual(look(11), { alpha: 1, outlined: false, flagged: true }, 'the false start: a penalty');
  assert.deepEqual(
    football.legend(env).map(k => [k.id, k.label]),
    [
      ['play', 'Run or pass'],
      ['loss', 'Loss'],
      ['kick', 'Kick'],
      ['turnover', 'Turnover'],
      ['score', 'Score'],
      ['penalty', 'Penalty'],
    ],
  );
});

test('the yard numbers stand out from the turf: at least 12 px on a phone, 70% strong, and solid in high contrast', () => {
  const numbers = calls => calls.filter(c => c.op === 'fillText' && /^[1-5]0$/.test(c.text));
  for (const width of [PHONE_PX, LAPTOP_PX]) {
    const drawn = numbers(paint(fixture.events.slice(0, 3), { width }).calls);
    assert.equal(drawn.length, 18, `${width}: 10 to 50 and back, on both sides`);
    for (const n of drawn) {
      assert.ok(n.px >= 12, `${width}: ${n.text} is ${n.px} px`);
      assert.ok(n.globalAlpha >= 0.7, `${width}: ${n.text} at ${n.globalAlpha}`);
    }
  }
  const contrast = numbers(paint(fixture.events.slice(0, 3), { highContrast: true }).calls);
  assert.ok(
    contrast.every(n => n.globalAlpha === 1),
    'high contrast draws them at full strength',
  );
});

test('whoever has the ball is named on every canvas; the jersey numbers need dots big enough to hold them', () => {
  const words = width => paint(fixture.events.slice(0, 3), { width }).calls.filter(c => c.op === 'fillText'),
    phone = words(PHONE_PX).map(c => c.text),
    laptop = words(LAPTOP_PX).map(c => c.text);
  assert.ok(phone.includes('K. NAKAMURA'), 'the receiver is named on a phone');
  assert.ok(!phone.includes('81'), 'a phone’s dots are too small for his number');
  assert.ok(laptop.includes('K. NAKAMURA') && laptop.includes('81'), 'a laptop has both');
  // the name's plate and the result's do not cover each other (on a phone the tackle near the sideline puts both under it)
  for (const width of [PHONE_PX, LAPTOP_PX]) {
    const [tag, plate] = paint(fixture.events.slice(0, 3), { width })
        .calls.filter(c => c.op === 'fill' && c.fillStyle === 'chip')
        .map(c => c.box),
      apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    assert.ok(tag && plate, `${width}: both plates are drawn`);
    assert.ok(
      apart(tag, plate),
      `${width}: the name (${JSON.stringify(tag)}) is clear of the result (${JSON.stringify(plate)})`,
    );
  }
});

test('the text-size setting reaches every word on the canvas, each kept within its room on the field', () => {
  const sizes = (width, scale) => {
    const { calls, layout } = paint(fixture.events.slice(0, 3), { width, scale }),
      words = calls.filter(c => c.op === 'fillText'),
      px = test => words.find(c => test(c.text))?.px ?? 0;
    return {
      name: px(t => t === 'K. NAKAMURA'),
      result: px(t => t === '+18 YD'),
      number: px(t => t === '30'),
      endZone: px(t => t === 'LW'),
      jersey: px(t => t === '81'),
      u: layout.scale.len(1),
      field: layout.field,
    };
  };
  // (a font's size is drawn to a tenth of a pixel)
  for (const width of [PHONE_PX, LAPTOP_PX]) {
    const plain = sizes(width, 1),
      large = sizes(width, 1.8 * 1.14); // the largest text size, in Hindi
    for (const key of ['name', 'result', 'number', 'endZone'])
      assert.ok(
        large[key] > plain[key] * 1.2,
        `${width}: the ${key} grows (${plain[key]} to ${large[key]} px)`,
      );
    assert.ok(large.number <= large.u * 6 + 0.05, `${width}: a yard number stays within six yards`);
    assert.ok(large.name * 1.5 <= large.field.h * 0.2, `${width}: the name's plate keeps to its room`);
    assert.ok(large.endZone <= large.u * 10 * 0.8 + 0.05, `${width}: an end zone's name stays inside it`);
  }
  const laptop = [sizes(LAPTOP_PX, 1), sizes(LAPTOP_PX, 1.8)];
  assert.ok(laptop[1].jersey > laptop[0].jersey, 'the dots, and the numbers on them, grow a little too');
});
