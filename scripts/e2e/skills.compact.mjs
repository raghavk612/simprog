// Scenarios for the Skill tree on a phone (src/ui/css/skills.compact.css): where the lanes, their moves, the basic moves
// and the selected move's detail sit upright and sideways, that no label is cut, and what a turn of the phone keeps.
// Each starts one game into the season (the `mid` save: no move bought yet, tokens for several), on a touch screen.
// What the tree does at any size (the hold, the celebration, the sheet's focus) is in skills.mjs.
const UPRIGHT = [390, 844],
  SIDEWAYS = [844, 390];
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const NEAR_PX = 2;
const ITALIC_LEAN_PX = 4; // how far a slanted heading's last letter may hang over its own box
const SCROLLER_PAD_PX = 8; // a sideways scroller keeps this much clear above and below what it scrolls
const BRANCHES = ['shooter', 'slasher', 'post'];
const BASICS = 5;
const TREE = '#app .st-tree',
  BOARD = '#app .st-board',
  SHEET = '#modal.sheet[open]';

const onPhone = (name, viewport, run) => ({
  name,
  viewport,
  touch: true,
  save: 'mid',
  settings: MOVING,
  run: async (page, h) => {
    h.check(await h.open('skills'), 'the Skill tree opens');
    await run(page, h);
  },
});

// ---- In the page ----

