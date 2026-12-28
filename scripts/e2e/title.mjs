// Scenarios for the title screen (src/ui/screens/landing.js, titleReel.js, titlePad.js): the gym fills the window and
// no side panel stands beside it, on a laptop, a phone upright and a phone on its side; the lead tile is focused and is
// the one purple plate; the arrow keys and a controller move focus between the plates; the highlight reel's wipe and
// punch end on any input, never play with reduced motion or the pause, and the wipe never under Fewer flashes; the
// start form opens as a sheet with rows of choice plates; the lower third never covers the dribbler, on any shot,
// whichever moves he plays; and every plate still opens what it did.
//
// His moves are random on each visit; the scenarios that measure where he stands play a fixed show (SHOW_SEED, through
// src/arena/idle.js's __kangsShowSeed), and the lower third's scenario also plays new random ones each run (logged).
const DESKTOP = [1440, 900],
  PHONE = [390, 844],
  SIDE = [844, 390];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const HOME = 'hub';
const WATCH_MS = 2400; // how long a still gym is watched for anything that moves
const SWEEP_MS = 4400; // from the title opening to past its first light sweep (half of SWEEP_EVERY, and its play)
const SHOTS = ['wide', 'close', 'low', 'dolly', 'orbit', 'high']; // the reel's shots (src/title.js)
const LAPTOPS = [
  [1280, 800],
  [1440, 900],
];
const SLOW_MS = 4000; // the title's slam stretched, so a key is sure to land while it plays
const PANEL_SHARE = 0.2; // an opaque box over this share of the window would be a panel
const QUIET = ['rules', 'credits', 'import', 'settings', 'title-pause', 'quit'];
const SHOW_SEED = 20261203; // the fixed show the measuring scenarios play
const COVER_SEEDS = 2; // random shows the lower third's scenario plays besides the fixed one
const COVER_MS = 1100; // how long each shot is watched for the lower third covering him

// ---- In the page ----

