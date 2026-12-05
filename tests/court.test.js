// The court model: where the starting five stand, the bench, the flip order and the starting-five rating.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { t } from '../src/i18n/index.js';
import {
  courtOrder,
  flipOrder,
  lineupRating,
  swapStarter,
  courtHtml,
  bestFiveStands,
  shineStep,
  SHINE_PLAYS,
} from '../src/ui/views/court.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const season = () => {
  const s = E.createGame(data, 'Court', 'standard', 7);
  E.autoLineup(s);
  return s;
};
const fullRoster = () => {
  const s = season();
  for (let i = s.players.length; i < 15; i++) E.addWalkOn(s, `Walk On ${i}`, 50 + i);
  return s;
};

test('forwards stand at the ends of the arc and the best of the rest in the middle', () => {
  const { starters } = courtOrder(season());
  const pos = p => E.bio(p).position;
  if (starters.filter(p => pos(p) === 'Forward').length >= 2)
    assert.deepEqual([pos(starters[0]), pos(starters[4])], ['Forward', 'Forward']);
  const rest = starters.filter((p, i) => ![0, 4].includes(i));
  assert.ok(E.ratings(starters[2]).ovr >= Math.max(...rest.map(p => E.ratings(p).ovr)));
});
test('the bench is everyone else, best first, ten at most', () => {
  const { bench } = courtOrder(fullRoster());
  assert.equal(bench.length, 10);
  assert.deepEqual(
    bench.map(p => E.ratings(p).ovr),
    [...bench.map(p => E.ratings(p).ovr)].sort((a, b) => b - a),
  );
});
test('profiles flip through the court, then the bench', () => {
  const s = season(),
    { starters, bench } = courtOrder(s);
  assert.deepEqual(
    flipOrder(s),
    [...starters, ...bench].map(p => p.id),
  );
});
test('the starting-five rating says Best for the best five, else how far below', () => {
  const s = season();
  assert.equal(lineupRating(s).best, true);
  const top = s.players.filter(p => p.starter).sort((a, b) => E.ratings(b).ovr - E.ratings(a).ovr)[0];
  const sub = s.players
    .filter(p => !p.starter && E.eligible(p))
    .sort((a, b) => E.ratings(a).ovr - E.ratings(b).ovr)[0];
  swapStarter(s, top.id, sub.id);
  const r = lineupRating(s);
  assert.equal(r.best, false);
  assert.ok(r.gap > 0);
});
test('a swap keeps 160 minutes, and none happens during a live game', () => {
  const s = season();
  E.endBreak(s);
  const out = s.players.find(p => p.starter),
    inn = s.players.find(p => !p.starter && p.minutes === 0 && E.eligible(p));
  swapStarter(s, out.id, inn.id);
  assert.equal(E.validateLineup(s), true);
  E.startMatch(s);
  assert.throws(() => swapStarter(s, inn.id, out.id), /Finish the current game first/);
});

// ---- The court's markup ----

const ctx = { avatar: () => '', notice: '' };
// Each card's hit area: { id, action, label }.
const hitAreas = h =>
  [...h.matchAll(/class="pc-main" data-action="([\w-]+)" data-id="(\d+)" aria-label="([^"]*)"/g)].map(
    ([, action, id, label]) => ({ id: +id, action, label }),
  );
const spotClasses = h => [...h.matchAll(/<li class="([^"]*)" data-spot="(\d)"/g)].map(m => m[1]);

