// The Jerseys page and the Locker room: kits (with the special jerseys earned in the season), the name and number on
// the 3D jerseys, the captain's corner, and for the Locker room the team's mood as a broadcast strip and one locker per
// player. Everything here builds HTML from the save; src/ui owns the events, the 3D showcase and the confirmation dialog.
import { otherSport } from './sports/screens.js';
import { cardPositionName, positionName } from './ui/views/sportProfile.js';
import { t, tu, formatNumber } from './i18n/index.js';
import * as E from './engine.js';
import { tv } from './narrative.js';
import { ALL_KITS, CORE_KITS } from './kits.js';
import { lastName } from './ui/views/playerCard.js';
import { boardLabel, boardNames } from './ui/views/boardName.js';
import { tierOf, weekTrend } from './tiers.js';
import { tierChipHtml, tierName, trendMark, trendWords } from './ui/views/tier.js';
import { dropdownHtml } from './ui/views/picker.js';

const PICKER_FACE_PX = 30; // the portrait beside a player's name in the "whose jersey" list

const esc = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const svg = (d, cls = '', extra = '') =>
  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" ${extra}>${d}</svg>`;
const LOCK = '<rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  CHECK = '<path d="M5 12.5l4.2 4.2L19 7"/>';

/* ---- pure helpers (also used by the tests) ---- */
export const byNumber = players => [...players].sort((a, b) => a.number - b.number || a.id - b.id);
/* The name shown on the back of a jersey: the last name, unless the player has a custom plate. */
export const plateName = p => String(p.plate || String(p.name).trim().split(/\s+/).at(-1) || p.name);
export const moodFace = m => (m >= 70 ? 'happy' : m >= 50 ? 'neutral' : 'upset');
/* The face drawn on a locker: the player's mood, but level for an injured player, so it never smiles beside "Injured". */
export const lockerFace = p => (p.injury > 0 ? 'neutral' : moodFace(p.morale));
/* Eligibility tag and mark for a locker (`glow`: the status row's tint and edge, never the card's rim, which is its tier's). Red: cannot play (injured, GPA under 2.0, energy under 15). Amber: tired (energy under 40) or unhappy (morale under 50). */
export function lockerStatus(p) {
  const bad = p.injury > 0 || p.gpa < 2 || p.energy < 15,
    tired = p.energy < 40;
  const tag = p.injury > 0 ? 'injured' : p.gpa < 2 ? 'gpa' : tired ? 'tired' : 'ready';
  return {
    tag,
    tone: bad ? 'bad' : tag === 'ready' ? 'good' : 'warn',
    glow: bad ? 'bad' : tired || p.morale < 50 ? 'warn' : '',
  };
}
/* What the mood board warns about, grouped: injured players, GPA under 2.3, low energy, and bench players with no minutes and low morale. */
export function moodFlags(s) {
  const g = { injured: [], gpa: [], energy: [], bench: [] };
  for (const p of byNumber(s.players)) {
    if (p.injury > 0) g.injured.push({ p, v: `${p.injury}` });
    if (p.gpa < 2.3) g.gpa.push({ p, v: p.gpa.toFixed(2) });
    if (p.injury === 0 && p.energy < 40) g.energy.push({ p, v: `${Math.round(p.energy)}` });
    if (!p.starter && !(p.minutes > 0) && p.morale < 60) g.bench.push({ p, v: `${Math.round(p.morale)}` });
  }
  return Object.entries(g)
    .filter(([, l]) => l.length)
    .map(([kind, list]) => ({ kind, list }));
}
export const moodTrend = s => (Array.isArray(s.moraleHistory) ? s.moraleHistory : []).slice(-5);
export const kitName = k => (CORE_KITS.includes(k) ? t(`locker.${k}`) : t(`lk.kit.${k}`));
/* How to unlock a special kit, in words; the Throwback line says how long the current streak is. */
export const kitHow = (s, k) =>
  t(`lk.how.${k}`, { n: E.KIT_STREAK }) +
  (k === 'throwback' ? ` ${t('lk.streak', { n: E.winStreak(s) })}` : '');
