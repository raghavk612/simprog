// The skill tree (its own Shop page), as markup only: no DOM, so node's tests build it, and the screen
// (ui/screens/breaks.js) and its stylesheets lay it out. Three lanes (Shooter, Slasher, Post) grow from a base plate that
// holds the five basic moves. Each move is a drawn badge (the moves.* drawings) on a button whose name says the move, its
// state (learned, ready, blocked and why, locked and what it needs) and its cost, so colour is never the only signal.
// Paths join the moves, and a detail panel shows the selected move with its action: press and hold to unlock (ui/hold.js).
// In the DOM a lane runs from tier 1 up, the order the moves are learned in; the stylesheets put tier 1 at the bottom, or
// on the left on a sideways phone.
import { BASIC_MOVES, SKILL_TREE, unlockedMoves, canUnlock } from './skills.js';
import { t, formatNumber } from './i18n/index.js';
import { shortText } from './shopFit.js';
import { drawing } from './ui/drawings/index.js';
import { esc, html } from './ui/html.js';

const BRANCHES = Object.keys(SKILL_TREE),
  ALL = Object.values(SKILL_TREE).flat(),
  TOTAL = BASIC_MOVES.length + ALL.length,
  TIERS = Math.max(...BRANCHES.map(b => SKILL_TREE[b].length)),
  BASE = 'base', // where a lane's first path starts: the base plate, whose moves are always known
  move = k => t(`shot.${k}`);
const mark = (cls, path) =>
  `<svg class="st-mark ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${path}</svg>`;