test('the court’s markup names a pending swap on every starter while a bench player is picked', () => {
  const s = season(),
    { starters, bench } = courtOrder(s),
    picked = bench[0],
    swaps = t('pc.swapFor', { name: picked.name }),
    last = picked.name.split(' ').at(-1);
  const on = courtHtml(s, ctx, { pick: picked.id }),
    off = courtHtml(s, ctx, { pick: null });
  for (const p of starters) {
    assert.ok(
      hitAreas(on)
        .find(a => a.id === p.id)
        .label.endsWith(swaps),
      p.name,
    );
    assert.ok(
      hitAreas(off)
        .find(a => a.id === p.id)
        .label.endsWith(t('pc.opens')),
      `${p.name}, nothing picked`,
    );
  }
  assert.match(on, new RegExp(`class="pc pc-small [^"]*pc-picked[^"]*" data-id="${picked.id}"`));
  assert.ok(on.includes(t('roster.swapHint', { last })), 'the hint bar names the picked player');
  assert.doesNotMatch(off, /pc-picked|class="ct-hint"/);
  assert.ok(hitAreas(on).every(a => a.action === 'rv-card'));
  // a pick that is not on the bench (he was released, or now starts) is no pick
  assert.doesNotMatch(courtHtml(s, ctx, { pick: starters[0].id }), /pc-picked|class="ct-hint"/);
});
test('no court spot carries the slot class', () => {
  const h = courtHtml(season(), ctx, { pick: null });
  assert.deepEqual(spotClasses(h), Array(5).fill('ct-spot'));
  assert.doesNotMatch(h, /class="[^"]*\bslot\b/);
  assert.equal(h.match(/class="ct-ring"/g).length, 5, 'a floor ring under every spot');
});
test('the court holds the five as big cards, the bench the rest as small ones, with the roster’s count', () => {
  const s = fullRoster(),
    { starters, bench } = courtOrder(s),
    h = courtHtml(s, ctx, { pick: null });
  const [court, benchPart] = h.split('class="bn-grid"');
  assert.deepEqual(
    hitAreas(court).map(a => a.id),
    starters.map(p => p.id),
  );
  assert.deepEqual(
    hitAreas(benchPart).map(a => a.id),
    bench.map(p => p.id),
  );
  assert.equal(court.match(/class="pc pc-big /g).length, 5);
  assert.equal(benchPart.match(/class="pc pc-small /g).length, 10);
  assert.ok(h.includes(t('roster.spots', { n: 15 })));
  assert.equal(h.match(/<i class="ct-dot/g).length, 5, 'a dot per starter for the carousel');
});
test('with four starters the fifth spot is empty, and a sixth starter waits on the bench', () => {
  const four = season();
  four.players.find(p => p.starter).starter = false;
  const h = courtHtml(four, ctx, { pick: null });
  assert.equal(spotClasses(h).length, 5);
  assert.equal(hitAreas(h.split('class="bn-grid"')[0]).length, 4);
  const six = season();
  six.players.find(p => !p.starter).starter = true;
  const { starters, bench } = courtOrder(six);
  assert.equal(starters.length, 5);
  assert.equal(starters.length + bench.length, six.players.length, 'nobody is left off the page');
  assert.equal(flipOrder(six).length, six.players.length);
});
test('the meter says Best or how far below, and hides during a game and after the season', () => {
  const s = season();
  const best = courtHtml(s, ctx, { pick: null });
  assert.ok(best.includes(t('roster.rating')) && best.includes(t('roster.ratingBest')));
  const top = s.players.filter(p => p.starter).sort((a, b) => E.ratings(b).ovr - E.ratings(a).ovr)[0];
  const sub = s.players
    .filter(p => !p.starter && E.eligible(p))
    .sort((a, b) => E.ratings(a).ovr - E.ratings(b).ovr)[0];
  swapStarter(s, top.id, sub.id);
  const below = courtHtml(s, ctx, { pick: null });
  assert.doesNotMatch(below, new RegExp(t('roster.ratingBest')));
  assert.match(below, /class="ct-delta down">−\d+\.\d</);
  assert.match(below, /class="ct-avg">\d+\.\d</, 'the mean keeps its one decimal too');
  E.endBreak(s);
  E.autoLineup(s);
  E.startMatch(s);
  assert.equal(lineupRating(s), null);
  const live = courtHtml(s, ctx, { pick: s.players.find(p => !p.starter).id });
  assert.doesNotMatch(live, /class="ct-meter"|pc-picked|class="ct-hint"/);
  assert.ok(
    hitAreas(live).every(a => a.action === 'player'),
    'every card opens its profile',
  );
  assert.equal(lineupRating({ ...season(), finished: true }), null);
});
test('Pick my best five is the purple only while the lineup has a problem; the other tools stay', () => {
  const s = season();
  E.endBreak(s);
  const fine = courtHtml(s, ctx, { pick: null });
  assert.match(fine, /<button class="ct-tool secondary" data-action="auto-lineup"/);
  for (const action of ['roster-full', 'roster-captain'])
    assert.match(fine, new RegExp(`data-action="${action}"`));
  assert.match(fine, /class="pill ct-balance"/);
  s.players.find(p => p.starter).injury = 2;
  const hurt = courtHtml(s, { ...ctx, notice: '<p class="notice">!</p>' }, { pick: null });
  assert.match(hurt, /<button class="ct-tool primary" data-action="auto-lineup"/);
  assert.match(hurt, /<p class="notice">!<\/p>/);
  assert.match(hurt, /class="pc pc-big [^"]*pc-out/);
});
// R55: both players are checked before either changes.
test('a swap with a player who is not on the roster changes nothing', () => {
  const s = season(),
    out = s.players.find(p => p.starter),
    inn = s.players.find(p => !p.starter);
  assert.throws(() => swapStarter(s, out.id, 9999), /Choose a player/);
  assert.equal(out.starter, true);
  assert.throws(() => swapStarter(s, 9999, inn.id), /Choose a player/);
  assert.equal(inn.starter, false);
});
// "Pick my best five" says "Already your best five" only when pressing it would change nothing at all.
test('the best five stand only when Pick my best five would change nothing: the same five, on its minutes', () => {
  const s = season();
  assert.equal(bestFiveStands(s), true);
  const out = s.players.find(p => p.starter),
    inn = s.players.find(p => !p.starter && E.eligible(p));
  swapStarter(s, out.id, inn.id);
  assert.equal(bestFiveStands(s), false, 'another five');
  swapStarter(s, inn.id, out.id);
  assert.equal(bestFiveStands(s), true, 'swapped back');
  inn.minutes = 4; // a bench player left with minutes: the five are the best, yet the button still has work to do
  assert.equal(lineupRating(s).best, true);
  assert.equal(bestFiveStands(s), false, 'minutes it would take back');
  assert.equal(bestFiveStands({ ...season(), finished: true }), false, 'a locked court is never asked');
});

// ---- Fix round 1: R57, R58, R59 ----

// R57: with fewer than five starters, an empty spot takes the picked bench player.
test('an empty spot is a button that starts the picked bench player, and only while one is picked', () => {
  const s = season();
  s.players.find(p => p.starter).starter = false;
  const picked = courtOrder(s).bench[0],
    on = courtHtml(s, ctx, { pick: picked.id }),
    off = courtHtml(s, ctx, { pick: null }),
    label = t('roster.startAria', { name: picked.name });
  assert.equal(on.match(/<li class="ct-spot ct-empty" data-spot="\d">/g).length, 1, 'one empty spot');
  assert.equal(
    off.match(/<li class="ct-spot ct-empty" data-spot="\d">/g).length,
    1,
    'a drop target either way',
  );
  assert.match(on, new RegExp(`<button class="ct-open" data-action="rv-spot" aria-label="${label}">`));
  assert.doesNotMatch(off, /data-action="rv-spot"/);
  assert.doesNotMatch(
    courtHtml(season(), ctx, { pick: courtOrder(season()).bench[0].id }),
    /ct-empty|rv-spot/,
  );
});
// R58: five that are not autoLineup's are always "−{gap}", one decimal, at least 0.1.
test('five that are not the best always show how far below, to one decimal and never under 0.1', () => {
  const s = season();
  E.endBreak(s);
  s.players.find(p => p.starter).injury = 2; // autoLineup's five then rate lower than these, so the true gap is 0
  const rating = lineupRating(s);
  assert.equal(rating.best, false);
  assert.equal(rating.gap, 0.1);
  const h = courtHtml(s, ctx, { pick: null });
  assert.match(h, /class="ct-delta down">−0\.1</);
  assert.doesNotMatch(h, new RegExp(t('roster.ratingBest')));
  assert.equal(lineupRating(season()).gap, 0, 'and the best five are no gap at all');
});
// R59: the incoming player takes the outgoing starter's minutes, so the rotation still adds up.
test('a swap for a bench player who already holds minutes leaves a lineup that stands', () => {
  const s = season();
  E.endBreak(s);
  const out = s.players.find(p => p.starter),
    inn = s.players.find(p => !p.starter && E.eligible(p)),
    held = out.minutes;
  inn.minutes = 4;
  swapStarter(s, out.id, inn.id);
  assert.equal(inn.minutes, held, 'he takes the starter’s minutes');
  assert.equal(out.minutes, 0);
  assert.equal(E.validateLineup(s), true);
});

// The tools above the court are plates: an icon that says nothing to a screen reader, then the words, which are the
// button's whole name. Their order is the keyboard's.
test('the three tools are plates with an icon each, named by their own words, in the order captain, Full stats, best five', () => {
  const s = season();
  E.endBreak(s);
  const tools = [
    ...courtHtml(s, ctx, { pick: null }).matchAll(
      /<button class="ct-tool (primary|secondary)" data-action="([\w-]+)"[^>]*>(.*?)<\/button>/g,
    ),
  ].map(m => ({ action: m[2], inner: m[3], text: m[3].replace(/<svg.*?<\/svg>|<[^>]+>/g, '') }));
  assert.deepEqual(
    tools.map(x => x.action),
    ['roster-captain', 'roster-full', 'auto-lineup'],
  );
  assert.deepEqual(
    tools.map(x => x.text),
    [`${t('flow.noCaptain')} · ${t('captain.name')}`, t('roster.fullStats'), t('flow.bestFive')],
  );
  for (const x of tools) {
    assert.match(
      x.inner,
      /^<span class="ct-tool-ic" aria-hidden="true"><svg [^>]*focusable="false"/,
      x.action,
    );
    assert.doesNotMatch(x.inner, /aria-label/, `${x.action}: its words are its name`);
  }
  const cap = s.players.find(p => p.starter);
  s.captain = cap.id;
  const named = /data-action="roster-captain"[^>]*>(.*?)<\/button>/.exec(
    courtHtml(s, ctx, { pick: null }),
  )[1];
  assert.equal(
    named.replace(/<svg.*?<\/svg>|<[^>]+>/g, ''),
    t('flow.captain', { name: cap.name }),
    'with a captain it reads as the sentence it always was',
  );
  assert.ok(named.includes(`<span class="ct-tool-n">${cap.name}</span>`), 'his name is the large line');
});

// R85: the starting five's rim and its sweep.
test('the five on the court carry the lit rim and its light; nobody on the bench does', () => {
  const s = fullRoster(),
    [court, bench] = courtHtml(s, ctx, { pick: null }).split('class="bn-grid"');
  assert.equal(court.match(/class="pc pc-big [^"]*\bpc-lit\b/g).length, 5);
  assert.equal(court.match(/<span class="pc-shine" aria-hidden="true"><i><\/i><\/span>/g).length, 5);
  assert.doesNotMatch(bench, /pc-lit|pc-shine/);
});
test('on arrival all five sweep SHINE_PLAYS times; after that a change sweeps the spots whose player changed, once', () => {
  const five = [1, 2, 3, 4, 5];
  const open = shineStep(null, five);
  assert.deepEqual(open.ids, five, 'the Roster opens: all five');
  assert.equal(open.laps, SHINE_PLAYS, 'the arrival repeats');
  assert.equal(SHINE_PLAYS, 3, 'R85: about three');
  const same = shineStep(open.memo, five);
  assert.deepEqual(same.ids, [], 'a redraw of the same five replays nothing');
  const swapped = shineStep(same.memo, [1, 2, 9, 4, 5]);
  assert.deepEqual(swapped.ids, [9], 'a swap: the card that came in');
  assert.equal(swapped.laps, 1, 'once: the answer to one press');
  const moved = shineStep(swapped.memo, [9, 2, 1, 4, 5]);
  assert.deepEqual(moved.ids, [9, 1], 'and every starter the new five moved to another spot');
  assert.equal(moved.laps, 1);
});
// The controller's reading of R85: the arrival is the only sweep that repeats, and no visit runs out of sweeps.
test('every change of a visit sweeps, however many there are, each once', () => {
  let memo = shineStep(null, [1, 2, 3, 4, 5]).memo;
  for (let i = 0; i < 8; i++) {
    const step = shineStep(memo, [1, 2, 3, 4, 10 + i]);
    assert.deepEqual(step.ids, [10 + i], `change ${i + 1}`);
    assert.equal(step.laps, 1, `change ${i + 1} sweeps once`);
    memo = step.memo;
  }
  const again = shineStep(null, [1, 2, 3, 4, 5]);
  assert.deepEqual([again.ids.length, again.laps], [5, SHINE_PLAYS], 'a new visit arrives again');
});
test('while Full stats covers the court nothing sweeps, and the five it shows again sweep only where they changed', () => {
  const open = shineStep(null, null);
  assert.deepEqual(open.ids, []);
  const first = shineStep(open.memo, [1, 2, 3, 4, 5]);
  assert.deepEqual(first.ids, [1, 2, 3, 4, 5], 'the court’s first showing of the visit is its arrival');
  assert.equal(first.laps, SHINE_PLAYS);
  const shown = shineStep(null, [1, 2, 3, 4, 5]).memo,
    away = shineStep(shown, null);
  assert.deepEqual(away.ids, []);
  assert.deepEqual(shineStep(away.memo, [1, 2, 3, 4, 5]).ids, [], 'back to the same five');
  const ticked = shineStep(away.memo, [1, 2, 3, 4, 8]);
  assert.deepEqual([ticked.ids, ticked.laps], [[8], 1], 'a starter ticked in Full stats sweeps once');
  assert.deepEqual(shineStep(shown, [1, 2, 3, 4, null]).ids, [], 'an emptied spot has no card to sweep');
});
