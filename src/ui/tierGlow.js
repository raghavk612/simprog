// A Legend card's glow (card.css .pc-aura; the R85 pattern). The frames of the other tiers are still, and so is a
// Legend's at rest. As a Legend's card appears on a page (the Roster, the Locker room, Game day) a halo in its frame's
// colour fades in and out behind it, once; a card that leaves the page and comes back glows again, at most GLOW_PLAYS
// times in one visit (src/tiers.js glowStep decides which cards and counts). The glow is a class for playOnce
// (`pc-tier-glint`), so any input ends it, reduced motion never plays it and Fewer flashes leaves it out as a glint;
// high contrast and forced colours show the frame alone. Nothing loops. A Legend tryout's card (views/tryouts.js) has
// the frame but no glow: it is not on the team yet, and scouting has its own reveal.
import { glowStep } from '../tiers.js';
import { app } from './page.js';
import { plainEdges, playOnce } from './uiMotion.js';

// What glows: a Legend's player card, and a Legend's locker (src/locker.js), whose id is on the card inside it.
const LEGENDS = '.pc-legend:not(.ty-card), .lr-locker[data-tier="legend"]';
const idOf = card => card.dataset.id ?? card.querySelector('[data-id]')?.dataset.id;

let seen = null; // glowStep's memo: the page last drawn, its Legend cards, and how often each has glowed this visit

// shell.js render() calls this after every draw, with the page drawn.
export function tierGlow(page) {
  const cards = [...app.querySelectorAll(LEGENDS)],
    step = glowStep(seen, page, cards.map(idOf));
  seen = step.memo;
  if (!step.ids.length || plainEdges()) return;
  cards
    .filter(card => step.ids.includes(idOf(card)))
    .forEach((card, i) => {
      card.style.setProperty('--pc-aura-i', i); // a moment apart, as the starters' shine is
      playOnce(card, 'pc-tier-glint');
    });
}
