// Game day before tip-off, as markup: the matchup slab, the tale of the tape, the starting five and the game plan
// (src/ui/views/gameday.js). The screen (src/ui/screens/game.js) passes in what needs the browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { t, formatDate, formatNumber } from '../src/i18n/index.js';
import { tv } from '../src/narrative.js';
import { energyLevel, moraleLevel, matchupLevel, strengthLevel } from '../src/teamLabels.js';
import { readyFigures } from '../src/ui/pageHead.js';
import { tapeRows, gamedayHtml } from '../src/ui/views/gameday.js';
import { planSlots } from '../src/ui/views/tipoff.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
// The first week of a season, the break ended: at Bothell, unscouted, three prep days left.
const week = () => {
  const s = E.createGame(data, 'Gameday', 'standard', 7);
  E.autoLineup(s);
  E.endBreak(s);
  return s;
};
const STAGE = '<div id="arena" class="game-arena"></div>',
  ACTION =
    '<div class="page-action"><button class="primary" data-action="start-match">Tip off</button></div>';
const ctx = (over = {}) => ({
  avatar: () => '<svg class="portrait"></svg>',
  crest: '/images/opponents/bothell.png',
  crestText: 'BOT',
  kangsLogo: '/images/kangs-logo-white.png',
  record: '3–1',
  stage: STAGE,
  action: ACTION,
  pick: { tactic: 'balanced', pace: 'steady' },
  arrive: false,
  ...over,
});
const re = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const plan = (h, key) => new RegExp(`<button class="gd-plan"[^>]*data-key="${key}"[^>]*>`).exec(h)[0];
const pressed = h =>
  [...h.matchAll(/<button class="gd-plan"[^>]*>/g)].flatMap(([b]) =>
    b.includes('aria-pressed="true"') ? [/data-key="(\w+)"/.exec(b)[1]] : [],
  );
const row = (rows, id) => rows.find(r => r.id === id);
// The words a screen reader would be given: the markup without its tags.
const words = h => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the matchup names both teams, the record, the strength and the game line', () => {
  const s = week(),
    o = E.opponent(s),
    h = gamedayHtml(s, ctx());
  assert.match(h, new RegExp(`<h1[^>]*tabindex="-1"[^>]*>${re(t('game.vs', { opp: 'Bothell' }))}</h1>`));
  assert.ok(h.includes('ka-key-pages-gameday'), 'the slab’s drawing');
  assert.ok(h.includes('src="/images/kangs-logo-white.png"'), 'the Kangs crest');
  assert.ok(h.includes('src="/images/opponents/bothell.png"'), 'the opponent’s crest');
  assert.ok(!h.includes('gd-crest-text'), 'no letters beside a crest');
  const text = words(h);
  assert.ok(text.includes('3–1'), 'the record');
  assert.ok(text.includes(formatNumber(Math.round(o.rating))), 'the strength');
  assert.ok(text.includes(t(`game.strengthLevel.${strengthLevel(o.rating)}`)), 'and its level');
  assert.ok(text.includes(t('game.awayGame')), 'away');
  for (const part of [
    t('landing.nextGame', { n: 1, total: s.schedule.length }),
    tv(o.type),
    formatDate(o.date),
    o.time,
    o.venue,
  ])
    assert.ok(text.includes(part), `the game line has ${part}`);
  assert.ok(h.includes(STAGE), 'the gym stays in the page');
  assert.ok(h.includes(ACTION), 'and the way forward');
});
test('an opponent without a crest shows its letters, and a home game says so', () => {
  const s = week();
  s.schedule[s.week] = { ...s.schedule[s.week], home: true };
  const h = gamedayHtml(s, ctx({ crest: null, crestText: 'MI' }));
  assert.match(h, /<span class="gd-crest-text">MI<\/span>/);
  assert.ok(!h.includes('/images/opponents/'));
  assert.ok(words(h).includes(t('game.homeGame')));
});
test('the crests slide in only on arrival', () => {
  const s = week();
  assert.ok(gamedayHtml(s, ctx({ arrive: true })).includes('gd-arrive'));
  assert.ok(!gamedayHtml(s, ctx()).includes('gd-arrive'));
});

