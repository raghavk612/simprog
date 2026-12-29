// What moves on a soccer squad picture (Game day's eleven before the kick-off, the Roster's board), and what is filled
// in after a page is drawn. The pages are markup, rebuilt whole after every change (ui/shell.js render), so nothing
// can move inside a render: this watches #app, and when a squad picture has just been drawn it compares where every
// card stands with where it stood in the picture before.
//
//   - a page just opened: the cards rise into place, the keeper's line first, a sheen passes over each as it lands
//     and the pitch's light crosses it once and comes back;
//   - the formation changed: each card slides from its old place to its new one (first, last, invert, play), a
//     starter who has just come into the eleven fades in, and the links are drawn again after them;
//   - anything else redrawn (a chip pressed, a notice): nothing moves.
//
// Everything is played once and ends (the interface plays once: tests/theme.test.js), and only transforms and
// opacity move.
//
// With Reduce motion (the game's or the system's) nothing moves at all. It also fills the cards' portraits
// (cardPortrait.js) and marks <html> `sq-lite` at Low graphics, where css/squad.css draws no light and no sheen.
// A browser's module: the pure parts (plan) are tested in node, the rest in the browser (scripts/e2e/soccerSquad.mjs).
const SCENE = '[data-sq-scene]';
const CARD = '[data-sq-id]';
const MOVE_MS = 460,
  RISE_MS = 380,
  RISE_STEP_MS = 28,
  LINKS_MS = 320,
  SHEEN_MS = 820,
  GLOW_MS = 5200;
const GLOW_REACH = '18%'; // how far to each side the pitch's light crosses (css/squad.css .sq-glow rests at -18%)
const NEAR_PX = 2; // a card that moved less has not moved
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

/**
 * What each card of a picture just drawn should do. `before` is the picture drawn last ({ scene, width, at: Map(id →
 * { x, y }) } or null), `now` the same of this one; places are the cards' centres from the picture's corner, in px.
 * Returns { kind: 'still' | 'open' | 'move', cards: [{ id, from?: { dx, dy }, order? }] }: on 'open' every card with
 * its turn (`order`, by how far up the pitch it stands); on 'move' the cards that changed place (`from`: where it was,
 * relative to where it is) and the ones new to the picture (no `from`). A picture whose width changed (the window
 * was resized, the phone turned) does not move: its old places mean nothing.
 */
export function plan(before, now, { along = p => p.x } = {}) {
  if (!now.at.size) return { kind: 'still', cards: [] };
  if (!before || before.scene !== now.scene) {
    const turn = [...now.at].sort((a, b) => along(a[1]) - along(b[1]));
    return { kind: 'open', cards: turn.map(([id], order) => ({ id, order })) };
  }
  if (Math.abs(before.width - now.width) > NEAR_PX) return { kind: 'still', cards: [] };
  const cards = [...now.at].flatMap(([id, at]) => {
    const was = before.at.get(id);
    if (!was) return [{ id }];
    const dx = was.x - at.x,
      dy = was.y - at.y;
    return Math.hypot(dx, dy) > NEAR_PX ? [{ id, from: { dx, dy } }] : [];
  });
  return cards.length ? { kind: 'move', cards } : { kind: 'still', cards: [] };
}

const measure = scene => {
  const box = scene.getBoundingClientRect(),
    at = new Map();
  for (const el of scene.querySelectorAll(CARD)) {
    const r = el.getBoundingClientRect();
    at.set(el.getAttribute('data-sq-id'), {
      x: r.left + r.width / 2 - box.left,
      y: r.top + r.height / 2 - box.top,
    });
  }
  return { scene: scene.getAttribute('data-sq-scene'), width: box.width, height: box.height, at };
};
/* What of a card moves: the card inside its place (the place itself is put there by its own transform). */
const mover = el => el.querySelector('[data-sq-move]') ?? el;

