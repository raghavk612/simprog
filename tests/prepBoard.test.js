import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { t, formatDate } from '../src/i18n/index.js';
import { PREP, planEffects } from '../src/prepPlan.js';
import {
  boardModel,
  boardHtml,
  HINT_ID,
  gameLine,
  runFigures,
  runChanges,
  weekDoneHtml,
  cardPreview,
} from '../src/ui/views/prepBoard.js';
import { parsePreview, ghostClip } from '../src/ui/preview.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
// A new season after the first break: three open days.
const week = () => {
  const s = E.createGame(data, 'Board', 'standard', 7);
  E.autoLineup(s);
  E.endBreak(s);
  return s;
};
// The same save on a schedule of `games` games: by default the length its level is balanced on (GRADES.games), where a
// practice's figures are the plan's own. The real schedule's length changes with the data, and seasonScale scales
// what adds up to it.
const balanced = (s, games = E.GRADES.games[s.level]) => ({
  ...s,
  schedule: Array.from({ length: games }, (_, i) => s.schedule[i % s.schedule.length]),
});
const ctx = {
  opp: 'Bothell',
  run: null,
  last: null,
  hero: '<button class="primary" data-action="practice-start">Run</button>',
};
const day = (h, n) => new RegExp(`<button class="pb-day[^>]*data-day="${n}"[^>]*>`).exec(h)[0];
const card = (h, key) => new RegExp(`<button class="pb-card[^>]*data-plan="${key}"[^>]*>`).exec(h)[0];

test('a new week: three open days, the first marked next, eight sessions numbered 1–8 in Prep’s order', () => {
  const m = boardModel(week(), [null, null, null]);
  assert.deepEqual(
    m.days.map(d => d.state),
    ['next', 'open', 'open'],
  );
  assert.deepEqual(
    m.sessions.map(x => [x.key, x.n]),
    PREP.map((k, i) => [k, i + 1]),
  );
});
test('a placed card shows its day, and its effects move the totals and the energy after the week', () => {
  const s = week(),
    m = boardModel(s, ['recovery', null, null]);
  assert.equal(m.sessions.find(x => x.key === 'recovery').played, 1);
  assert.equal(
    m.energy.after,
    Math.min(100, m.energy.now + planEffects(s, 'recovery').find(c => c.k === 'energy').v),
  );
});
test('days used this week show as done or ran; a locked day says why', () => {
  const s = week(),
    none = [null, null, null];
  s.actions = 1;
  assert.deepEqual(
    boardModel(s, none).days.map(d => d.state),
    ['done', 'done', 'next'],
  );
  const ran = boardModel(s, none, { last: { week: s.week, ran: ['shooting', 'film'], missed: [] } });
  assert.deepEqual(
    ran.days.slice(0, 2).map(d => [d.state, d.key]),
    [
      ['ran', 'shooting'],
      ['ran', 'film'],
    ],
  );
  assert.deepEqual(boardModel({ ...s, finished: true }, none).days[2], {
    n: 3,
    state: 'locked',
    key: null,
    reason: { key: 'prep.seasonOver' },
  });
  const live = week();
  E.startMatch(live);
  assert.deepEqual(boardModel(live, none).days[0].reason, { key: 'notify.finishFirst' });
});
test('a blocked session carries its reason and cannot be played', () => {
  const s = week();
  s.scouted = true;
  assert.deepEqual(boardModel(s, [null, null, null]).sessions.find(x => x.key === 'film').block, {
    key: 'prep.filmDone',
  });
  assert.match(boardHtml(s, [null, null, null], ctx), /data-plan="film"[^>]*aria-disabled="true"/);
});
test('the lessons still find the board', () => {
  const h = boardHtml(week(), [null, null, null], ctx);
  for (const sel of [
    'class="[^"]*prep-list',
    'class="[^"]*prep-side',
    'prep-row[^"]*" data-row="film"',
    'data-plan="shooting" aria-pressed="false"',
    'data-action="practice-start"',
  ])
    assert.match(h, new RegExp(sel));
});
test('Week complete lists the real changes and leaves out zeros', () => {
  assert.deepEqual(
    runChanges(
      { energy: 80, skill: 70, morale: 60, chem: 50, gpa: 3, tokens: 900, fans: 10 },
      { energy: 70, skill: 73, morale: 60, chem: 51, gpa: 3, tokens: 900, fans: 10 },
    ),
    [
      { k: 'energy', v: -10 },
      { k: 'skill', v: 3 },
      { k: 'chem', v: 1 },
    ],
  );
});

