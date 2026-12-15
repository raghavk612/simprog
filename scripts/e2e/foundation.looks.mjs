// Scenarios for how the shared panels and player cards look, on the dev component sheet (/?sheet): the focus ring in
// light mode, the 12 px floor, and the matrix of languages, text sizes, fonts and boxes. The default run takes the
// riskiest cut of the matrix; --full takes every combination. The rest of the foundation is in foundation.mjs.
const DESKTOP = [1440, 900];
const STILL = { reducedMotion: true }; // for measuring: every motion is at its end
const MIN_TEXT_PX = 12;
const MIN_RING_CONTRAST = 3; // WCAG 1.4.11: a focus ring against what is next to it
const DARK_PAGE_MAX = 0.05; // a page's luminance at most, to count as dark (the dark page's is 0.009)

const onSheet = (name, run, extra = {}) => ({
  name,
  viewport: DESKTOP,
  at: 'sheet',
  settings: STILL,
  run,
  ...extra,
});

const rgb = text =>
  (/rgba?\(([^)]+)\)/.exec(text)?.[1] ?? '')
    .split(/[ ,/]+/)
    .slice(0, 3)
    .map(Number);
const luminance = ([r, g, b]) => {
  const f = v => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(rgb(a)), luminance(rgb(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// ---- Panels and cards: focus, the 12 px floor ----

// Moves the keyboard's focus onto the element, so its :focus-visible ring shows; in the page, reads the ring.
async function focusRing(page, selector) {
  await page.evaluate(s => document.querySelector(s).focus(), selector);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  return page.evaluate(s => {
    const el = document.querySelector(s),
      cs = getComputedStyle(el),
      probe = document.createElement('i');
    probe.style.color = 'var(--art-focus)';
    el.after(probe);
    const token = getComputedStyle(probe).color;
    probe.remove();
    // the halo is the shadow that is all spread: "rgb(11, 12, 16) 0px 0px 0px 2px"
    const halo = cs.boxShadow.split(/,(?![^(]*\))/).find(x => /\) 0px 0px 0px [1-9]/.test(x)) ?? '';
    return {
      focused: document.activeElement === el && el.matches(':focus-visible'),
      style: cs.outlineStyle,
      width: parseFloat(cs.outlineWidth),
      color: cs.outlineColor,
      token,
      halo,
      page: getComputedStyle(document.querySelector('.sheet')).backgroundColor,
    };
  }, selector);
}

const looks = [
  onSheet(
    'sheet (light theme): the sheet stays dark, as every game screen does, and the focus ring shows on a panel, a card and its profile button',
    async (page, h) => {
      for (const [what, selector] of [
        ['a panel', '#app .sh-strip .gp-panel:nth-child(2)'],
        ['a card', '#app .pc-picked .pc-main'],
        ['a card’s profile button', '#app .pc-picked .pc-open'],
      ]) {
        const r = await focusRing(page, selector);
        if (!h.check(r.focused, `${what} takes the keyboard's focus`)) continue;
        // The game is dark in both themes (ui/stage.js): the light theme lightens only what is read, and the shared
        // components are never drawn on a light page. So the ring must read on the dark page it stands on.
        h.check(luminance(rgb(r.page)) < DARK_PAGE_MAX, `the page stays dark in the light theme (${r.page})`);
        h.check(r.style === 'solid' && r.width >= 2, `${what} has a solid ring (${r.style} ${r.width}px)`);
        h.check(r.color === r.token, `${what}'s ring is --art-focus (${r.color}, token ${r.token})`);
        h.check(!!r.halo, `${what}'s ring sits on a halo (none in its box-shadow)`);
        if (!r.halo) continue;
        const [onPage, onHalo] = [contrast(r.color, r.page), contrast(r.color, r.halo)];
        h.check(
          onPage >= MIN_RING_CONTRAST && onHalo >= MIN_RING_CONTRAST,
          `${what}: ring on the page ${onPage.toFixed(1)}:1, ring on its halo ${onHalo.toFixed(1)}:1; both need ${MIN_RING_CONTRAST}:1`,
        );
      }
    },
    { settings: { ...STILL, lightTheme: true } },
  ),
  onSheet(
    'sheet: narrow cards and short panels keep every word at 12 px or more',
    async (page, h) => {
      await page.addStyleTag({
        content:
          '.sheet .pc { --pc-w: 110px !important; } .sheet .sh-strip { height: 132px !important; } ' +
          '.sheet .sh-rows { grid-auto-rows: 132px !important; }',
      });
      const r = await page.evaluate(() => {
        const sizes = scope =>
          [...document.querySelectorAll(scope)]
            .filter(el => !el.closest('svg') && el.checkVisibility())
            .filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
            .map(el => parseFloat(getComputedStyle(el).fontSize));
        return {
          card: Math.round(document.querySelector('#app .pc-big').getBoundingClientRect().width),
          panel: Math.round(document.querySelector('#app .sh-rows .gp-panel').getBoundingClientRect().height),
          cards: sizes('#app .sheet .pc *'),
          panels: sizes('#app .sheet .gp-panel *'),
        };
      });
      h.check(r.card === 110 && r.panel === 132, `a 110 px card and a 132 px panel (${r.card}, ${r.panel})`);
      for (const [what, sizes, least] of [
        ['card', r.cards, 50],
        ['panel', r.panels, 16],
      ]) {
        h.check(sizes.length >= least, `${sizes.length} ${what} words measured (at least ${least})`);
        h.check(Math.min(...sizes) >= MIN_TEXT_PX, `the smallest ${what} word is ${Math.min(...sizes)}px`);
      }
    },
    { settings: STILL },
  ),
];

// ---- The matrix: panels and cards across languages, text sizes, fonts and boxes ----
// Built in the page from the game's own modules with each language's real strings. One page per box walks its
// languages and text sizes by changing the settings, as a coach would. The default run takes the riskiest cut; --full
// takes every combination.

const LANGS = ['en', 'es', 'fr', 'it', 'zh', 'ja', 'hi'];
const NO_WORD_BREAKS = ['zh', 'ja']; // these break lines between characters
// The boxes a panel is given: a strip of four leaning on each other, or a column of fixed boxes.
const BOXES = {
  'laptop strip': { vw: 1440, vh: 900, strip: { width: 1408, height: 780 } },
  'tall 344×600': { vw: 1440, vh: 900, box: [344, 600] },
  'sideways phone strip': { vw: 844, vh: 390, strip: { width: 788, height: 330 } },
  'sideways 211×254': { vw: 844, vh: 390, box: [211, 254] },
  'wide 358×159': { vw: 390, vh: 844, box: [358, 159] },
  'wide 390×159': { vw: 390, vh: 844, box: [390, 159] },
  'wide 390×132': { vw: 390, vh: 844, box: [390, 132] },
};
const CUT_BOXES = ['laptop strip', 'sideways 211×254', 'wide 358×159', 'wide 390×132'];
const FONT_BOXES = [
  'laptop strip',
  'sideways phone strip',
  'sideways 211×254',
  'wide 358×159',
  'wide 390×132',
];
// The longest titles (it), the widest letters (hi, whose text is 1.14× and unspaced) and a language with no spaces
// (ja), at the default and the largest text size; and the narrowest face.
const CUT_LOOKS = [
  { lang: 'en', ts: 1 },
  { lang: 'it', ts: 1 },
  { lang: 'it', ts: 1.8 },
  { lang: 'hi', ts: 1 },
  { lang: 'hi', ts: 1.8 },
  { lang: 'ja', ts: 1.8 },
  { lang: 'it', ts: 1, font: 'readable' },
];
const ALL_LOOKS = LANGS.flatMap(lang => [1, 1.3, 1.8].map(ts => ({ lang, ts })));
const FONT_LOOKS = ['modern', 'readable'].flatMap(font =>
  ['en', 'es', 'fr', 'it'].map(lang => ({ lang, ts: 1, font })),
);
const lookName = ({ lang, ts, font }) => `${lang} ×${ts}${font ? ` ${font}` : ''}`;

// Changes the language, text size and font as Settings would, and waits for the sheet to redraw in a new language.
async function look(page, { lang, ts, font = 'default' }) {
  await page.evaluate(
    async ([lang, ts, font]) => {
      const { setA11y } = await import('/src/settings.js');
      const { getLanguage, setLanguage } = await import('/src/i18n/index.js');
      document.querySelector('#e2e-probe')?.remove();
      setA11y({ textScale: ts, fontFamily: font });
      if (getLanguage() === lang) return;
      const old = document.querySelector('#app .sheet');
      await setLanguage(lang, { persist: false });
      for (let i = 0; old.isConnected; i++) {
        if (i > 300) throw Error('the sheet did not redraw in the new language');
        await new Promise(r => requestAnimationFrame(r));
      }
    },
    [lang, ts, font],
  );
}
// In the page: `html` in a host at the top of the sheet, once its fonts are in and it has been laid out.
async function showProbe(page, html, css) {
  await page.evaluate(
    async ([html, css]) => {
      const host = document.createElement('div');
      host.id = 'e2e-probe';
      host.style.cssText = css;
      host.innerHTML = html;
      document.querySelector('#app .sheet').prepend(host);
      window.scrollTo(0, 0);
      await document.fonts.ready;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    },
    [html, css],
  );
}
// The four section panels in the language's own words: This week has the badge and the way, Team the badge alone.
async function buildPanels(page, { strip, box }) {
  const panels = await page.evaluate(async () => {
    const { panelHtml } = await import('/src/ui/views/panel.js');
    const { t } = await import('/src/i18n/index.js');
    const { svg, TAB_ICONS } = await import('/src/ui/markup.js');
    return [
      [
        'week',
        t('flow.now.practice', { opp: 'Bothell' }),
        { badge: t('flow.next'), way: t('nudge.btn.finished') },
      ],
      ['team', t('flow.now.lineup'), { badge: t('flow.next') }],
      ['season', t('flow.now.finished'), {}],
      ['shop', t('flow.now.playoff'), {}],
    ].map(([group, line, extra]) =>
      panelHtml({
        group,
        art: ['sections', group],
        title: t(`nav.groups.${group}`),
        line,
        icon: svg(TAB_ICONS[group]),
        ...extra,
      }),
    );
  });
  if (!strip) {
    const css = `display:grid;gap:12px;margin:24px 0;grid-template-columns:${box[0]}px;grid-auto-rows:${box[1]}px`;
    return showProbe(page, panels.join(''), css);
  }
  const lean = strip.height * 0.2126, // the panels' slant, tan 12°, on their height
    cells = panels.map(
      (p, i) => `<div style="flex:1 1 0;min-width:0;${i ? `margin-left:-${lean}px` : ''}">${p}</div>`,
    );
  return showProbe(
    page,
    cells.join(''),
    `display:flex;width:${strip.width}px;height:${strip.height}px;margin:24px 16px`,
  );
}
// In the page: per panel, what is wrong with its words, and whether its title ends in an ellipsis or breaks a word.
function panelReport(wordsBreak) {
  const shown = el => el && getComputedStyle(el).display !== 'none';
  const cross = (a, b) =>
    a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  const canEllipsis = cs =>
    cs.textOverflow === 'ellipsis' &&
    ['hidden', 'clip'].includes(cs.overflowX) &&
    (cs.whiteSpace === 'nowrap' || cs.webkitLineClamp !== 'none');
  // the words whose letters sit on more than one line
  const broken = el => {
    const out = [],
      walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode())
      for (const m of n.data.matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(n, m.index);
        range.setEnd(n, m.index + m[0].length);
        const tops = [...range.getClientRects()].filter(x => x.width > 0).map(x => Math.round(x.top));
        if (new Set(tops).size > 1) out.push(m[0]);
      }
    return out;
  };
  return [...document.querySelectorAll('#e2e-probe .gp-panel')].map(panel => {
    const pr = panel.getBoundingClientRect(),
      way = panel.querySelector('.gp-way'),
      disc = panel.querySelector('.gp-disc'),
      problems = [],
      titleNotes = [];
    for (const part of ['badge', 'title', 'line', 'way']) {
      const el = panel.querySelector(`.gp-${part}`);
      if (!shown(el)) continue;
      // the words' own box: the wide title is padded past it, and padding holds no words
      const cs = getComputedStyle(el),
        br = el.getBoundingClientRect(),
        px = k => parseFloat(cs[k]),
        r = {
          left: br.left + px('paddingLeft'),
          right: br.right - px('paddingRight'),
          top: br.top + px('paddingTop'),
          bottom: br.bottom - px('paddingBottom'),
        };
      const text = document.createRange();
      text.selectNodeContents(el);
      const over =
        part === 'title' && cs.whiteSpace === 'nowrap'
          ? text.getBoundingClientRect().width > r.right - r.left + 0.5
          : el.scrollWidth > el.clientWidth + 0.5;
      if (over && !canEllipsis(cs))
        problems.push(`the ${part} spills (${el.scrollWidth} > ${el.clientWidth})`);
      if (over && part === 'title') titleNotes.push('ends in an ellipsis');
      if (r.top < pr.top - 1 || r.bottom > pr.bottom + 1 || r.left < pr.left - 1 || r.right > pr.right + 1)
        problems.push(`the ${part} leaves the panel`);
      if (part !== 'way' && shown(way) && cross(r, way.getBoundingClientRect()))
        problems.push(`the ${part} is under the way`);
      if (shown(disc) && cross(r, disc.getBoundingClientRect())) problems.push(`the ${part} is on the disc`);
      if (['badge', 'way'].includes(part) && el.scrollHeight > el.clientHeight + 1)
        problems.push(`the ${part} is cut (${el.scrollHeight} > ${el.clientHeight})`);
      if (part === 'title') for (const w of broken(el)) titleNotes.push(`breaks "${w}"`);
      if (part === 'line' && !wordsBreak) for (const w of broken(el)) problems.push(`the line breaks "${w}"`);
    }
    const name = panel.getAttribute('aria-label');
    if (/[.。．।]\s*\./u.test(name)) problems.push(`its name doubles a full stop: ${name}`);
    const titlePx = parseFloat(getComputedStyle(panel.querySelector('.gp-title')).fontSize);
    return { group: panel.dataset.group, titlePx: Math.round(titlePx * 10) / 10, problems, titleNotes };
  });
}
const panelScenario = (name, boxName, looks, extra = {}) => ({
  name,
  viewport: [BOXES[boxName].vw, BOXES[boxName].vh],
  at: 'sheet',
  settings: STILL,
  ...extra,
  run: async (page, h) => {
    const sizes = [];
    for (const one of looks) {
      await look(page, one);
      await buildPanels(page, BOXES[boxName]);
      const panels = await page.evaluate(panelReport, NO_WORD_BREAKS.includes(one.lang));
      h.check(panels.length === 4, `${lookName(one)}: four panels built (${panels.length})`);
      for (const p of panels) {
        h.check(!p.problems.length, `${lookName(one)} ${p.group}: ${p.problems.join(', ')}`);
        // at text size 1 a title is whole: no ellipsis, no broken word
        if (one.ts === 1)
          h.check(!p.titleNotes.length, `${lookName(one)} ${p.group}: its title ${p.titleNotes.join(', ')}`);
      }
      sizes.push(`${lookName(one)} ${panels[0]?.titlePx}px`);
    }
    h.log(`This week's title: ${sizes.join(' | ')}`);
  },
});

// A card of each kind: [size, what]. plain is a small card without the stats strip or the profile button.
const ALL_KINDS = ['big', 'small'].flatMap(size => ['fit', 'hurt', 'inel', 'capt'].map(k => [size, k]));
ALL_KINDS.push(['small', 'plain'], ['mini', 'fit'], ['mini', 'hurt'], ['mini', 'capt']);
const CUT_KINDS = ALL_KINDS.filter(([size, k]) => size === 'small' || k === 'fit');
const STATES = ['rest', 'hover', 'focus', 'picked'];
const STRIP_MIN_LINES = 12.5, // a card this many lines tall or more has room for the stats strip
  SHORT_LINES = 14; // up to this many, the chip and the C make way for the profile button

async function buildCards(page, kinds, widths = {}) {
  const cards = await page.evaluate(
    async ([kinds, widths]) => {
      const { playerCardHtml } = await import('/src/ui/views/playerCard.js');
      const { avatar } = await import('/src/ui/avatar.js');
      const { state } = await import('/src/ui/store.js');
      const p = state.players.find(x => x.starter && x.id !== state.captain) || state.players[0],
        players = { fit: p, hurt: { ...p, injury: 2 }, inel: { ...p, gpa: 1.5 }, capt: p, plain: p };
      return kinds.map(([size, kind]) => {
        const ctx = { state: kind === 'capt' ? { ...state, captain: p.id } : state, avatar },
          card = playerCardHtml(players[kind], ctx, { size, role: 'bench', stats: kind !== 'plain' }),
          width = widths[size] ? `--pc-w:${widths[size]}px` : '';
        return `<div style="padding:24px">${card.replace('class="pc ', `data-kind="${size} ${kind}" style="${width}" class="pc `)}</div>`;
      });
    },
    [kinds, widths],
  );
  return showProbe(
    page,
    cards.join(''),
    'display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px;padding:24px',
  );
}
// In the page: card i's words (which overlap, which sit under the profile button), and what it shows.
function cardReport(i) {
  const card = document.querySelectorAll('#e2e-probe .pc')[i],
    cr = card.getBoundingClientRect();
  const shown = el => {
    for (let n = el; n && n !== card; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.opacity === '0') return false;
    }
    return !!el;
  };
  const box = el => {
    const r = el.getBoundingClientRect();
    return { l: r.left - cr.left, t: r.top - cr.top, r: r.right - cr.left, b: r.bottom - cr.top };
  };
  const stat = k => [
    [`stat ${k}`, `.pc-stats > span:nth-child(${k}) b`],
    [`label ${k}`, `.pc-stats > span:nth-child(${k}) i`],
  ];
  const words = [
    ['overall', '.pc-ovr b'],
    ['chip', '.pc-ovr span'],
    ['number', '.pc-ovr i'],
    ['C', '.pc-cap'],
    ['warning', '.pc-warn > span'],
    ['first', '.pc-first'],
    ['tier', '.pc-tier'],
    ['last', '.pc-last'],
    ['archetype', '.pc-arch'],
    ['energy', '.pc-energy i'],
    ['morale', '.pc-morale i'],
    ...[1, 2, 3].flatMap(stat),
  ]
    .map(([k, selector]) => [k, card.querySelector(selector)])
    .filter(([, el]) => shown(el) && el.textContent.trim())
    .map(([k, el]) => ({ k, at: box(el), px: parseFloat(getComputedStyle(el).fontSize) }));
  const overlaps = [];
  words.forEach((a, n) =>
    words.slice(n + 1).forEach(b => {
      const w = Math.min(a.at.r, b.at.r) - Math.max(a.at.l, b.at.l),
        h = Math.min(a.at.b, b.at.b) - Math.max(a.at.t, b.at.t);
      if (w > 0.5 && h > 0.5) overlaps.push(`${a.k}/${b.k} ${Math.round(w)}×${Math.round(h)}`);
    }),
  );
  // the profile button is a disc: what lies under it, and whether it stays inside the card's leaning outline
  const open = card.querySelector('.pc-open'),
    strip = card.querySelector('.pc-stats'),
    tag = card.querySelector('.pc-warn'),
    under = [];
  let inside = true;
  if (shown(open)) {
    const o = box(open),
      [cx, cy, rad] = [(o.l + o.r) / 2, (o.t + o.b) / 2, (o.r - o.l) / 2];
    const reach = b =>
      rad - Math.hypot(Math.max(b.l, Math.min(cx, b.r)) - cx, Math.max(b.t, Math.min(cy, b.b)) - cy);
    for (const w of words) if (reach(w.at) > 0.5) under.push(`${w.k} ${Math.round(reach(w.at))}px`);
    if (shown(strip) && reach(box(strip)) > 0.5) under.push('the strip');
    if (shown(tag) && reach(box(tag)) > 0.5) under.push('the warning tag');
    // the card's right edge leans in by its slant from top to bottom (0.34 × tan 12° of its height)
    const lean = cr.height * 0.34 * 0.2126,
      edge = (cr.width * cr.height - cr.height * cx - lean * cy) / Math.hypot(cr.height, lean);
    inside = edge >= rad - 0.5 && cy - rad >= -0.5;
  }
  const cs = getComputedStyle(card),
    cap = card.querySelector('.pc-cap');
  return {
    kind: card.dataset.kind,
    size: `${Math.round(cr.width)}×${Math.round(cr.height)}`,
    lines: Math.round((cr.height / parseFloat(cs.fontSize)) * 100) / 100,
    floor:
      12 * (parseFloat(cs.getPropertyValue('--ts')) || 1) * (parseFloat(cs.getPropertyValue('--ls')) || 1),
    strip: shown(strip),
    chip: shown(card.querySelector('.pc-ovr span')),
    number: shown(card.querySelector('.pc-ovr i')),
    cap: cap ? shown(cap) : null,
    button: shown(open),
    smallest: Math.min(...words.map(w => w.px)),
    overlaps,
    under,
    inside,
  };
}
// Every card at rest, hovered, focused by keyboard and picked.
async function cardStates(page, count) {
  const rows = [];
  for (const state of STATES)
    for (let i = 0; i < count; i++) {
      await page.mouse.move(0, 0);
      await page.evaluate(() => {
        document.activeElement?.blur();
        for (const c of document.querySelectorAll('#e2e-probe .pc')) c.classList.remove('pc-picked');
      });
      if (state === 'hover') await page.locator('#e2e-probe .pc').nth(i).hover();
      if (state === 'focus') {
        await page.evaluate(i => document.querySelectorAll('#e2e-probe .pc-main')[i].focus(), i);
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
      }
      if (state === 'picked')
        await page.evaluate(
          i => document.querySelectorAll('#e2e-probe .pc')[i].classList.add('pc-picked'),
          i,
        );
      await page.waitForTimeout(40);
      rows.push({ state, ...(await page.evaluate(cardReport, i)) });
    }
  return rows;
}
// What one card in one state must show. `narrow` cards are too short for the default card's strip.
function judgeCard(check, r, narrow) {
  const [size, kind] = r.kind.split(' '),
    active = r.state !== 'rest',
    out = kind === 'hurt' || kind === 'inel',
    hasButton = kind !== 'plain',
    short = r.lines <= SHORT_LINES,
    strip = hasButton && active && !out && size !== 'mini' && r.lines >= STRIP_MIN_LINES,
    aside = short && hasButton && active;
  check(!r.overlaps.length, `words overlap: ${r.overlaps.join(', ')}`);
  check(!r.under.length, `under the profile button: ${r.under.join(', ')}`);
  check(r.inside, 'the profile button leaves the card’s outline');
  check(r.smallest >= r.floor - 0.01, `its smallest word is ${r.smallest}px, under ${r.floor.toFixed(1)}px`);
  check(r.button === (hasButton && active), `the profile button ${r.button ? 'shows' : 'is hidden'}`);
  check(r.strip === strip, `the stats strip ${r.strip ? 'shows' : 'is hidden'}`);
  if (!narrow && r.kind === 'small fit')
    check(r.strip === active, 'a small card’s strip follows hover, focus and pick');
  if (size !== 'mini') check(r.chip === !aside, `the position chip ${r.chip ? 'shows' : 'is hidden'}`);
  if (r.cap !== null) check(r.cap === !aside, `the C ${r.cap ? 'shows' : 'is hidden'}`);
  if (size !== 'mini')
    check(r.number === !(r.strip && short), `the number ${r.number ? 'shows' : 'is hidden'}`);
}
const cardScenario = (name, cells, extra = {}) => ({
  name,
  viewport: [1600, 1000],
  at: 'sheet',
  settings: STILL,
  ...extra,
  run: async (page, h) => {
    const sizes = [];
    for (const { kinds, widths, ...one } of cells) {
      const label = `${lookName(one)}${widths ? ` narrow ${widths.big}/${widths.small}` : ''}`;
      await look(page, one);
      await buildCards(page, kinds, widths);
      const rows = await cardStates(page, kinds.length);
      for (const r of rows)
        judgeCard(
          (cond, msg) => h.check(cond, `${label}, ${r.kind} ${r.state} (${r.size}): ${msg}`),
          r,
          !!widths,
        );
      const small = rows.find(r => r.kind === 'small fit');
      sizes.push(`${label} ${small.size} (${small.lines} lines)`);
    }
    h.log(`The small card: ${sizes.join(' | ')}`);
  },
});
const NO_MINI = ALL_KINDS.filter(([size]) => size !== 'mini');
const narrow = (big, small, langs) =>
  langs.map(lang => ({ lang, ts: 1, kinds: NO_MINI, widths: { big, small } }));

