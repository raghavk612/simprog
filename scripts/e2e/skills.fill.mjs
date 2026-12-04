// Scenarios for how the Skill tree fills a laptop's window (src/ui/css/skills.full.css, from 1180 px wide): the tree and
// the detail panel both run down to the window's foot, the basic moves' strip is as wide as the tree with the panel
// beside it, and the panel uses its height (its lane's progress, the move the selected one leads to, its action at its
// foot). Where the tree's blocks sit is in skills.full.mjs, and what the tree does in skills.mjs.
const SIZES = [
  [1280, 720],
  [1280, 800],
  [1440, 900],
  [1920, 1080],
];
const NARROW = [
  [1100, 800], // full mode, under the laptop layout: upright tiles, the panel beside the tree
  [820, 1180], // a tablet: the panel under the tree
];
const SHORT = [1290, 615]; // the owner's window: too short for the smallest slabs, so the page scrolls
const SIDEWAYS_PHONE = [844, 390];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const HOLD = '#app .st-hold';
const LANE_FX = '#app .st-meter-segs i.st-tick, #app .st-leads.st-pop'; // the celebration's two pieces in the panel
const RENDERS = 12; // re-renders timed each way
const COST_LIMIT = 3; // fitting the lanes to their height may cost a re-render this many times one with no fitting
const SETTLE_MS = 400; // long enough for a motion that an input ended to have started again, if it were going to
const NEAR_PX = 16; // the action is "under the lane" within this of it: the panel's gap and the action's own margin
const MIN_TEXT_PX = 12;
const FOOT_PX = 24; // a block "reaches the foot" within this of it
const EMPTY_RUN = 0.06; // the widest empty run allowed at the strip's right end, as a share of the page's width
const SAME_PX = 1; // two edges this close are one edge (sub-pixel rounding)
const DOCK_PX = 48; // the panel's action sits this close to its foot: its padding and a reason's line under the button
const TIERS = { shooter: 3, slasher: 3, post: 2 };

// ---- In the page ----

// Where the blocks are, in the window's own pixels, before anything is scrolled.
function measure() {
  const app = document.querySelector('#app');
  const box = el => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  };
  const one = sel => box(app.querySelector(sel));
  // The right edge of what a person sees in the strip: its last drawing and the last letter of its last name.
  const drawn = [...app.querySelectorAll('.st-base .st-badge, .st-base .st-name')].flatMap(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return [el.classList.contains('st-badge') ? el.getBoundingClientRect() : null, ...range.getClientRects()]
      .filter(r => r && r.width > 1 && r.height > 1) // not the screen reader's clipped words
      .map(r => r.right);
  });
  const content = app.querySelector('.content'),
    pad = parseFloat(getComputedStyle(content).paddingRight);
  const more = app.querySelector('.st-detail .st-more');
  return {
    window: [window.innerWidth, window.innerHeight],
    page: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
    scrollY: window.scrollY,
    contentRight: content.getBoundingClientRect().right - pad,
    tree: one('.st-tree'),
    lanes: one('.st-lanes'),
    base: one('.st-base'),
    detail: one('.st-detail'),
    action: one('.st-detail > :is(.st-hold, .st-state)'),
    art: one('.st-detail > .st-badge-big'),
    stripEnd: Math.max(...drawn),
    // a lane whose heading, moves and paths are taller than the lane itself spills onto the base plate
    spills: [...app.querySelectorAll('.st-lane')]
      .filter(l => l.scrollHeight - l.clientHeight > 1)
      .map(l => `${l.dataset.branch} by ${l.scrollHeight - l.clientHeight}px`),
    more: more && {
      shown: more.checkVisibility({ visibilityProperty: true }),
      box: box(more),
      segs: more.querySelectorAll('.st-meter-segs i').length,
      lit: more.querySelectorAll('.st-meter-segs i.on').length,
      leads: more.querySelector('button.st-leads')?.dataset.key ?? null,
      end: more.querySelector('p.st-leads')?.textContent ?? null,
    },
    selected: app.querySelector('.st-detail')?.dataset.key ?? null,
    branch: app.querySelector('.st-detail')?.dataset.branch ?? null,
  };
}

