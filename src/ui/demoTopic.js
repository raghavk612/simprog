// The judge demo's topic chapter (demo.js draws its guide; the plan is demoPlan.js TOPIC).
//
// On Tryouts, the chapter's first screen, the topic's eight parts are plates, read from across a table: the part in
// large type, the screen it opens under it, and a mark on the two the talk opens (the three-point drill and the coach's
// inbox); Tryouts' own plate says it is this screen. The others open their screens too, and from any of them the guide's
// "Back to the topic" lands on Tryouts again (demo.js demoTopicBack).
//
// The Practices plate opens the three-point drill itself, in the dialog a week's practice runs it in (drills.js
// mountDrill; openDemoDrill here, which the Q&A list's one-on-one uses too), over Tryouts: closing it by its "Back to the topic", the × or Esc, at any moment of a shot, is back on
// the plates. A line over the drill ties it to the topic (winning it unlocks the practice session) and says how to
// shoot with the keys and plain presses of its button, which a trackpad does well. The drill is not part of a week
// here: nothing reads or changes the save, so a make, a miss or a finished drill leave the demo season exactly as it
// was, and a finished drill says what a win does in a real week (demoPlan.js drillVerdict).
//
// The unexpected challenge is a real inbox event (demoPlan.js demoEvent). An answer is the real game's; closed
// unanswered, the event is taken back, so nothing stays pending (demoPlan.js challengeClosed).
import { t, tu } from '../i18n/index.js';
import { mountDrill, drillName } from '../drills.js';
import { state, save } from './store.js';
import { render } from './shell.js';
import { show } from './dialogs.js';
import { modal } from './page.js';
import { showEvent } from './postgame.js';
import { btn, esc, html, kbd, svg, NAV_GLYPHS, TOAST_ICONS } from './markup.js';
import { TOPIC, plateState, challengeOpened, challengeClosed, drillVerdict } from './demoPlan.js';

// ---- The plates ----
const ICONS = {
  recruit:
    '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20c.7-4 3.3-6 6.5-6s5.8 2 6.5 6"/><path d="M19 5v6M16 8h6"/>',
  develop: '<path d="M4 19l5-6 4 3 7-9"/><path d="M15 7h5v5"/>',
  practice: TOAST_ICONS.ball,
  resources: NAV_GLYPHS.coin,
  morale: '<path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/>',
  challenge: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3.5 7.5l8.5 6 8.5-6"/>',
  decisions:
    '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M7.5 9l3 3M10.5 9l-3 3"/><circle cx="15.5" cy="14.5" r="1.8"/>',
  title:
    '<path d="M8 4h8v5a4 4 0 01-8 0z"/><path d="M8 6H5c0 2.5 1.2 4 3.2 4.3M16 6h3c0 2.5-1.2 4-3.2 4.3M12 13v4M8.5 20h7M10 17h4"/>',
};
// What a plate opens, in the game's own name for it.
const opens = p =>
  p.action === 'drill'
    ? drillName('shooting')
    : p.action === 'inbox'
      ? t('inbox.kicker')
      : t(`nav.${p.view}`);
const CHIP = { press: 'demo.plateOpen', here: 'demo.plateHere' };
function plateHtml(p) {
  const kind = plateState(p),
    chip = CHIP[kind] ? `<span class="dp-chip">${esc(t(CHIP[kind]))}</span>` : '';
  return html`
    <button class="demo-plate" id="demo-plate-${p.id}" data-action="demo-topic" data-id="${p.id}" data-plate="${kind}" ${kind === 'here' ? 'aria-current="page"' : ''}>
      <span class="dp-icon">${svg(ICONS[p.id])}</span>
      <span class="dp-text"><b class="dp-head">${esc(t(`demo.plate.${p.id}`))}</b><small class="dp-where">${esc(opens(p))}</small></span>
      ${chip}
    </button>`;
}
/** The topic's eight plates, for the guide on Tryouts. */
export const platesHtml = () =>
  html`<nav class="demo-plates" aria-label="${esc(t('demo.plates'))}">${TOPIC.map(plateHtml).join('')}</nav>`;