function play(scene, now, steps) {
  const byId = new Map([...scene.querySelectorAll(CARD)].map(el => [el.getAttribute('data-sq-id'), el])),
    // on a standing pitch the keeper is at the foot: the cards rise from where the pitch begins
    standing = now.height > now.width;
  for (const { id, from, order } of steps.cards) {
    const el = mover(byId.get(id));
    if (!el?.animate) continue;
    if (steps.kind === 'open')
      el.animate(
        [
          { opacity: 0, transform: `translate(${standing ? '0, 14px' : '-14px, 0'}) scale(0.92)` },
          { opacity: 1, transform: 'none' },
        ],
        { duration: RISE_MS, delay: order * RISE_STEP_MS, easing: EASE, fill: 'backwards' },
      );
    else if (from)
      el.animate([{ transform: `translate(${from.dx}px, ${from.dy}px)` }, { transform: 'none' }], {
        duration: MOVE_MS,
        easing: EASE,
      });
    else
      el.animate(
        [
          { opacity: 0, transform: 'scale(0.8)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: MOVE_MS, easing: EASE },
      );
  }
  const wait = steps.kind === 'open' ? RISE_MS + steps.cards.length * RISE_STEP_MS : MOVE_MS;
  for (const links of scene.querySelectorAll('.sq-links'))
    links.animate?.([{ opacity: 0 }, { opacity: 1 }], {
      duration: LINKS_MS,
      delay: wait,
      easing: 'ease-out',
      fill: 'backwards',
    });
  if (steps.kind !== 'open') return;
  // the lights, once: a sheen over each card as it lands, and the pitch's light across and back
  for (const { id, order } of steps.cards)
    byId
      .get(id)
      ?.querySelector('.sq-sheen')
      ?.animate?.([{ transform: 'translateX(-100%)' }, { transform: 'translateX(100%)' }], {
        duration: SHEEN_MS,
        delay: RISE_MS + order * RISE_STEP_MS,
        easing: 'ease-in-out',
        pseudoElement: '::before',
      });
  scene
    .querySelector('.sq-glow')
    ?.animate?.(
      [
        { transform: `translateX(-${GLOW_REACH})` },
        { transform: `translateX(${GLOW_REACH})` },
        { transform: `translateX(-${GLOW_REACH})` },
      ],
      { duration: GLOW_MS, easing: 'ease-in-out' },
    );
}

/**
 * Starts the watch. `root()` is #app; `reduced()` whether nothing may move; `lite()` whether the graphics are Low;
 * `portraits` (cardPortrait.js) and `playerOf(id)` fill the cards' portraits. Returns { stop, run } (`run` looks at
 * the page now, as a change to it would).
 */
export function watchSquad({ root, reduced, lite = () => false, portraits = null, playerOf = () => null }) {
  if (typeof MutationObserver === 'undefined') return { stop() {}, run() {} };
  let memo = null,
    seen = null; // the picture's element the memo was read from
  function run() {
    const host = root();
    if (!host) return;
    host.ownerDocument.documentElement.classList.toggle('sq-lite', !!lite());
    if (portraits) portraits.hydrate(host, playerOf).catch(() => {});
    const scene = host.querySelector(SCENE);
    if (!scene) {
      memo = seen = null; // away from the picture: the next visit opens it again
      return;
    }
    if (scene === seen) return; // the page changed around a picture that still stands
    const now = measure(scene),
      steps = reduced()
        ? { kind: 'still', cards: [] }
        : plan(memo, now, { along: at => (now.height > now.width ? -at.y : at.x) });
    memo = now;
    seen = scene;
    scene.setAttribute('data-sq-drawn', steps.kind);
    if (steps.kind !== 'still') play(scene, now, steps);
  }
  const observer = new MutationObserver(run),
    host = root();
  if (host) observer.observe(host, { childList: true, subtree: true });
  run();
  return { stop: () => observer.disconnect(), run };
}
