// Scenarios for the 2D field view (src/ui/field2d) on its dev page, field-preview.html: the hand-made fixture quarter
// (tests/fixtures/footballEvents.json) played at 4x with nothing in the console, the canvas drawn, every play
// resolving on the way and the drive chart holding one bar per play; reduced motion (the system's and the game's
// setting) jumping to each play's end; plays asked for at once waiting their turn; pause and a hidden tab holding
// time; and a phone, with the light theme and high contrast repainting the canvas.
// The harness opens the title screen first; each scenario then goes to the preview page.

const LAPTOP = [1366, 768],
  PHONE = [390, 844];
const FAST = 4;
const HELD_MS = 300; // long enough for a play to move on, were it not held
const MIN_COLOURS = 6; // turf, lines, two end zones, the chart, the plate: a drawn field has at least these

// Opens the preview and collects what the console reports as wrong from then on.
async function openPreview(page, query = '') {
  const errors = [];
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  // A download the title page started (a gym model) is cancelled when the page goes to the preview: that one is not
  // this page's failure. From the preview's arrival on, every failed request counts.
  let arrived = false;
  page.on('requestfailed', r => {
    if (arrived || r.failure()?.errorText !== 'net::ERR_ABORTED') errors.push(`request failed: ${r.url()}`);
  });
  await page.goto(new URL(`field-preview.html${query}`, page.url()).href);
  arrived = true;
  await page.waitForFunction(() => window.__field2d);
  await page.evaluate(() => document.fonts.ready.then(() => null));
  return errors;
}

// ---- In the page ----

// How many different colours the canvas holds (sampled), and the colour in the middle of the field's left half.
function canvasLook() {
  const canvas = document.querySelector('.f2d-canvas'),
    c = canvas.getContext('2d'),
    { width, height } = canvas,
    seen = new Set();
  for (let y = 4; y < height; y += Math.max(1, Math.floor(height / 40)))
    for (let x = 4; x < width; x += Math.max(1, Math.floor(width / 60)))
      seen.add(c.getImageData(x, y, 1, 1).data.join());
  // at the 27, between the numbers and the hash marks: plain turf
  const [r, g, b] = c.getImageData(Math.round(width * 0.308), Math.round(height * 0.22), 1, 1).data;
  return { colours: seen.size, turf: [r, g, b], width, height };
}

// Plays the events one at a time at `speed`, watching every frame. For each: whether it was unresolved at its start,
// whether resolved turned true before it was done, the score shown before and after that moment, the chart's bars at
// the end and whether the live region and the canvas's label hold the play.
async function playThrough(speed) {
  const { view, events } = window.__field2d,
    { segmentDrives } = await import('/src/ui/field2d/driveChart.js'),
    frame = () => new Promise(requestAnimationFrame),
    plays = [];
  view.reset([]);
  view.speed = speed;
  for (const event of events) {
    const before = view.presentation(),
      was = before ? { home: before.home, away: before.away } : { home: 0, away: 0 },
      drive = segmentDrives(events.slice(0, event.n + 1)).at(-1);
    view.play(event);
    const start = view.presentation(),
      seen = { n: event.n, kind: event.kind, startResolved: start.resolved, scoreHeld: true, flipped: false };
    while (view.isPlaying()) {
      const p = view.presentation();
      if (!p.resolved && (p.home !== was.home || p.away !== was.away)) seen.scoreHeld = false;
      if (p.resolved && !p.done) seen.flipped = true;
      await frame();
    }
    const end = view.presentation();
    plays.push({
      ...seen,
      scoreRight: end.home === event.score.home && end.away === event.score.away,
      bars: view.snapshot().bars,
      wantBars: drive.bars.length,
      said: view.live.textContent,
      label: view.canvas.getAttribute('aria-label'),
    });
  }
  return plays;
}

// ---- The scenarios ----

