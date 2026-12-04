// Dev only: the component sheet at /?sheet, every shared piece of the game screens on one page, to check by eye and for
// the browser scenarios (scripts/e2e): the 44 drawings by group, four panels (one with the Next step badge and the way
// forward) and a slab, player cards in three sizes and three tiers, a hold button, two copies of the Spin badge, and
// buttons that play the shake, pop and burst, and the pickers (a segmented row with its lines, a disabled one, and a
// dropdown of the roster). main.js loads it only in a dev build whose address has ?sheet, in place
// of the title screen, so it is never a route and never in a production build; a hold that completes there is recorded
// in window.__held (main.js) instead of run. The sheet's own words are for developers and stay in English.
import * as E from '../engine.js';
import { t } from '../i18n/index.js';
import { DRAWING_KEYS, drawing, syncDrawings } from './drawings/index.js';
import { panelHtml, slabHtml } from './views/panel.js';
import { cardTier, playerCardHtml } from './views/playerCard.js';
import { segmentedHtml, dropdownHtml } from './views/picker.js';
import { avatar } from './avatar.js';
import { html, svg, TAB_ICONS } from './markup.js';
import { app, host } from './page.js';
import { data, setSaveKey, setState, setView, state } from './store.js';
import { playOnce } from './uiMotion.js';

const SAVE_KEY = 'kangs-sheet'; // anything the sheet's cards or panels lead to saves here, never over the real season
const SEED = 7; // the season whose roster has all three tiers: Balser 81, Torgenrud 78, Martin 65
const PANELS = [
  ['week', 'practice', 'Prep for Bothell · 1/3 days planned'],
  ['team', 'roster', '12/15 players · 5 starters'],
  ['season', 'season', '0–0 · Game 1 of 17 · a longer line, to see it end in an ellipsis'],
  ['shop', 'recruit', '1,000 tokens'],
];
const box = (group, key) =>
  `<figure class="sh-art sh-${group}"><span class="sh-box">${drawing(group, key)}</span><figcaption>${key}</figcaption></figure>`;
const section = (title, body) => `<section class="sh-sec"><h2>${title}</h2>${body}</section>`;

// The sheet's own layout (dev only, so it lives here rather than in a stylesheet the game ships).
const STYLE = `<style>
.sheet{min-height:100vh;padding:24px max(16px,env(safe-area-inset-right)) 80px max(16px,env(safe-area-inset-left));background:var(--page);color:var(--ink);font-family:var(--body)}
.sheet h1{margin:0 0 4px;font:italic 800 calc(34px * var(--ts,1) * var(--ls,1))/1 var(--display);text-transform:uppercase}
.sheet>p{margin:0 0 8px;color:var(--ink-2)}
.sh-sec{margin-top:28px}
.sh-sec h2{margin:0 0 12px;font:800 calc(18px * var(--ts,1) * var(--ls,1))/1.1 var(--display);letter-spacing:.06em;text-transform:uppercase;color:var(--ink-2)}
.sh-sub{margin:16px 0 8px;font:700 calc(14px * var(--ts,1) * var(--ls,1))/1 var(--display);letter-spacing:.08em;text-transform:uppercase;color:var(--ink-3)}
.sh-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:10px}
.sh-art{margin:0}
.sh-box{position:relative;display:block;aspect-ratio:1;overflow:hidden;background:var(--art-plate)}
.sh-art figcaption{margin-top:4px;color:var(--ink-2);font-size:calc(12px * var(--ts,1) * var(--ls,1))}
.sh-strip{display:flex;height:440px}
.sh-strip>.gp-panel{flex:1 1 0;min-width:0}
.sh-strip>.gp-panel+.gp-panel{margin-left:calc(-440px * var(--slant))}
:root[data-mode=compact] .sh-strip{height:340px;margin:0 -16px;padding:0 16px;overflow-x:auto;scroll-snap-type:x mandatory}
:root[data-mode=compact] .sh-strip>.gp-panel{flex:0 0 250px;scroll-snap-align:start}
:root[data-mode=compact] .sh-strip>.gp-panel+.gp-panel{margin-left:calc(-340px * var(--slant))}
.sh-rows{display:grid;grid-template-columns:minmax(0,390px);grid-auto-rows:159px;gap:9px;margin-top:16px}
.sh-cards{display:flex;flex-wrap:wrap;align-items:flex-end;gap:28px 22px;padding-top:18px}
.sh-cards+.sh-cards{margin-top:18px}
.sh-pair{display:flex;gap:12px}.sh-pair .sh-art{width:132px}
.sh-tools{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
.sh-tools button{min-height:44px;padding:0 18px;border:2px solid var(--line-2);border-radius:4px;background:var(--panel-2);color:var(--ink);font:700 calc(15px * var(--ts,1) * var(--ls,1))/1 var(--display);letter-spacing:.06em;text-transform:uppercase}
.sh-hold{position:relative;overflow:hidden}
.sh-hold::after{content:'';position:absolute;inset:0;background:var(--accent-ink);opacity:.35;transform:scaleX(var(--hold,0));transform-origin:left;pointer-events:none}
.sh-pickers{display:grid;gap:18px;max-width:640px}
.sh-target{position:relative;display:grid;place-items:center;width:88px;height:88px;background:var(--panel-3);color:var(--ink-2);font-size:calc(12px * var(--ts,1) * var(--ls,1))}
</style>`;

// A season to draw the cards from: the standard level's roster on a fixed seed, with a captain, one player picked for
// a swap and one hurt, so every state shows.
function sheetSeason() {
  const s = E.createGame(data, 'Sheet', 'standard', SEED);
  E.autoLineup(s);
  s.captain = s.players.find(p => p.starter)?.id ?? null;
  return s;
}