test('the tape shows the model’s figures: skill against strength with the odds word, energy, morale, chemistry', () => {
  const s = week(),
    M = E.modelSnapshot(s),
    ready = readyFigures(s),
    rows = tapeRows(s),
    h = gamedayHtml(s, ctx());
  assert.deepEqual(
    rows.map(r => r.id),
    ['skill', 'energy', 'morale', 'chem', 'style', 'travel', 'timeouts', 'mods'],
  );
  assert.deepEqual(row(rows, 'skill'), {
    id: 'skill',
    us: Math.round(M.skill),
    them: Math.round(M.rating),
    odds: matchupLevel(M.skill, M.rating),
  });
  assert.deepEqual(row(rows, 'energy'), {
    id: 'energy',
    value: ready.energy,
    level: energyLevel(ready.energy),
  });
  assert.deepEqual(row(rows, 'morale'), {
    id: 'morale',
    value: ready.morale,
    level: moraleLevel(ready.morale),
  });
  assert.deepEqual(row(rows, 'chem'), { id: 'chem', value: Math.round(M.chem) });
  assert.deepEqual(row(rows, 'travel'), { id: 'travel', away: true, cost: E.tipoffPreview(s).travel });
  assert.deepEqual(row(rows, 'timeouts'), { id: 'timeouts', n: E.TIMEOUTS });
  assert.deepEqual(row(rows, 'mods'), { id: 'mods', chips: [] });
  const tape = words(/<section class="card gd-ready"[\s\S]*?<\/section>/.exec(h)[0]);
  for (const part of [
    t('game.teamSkill'),
    formatNumber(Math.round(M.skill)),
    formatNumber(Math.round(M.rating)),
    t(`game.odds.${matchupLevel(M.skill, M.rating)}`),
    t('tipoff.energy'),
    formatNumber(ready.energy),
    t(`rv.energy.${energyLevel(ready.energy)}`),
    t('tipoff.morale'),
    formatNumber(ready.morale),
    t(`rv.morale.${moraleLevel(ready.morale)}`),
    t('metrics.chemistry'),
    formatNumber(Math.round(M.chem)),
    t('tipoff.travel', { n: E.tipoffPreview(s).travel }),
    t('tipoff.timeouts'),
  ])
    assert.ok(tape.includes(part), `the tape has ${part}`);
  assert.ok(!tape.includes(t('tipoff.mods')), 'no modifiers, so no heading for them');
});
test('next-game modifiers are in the figures and show as chips', () => {
  const s = week(),
    before = row(tapeRows(s), 'skill').them;
  s.nextMods = { oppRating: -4, morale: 3 };
  const rows = tapeRows(s),
    tape = words(/<section class="card gd-ready"[\s\S]*?<\/section>/.exec(gamedayHtml(s, ctx()))[0]);
  assert.equal(row(rows, 'skill').them, before - 4);
  assert.deepEqual(row(rows, 'mods').chips, [
    { k: 'oppRating', v: -4 },
    { k: 'morale', v: 3 },
  ]);
  assert.ok(tape.includes(t('tipoff.mods')));
  assert.ok(tape.includes(`−4 ${t('chip.oppRating')}`));
  assert.ok(tape.includes(`+3 ${t('chip.morale')}`));
});
test('with an opponent-strength modifier the slab and the tape show one strength, the model’s', () => {
  const s = week();
  // a level game on record rates the opponent 72 (E.opponentRating), near a level's edge, so the modifier crosses it
  s.schedule[s.week] = { ...s.schedule[s.week], points: 60, against: 60 };
  s.nextMods = { oppRating: -4 };
  const raw = Math.round(E.opponent(s).rating),
    model = Math.round(E.modelSnapshot(s).rating),
    h = gamedayHtml(s, ctx()),
    slab = words(/<div class="gd-team gd-them">[\s\S]*?<p class="gd-info">/.exec(h)[0]),
    theirs = words(/<b class="gd-them-n">[\s\S]*?<\/b>/.exec(h)[0]);
  assert.equal(raw, 72);
  assert.equal(model, raw - 4);
  assert.notEqual(strengthLevel(model), strengthLevel(raw), 'the two figures sit in different levels');
  assert.equal(row(tapeRows(s), 'skill').them, model);
  assert.ok(theirs.includes(formatNumber(model)), 'the tape has the model’s figure');
  assert.ok(slab.includes(formatNumber(model)), `the slab has it too (${slab})`);
  assert.ok(!slab.includes(formatNumber(raw)), 'and not the schedule’s');
  assert.ok(
    slab.includes(t(`game.strengthLevel.${strengthLevel(model)}`)),
    'with the level of the figure shown',
  );
  assert.ok(!slab.includes(t(`game.strengthLevel.${strengthLevel(raw)}`)));
});
test('unscouted: Not scouted with a way to Prep’s film while prep days remain; scouted: their style', () => {
  const s = week(),
    tape = h => /<section class="card gd-ready"[\s\S]*?<\/section>/.exec(h)[0];
  assert.deepEqual(row(tapeRows(s), 'style'), { id: 'style', unscouted: true, film: true });
  const open = tape(gamedayHtml(s, ctx()));
  assert.ok(words(open).includes(t('game.unscouted')));
  assert.match(open, /<button[^>]*data-view="practice"[^>]*>/);

  s.actions = 0;
  assert.deepEqual(row(tapeRows(s), 'style'), { id: 'style', unscouted: true, film: false });
  const spent = tape(gamedayHtml(s, ctx()));
  assert.ok(words(spent).includes(t('game.unscouted')));
  assert.ok(!spent.includes('data-view="practice"'), 'no prep day left, so no way to the film');

  s.scouted = true;
  assert.deepEqual(row(tapeRows(s), 'style'), { id: 'style', style: E.opponent(s).style });
  const known = tape(gamedayHtml(s, ctx()));
  assert.ok(words(known).includes(t(`style.${E.opponent(s).style}`)));
  assert.ok(!words(known).includes(t('game.unscouted')));
  assert.ok(!known.includes('data-view="practice"'));
});

