// The title's highlight reel, on the interface's side. The gym's camera cuts between real shots of the dribbler, timed
// to his moves (src/title.js reelStep, played by src/arena/cameras.js); this file watches that reel and lays the
// broadcast dressing over it: a slanted wipe and a light punch on each cut, the lower third naming the move he is in,
// and a gold light sweep along the lead plate a few times each visit (only while that plate is the purple way forward;
// never under the Simplified interface). It also tells the gym where the menu leaves room for him
// (arena.setTitleFrame) and slams the title in once when the screen opens. The lower third never covers him: it stands in
// its broadcast corner while that is clear of him, else in the top right corner, else it waits out the shot (placeThird).
//
// Nothing here blocks input, and any press or key ends what is playing at its end state (uiMotion.js). With reduced
// motion (the game's setting or the system's) or the title's pause the gym holds its still shot and none of this
// plays: no transform is ever put on the gym. Fewer flashes keeps each cut plain: no wipe.
import { Vector3 } from 'three';
import { arena, host, $ } from './page.js';
import { tu } from '../i18n/index.js';
import { playOnce, endOnInput, reducedMotion } from './uiMotion.js';
import { isShown } from './titlePad.js';
import {
  cutFx,
  punchScale,
  zoomAt,
  heroFrameFor,
  heroBox,
  thirdSpot,
  thirdStep,
  moveKey,
  sweepPlays,
  PUNCH,
  SWEEP_EVERY,
} from './views/title.js';

const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'; // game.css --ease-game
const BODY = { chest: 1.15, head: 2.05, half: 0.3 }; // metres up him: where the punch grows from, his top; his half width as a share of his height
const point = new Vector3();

let running = false,
  paused = () => false,
  seen = 0, // the reel's last cut this file has dressed
  third = null, // the lower third's state (views/title.js thirdStep)
  shown = null, // the move the lower third shows now
  sweepDue = 0,
  sweeps = 0, // light sweeps played since the title opened
  punch = null, // the punch playing now: { anim, release }
  placedCut = -1, // the reel's cut the lower third was last placed for (-1: placed afresh when it next shows)
  placedSpot = null; // where it stood then: carried to the new plate when the title is redrawn within that cut

const root = () => $('.landing.tt');
const leaving = () => !!root()?.classList.contains('leaving');
const setting = cls => document.documentElement.classList.contains(cls);
const fewerFlashes = () => setting('a11y-no-flash'); // Settings: Fewer flashes
// The title has no gym: another sport's title draws a still field in its place (shell.js stage), and the reel's
// dribbler and his moves are basketball's.
const noGym = () => !$('#arena');
// The gym is held still: reduced motion, the title's pause, or no moving gym at all.
const still = () => reducedMotion() || paused() || !arena.motion || !!arena.failed || noGym();

/** Starts the reel's overlays for the title just drawn: `paused` says whether the title's pause is on, `opened` that
 *  the title has just opened (not a redraw). One loop runs while the title shows and stops by itself when it is left. */
export function startReel({ paused: isPaused, opened }) {
  paused = isPaused;
  frameHero();
  if (opened) {
    seen = arena.titleReel?.n ?? 0;
    third = shown = null;
    sweepDue = performance.now() + SWEEP_EVERY / 2;
    sweeps = 0;
    playOnce($('.tt-title'), 'tt-slam');
  } else showThird(noGym() ? null : shown); // a title redrawn as another sport's drops the move at once
  if (running) return;
  running = true;
  requestAnimationFrame(tick);
}
function stop() {
  running = false;
  endPunch();
  third = shown = null;
}
function tick(now) {
  if (!root() || document.body.dataset.view !== 'landing') return stop();
  const quiet = still() || leaving(),
    reel = arena.titleReel;
  if (quiet) {
    endPunch();
    placedCut = -1; // held still: when the reel plays again the plate is placed afresh, from its corner
    if (shown) showThird((third = null));
  } else if (reel) {
    const fx = cutFx({ n: reel.n, last: seen, still: false, noFlash: fewerFlashes() });
    if (fx.wipe) playOnce($('.tt-fx'), 'tt-cutflash');
    if (fx.punch) punchIn();
    const next = thirdStep(third, { move: reel.move, clock: arena.titleClock || 0 });
    if (next !== third) {
      third = next;
      if (next.move !== shown) showThird(next.move, true);
    }
    if (now >= sweepDue) {
      sweepDue = now + SWEEP_EVERY;
      // only on the lead tile while it is the purple way forward, a few times a visit, never under Simplified interface
      const lead = $('.tt-lead.primary');
      if (
        sweepPlays({ played: sweeps, lead: isShown(lead), still: false, simple: setting('a11y-simple') }) &&
        playOnce(lead, 'tt-glint')
      )
        sweeps++;
    }
  }
  seen = reel?.n ?? 0;
  if (!quiet) placeThird(seen);
  requestAnimationFrame(tick);
}

/** His point on the gym, in px, for the camera as it was last drawn: where the punch grows from, with his top, his
 *  feet and his half width ({ hero, frame }). Null when he is behind the camera. */