const LOCK = mark(
    'lock',
    '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  ),
  CHECK = mark('check', '<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  COIN = '<span class="st-coin" aria-hidden="true"></span>';

// Why a move cannot be learned now, in the same words the other shops use.
const why = (s, n, reason) =>
  reason === 'locked'
    ? t('skills.needs', { move: move(n.requires) })
    : reason === 'tokens'
      ? shortText(s, n.cost)
      : reason === 'game'
        ? t('office.gameActive')
        : reason === 'inbox'
          ? t('office.inboxFirst')
          : t('office.seasonDone');
// owned: learned · open: can be bought now · blocked: next in line but tokens, a game, the inbox or the season's end stop
// it · locked: the previous move is missing. `text` is the state in words, as the move's button shows and names it.
const info = (s, n) => {
  const c = canUnlock(s, n.key),
    state = c.ok ? 'open' : c.reason === 'owned' ? 'owned' : c.reason === 'locked' ? 'locked' : 'blocked';
  return {
    state,
    short: c.reason === 'tokens',
    text:
      state === 'owned' ? t('skills.owned') : state === 'open' ? t('skills.stateOpen') : why(s, n, c.reason),
  };
};
const where = key => {
  for (const b of BRANCHES) {
    const i = SKILL_TREE[b].findIndex(n => n.key === key);
    if (i >= 0) return { b, i };
  }
  return null;
};

/* The move shown in the detail panel: the one the coach picked, else the first move they can unlock now, else the next move in
   line that something blocks, else the first locked one, else (every move learned) the last move.
   The pick is remembered per game (save object), so a new season, an imported save or the demo starts fresh. */
const picked = new WeakMap();
export function selectSkill(key, s) {
  if (!s || typeof s !== 'object') return;
  if (key && where(key)) picked.set(s, key);
  else picked.delete(s);
}
export function selectedSkill(s) {
  if (picked.has(s)) return picked.get(s);
  const by = st => ALL.find(n => info(s, n).state === st)?.key;
  return by('open') || by('blocked') || by('locked') || ALL.at(-1).key;
}

/* Arrow keys on the tree follow what the layout shows. Each key steps along a lane (to the next tier, +1, or the one
   before) or across to the neighbouring lane on the same tier. `axis` is the way the lanes grow: 'up', or 'right' on a
   sideways phone, where the lanes are rows from the top down. */
const STEPS = {
  up: { ArrowUp: ['tier', 1], ArrowDown: ['tier', -1], ArrowRight: ['lane', 1], ArrowLeft: ['lane', -1] },
  right: { ArrowRight: ['tier', 1], ArrowLeft: ['tier', -1], ArrowDown: ['lane', 1], ArrowUp: ['lane', -1] },
};
export function skillNeighbour(key, dir, axis = 'up') {
  const w = where(key),
    steps = Object.hasOwn(STEPS, axis) ? STEPS[axis] : STEPS.up;
  if (!w || !Object.hasOwn(steps, dir)) return null;
  const [along, by] = steps[dir];
  if (along === 'tier') return SKILL_TREE[w.b][w.i + by]?.key ?? null;
  return SKILL_TREE[BRANCHES[BRANCHES.indexOf(w.b) + by]]?.[w.i]?.key ?? null;
}

// ---- The markup ----

// A move's drawn badge, with a tick once it is known and a lock while the move before it is missing.
const badge = (key, state, cls = 'st-badge') =>
  `<span class="${cls}" aria-hidden="true">${drawing('moves', key)}${state === 'owned' ? CHECK : state === 'locked' ? LOCK : ''}</span>`;

// One move on its lane: the badge, a pip per tier of its branch (lit up to its own), its cost until it is known, its
// name and its state. The button's name says all of it in one sentence.
function nodeButton(s, n, tier, tiers, sel) {
  const { state, text } = info(s, n),
    on = n.key === sel,
    cost = formatNumber(n.cost);
  const label = t('skills.nodeLabel', { move: move(n.key), state: text, cost: t('skills.cost', { cost }) });
  const pips = Array.from({ length: tiers }, (_, i) => (i < tier ? '<i class="on"></i>' : '<i></i>')).join(
    '',
  );
  // The html tag drops a line break and its indent, so a tag's attributes are joined here, never split over lines.
  const attrs = [
    `class="st-node ${state}"`,
    `id="skill-${n.key}"`,
    'data-action="skill-select"',
    `data-key="${n.key}"`,
    `aria-pressed="${on}"`,
    `tabindex="${on ? 0 : -1}"`,
    `aria-label="${esc(label)}"`,
    ...(on ? ['aria-describedby="st-detail-hint"'] : []),
  ].join(' ');
  return html`
    <button ${attrs}>
      ${badge(n.key, state)}
      <span class="st-pips" aria-hidden="true">${pips}</span>
      ${state === 'owned' ? '' : `<span class="st-cost">${COIN}${cost}</span>`}
      <span class="st-name">${esc(move(n.key))}</span>
      <span class="st-line">${esc(text)}</span>
    </button>`;
}
// The path into a move, from the move before it or from the base plate: lit once both ends are learned, `next` when it
// leads to the next move in line, locked otherwise.
function path(own, from, to) {
  const reached = from === BASE || own.includes(from),
    st = reached && own.includes(to) ? 'lit' : reached ? 'next' : 'locked';
  return `<span class="st-path ${st}" data-from="${from}" data-to="${to}" aria-hidden="true"></span>`;
}
// A branch: its name and what it adds, then its moves from tier 1, each after the path into it. A branch shorter than
// the tallest ends in a placeholder.
function lane(s, b, sel, own) {
  const nodes = SKILL_TREE[b];
  return html`
    <div class="st-lane" data-branch="${b}" role="group" aria-labelledby="skill-branch-${b}">
      <div class="st-lane-head">
        <h3 id="skill-branch-${b}">${t(`skills.branch.${b}`)}</h3>
        <p>${t(`skills.branchHint.${b}`)}</p>
      </div>
      <div class="st-moves">
        ${nodes
          .map(
            (n, i) =>
              path(own, i ? nodes[i - 1].key : BASE, n.key) + nodeButton(s, n, i + 1, nodes.length, sel),
          )
          .join('')}
        ${nodes.length < TIERS ? `<p class="st-soon">${t('skills.moreSoon')}</p>` : ''}
      </div>
    </div><!--/${b}-->`;
}
// The base plate: the five moves every team knows from the start.
const basePlate = () => html`
  <div class="st-base" role="group" aria-labelledby="skill-basics">
    <h3 id="skill-basics">${t('skills.basic')}</h3>
    <ul class="st-base-moves">
      ${BASIC_MOVES.map(
        k => html`
          <li class="st-basic">
            ${badge(k, 'owned')}
            <span class="st-name"><span class="sr-only">${t('skills.owned')}: </span>${esc(move(k))}</span>
          </li>`,
      ).join('')}
    </ul>
  </div><!--/base-->`;

// How much of the tree is known: a segment per move (the basics, then each branch), and the count in words. The tokens
// are here as well, since a phone has no bar to show them.
function head(s, own) {
  const group = (branch, keys) =>
    `<span data-branch="${branch}">${keys.map(k => `<i${own.includes(k) ? ' class="on"' : ''} data-key="${k}"></i>`).join('')}</span>`;
  const segs =
    group('basic', BASIC_MOVES) +
    BRANCHES.map(b =>
      group(
        b,
        SKILL_TREE[b].map(n => n.key),
      ),
    ).join('');
  const known = `<b class="st-n">${formatNumber(own.length)}</b>`;
  return html`
    <div class="st-head">
      <div class="st-progress">
        <span class="st-segs" aria-hidden="true">${segs}</span>
        <p class="st-count">${t('skills.progressN', { n: known, total: formatNumber(TOTAL) })}</p>
      </div>
      <p class="st-tokens">${COIN}${t('scorebug.tokens')} <b class="st-tokens-n">${formatNumber(s.tokens)}</b></p>
    </div><!--/head-->`;
}

// The hold button, in words: the move and its cost are in its name, and in the question a click with no press behind it
// asks first. A blocked one stays pressable (aria-disabled, so a press shakes it) and points at its reason (`whyId`).
function holdButton(n, whyId) {
  const names = { move: move(n.key), cost: formatNumber(n.cost) };
  const attrs = [
    'class="st-hold"',
    'data-hold="skill-unlock"',
    `data-key="${n.key}"`,
    `data-hold-ask="${esc(t('skills.ask', names))}"`,
    `aria-label="${esc(t('skills.holdAria', names))}"`,
    ...(whyId ? ['aria-disabled="true"', `aria-describedby="${whyId}"`] : []),
  ].join(' ');
  return html`
    <button ${attrs}>
      <span class="st-hold-ring" aria-hidden="true"></span>
      <span class="st-hold-fill" aria-hidden="true"></span>
      <span class="st-hold-label">${t('skills.hold')}</span>
      <span class="st-hold-cost">${COIN}${names.cost}</span>
    </button>`;
}
// What the panel offers for the selected move. A move that can be unlocked, or is next in line, gets the hold button,
// with what blocks it next to it. A known move and a locked one get their state instead: a locked move's is the move it
// needs first.
function action(n, { state, text, short }, ids) {
  if (state === 'owned') return `<p class="st-state owned">${CHECK}${esc(text)}</p>`;
  if (state === 'locked') return `<p class="st-state locked">${LOCK}${esc(text)}</p>`;
  if (state === 'open') return holdButton(n, '');
  return (
    holdButton(n, `${ids}-why`) +
    `<small class="st-why${short ? ' need-tokens' : ''}" id="${ids}-why">${esc(text)}</small>`
  );
}
// What the panel has room for beside the move itself (the phone's sheet leaves it out): how much of the move's lane is
// known, a segment per tier, and the move it leads to, which is a button that selects it and is named as that move is
// on the tree (its state and cost in words). A lane's last move leads nowhere and says so; the short lane says more is
// coming.
function leadsTo(s, next) {
  const { state, text } = info(s, next),
    cost = formatNumber(next.cost),
    name = t('skills.nodeLabel', { move: move(next.key), state: text, cost: t('skills.cost', { cost }) });
  const attrs = [
    `class="st-leads ${state}"`,
    'data-action="skill-select"',
    `data-key="${next.key}"`,
    `aria-label="${esc(`${t('skills.leadsTo')}: ${name}`)}"`,
  ].join(' ');
  return html`
    <button ${attrs}>
      ${badge(next.key, state)}
      <span class="st-leads-label">${t('skills.leadsTo')}</span>
      <span class="st-name">${esc(move(next.key))}</span>
      <span class="st-cost">${COIN}${cost}</span>
    </button>`;
}
function more(s, b, i, own) {
  const nodes = SKILL_TREE[b],
    next = nodes[i + 1],
    known = nodes.filter(n => own.includes(n.key)).length,
    segs = nodes.map(n => `<i${own.includes(n.key) ? ' class="on"' : ''} data-key="${n.key}"></i>`).join('');
  // Joined with spaces, so the line reads as words ("Shooter 1 / 3 moves known") whatever the stylesheet does.
  const meter = [
    `<b>${t(`skills.branch.${b}`)}</b>`,
    `<span class="st-meter-segs" aria-hidden="true">${segs}</span>`,
    `<span>${t('skills.progressN', { n: formatNumber(known), total: formatNumber(nodes.length) })}</span>`,
  ].join(' ');
  return html`
    <div class="st-more">
      <p class="st-meter">${meter}</p>
      ${
        next
          ? leadsTo(s, next)
          : `<p class="st-leads none">${t(nodes.length < TIERS ? 'skills.moreSoon' : 'skills.laneEnd')}</p>`
      }
    </div><!--/more-->`;
}
// The selected move: its branch and tier, a tag while it is ready or the move before it is missing (a known move says so
// where its action would be, and a blocked one in the reason beside its button), the big badge, its name, what it adds,
// why every move helps, its cost, what it requires, its lane and the move it leads to, and the action.
// On the page it is a named region whose ids start with st-detail. In the phone's bottom sheet (`sheet`) the dialog is
// the landmark and its <h1> the dialog's title (dialogs.js show), and the ids start with st-sheet, so the page's own
// panel, which stays in the page under the sheet, never shares one.
function detail(s, sel, { sheet = false } = {}) {
  const { b, i } = where(sel),
    n = SKILL_TREE[b][i],
    st = info(s, n),
    ids = sheet ? 'st-sheet' : 'st-detail',
    tag = st.state === 'open' ? t('skills.stateOpen') : st.state === 'locked' ? t('skills.locked') : '',
    met = !n.requires || st.state !== 'locked',
    requires = n.requires ? t('skills.requires', { move: esc(move(n.requires)) }) : t('skills.requiresNone');
  // Joined with spaces, so the line reads as words ("Shooter Tier 1 of 3 Ready to unlock") whatever the stylesheet does.
  const top = [
    `<span class="st-detail-branch">${t(`skills.branch.${b}`)}</span>`,
    `<span class="st-detail-tier">${t('skills.tier', { n: i + 1, total: SKILL_TREE[b].length })}</span>`,
    ...(tag ? [`<span class="st-tag">${tag}</span>`] : []),
  ].join(' ');
  const attrs = [
    `class="st-detail ${st.state}"`,
    ...(sheet ? [] : ['role="region"', `aria-labelledby="${ids}-name"`]),
    `data-branch="${b}"`,
    `data-key="${n.key}"`,
  ].join(' ');
  const name = sheet
    ? `<h1 class="st-detail-name">${esc(move(n.key))}</h1>`
    : `<h3 class="st-detail-name" id="${ids}-name">${esc(move(n.key))}</h3>`;
  return html`
    <div ${attrs}>
      <p class="st-detail-top">${top}</p>
      ${badge(n.key, st.state, 'st-badge st-badge-big')}
      ${name}
      <p class="st-adds" id="${ids}-hint">${t(`skills.hint.${n.key}`, { tactic: t('tactic.perimeter') })}</p>
      <p class="st-note">${t('skills.note')}</p>
      <ul class="st-facts">
        <li class="st-fact st-price">${COIN}${t('skills.cost', { cost: formatNumber(n.cost) })}</li>
        <li class="st-fact st-req${met ? ' met' : ''}">${met ? CHECK : ''}${requires}</li>
      </ul>
      ${sheet ? '' : more(s, b, i, unlockedMoves(s))}
      ${action(n, st, ids)}
    </div><!--/detail-->`;
}

export function skillTreeCard(s) {
  const sel = selectedSkill(s),
    own = unlockedMoves(s);
  return html`
    <section class="skill-tree" aria-label="${esc(t('skills.title'))}">
      ${head(s, own)}
      <div class="st-board">
        <div class="st-tree">
          <div class="st-lanes">
            <div class="st-lanes-box">${BRANCHES.map(b => lane(s, b, sel, own)).join('')}</div>
          </div><!--/lanes-->
          ${basePlate()}
        </div>
        ${detail(s, sel)}
      </div>
    </section>`;
}
// The selected move's detail for the phone's bottom sheet (ui/screens/breaks.js shows it through dialogs.js).
export const skillSheet = s => detail(s, selectedSkill(s), { sheet: true });
