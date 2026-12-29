// The portrait on a soccer squad card (Game day's eleven, the Roster's board). The designed players' portraits are
// drawn by src/sports/stage/portrait.js, `renderPortrait(sport, player)`; until that module is in the build (and
// whenever it fails, or WebGL is off) a card keeps the drawn face it has always had (src/ui/avatar.js), so nothing
// here waits for it and nothing breaks without it.
//
// It is outside ui/ and imports nothing: the shared board reaches it through the registry (screens.js).
//
// A page is markup, built in one go, and a portrait may take a frame to render: `html` writes the face a card has
// now (the designed one once it is known, else the drawn one) inside a holder, and `hydrate` fills the holders of a
// page that has just been drawn. What `renderPortrait` may return is read generously (below), since the module is
// another lane's: markup, an image's address, a canvas, an image, any element, or { html | url | src }, now or later.
const HOLDER = 'data-sq-portrait';
const MODULE = '../stage/portrait.js';

/* Vite lists the module when it is in the tree (an empty list when it is not, which a plain dynamic import of a
   missing file would fail the build on); node's tests have no import.meta.glob and find none. */
function found() {
  try {
    return import.meta.glob('../stage/portrait.js');
  } catch {
    return {};
  }
}
const defaultLoad = () => {
  const load = found()[MODULE];
  return load ? load() : Promise.resolve(null);
};

const escAttr = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const imgHtml = src => `<img src="${escAttr(src)}" alt="" decoding="async" draggable="false">`;
/** What `renderPortrait` gave, as markup for the holder; null when it is nothing a card can show. */
export function portraitMarkup(out) {
  if (!out) return null;
  if (typeof out === 'string') return out.trimStart().startsWith('<') ? out : imgHtml(out);
  if (typeof out.toDataURL === 'function') return imgHtml(out.toDataURL());
  if (typeof out.outerHTML === 'string') return out.outerHTML;
  if (typeof out.html === 'string') return out.html;
  const src = out.url ?? out.src;
  return typeof src === 'string' && src ? imgHtml(src) : null;
}

/**
 * A set of portraits with its own memory. `load()` resolves to the module ({ renderPortrait }) or null.
 */
export function createPortraits({ load = defaultLoad } = {}) {
  const known = new Map(); // key → markup
  let module; // undefined: not asked yet; a promise of the module or null
  const keyOf = (sport, player, px, look) => `${sport}|${player.id}|${px}|${look}`;
  const theModule = () =>
    (module ??= Promise.resolve()
      .then(load)
      .catch(() => null));

  /** The holder for a player's portrait, with the face it has now: `fallback(player, px)` draws the old one. `look`
      is what the portrait depends on besides the player (the kit worn), so a change of kit draws it again. */
  function html(sport, player, px, fallback, look = '') {
    const key = keyOf(sport, player, px, look),
      face = known.get(key) ?? fallback(player, px);
    return `<span class="sq-portrait" ${HOLDER}="${escAttr(key)}"${known.has(key) ? ' data-sq-drawn' : ''}>${face}</span>`;
  }
  /**
   * Fills the holders under `root` that still show the drawn face. `playerOf(id)` gives the save's player. Resolves
   * to how many it filled (0 with no module); a portrait that fails leaves its card as it is.
   */
  async function hydrate(root, playerOf) {
    const holders = [...(root?.querySelectorAll?.(`[${HOLDER}]:not([data-sq-drawn])`) ?? [])];
    if (!holders.length) return 0;
    const mod = await theModule();
    if (typeof mod?.renderPortrait !== 'function') return 0;
    let filled = 0;
    for (const holder of holders) {
      const key = holder.getAttribute(HOLDER),
        [sport, id, px] = key.split('|'),
        player = playerOf(id);
      if (!player) continue;
      try {
        if (!known.has(key)) {
          const markup = portraitMarkup(await mod.renderPortrait(sport, player, { size: +px }));
          if (!markup) continue;
          known.set(key, markup);
        }
        if (!holder.isConnected && holder.ownerDocument) continue; // the page was drawn again meanwhile
        holder.innerHTML = known.get(key);
        holder.setAttribute('data-sq-drawn', '');
        filled++;
      } catch {
        // the drawn face stays
      }
    }
    return filled;
  }
  return { html, hydrate, forget: () => known.clear() };
}

/** The app's portraits: the pages write their holders with it and the squad's watch fills them (squadMotion.js). */
export const portraits = createPortraits();