const matrix = [
  ...CUT_BOXES.map(box =>
    panelScenario(
      `panels (${box}): every word fits or ends in an ellipsis, inside its panel`,
      box,
      CUT_LOOKS,
    ),
  ),
  cardScenario('cards: no words overlap, and the strip, chip and profile button show when they should', [
    { lang: 'en', ts: 1, kinds: CUT_KINDS },
    { lang: 'hi', ts: 1, kinds: CUT_KINDS },
    { lang: 'it', ts: 1.8, kinds: CUT_KINDS },
    {
      lang: 'it',
      ts: 1,
      kinds: NO_MINI.filter(([size]) => size === 'small'),
      widths: { big: 110, small: 100 },
    },
  ]),
  ...Object.keys(BOXES).map(box =>
    panelScenario(
      `full panels (${box}): every language, text size and font`,
      box,
      [...ALL_LOOKS, ...(FONT_BOXES.includes(box) ? FONT_LOOKS : [])],
      { full: true },
    ),
  ),
  cardScenario(
    'full cards: every language and kind',
    LANGS.flatMap(lang =>
      (['en', 'it'].includes(lang) ? [1, 1.8] : [1]).map(ts => ({ lang, ts, kinds: ALL_KINDS })),
    ),
    { full: true },
  ),
  cardScenario(
    'full cards: narrow',
    [...narrow(110, 100, ['en', 'es', 'fr', 'it']), ...narrow(130, 120, ['en', 'es', 'fr', 'it'])],
    { full: true },
  ),
];

export const scenarios = [...looks, ...matrix];