/* Who wears the jerseys in the showcase: the player chosen there, otherwise the captain, otherwise the first starter. */
export const jerseyWho = (s, id) =>
  s.players.find(p => p.id === id) ||
  s.players.find(p => p.id === s.captain) ||
  s.players.find(p => p.starter) ||
  s.players[0];

/* ---- pieces ---- */
const FACES = {
  happy: '<path d="M7.6 14c1 2.4 2.6 3.4 4.4 3.4s3.4-1 4.4-3.4"/>',
  neutral: '<path d="M8.2 15.6h7.6"/>',
  upset: '<path d="M7.8 17c1-2 2.4-2.9 4.2-2.9s3.2.9 4.2 2.9"/><path d="M7.2 8.2l2.8 1.2M16.8 8.2L14 9.4"/>',
};
const face = k =>
  `<svg class="lr-face ${k}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle class="fc" cx="12" cy="12" r="10.4"/><circle class="ey" cx="8.9" cy="10.6" r="1.25"/><circle class="ey" cx="15.1" cy="10.6" r="1.25"/>${FACES[k]}</svg>`;

/* The six kits as the Jerseys page shows them: the one worn, one that can be worn (open) or one the season has not
   earned yet (locked), which says what earns it. */
export function kitCards(s) {
  return ALL_KITS.map(k => {
    const locked = !E.kitUnlocked(s, k);
    return {
      key: k,
      name: kitName(k),
      state: locked ? 'locked' : s.kit === k ? 'worn' : 'open',
      how: locked ? kitHow(s, k) : '',
    };
  });
}
// Punctuation a screen reader hears between the parts of a kit's name, which the eye gets from the plate's lines. It
// stands in the word's own line of text with no size (.jk-said), so the name reads "Throwback, Locked. Win…": a mark
// positioned out of the way (.sr-only) is a box of its own, and a name is spaced around every box.
const SAID = mark => `<span class="jk-said">${mark}</span>`;
const KIT_STATE = {
  worn: () => `<span class="jk-tag jk-worn">${svg(CHECK)}<span>${t('lk.worn')}</span></span>`,
  open: () => `<span class="jk-tag jk-wear">${svg(CHECK)}<span>${t('gear.owned')}</span></span>`,
  locked: c =>
    `<span class="jk-lock">${svg(LOCK)}<span>${t('lk.locked')}${SAID('.')}</span></span> <small class="jk-how">${esc(c.how)}</small>`,
};
/* A kit: one button, named by the words on its plate (its name, then "Wearing", "Wear" or "Locked" and what earns it:
   "Throwback, Locked. Win 5 games in a row.").
   The jersey itself is drawn over the window by the page's one WebGL canvas (src/jerseys.js finds the window by
   data-jersey-slot); the flat shirt inside shows only where WebGL is missing. A locked kit stays a button, since
   pressing it opens how close the season is, so it is aria-disabled, never disabled. */
function kitCardHtml(c) {
  const k = esc(c.key),
    locked = c.state === 'locked';
  return `<button type="button" class="jk-card is-${c.state}" data-action="${locked ? 'kit-locked' : 'kit'}" data-kit="${k}" ${locked ? 'aria-disabled="true"' : `aria-pressed="${c.state === 'worn'}"`}>
  <span class="jk-win" data-jersey-slot="${k}" aria-hidden="true"><span class="shirt ${k}">K<br><b>11</b></span></span>
  ${c.state === 'worn' || locked ? `<span class="jk-card-mark" aria-hidden="true">${svg(locked ? LOCK : CHECK)}</span>` : ''}
  <span class="jk-plate"><strong class="jk-name">${esc(c.name)}${SAID(',')}</strong> ${KIT_STATE[c.state](c)}</span></button>`;
}