export const scenarios = [
  {
    name: 'field2d: the fixture quarter plays at 4x with a clean console, each play resolving on the way and one bar per play',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page);
      const idle = await page.evaluate(canvasLook);
      h.check(idle.colours >= MIN_COLOURS, `the empty field is drawn (${idle.colours} colours)`);
      const canvas = await page.evaluate(() => {
        const el = document.querySelector('.f2d-canvas'),
          box = el.getBoundingClientRect();
        return {
          role: el.getAttribute('role'),
          label: el.getAttribute('aria-label'),
          ratio: el.width / box.width,
        };
      });
      h.check(
        canvas.role === 'img' && /No play yet/.test(canvas.label),
        `the canvas is an image with a label: ${canvas.label}`,
      );
      h.check(
        Math.abs(canvas.ratio - (await page.evaluate(() => devicePixelRatio))) < 0.05,
        `the canvas has a pixel for every screen pixel (${canvas.ratio})`,
      );
      const plays = await page.evaluate(playThrough, FAST);
      h.check(plays.length === 22, `all 22 plays were drawn (${plays.length})`);
      for (const p of plays) {
        const at = `play ${p.n} (${p.kind})`;
        h.check(!p.startResolved, `${at} starts unresolved`);
        h.check(p.flipped, `${at}: resolved turns true before the play is done`);
        h.check(p.scoreHeld, `${at}: the score does not move before it resolves`);
        h.check(p.scoreRight, `${at}: the score is the event's once it has`);
        h.check(
          p.bars === p.wantBars,
          `${at}: the chart has ${p.bars} bars, its drive has ${p.wantBars} plays`,
        );
        h.check(
          p.said.length > 10 && p.label.includes(p.said),
          `${at} is said and is in the canvas's label: "${p.said}"`,
        );
      }
      const drawn = await page.evaluate(canvasLook);
      h.check(drawn.colours > idle.colours, `the play is drawn on the field (${drawn.colours} colours)`);
      const page2 = await page.evaluate(() => ({
        home: document.getElementById('fp-home-score').textContent,
        away: document.getElementById('fp-away-score').textContent,
        lines: document.getElementById('fp-lines').children.length,
        cells: [...document.querySelectorAll('.f2d-cell dd')].map(d => d.textContent),
        legend: document.querySelectorAll('.f2d-key').length,
      }));
      h.check(
        page2.home === '7' && page2.away === '3',
        `the bug follows the view: ${page2.home}–${page2.away}`,
      );
      h.check(page2.lines > 0, 'the play-by-play follows it too');
      h.check(
        page2.cells.join('|') === '2nd & 7|LW 32|LW · 1 play, 3 yd',
        `the cells at rest: ${page2.cells.join('|')}`,
      );
      h.check(page2.legend === 6, 'the legend names the six kinds of bar');
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'field2d: reduced motion jumps a play to its end, resolved at once, and holds it to be read',
    viewport: LAPTOP,
    media: { reducedMotion: 'reduce' },
    run: async (page, h) => {
      const errors = await openPreview(page);
      const seen = await page.evaluate(async () => {
        const { view, events } = window.__field2d,
          pass = events[2];
        view.reset(events.slice(0, 2));
        view.play(pass);
        const first = { p: view.presentation(), s: view.snapshot(), playing: view.isPlaying() };
        await new Promise(r => setTimeout(r, 250));
        const later = { s: view.snapshot(), playing: view.isPlaying() };
        await new Promise(r => setTimeout(r, 1400));
        return { first, later, end: pass.path.at(-1), done: !view.isPlaying(), duration: pass.path.at(-1).t };
      });
      h.check(seen.first.p.resolved && !seen.first.p.done, 'resolved from the first frame, not yet done');
      h.check(
        seen.first.s.pathTime === seen.duration,
        `the path is at its end at once (${seen.first.s.pathTime} s)`,
      );
      h.check(
        seen.first.s.ball.x === seen.end.x && seen.first.s.ball.y === seen.end.y,
        `the ball is where the play ended (${seen.first.s.ball.x}, ${seen.first.s.ball.y})`,
      );
      h.check(seen.first.s.result === 'field2d.result.gain', 'with its result');
      h.check(
        seen.later.playing && seen.later.s.ball.x === seen.end.x,
        'it is held still, long enough to read',
      );
      h.check(seen.done, 'then it is done');
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'field2d: the game’s own reduced-motion setting does the same, and turning it off brings the motion back',
    viewport: LAPTOP,
    settings: { reducedMotion: true },
    run: async (page, h) => {
      await openPreview(page);
      const play = () =>
        page.evaluate(() => {
          const { view, events } = window.__field2d;
          view.reset(events.slice(0, 2));
          view.play(events[2]);
          return { resolved: view.presentation().resolved, pathTime: view.snapshot().pathTime };
        });
      const still = await play();
      h.check(still.resolved && still.pathTime > 4, `the setting jumps to the end (${still.pathTime} s)`);
      await h.settings({ reducedMotion: false });
      const moving = await play();
      h.check(!moving.resolved && moving.pathTime === 0, 'with the setting off the play starts at its snap');
    },
  },
  {
    name: 'field2d: plays asked for at once wait their turn, pause holds a play and a hidden tab holds time',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page);
      const queued = await page.evaluate(async speed => {
        const { view, events } = window.__field2d,
          order = [];
        view.reset([]);
        view.speed = speed;
        const mine = view.onPresentation;
        view.onPresentation = p => {
          mine(p);
          if (p?.resolved && order.at(-1) !== p.event.n) order.push(p.event.n);
        };
        for (const event of events.slice(0, 3)) view.play(event);
        const during = { playing: view.isPlaying(), n: view.presentation().event.n };
        while (view.isPlaying()) await new Promise(requestAnimationFrame);
        return { during, order, bars: view.snapshot().bars, done: view.presentation().done };
      }, FAST);
      h.check(queued.during.playing && queued.during.n === 0, 'the first play is drawn first');
      h.check(queued.order.join() === '0,1,2', `each resolves in turn (${queued.order.join()})`);
      h.check(queued.bars === 3 && queued.done, `all three are on the chart (${queued.bars})`);

      const held = await page.evaluate(async ms => {
        const { view, events } = window.__field2d,
          wait = t => new Promise(r => setTimeout(r, t)),
          time = () => view.snapshot().pathTime;
        view.speed = 1;
        view.play(events[3]);
        await wait(900); // past the lead-in: the ball is moving
        view.paused = true;
        const paused = [time(), (await wait(ms), time())];
        view.paused = false;
        await wait(150);
        const resumed = time();
        // the tab goes to the background
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
        await wait(50);
        const hidden = [time(), (await wait(ms), time())];
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
        await wait(200);
        const back = time();
        view.clear();
        return { paused, resumed, hidden, back, cut: !view.isPlaying() && view.presentation().resolved };
      }, HELD_MS);
      h.check(
        held.paused[0] > 0 && held.paused[0] === held.paused[1],
        `paused, the play stays put (${held.paused})`,
      );
      h.check(held.resumed > held.paused[1], 'and goes on when it is let go');
      h.check(held.hidden[0] === held.hidden[1], `hidden, time stands still (${held.hidden})`);
      h.check(held.back > held.hidden[1], 'and runs again when the tab is back');
      h.check(held.cut, 'clear() cuts the play to its end');
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'field2d: a phone holds the field with no sideways scroll, and the light theme and high contrast repaint it',
    viewport: PHONE,
    touch: true,
    run: async (page, h) => {
      const errors = await openPreview(page);
      await page.evaluate(async () => {
        const { view, events } = window.__field2d;
        view.reset(events.slice(0, 11));
        view.speed = 4;
        view.play(events[11]);
        while (view.isPlaying()) await new Promise(requestAnimationFrame);
      });
      const fit = await page.evaluate(() => {
        const box = document.querySelector('.f2d-canvas').getBoundingClientRect();
        return {
          scroll: document.documentElement.scrollWidth,
          window: innerWidth,
          width: box.width,
          left: box.left,
        };
      });
      h.check(fit.scroll <= fit.window, `no sideways scroll (${fit.scroll} in ${fit.window})`);
      h.check(fit.width >= 340 && fit.left >= 0, `the field uses the phone's width (${fit.width})`);
      h.check((await h.targets('.fp-calls')).length === 0, 'the page’s own buttons are finger-sized');
      const dark = await page.evaluate(canvasLook);
      h.check(dark.colours >= MIN_COLOURS, `drawn (${dark.colours} colours)`);
      await h.settings({ lightTheme: true });
      const light = await page.evaluate(canvasLook);
      h.check(
        light.turf.join() !== dark.turf.join() && light.turf[1] > dark.turf[1] + 60,
        `the light theme repaints the turf (${dark.turf} to ${light.turf})`,
      );
      await h.settings({ lightTheme: false, highContrast: true });
      const contrast = await page.evaluate(canvasLook);
      h.check(
        contrast.turf.every(v => v < 24),
        `high contrast makes the turf black (${contrast.turf})`,
      );
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
  {
    name: 'field2d: the soccer stub draws its pitch and plays its sample events',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = await openPreview(page, '?sport=soccer');
      const idle = await page.evaluate(canvasLook);
      h.check(idle.colours >= 3, `the pitch is drawn (${idle.colours} colours)`);
      const seen = await page.evaluate(async speed => {
        const { view, events } = window.__field2d,
          out = [];
        view.speed = speed;
        for (const event of events) {
          view.play(event);
          const start = view.presentation().resolved;
          let flipped = false;
          const after = []; // the ball on each frame once the play is decided
          while (view.isPlaying()) {
            const p = view.presentation();
            if (p.resolved && !p.done) {
              flipped = true;
              after.push(view.snapshot().ball);
            }
            await new Promise(requestAnimationFrame);
          }
          out.push({
            start,
            flipped,
            after,
            ball: view.snapshot().ball,
            end: event.path.at(-1),
            home: view.presentation().home,
          });
        }
        return out;
      }, FAST);
      h.check(seen.length === 3, 'three sample events');
      for (const [i, s] of seen.entries()) {
        h.check(!s.start && s.flipped, `event ${i} resolves on the way`);
        if (i === 1) continue; // the goal: its ball goes on into the net
        h.check(
          s.ball.x === s.end.x && s.ball.y === s.end.y,
          `event ${i}: the ball ends where the path does`,
        );
      }
      h.check(seen[1].home === 1, 'the goal counts when it resolves');
      // The goal's ball does not stop on the line: it goes into the net, leaves the grass, moves about in the goal
      // and comes to rest there (soccerNet.js).
      const goal = seen[1],
        places = new Set(goal.after.map(b => `${b.x.toFixed(2)},${b.y.toFixed(2)},${b.h.toFixed(2)}`)),
        deepest = Math.max(...goal.after.map(b => b.x)),
        highest = Math.max(...goal.after.map(b => b.h));
      h.check(places.size >= 8, `the ball is drawn in ${places.size} places after it crosses the line`);
      h.check(deepest > 101.2 && deepest < 103, `it goes into the net (${deepest.toFixed(2)} of 100)`);
      h.check(highest > 0.1, `it comes up off the grass (${highest.toFixed(2)})`);
      h.check(
        goal.ball.x > 100 && goal.ball.x < 102 && goal.ball.h === 0 && Math.abs(goal.ball.y - goal.end.y) < 6,
        `it lies still in the goal: ${JSON.stringify(goal.ball)}`,
      );
      const words = await page.evaluate(() => ({
        feed: [...document.querySelectorAll('#fp-lines li span')].map(s => s.textContent),
        label: document.querySelector('.f2d-canvas').getAttribute('aria-label'),
        said: document.querySelector('.f2d-live').textContent,
        calls: document.querySelector('.fp-calls').textContent,
        empty: document.getElementById('fp-empty').textContent,
      }));
      h.check(
        words.feed.length === 3 && !/soccer\.|\{\{/.test([...words.feed, words.label, words.said].join(' ')),
        `the play-by-play, the label and the live region are in words: ${words.feed.join(' / ')}`,
      );
      h.check(
        !/drive|kickoff/i.test(words.calls + words.empty),
        `no football words on the soccer page: ${words.calls} / ${words.empty}`,
      );
      h.check(!errors.length, `nothing in the console: ${errors.join('; ')}`);
    },
  },
];
