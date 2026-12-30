// The skill tree (its own Shop page), as markup only: no DOM, so node's tests build it, and the screen
// (ui/screens/breaks.js) and its stylesheets lay it out. Three lanes (Shooter, Slasher, Post) grow from a base plate that
// holds the five basic moves. Each move is a drawn badge (the moves.* drawings) on a button whose name says the move, its
// state (learned, ready, blocked and why, locked and what it needs) and its cost, so colour is never the only signal.
// Paths join the moves, and a detail panel shows the selected move with its action: press and hold to unlock (ui/hold.js).
// In the DOM a lane runs from tier 1 up, the order the moves are learned in; the stylesheets put tier 1 at the bottom, or
// on the left on a sideways phone.
//
// The tree drawn is the save's sport's. Basketball's is the model below (HOOPS: its moves, words and drawings);
// football's and soccer's come from sportSkillsView.js, which builds the same model from the sport's own tree
// (src/sports/<sport>/skills.js). A model is:
//
//   tree          { [branch]: [{ key, cost, requires }] }
//   basics        the keys known from the start (the base plate's), [] for a tree with none
//   name(key), hint(key), note(node)   a skill's name, what it adds, and the line under that
//   branch(b), branchHint(b), tone(b)  a lane's name, its line, and whose colours it wears (data-branch: one of
//                                      basketball's three lanes, which the stylesheets colour and size)
//   art(key)      the badge's drawing
//   own(s), can(s, key)                the keys the save knows (the basics too), and whether one can be learned now
//   word(key, params)                  the tree's own words (skills.<key>, or the sport trees' sportSkills.<key>)
//   base()        the base plate's content
//   learn         for a sport's tree: learn(s, key) (basketball's is engine.js unlockSkill)
import { BASIC_MOVES, SKILL_TREE, unlockedMoves, canUnlock } from './skills.js';
import { t, formatNumber } from './i18n/index.js';
import { shortText } from './shopFit.js';
import { drawing } from './ui/drawings/index.js';
import { esc, html } from './ui/html.js';
import { treeModel, sportSkillModel } from './sportSkillsView.js';

const BASE = 'base'; // where a lane's first path starts: the base plate, whose moves are always known
const mark = (cls, path) =>
  `<svg class="st-mark ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${path}</svg>`;