// The cards: per size, a player of each tier (gold, silver, grey). The captain has the C; the lowest silver, a bench
// player, is picked for a swap (so his stats and profile button show) and every starter's name says it swaps with him;
// the big grey card is a copy of its player, hurt. Every card opens the real profile.
function cardRows(s) {
  const ctx = { state: s, avatar },
    byTier = tier =>
      s.players
        .filter(p => cardTier(E.ratings(p).ovr) === tier)
        .sort((a, b) => E.ratings(b).ovr - E.ratings(a).ovr),
    [gold, silver, base] = ['gold', 'silver', 'base'].map(byTier),
    picked = silver.at(-1),
    hurt = { ...base[0], injury: 2 },
    row = (size, players, extra = {}) =>
      `<div class="sh-cards">${players
        .map(p =>
          playerCardHtml(p, ctx, {
            size,
            role: p.starter ? 'starter' : 'bench',
            picked: p === picked,
            pending: p.starter ? picked.name : '',
            ...extra,
          }),
        )
        .join('')}</div>`;
  return (
    row('big', [gold[0], picked, hurt]) +
    row('small', [gold[1] ?? gold[0], silver[0], base[1] ?? base[0]]) +
    row('mini', [gold[0], silver[1] ?? silver[0], base[0]], { stats: false })
  );
}

// The pickers: a row of plates whose choice shows its line, the same row disabled, and a dropdown of the roster with
// the portraits and the captain's tag. Their choices change nothing but themselves.
const SHEET_FACE_PX = 30;
function pickers(s) {
  const options = ['balanced', 'zone', 'pressure', 'perimeter'].map(key => ({
    value: key,
    label: t(`tactic.${key}`),
    desc: t(`gameplan.line.${key}`),
  }));
  return html`
    <div class="sh-pickers">
      ${segmentedHtml({ id: 'sheet-seg', label: 'Segmented', value: 'zone', options })}
      ${segmentedHtml({ id: 'sheet-seg-off', label: 'Disabled', value: 'steady', disabled: true, options: ['steady', 'fast'].map(key => ({ value: key, label: t(`pace.${key}`) })) })}
      <div class="pk-field">
        <label class="pk-cap" for="sheet-drop" id="sheet-drop-label">Dropdown</label>
        ${dropdownHtml({
          id: 'sheet-drop',
          labelledby: 'sheet-drop-label',
          value: s.players[0].id,
          options: s.players.map(p => ({
            value: p.id,
            label: p.name,
            num: p.number,
            lead: avatar(p, SHEET_FACE_PX),
            note: p.id === s.captain ? t('captain.c') : '',
            noteLabel: t('captain.badge'),
          })),
        })}
      </div>
    </div>`;
}

export function sheet() {
  const s = state;
  return html`
    <div class="sheet">
      ${STYLE}
      <h1>Component sheet</h1>
      <p>Dev only (src/ui/sheet.js). Reduced motion, Low graphics and the colour settings apply as in the game.</p>
      ${section(
        'Drawings: 44 by group',
        Object.entries(DRAWING_KEYS)
          .map(
            ([g, keys]) =>
              `<h3 class="sh-sub">${g}</h3><div class="sh-grid">${keys.map(k => box(g, k)).join('')}</div>`,
          )
          .join(''),
      )}
      ${section(
        'Panels: tall and wide',
        ['sh-strip', 'sh-rows']
          .map(
            cls =>
              `<div class="${cls}">${PANELS.map(([g, view, line], i) =>
                panelHtml({
                  group: g,
                  art: ['sections', g],
                  title: t(`nav.groups.${g}`),
                  line,
                  icon: svg(TAB_ICONS[g]),
                  view,
                  ...(i === 0 ? { badge: 'Next step', way: 'Prep for Bothell' } : {}),
                }),
              ).join('')}</div>`,
          )
          .join(''),
      )}
      ${section('Slab', slabHtml({ body: '<b>VS</b> Game 1 of 17 · Conference · Tue, Dec 1 · 5:40 PM · Bothell HS' }))}
      ${section('Player cards: big, small, mini; gold, silver, grey', cardRows(s))}
      ${section(
        'Hold, and feedback that plays once',
        html`
          <div class="sh-tools">
            <button class="sh-hold" data-hold="sheet-hold" data-hold-ask="Run the sheet’s hold?">Hold to confirm</button>
            <span>held: <output id="sheet-held">0</output></span>
            <button data-sheet-play="shake">Shake</button><button data-sheet-play="pop">Pop</button><button data-sheet-play="burst">Burst</button>
            <span class="sh-target" id="sheet-target">target</span>
          </div>`,
      )}
      ${section('Pickers: a segmented row, a disabled one, a dropdown', pickers(s))}
      ${section('Spin, twice: each copy paints its own gradients', `<div class="sh-pair">${box('moves', 'spin')}${box('moves', 'spin')}</div>`)}
    </div>`;
}

// Draws the sheet into #app with its own season (saved, if anything saves, under its own key) and no gym behind it. The
// route stays the title screen's ('landing'), which the sheet stands in for, so the assistant coach's lessons wait.
let playBound = false;
export function showSheet() {
  setSaveKey(SAVE_KEY);
  setState(sheetSeason());
  setView('landing');
  host.hidden = true;
  app.innerHTML = sheet();
  syncDrawings(app);
  if (playBound) return;
  playBound = true;
  app.addEventListener('click', e => {
    const b = e.target.closest?.('[data-sheet-play]');
    if (b) playOnce(document.getElementById('sheet-target'), b.dataset.sheetPlay);
  });
}
