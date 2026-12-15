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

// Lights, or unlights, every other element of the same game.
export function lightGame(root, from, on) {
  const game = from.dataset.game;
  for (const el of root.querySelectorAll(LINKED))
    if (el !== from && el.dataset.game === game) el.classList.toggle(LIT, on);
}

export function bindSeasonLink(root = document) {
  const hear = (type, own, on) =>
    root.addEventListener(
      type,
      e => {
        const el = linkedOf(e.target, own);
        if (el) lightGame(root, el, on);
      },
      true,
    );
  hear('pointerenter', true, true);
  hear('pointerleave', true, false);
  hear('focus', false, true);
  hear('blur', false, false);
}
