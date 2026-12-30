// A sport's title reel, on the interface's side: the title's own broadcast dressing (src/ui/titleReel.js lays it over
// basketball's dribbler, and leaves it alone on another sport's title) put over the stage's reel. Each cut crosses the
// picture with the title's wipe, and the lower third names the move being done, in the title's display face, with the
// player whose move it is.
//
// The reel's scene tells this file where it is each frame it draws (showReel), so nothing here runs a loop of its own,
// and nothing is said while the reel is held still (reduced motion, Low graphics) or off the title (hideReel). The
// title's markup is rebuilt on every render, so the plate is filled again whenever it is a new element.
import { tu } from '../../i18n/index.js';
import { playOnce } from '../../ui/uiMotion.js';
import { EDIT } from './reel.js';

const THIRD = '.landing.tt .tt-third',
  FX = '.landing.tt .tt-fx';
let plate = null, // the lower third's element as last filled
  said = '', // what it says
  cutSeen = 0;

const find = selector => (typeof document === 'undefined' ? null : document.querySelector(selector));

/** The words of the lower third for a trick: its move's name in capitals, and whose it is ('' with no season). */
export function reelWords({ sport, key, who }) {
  return {
    move: tu(`${sport}.skills.name.${key}`),
    who: who?.name ? `${who.number != null ? `#${who.number} ` : ''}${who.name}` : '',
  };
}

/** The reel is at trick `key`, its `n`th cut, `since` seconds into the shot; `who` does it. */
export function showReel({ sport, key, n, since, who }) {
  const el = find(THIRD);
  if (!el) return;
  if (n !== cutSeen) {
    if (cutSeen) playOnce(find(FX), 'tt-cutflash'); // not on the first frame: the title has only just opened
    cutSeen = n;
    el.hidden = true; // the cut reads first, then the words
    plate = null;
  }
  if (since < EDIT.quiet) return;
  const words = reelWords({ sport, key, who }),
    id = `${words.who}|${words.move}`;
  if (el === plate && id === said && !el.hidden) return;
  const fresh = el.hidden;
  el.querySelector('.tt-third-who').textContent = words.who;
  el.querySelector('.tt-third-move').textContent = words.move;
  // Always its broadcast corner (css/title*.css): beside the plates, above the bar. The reel's camera stands him
  // clear of it (reel.js FRAME), so the plate never moves to the window's top corner, where the stadium's scoreboard
  // is in the picture and a notification opens over it.
  el.dataset.spot = 'end';
  el.hidden = false;
  plate = el;
  said = id;
  if (fresh) playOnce(el, 'tt-third-in');
}

/** The reel is not playing: the plate goes. */
export function hideReel() {
  if (!plate && !cutSeen) return;
  const el = find(THIRD);
  if (el && el === plate) el.hidden = true;
  plate = null;
  cutSeen = 0;
}