export function heroOnGym() {
  const p = arena.people?.[2]?.position,
    w = host.clientWidth,
    h = host.clientHeight;
  if (!p || !arena.camera || w < 1 || h < 1) return null;
  const at = up => {
    point.set(p.x, p.y + up, p.z).project(arena.camera);
    return point.z < 1 ? { x: ((point.x + 1) / 2) * w, y: ((1 - point.y) / 2) * h } : null;
  };
  const chest = at(BODY.chest),
    head = at(BODY.head),
    feet = at(0);
  if (!chest || !head || !feet) return null;
  return {
    hero: { ...chest, top: head.y, bottom: feet.y, half: Math.abs(feet.y - head.y) * BODY.half },
    frame: { w, h },
  };
}
// The light punch on a cut: the gym grows round him and eases back. Any input ends it; a new cut replaces it.
function punchIn() {
  endPunch();
  const on = heroOnGym(),
    scale = on ? punchScale(on) : 1;
  if (!(scale > 1.005) || !host.animate) return;
  const total = PUNCH.in + PUNCH.out,
    anim = host.animate(
      [
        { transform: zoomAt(on.hero, 1) },
        { transform: zoomAt(on.hero, scale), offset: PUNCH.in / total },
        { transform: zoomAt(on.hero, 1) },
      ],
      { duration: total, easing: EASE },
    ),
    mine = { anim, release: endOnInput(() => endPunch()) };
  punch = mine;
  anim.finished.then(
    () => punch === mine && endPunch(),
    () => {},
  );
}
function endPunch() {
  const p = punch;
  if (!p) return;
  punch = null;
  p.release();
  p.anim.cancel();
}

// The lower third: the move's name (and whose move it is) on a plate, or nothing. `fresh` plays its arrival.
function showThird(move, fresh = false) {
  const el = $('.tt-third'),
    key = moveKey(move);
  shown = key ? move : null;
  if (!el) return;
  el.hidden = !key;
  if (!key) return;
  const who = arena.people?.[2]?.userData?.person;
  el.querySelector('.tt-third-who').textContent = who?.name
    ? `${who.number != null ? `#${who.number} ` : ''}${who.name}`
    : '';
  el.querySelector('.tt-third-move').textContent = tu(key);
  if (fresh) playOnce(el, 'tt-third-in');
}

// Where the lower third stands (its data-spot, laid out in css/title*.css): in its broadcast corner ('end'), else, on a
// wide screen, in the window's top right corner ('side'), else nowhere ('off', hidden) until the next cut. Each cut,
// each time the plate shows and each time the gym plays again after being held still, it starts again from the corner
// (a redraw of the title within the shot keeps its spot); within a shot it only steps away from him, never back,
// so it does not hop about as he moves. Measured after the gym has drawn this frame, so it is his place as shown.
const SPOTS = { full: ['end', 'side'], compact: ['end'] };
const COLUMN = ['.tt-brand', '.tt-title', '.tt-row-lead', '.tt-row-alt', '.tt-row-quiet', '.tt-sheet'];
function placeThird(cut) {
  const el = $('.tt-third'),
    r = root();
  if (!el || !r || el.hidden) return void (placedCut = -1);
  const fresh = cut !== placedCut;
  if (!fresh && !el.dataset.spot && placedSpot) el.dataset.spot = placedSpot; // redrawn within the shot: stays put
  const now = el.dataset.spot,
    spots = SPOTS[document.documentElement.dataset.mode] ?? SPOTS.compact,
    shown = b => !!b?.checkVisibility({ visibilityProperty: true }),
    on = heroOnGym(),
    clear = [
      on && heroBox(on.hero),
      ...COLUMN.map(sel => r.querySelector(sel))
        .filter(shown)
        .map(b => b.getBoundingClientRect()),
    ].filter(Boolean),
    measure = spot => {
      if (el.dataset.spot !== spot) el.dataset.spot = spot;
      return el.getClientRects().length ? el.getBoundingClientRect() : null;
    };
  placedCut = cut;
  const stays = !fresh && (now === 'off' || (!!now && !!thirdSpot([now], measure, clear)));
  if (!stays)
    el.dataset.spot = thirdSpot(spots.slice(fresh ? 0 : spots.indexOf(now) + 1), measure, clear) ?? 'off';
  placedSpot = el.dataset.spot;
}

// Where the menu leaves him room, told to the gym: after each draw and whenever the window changes. The menu here is
// its lead tile and secondary plates (on a laptop the tools are a bar across the foot, under him, and take no room
// beside him). Their box counts while the start form's sheet stands in their place too (they are hidden then, not
// gone), together with the sheet's: on a laptop the sheet is narrower than the plates, so he stays where they framed
// him; on a phone the sheet is taller, and he moves up into the band it leaves.
function frameHero() {
  const r = root(),
    box = el => (el?.getClientRects().length ? el.getBoundingClientRect() : null), // laid out, shown or not
    boxes = ['.tt-row-lead', '.tt-row-alt', '.tt-sheet']
      .map(sel => box(r?.querySelector(sel)))
      .filter(Boolean);
  if (!r || !boxes.length) return;
  const menu = {
    left: Math.min(...boxes.map(b => b.left)),
    top: Math.min(...boxes.map(b => b.top)),
    right: Math.max(...boxes.map(b => b.right)),
    bottom: Math.max(...boxes.map(b => b.bottom)),
  };
  arena.setTitleFrame?.(
    heroFrameFor({ w: innerWidth, h: innerHeight, menu, title: box(r.querySelector('.tt-title')) }),
  );
}
addEventListener('resize', frameHero, { passive: true });
