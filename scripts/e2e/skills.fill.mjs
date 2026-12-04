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
const SIDEWAYS_PHONE = [844, 390];
const MIN_TEXT_PX = 12;
const FOOT_PX = 24; // a block "reaches the foot" within this of it
const EMPTY_RUN = 0.15; // the widest empty run allowed at the strip's right end, as a share of the page's width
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