test('Balanced and Steady are pressed by default; after a pick the picked cards are', () => {
  const s = week(),
    h = gamedayHtml(s, ctx());
  assert.deepEqual(pressed(h), ['balanced', 'steady']);
  assert.deepEqual(pressed(gamedayHtml(s, ctx({ pick: undefined }))), ['balanced', 'steady']);
  assert.deepEqual(pressed(gamedayHtml(s, ctx({ pick: { tactic: 'pressure', pace: 'fast' } }))), [
    'pressure',
    'fast',
  ]);
  for (const key of ['balanced', 'zone', 'pressure', 'perimeter']) {
    const b = plan(h, key);
    assert.ok(b.includes('data-action="gp-pick"') && b.includes('data-kind="tactic"'), key);
    assert.ok(h.includes(`ka-key-plans-${key}`), `${key}’s drawing`);
  }
  for (const key of ['steady', 'fast']) assert.ok(plan(h, key).includes('data-kind="pace"'), key);
});
test('a plan card’s name is its title, its line and its badge, so a line cut short is still read whole', () => {
  const s = week();
  s.scouted = true;
  const h = gamedayHtml(s, ctx()),
    badge = t('gameplan.counter', { style: t(`style.${E.opponent(s).style}`) }),
    label = b => /aria-label="([^"]*)"/.exec(b)[1];
  assert.equal(label(plan(h, 'fast')), `${t('pace.fast')}. ${t('gameplan.line.fast').replace(/\.$/, '')}`);
  assert.equal(
    label(plan(h, 'zone')),
    `${t('tactic.zone')}. ${t('gameplan.line.zone').replace(/\.$/, '')}. ${badge}`,
  );
});
test('only the scouted counter carries its badge', () => {
  const s = week(),
    badges = h => [...h.matchAll(/class="gd-plan-badge"/g)].length;
  assert.equal(badges(gamedayHtml(s, ctx())), 0, 'unscouted: no badge');
  s.scouted = true;
  const h = gamedayHtml(s, ctx()),
    counter = E.COUNTER[E.opponent(s).style],
    badge = t('gameplan.counter', { style: t(`style.${E.opponent(s).style}`) });
  assert.equal(badges(h), 1);
  const card = new RegExp(`<button class="gd-plan"[^>]*data-key="${counter}"[\\s\\S]*?</button>`).exec(h)[0];
  assert.ok(card.includes('gd-plan-badge') && card.includes(badge));
});