const LOCK = mark(
    'lock',
    '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  ),
  CHECK = mark('check', '<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  COIN = '<span class="st-coin" aria-hidden="true"></span>';

// A move's drawn badge, with a tick once it is known and a lock while the move before it is missing.
const badge = (m, key, state, cls = 'st-badge') =>
  `<span class="${cls}" aria-hidden="true">${m.art(key)}${state === 'owned' ? CHECK : state === 'locked' ? LOCK : ''}</span>`;

/* Basketball's tree: the moves (shot.<key>), the tree's words (skills.<key>) and the move badges (drawings moves). */
const HOOPS = treeModel({
  tree: SKILL_TREE,
  basics: BASIC_MOVES,
  name: k => t(`shot.${k}`),
  hint: k => t(`skills.hint.${k}`, { tactic: t('tactic.perimeter') }),
  note: () => t('skills.note'),
  branch: b => t(`skills.branch.${b}`),
  branchHint: b => t(`skills.branchHint.${b}`),
  tone: b => b,
  art: k => drawing('moves', k),
  own: unlockedMoves,
  can: canUnlock,
  word: (key, params) => t(`skills.${key}`, params),
  // The base plate: the five moves every team knows from the start.
  base: () => html`
    <h3 id="skill-basics">${t('skills.basic')}</h3>
    <ul class="st-base-moves">
      ${BASIC_MOVES.map(
        k => html`
          <li class="st-basic">
            ${badge(HOOPS, k, 'owned')}
            <span class="st-name"><span class="sr-only">${t('skills.owned')}: </span>${esc(HOOPS.name(k))}</span>
          </li>`,
      ).join('')}
    </ul>`,
});
/** The tree of the save's sport: football's or soccer's own, else basketball's. */
export const skillModel = s => sportSkillModel(s) ?? HOOPS;

// Why a move cannot be learned now, in the same words the other shops use.
const why = (m, s, n, reason) =>
  reason === 'locked'
    ? m.word('needs', { move: m.name(n.requires) })
    : reason === 'tokens'
      ? shortText(s, n.cost)
      : reason === 'game'
        ? t('office.gameActive')
        : reason === 'inbox'
          ? t('office.inboxFirst')
          : t('office.seasonDone');
// owned: learned · open: can be bought now · blocked: next in line but tokens, a game, the inbox or the season's end stop
// it · locked: the previous move is missing. `text` is the state in words, as the move's button shows and names it.
const info = (m, s, n) => {
  const c = m.can(s, n.key),
    state = c.ok ? 'open' : c.reason === 'owned' ? 'owned' : c.reason === 'locked' ? 'locked' : 'blocked';
  return {
    state,
    short: c.reason === 'tokens',
    text:
      state === 'owned' ? m.word('owned') : state === 'open' ? m.word('stateOpen') : why(m, s, n, c.reason),
  };
};
const where = (m, key) => {
  for (const b of m.branches) {
    const i = m.tree[b].findIndex(n => n.key === key);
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
  if (key && where(skillModel(s), key)) picked.set(s, key);
  else picked.delete(s);
}
export function selectedSkill(s) {
  if (picked.has(s)) return picked.get(s);
  const m = skillModel(s),
    by = st => m.all.find(n => info(m, s, n).state === st)?.key;
  return by('open') || by('blocked') || by('locked') || m.all.at(-1).key;
}

/* Arrow keys on the tree follow what the layout shows. Each key steps along a lane (to the next tier, +1, or the one
   before) or across to the neighbouring lane on the same tier. `axis` is the way the lanes grow: 'up', or 'right' on a
   sideways phone, where the lanes are rows from the top down. `s` is the save, whose sport's tree is walked
   (basketball's without one). */
const STEPS = {
  up: { ArrowUp: ['tier', 1], ArrowDown: ['tier', -1], ArrowRight: ['lane', 1], ArrowLeft: ['lane', -1] },
  right: { ArrowRight: ['tier', 1], ArrowLeft: ['tier', -1], ArrowDown: ['lane', 1], ArrowUp: ['lane', -1] },
};
export function skillNeighbour(key, dir, axis = 'up', s = null) {
  const m = skillModel(s),
    w = where(m, key),
    steps = Object.hasOwn(STEPS, axis) ? STEPS[axis] : STEPS.up;
  if (!w || !Object.hasOwn(steps, dir)) return null;
  const [along, by] = steps[dir];
  if (along === 'tier') return m.tree[w.b][w.i + by]?.key ?? null;
  return m.tree[m.branches[m.branches.indexOf(w.b) + by]]?.[w.i]?.key ?? null;
}

// ---- The markup ----

// One move on its lane: the badge, a pip per tier of its branch (lit up to its own), its cost until it is known, its
// name and its state. The button's name says all of it in one sentence.
function nodeButton(m, s, n, tier, tiers, sel) {
  const { state, text } = info(m, s, n),
    on = n.key === sel,
    cost = formatNumber(n.cost);
  const label = m.word('nodeLabel', { move: m.name(n.key), state: text, cost: m.word('cost', { cost }) });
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
      ${badge(m, n.key, state)}
      <span class="st-pips" aria-hidden="true">${pips}</span>
      ${state === 'owned' ? '' : `<span class="st-cost">${COIN}${cost}</span>`}
      <span class="st-name">${esc(m.name(n.key))}</span>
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
function lane(m, s, b, sel, own) {
  const nodes = m.tree[b];
  return html`
    <div class="st-lane" data-branch="${m.tone(b)}" role="group" aria-labelledby="skill-branch-${b}">
      <div class="st-lane-head">
        <h3 id="skill-branch-${b}">${m.branch(b)}</h3>
        <p>${m.branchHint(b)}</p>
      </div>
      <div class="st-moves">
        ${nodes
          .map(
            (n, i) =>
              path(own, i ? nodes[i - 1].key : BASE, n.key) + nodeButton(m, s, n, i + 1, nodes.length, sel),
          )
          .join('')}
        ${nodes.length < m.tiers ? `<p class="st-soon">${m.word('moreSoon')}</p>` : ''}
      </div>
    </div><!--/${b}-->`;
}
// The base plate: what the tree stands on (basketball's five basic moves; a sport tree's line on practice).
const basePlate = m =>
  `<div class="st-base" role="group" aria-labelledby="skill-basics">${m.base()}</div><!--/base-->`;

// How much of the tree is known: a segment per move (the basics, then each branch), and the count in words. The tokens
// are here as well, since a phone has no bar to show them.
function head(m, s, own) {
  const group = (branch, keys) =>
    `<span data-branch="${branch}">${keys.map(k => `<i${own.includes(k) ? ' class="on"' : ''} data-key="${k}"></i>`).join('')}</span>`;
  const segs =
    (m.basics.length ? group('basic', m.basics) : '') +
    m.branches
      .map(b =>
        group(
          m.tone(b),
          m.tree[b].map(n => n.key),
        ),
      )
      .join('');
  const known = `<b class="st-n">${formatNumber(own.length)}</b>`;
  return html`
    <div class="st-head">
      <div class="st-progress">
        <span class="st-segs" aria-hidden="true">${segs}</span>
        <p class="st-count">${m.word('progressN', { n: known, total: formatNumber(m.total) })}</p>
      </div>
      <p class="st-tokens">${COIN}${t('scorebug.tokens')} <b class="st-tokens-n">${formatNumber(s.tokens)}</b></p>
    </div><!--/head-->`;
}

// The hold button, in words: the move and its cost are in its name, and in the question a click with no press behind it
// asks first. A blocked one stays pressable (aria-disabled, so a press shakes it) and points at its reason (`whyId`).
function holdButton(m, n, whyId) {
  const names = { move: m.name(n.key), cost: formatNumber(n.cost) };
  const attrs = [
    'class="st-hold"',
    'data-hold="skill-unlock"',
    `data-key="${n.key}"`,
    `data-hold-ask="${esc(m.word('ask', names))}"`,
    `aria-label="${esc(m.word('holdAria', names))}"`,
    ...(whyId ? ['aria-disabled="true"', `aria-describedby="${whyId}"`] : []),
  ].join(' ');
  return html`
    <button ${attrs}>
      <span class="st-hold-ring" aria-hidden="true"></span>
      <span class="st-hold-fill" aria-hidden="true"></span>
      <span class="st-hold-label">${m.word('hold')}</span>
      <span class="st-hold-cost">${COIN}${names.cost}</span>
    </button>`;
}
// What the panel offers for the selected move. A move that can be unlocked, or is next in line, gets the hold button,
// with what blocks it next to it. A known move and a locked one get their state instead: a locked move's is the move it
// needs first.
function action(m, n, { state, text, short }, ids) {
  if (state === 'owned') return `<p class="st-state owned">${CHECK}${esc(text)}</p>`;
  if (state === 'locked') return `<p class="st-state locked">${LOCK}${esc(text)}</p>`;
  if (state === 'open') return holdButton(m, n, '');
  return (
    holdButton(m, n, `${ids}-why`) +
    `<small class="st-why${short ? ' need-tokens' : ''}" id="${ids}-why">${esc(text)}</small>`
  );
}
// What the panel has room for beside the move itself (the phone's sheet leaves it out): how much of the move's lane is
// known, a segment per tier, and the move it leads to, which is a button that selects it and is named as that move is
// on the tree (its state and cost in words). A lane's last move leads nowhere and says so; the short lane says more is
// coming.
function leadsTo(m, s, next) {
  const { state, text } = info(m, s, next),
    cost = formatNumber(next.cost),
    name = m.word('nodeLabel', { move: m.name(next.key), state: text, cost: m.word('cost', { cost }) });
  const attrs = [
    `class="st-leads ${state}"`,
    'data-action="skill-select"',
    `data-key="${next.key}"`,
    `aria-label="${esc(`${m.word('leadsTo')}: ${name}`)}"`,
  ].join(' ');
  return html`
    <button ${attrs}>
      ${badge(m, next.key, state)}
      <span class="st-leads-label">${m.word('leadsTo')}</span>
      <span class="st-name">${esc(m.name(next.key))}</span>
      <span class="st-cost">${COIN}${cost}</span>
    </button>`;
}
function more(m, s, b, i, own) {
  const nodes = m.tree[b],
    next = nodes[i + 1],
    known = nodes.filter(n => own.includes(n.key)).length,
    segs = nodes.map(n => `<i${own.includes(n.key) ? ' class="on"' : ''} data-key="${n.key}"></i>`).join('');
  // Joined with spaces, so the line reads as words ("Shooter 1 / 3 moves known") whatever the stylesheet does.
  const meter = [
    `<b>${m.branch(b)}</b>`,
    `<span class="st-meter-segs" aria-hidden="true">${segs}</span>`,
    `<span>${m.word('progressN', { n: formatNumber(known), total: formatNumber(nodes.length) })}</span>`,
  ].join(' ');
  return html`
    <div class="st-more">
      <p class="st-meter">${meter}</p>
      ${
        next
          ? leadsTo(m, s, next)
          : `<p class="st-leads none">${m.word(nodes.length < m.tiers ? 'moreSoon' : 'laneEnd')}</p>`
      }
    </div><!--/more-->`;
}
// The selected move: its branch and tier, a tag while it is ready or the move before it is missing (a known move says so
// where its action would be, and a blocked one in the reason beside its button), the big badge, its name, what it adds,
// why every move helps, its cost, what it requires, its lane and the move it leads to, and the action.
// On the page it is a named region whose ids start with st-detail. In the phone's bottom sheet (`sheet`) the dialog is
// the landmark and its <h1> the dialog's title (dialogs.js show), and the ids start with st-sheet, so the page's own
// panel, which stays in the page under the sheet, never shares one.
function detail(m, s, sel, { sheet = false } = {}) {
  const { b, i } = where(m, sel),
    n = m.tree[b][i],
    st = info(m, s, n),
    ids = sheet ? 'st-sheet' : 'st-detail',
    tag = st.state === 'open' ? m.word('stateOpen') : st.state === 'locked' ? m.word('locked') : '',
    met = !n.requires || st.state !== 'locked',
    requires = n.requires ? m.word('requires', { move: esc(m.name(n.requires)) }) : m.word('requiresNone');
  // Joined with spaces, so the line reads as words ("Shooter Tier 1 of 3 Ready to unlock") whatever the stylesheet does.
  const top = [
    `<span class="st-detail-branch">${m.branch(b)}</span>`,
    `<span class="st-detail-tier">${m.word('tier', { n: i + 1, total: m.tree[b].length })}</span>`,
    ...(tag ? [`<span class="st-tag">${tag}</span>`] : []),
  ].join(' ');
  const attrs = [
    `class="st-detail ${st.state}"`,
    ...(sheet ? [] : ['role="region"', `aria-labelledby="${ids}-name"`]),
    `data-branch="${m.tone(b)}"`,
    `data-key="${n.key}"`,
  ].join(' ');
  const name = sheet
    ? `<h1 class="st-detail-name">${esc(m.name(n.key))}</h1>`
    : `<h3 class="st-detail-name" id="${ids}-name">${esc(m.name(n.key))}</h3>`;
  return html`
    <div ${attrs}>
      <p class="st-detail-top">${top}</p>
      ${badge(m, n.key, st.state, 'st-badge st-badge-big')}
      ${name}
      <p class="st-adds" id="${ids}-hint">${m.hint(n.key)}</p>
      <p class="st-note">${m.note(n)}</p>
      <ul class="st-facts">
        <li class="st-fact st-price">${COIN}${m.word('cost', { cost: formatNumber(n.cost) })}</li>
        <li class="st-fact st-req${met ? ' met' : ''}">${met ? CHECK : ''}${requires}</li>
      </ul>
      ${sheet ? '' : more(m, s, b, i, m.own(s))}
      ${action(m, n, st, ids)}
    </div><!--/detail-->`;
}

export function skillTreeCard(s) {
  const m = skillModel(s),
    sel = selectedSkill(s),
    own = m.own(s);
  return html`
    <section class="skill-tree${m.basics.length ? '' : ' st-nobasics'}" aria-label="${esc(m.word('title'))}">
      ${head(m, s, own)}
      <div class="st-board">
        <div class="st-tree">
          <div class="st-lanes">
            <div class="st-lanes-box">${m.branches.map(b => lane(m, s, b, sel, own)).join('')}</div>
          </div><!--/lanes-->
          ${basePlate(m)}
        </div>
        ${detail(m, s, sel)}
      </div>
    </section>`;
}
// The selected move's detail for the phone's bottom sheet (ui/screens/breaks.js shows it through dialogs.js).
export const skillSheet = s => detail(skillModel(s), s, selectedSkill(s), { sheet: true });