// Whose name and number the jerseys carry: the arrows step through the roster, and the plate between them opens it as
// a list (ui/views/picker.js: the trigger keeps the select's id and value).
function jerseyPicker(s, id, avatar) {
  const who = jerseyWho(s, id);
  const list = dropdownHtml({
    id: 'jersey-player',
    labelledby: 'jersey-player-label',
    value: who?.id,
    options: byNumber(s.players).map(p => ({
      value: p.id,
      label: p.name,
      num: p.number,
      lead: avatar ? avatar(p, PICKER_FACE_PX) : '',
      note: p.id === s.captain ? t('captain.c') : '',
      noteLabel: t('captain.badge'),
    })),
  });
  const arrow = (step, label, d) =>
    `<button type="button" data-action="jersey-step" data-step="${step}" class="jp-arrow" aria-label="${esc(label)}">${svg(d)}</button>`;
  return `<div class="jersey-picker"><label for="jersey-player" id="jersey-player-label">${t('lk.jerseyPlayer')}</label><div class="jp-row">
  ${arrow(-1, t('rv.prev'), '<path d="M14.5 6l-6 6 6 6"/>')}
  ${list}
  ${arrow(1, t('rv.next'), '<path d="M9.5 6l6 6-6 6"/>')}</div></div>`;
}

/* The kit shop: real destinations down the category rail, the six jerseys in a gallery, and the equipped kit with
   the player-name chooser beneath it. A press still wears an owned kit immediately; special kits are earned by
   their original season milestones, never by a made-up store price. */
function jerseysBody(s, { avatar, jerseyId, art }) {
  const cards = kitCards(s),
    open = cards.filter(c => c.state !== 'locked').length,
    worn = cards.find(c => c.state === 'worn') || cards[0],
    destinations = [
      ['locker', '<path d="M7 4l3-1a3 3 0 004 0l3 1 4 3-3 4-2-1v11H8V10l-2 1-3-4z"/>'],
      ['gear', '<path d="M5 13l2-8 4 1 1 6 4 3 5 1v4H3v-5zM6 12l5 1M6 9l5 1"/>'],
      [
        'lockers',
        '<rect x="4" y="2" width="16" height="20" rx="1"/><path d="M12 2v20M7 6h2M7 9h2M15 6h2M15 9h2M9 14v3M15 14v3"/>',
      ],
    ];
  return `<div class="jk-row">
  <nav class="jk-rail" aria-label="${esc(t('nav.groups.shop'))}">${destinations
    .map(
      ([view, icon]) =>
        `<button type="button" data-view="${view}"${view === 'locker' ? ' aria-current="page"' : ''}>${svg(icon)}<span>${t(`nav.${view}`)}</span></button>`,
    )
    .join('')}</nav>
  <section class="jk-wall" aria-labelledby="jk-wall-h">
   <div class="sf-head"><h2 class="sf-h" id="jk-wall-h">${t('locker.kits')}</h2>
    <p class="sf-meter"><span class="sf-pips" aria-hidden="true">${cards.map(c => `<i${c.state === 'locked' ? '' : ' class="on"'}></i>`).join('')}</span><b>${formatNumber(open)} / ${formatNumber(cards.length)}</b> <span>${t('lk.unlocked')}</span></p>
    </div>
   <div id="jersey-stage" class="jersey-stage jk-grid" role="group" aria-label="${esc(t('lk.showcase'))}" aria-describedby="jersey-tip">${cards.map(kitCardHtml).join('')}</div>
  </section>
  <section class="jk-panel jk-equipped" aria-labelledby="jk-equipped-h"><div class="jk-in">
   <div class="jk-equipped-summary">${art ? `<div class="jk-equipped-art" aria-hidden="true">${art}</div>` : ''}<div class="jk-equipped-copy"><span class="jk-kicker">${svg(CHECK)}${t('gear.equipped')}</span><h2 id="jk-equipped-h">${esc(worn.name)}</h2>
   <span class="jk-equipped-state">${t('lk.worn')}</span></div></div>
   ${jerseyPicker(s, jerseyId, avatar)}
   <p class="jk-hint" id="jersey-tip">${t('lk.pickHint')} <span class="jk-keys">${t('lk.pickKeys')}</span></p>
   <p class="jk-note">${t('locker.note')}</p>
  </div></section></div>`;
}