/** The way back to Tryouts and its plates, for the guide on any other screen of the chapter. */
export const topicBackHtml = () =>
  `<div class="demo-actions">${btn(esc(t('demo.topicBack')), 'demo-topic-back', 'demo-way')}</div>`;

// ---- A drill mounted by the demo, over the page ----
// The dialog a week's practice runs a drill in, with one line over it and one press back (`back`: its words and its
// action). It is no part of a week: nothing reads or changes the save, so it opens on a finished season too. The
// topic's three-point drill and the Q&A list's one-on-one (demoQa.js) are both this.
let drill = null, // the open drill's teardown, until its dialog closes or it is finished
  wayBack = null; // the open drill's way back
function endDrill() {
  const stop = drill;
  drill = null;
  stop?.();
}
const backButton = cls =>
  btn(`${esc(wayBack.label)} ${kbd('Esc')}`, wayBack.action, `${cls} demo-drill-back`);
// A finished drill: what it would have earned in a real week. Nothing was trained.
function drillDone(result) {
  endDrill();
  const root = modal.querySelector('.demo-drill #drill-root');
  if (!root) return;
  const v = drillVerdict(result);
  root.innerHTML = html`
    <div class="drill-result ${v.tone}" role="status">
      <b id="drill-title">${esc(tu(v.badge))}</b>
      <p>${esc(t(v.words, v.params))}</p>
      ${backButton('primary')}
    </div>`;
  // one way back on screen, and no more shots to say how to take
  for (const el of modal.querySelectorAll('.demo-drill-top .demo-drill-back, .demo-drill-how')) el.remove();
  root.querySelector('.demo-drill-back')?.focus();
}
/** Opens the drill `key` over the page: `eyebrow` and `line` tie it to what the talk is on, `how` is a quieter line
 *  after it, `back` ({ label, action }) the one press that leaves it. */
export function openDemoDrill({ key, eyebrow, line, how = '', back }) {
  if (modal.open) return;
  endDrill(); // one closed by Esc a moment ago, whose dialog has not said so yet
  wayBack = back;
  show(html`
    <div class="drill-shell demo-drill">
      <div class="drill-session demo-drill-top">
        <div class="demo-drill-line">
          <span class="eyebrow">${esc(eyebrow)}</span>
          <p>
            <b>${esc(line)}</b>
            ${how ? `<span class="demo-drill-how"> ${esc(how)}</span>` : ''}
          </p>
        </div>
        ${backButton('secondary small')}
      </div>
      <div id="drill-root"></div>
    </div>`);
  modal.setAttribute('aria-labelledby', 'drill-title');
  drill = mountDrill(modal.querySelector('#drill-root'), key, drillDone);
}
// The three-point drill, over Tryouts.
export const openTopicDrill = () =>
  openDemoDrill({
    key: 'shooting',
    eyebrow: t('demo.plate.practice'),
    line: t('demo.drill.line'),
    how: t('demo.drill.how', { shoot: t('drill.shoot') }),
    back: { label: t('demo.topicBack'), action: 'demo-topic-back' },
  });

// ---- The unexpected challenge, in the coach's inbox ----
let challenge = null; // what the inbox held before the demo's event went in (demoPlan.js challengeOpened)
export function openTopicChallenge() {
  if (modal.open) return;
  challenge = challengeOpened(state);
  if (!showEvent()) challenge = null; // nothing to show: the inbox cleared it itself
}

/** Closes whatever the demo has open in the dialog, at once (the dialog's own close event comes a moment later). */
export function closeDemoDialog() {
  endDrill();
  if (modal.open) modal.close();
}
// Every way the dialog closes comes here (the ×, Esc, the dialog's own buttons): the drill is torn down wherever its
// shot was, and an unanswered challenge of the demo's is taken back. The dialog says it closed a moment after it
// did: when a drill has been opened again by then, that one is left alone (the one that closed is already down).
modal.addEventListener('close', () => {
  if (!modal.open) endDrill();
  const held = challenge;
  challenge = null;
  if (held && state && challengeClosed(state, held)) {
    save();
    render();
  }
});
