// What render() (shell.js) carries across a redraw that lives only in the DOM, as pure helpers over element-like
// objects ({ className, scrollLeft, ... }), so tests run without a browser. Open <details> and the scroll, both ways, of
// each table (.table-wrap: a phone shows a few columns at a time) and of each element marked data-keep-scroll (a list
// that scrolls inside itself) are found again by their classes and their place among elements with the same classes.

export function nthKeys(els) {
  const seen = {};
  return [...els].map(el => {
    const k = el.className;
    seen[k] = (seen[k] ?? -1) + 1;
    return { el, key: `${k}#${seen[k]}` };
  });
}
// Where each scrolled element is, by key: { left, top }. An element at rest on both axes is left out.
export const scrollPlaces = els =>
  new Map(
    nthKeys(els)
      .filter(x => x.el.scrollLeft || x.el.scrollTop)
      .map(x => [x.key, { left: x.el.scrollLeft, top: x.el.scrollTop }]),
  );
export function restoreScroll(els, saved) {
  for (const { el, key } of nthKeys(els)) {
    const place = saved.get(key);
    if (!place) continue;
    el.scrollLeft = place.left;
    el.scrollTop = place.top;
  }
}
