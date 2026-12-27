// The drawings: 45 inline SVGs that loop (sections, pages, prep sessions, move badges and game plans), ported from the
// approved art sheets in docs/superpowers/specs/2026-11-27-game-screens/art/. drawing() gives one as markup, decoration
// only; drawingCss() is every group's loops plus the still frame, added to the page once by installDrawings(); and
// syncDrawings() keeps each loop's phase across a redraw. Nothing here touches the DOM until it is called.
import { PREP } from '../../prepPlan.js';
import { BASIC_MOVES, SKILL_TREE } from '../../skills.js';
import { sections, pages, quiet as scenesQuiet, css as scenesCss } from './scenes.js';
import { sessions, stillPoses, quiet as sessionsQuiet, css as sessionsCss } from './sessions.js';
import { moves, quiet as movesQuiet, css as movesCss } from './moves.js';
import { plans, quiet as plansQuiet, css as plansCss } from './plans.js';

const GROUPS = { sections, pages, sessions, moves, plans };

// Every drawing by group, keyed like the game: the prep sessions as Prep lists them, the moves as the skill tree names
// them.
export const DRAWING_KEYS = {
  sections: ['week', 'team', 'season', 'shop'],
  pages: [
    'overview',
    'prep',
    'gameday',
    'roster',
    'locker',
    'journal',
    'bracket',
    'standings',
    'data',
    'tryouts',
    'staff',
    'skills',
    'gear',
    'jerseys',
  ],
  sessions: [...PREP],
  moves: [
    ...BASIC_MOVES,
    ...Object.values(SKILL_TREE)
      .flat()
      .map(n => n.key),
  ],
  plans: ['balanced', 'zone', 'pressure', 'perimeter', 'steady', 'fast'],
};

// Every id in a copy gets that copy's own suffix, and so does every url(#…) and href="#…" pointing at one: two copies of
// one drawing (a node's badge and the same badge on its sheet) would otherwise share ids, and every url(#…) would paint
// from the first copy, or from nothing once that copy is hidden.
let copies = 0;
const ownIds = (svg, copy) => svg.replace(/(\sid="|url\(#|href="#)([\w-]+)/g, `$1$2-${copy}`);

// One drawing as markup: an absolutely placed span (it fills the nearest positioned box) around the SVG, hidden from
// screen readers. `cls` adds classes to the span. An unknown group or key gives ''.
export function drawing(group, key, { cls = '' } = {}) {
  if (!Object.hasOwn(GROUPS, group) || !Object.hasOwn(GROUPS[group], key)) return '';
  return framed(group, GROUPS[group][key], { cls });
}
// A drawing's SVG in its span, with ids of its own copy: drawing()'s, and another sport's own scenes built in the same
// frame (views/sportArt.js), which then sit, move and keep still on a panel as the shared ones do.
export function framed(group, svg, { cls = '' } = {}) {
  copies += 1;
  const classes = cls ? `ka-art ka-art-${group} ${cls}` : `ka-art ka-art-${group}`;
  return `<span class="${classes}" aria-hidden="true">${ownIds(svg, copies)}</span>`;
}

// The still frame: reduced motion (the system's or the game's) and Low graphics stop every loop, the root included, and
// hold each session on its key pose (the move badges and game plans hold theirs through opacity="0" on the pieces
// that only show mid-move). The art keeps its own colours, so high contrast and forced colours hide it (a11y.css).
const STOP = '{animation:none!important}';
const STILL = [
  `@media (prefers-reduced-motion: reduce){.ka,.ka *${STOP}${stillPoses('.ka')}}`,
  `.a11y-reduced-motion .ka,.a11y-reduced-motion .ka *,.gfx-low .ka,.gfx-low .ka *${STOP}`,
  stillPoses('.a11y-reduced-motion .ka') + stillPoses('.gfx-low .ka'),
].join('\n');
const BOX = '.ka-art{position:absolute;inset:0;content-visibility:auto}.ka-art>svg{width:100%;height:100%}';

// Fewer flashes and Simplified interface (the design's Motion settings), from what each group lists next to its CSS:
// Fewer flashes removes the bursts, flashes and glints (FLASHES) and holds every twinkle, pulse, flicker and blink
// steady (TWINKLES); Simplified interface hides the sheens and particles (EXTRAS).
const QUIET = [scenesQuiet, sessionsQuiet, movesQuiet, plansQuiet];
export const FLASHES = QUIET.flatMap(q => q.flashes);
export const TWINKLES = QUIET.flatMap(q => q.twinkles);
export const EXTRAS = QUIET.flatMap(q => q.extras);
const under = (setting, parts, declaration) =>
  `${parts.map(p => `${setting} ${p}`).join(',')}{${declaration}}`;
const CALM = [
  under('.a11y-no-flash', FLASHES, 'display:none'),
  under('.a11y-no-flash', TWINKLES, 'animation:none!important'),
  under('.a11y-simple', EXTRAS, 'display:none'),
].join('\n');

export const drawingCss = () => [scenesCss, sessionsCss, movesCss, plansCss, STILL, CALM, BOX].join('\n');

// Adds the drawings' stylesheet to the page, once.
export function installDrawings(doc = document) {
  if (doc.getElementById('ka-css')) return;
  const style = doc.createElement('style');
  style.id = 'ka-css';
  style.textContent = drawingCss();
  doc.head.append(style);
}

// render() rebuilds the page, and a rebuilt drawing would start every loop again from its first frame. Pinning each
// infinite animation under `root` to the document's timeline (start time 0) keeps it at the phase it had, as if the
// drawing had never been redrawn. Asking the root alone is not enough: a new drawing's box (content-visibility: auto)
// skips its contents until the browser's next frame has placed it on screen, and skipped contents have no style, so no
// animations yet; root.getAnimations({ subtree: true }) finds none of the drawings' loops, even after a layout. Asking
// each drawing's svg makes the browser style that drawing at once (off screen too), so its loops exist and are pinned
// before they are first painted. Where the browser has no getAnimations, nothing happens.
export function syncDrawings(root) {
  if (typeof root?.getAnimations !== 'function') return;
  const loops = [root, ...root.querySelectorAll('.ka-art > svg')].flatMap(el =>
    el.getAnimations({ subtree: true }),
  );
  for (const a of loops)
    if (a.effect?.getTiming().iterations === Infinity && !isTickerRoll(a)) a.startTime = 0;
}
// The bar's headline ticker rolls without end too, but it is no drawing: ticker.js keeps its place across a redraw and
// its pause, both of which a pinned start time would undo.
const isTickerRoll = a => !!a.effect?.target?.closest?.('.gtick');