function captainCard(s, { avatar, pick }) {
  const cur = s.players.find(p => p.id === s.captain),
    sel = s.players.find(p => p.id === pick && p.id !== s.captain);
  const cost = !sel
    ? ''
    : cur
      ? t('lk.costChange', {
          old: esc(plateName(cur)),
          name: esc(plateName(sel)),
          morale: E.CAPTAIN_COST.morale,
          chem: E.CAPTAIN_COST.chem,
        })
      : t('lk.costFirst');
  return `<section class="card lk-captain"><div class="cc-col cc-who"><span class="eyebrow">${tu('lk.captainKicker')}</span><h2>${t('lk.captainTitle')}</h2>
  <div class="cc-now">${cur ? `${avatar(cur, 56)}<div><small>${t('lk.currentCaptain')}</small><strong>${esc(cur.name)} <abbr class="cap-badge" title="${esc(t('captain.badge'))}">${t('captain.c')}</abbr></strong></div>` : `<span class="cc-empty" aria-hidden="true">${t('captain.c')}</span><div><strong>${t('lk.captainNone')}</strong></div>`}</div>
  <p class="cc-effect">${t('captain.note')}</p></div>
  <div class="cc-col"><div class="cc-chips" role="group" aria-label="${esc(t('lk.captainPick'))}">${byNumber(
    s.players,
  )
    .map(
      p =>
        `<button type="button" data-action="lk-pick" data-id="${p.id}" class="lk-chip ${p.id === s.captain ? 'current' : ''} ${p.id === sel?.id ? 'picked' : ''}" aria-pressed="${p.id === s.captain || p.id === sel?.id}"><b>${esc(p.number)}</b>${esc(plateName(p))}${p.id === s.captain ? ` <i aria-hidden="true">${t('captain.c')}</i><span class="sr-only"> (${t('captain.badge')})</span>` : ''}</button>`,
    )
    .join('')}</div></div>
  <div class="cc-col cc-act"><p class="cc-cost" aria-live="polite">${cost || t('lk.costHint')}</p>
  ${`<button type="button" data-action="lk-captain" data-id="${sel?.id ?? ''}" class="primary wide" ${sel && !s.match ? '' : 'disabled'} ${s.match ? `title="${esc(t('notify.finishFirst'))}"` : ''}>${sel ? t('lk.nameBtn', { name: esc(plateName(sel)) }) : t('lk.captainPick')}</button>`}</div></section>`;
}