test('the five are the starters as small cards, with Adjust lineup beside them', () => {
  const s = week(),
    h = gamedayHtml(s, ctx()),
    five = /<section class="gd-five"[\s\S]*?<\/section>/.exec(h)[0],
    ids = [...five.matchAll(/<div class="pc pc-small[^"]*" data-id="([^"]+)" data-role="starter"/g)].map(
      m => m[1],
    );
  assert.deepEqual(
    ids,
    s.players.filter(p => p.starter).map(p => String(p.id)),
  );
  assert.ok(!five.includes('pc-stats') && !five.includes('pc-open'), 'no stats strip');
  assert.ok(five.includes('<svg class="portrait">'), 'the portrait comes from ctx.avatar');
  assert.match(five, /<button class="secondary[^"]*" data-action="rotation">/);
  assert.ok(!five.includes('pc-warn'));
});
test('a starter who can’t play carries the warning on his card', () => {
  const s = week(),
    hurt = s.players.find(p => p.starter);
  hurt.injury = 2;
  const five = /<section class="gd-five"[\s\S]*?<\/section>/.exec(gamedayHtml(s, ctx()))[0],
    card = new RegExp(`<div class="pc [^"]*" data-id="${hurt.id}"[\\s\\S]*?(?=<div class="pc |</ul>)`).exec(
      five,
    )[0];
  assert.ok(card.includes('pc-out'));
  assert.match(card, new RegExp(`class="pc-warn"[^>]*>[\\s\\S]*${re(t('status.injured'))}`));
  assert.equal([...five.matchAll(/class="pc-warn"/g)].length, 1, 'only his');
});
test('How the model works is a small secondary in the Ready plate, whose figures it explains', () => {
  const h = gamedayHtml(week(), ctx()),
    tape = /<section class="card gd-ready"[\s\S]*?<\/section>/.exec(h)[0];
  assert.match(tape, /<button class="secondary small[^"]*" data-action="model">/);
  assert.ok(h.indexOf('data-action="model"') < h.indexOf(ACTION));
});
test('the Ready plate is a panel whose rows rest on the picked plan, and each plan card carries its preview', () => {
  const s = week(),
    h = gamedayHtml(s, ctx({ pick: { tactic: 'pressure', pace: 'fast' } })),
    fast = planSlots(s, 'pace', 'fast'),
    press = planSlots(s, 'tactic', 'pressure');
  assert.match(h, /<div class="gd" data-pv-scope>/);
  assert.ok(h.includes(`data-pv-slot="drain" data-pv-rest="${fast.drain}">${fast.drain}</dd>`), fast.drain);
  assert.ok(
    h.includes(`data-pv-as="clip-path" data-pv-rest="${fast.drainBar}" style="clip-path:${fast.drainBar}"`),
  );
  assert.ok(h.includes(`data-pv-slot="plan" data-pv-rest="${press.plan}">${press.plan}</dd>`), press.plan);
  for (const key of ['balanced', 'zone', 'pressure', 'perimeter', 'steady', 'fast'])
    assert.match(plan(h, key), /data-pv-src="\{[^"]+\}"/, key);
});
test('the foot holds the steps before tip-off, then the way forward', () => {
  const h = gamedayHtml(week(), ctx()),
    foot = h.slice(h.indexOf('<div class="gd-foot">'));
  assert.ok(foot.indexOf('class="gd-before"') < foot.indexOf(ACTION));
  assert.match(foot, /<button class="secondary small gd-step" data-state="todo" data-view="practice">/);
});