// How long the page takes to draw itself again after a move is picked (the whole page is rebuilt), style and layout
// included: the quickest of `n` goes, so a busy machine's slow ones do not count.
async function renderMs(n) {
  const keys = ['euro', 'hook', 'corner', 'stepback', 'dunk', 'spin', 'alley', 'fadeaway'];
  let best = Infinity;
  for (let i = 0; i < n; i++) {
    const start = performance.now();
    document.querySelector(`#app #skill-${keys[i % keys.length]}`).click();
    void document.body.offsetHeight; // style and layout of the rebuilt page, now
    best = Math.min(best, performance.now() - start);
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  }
  return best;
}

// ---- Small helpers ----

const show = box =>
  JSON.stringify(box && Object.fromEntries(Object.entries(box).map(([k, v]) => [k, Math.round(v)])));
const overlapsRows = (a, b) => a.top < b.bottom - SAME_PX && b.top < a.bottom - SAME_PX;

async function opened(page, h) {
  h.check(await h.open('skills'), 'the Skill tree opens');
  h.check((await h.layout()).mode === 'full', 'the window is in full mode');
  await h.idle();
  const m = await page.evaluate(measure);
  const missing = ['tree', 'lanes', 'base', 'detail', 'action', 'more'].filter(k => !m[k]);
  return h.check(missing.length === 0, `every block is on the page (missing: ${missing})`) ? m : null;
}

const fills = ([width, height], save) => ({
  name: `skills fill: laptop ${width}×${height}, ${save} save: the tree and the panel run to the window's foot, the basic moves' strip to the panel`,
  viewport: [width, height],
  save,
  run: async (page, h) => {
    const m = await opened(page, h);
    if (!m) return;
    const [pageWidth, pageHeight] = m.page,
      scrolls = pageHeight > height + SAME_PX,
      foot = scrolls ? pageHeight : height; // a page that must scroll is measured against its own foot
    h.log(
      `tree ${show(m.tree)} · panel ${show(m.detail)} · strip ends at ${Math.round(m.stripEnd)} · page ${pageWidth}×${pageHeight}`,
    );
    h.check(m.scrollY === 0, 'nothing has been scrolled');
    h.check(!scrolls, `the page fits the window without scrolling (${pageHeight} > ${height})`);
    h.check(pageWidth <= width, `the page is no wider than the window (${pageWidth} > ${width})`);

    // Both columns reach the foot, level with each other.
    for (const [name, box] of [
      ['the tree', m.tree],
      ['the panel', m.detail],
    ]) {
      h.check(
        foot - box.bottom <= FOOT_PX && box.bottom <= foot + SAME_PX,
        `${name} reaches within ${FOOT_PX}px of the foot (${Math.round(box.bottom)} of ${foot})`,
      );
    }
    h.check(
      Math.abs(m.tree.top - m.detail.top) <= SAME_PX && Math.abs(m.tree.bottom - m.detail.bottom) <= SAME_PX,
      `the panel is as tall as the tree (${show(m.tree)}, ${show(m.detail)})`,
    );

    // The tree is filled by the lanes over the base plate, with nothing between or under them.
    h.check(
      Math.abs(m.lanes.top - m.tree.top) <= SAME_PX &&
        Math.abs(m.lanes.bottom - m.base.top) <= SAME_PX &&
        Math.abs(m.base.bottom - m.tree.bottom) <= SAME_PX,
      `the lanes and the base plate fill the tree (lanes ${show(m.lanes)}, base ${show(m.base)})`,
    );
    h.check(m.spills.length === 0, `no lane is taller than its room (${m.spills})`);

    // The strip: as wide as the tree, and what is drawn in it ends near whatever is next on its row.
    h.check(
      Math.abs(m.base.left - m.tree.left) <= SAME_PX && Math.abs(m.base.right - m.tree.right) <= SAME_PX,
      `the strip is as wide as the tree (${show(m.base)}, tree ${show(m.tree)})`,
    );
    const next = overlapsRows(m.base, m.detail) ? m.detail.left : m.contentRight,
      run = next - m.stripEnd;
    h.check(
      run <= EMPTY_RUN * pageWidth,
      `the strip's right end has no empty run wider than ${EMPTY_RUN * 100}% of the page (${Math.round(run)}px of ${pageWidth}px)`,
    );
    h.check(
      m.stripEnd <= m.base.right + SAME_PX,
      `and nothing in it runs past its end (${Math.round(m.stripEnd)})`,
    );

    // The panel uses its height: its lane and the next move are shown, and its action sits at its foot.
    h.check(m.more.shown, 'the panel shows its lane');
    h.check(
      m.more.segs === TIERS[m.branch],
      `with a segment per tier of the ${m.branch} lane (${m.more.segs})`,
    );
    h.check(
      (m.more.leads !== null) !== (m.more.end !== null),
      `and either the next move or that there is none (${m.more.leads}, ${m.more.end})`,
    );
    h.check(
      m.detail.bottom - m.action.bottom <= DOCK_PX && m.action.bottom <= m.detail.bottom,
      `the panel's action sits at its foot (${show(m.action)}, panel ${show(m.detail)})`,
    );
    h.check(
      m.more.box.bottom <= m.action.top + SAME_PX && m.art.bottom <= m.more.box.top + SAME_PX,
      'in the order drawing, lane, action, none over another',
    );
  },
});

