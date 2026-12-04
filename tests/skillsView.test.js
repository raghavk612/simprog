// The skill tree as markup (src/skillsView.js): drawn badges on three lanes with paths between them, a base plate of
// basic moves, and a detail panel whose action is the hold-to-unlock button (src/ui/hold.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { skillTreeCard, skillSheet, selectSkill, selectedSkill, skillNeighbour } from '../src/skillsView.js';
import { gearBody } from '../src/gearView.js';
import { BASIC_MOVES, SKILL_TREE } from '../src/skills.js';
import { setLanguage, LANGUAGES, t, formatNumber } from '../src/i18n/index.js';
const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const game = () => {
  const s = E.createGame(data, 'Skills', 'standard', 42);
  E.autoLineup(s);
  return s;
};
const NODES = Object.values(SKILL_TREE).flat();
const KEYS = NODES.map(n => n.key);
// A translated string inside a RegExp: its question marks, brackets and full stops are text, not syntax.
const re = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// One node button on the tree, and the detail panel for the selected move.
const nodeHtml = (html, key) => {
  const m = html.match(new RegExp(`<button class="st-node[^"]*" id="skill-${key}"[\\s\\S]*?</button>`));
  assert.ok(m, `node ${key} rendered`);
  return m[0];
};
const stateOf = (html, key) => nodeHtml(html, key).match(/class="st-node (\w+)/)[1];
const label = (html, key) => nodeHtml(html, key).match(/aria-label="([^"]*)"/)[1];
const detail = html => {
  const m = html.match(/<div class="st-detail[\s\S]*?<!--\/detail-->/);
  assert.ok(m, 'detail panel');
  return m[0];
};
// The lane of one branch, from its opening tag to its closing comment.
const laneHtml = (html, b) => {
  const m = html.match(
    new RegExp(
      `<div class="st-lane" data-branch="${b}" role="group" aria-labelledby="skill-branch-${b}">[\\s\\S]*?<!--/${b}-->`,
    ),
  );
  assert.ok(m, `lane ${b} rendered`);
  return m[0];
};
const pathState = (html, from, to) =>
  html.match(new RegExp(`<span class="st-path (\\w+)" data-from="${from}" data-to="${to}"`))?.[1];
const count = (html, piece) => html.split(piece).length - 1;
test.beforeEach(() => {
  setLanguage('en', { persist: false });
});

test('a new season shows the five basic moves and three lanes in order, roots ready to unlock and the rest locked', () => {
  const s = game(),
    html = skillTreeCard(s);
  assert.match(html, new RegExp(re(t('skills.title'))));
  assert.match(html, /defenses read a team with few moves/i);
  assert.deepEqual(
    [...html.matchAll(/<div class="st-lane" data-branch="(\w+)"/g)].map(m => m[1]),
    Object.keys(SKILL_TREE),
    'lanes in tree order',
  );
  for (const [b, nodes] of Object.entries(SKILL_TREE)) {
    const lane = laneHtml(html, b);
    assert.match(lane, new RegExp(`id="skill-branch-${b}"[^>]*>${re(t(`skills.branch.${b}`))}<`), b);
    assert.ok(lane.includes(t(`skills.branchHint.${b}`)), `${b} hint`);
    assert.deepEqual(
      [...lane.matchAll(/<button class="st-node[^"]*" id="skill-(\w+)"/g)].map(m => m[1]),
      nodes.map(n => n.key),
      `${b}: tier 1 first`,
    );
    const [root, ...rest] = nodes;
    assert.equal(stateOf(html, root.key), 'open');
    assert.ok(label(html, root.key).includes(t('skills.stateOpen')), root.key);
    for (const n of rest) {
      assert.equal(stateOf(html, n.key), 'locked');
      assert.ok(label(html, n.key).includes(t('skills.needs', { move: t(`shot.${n.requires}`) })), n.key);
    }
  }
  for (const n of NODES) {
    const h = nodeHtml(html, n.key);
    assert.match(h, /data-action="skill-select"/);
    assert.match(h, new RegExp(`data-key="${n.key}"`));
    assert.ok(label(html, n.key).startsWith(t(`shot.${n.key}`)), n.key);
    assert.ok(label(html, n.key).includes(t('skills.cost', { cost: formatNumber(n.cost) })), n.key);
  }
});
test('the base plate holds the five basic moves, each drawn and marked as known', () => {
  const html = skillTreeCard(game()),
    base = html.match(/<div class="st-base"[\s\S]*?<!--\/base-->/);
  assert.ok(base, 'base plate');
  assert.ok(base[0].includes(t('skills.basic')));
  const items = [...base[0].matchAll(/<li class="st-basic">[\s\S]*?<\/li>/g)].map(m => m[0]);
  assert.equal(items.length, BASIC_MOVES.length);
  BASIC_MOVES.forEach((k, i) => {
    assert.match(items[i], /class="ka-art ka-art-moves"/, `${k} is drawn`);
    assert.match(
      items[i],
      new RegExp(`<span class="sr-only">${re(t('skills.owned'))}: </span>${re(t(`shot.${k}`))}<`),
      k,
    );
  });
  assert.doesNotMatch(base[0], /<button/, 'the basics are not buttons');
});
test('every move is a drawn badge with its tier, cost, name and state, and the line icons are gone', () => {
  const s = game();
  E.unlockSkill(s, 'corner');
  const html = skillTreeCard(s);
  for (const [b, nodes] of Object.entries(SKILL_TREE))
    nodes.forEach((n, i) => {
      const h = nodeHtml(html, n.key),
        state = stateOf(html, n.key);
      assert.match(h, /<span class="st-badge" aria-hidden="true"><span class="ka-art ka-art-moves"/, n.key);
      const pips = h.match(/<span class="st-pips" aria-hidden="true">(.*?)<\/span>/);
      assert.ok(pips, `${n.key} pips`);
      assert.equal(count(pips[1], '<i'), nodes.length, `${b} has ${nodes.length} tiers`);
      assert.equal(count(pips[1], 'class="on"'), i + 1, `${n.key} is tier ${i + 1}`);
      assert.ok(h.includes(`<span class="st-name">${t(`shot.${n.key}`)}</span>`), `${n.key} name`);
      const text =
        state === 'owned'
          ? t('skills.owned')
          : state === 'open'
            ? t('skills.stateOpen')
            : t('skills.needs', { move: t(`shot.${n.requires}`) });
      assert.ok(h.includes(`<span class="st-line">${text}</span>`), `${n.key} state line`);
      // A known move's cost is spent, so only the others show one.
      assert.equal(/<span class="st-cost">/.test(h), state !== 'owned', `${n.key} cost`);
      if (state !== 'owned') assert.ok(h.includes(`</span>${formatNumber(n.cost)}</span>`), `${n.key} cost`);
      assert.equal(/st-mark check/.test(h), state === 'owned', `${n.key} tick`);
      assert.equal(/st-mark lock/.test(h), state === 'locked', `${n.key} lock`);
    });
  assert.doesNotMatch(html, /st-icon|st-medal/);
});
test('Post has no third tier yet: a placeholder says more moves are coming', () => {
  const html = skillTreeCard(game()),
    soon = `<p class="st-soon">${t('skills.moreSoon')}</p>`;
  assert.ok(laneHtml(html, 'post').includes(soon));
  assert.equal(count(html, 'class="st-soon"'), 1, 'only the short lane has one');
});
test('the header counts the known moves on 13 segments and shows the tokens', () => {
  const s = game();
  s.tokens = 1250;
  const head = h => h.match(/<div class="st-head">[\s\S]*?<!--\/head-->/)[0];
  let h = head(skillTreeCard(s));
  assert.ok(h.includes(t('skills.progressN', { n: '<b class="st-n">5</b>', total: 13 })));
  const segs = h.match(/<span class="st-segs" aria-hidden="true">([\s\S]*?)<\/span><p/)[1];
  assert.equal(count(segs, '<i'), 13);
  assert.equal(count(segs, 'class="on"'), 5);
  assert.deepEqual(
    [...segs.matchAll(/<span data-branch="(\w+)">/g)].map(m => m[1]),
    ['basic', ...Object.keys(SKILL_TREE)],
    'the basics, then each branch',
  );
  assert.ok(h.includes(t('scorebug.tokens')));
  assert.ok(h.includes(`<b class="st-tokens-n">${formatNumber(1250)}</b>`));
  E.unlockSkill(s, 'euro');
  h = head(skillTreeCard(s));
  assert.ok(h.includes(t('skills.progressN', { n: '<b class="st-n">6</b>', total: 13 })));
  assert.match(h, /<i class="on" data-key="euro"><\/i>/);
  assert.match(h, /<i data-key="dunk"><\/i>/);
  assert.ok(h.includes(`<b class="st-tokens-n">${formatNumber(1100)}</b>`));
});
test('the detail panel starts on the first move you can unlock and offers its hold button', () => {
  const s = game(),
    html = skillTreeCard(s),
    d = detail(html),
    root = SKILL_TREE.shooter[0];
  assert.equal(selectedSkill(s), root.key);
  assert.match(nodeHtml(html, root.key), /aria-pressed="true"/);
  assert.ok(d.includes(t(`shot.${root.key}`)) && d.includes(t(`skills.hint.${root.key}`)));
  assert.ok(d.includes(t('skills.branch.shooter')) && d.includes(t('skills.tier', { n: 1, total: 3 })));
  assert.ok(d.includes(`<span class="st-tag">${t('skills.stateOpen')}</span>`));
  assert.match(d, /<span class="st-badge st-badge-big" aria-hidden="true"><span class="ka-art ka-art-moves"/);
  assert.ok(d.includes(t('skills.cost', { cost: formatNumber(root.cost) })));
  const hold = d.match(/<button class="st-hold"[\s\S]*?<\/button>/)[0];
  assert.match(
    hold,
    new RegExp(
      `^<button class="st-hold" data-hold="skill-unlock" data-key="${root.key}"[^>]*aria-label="${re(t('skills.holdAria', { move: t(`shot.${root.key}`), cost: formatNumber(root.cost) }))}">`,
    ),
  );
  assert.match(hold, /<span class="st-hold-ring" aria-hidden="true"><\/span>/);
  assert.match(hold, /<span class="st-hold-fill" aria-hidden="true"><\/span>/);
  assert.ok(hold.includes(t('skills.hold')));
  assert.doesNotMatch(hold, /aria-disabled|aria-describedby| disabled/);
  assert.doesNotMatch(html, /data-action="skill-unlock"/, 'unlocking is a hold now, never a plain click');
});
test('the hold button carries the question assistive tech gets before unlocking', () => {
  const h = skillTreeCard(game());
  assert.match(
    h,
    new RegExp(
      `data-hold="skill-unlock" data-key="corner"[^>]*data-hold-ask="${re(t('skills.ask', { move: t('shot.corner'), cost: formatNumber(150) }))}"`,
    ),
  );
});
test('selecting a locked move explains what it needs and offers no hold button', () => {
  const s = game();
  selectSkill('dunk', s);
  const html = skillTreeCard(s),
    d = detail(html);
  assert.match(nodeHtml(html, 'dunk'), /aria-pressed="true"/);
  assert.match(nodeHtml(html, 'corner'), /aria-pressed="false"/);
  assert.ok(d.includes(t('skills.needs', { move: t('shot.euro') })));
  assert.ok(d.includes(t('skills.locked')));
  assert.doesNotMatch(d, /data-hold/);
  assert.ok(d.includes(`<span class="st-tag">${t('skills.locked')}</span>`));
  assert.match(
    d,
    new RegExp(
      `<p class="st-state locked"><svg[^>]*>.*?</svg>${re(t('skills.needs', { move: t('shot.euro') }))}</p>`,
    ),
  );
  assert.ok(d.includes(t('tactic.perimeter').replace(/&/g, '&amp;')), 'dunk hint names the tactic');
});
test('an unlocked move shows as learned, lights its path and opens the next move in its lane', () => {
  const s = game();
  assert.equal(pathState(skillTreeCard(s), 'base', 'euro'), 'next', 'the base plate leads to tier 1');
  E.unlockSkill(s, 'euro');
  const html = skillTreeCard(s);
  assert.equal(stateOf(html, 'euro'), 'owned');
  assert.ok(label(html, 'euro').includes(t('skills.owned')));
  assert.equal(stateOf(html, 'dunk'), 'open');
  assert.equal(stateOf(html, 'alley'), 'locked');
  assert.equal(pathState(html, 'base', 'euro'), 'lit');
  assert.equal(pathState(html, 'euro', 'dunk'), 'next');
  assert.equal(pathState(html, 'dunk', 'alley'), 'locked');
  assert.equal(pathState(html, 'base', 'corner'), 'next');
  assert.match(
    html,
    /<span class="st-path next" data-from="euro" data-to="dunk" aria-hidden="true"><\/span>/,
  );
  // Each path sits in the DOM between the two moves it joins.
  assert.match(laneHtml(html, 'slasher'), /id="skill-euro"[\s\S]*data-to="dunk"[\s\S]*id="skill-dunk"/);
  E.unlockSkill(s, 'dunk');
  assert.equal(pathState(skillTreeCard(s), 'euro', 'dunk'), 'lit');
  assert.equal(selectedSkill(s), 'corner', 'still the first move you can unlock');
  selectSkill('euro', s);
  const d = detail(skillTreeCard(s));
  assert.ok(d.includes(t('skills.owned')));
  assert.doesNotMatch(d, /data-hold/, 'a known move has nothing to unlock');
  assert.match(d, new RegExp(`<p class="st-state owned"><svg[^>]*>.*?</svg>${re(t('skills.owned'))}</p>`));
  assert.doesNotMatch(d, /class="st-tag"/, 'its state is said once');
  selectSkill('dunk', s);
  assert.match(
    detail(skillTreeCard(s)),
    new RegExp(
      `<li class="st-fact st-req met"><svg class="st-mark check"[^>]*>.*?</svg>${re(t('skills.requires', { move: t('shot.euro') }))}</li>`,
    ),
    'a met requirement is ticked and names the move',
  );
});
test('a move blocked by tokens, a live game, the inbox or a finished season keeps its hold button, blocked, and says why', () => {
  const cases = [
    [
      s => {
        s.tokens = 100;
      },
      t('shop.needTokens', { n: 50, have: 100 }),
    ],
    [
      s => {
        s.match = {};
      },
      t('office.gameActive'),
    ],
    [
      s => {
        s.pendingEvent = { id: 'x' };
      },
      t('office.inboxFirst'),
    ],
    [
      s => {
        s.finished = true;
      },
      t('office.seasonDone'),
    ],
  ];
  for (const [set, why] of cases) {
    const s = game();
    set(s);
    selectSkill('corner', s);
    const html = skillTreeCard(s),
      d = detail(html);
    assert.equal(stateOf(html, 'corner'), 'blocked');
    assert.ok(label(html, 'corner').includes(why), why);
    // Blocked, not disabled: it stays pressable, so the hold can shake it (hold.js).
    const hold = d.match(/<button class="st-hold"[^>]*>/)[0];
    assert.match(
      hold,
      /^<button class="st-hold" data-hold="skill-unlock" data-key="corner"[^>]*aria-disabled="true" aria-describedby="st-detail-why">$/,
    );
    assert.doesNotMatch(hold, / disabled/);
    // R50: "Locked" is for a missing previous move only; here the reason line carries the cause.
    assert.doesNotMatch(d, /class="st-tag"/, why);
    assert.match(d, new RegExp(`<small class="st-why[^"]*" id="st-detail-why">${re(why)}</small>`), why);
  }
  const short = game();
  short.tokens = 100;
  assert.match(detail(skillTreeCard(short)), /<small class="st-why need-tokens" id="st-detail-why">/);
});
test('when every move is learned the panel shows the last one, and unknown selections are ignored', () => {
  const s = game();
  s.skills = [...KEYS];
  selectSkill('nonsense', s);
  assert.equal(selectedSkill(s), KEYS.at(-1));
  const html = skillTreeCard(s);
  assert.ok(html.includes(t('skills.progressN', { n: '<b class="st-n">13</b>', total: 13 })));
  assert.doesNotMatch(html, /data-hold/);
});
test('arrow keys walk up and down a lane and across lanes on the same tier', () => {
  assert.equal(skillNeighbour('corner', 'ArrowUp'), 'stepback');
  assert.equal(skillNeighbour('stepback', 'ArrowUp'), 'fadeaway');
  assert.equal(skillNeighbour('fadeaway', 'ArrowUp'), null);
  assert.equal(skillNeighbour('stepback', 'ArrowDown'), 'corner');
  assert.equal(skillNeighbour('corner', 'ArrowDown'), null);
  assert.equal(skillNeighbour('corner', 'ArrowRight'), 'euro');
  assert.equal(skillNeighbour('euro', 'ArrowRight'), 'hook');
  assert.equal(skillNeighbour('hook', 'ArrowRight'), null);
  assert.equal(skillNeighbour('alley', 'ArrowRight'), null, 'no post move on tier 3');
  assert.equal(skillNeighbour('alley', 'ArrowLeft'), 'fadeaway');
  assert.equal(skillNeighbour('spin', 'ArrowLeft'), 'dunk');
  assert.equal(skillNeighbour('corner', 'Enter'), null);
  assert.equal(skillNeighbour('nonsense', 'ArrowUp'), null);
});
test('arrow keys follow the layout: lanes grow upward, and run rightward on a sideways phone', () => {
  assert.equal(skillNeighbour('corner', 'ArrowUp'), 'stepback');
  assert.equal(skillNeighbour('stepback', 'ArrowDown'), 'corner');
  assert.equal(skillNeighbour('corner', 'ArrowRight'), 'euro');
  assert.equal(skillNeighbour('corner', 'ArrowRight', 'right'), 'stepback');
  assert.equal(skillNeighbour('corner', 'ArrowDown', 'right'), 'euro');
  assert.equal(skillNeighbour('corner', 'ArrowDown'), null);
  assert.equal(skillNeighbour('stepback', 'ArrowLeft', 'right'), 'corner');
  assert.equal(skillNeighbour('euro', 'ArrowUp', 'right'), 'corner');
  assert.equal(skillNeighbour('corner', 'ArrowUp', 'right'), null);
  assert.equal(skillNeighbour('corner', 'ArrowLeft', 'right'), null);
  assert.equal(
    skillNeighbour('corner', 'ArrowUp', 'sideways'),
    'stepback',
    'an unknown axis is the upward one',
  );
});
test('the markup is well formed in every state: no attribute runs into the one before it', () => {
  const states = [
    s => s,
    s => {
      s.tokens = 0;
    },
    s => selectSkill('alley', s),
    s => {
      s.skills = [...KEYS];
    },
  ];
  for (const set of states) {
    const s = game();
    set(s);
    // The drawings are checked by their own tests (tests/drawings.test.js).
    const html = skillTreeCard(s).replace(/<svg class="ka[\s\S]*?<\/svg>/g, '');
    assert.doesNotMatch(html, /"[a-z][a-z-]*=/, 'a space between attributes');
    assert.doesNotMatch(html, /<[a-z][a-z0-9]*[a-z-]+="/, 'a space after the tag name');
    assert.equal(count(html, '<button'), count(html, '</button>'));
    assert.equal(count(html, '<span'), count(html, '</span>'));
    // Every id is used once, so labels and descriptions point at one element.
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length, 'ids are unique');
    for (const [, refs] of html.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g))
      for (const id of refs.split(' ')) assert.ok(ids.includes(id), `#${id} exists`);
  }
});
test('gear and the skill tree are separate shop tabs', () => {
  const html = gearBody(game(), 0);
  assert.ok(html.includes('gear-loadout') && html.includes('gear-shop-heading'));
  assert.ok(!html.includes('skill-tree'));
});
test('the skill tree renders in every language without missing keys', async () => {
  const s = game();
  E.unlockSkill(s, 'corner');
  const english = skillTreeCard(s),
    en = { hold: t('skills.hold'), soon: t('skills.moreSoon') },
    note = h => h.match(/<p class="st-note">([^<]*)/)[1];
  for (const { code } of LANGUAGES) {
    await setLanguage(code, { persist: false });
    for (const k of [null, 'stepback', 'fadeaway', 'corner']) {
      selectSkill(k, s);
      const html = skillTreeCard(s);
      assert.doesNotMatch(html, /skills\.|shot\.|office\.|tactic\.|scorebug\.|\{\{/, `${code} ${k}`);
    }
    // What the button shows is in the name a screen reader or voice control hears.
    const aria = t('skills.holdAria', { move: t('shot.stepback'), cost: formatNumber(250) });
    assert.ok(aria.includes(t('skills.hold')), `${code}: the hold label is in its name`);
    if (code !== 'en') {
      const html = skillTreeCard(s);
      assert.notEqual(note(html), note(english), `${code} note is translated`);
      selectSkill('stepback', s);
      assert.ok(
        !label(skillTreeCard(s), 'stepback').includes('Ready to unlock'),
        `${code} state is translated`,
      );
      const open = skillTreeCard(s);
      assert.match(open, /data-hold="skill-unlock" data-key="stepback"/);
      assert.ok(!open.includes(en.hold), `${code} hold label is translated`);
      assert.ok(!open.includes(en.soon), `${code} placeholder is translated`);
    }
  }
  await setLanguage('en', { persist: false });
});
test('the tree is one Tab stop: only the selected move is tabbable, and the panel is a labelled region', () => {
  const s = game();
  selectSkill('dunk', s);
  const html = skillTreeCard(s);
  for (const k of KEYS) assert.match(nodeHtml(html, k), new RegExp(`tabindex="${k === 'dunk' ? 0 : -1}"`), k);
  assert.match(html, /<div class="st-detail[^"]*" role="region" aria-labelledby="st-detail-name"[^>]*>/);
  assert.match(html, /<h3 class="st-detail-name" id="st-detail-name">/);
  assert.doesNotMatch(html, /<aside/);
});
test('a picked move belongs to its own game: a new season starts on its first move you can unlock', () => {
  const a = game();
  selectSkill('dunk', a);
  assert.equal(selectedSkill(a), 'dunk');
  const b = game();
  assert.equal(selectedSkill(b), 'corner');
  assert.equal(selectedSkill(a), 'dunk');
});
test('the panel always says what a move requires: the move before it, or nothing', () => {
  const s = game(),
    req = h => detail(h).match(/<li class="st-fact st-req[^"]*">[\s\S]*?<\/li>/)[0];
  // Tier 1: nothing, and that is met.
  assert.equal(
    req(skillTreeCard(s)).replace(/<svg[\s\S]*?<\/svg>/, '<svg/>'),
    `<li class="st-fact st-req met"><svg/>${t('skills.requiresNone')}</li>`,
  );
  // A locked move: the move it needs, with no tick.
  selectSkill('stepback', s);
  assert.equal(
    req(skillTreeCard(s)),
    `<li class="st-fact st-req">${t('skills.requires', { move: t('shot.corner') })}</li>`,
  );
  // Known, ready and blocked moves all keep the line.
  E.unlockSkill(s, 'corner');
  for (const k of ['corner', 'stepback']) {
    selectSkill(k, s);
    assert.match(req(skillTreeCard(s)), /class="st-fact st-req met"/, k);
  }
  s.tokens = 0;
  selectSkill('stepback', s);
  assert.ok(req(skillTreeCard(s)).includes(t('skills.requires', { move: t('shot.corner') })), 'blocked');
});
test('the panel’s note is one sentence on why every move helps, not the whole introduction', () => {
  const d = detail(skillTreeCard(game())),
    note = d.match(/<p class="st-note">([^<]*)<\/p>/)[1];
  assert.equal(note, t('skills.note'));
  assert.equal(note.match(/[.!?](\s|$)/g).length, 1, 'one sentence');
  assert.equal(t('skills.intro'), 'skills.intro', 'the long introduction is gone');
});
test('the phone’s sheet shows the selected move as a dialog’s content, sharing no id with the page', () => {
  const s = game();
  s.tokens = 100; // blocked, so the reason and the button that points at it are both there
  selectSkill('corner', s);
  const page = skillTreeCard(s),
    sheet = skillSheet(s),
    ids = h => [...h.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.match(sheet, /^<div class="st-detail blocked" data-branch="shooter" data-key="corner">/);
  assert.doesNotMatch(sheet, /role="region"|aria-labelledby/, 'the dialog is the landmark');
  // dialogs.js show() names the dialog after its <h1>.
  assert.ok(sheet.includes(`<h1 class="st-detail-name">${t('shot.corner')}</h1>`));
  assert.match(sheet, /<button class="st-hold"[^>]*aria-disabled="true" aria-describedby="st-sheet-why">/);
  assert.match(sheet, /<small class="st-why need-tokens" id="st-sheet-why">/);
  assert.deepEqual(
    ids(sheet).filter(id => ids(page).includes(id)),
    [],
    'no id is in both',
  );
  assert.equal(new Set(ids(sheet)).size, ids(sheet).length, 'and the sheet’s own are unique');
  // The same facts as the page's panel.
  for (const piece of [t('skills.hint.corner'), t('skills.note'), t('skills.requiresNone'), t('skills.hold')])
    assert.ok(sheet.includes(piece), piece);
  E.unlockSkill(Object.assign(s, { tokens: 500 }), 'corner');
  assert.match(skillSheet(s), /<p class="st-state owned">/);
  assert.doesNotMatch(skillSheet(s), /data-hold/);
});
test('the lanes sit in one wrapper, in tree order, before the base plate', () => {
  const html = skillTreeCard(game()),
    lanes = html.match(/<div class="st-lanes">[\s\S]*?<!--\/lanes-->/);
  assert.ok(lanes, 'the wrapper');
  // the room the lanes are given, and inside it the box a laptop fits them to (skills.full.css)
  assert.match(lanes[0], /^<div class="st-lanes"><div class="st-lanes-box"><div class="st-lane" /);
  assert.match(lanes[0], /<!--\/post--><\/div><\/div><!--\/lanes-->$/);
  assert.equal(count(lanes[0], '<div class="st-lane"'), Object.keys(SKILL_TREE).length);
  assert.match(html, /<!--\/lanes-->\s*<div class="st-base"/, 'the base plate comes after it, outside');
});
test('the panel shows how far its lane has come and the move the selected one leads to', () => {
  const s = game(),
    more = h => {
      const m = detail(h).match(/<div class="st-more">[\s\S]*?<!--\/more-->/);
      assert.ok(m, 'the panel’s extra block');
      return m[0];
    },
    meter = block => block.match(/<p class="st-meter">[\s\S]*?<\/p>/)[0];
  // Tier 1 of the Shooter lane, nothing learned: no segment lit, and the next tier is a button that selects it.
  let m = more(skillTreeCard(s));
  assert.ok(meter(m).includes(t('skills.branch.shooter')));
  assert.ok(meter(m).includes(t('skills.progressN', { n: 0, total: 3 })));
  assert.equal(count(meter(m), '<i'), 3);
  assert.equal(count(meter(m), 'class="on"'), 0);
  const leads = m.match(/<button class="st-leads[^"]*"[\s\S]*?<\/button>/)[0];
  assert.match(leads, /^<button class="st-leads locked" data-action="skill-select" data-key="stepback" /);
  assert.ok(leads.includes(t('skills.leadsTo')) && leads.includes(t('shot.stepback')));
  assert.ok(leads.includes(formatNumber(SKILL_TREE.shooter[1].cost)), 'with its cost');
  // Its name says where it leads and, as on the tree, the move's state and cost in words.
  const stepback = t('skills.nodeLabel', {
    move: t('shot.stepback'),
    state: t('skills.needs', { move: t('shot.corner') }),
    cost: t('skills.cost', { cost: formatNumber(SKILL_TREE.shooter[1].cost) }),
  });
  assert.ok(leads.includes(`aria-label="${t('skills.leadsTo')}: ${stepback}"`), leads);
  assert.match(
    meter(m),
    /<\/b> <span class="st-meter-segs" aria-hidden="true">.*<\/span> <span>/,
    'read as words',
  );
  // One move learned: one segment, and the next move is ready.
  E.unlockSkill(s, 'corner');
  selectSkill('corner', s);
  m = more(skillTreeCard(s));
  assert.ok(meter(m).includes(t('skills.progressN', { n: 1, total: 3 })));
  assert.equal(count(meter(m), 'class="on"'), 1);
  assert.ok(meter(m).includes('<i class="on" data-key="corner"></i><i data-key="stepback"></i>'), 'by move');
  assert.match(m, /<button class="st-leads open" data-action="skill-select" data-key="stepback" /);
  // A lane's last move leads nowhere, and says so; the short lane says more is coming.
  selectSkill('fadeaway', s);
  m = more(skillTreeCard(s));
  assert.doesNotMatch(m, /<button/);
  assert.ok(m.includes(`<p class="st-leads none">${t('skills.laneEnd')}</p>`));
  selectSkill('spin', s);
  m = more(skillTreeCard(s));
  assert.ok(m.includes(`<p class="st-leads none">${t('skills.moreSoon')}</p>`));
  assert.ok(meter(m).includes(t('skills.progressN', { n: 0, total: 2 })));
});
test('the phone’s sheet keeps to the move: no lane meter and no next move', () => {
  const sheet = skillSheet(game());
  assert.doesNotMatch(sheet, /st-more|st-leads|st-meter/);
});