// The title as a person sees it: the gym's box, every opaque box that could be a panel, where the words and the
// plates are, and whether each is inside the window.
function titleNow(panelShare) {
  const w = innerWidth,
    h = innerHeight,
    box = el => {
      if (!el?.checkVisibility({ visibilityProperty: true })) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height };
    },
    inside = b => !!b && b.left >= -0.5 && b.top >= -0.5 && b.right <= w + 0.5 && b.bottom <= h + 0.5,
    alpha = c => {
      const m = /rgba?\(([^)]+)\)/.exec(c) ?? /color\(srgb ([^)]+)\)/.exec(c);
      if (!m) return 0;
      const parts = m[1].split(/[ ,/]+/).filter(Boolean);
      return parts.length > 3 ? +parts[3] : 1;
    },
    solid = (el, pseudo) => {
      const cs = getComputedStyle(el, pseudo);
      if (pseudo && cs.content === 'none') return false;
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.5) return false;
      return alpha(cs.backgroundColor) > 0.5;
    },
    main = document.querySelector('#app .landing'),
    panels = [];
  // any opaque fill over a large share of the window, on an element or its ::before / ::after, outside the gym
  for (const el of [main, ...main.querySelectorAll('*')]) {
    if (el.closest('#arena')) continue;
    const r = el.getBoundingClientRect(),
      share =
        (Math.max(0, Math.min(r.right, w) - Math.max(r.left, 0)) *
          Math.max(0, Math.min(r.bottom, h) - Math.max(r.top, 0))) /
        (w * h);
    if (share < panelShare || !el.checkVisibility({ visibilityProperty: true })) continue;
    for (const pseudo of [undefined, '::before', '::after'])
      if (solid(el, pseudo) && el !== main) panels.push(`${el.className || el.tagName}${pseudo ?? ''}`);
  }
  const plates = [...main.querySelectorAll('.tt-menu .tt-plate')].map(box).filter(Boolean);
  return {
    w,
    h,
    gym: box(main.querySelector('#arena.title-arena')),
    canvas: box(main.querySelector('#arena #scene canvas')),
    oldMarkup: !!main.querySelector('.landing-copy, .landing-content, .landing-visual, .season-ticket'),
    panels,
    scrim: getComputedStyle(main.querySelector('.ka-scrim')).backgroundImage.includes('gradient'),
    brand: box(main.querySelector('.tt-brand')),
    word: main.querySelector('.tt-brand .gb-word')?.textContent,
    title: box(main.querySelector('h1')),
    titleText: main.querySelector('h1').textContent.replace(/\s+/g, ' ').trim(),
    lead: box(main.querySelector('.tt-lead')),
    alt: box(main.querySelector('.tt-row-alt')),
    tools: box(main.querySelector('.tt-row-quiet')),
    menu: box(main.querySelector('.tt-menu')),
    plates,
    foot: box(main.querySelector('footer')),
    footText: main.querySelector('footer')?.textContent.trim(),
    allInside: [
      ...plates,
      box(main.querySelector('h1')),
      box(main.querySelector('footer')),
      box(main.querySelector('.tt-brand')),
    ].every(inside),
    wide: document.documentElement.scrollWidth - w,
    tall: document.documentElement.scrollHeight - h,
    rule: null, // filled in by the layout scenarios (ruleNow)
  };
}
// How the focused control shows its focus (a radio's is drawn on the plate after it). A plate shows it as its own rim,
// the slanted ::before behind it: `rim` is how far that stands out beyond the plate, in px, while it is in the focus
// colour and shown (else 0). The outline stays for high contrast and forced colours: `outline` is its width while it
// is solid and has a colour (else 0). `shown` says one of the two is at least 2px. The purple way forward rests in a
// gold rim, the focus colour's own gold, so its focus colour is the ink's white; `colour` is the rim's colour now.
function focusMark() {
  const a = document.activeElement,
    el = a?.matches('input[type="radio"]') ? a.nextElementSibling : a;
  if (!el) return { rim: 0, outline: 0, shown: false };
  const probe = document.createElement('i');
  probe.style.background = el.matches('.tt-plate.primary') ? 'var(--ink)' : 'var(--focus)';
  el.append(probe);
  const focus = getComputedStyle(probe).backgroundColor;
  probe.remove();
  const cs = getComputedStyle(el),
    before = getComputedStyle(el, '::before'),
    clear = c => /^transparent$|,\s*0\)$|\/\s*0\)$/.test(c),
    drawn = before.content !== 'none' && before.display !== 'none' && before.visibility !== 'hidden',
    rim = drawn && before.backgroundColor === focus ? Math.max(0, -parseFloat(before.top)) : 0,
    outline = cs.outlineStyle === 'solid' && !clear(cs.outlineColor) ? parseFloat(cs.outlineWidth) : 0;
  return { rim, outline, shown: rim >= 2 || outline >= 2, colour: before.backgroundColor };
}
// WCAG contrast of two rgb() colours.
const contrast = (a, b) => {
  const lum = c => {
    const [r, g, bl] = c
      .match(/[\d.]+/g)
      .slice(0, 3)
      .map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
// Whether the panel's gold rule keeps clear of the brand's words: where its foot ends (it hangs from the brand's
// right side and leans left on its way down), against the right edge of the words.
function ruleNow() {
  const brand = document.querySelector('#app .tt-brand'),
    words = brand?.querySelector('.tt-brand-words'),
    cs = brand && getComputedStyle(brand, '::after');
  if (!words || !cs || cs.content === 'none' || cs.display === 'none') return null;
  const m = new DOMMatrixReadOnly(cs.transform), // a skew: x moves by m.c for each px down
    left = brand.getBoundingClientRect().left + parseFloat(cs.left),
    foot = left + m.c * parseFloat(cs.height);
  return {
    top: Math.round(left),
    foot: Math.round(foot),
    words: Math.round(words.getBoundingClientRect().right),
  };
}
// What is focused, as its action, and the purple plates a person can see.
function menuNow() {
  const probe = document.createElement('i');
  probe.style.background = 'var(--accent)';
  document.body.append(probe);
  const accent = getComputedStyle(probe).backgroundColor;
  probe.remove();
  const a = document.activeElement,
    cs = a ? getComputedStyle(a) : null;
  return {
    focus: a?.dataset?.action ?? a?.id ?? a?.tagName ?? null,
    purple: [...document.querySelectorAll('#app .landing :is(button, a)')]
      .filter(b => b.checkVisibility({ visibilityProperty: true }))
      .filter(
        b =>
          getComputedStyle(b).backgroundColor === accent ||
          ['::before', '::after'].some(
            p =>
              getComputedStyle(b, p).content !== 'none' && getComputedStyle(b, p).backgroundColor === accent,
          ),
      )
      .map(b => b.dataset.action ?? b.type),
    primaries: [...document.querySelectorAll('#app .landing .primary')]
      .filter(b => b.checkVisibility({ visibilityProperty: true }))
      .map(b => b.dataset.action ?? b.type),
    leadText: document.querySelector('#app .tt-lead')?.textContent.replace(/\s+/g, ' ').trim(),
    view: document.body.dataset.view,
  };
}
// The reel's overlays right now: any transform or animation on the gym, the wipe, the lower third, the slam.
async function reelNow() {
  const { arena, host } = await import('/src/ui/page.js');
  const third = document.querySelector('#app .tt-third');
  return {
    transform: getComputedStyle(host).transform,
    animations: host.getAnimations().length,
    wipe: document.querySelector('#app .tt-fx').classList.contains('tt-cutflash'),
    glint: document.querySelector('#app .tt-lead').classList.contains('tt-glint'),
    slam: document.querySelector('#app .tt-title').classList.contains('tt-slam'),
    third: third.hidden ? null : third.querySelector('.tt-third-move').textContent,
    cut: arena.titleReel?.n ?? null,
    shot: arena.titleReel?.shot ?? null,
    camera: arena.camera.position.toArray().map(v => +v.toFixed(4)),
    fov: arena.camera.fov,
  };
}
// Watches the gym for `ms`: every frame's transform, animations, wipe and lower third, and where the camera was.
async function watchReel(ms) {
  const { arena, host } = await import('/src/ui/page.js');
  const seen = {
    transforms: new Set(),
    animations: 0,
    wipes: 0,
    glints: 0,
    thirds: new Set(),
    cameras: new Set(),
    frames: 0,
  };
  const end = performance.now() + ms;
  await new Promise(done => {
    const tick = () => {
      seen.frames++;
      seen.transforms.add(getComputedStyle(host).transform);
      seen.animations = Math.max(seen.animations, host.getAnimations().length);
      if (document.querySelector('#app .tt-fx')?.classList.contains('tt-cutflash')) seen.wipes++;
      if (document.querySelector('#app .tt-lead')?.classList.contains('tt-glint')) seen.glints++;
      const third = document.querySelector('#app .tt-third');
      if (third && !third.hidden) seen.thirds.add(third.textContent);
      seen.cameras.add(
        arena.camera.position
          .toArray()
          .map(v => v.toFixed(3))
          .join(),
      );
      if (performance.now() < end) requestAnimationFrame(tick);
      else done();
    };
    requestAnimationFrame(tick);
  });
  return {
    ...seen,
    transforms: [...seen.transforms],
    thirds: [...seen.thirds],
    cameras: seen.cameras.size,
    moving: document
      .getAnimations()
      .filter(a => a.playState === 'running' && a.effect?.target?.closest?.('.landing')).length,
  };
}
// Makes the reel cut now, as a new move would (the gym's own state, read by titleReel.js), and waits for the frame
// that dresses it: what plays over the gym then. With `key`, a key goes down in that same frame: what is left after it.
async function cutNow(key) {
  const { arena, host } = await import('/src/ui/page.js');
  const frames = n =>
    new Promise(done => {
      const step = () => (n-- > 0 ? requestAnimationFrame(step) : done());
      requestAnimationFrame(step);
    });
  // the first title frame drawn: the reel, him, and the title's clock running (never stamp a cut before it)
  await new Promise(done => {
    const drawn = () =>
      arena.titleReel && arena.people[2] && arena.titleClock > 0 ? done() : requestAnimationFrame(drawn);
    drawn();
  });
  const was = arena.titleReel;
  arena.titleReel = {
    shot: was.shot === 'orbit' ? 'high' : 'orbit', // shots that hold him whole, so the punch has room
    n: was.n + 1,
    t0: arena.titleClock,
    move: was.move,
  };
  await frames(3);
  const fx = document.querySelector('#app .tt-fx'),
    state = () => ({
      animations: host.getAnimations().length,
      wipe: fx.classList.contains('tt-cutflash'),
      shot: arena.titleReel.shot,
    });
  const during = state();
  if (key) document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  return { during, after: state(), transform: getComputedStyle(host).transform };
}
// Puts the reel on `shot` and, once the aim has settled on him, says where the dribbler is on the gym (the reel's own
// projection, titleReel.js heroOnGym: his point, top, feet and half width in px) with the boxes of the sheet and the
// lower third.
async function heroIn(shot) {
  const { arena } = await import('/src/ui/page.js');
  const { heroOnGym } = await import('/src/ui/titleReel.js');
  const wait = ms => new Promise(done => setTimeout(done, ms));
  // the first title frame drawn: the reel, him, and the title's clock running (never stamp a cut before it)
  await new Promise(done => {
    const drawn = () =>
      arena.titleReel && arena.people[2] && arena.titleClock > 0 ? done() : requestAnimationFrame(drawn);
    drawn();
  });
  arena.titleReel = { shot, n: arena.titleReel.n + 1, t0: arena.titleClock, move: arena.titleReel.move };
  await wait(700);
  const box = sel => {
    const el = document.querySelector(sel);
    if (!el?.checkVisibility({ visibilityProperty: true })) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  };
  return {
    shot: arena.titleReel.shot,
    hero: heroOnGym()?.hero ?? null,
    sheet: box('#app .tt-sheet'),
    third: box('#app .tt-third'),
    spot: document.querySelector('#app .tt-third')?.dataset.spot ?? null,
    menu: box('#app .tt-menu'),
  };
}
// Holds the lower third up on the wide shot (its corner clear of him) and follows where it stands: put out of sight
// ('off') it stays so for the rest of the shot; after the gym has been held still and plays again it starts from the
// corner afresh; and a redraw of the title within the shot carries its spot to the new plate. Every value written to
// data-spot is end, side or off.
async function thirdPlaces() {
  const { arena } = await import('/src/ui/page.js');
  const { render } = await import('/src/ui/shell.js');
  const frames = n =>
    new Promise(done => {
      const step = () => (n-- > 0 ? requestAnimationFrame(step) : done());
      requestAnimationFrame(step);
    });
  await new Promise(done => {
    const drawn = () =>
      arena.titleReel && arena.people[2] && arena.titleClock > 0 ? done() : requestAnimationFrame(drawn);
    drawn();
  });
  const plate = () => document.querySelector('#app .tt-third'),
    hold = () => {
      const el = plate();
      el.hidden = false;
      el.querySelector('.tt-third-move').textContent = 'Crossover';
    },
    spot = () => plate().dataset.spot ?? null;
  const written = new Set(), // every value the reel writes to a plate's data-spot, even one it overwrites at once
    watch = new MutationObserver(list => list.forEach(m => written.add(m.target.dataset.spot ?? null)));
  watch.observe(document.querySelector('#app'), { subtree: true, attributeFilter: ['data-spot'] });
  arena.titleReel = { ...arena.titleReel, shot: 'wide', n: arena.titleReel.n + 1, t0: arena.titleClock };
  hold();
  await frames(3);
  const first = spot();
  plate().dataset.spot = 'off';
  await frames(3);
  const within = spot();
  arena.motion = false; // held still (as reduced motion or the title's pause hold it), then playing again
  await frames(3);
  arena.motion = true;
  hold();
  await frames(3);
  const resumed = spot();
  plate().dataset.spot = 'off'; // out of sight again, so a redraw that placed it afresh would show
  await frames(2);
  render(); // a redraw: a new plate, the same cut
  hold();
  await frames(3);
  const redrawn = spot();
  watch.disconnect();
  return { first, within, resumed, redrawn, written: [...written], shot: arena.titleReel.shot };
}
// Puts the reel on each shot in turn for `ms` and, every frame, holds the lower third up (as a named move would put it
// up; where it stands is titleReel.js's choice) and checks it against his box on the gym (heroOnGym, the reel's own
// projection): per shot, the frames it showed, the frames it covered him and the first such, and the spots it took.
async function coverWatch(ms) {
  const { arena } = await import('/src/ui/page.js');
  const { heroOnGym } = await import('/src/ui/titleReel.js');
  await new Promise(done => {
    const drawn = () =>
      arena.titleReel && arena.people[2] && arena.titleClock > 0 ? done() : requestAnimationFrame(drawn);
    drawn();
  });
  const el = document.querySelector('#app .tt-third'),
    hold = () => {
      if (!el.hidden) return;
      el.hidden = false;
      el.querySelector('.tt-third-who').textContent = '#2 Kangs';
      el.querySelector('.tt-third-move').textContent = 'Around the waist'; // among the longest names
    },
    seen = {};
  for (const shot of ['wide', 'close', 'low', 'dolly', 'orbit', 'high']) {
    const s = (seen[shot] = { shown: 0, covered: 0, first: null, spots: {} }),
      end = performance.now() + ms;
    let held = false; // the plate was held up last frame, so this frame's reel has placed it
    await new Promise(done => {
      const tick = () => {
        if (held && el.checkVisibility({ visibilityProperty: true })) {
          const b = el.getBoundingClientRect(),
            on = heroOnGym()?.hero;
          s.shown++;
          s.spots[el.dataset.spot] = (s.spots[el.dataset.spot] || 0) + 1;
          if (
            on &&
            on.x + on.half > b.left &&
            on.x - on.half < b.right &&
            on.bottom > b.top &&
            on.top < b.bottom
          ) {
            s.covered++;
            s.first ??= {
              plate: [b.left, b.top, b.right, b.bottom].map(Math.round),
              him: [on.x - on.half, on.top, on.x + on.half, on.bottom].map(Math.round),
            };
          }
        }
        const reel = arena.titleReel;
        if (reel.shot !== shot || arena.titleClock - reel.t0 > 6.5)
          arena.titleReel = { ...reel, shot, n: reel.n + 1, t0: arena.titleClock };
        hold();
        held = true;
        performance.now() < end ? requestAnimationFrame(tick) : done();
      };
      requestAnimationFrame(tick);
    });
  }
  return seen;
}
// Watches where the camera is asked to hold the dribbler (arena.reelFrame) for `ms`: its first and last values and its
// largest step between two frames.
async function watchFrame(ms) {
  const { arena } = await import('/src/ui/page.js');
  const seen = [];
  const end = performance.now() + ms;
  await new Promise(done => {
    const tick = () => {
      if (arena.reelFrame) seen.push([...arena.reelFrame]);
      if (performance.now() < end) requestAnimationFrame(tick);
      else done();
    };
    requestAnimationFrame(tick);
  });
  const step = Math.max(0, ...seen.slice(1).map((f, i) => Math.hypot(f[0] - seen[i][0], f[1] - seen[i][1])));
  return {
    from: seen[0],
    to: seen.at(-1),
    step,
    moved: Math.hypot(seen.at(-1)[0] - seen[0][0], seen.at(-1)[1] - seen[0][1]),
    frames: seen.length,
  };
}
// A controller in the standard mapping, held by the test: window.__pad.press(name) holds a button for `ms`.
function plugPad() {
  const pad = {
    buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
    axes: [0, 0, 0, 0],
    mapping: 'standard',
  };
  const at = { a: 0, b: 1, up: 12, down: 13, left: 14, right: 15 };
  navigator.getGamepads = () => [pad];
  window.__pad = {
    press: (name, ms = 160) =>
      new Promise(done => {
        pad.buttons[at[name]].pressed = true;
        setTimeout(() => {
          pad.buttons[at[name]].pressed = false;
          setTimeout(done, 120);
        }, ms);
      }),
  };
  window.dispatchEvent(new Event('gamepadconnected'));
}

// ---- Helpers ----

// Plays the dribbler's show from `seed` (a new title visit: the page reloads), so where he stands repeats run to run.
async function seedShow(page, seed) {
  await page.addInitScript(n => (globalThis.__kangsShowSeed = n), seed);
  await page.reload();
  await page.waitForSelector('#app .landing');
}
// The menu now, with how the focused control shows its focus: read once its rim has finished fading to its colour (a
// plate's rim is a transition, and the way forward's goes from gold to white).
const menu = async page => {
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(a => !(a.effect?.target === document.activeElement && a.effect.pseudoElement === '::before')),
  );
  return { ...(await page.evaluate(menuNow)), mark: await page.evaluate(focusMark) };
};
const waitForView = (page, view) =>
  page
    .waitForFunction(v => document.body.dataset.view === v, view)
    .then(
      () => true,
      () => false,
    );
async function press(page, key) {
  await page.keyboard.press(key);
  return (await menu(page)).focus;
}
// Opens a dialog from its plate and closes it again: what it showed.
async function dialogOf(page, action) {
  await page.click(`#app .tt-menu [data-action="${action}"]`);
  const open = await page
    .waitForSelector('dialog[open]', { timeout: 4000 })
    .then(d => d.evaluate(el => el.textContent.replace(/\s+/g, ' ').trim().slice(0, 60)))
    .catch(() => null);
  if (open !== null) {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('dialog[open]'));
  }
  return open;
}