export const scenarios = [
  ...SIZES.flatMap(size => ['mid', 'rich'].map(save => fills(size, save))),
  {
    name: 'skills fill: the panel’s next move is a button that selects it, and the lane’s last move says it is the last',
    viewport: [1440, 900],
    save: 'mid',
    run: async (page, h) => {
      const m = await opened(page, h);
      if (!m) return;
      h.check(
        m.selected === 'corner' && m.more.leads === 'stepback',
        `Corner three leads to Step-back three (${m.selected} → ${m.more.leads})`,
      );
      h.check(m.more.lit === 0, `nothing in the lane is known yet (${m.more.lit})`);
      await page.click('#app .st-leads');
      let now = await page.evaluate(measure);
      h.check(now.selected === 'stepback', `pressing it selects that move (${now.selected})`);
      h.check(
        await page.evaluate(() => document.activeElement?.id === 'skill-stepback'),
        'and focus is on the move in the tree',
      );
      h.check(now.more.leads === 'fadeaway', `which leads on to the Fadeaway jumper (${now.more.leads})`);
      await page.click('#app .st-leads');
      now = await page.evaluate(measure);
      h.check(
        now.selected === 'fadeaway' && now.more.leads === null && !!now.more.end,
        `the lane's last move leads nowhere and says so (${now.selected}: ${now.more.end})`,
      );
      h.check(
        (await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)) <= SAME_PX,
        'and the page still fits the window',
      );
    },
  },
  ...['mid', 'rich'].map(save => ({
    name: `skills fill: the owner's short window ${SHORT.join('×')}, ${save} save: the page scrolls as one, nothing is blank, and the panel's action can be reached`,
    viewport: SHORT,
    save,
    run: async (page, h) => {
      const m = await opened(page, h);
      if (!m) return;
      const [width, height] = SHORT,
        [pageWidth, pageHeight] = m.page;
      h.log(`tree ${show(m.tree)} · panel ${show(m.detail)} · page ${pageWidth}×${pageHeight}`);
      h.check(pageWidth <= width, `the page is no wider than the window (${pageWidth} > ${width})`);
      // Nothing blank: both columns end together at the page's foot, the strip runs to the panel.
      h.check(
        Math.abs(m.tree.bottom - m.detail.bottom) <= SAME_PX &&
          Math.abs(m.tree.top - m.detail.top) <= SAME_PX,
        `the panel is as tall as the tree (${show(m.tree)}, ${show(m.detail)})`,
      );
      h.check(
        pageHeight - m.detail.bottom <= FOOT_PX,
        `and both end within ${FOOT_PX}px of the page's foot (${Math.round(m.detail.bottom)} of ${pageHeight})`,
      );
      h.check(m.spills.length === 0, `no lane is taller than its room (${m.spills})`);
      h.check(
        m.detail.left - m.stripEnd <= EMPTY_RUN * pageWidth,
        `the strip's right end has no empty run (${Math.round(m.detail.left - m.stripEnd)}px)`,
      );
      // One scroll: the page's, with no box of its own scrolling inside it.
      const inner = await page.evaluate(() =>
        [...document.querySelectorAll('#app .skill-tree, #app .skill-tree *')]
          .filter(
            el => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1,
          )
          .map(el => el.className),
      );
      h.check(inner.length === 0, `nothing inside the tree scrolls on its own (${inner})`);
      // Scrolled to its foot, the page shows the panel's action whole, and a press there lands on it.
      const at = await page.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        const el = document.querySelector('#app .st-detail > :is(.st-hold, .st-state)'),
          r = el.getBoundingClientRect(),
          hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
        return {
          top: r.top,
          bottom: r.bottom,
          hit: !!hit && (hit === el || el.contains(hit)),
          scrolled: window.scrollY,
          left: document.documentElement.scrollHeight - innerHeight - window.scrollY,
        };
      });
      h.check(
        at.left <= SAME_PX,
        `the page scrolls to its foot (${Math.round(at.scrolled)}px down, ${Math.round(at.left)}px left)`,
      );
      h.check(
        at.top >= 0 && at.bottom <= height + SAME_PX && at.hit,
        `where the panel's action is whole in the window and nothing covers it (${show(at)})`,
      );
    },
  })),
  {
    name: 'skills fill: unlocking a move ticks its segment in the panel’s lane and pops the next move’s tile, once, and a press ends both',
    viewport: [1440, 900],
    save: 'mid',
    settings: MOVING,
    run: async (page, h) => {
      const m = await opened(page, h);
      if (!m) return;
      const [x, y] = await page.evaluate(() => {
        const r = document.querySelector('#app #skill-euro').getBoundingClientRect();
        return [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
      }); // found before the unlock: a scroll is not a press
      await page.focus(HOLD);
      await page.keyboard.down('Space');
      await page.waitForSelector('#app #skill-corner.owned');
      await page.keyboard.up('Space');
      const playing = await page.evaluate(sel => {
        const all = [...document.querySelectorAll(sel)];
        return {
          tick: all.filter(e => e.matches('.st-tick')).map(e => e.dataset.key),
          pop: all.filter(e => e.matches('.st-pop')).map(e => e.dataset.key),
          // each piece is one animation that ends: never a loop
          loops: all
            .flatMap(e => e.getAnimations())
            .filter(a => !Number.isFinite(a.effect.getComputedTiming().endTime)).length,
          lit: document.querySelectorAll('#app .st-meter-segs i.on').length,
        };
      }, LANE_FX);
      h.check(
        playing.tick.join() === 'corner',
        `Corner three's segment in the panel's lane ticks (${playing.tick})`,
      );
      h.check(playing.pop.join() === 'stepback', `and the tile of Step-back three pops (${playing.pop})`);
      h.check(playing.loops === 0, 'neither repeats');
      h.check(playing.lit === 1, `the lane already shows one move known (${playing.lit})`);
      await page.mouse.move(x, y);
      await page.mouse.down();
      const pressed = await page.evaluate(sel => document.querySelectorAll(sel).length, LANE_FX);
      await page.mouse.up();
      h.check(pressed === 0, `a press ends both at once (${pressed} left)`);
      await page.waitForTimeout(SETTLE_MS); // not h.idle(): the unlock's notification counts down for longer
      h.check(
        (await page.evaluate(sel => document.querySelectorAll(sel).length, LANE_FX)) === 0,
        'and they do not start again',
      );
    },
  },
  {
    name: 'skills fill (reduced motion): an unlock plays nothing in the panel’s lane, which shows its end state at once',
    viewport: [1440, 900],
    save: 'mid',
    settings: { ...MOVING, reducedMotion: true },
    run: async (page, h) => {
      const m = await opened(page, h);
      if (!m) return;
      await page.focus(HOLD);
      await page.keyboard.down('Space');
      await page.waitForSelector('#app #skill-corner.owned');
      const at = await page.evaluate(sel => {
        const lane = document.querySelector('#app .st-more');
        return {
          fx: document.querySelectorAll(sel).length,
          moving: lane.getAnimations({ subtree: true }).length,
          lit: lane.querySelectorAll('.st-meter-segs i.on').length,
          leads: lane.querySelector('button.st-leads')?.className ?? null,
        };
      }, LANE_FX);
      await page.keyboard.up('Space');
      h.check(
        at.fx === 0 && at.moving === 0,
        `nothing plays in the lane (${at.fx} pieces, ${at.moving} animations)`,
      );
      h.check(
        at.lit === 1 && /\bopen\b/.test(at.leads ?? ''),
        `it shows one move known and the next one ready (${at.lit}, ${at.leads})`,
      );
    },
  },
  {
    // The lanes' lengths come from their box's height (container units). A box in the page's flow is laid out at
    // several heights before the page settles, and each change works every length out again: that once made every
    // re-render take over half a second. The cost is compared with the same page with the fitting switched off, on
    // the same machine in the same moment, so a slow machine fails nothing.
    name: 'skills fill: fitting the lanes to their height costs a re-render little, so picking a move stays quick',
    viewport: [1440, 900],
    save: 'mid',
    run: async (page, h) => {
      const m = await opened(page, h);
      if (!m) return;
      const fitted = await page.evaluate(renderMs, RENDERS);
      await page.addStyleTag({ content: '#app .st-lanes-box { container-type: normal !important; }' });
      const plain = await page.evaluate(renderMs, RENDERS);
      h.log(`a re-render: ${fitted.toFixed(1)} ms fitted, ${plain.toFixed(1)} ms with the fitting off`);
      h.check(plain > 0, 'both were timed');
      h.check(
        fitted <= plain * COST_LIMIT,
        `a re-render with the lanes fitted costs under ${COST_LIMIT}× one without (${fitted.toFixed(1)} ms against ${plain.toFixed(1)} ms)`,
      );
    },
  },
  {
    name: 'skills fill (high contrast): with no drawing to take the spare height, the panel’s action stays under its lane',
    viewport: [1440, 900],
    save: 'mid',
    settings: { highContrast: true },
    run: async (page, h) => {
      const m = await opened(page, h);
      if (!m) return;
      const gap = m.action.top - m.more.box.bottom;
      h.check(
        gap >= 0 && gap <= NEAR_PX,
        `the action is right under the lane (${Math.round(gap)}px below it; ${show(m.action)})`,
      );
      h.check(
        Math.abs(m.tree.bottom - m.detail.bottom) <= SAME_PX,
        `and the panel is still as tall as the tree (${show(m.detail)})`,
      );
      h.check(m.page[1] <= 900 + SAME_PX, `the page fits the window (${m.page[1]})`);
    },
  },
  ...NARROW.map(([width, height]) => ({
    name: `skills fill: full mode ${width}×${height}, under the laptop layout: the panel still shows its lane, inside the panel and readable`,
    viewport: [width, height],
    save: 'mid',
    run: async (page, h) => {
      const m = await opened(page, h);
      if (!m) return;
      h.check(
        m.more.shown && m.more.leads === 'stepback',
        `the lane block is shown (leads to ${m.more.leads})`,
      );
      h.check(
        m.more.box.left >= m.detail.left - SAME_PX &&
          m.more.box.right <= m.detail.right + SAME_PX &&
          m.more.box.bottom <= m.action.top + SAME_PX,
        `inside the panel, above its action (${show(m.more.box)}, panel ${show(m.detail)})`,
      );
      const small = await page.evaluate(
        min =>
          [...document.querySelectorAll('#app .st-more *')]
            .filter(el => [...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim()))
            .map(el => parseFloat(getComputedStyle(el).fontSize))
            .filter(px => px < min),
        MIN_TEXT_PX,
      );
      h.check(small.length === 0, `none of its text is under ${MIN_TEXT_PX}px (${small})`);
      h.check(m.page[0] <= width, `the page is no wider than the window (${m.page[0]} > ${width})`);
    },
  })),
  {
    name: 'skills fill: a phone on its side keeps its panel as it was, without the lane block',
    viewport: SIDEWAYS_PHONE,
    save: 'mid',
    touch: true,
    run: async (page, h) => {
      h.check(await h.open('skills'), 'the Skill tree opens');
      h.check((await h.layout()).mode === 'compact', 'the window is in compact mode');
      const shown = await page.evaluate(() => ({
        panel: !!document.querySelector('#app .st-detail')?.checkVisibility(),
        more: !!document.querySelector('#app .st-more')?.checkVisibility(),
      }));
      h.check(shown.panel, 'the panel is on the page');
      h.check(!shown.more, 'and its lane block is not shown');
    },
  },
];
