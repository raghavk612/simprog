// The Journal's tile-to-trail link: pointing at a game's tile, or focusing it, lights that game's row in the decision
// trail, and a row lights its tile, so a result can be traced to what was decided before it. It lives only in the
// DOM (the class .is-lit, found by data-game): render() rebuilds the page after every change, so nothing here is
// kept in the save or the store, and a redraw simply starts unlit.
// pointerenter and focus do not bubble, so both are heard on their way down (capture).
export const LIT = 'is-lit';
const LINKED = '.sn-strip [data-game], .tr [data-game]';

// The linked element an event is about: the tile or row itself for the pointer (pointerenter is sent to each element
// entered, so a child's is not the tile's), and the one round the focused control for the keyboard.
const linkedOf = (target, own) =>
  own ? (target?.matches?.(LINKED) ? target : null) : (target?.closest?.(LINKED) ?? null);

// The pointer and the keyboard's focus each hold one linked element, and each lets go only of its own: the pointer
// leaving a tile does not un-light the row the focus on that tile still lights. Only the keyboard's focus counts
// (:focus-visible, as in preview.js): the focus a press leaves behind lights nothing.
export function bindSeasonLink(root = document) {
  const held = { pointer: null, focus: null };
  // Every linked element is lit while something else of its game is held (and still in the page: a redraw drops it).
  const sync = () => {
    const from = Object.values(held).filter(el => el && root.contains(el));
    for (const el of root.querySelectorAll(LINKED))
      el.classList.toggle(
        LIT,
        from.some(f => f !== el && f.dataset.game === el.dataset.game),
      );
  };
  const hear = (type, by, own, on) =>
    root.addEventListener(
      type,
      e => {
        const el = linkedOf(e.target, own);
        if (!el) return;
        if (on) held[by] = by === 'focus' && !e.target.matches?.(':focus-visible') ? null : el;
        else if (held[by] === el) held[by] = null;
        sync();
      },
      true,
    );
  hear('pointerenter', 'pointer', true, true);
  hear('pointerleave', 'pointer', true, false);
  hear('focus', 'focus', false, true);
  hear('blur', 'focus', false, false);
}