// ---- Scenarios ----

const layout = (name, viewport, touch, lay) => ({
  name: `title: the gym fills the window and no side panel stands beside it, ${name}`,
  viewport,
  touch,
  at: 'title',
  save: 'pre',
  settings: { reducedMotion: true }, // for measuring: nothing is mid-motion
  run: async (page, h) => {
    const t = { ...(await page.evaluate(titleNow, PANEL_SHARE)), rule: await page.evaluate(ruleNow) },
      [w, hgt] = viewport;
    h.check(
      t.gym &&
        Math.round(t.gym.left) === 0 &&
        Math.round(t.gym.top) === 0 &&
        Math.round(t.gym.w) === w &&
        Math.round(t.gym.h) === hgt,
      `the gym is the whole window (${JSON.stringify(t.gym)})`,
    );
    h.check(
      t.canvas && Math.round(t.canvas.w) === w && Math.round(t.canvas.h) === hgt,
      'and so is its canvas',
    );
    h.check(!t.oldMarkup, 'the old side panel’s markup is gone');
    h.check(!t.panels.length, `no opaque box covers a fifth of the window (${t.panels.join(', ')})`);
    h.check(t.scrim, 'a scrim gradient keeps the words readable instead');
    h.check(t.word === 'KANGS' && !!t.brand, 'the logo plate carries the wordmark');
    h.check(/road to the championship/i.test(t.titleText), `the title is the game’s (${t.titleText})`);
    h.check(
      /not school-endorsed/i.test(t.footText ?? '') && !!t.foot,
      `the disclaimer shows (${t.footText})`,
    );
    h.check(t.foot?.h >= 11, 'at a legible size');
    h.check(t.allInside, 'the logo, the title, every plate and the disclaimer are inside the window');
    h.check(t.wide <= 1 && t.tall <= 1, `nothing scrolls (${t.wide} × ${t.tall})`);
    lay(t, h);
    if (touch) {
      const small = await h.targets('#app .tt-menu');
      h.check(!small.length, `every plate is a 44 px target (${small.join(', ')})`);
    }
  },
});

