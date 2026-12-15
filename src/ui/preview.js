// The hover preview: what a card would change, shown where the number lives before the coach commits. It is held in
// the DOM only and never touches the save, so render() is not called (a redraw would wipe it) and nothing is stored.
// Shared by every screen that previews a choice (Prep's sessions, Game day's plan, Gear's cards). No imports, so node's
// tests run it on stand-in elements.
//
// The markup carries everything:
//
//   <div data-pv-scope>                                  the part of the page a preview stays inside
//     <button data-pv-src='{"skill":"+3","bar":"scaleX(0.1)"}'>   a card: slot → what to show (packPreview writes it)
//     <span data-pv-slot="skill"></span>                 a slot: takes the text, and data-pv-tone ("up" for a text
//                                                        that starts with +, "down" for −) and data-pv-on while shown
//     <span data-pv-slot="drain" data-pv-rest="−6">−6</span>      data-pv-rest: what the slot shows when no card is
//                                                        previewed (the choice already made); otherwise it is empty
//     <i data-pv-slot="bar" data-pv-as="clip-path"></i>  data-pv-as: the value is that inline style, not text
//                                                        (ghostClip: the piece of a bar a choice would add or take)
//   </div>
//
// The scope carries data-pv-live while a card is previewed. bindPreview listens once on a root that outlives every
// redraw (#app): pointing at a card or focusing it with the keyboard shows its preview; leaving it or blurring it
// clears it. A finger shows none, since its tap is the press itself, and neither does the focus a press leaves behind
// (not :focus-visible): a click, a tap, or the page moving focus on after one. A screen reader gets nothing from it:
// a card's own name already says what it changes, so the slots are aria-hidden in the markup.
export const PV = {
  scope: 'data-pv-scope',
  src: 'data-pv-src',
  slot: 'data-pv-slot',
  rest: 'data-pv-rest',
  as: 'data-pv-as',
  on: 'data-pv-on',
  tone: 'data-pv-tone',
  live: 'data-pv-live',
};

// A card's preview as its data-pv-src value: the slots with something to show ('' when there are none). Put it through
// esc() in the markup, as any attribute.
export function packPreview(map) {
  const kept = Object.entries(map ?? {}).filter(([, v]) => typeof v === 'string' && v);
  return kept.length ? JSON.stringify(Object.fromEntries(kept)) : '';
}
// The attribute read back: a flat object of strings, or null for anything else.
export function parsePreview(raw) {
  if (!raw) return null;
  try {
    const map = JSON.parse(raw);
    if (!map || typeof map !== 'object' || Array.isArray(map)) return null;
    return Object.values(map).every(v => typeof v === 'string') ? map : null;
  } catch {
    return null;
  }
}
// A bar's pending piece, from `from` to `to` on a scale of `max`: the clip-path that leaves that part of a full-width
// striped strip showing (one property, so it fits a slot's data-pv-as, and the stripes keep their shape).
export function ghostClip(from, to, max = 100) {
  const pct = v => Math.round((Math.min(max, Math.max(0, v)) / max) * 1000) / 10,
    lo = pct(Math.min(from, to)),
    hi = pct(Math.max(from, to));
  return `inset(0 ${Math.round((100 - hi) * 10) / 10}% 0 ${lo}%)`;
}
// A gain or a loss, by the sign the text starts with (the typographic minus or a hyphen).
export const toneOf = text => (/^\+/.test(text) ? 'up' : /^[−-]/.test(text) ? 'down' : '');

function write(slot, value, on) {
  const as = slot.getAttribute(PV.as);
  if (as) {
    if (value) slot.style.setProperty(as, value);
    else slot.style.removeProperty(as);
  } else {
    slot.textContent = value;
    const tone = toneOf(value);
    if (tone) slot.setAttribute(PV.tone, tone);
    else slot.removeAttribute(PV.tone);
  }
  if (on) slot.setAttribute(PV.on, '');
  else slot.removeAttribute(PV.on);
}
// Writes `map` into the scope's slots; a slot the map does not name goes back to its rest value. Returns how many
// slots show the preview. With nothing to show, it clears.
export function showPreview(scope, map) {
  if (!scope) return 0;
  let shown = 0;
  for (const slot of scope.querySelectorAll(`[${PV.slot}]`)) {
    const value = map?.[slot.getAttribute(PV.slot)];
    write(slot, value || slot.getAttribute(PV.rest) || '', !!value);
    if (value) shown++;
  }
  if (shown) scope.setAttribute(PV.live, '');
  else scope.removeAttribute(PV.live);
  return shown;
}
export const clearPreview = scope => void showPreview(scope, null);

// Listens on `root` for every card under it, now and after any redraw. Returns a function that stops listening.
export function bindPreview(root) {
  let from = null; // the card whose preview shows
  const show = card => {
    const map = parsePreview(card.getAttribute(PV.src)),
      scope = card.closest(`[${PV.scope}]`);
    if (!map || !scope) return;
    if (from && from !== card) clearPreview(from.closest(`[${PV.scope}]`));
    from = card;
    showPreview(scope, map);
  };
  const leave = e => {
    const card = e.target.closest?.(`[${PV.src}]`);
    if (!card || card !== from || (e.relatedTarget && card.contains(e.relatedTarget))) return;
    clearPreview(card.closest(`[${PV.scope}]`));
    from = null;
  };
  const enter = e => {
    if (e.pointerType === 'touch') return;
    const card = e.target.closest?.(`[${PV.src}]`);
    if (card) show(card);
  };
  // Only the keyboard's focus previews. The focus a press leaves behind (a mouse's or a finger's, and the one the page
  // moves to the next button after a press) is not :focus-visible, and nobody asked it for a preview.
  const focus = e => {
    if (e.target.matches?.(':focus-visible')) enter(e);
  };
  const HEAR = { pointerover: enter, pointerout: leave, focusin: focus, focusout: leave };
  for (const [type, fn] of Object.entries(HEAR)) root.addEventListener(type, fn);
  return () => {
    for (const [type, fn] of Object.entries(HEAR)) root.removeEventListener(type, fn);
  };
}