function sparkline(values) {
  const W = 230,
    H = 84,
    px = 14,
    py = 12;
  if (values.length < 2) return `<p class="lr-note">${t('lk.trendNone')}</p>`;
  const lo = Math.min(...values),
    hi = Math.max(...values),
    span = Math.max(14, hi - lo),
    mid = (hi + lo) / 2,
    min = mid - span / 2,
    max = mid + span / 2;
  const pts = values.map((v, i) => [
    px + (i * (W - 2 * px)) / (values.length - 1),
    H - py - ((v - min) / (max - min)) * (H - 2 * py),
  ]);
  const delta = values.at(-1) - values[0];
  return `<div class="lr-spark"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t('lk.trendLabel', { list: values.join(', ') }))}"><path class="grid" d="M${px} ${H - py + 4}H${W - px}"/><polyline points="${pts.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ')}" fill="none"/>${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === pts.length - 1 ? 5 : 3.4}" class="${i === pts.length - 1 ? 'now' : ''}"/>`).join('')}</svg><p class="lr-spark-foot"><b>${values.at(-1)}</b><span class="lr-delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}" aria-hidden="true">${delta > 0 ? '▲ +' : delta < 0 ? '▼ −' : '● ±'}${Math.abs(delta)}</span></p></div>`;
}

/* The team's mood board across the top of the Locker room: chemistry with the average morale, the morale trend, the
   captain, and who needs attention. */
function moodBoard(s) {
  const chem = Math.round(s.chemistry),
    flags = moodFlags(s),
    nameOf = boardNames(s.players.map(p => p.name)),
    cur = s.players.find(p => p.id === s.captain),
    avg = Math.round(s.players.reduce((a, p) => a + p.morale, 0) / Math.max(1, s.players.length));
  // A flag names a player as his jersey does (his own plate, or his surname), but where another player of the squad
  // has his surname too, with what tells them apart, as the formation boards do ("W. Sato": views/boardName.js).
  const flagName = p => String(p.plate || boardLabel(nameOf(p.name)) || p.name);
  const flag = f =>
    `<li class="${f.kind}"><b>${t(`lk.flag.${f.kind}`)}</b> ${f.list.map(x => `<span>${esc(flagName(x.p))}${f.kind === 'injured' ? '' : ` <em>${x.v}</em>`}</span>`).join('')}</li>`;
  return `<section class="lr-mood" aria-labelledby="lr-mood"><div class="lr-board">
  <h2 class="lr-h" id="lr-mood">${t('lk.boardTitle')}</h2>
  <div class="lr-tiles">
   <div class="lr-tile lr-chem"><h3>${t('lk.chem')}</h3><p class="lr-big"><b>${chem}</b><span class="lr-bar" role="img" aria-label="${esc(t('lk.chemLabel', { n: chem }))}"><i style="--v:${(Math.min(100, Math.max(0, chem)) / 100).toFixed(2)}"></i></span></p><p class="lr-note">${t('lk.moraleAvg', { n: avg })}</p></div>
   <div class="lr-tile lr-trend"><h3>${t('lk.trend')}</h3>${sparkline(moodTrend(s))}</div>
   <div class="lr-tile lr-cap"><h3>${t('lk.boardCaptain')}</h3><p class="lr-name">${cur ? `${esc(cur.name)} <abbr class="cap-badge" title="${esc(t('captain.badge'))}">${t('captain.c')}</abbr>` : t('lk.captainNone')}</p></div>
   <div class="lr-tile lr-flags"><h3>${t('lk.flags')}</h3>${flags.length ? `<ul>${flags.map(flag).join('')}</ul>` : `<p class="lr-clear">${t('lk.flagsNone')}</p>`}</div>
  </div></div></section>`;
}

const share = v => Math.min(1, Math.max(0, (Number(v) || 0) / 100)).toFixed(2);
const PORTRAIT_PX = 96; // the portrait's drawn size; lockers.css fits it to the card

/* One locker: a player card that opens his profile, and under it, inside the same frame, his mood face and his status.
   The card carries his overall's tier as the roster's cards do (src/tiers.js): its name on a chip beside his first
   name, and its colour on the card's rim (the tier's frame) and on the name plate's top edge (data-tier: theme.css
   --tier-c). A Legend's locker holds the glow's layer (card.css .pc-aura, played by ui/tierGlow.js), and the weekly
   trend's arrow stands beside his number (the roster card's .pc-trend, placed by lockers.css .lc-trend); his name
   says the trend in words.
   The card is a hit area over a drawing (hidden from screen readers), described by the status line, so a screen reader
   says his mood and status with his name. Amber marks a tired or unhappy player and red one who cannot play
   (lockerStatus), on the status line and never on the rim. */
function locker(p, s, avatar) {
  const st = lockerStatus(p),
    statusId = `lr-status-${esc(p.id)}`,
    mood = moodFace(p.morale),
    r = E.ratings(p),
    pos = tv(E.bio(p).position),
    // another sport's locker says his position in full where basketball's has an archetype
    arch = otherSport(s) ? positionName(otherSport(s), p) : tv(r.archetype),
    plate = otherSport(s) ? cardPositionName(otherSport(s), p) : arch, // in the sport's card words, if it has them
    last = lastName(p.name),
    first = String(p.name).trim().split(/\s+/).slice(0, -1).join(' '),
    captain = s.captain === p.id,
    out = !E.eligible(p),
    tier = tierOf(r.ovr),
    trend = weekTrend(p),
    moved = trendWords(trend),
    arrow = trend
      ? `<em class="pc-trend lc-trend ${trend > 0 ? 'up' : 'down'}">${trendMark(trend)}</em>`
      : '',
    aura = tier === 'legend' ? '<span class="pc-aura" aria-hidden="true"></span>' : '',
    id = esc(p.id),
    tag = t(`lk.tag.${st.tag}`),
    felt = t('lk.mood', {
      face: t(`lk.face.${mood}`),
      morale: Math.round(p.morale),
      energy: Math.round(p.energy),
    }),
    name = t('pc.aria', {
      name: p.name,
      pos,
      ovr: formatNumber(r.ovr),
      trend: moved ? t('pc.trend', { trend: moved }) : '',
      tier: t('cardTier.aria', { tier: tierName(tier) }),
      arch,
      role: t(`status.${p.starter ? 'starter' : 'bench'}`),
      cap: captain ? t('pc.cap') : '',
      then: t('pc.opens'),
    });
  return `<li class="lr-locker${st.glow ? ` lr-${st.glow}` : ''}" data-tier="${tier}">${aura}<div class="lc${out ? ' lc-out' : ''}" data-id="${id}" data-role="${p.starter ? 'starter' : 'bench'}">
    <button class="pc-main" data-action="player" data-id="${id}" aria-label="${esc(name)}" aria-describedby="${statusId}"></button>
    <span class="lc-top" aria-hidden="true"><span class="lc-id"><b class="lc-ovr">${formatNumber(r.ovr)}</b><span class="lc-pos">${esc(pos)}</span><span class="lc-sub"><i class="lc-no">#${esc(p.number)}</i>${arrow}</span></span>${captain ? `<b class="lc-cap">${t('captain.c')}</b>` : ''}<span class="lc-port">${avatar(p, PORTRAIT_PX)}</span></span>
    <span class="lc-info" aria-hidden="true">${tierChipHtml(r.ovr, { cls: 'lc-tier' })}<span class="lc-first">${esc(first)}</span><b class="lc-last">${esc(last)}</b><span class="lc-arch">${esc(plate)}</span><span class="lc-bars"><span class="lc-bar lc-energy"><i>${t('roster.energy')}</i><s style="--v:${share(p.energy)}"></s></span><span class="lc-bar lc-morale"><i>${t('roster.morale')}</i><s style="--v:${share(p.morale)}"></s></span></span></span>
  </div>
  <p class="lr-status" id="${statusId}">${face(lockerFace(p))}<span class="sr-only">${esc(felt)}</span> <span class="lr-tag ${st.tone}">${tag}${st.tag === 'gpa' ? ` ${p.gpa.toFixed(1)}` : ''}</span></p></li>`;
}

/* The wall: a locker per player in number order, as a grid of cards that wraps. */
function lockerGrid(s, avatar) {
  return `<section class="lr-wall" aria-labelledby="lr-wall"><header class="lr-wall-head"><h2 class="lr-h" id="lr-wall">${t('lk.wallTitle')} <span class="lr-n">${s.players.length}</span></h2><p class="lr-legend"><span class="lr-key lr-warn" aria-hidden="true"></span>${t('lk.legendWarn')} <span class="lr-key lr-bad" aria-hidden="true"></span>${t('lk.legendBad')}</p></header>
  <ul class="lr-grid">${byNumber(s.players)
    .map(p => locker(p, s, avatar))
    .join('')}</ul></section>`;
}

/* The whole page body (below the page heading). ctx: {state, avatar(p,size), jerseyId, captainPick}, and for the
   Locker room (part 'lockers') `art`, the room behind the page as markup (views/lockerScene.js). */
export function lockerBody({ state: s, avatar, jerseyId, captainPick, art = '', part = 'jerseys' }) {
  if (part === 'captain') return captainCard(s, { avatar, pick: captainPick });
  if (part === 'lockers') return `<div class="lr">${art}${moodBoard(s)}${lockerGrid(s, avatar)}</div>`;
  return jerseysBody(s, { avatar, jerseyId, art });
}