export const scenarios = [
  layout('on a laptop (1440 × 900)', DESKTOP, false, (t, h) => {
    h.check(
      t.lead.right < t.w * 0.5 && t.alt.right < t.w * 0.5,
      `the lead tile and the secondary plates keep to the left (${Math.round(t.lead.right)}, ${Math.round(t.alt.right)})`,
    );
    h.check(t.title.bottom <= t.menu.top + 1, 'under the title');
    h.check(
      t.title.top - t.brand.bottom < t.h * 0.08,
      `the title stands close under the brand (${Math.round(t.title.top - t.brand.bottom)})`,
    );
    h.check(
      !!t.rule && t.rule.foot >= t.rule.words && t.rule.top >= t.rule.words,
      `the panel's gold rule keeps clear of the brand's words (${JSON.stringify(t.rule)})`,
    );
    h.check(
      t.tools.w > t.w * 0.85 && t.tools.top >= t.alt.bottom && t.tools.bottom <= t.foot.top + 1,
      `the tools are one bar across the foot, over the disclaimer (${Math.round(t.tools.w)} wide)`,
    );
    h.check(
      t.plates.length === 8,
      `eight plates: the pause is away while reduced motion holds the gym (${t.plates.length})`,
    );
  }),
  layout('on a phone upright (390 × 844)', PHONE, true, (t, h) => {
    h.check(t.menu.top > t.h * 0.5, `the plates are stacked at the foot (from ${Math.round(t.menu.top)})`);
    h.check(t.title.bottom < t.h * 0.3, `the title sits above (to ${Math.round(t.title.bottom)})`);
    h.check(t.menu.top - t.title.bottom > t.h * 0.3, 'and the gym shows between them');
    h.check(t.lead.w > t.w * 0.85, 'the lead tile spans the window');
  }),
  layout('on a phone on its side (844 × 390)', SIDE, true, (t, h) => {
    h.check(t.menu.right < t.w * 0.55, `the menu is a strip down one side (${Math.round(t.menu.right)})`);
    h.check(t.title.right < t.w * 0.55, 'with the title over it');
  }),
  {
    name: 'title: Continue is focused when the title opens and is the only purple plate',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    settings: MOVING,
    run: async (page, h) => {
      const m = await menu(page);
      h.check(m.focus === 'continue', `Continue has focus (${m.focus})`);
      h.check(m.purple.join() === 'continue', `it is the one purple plate (${m.purple})`);
      h.check(m.primaries.join() === 'continue', `and the one primary (${m.primaries})`);
      h.check(
        /^Continue season Game \d+ of \d+ · vs .+ · \d+–\d+$/.test(m.leadText),
        `it holds the next game (${m.leadText})`,
      );
      h.check(
        m.mark.rim >= 3 && !m.mark.outline,
        `its focus shows as its own slanted rim, with no box round it (${JSON.stringify(m.mark)})`,
      );
      // the plate's own purple, and the gold its rim rests in (a plate's rim fades between colours, so the resting
      // colour is read from its token, not from the plate a moment after it loses the focus)
      const look = await page.evaluate(() => {
        const el = document.querySelector('#app .tt-menu [data-action="continue"]'),
          colour = token => {
            const probe = document.createElement('i');
            probe.style.background = `var(${token})`;
            el.append(probe);
            const c = getComputedStyle(probe).backgroundColor;
            probe.remove();
            return c;
          };
        return { fill: colour('--accent'), rest: colour('--score') };
      });
      const rest = look.rest;
      h.check(
        m.mark.colour !== rest,
        `the focused rim is not its resting gold (${m.mark.colour} against ${rest})`,
      );
      h.check(
        contrast(m.mark.colour, look.fill) >= 3,
        `and stands out from the plate's purple at 3:1 or more (${contrast(m.mark.colour, look.fill).toFixed(1)})`,
      );
      const order = await page.evaluate(() => ({
        menu: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
        gym: performance.getEntriesByName('kangs-title-gym')[0]?.startTime ?? null,
      }));
      h.check(
        order.menu !== null && order.gym !== null && order.menu <= order.gym,
        `the menu painted before the gym was let draw (${JSON.stringify(order)})`,
      );
    },
  },
  {
    name: 'title: in high contrast the focused plate keeps a visible ring',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    settings: { highContrast: true },
    run: async (page, h) => {
      const m = await menu(page);
      h.check(m.focus === 'continue', `Continue has focus (${m.focus})`);
      h.check(m.mark.outline >= 2, `with a ring (${JSON.stringify(m.mark)})`);
      await page.keyboard.press('ArrowDown');
      const next = await menu(page);
      h.check(next.focus === 'new-season-form' && next.mark.outline >= 2, 'and so has the next plate');
    },
  },
  {
    name: 'title: the arrow keys move focus between the plates, Tab keeps its order and the skip link works',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    settings: MOVING,
    run: async (page, h) => {
      const step = async (key, want, why) => {
        const got = await press(page, key);
        h.check(got === want, `${why}: ${key} → ${want} (${got})`);
      };
      await step('ArrowDown', 'new-season-form', 'down from Continue');
      await step('ArrowRight', 'demo-start', 'along the row');
      await step('ArrowRight', 'demo-start', 'the row’s end holds');
      await step('ArrowLeft', 'new-season-form', 'and back');
      await step('ArrowDown', 'rules', 'down to the quiet row');
      for (const a of QUIET.slice(1)) await step('ArrowRight', a, 'along the quiet row');
      await step('ArrowDown', 'quit', 'the last row holds');
      await step('ArrowUp', 'demo-start', 'up to the plate above');
      await step('ArrowDown', 'credits', 'down to the plate that starts nearest');
      await step('ArrowUp', 'demo-start', 'and up again');
      await step('ArrowUp', 'continue', 'and to Continue');
      // the sport group over the menu is a row of plates too (views/sportPicker.js; scripts/e2e/sportTabs.mjs)
      await step('ArrowUp', 'sport-pick', 'up to the sport group');
      await step('ArrowUp', 'sport-pick', 'the top holds');
      await step('ArrowDown', 'continue', 'and down to Continue again');

      for (const a of ['new-season-form', 'demo-start', ...QUIET]) await step('Tab', a, 'Tab order');
      await page.focus('#app [data-action="continue"]');
      for (let i = 0; i < 3; i++) await step('Shift+Tab', 'sport-pick', 'Shift+Tab through the sport group');
      await page.keyboard.press('Shift+Tab');
      const skip = await page.evaluate(() => document.activeElement?.classList.contains('skip-link'));
      h.check(skip, 'Shift+Tab from the sport group reaches the skip link');
      await page.keyboard.press('Enter');
      h.check((await menu(page)).focus === 'main', 'and the skip link moves focus to the page');

      await page.focus('#app [data-action="settings"]');
      await page.keyboard.press('Enter');
      h.check(
        !!(await page.waitForSelector('dialog[open]').catch(() => null)),
        'Enter presses the focused plate',
      );
    },
  },
  {
    name: 'title: a controller moves focus, A presses and B closes the start form',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    settings: MOVING,
    run: async (page, h) => {
      await page.evaluate(plugPad);
      const pad = (name, ms) => page.evaluate(([n, t]) => window.__pad.press(n, t), [name, ms]);
      await pad('down');
      h.check((await menu(page)).focus === 'new-season-form', 'the d-pad moves focus down');
      await pad('right');
      h.check((await menu(page)).focus === 'demo-start', 'and along the row');
      await pad('left', 300);
      h.check((await menu(page)).focus === 'new-season-form', 'a held press counts once (edge detection)');
      const mark = (await menu(page)).mark;
      h.check(mark.shown, `the plate the controller is on shows its focus (${JSON.stringify(mark)})`);
      await pad('a');
      await page.waitForSelector('#app .tt-sheet:not([hidden])');
      h.check((await menu(page)).focus === 'coach', 'A opens the start form');
      await pad('down');
      const onChoice = await page.evaluate(() => document.activeElement?.name);
      h.check(onChoice === 'difficulty', `down walks into the team choices (${onChoice})`);
      await pad('right');
      const picked = await page.evaluate(
        () => document.querySelector('#start-form [name="difficulty"]:checked')?.value,
      );
      h.check(picked === 'elite', `right picks the next team (${picked})`);
      await pad('b');
      await page.waitForSelector('#app .tt-sheet[hidden]', { state: 'attached' });
      h.check(
        (await menu(page)).focus === 'new-season-form',
        'B closes the form and focus returns to New season',
      );

      await page.focus('#app [data-action="continue"]');
      await pad('down', 900);
      const far = (await menu(page)).focus;
      h.check(QUIET.includes(far), `a direction held long repeats after its delay (${far})`);
    },
  },
  {
    name: 'title: each cut plays a wipe and a light punch on the gym, and a key press ends both at once',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    settings: MOVING,
    run: async (page, h) => {
      const cut = await page.evaluate(cutNow, 'Shift');
      h.check(cut.during.shot && cut.during.wipe, `a cut plays the wipe (${JSON.stringify(cut.during)})`);
      h.check(cut.during.animations === 1, `and one punch on the gym (${cut.during.animations})`);
      h.check(
        !cut.after.wipe && cut.after.animations === 0,
        `a key ends both (${JSON.stringify(cut.after)})`,
      );
      h.check(cut.transform === 'none', `and the gym is back at rest (${cut.transform})`);
      const m = await menu(page);
      h.check(
        m.view === 'landing' && m.focus === 'continue',
        'the menu is as it was: nothing waited on the reel',
      );

      // The slam, stretched so the key is sure to land while it plays.
      await page.addInitScript(ms => {
        addEventListener('DOMContentLoaded', () =>
          document.documentElement.style.setProperty('--t-reveal', `${ms}ms`),
        );
      }, SLOW_MS);
      await page.reload();
      await page.waitForSelector('#app .tt-title.tt-slam');
      h.check(
        (await menu(page)).focus === 'continue',
        'the menu is there, focused, while the title slams in',
      );
      await page.keyboard.press('Shift');
      h.check(!(await page.evaluate(reelNow)).slam, 'and any key ends the slam');
    },
  },
  {
    name: 'title: the reel cuts between real camera shots and names the move on a lower third',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    settings: MOVING,
    run: async (page, h) => {
      await seedShow(page, SHOW_SEED);
      const first = await page.evaluate(reelNow);
      const cut = await page.evaluate(cutNow, null);
      const now = await page.evaluate(reelNow);
      h.check(
        cut.during.shot !== first.shot,
        `the cut changes the shot (${first.shot} → ${cut.during.shot})`,
      );
      h.check(
        now.camera.some((v, i) => Math.abs(v - first.camera[i]) > 1),
        `the camera itself has moved (${first.camera} → ${now.camera})`,
      );
      h.check(now.fov !== first.fov, `through another lens (${first.fov}° → ${now.fov}°)`);
      const named = await page
        .waitForFunction(
          () => {
            const t = document.querySelector('#app .tt-third');
            return t && !t.hidden && t.querySelector('.tt-third-move').textContent;
          },
          null,
          { timeout: 20000 },
        )
        .then(v => v.jsonValue())
        .catch(() => null);
      h.check(!!named, `the lower third names his move (${named})`);
      h.check(
        (await page.getAttribute('#app .tt-third', 'aria-hidden')) === 'true',
        'as decoration: screen readers are not told every move',
      );
      // On the jib's wide shot he is whole and small: the lower third, wherever it stands, is clear of him.
      const wide = await page.evaluate(heroIn, 'wide');
      const covers =
        !!wide.third &&
        !!wide.hero &&
        !(
          wide.hero.x + wide.hero.half <= wide.third.left ||
          wide.hero.bottom <= wide.third.top ||
          wide.hero.x - wide.hero.half >= wide.third.right ||
          wide.hero.top >= wide.third.bottom
        );
      h.check(
        wide.shot === 'wide' && !!wide.hero && !covers,
        `on the wide shot the lower third does not cover him (${JSON.stringify(wide)})`,
      );
      const f = await h.frames(1500);
      h.log(
        `frames while the reel plays: median ${f.median.toFixed(1)} ms, p95 ${f.p95.toFixed(1)} ms (${f.n})`,
      );
    },
  },
  ...[
    ['the game’s reduced motion', { reducedMotion: true }, {}],
    ['the system’s reduced motion', MOVING, { reducedMotion: 'reduce' }],
  ].map(([name, settings, media]) => ({
    name: `title: with ${name} the gym holds its still shot: no transform, no wipe, no lower third, no slam`,
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    settings,
    media,
    run: async (page, h) => {
      const seen = await page.evaluate(watchReel, WATCH_MS);
      h.check(seen.frames > 10, `frames were watched (${seen.frames})`);
      h.check(seen.transforms.join() === 'none', `no transform on the gym (${seen.transforms})`);
      h.check(
        seen.animations === 0 && seen.moving === 0,
        `nothing animates (${seen.animations}, ${seen.moving})`,
      );
      h.check(seen.wipes === 0 && seen.glints === 0, 'no wipe and no light sweep');
      h.check(!seen.thirds.length, `no lower third (${seen.thirds})`);
      h.check(seen.cameras === 1, `the camera holds one shot (${seen.cameras})`);
      const now = await page.evaluate(reelNow);
      h.check(!now.slam, 'the title is in place, not slammed in');
      const pause = await page.evaluate(
        () => document.querySelector('#app [data-action="title-pause"]')?.hidden,
      );
      h.check(pause === true, 'and the pause plate is not offered: the gym is already still');
      h.check((await menu(page)).focus === 'continue', 'Continue still has focus');
    },
  })),
  {
    name: 'title: with Fewer flashes a cut is plain: no wipe, no light sweep',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    settings: { ...MOVING, flashReduction: true },
    run: async (page, h) => {
      const cut = await page.evaluate(cutNow, null);
      h.check(cut.during.shot && !cut.during.wipe, `the cut plays no wipe (${JSON.stringify(cut.during)})`);
      const seen = await page.evaluate(watchReel, WATCH_MS);
      h.check(seen.wipes === 0, `none in the frames after it either (${seen.wipes})`);
      h.check(seen.cameras > 1, 'the gym itself still plays');
      const later = await page.evaluate(watchReel, SWEEP_MS - WATCH_MS);
      h.check(seen.glints + later.glints === 0, 'and no light sweep on the lead plate when its time comes');
    },
  },
  {
    name: 'title: Pause background stays a visible control, and holds the gym and the reel still',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    settings: MOVING,
    run: async (page, h) => {
      const plate = '#app .tt-menu [data-action="title-pause"]';
      h.check(await page.isVisible(plate), 'the pause plate shows');
      const label = await page.textContent(plate);
      await page.click(plate).catch(() => {});
      h.check((await page.getAttribute(plate, 'aria-pressed')) === 'true', 'pressed, it says so');
      h.check((await page.textContent(plate)) === label, 'under the same name');
      await page.waitForTimeout(200);
      const held = await page.evaluate(watchReel, WATCH_MS / 2);
      h.check(held.cameras === 1, `the camera holds (${held.cameras})`);
      h.check(held.transforms.join() === 'none' && held.wipes === 0, 'no punch and no wipe');
      h.check(!held.thirds.length, 'and the lower third is away');
      h.check(await page.isVisible(plate), 'the plate is still there');
      await page.click(plate);
      h.check(
        (await page.getAttribute(plate, 'aria-pressed')) === 'false',
        'pressed again, it says it is off',
      );
      h.check(
        (await page.textContent(plate)) === label,
        `its name never changes: the state is aria-pressed (${label})`,
      );
      const again = await page.evaluate(watchReel, WATCH_MS / 2);
      h.check(again.cameras > 1, `and the gym plays again (${again.cameras})`);
    },
  },
  {
    name: 'title: every plate still opens what it did',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      const mine = () => page.evaluate(() => localStorage.getItem('kangs-three-season-v2'));
      const before = await mine();
      for (const action of ['rules', 'credits', 'settings']) {
        const text = await dialogOf(page, action);
        h.check(!!text, `${action} opens its dialog (${text})`);
      }
      const [chooser] = await Promise.all([
        page.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null),
        page.click('#app .tt-menu [data-action="import"]'),
      ]);
      h.check(!!chooser, 'Import season asks for a file');

      await page.click('#app .tt-menu [data-action="demo-start"]');
      h.check(await waitForView(page, HOME), 'Judge demo opens the demo on Home');
      await page.click('#app .demo-guide [data-action="demo-exit"]');
      h.check(await waitForView(page, 'landing'), 'and leaving it shows the title again');
      h.check((await mine()) === before, 'with the coach’s own season untouched');
      h.check((await menu(page)).focus === 'continue', 'Continue is focused again');

      await page.click('#app [data-action="continue"]');
      const flying = await page.evaluate(() => !!document.querySelector('#app .landing.leaving'));
      h.check(flying, 'Continue plays the fly-in');
      h.check(await waitForView(page, HOME), 'and lands on Home');
      const gym = await page.evaluate(async () => {
        const { host } = await import('/src/ui/page.js');
        return { transform: getComputedStyle(host).transform, animations: host.getAnimations().length };
      });
      h.check(
        gym.transform === 'none' && !gym.animations,
        `the gym leaves the title with no punch on it (${JSON.stringify(gym)})`,
      );
    },
  },
  {
    name: 'title: Quit and Escape ask first, save the season and show the end screen where the window stays open',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      const KEY = 'kangs-three-season-v2',
        mine = () => page.evaluate(k => localStorage.getItem(k), KEY),
        ask = () =>
          page
            .waitForSelector('dialog.confirm-dlg[open]', { timeout: 15000 })
            .then(d =>
              d.evaluate(el => ({
                text: el.querySelector('#confirm-msg')?.textContent,
                yes: el.querySelector('.primary')?.textContent,
              })),
            )
            .catch(() => null),
        // closed and gone (a confirm leaves the page as it is answered: dialogs.mjs holds it to that)
        closed = () =>
          page
            .waitForFunction(() => !document.querySelector('dialog[open], dialog.confirm-dlg'))
            .then(() => true),
        end = () => page.evaluate(() => !!document.querySelector('#app #quit-end'));
      // a browser that keeps the window open (a tab the coach opened): the call does nothing
      await page.evaluate(() => (window.close = () => {}));

      // by the keyboard: a click waits for the plate to hold still, which a slow machine's title may not let it
      await page.focus('#app .tt-menu [data-action="quit"]');
      await page.keyboard.press('Enter');
      const q = await ask();
      h.check(/^Quit the game\? Your season is saved first\.$/.test(q?.text ?? ''), `Quit asks (${q?.text})`);
      h.check(q?.yes === 'Quit', `its main button is Quit (${q?.yes})`);
      await page.keyboard.press('Escape');
      await closed();
      h.check((await menu(page)).focus === 'quit', 'Escape cancels, and Quit has focus again');
      h.check(!(await end()), 'with the menu as it was');

      await page.focus('#app [data-action="continue"]');
      await page.keyboard.press('Escape');
      h.check(!!(await ask()), 'Escape on the menu asks the same');
      await page.evaluate(k => localStorage.removeItem(k), KEY);
      await page.focus('dialog.confirm-dlg[open] [data-yes]');
      await page.keyboard.press('Enter');
      h.check(
        !!(await page.waitForSelector('#app #quit-end', { timeout: 15000 }).catch(() => null)),
        'Quit shows the end screen where the window stays open',
      );
      h.check(!!(await mine()), 'after saving the season');
      const e = await page.evaluate(() => ({
        text: document.querySelector('#quit-end').textContent.replace(/\s+/g, ' ').trim(),
        menu: document.querySelector('#app .tt-menu').checkVisibility({ visibilityProperty: true }),
      }));
      h.check(/close this tab now/i.test(e.text), `it says the tab can be closed (${e.text})`);
      h.check(!e.menu, 'in the menu’s place');
      const m = await menu(page);
      h.check(m.primaries.join() === 'quit-back', `its one purple plate goes back (${m.primaries})`);
      h.check(m.focus === 'quit-back', `and has focus (${m.focus})`);
      await page.keyboard.press('Escape');
      h.check(
        !(await end()) && (await menu(page)).focus === 'quit',
        'Escape there goes back to the menu, on Quit',
      );

      await page.focus('#app .tt-menu [data-action="settings"]');
      await page.keyboard.press('Enter');
      await page.waitForSelector('#modal[open]');
      await page.keyboard.press('Escape');
      await closed();
      h.check(
        !(await page.evaluate(() => !!document.querySelector('dialog.confirm-dlg'))),
        'Escape over a dialog only closes the dialog',
      );
    },
  },
  {
    name: 'title: New season opens the start form as a sheet of choice plates, and its button is then the purple one',
    viewport: DESKTOP,
    at: 'title',
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      await page.click('#app .tt-menu [data-action="new-season-form"]');
      await page.waitForSelector('#app .tt-sheet:not([hidden])');
      const m = await menu(page);
      h.check(m.focus === 'coach', `the name field has focus (${m.focus})`);
      h.check(m.purple.join() === 'submit', `the form’s button is the one purple plate (${m.purple})`);
      const form = await page.evaluate(() => {
        const radios = name => [
          ...document.querySelectorAll(`#start-form input[type="radio"][name="${name}"]`),
        ];
        return {
          selects: document.querySelectorAll('#app .landing select').length,
          teams: radios('difficulty').map(r => `${r.value}${r.checked ? '*' : ''}`),
          lines: [...document.querySelectorAll('#start-form .tt-choice:first-of-type .tt-opt-face')].map(f =>
            f.textContent.trim(),
          ),
          tips: radios('tips').map(r => r.value),
          expanded: document
            .querySelector('.tt-menu [data-action="new-season-form"]')
            .getAttribute('aria-expanded'),
          group: document.querySelector('#start-form .tt-choice legend')?.textContent,
        };
      });
      h.check(form.selects === 0, 'no dropdown is left on the title');
      h.check(
        form.teams.join() === 'rookie,standard*,elite',
        `three team plates, the middle one picked (${form.teams})`,
      );
      h.check(
        form.lines.every(l => l.length > 3) && !!form.group,
        `each with its name and line (${form.lines.join(' | ')})`,
      );
      h.check(form.tips.join() === 'lessons,tips', 'and the question about coaching before');
      h.check(form.expanded === 'true', 'New season says it is open');

      await page.focus('#start-form input[name="difficulty"]:checked');
      await page.keyboard.press('ArrowRight');
      const picked = () =>
        page.evaluate(() => document.querySelector('#start-form [name="difficulty"]:checked')?.value);
      h.check((await picked()) === 'elite', 'the arrow keys move between the team plates');
      const mark = await page.evaluate(focusMark);
      h.check(mark.shown, `the focused team plate shows its focus (${JSON.stringify(mark)})`);
      await page.click('#start-form input[name="difficulty"][value="rookie"]');
      h.check((await picked()) === 'rookie', 'and a press picks one');

      await page.keyboard.press('Escape');
      await page.waitForSelector('#app .tt-sheet[hidden]', { state: 'attached' });
      const closed = await menu(page);
      h.check(closed.focus === 'new-season-form', 'Escape closes the sheet, and focus returns to New season');
      h.check(closed.purple.join() === 'continue', 'and Continue is purple again');

      await page.click('#app .tt-menu [data-action="new-season-form"]');
      h.check((await picked()) === 'rookie', 'reopened, the sheet remembers the team');
      await page.fill('#app #coach', 'Reel');
      await page.click('#app #start-form button[type="submit"]');
      await page.click('dialog[open] [data-yes]');
      h.check(await waitForView(page, HOME), 'Take over the Kangs starts the season on Home');
      const season = await page.evaluate(async () => {
        const { state } = await import('/src/ui/store.js');
        return { coach: state.coach, difficulty: state.difficulty };
      });
      h.check(
        season.coach === 'Reel' && season.difficulty === 'rookie',
        `with the name and the team (${JSON.stringify(season)})`,
      );
    },
  },
  ...LAPTOPS.map(viewport => ({
    name: `title: on a laptop the start form’s sheet stands in the menu’s place and never covers the dribbler, at ${viewport.join(' × ')}`,
    viewport,
    at: 'title',
    save: 'pre',
    settings: MOVING,
    run: async (page, h) => {
      await seedShow(page, SHOW_SEED);
      const closed = await page.evaluate(heroIn, 'orbit');
      await page.click('#app .tt-menu [data-action="new-season-form"]');
      await page.waitForSelector('#app .tt-sheet:not([hidden])');
      await page.waitForTimeout(600);
      for (const shot of SHOTS) {
        const at = await page.evaluate(heroIn, shot);
        if (
          !h.check(at.shot === shot && !!at.hero && !!at.sheet, `the reel is on ${shot} with the sheet open`)
        )
          return;
        const inside =
          at.hero.x >= at.sheet.left &&
          at.hero.x <= at.sheet.right &&
          at.hero.y >= at.sheet.top &&
          at.hero.y <= at.sheet.bottom;
        h.check(
          !inside && at.hero.x - at.hero.half >= at.sheet.right,
          `${shot}: he stands clear of the sheet (his point ${Math.round(at.hero.x)}, ${Math.round(at.hero.y)}, half width ${Math.round(at.hero.half)}; the sheet ends at ${Math.round(at.sheet.right)})`,
        );
        h.check(!at.menu, `${shot}: the plates the sheet replaces are hidden`);
      }
      const open = await page.evaluate(heroIn, 'orbit');
      h.check(
        Math.abs(open.hero.x - closed.hero.x) < viewport[0] * 0.03,
        `he stays where the closed menu framed him (${Math.round(closed.hero.x)} → ${Math.round(open.hero.x)})`,
      );
      h.check(open.sheet.left === closed.menu.left, 'the sheet starts where the menu did');
      const fits = await page.evaluate(() => ({
        wide: document.documentElement.scrollWidth - innerWidth,
        tall: document.documentElement.scrollHeight - innerHeight,
      }));
      h.check(
        fits.wide <= 1 && fits.tall <= 1,
        `nothing scrolls with the sheet open (${JSON.stringify(fits)})`,
      );
    },
  })),
  ...[
    ['on a desktop', DESKTOP],
    ['on a laptop', LAPTOPS[0]],
    ['on a phone upright', PHONE],
    ['on a phone on its side', SIDE],
  ].map(([where, viewport]) => ({
    name: `title: the lower third never covers the dribbler, on any shot, whichever moves he plays, ${where}`,
    viewport,
    at: 'title',
    save: 'pre',
    settings: MOVING,
    run: async (page, h) => {
      // the fixed show, then new random ones: the seeds are logged, so a failure can be played again
      const seeds = [SHOW_SEED, ...Array.from({ length: COVER_SEEDS }, () => (Math.random() * 2 ** 31) | 0)];
      h.log(`shows ${seeds.join(', ')}`);
      let shown = 0;
      for (const seed of seeds) {
        await seedShow(page, seed);
        const seen = await page.evaluate(coverWatch, COVER_MS);
        for (const [shot, s] of Object.entries(seen)) {
          shown += s.shown;
          h.check(
            s.covered === 0,
            `show ${seed}, ${shot}: the lower third covered him in ${s.covered} of ${s.shown} frames (${JSON.stringify(s)})`,
          );
        }
        h.check(
          seen.wide.shown > 0,
          `show ${seed}: on the wide shot it is up, beside him (${JSON.stringify(seen.wide)})`,
        );
      }
      h.check(shown > 0, 'the lower third was up to be seen');
    },
  })),
  {
    name: 'title: the lower third starts from its corner again after the gym is held still, and keeps its spot through a redraw',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    settings: MOVING,
    run: async (page, h) => {
      await seedShow(page, SHOW_SEED);
      const p = await page.evaluate(thirdPlaces);
      h.check(p.shot === 'wide', `the reel stayed on the wide shot (${JSON.stringify(p)})`);
      h.check(p.first === 'end', `on the wide shot it stands in its corner (${p.first})`);
      h.check(p.within === 'off', `put out of sight, it waits out the shot (${p.within})`);
      h.check(
        p.resumed === 'end',
        `played again after being held still, it is back in its corner (${p.resumed})`,
      );
      h.check(
        p.redrawn === 'off',
        `a redraw in the same shot keeps its spot on the new plate (${p.redrawn})`,
      );
      h.check(
        p.written.every(v => ['end', 'side', 'off'].includes(v)),
        `and no other value is ever written there (${JSON.stringify(p.written)})`,
      );
    },
  },
  {
    name: 'title: the light sweep plays on the purple lead tile, and never under the Simplified interface',
    viewport: DESKTOP,
    at: 'title',
    save: 'pre',
    settings: MOVING,
    run: async (page, h) => {
      const seen = await page.evaluate(watchReel, SWEEP_MS);
      h.check(seen.glints > 0, `the lead tile gets its light sweep (${seen.glints} frames)`);
      await h.settings({ simplifiedUI: true });
      await page.reload();
      await page.waitForSelector('#app .tt-lead');
      const simple = await page.evaluate(watchReel, SWEEP_MS);
      h.check(simple.glints === 0, `no sweep under the Simplified interface (${simple.glints})`);
      h.check(simple.cameras > 1, 'the gym still plays there');
    },
  },
  {
    name: 'title: without a save New season leads, purple and focused, and the gym previews the team picked',
    viewport: PHONE,
    touch: true,
    at: 'title',
    settings: MOVING,
    run: async (page, h) => {
      const m = await menu(page);
      h.check(m.focus === 'new-season-form', `New season has focus (${m.focus})`);
      h.check(m.purple.join() === 'new-season-form', `and is the one purple plate (${m.purple})`);
      h.check(!(await page.$('#app [data-action="continue"]')), 'there is no Continue');
      h.check(
        await page.isVisible('#app .tt-menu [data-action="demo-start"]'),
        'the judge demo is one press away',
      );
      const first = m.leadText;

      await page.click('#app .tt-menu [data-action="new-season-form"]');
      await page.waitForSelector('#app .tt-sheet:not([hidden])');
      // The sheet is taller than the plates, so the dribbler's place in the frame moves up: it glides there.
      const aim = await page.evaluate(watchFrame, 900);
      h.check(aim.moved > 0.03, `the sheet moves where the camera holds him (${JSON.stringify(aim)})`);
      h.check(
        aim.step < aim.moved / 3,
        `in small steps, never a snap (largest ${aim.step.toFixed(3)} of ${aim.moved.toFixed(3)})`,
      );
      h.check((await menu(page)).purple.join() === 'submit', 'the form’s button takes the purple');
      const head = await page.evaluate(() => {
        const w = sel => document.querySelector(sel).getBoundingClientRect().width;
        return {
          back: w('#app .tt-sheet-head [data-action="start-close"]'),
          head: w('#app .tt-sheet-head'),
          summary: getComputedStyle(document.querySelector('#app .tt-sheet .code-toggle summary')).display,
        };
      });
      h.check(
        head.back < head.head / 2,
        `Back keeps its own width in the sheet’s head (${JSON.stringify(head)})`,
      );
      h.check(head.summary === 'list-item', `the season code keeps its disclosure marker (${head.summary})`);
      const small = await h.targets('#app .tt-sheet');
      h.check(!small.length, `every control of the sheet is a 44 px target (${small.join(', ')})`);
      const sheet = await page.evaluate(() => {
        const r = document.querySelector('#app .tt-sheet').getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, wide: document.documentElement.scrollWidth - innerWidth };
      });
      h.check(
        sheet.top >= 0 && sheet.bottom <= PHONE[1] + 1 && sheet.wide <= 1,
        `the sheet fits the phone (${JSON.stringify(sheet)})`,
      );

      await page.click('#start-form input[name="difficulty"][value="rookie"]');
      const line = await page.evaluate(() =>
        document.querySelector('#app .tt-lead').textContent.replace(/\s+/g, ' ').trim(),
      );
      h.check(line !== first, `picking a team changes the game the lead tile names (${first} → ${line})`);
      await page.click('#app [data-action="start-close"]');
      await page.waitForSelector('#app .tt-sheet[hidden]', { state: 'attached' });
      h.check(
        await page.isVisible('#app .tt-menu [data-action="new-season-form"]'),
        'Back shows the plates again',
      );
    },
  },
];