// ---- Beyond the brief's six: the rest of what the model and the markup promise ----

test('a gap is allowed: the next open day is the first empty one, wherever the cards are', () => {
  const m = boardModel(week(), [null, 'shooting', null]);
  assert.deepEqual(
    m.days.map(d => [d.state, d.key]),
    [
      ['next', null],
      ['filled', 'shooting'],
      ['open', null],
    ],
  );
  assert.equal(m.used, 0);
  assert.equal(m.full, false);
  assert.equal(boardModel(week(), ['shooting', 'film', 'bond']).full, true);
});
test('the totals sum every placed card, and the energy after the week stays between 0 and 100', () => {
  const s = week(),
    m = boardModel(s, ['shooting', 'fundraise', 'film']);
  const sum = k =>
    ['shooting', 'fundraise', 'film']
      .flatMap(key => planEffects(s, key))
      .filter(c => c.k === k)
      .reduce((a, c) => a + c.v, 0);
  assert.deepEqual(m.totals, {
    skill: sum('skill'),
    morale: sum('morale'),
    chem: sum('chem'),
    gpa: sum('gpa'),
    tokens: sum('tokens'),
    fans: sum('fans'),
  });
  assert.equal(m.energy.after, Math.max(0, Math.min(100, m.energy.now + sum('energy'))));
  for (const p of s.players) p.energy = 2;
  const low = boardModel(s, ['shooting', 'defense', 'fundraise']);
  assert.equal(low.energy.after, 0, 'never under 0');
  for (const p of s.players) p.energy = 99;
  assert.equal(boardModel(s, ['recovery', 'bond', 'study']).energy.after, 100, 'never over 100');
});
test('the board is locked during a game and after the season, and no session can be played then', () => {
  const live = week();
  E.startMatch(live);
  const m = boardModel(live, [null, null, null]);
  assert.equal(m.locked, true);
  assert.deepEqual(
    m.days.map(d => d.state),
    ['locked', 'locked', 'locked'],
  );
  const h = boardHtml(live, [null, null, null], ctx);
  for (const k of PREP) assert.match(card(h, k), /aria-disabled="true"/, k);
  assert.equal(boardModel(week(), [null, null, null]).locked, false);
});
test('while the week runs, the drill on screen lights its day and a passed one shows as ran', () => {
  const s = week(),
    slots = ['shooting', 'film', null];
  const m = boardModel(s, slots, { run: { used: 0, now: 'film', passed: ['shooting'] } });
  assert.deepEqual(
    m.days.map(d => [d.state, d.key]),
    [
      ['ran', 'shooting'],
      ['running', 'film'],
      ['open', null],
    ],
  );
  assert.equal(m.locked, true, 'nothing is played or taken back mid-run');
  // the passed session's effects are already in the season, so they are not counted again
  assert.equal(m.totals.skill, 0);
  s.actions = 2; // the engine has spent the first day: the board still shows the week as it was planned
  assert.deepEqual(
    boardModel(s, slots, { run: { used: 0, now: 'film', passed: ['shooting'] } }).days.map(d => d.state),
    ['ran', 'running', 'open'],
  );
});
test('a run from another week is not shown on this week’s days', () => {
  const s = week();
  s.actions = 2;
  const m = boardModel(s, [null, null, null], { last: { week: s.week + 1, ran: ['shooting'], missed: [] } });
  assert.deepEqual(m.days[0], { n: 1, state: 'done', key: null, reason: null });
});
test('the real figures are what the season holds, and their changes are rounded like the chips', () => {
  const s = week(),
    before = runFigures(s);
  assert.deepEqual(Object.keys(before), ['energy', 'skill', 'morale', 'chem', 'gpa', 'tokens', 'fans']);
  assert.equal(before.tokens, s.tokens);
  assert.equal(before.fans, s.fans);
  E.talk(s, 'fundraise');
  const changes = runChanges(before, runFigures(s));
  assert.deepEqual(
    changes.filter(c => ['tokens', 'fans'].includes(c.k)),
    [
      { k: 'tokens', v: E.CLINIC.tokens },
      { k: 'fans', v: E.CLINIC.fans },
    ],
  );
  assert.ok(changes.find(c => c.k === 'energy').v < 0, 'the clinic tires the rotation');
  assert.deepEqual(runChanges({ ...before, gpa: 3.1 }, { ...before, gpa: 3.13 }), [{ k: 'gpa', v: 0.03 }]);
});