// Where the tree's parts are in the window, what is selected, and every label that is cut.
function treeNow(lean) {
  const app = document.querySelector('#app'),
    modal = document.querySelector('#modal'),
    rect = el => {
      const r = el?.getBoundingClientRect();
      return (
        r && { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }
      );
    },
    shown = el => !!el?.checkVisibility({ visibilityProperty: true }),
    named = el => `${el.className} “${el.textContent.trim().slice(0, 24)}”`,
    all = sel => [...document.querySelectorAll(sel)].filter(shown),
    fixed = [...document.querySelectorAll('body *')]
      .filter(el => getComputedStyle(el).position === 'fixed' && shown(el) && !el.closest('dialog'))
      .map(rect)
      .filter(r => r.width > 0 && r.height > 0),
    panel = app.querySelector('.st-detail'),
    // A label is cut when its words run past its box sideways, or past it downward with no ellipsis to say so.
    cut = el => {
      const cs = getComputedStyle(el);
      if (cs.display === 'inline') {
        const own = el.getBoundingClientRect(),
          box = el.parentElement.getBoundingClientRect();
        return own.left < box.left - 1 || own.right > box.right + 1;
      }
      // Words past a box that clips are cut. A box that does not clip lets an italic's lean hang over its edge.
      const clips = cs.overflowX !== 'visible',
        clamped = cs.webkitLineClamp !== 'none' || cs.textOverflow === 'ellipsis',
        over = el.scrollWidth - el.clientWidth;
      return over > (clips ? 0 : lean) || (clips && el.scrollHeight > el.clientHeight + 1 && !clamped);
    };
  return {
    tree: rect(app.querySelector('.st-tree')),
    lanes: [...app.querySelectorAll('.st-lane')].map(lane => ({
      branch: lane.dataset.branch,
      box: rect(lane),
      moves: [...lane.querySelectorAll('.st-node')].map(n => ({ key: n.dataset.key, ...rect(n) })),
      paths: [...lane.querySelectorAll('.st-path')].map(rect),
    })),
    base: rect(app.querySelector('.st-base')),
    basics: [...app.querySelectorAll('.st-basic')].map(rect),
    panel: { shown: shown(panel), key: panel?.dataset.key ?? null, box: rect(panel) },
    panelHold: rect(all('#app .st-detail :is(.st-hold, .st-state)')[0]),
    selected: app.querySelector('.st-node[aria-pressed="true"]')?.dataset.key ?? null,
    sheet: modal.open && modal.classList.contains('sheet'),
    sheetKey: modal.open ? (modal.querySelector('.st-detail')?.dataset.key ?? null) : null,
    stateLines: all('#app .st-node > .st-line').length,
    wideLines: all('#app .st-node > .st-line')
      .filter(el => el.scrollWidth > el.clientWidth)
      .map(named),
    cut: all(
      '.st-node > :is(.st-name, .st-line), .st-basic > .st-name, .st-lane-head :is(h3, p), .st-soon, .st-count, ' +
        '.st-tag, .st-detail-name, .st-adds, .st-fact, .st-hold-label, .st-state, .st-why',
    )
      .filter(cut)
      .map(named),
    // what the bars leave of the window: under the ones fixed to its top, over the ones fixed to its bottom
    ceiling: Math.max(0, ...fixed.filter(r => r.bottom <= innerHeight / 2).map(r => r.bottom)),
    floor: Math.min(innerHeight, ...fixed.filter(r => r.top >= innerHeight / 2).map(r => r.top)),
    page: { wide: document.documentElement.scrollWidth, window: innerWidth, x: scrollX },
  };
}
// With the page scrolled to its bottom: the basic moves' labels (the heading and each name) that a bar fixed to the
// bottom of the window still covers, and where the highest of those bars begins.
function basicsAtPageBottom() {
  scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
  const shown = el => !!el.checkVisibility({ visibilityProperty: true }),
    bars = [...document.querySelectorAll('body *')]
      .filter(el => getComputedStyle(el).position === 'fixed' && shown(el) && !el.closest('dialog'))
      .map(el => el.getBoundingClientRect())
      .filter(r => r.width > 0 && r.height > 0 && r.top >= innerHeight / 2),
    floor = Math.min(innerHeight, ...bars.map(r => r.top)),
    labels = [...document.querySelectorAll('#app .st-base h3, #app .st-basic > .st-name')].filter(shown);
  return {
    bars: bars.length,
    floor,
    labels: labels.length,
    atBottom: Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight,
    covered: labels
      .filter(el => el.getBoundingClientRect().bottom > floor)
      .map(el => `“${el.textContent.trim()}” ${Math.round(el.getBoundingClientRect().bottom)}`),
  };
}
// Everything in the tree's board that scrolls inside itself, and those with less than `min` px clear above or below.
function scrollers(min) {
  const all = [...document.querySelectorAll('#app .st-board, #app .st-board *')].filter(el => {
    const cs = getComputedStyle(el);
    return /auto|scroll/.test(`${cs.overflowX} ${cs.overflowY}`);
  });
  return {
    count: all.length,
    thin: all
      .filter(el => {
        const cs = getComputedStyle(el);
        return parseFloat(cs.paddingTop) < min || parseFloat(cs.paddingBottom) < min;
      })
      .map(el => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`),
  };
}

// ---- Small helpers ----

const near = (a, b) => Math.abs(a - b) <= NEAR_PX;
const distinct = values => new Set(values.map(Math.round)).size;
const rounded = values => values.map(Math.round).join(', ');
const node = key => `#app #skill-${key}`;
const sheetGone = page =>
  page.waitForFunction(() => {
    const modal = document.querySelector('#modal');
    return !modal.open && !modal.classList.contains('sheet');
  });
// The lanes are columns: side by side in tree order, each growing upward from tier 1.
const isColumns = t =>
  distinct(t.lanes.map(l => l.box.left)) === BRANCHES.length &&
  t.lanes.every((l, i) => i === 0 || t.lanes[i - 1].box.right <= l.box.left + 1) &&
  t.lanes.every(l => l.moves.every((m, i) => i === 0 || m.bottom <= l.moves[i - 1].top + 1));
// The lanes are rows: one under the other in tree order, each running rightward from tier 1.
const isRows = t =>
  distinct(t.lanes.map(l => l.box.top)) === BRANCHES.length &&
  t.lanes.every((l, i) => i === 0 || t.lanes[i - 1].box.bottom <= l.box.top + 1) &&
  t.lanes.every(l => l.moves.every((m, i) => i === 0 || m.left >= l.moves[i - 1].right - 1));
// What both ways up must hold: the lanes in order, no label cut, no control too small, no page wider than its window.
async function checkFits(h, t) {
  h.check(
    t.lanes.map(l => l.branch).join() === BRANCHES.join() && t.basics.length === BASICS,
    `three lanes in tree order and ${BASICS} basic moves (${t.lanes.map(l => l.branch)}; ${t.basics.length})`,
  );
  h.check(
    t.stateLines > 0 && t.wideLines.length === 0,
    `every state line fits its box across (${t.wideLines.join('; ') || `${t.stateLines} lines`})`,
  );
  h.check(t.cut.length === 0, `no label is cut (${t.cut.join('; ')})`);
  h.check(
    t.page.wide <= t.page.window && t.page.x === 0,
    `the page is no wider than the window (${t.page.wide} ≤ ${t.page.window})`,
  );
  const small = await h.targets(TREE);
  h.check(small.length === 0, `no move in the tree is under 44 × 44 (${small.join('; ')})`);
}

export const scenarios = [
  onPhone('skills layout: phone upright', UPRIGHT, async (page, h) => {
    const at = await h.layout();
    h.check(at.mode === 'compact' && at.facing === 'upright', `compact and upright (${JSON.stringify(at)})`);
    const t = await page.evaluate(treeNow, ITALIC_LEAN_PX);
    h.check(
      distinct(t.lanes.map(l => l.box.left)) === BRANCHES.length &&
        t.lanes.every(l => near(l.box.top, t.lanes[0].box.top)),
      `the lanes are three columns (x ${rounded(t.lanes.map(l => l.box.left))})`,
    );
    h.check(
      isColumns(t),
      `tier 1 is lowest in each lane (${t.lanes.map(l => `${l.branch} ${rounded(l.moves.map(m => m.top))}`).join('; ')})`,
    );
    h.check(
      t.lanes.every(l => l.box.bottom <= t.base.top + 1) &&
        near(t.base.left, t.tree.left) &&
        near(t.base.right, t.tree.right),
      `the basic moves are under the lanes, as wide as the tree (${Math.round(t.base.top)})`,
    );
    h.check(
      distinct(t.basics.map(b => b.left)) === BASICS && t.basics.every(b => near(b.top, t.basics[0].top)),
      `and form one row (x ${rounded(t.basics.map(b => b.left))})`,
    );
    h.check(
      t.tree.height <= t.floor - t.ceiling,
      `the tree is no taller than what the bars leave, so every tier shows with the basics (${Math.round(t.tree.height)} ≤ ${Math.round(t.floor - t.ceiling)})`,
    );
    h.check(!t.panel.shown, 'the page shows no detail panel of its own');
    await checkFits(h, t);
    // Scrolled to the bottom, the docked way forward and the tab bar cover none of the basic moves.
    const end = await page.evaluate(basicsAtPageBottom);
    h.check(
      end.atBottom && end.bars > 0 && end.labels === BASICS + 1,
      `the page scrolls to its bottom, over ${end.bars} fixed bars (${end.labels} labels)`,
    );
    h.check(
      end.covered.length === 0,
      `there, every basic move's label is above the bars, which start at ${Math.round(end.floor)} (${end.covered.join('; ')})`,
    );
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));

    // The detail is the bottom sheet.
    await page.tap(node('euro'));
    await page.waitForSelector(SHEET);
    await h.idle();
    const open = await page.evaluate(treeNow, ITALIC_LEAN_PX);
    h.check(open.sheet && open.sheetKey === 'euro', `a tap opens the sheet on the move (${open.sheetKey})`);
    h.check(open.cut.length === 0, `no label in the sheet is cut (${open.cut.join('; ')})`);
    const sheet = await page.evaluate(() => {
      const r = document.querySelector('#modal').getBoundingClientRect();
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        wide: innerWidth,
        high: innerHeight,
      };
    });
    h.check(
      near(sheet.left, 0) && near(sheet.right, sheet.wide) && near(sheet.bottom, sheet.high) && sheet.top > 0,
      `the sheet lies along the bottom edge, as wide as the window (${JSON.stringify(sheet)})`,
    );
    const small = await h.targets();
    h.check(small.length === 0, `no control in the sheet is under 44 × 44 (${small.join('; ')})`);
  }),
  onPhone('skills layout: phone sideways', SIDEWAYS, async (page, h) => {
    const at = await h.layout();
    h.check(
      at.mode === 'compact' && at.facing === 'sideways',
      `compact and sideways (${JSON.stringify(at)})`,
    );
    const t = await page.evaluate(treeNow, ITALIC_LEAN_PX);
    h.check(
      distinct(t.lanes.map(l => l.box.top)) === BRANCHES.length &&
        t.lanes.every(l => near(l.box.left, t.lanes[0].box.left)),
      `the lanes are three rows (y ${rounded(t.lanes.map(l => l.box.top))})`,
    );
    h.check(
      isRows(t),
      `tier 1 is leftmost in each lane (${t.lanes.map(l => `${l.branch} ${rounded(l.moves.map(m => m.left))}`).join('; ')})`,
    );
    h.check(
      t.lanes.every(l => l.paths.every((p, i) => p.right <= l.moves[i].left + 1)),
      'each path runs into its move from the left',
    );
    h.check(
      t.lanes.every(l => t.base.right <= l.box.left + 1) && t.base.top <= t.lanes[0].box.top + 1,
      `the basic moves are left of the lanes (${Math.round(t.base.right)} ≤ ${Math.round(t.lanes[0].box.left)})`,
    );
    h.check(
      distinct(t.basics.map(b => b.top)) === BASICS && t.basics.every(b => near(b.left, t.basics[0].left)),
      `and form one column (y ${rounded(t.basics.map(b => b.top))})`,
    );
    h.check(
      t.panel.shown && t.panel.key === t.selected,
      `the detail panel shows the selected move (${t.panel.key})`,
    );
    h.check(
      t.panel.shown && t.panel.box.left >= t.tree.right && near(t.panel.box.top, t.tree.top),
      `and is right of the tree, level with its top (${Math.round(t.panel.box?.left)} ≥ ${Math.round(t.tree.right)})`,
    );
    h.check(
      t.panelHold && t.panelHold.height >= 44 && t.panelHold.bottom <= t.panel.box.bottom,
      `the hold button is inside the panel (${Math.round(t.panelHold?.height)} px tall)`,
    );
    const inside = await page.evaluate(scrollers, SCROLLER_PAD_PX);
    h.check(
      inside.thin.length === 0,
      `every scroller keeps ${SCROLLER_PAD_PX} px clear above and below (${inside.thin.join('; ') || inside.count})`,
    );
    const small = await h.targets(BOARD);
    h.check(small.length === 0, `no control in the tree or the panel is under 44 × 44 (${small.join('; ')})`);
    await checkFits(h, t);
  }),
  onPhone(
    'skills rotate: the selected move stays selected and the sheet or panel shows it',
    UPRIGHT,
    async (page, h) => {
      await page.tap(node('euro'));
      await page.waitForSelector(SHEET);
      const up = await page.evaluate(treeNow, ITALIC_LEAN_PX);
      h.check(
        up.selected === 'euro' && up.sheetKey === 'euro' && !up.panel.shown,
        `upright, Euro-step layup is selected and in the sheet (${up.selected}, ${up.sheetKey})`,
      );

      const turned = await h.rotate();
      await sheetGone(page);
      const side = await page.evaluate(treeNow, ITALIC_LEAN_PX);
      h.check(
        turned.mode === 'compact' && turned.facing === 'sideways',
        `turned sideways (${turned.facing})`,
      );
      h.check(isRows(side), 'the tree is in its sideways layout');
      h.check(side.selected === 'euro', `the move is still selected (${side.selected})`);
      h.check(
        !side.sheet && side.panel.shown && side.panel.key === 'euro',
        `the sheet is gone and the panel shows the move (${side.panel.key})`,
      );

      // Another move picked sideways goes back upright with the phone.
      await page.tap(node('dunk'));
      const picked = await page.evaluate(treeNow, ITALIC_LEAN_PX);
      h.check(
        picked.selected === 'dunk' && picked.panel.key === 'dunk' && !picked.sheet,
        `sideways, a tap puts Fast-break dunk in the panel and opens no sheet (${picked.panel.key})`,
      );
      const back = await h.rotate(),
        again = await page.evaluate(treeNow, ITALIC_LEAN_PX);
      h.check(back.facing === 'upright', `turned upright again (${back.facing})`);
      h.check(isColumns(again), 'the tree is in its upright layout');
      h.check(
        again.selected === 'dunk' && !again.panel.shown,
        `the move is still selected, and the page's panel steps aside (${again.selected})`,
      );
      await page.tap(node('dunk'));
      await page.waitForSelector(SHEET);
      const sheet = await page.evaluate(treeNow, ITALIC_LEAN_PX);
      h.check(sheet.sheetKey === 'dunk', `and the sheet shows it (${sheet.sheetKey})`);
    },
  ),
];
