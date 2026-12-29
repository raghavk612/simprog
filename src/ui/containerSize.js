// The boxes whose type follows their own size, measured in px. Safari (WebKit, so every browser on an iPhone or iPad) at
// a page zoom other than 100% (⌘− / ⌘+) counts the zoom a second time in a font size built from container or viewport
// units: at 85%, type of 12cqh comes out at 85% of 12cqh, so the player card's words and the panels' titles stood 15%
// small in their box. The same units are right in any other property, and px is right everywhere. So each such
// container carries its content box in px (SIZED: the container and the custom properties its width and height go to),
// and the stylesheets size type from var(--pc-cw, 100cqw): the unit itself until the first measure, which is the same
// length, so nothing moves in a browser that gets the units right. A ResizeObserver writes the sizes after layout and
// before paint, for every such box on the page and whenever one changes size or a new one appears (render() redraws the
// page, a dialog opens, a flight's copy lands in <body>), so the first frame painted already has them.
export const SIZED = [
  { sel: '.pc', w: '--pc-cw' }, // the player card (css/card.css): --pc-tu and the big number
  { sel: '.gp-panel', w: '--gp-cw', h: '--gp-ch' }, // the drawn panel (css/game.css): title, line, badge and way
  { sel: '.pf-hero', h: '--pf-hero-ch' }, // a player's profile (css/roster-profile.css): the giant number
  { sel: '.pf-stage', w: '--pf-stage-cw' }, // and the name
  { sel: '.tt-sports', w: '--sp-cw' }, // the title's sport group (css/sport.css): its plates' names and its caption
  { sel: '.scp-pitch', w: '--scp-cw' }, // soccer's eleven before the kick-off (css/squad.css): its cards' type
];

// The custom properties of one SIZED kind for a content box ({ inlineSize, blockSize }, a ResizeObserver's
// contentBoxSize), as [name, value] pairs.
export const sizeProps = ({ w, h }, { inlineSize, blockSize }) =>
  [w && [w, `${inlineSize}px`], h && [h, `${blockSize}px`]].filter(Boolean);

// Measures every SIZED box in `doc`, now and as boxes come and go; returns the function that stops.
export function watchContainerSizes(doc = document) {
  const win = doc.defaultView;
  if (!win?.ResizeObserver || !win.MutationObserver) return () => {};
  const selector = SIZED.map(s => s.sel).join(', ');
  const within = node =>
    node.nodeType === 1
      ? [node.matches(selector) && node, ...node.querySelectorAll(selector)].filter(Boolean)
      : [];
  const sizes = new win.ResizeObserver(entries => {
    for (const e of entries) {
      const kind = SIZED.find(s => e.target.matches(s.sel));
      if (!kind) continue;
      const box = e.contentBoxSize?.[0] ?? {
        inlineSize: e.contentRect.width,
        blockSize: e.contentRect.height,
      };
      for (const [name, value] of sizeProps(kind, box)) e.target.style.setProperty(name, value);
    }
  });
  const boxes = new win.MutationObserver(records => {
    for (const r of records) {
      for (const n of r.removedNodes) for (const el of within(n)) sizes.unobserve(el);
      for (const n of r.addedNodes) for (const el of within(n)) if (el.isConnected) sizes.observe(el);
    }
  });
  for (const el of within(doc.documentElement)) sizes.observe(el);
  boxes.observe(doc.documentElement, { childList: true, subtree: true });
  return () => {
    boxes.disconnect();
    sizes.disconnect();
  };
}