test('a day is one button: an empty one says so, a filled one names its session and takes it back', () => {
  const h = boardHtml(week(), ['shooting', null, null], ctx);
  assert.equal((h.match(/<button class="pb-day/g) || []).length, 3);
  const name = t('plan.shooting.name');
  assert.ok(day(h, 1).includes(`aria-label="${t('prep.dayAria', { n: 1, name })}"`), day(h, 1));
  assert.match(day(h, 1), /class="pb-day filled"/);
  assert.match(day(h, 1), /data-action="plan-day"/);
  assert.doesNotMatch(day(h, 1), /aria-disabled/);
  assert.ok(day(h, 2).includes(`aria-label="${t('prep.dayEmptyAria', { n: 2 })}"`), day(h, 2));
  assert.match(day(h, 2), /class="pb-day next"/);
  assert.match(day(h, 2), /aria-disabled="true"/, 'an empty day has nothing to take back');
  assert.match(day(h, 3), /class="pb-day open"/);
});
test('a played card is pressed and shows its day; every card carries its drawing, key number and effects', () => {
  const s = balanced(week()),
    h = boardHtml(s, ['shooting', null, null], ctx);
  assert.match(card(h, 'shooting'), /data-plan="shooting" aria-pressed="true"/);
  assert.match(h, new RegExp(`<li class="prep-row played" data-row="shooting"`));
  assert.ok(h.includes(`<span class="pb-tag">${t('prep.day', { n: 1 })}</span>`));
  PREP.forEach((k, i) => {
    assert.match(card(h, k), new RegExp(`aria-keyshortcuts="${i + 1}"`), k);
    assert.match(card(h, k), new RegExp(`style="--ses:var\\(--ses-${k}\\)"`), k);
  });
  assert.equal(
    (h.match(/class="ka-art ka-art-sessions/g) || []).length,
    PREP.length + 1,
    'and the filled day',
  );
  assert.match(h, /<span class="chip good">\+3 skill<\/span>/);
  // a season one game longer scales the gain (3 × 17/18): the card, its preview and the week's total show it to a
  // tenth, as the engine keeps it
  const longer = balanced(week(), E.GRADES.games.jv + 1),
    lh = boardHtml(longer, ['shooting', null, null], ctx);
  assert.match(lh, /<span class="chip good">\+2\.8 skill<\/span>/);
  assert.doesNotMatch(lh, /2\.83/);
  assert.equal(boardModel(longer, ['shooting', 'shooting', null]).totals.skill, 5.6);
  assert.ok(h.includes('Learn how Bothell plays.'), 'the film names the opponent');
});
test('a blocked card shows its reason in place of its line, and the opponent’s name is escaped', () => {
  const s = week();
  s.tokens = 0;
  const h = boardHtml(s, [null, null, null], { ...ctx, opp: '<b>Kings</b>' });
  const need = t('office.needTokens', { n: E.filmCost(s) });
  assert.ok(h.includes(`<span class="pb-line pb-why">${need}</span>`), need);
  assert.ok(!h.includes('<b>Kings</b>'));
});
test('the meters: the energy before and after with its bar, and each total with its direction', () => {
  const s = week(),
    m = boardModel(s, ['shooting', null, null]),
    h = boardHtml(s, ['shooting', null, null], ctx);
  assert.match(h, new RegExp(`<b class="pb-to down" data-count="energy">${m.energy.after}</b>`));
  assert.match(h, /<div class="pb-total up" data-k="skill">/);
  assert.match(h, /<div class="pb-total down" data-k="gpa">/);
  assert.match(h, /<div class="pb-total zero" data-k="tokens">/);
  assert.match(
    h,
    new RegExp(
      `data-k="tokens">[\\s\\S]*?<b class="pb-none" data-count="tokens"><span aria-hidden="true">—</span><span class="sr-only">${t('prep.noChange')}</span></b>`,
    ),
    'a total nothing changes is a dash, never a zero',
  );
  assert.doesNotMatch(h, /<b data-count="tokens">0<\/b>/);
  assert.match(h, /<b data-count="gpa">0\.03<\/b>/, 'GPA keeps two decimals');
  assert.match(
    h,
    new RegExp(`class="pb-bar-base" style="transform:scaleX\\(${(m.energy.after / 100).toFixed(3)}\\)"`),
  );
  assert.match(h, /class="pb-bar-delta pb-loss"/);
  const flat = boardHtml(s, [null, null, null], ctx);
  assert.match(flat, /<b class="pb-to" data-count="energy">/);
  assert.doesNotMatch(flat, /pb-bar-delta pb-(loss|gain)/);
});
test('the hint says what to do next: play a card, take one back, or that the week is used', () => {
  const s = week();
  const empty = boardHtml(s, [null, null, null], ctx);
  assert.ok(
    empty.includes(`<span class="pb-hint-pointer">${t('prep.hintPlay', { n: 1 })}</span>`),
    'for a mouse and keys',
  );
  assert.ok(
    empty.includes(`<span class="pb-hint-touch">${t('prep.hintTouch')}</span>`),
    'and for a finger: prep.css shows one of the two',
  );
  assert.notEqual(t('prep.hintTouch'), 'prep.hintTouch', 'the touch hint is a string');
  assert.ok(
    boardHtml(s, [null, 'film', null], ctx).includes(t('prep.hintPlanned', { n: 1, cap: 3 })),
    'the count is of the days still open this week',
  );
  s.actions = 0;
  assert.ok(boardHtml(s, [null, null, null], ctx).includes(t('prep.hintDone')));
});
test('the two one-click plans are offered only while they would add a card', () => {
  const s = week(),
    none = [null, null, null];
  const fresh = boardHtml(s, none, ctx);
  assert.match(fresh, /data-action="plan-suggest"/);
  assert.doesNotMatch(fresh, /data-action="plan-repeat"/, 'nothing ran last week');
  assert.doesNotMatch(
    boardHtml(s, ['shooting', 'film', 'bond'], ctx),
    /data-action="plan-(suggest|repeat)"/,
    'no open day',
  );
  // a week later, last week's sessions can be dealt again
  E.train(s, 'shooting');
  E.train(s, 'bond');
  E.train(s, 'recovery');
  E.autoLineup(s);
  E.startMatch(s);
  while (s.match) E.possession(s);
  assert.match(boardHtml(s, none, ctx), /data-action="plan-repeat"/);
  assert.match(
    boardHtml(s, ['shooting', 'bond', null], ctx),
    /data-action="plan-repeat"/,
    'it would still deal the third',
  );
  const live = week();
  E.startMatch(live);
  assert.doesNotMatch(boardHtml(live, none, ctx), /data-action="plan-(suggest|repeat)"/, 'locked');
});
test('Week complete says how many sessions were played and lists the changes; a week with none says so', () => {
  const done = weekDoneHtml({
    played: 2,
    missed: 1,
    changes: [
      { k: 'energy', v: -10 },
      { k: 'skill', v: 3 },
    ],
    next: '<button class="primary" data-action="close">Continue</button>',
  });
  assert.ok(done.includes(t('prep.weekDone')));
  assert.ok(done.includes(t('prep.playedMany', { n: 2 })));
  assert.ok(done.includes(t('practice.doneMissed')));
  assert.match(done, /<span class="chip bad">−10 energy<\/span><span class="chip good">\+3 skill<\/span>/);
  assert.match(done, /role="status"/);
  assert.ok(weekDoneHtml({ played: 1, missed: 0, changes: [], next: '' }).includes(t('prep.playedOne')));
  const none = weekDoneHtml({ played: 0, missed: 2, changes: [], next: '' });
  assert.ok(none.includes(t('practice.titleNone')));
  assert.ok(none.includes(t('practice.doneNone')));
  assert.ok(!none.includes(t('prep.weekDone')));
});

test('the header’s sub-line says at or vs the opponent and the game’s date, escaped', () => {
  const away = gameLine({ opponent: 'Bothell', home: false, date: '12/1/2026' });
  assert.equal(away, `${t('data.at')} Bothell · ${formatDate('12/1/2026')}`);
  assert.match(away, /^at Bothell · Dec 1, 2026$/);
  const home = gameLine({ opponent: 'A&M <b>', home: true, date: '12/4/2026' });
  assert.equal(home, `${t('data.vs')} A&amp;M &lt;b&gt; · ${formatDate('12/4/2026')}`);
});
test('the keys tag is decorative, and is left out while the board is locked', () => {
  const s = week(),
    tag = `<span class="pb-keys" aria-hidden="true">${t('prep.keys')}</span>`;
  assert.equal(t('prep.keys'), 'Keys 1–8');
  assert.ok(boardHtml(s, [null, null, null], ctx).includes(tag), 'on an open board');
  s.match = {};
  const locked = boardHtml(s, [null, null, null], ctx);
  assert.ok(boardModel(s, [null, null, null]).locked, 'a game in progress locks the board');
  assert.ok(!locked.includes('pb-keys'), 'no keys while no card can be played');
});
test('the sessions keep their scroll across a redraw', () => {
  assert.match(boardHtml(week(), [null, null, null], ctx), /<ul class="pb-cards" data-keep-scroll>/);
});
test('a card that can be played carries what it would change, for the meters’ preview; others carry nothing', () => {
  const s = week(),
    m = boardModel(s, ['bond', null, null]),
    h = boardHtml(s, ['bond', null, null], ctx),
    shooting = m.sessions.find(x => x.key === 'shooting'),
    pv = parsePreview(cardPreview(shooting, m.energy.after)),
    fx = Object.fromEntries(planEffects(s, 'shooting').map(c => [c.k, c.v]));
  assert.equal(pv.skill, `+${fx.skill}`);
  assert.equal(pv.energy, `−${Math.abs(fx.energy)}`);
  assert.equal(
    pv.energyBar,
    ghostClip(m.energy.after, m.energy.after + fx.energy),
    'from where the plan leaves it',
  );
  assert.match(card(h, 'shooting'), /data-pv-src="\{[^"]+\}"/);
  assert.doesNotMatch(card(h, 'bond'), /data-pv-src/, 'a card already in a day');
  s.tokens = 0;
  assert.doesNotMatch(card(boardHtml(s, [null, null, null], ctx), 'film'), /data-pv-src/, 'a blocked card');
  s.match = { possession: 1 };
  assert.doesNotMatch(boardHtml(s, [null, null, null], ctx), /data-pv-src/, 'a locked board');
  // every figure has its slot, and the energy bar its ghost
  for (const k of ['energy', 'skill', 'morale', 'chem', 'gpa', 'tokens', 'fans'])
    assert.ok(h.includes(`data-pv-slot="${k}" aria-hidden="true"`), k);
  assert.match(h, /class="pb-bar-ghost ghost-stripes" data-pv-slot="energyBar" data-pv-as="clip-path"/);
  assert.match(h, /<div class="pb[^"]*" data-pv-scope>/);
});
test('with nothing placed the board says so (it lights where to act); a placed card or a locked board does not', () => {
  const s = week();
  assert.equal(boardModel(s, [null, null, null]).empty, true);
  assert.match(boardHtml(s, [null, null, null], ctx), /<div class="pb pb-empty"/);
  assert.equal(boardModel(s, ['bond', null, null]).empty, false);
  s.actions = 0;
  assert.equal(boardModel(s, [null, null, null]).empty, false);
  const live = week();
  live.match = { possession: 1 };
  assert.equal(boardModel(live, [null, null, null]).empty, false);
});
test('the week ends in the game: the opponent and the energy the plan tips off at, red with its word when low', () => {
  const s = week(),
    game = E.opponent(s),
    h = boardHtml(s, [null, null, null], ctx),
    plate = /<div class="pb-game[^"]*">[\s\S]*?<\/div>/.exec(h)[0];
  assert.ok(plate.includes(game.opponent));
  assert.ok(plate.includes(`<b>${boardModel(s, [null, null, null]).energy.after}</b>`));
  assert.doesNotMatch(plate, /pb-game low/);
  for (const p of s.players) p.energy = 30;
  const tired = boardHtml(s, ['shooting', null, null], ctx);
  assert.match(tired, /<div class="pb-game low">/);
  assert.match(/<div class="pb-game low">[\s\S]*?<\/div>/.exec(tired)[0], /<em>[^<]+<\/em>/);
});
test('the foot: the hero with the hint as its one line, then the small plates', () => {
  const s = week(),
    h = boardHtml(s, [null, null, null], {
      ...ctx,
      more: '<button class="secondary small prep-go">Go</button>',
    }),
    foot = h.slice(h.indexOf('<div class="pb-foot">'));
  assert.match(
    foot,
    /^<div class="pb-foot"><div class="page-action pb-hero"><button class="primary"[^>]*>Run<\/button><p class="pb-hint" id="pb-hint">/,
  );
  assert.ok(foot.indexOf('pb-hint') < foot.indexOf('class="pb-more"'));
  assert.ok(foot.indexOf('plan-suggest') < foot.indexOf('prep-go'), 'the one-click plans, then the rest');
  assert.equal(h.match(/class="primary/g).length, 1);
});

// ---- Fix round 1 ----
test('when another step is the hero its line says that step comes first, never how to play a card', () => {
  const s = week(),
    none = [null, null, null],
    step = boardHtml(s, none, { ...ctx, stepFirst: true }),
    line = h => /<p class="pb-hint" id="pb-hint">([\s\S]*?)<\/p>/.exec(h)[1];
  assert.equal(line(step), t('prep.afterStep'));
  assert.ok(!step.includes(t('prep.hintPlay', { n: 1 })) && !step.includes(t('prep.hintTouch')));
  assert.ok(
    line(boardHtml(s, none, ctx)).includes(t('prep.hintPlay', { n: 1 })),
    'Run the week keeps the hint',
  );
  // a locked board's reason agrees with the step, so it stays
  const live = week();
  live.match = { possession: 1 };
  assert.equal(line(boardHtml(live, none, { ...ctx, stepFirst: true })), t('notify.finishFirst'));
});
test('a phone squares Day 3\u2019s end only when the game plate follows it: with none, Day 3 is the last child already', () => {
  const css = fs.readFileSync(new URL('../src/ui/css/prep.compact.css', import.meta.url), 'utf8'),
    rules = [...css.matchAll(/([^{}]*nth-last-child\(2\)[^{}]*)\{/g)].map(m => m[1].trim());
  assert.ok(rules.length > 0);
  for (const sel of rules)
    assert.match(sel, /\.pb-days:has\(> \.pb-game\) > \.pb-day:nth-last-child\(2\)/, sel);
  const over = week();
  over.finished = true;
  assert.doesNotMatch(
    boardHtml(over, [null, null, null], ctx),
    /class="pb-game/,
    'a finished season has no game plate',
  );
});
test('the hero is described by the hint only when the hint is drawn: no id that is not in the page', () => {
  // the hero as screens/prep.js builds it: it is told the line's id, or '' when there is no line
  const hero = by => `<button class="primary" disabled${by ? ` aria-describedby="${by}"` : ''}>Run</button>`;
  const s = week();
  const withLine = boardHtml(s, [null, null, null], { ...ctx, hero });
  assert.match(withLine, new RegExp(`aria-describedby="${HINT_ID}"`));
  assert.match(withLine, new RegExp(`<p class="pb-hint" id="${HINT_ID}"`));
  // while the week runs the line is empty, so it is not drawn
  const running = boardHtml(s, ['shooting', 'film', null], {
    ...ctx,
    hero,
    run: { used: 0, now: 'film', passed: ['shooting'] },
  });
  assert.doesNotMatch(running, new RegExp(`id="${HINT_ID}"`), 'no line');
  assert.doesNotMatch(running, /aria-describedby="pb-hint"/, 'so nothing points at it');
});
