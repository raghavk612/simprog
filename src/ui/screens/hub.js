// Home (the route `hub`): the four section panels (views/hub.js draws them) over the gym. The panels cover the gym, so it
// is hidden and draws nothing here; it shows and runs only while they arrive, once, after the title screen's fly-in. The arrow keys
// move between the panels here and on the section hubs, the way the window stands them.
import { state } from '../store.js';
import { html, logoPair, sectionIcons, NAV_GLYPHS } from '../markup.js';
import { glyphImage } from '../art.js';
import { DEFAULT_SPORT } from '../../sports/index.js';
import { pageSport } from '../../sports/saves.js';
import { app, modal, host } from '../page.js';
import { stage } from '../shell.js';
import { playOnce } from '../uiMotion.js';
import { lessonHoldsKeys } from '../tutorial.js';
import { homeHtml } from '../views/hub.js';
import { plannedDays } from './prep.js';

const ARRIVE = 'hm-arrive'; // css/shell-hubs.css: the panels, then Home's plate, come in over the court
const PANEL_ROW = '.hm-panels, .sh-pages';
// The arrow keys that go on and back along the panels, by how the window stands them (layoutMode.js data-facing).
const STEP_KEYS = {
  sideways: { ArrowRight: 1, ArrowLeft: -1 },
  upright: { ArrowDown: 1, ArrowUp: -1 },
};

export function hub() {
  return html`
    <div class="hm-view">
      <div class="hm-stage" aria-hidden="true">${stage('hub-arena', { controls: false })}</div>
      ${homeHtml(state, {
        planned: plannedDays(),
        icons: sectionIcons(),
        brand: `${logoPair('hm-logo')}<b>KANGS</b>`,
        coin: glyphImage('coin', NAV_GLYPHS.coin, 'hm-coin', pageSport() !== DEFAULT_SPORT),
      })}
    </div>`;
}
// After the title screen's fly-in (Continue, or a new season): Home arrives over the court, once. Any input ends it, and
// reduced motion shows Home in place at once (uiMotion.js playOnce).
// The gym shows for the arrival and hides at its end, unless the page has been drawn again since (render() decides then).
export function arriveHome() {
  const home = app.querySelector('.hm-view'),
    cover = () => {
      if (home?.isConnected) host.hidden = true;
    };
  if (playOnce(home, ARRIVE, { onEnd: cover })) host.hidden = false;
}
// The arrow keys on Home and the hubs: left and right where the panels stand side by side, up and down where they are
// stacked. From anywhere else on the page the first press takes the first panel (or the last, going back); at either
// end the key is left alone, so an upright page still scrolls. Tab walks the panels as before.
export function onPanelKey(e) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.isComposing) return;
  if (modal.open || lessonHoldsKeys()) return;
  const facing = document.documentElement.dataset.facing === 'upright' ? 'upright' : 'sideways',
    step = STEP_KEYS[facing][e.key],
    row = step && app.querySelector(PANEL_ROW);
  if (!row || e.target?.closest?.('input, select, textarea, [contenteditable]')) return;
  const panels = [...row.querySelectorAll('.gp-panel')],
    at = panels.indexOf(document.activeElement),
    next = at < 0 ? panels.at(step > 0 ? 0 : -1) : panels[at + step];
  if (!next) return;
  e.preventDefault();
  next.focus();
}
