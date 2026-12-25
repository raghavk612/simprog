// The judge demo's outcomes chapter and its Q&A list (src/ui/demoPlan.js; demoOutcome.js and demoQa.js draw them):
// the chapter's one next action from whatever state it starts in, what a season's end is called, the other seeded
// season that ends without the title, where the camera stands for the banners, and the four things the last chapter
// opens for questions.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { gymBanners } from '../src/banners.js';
import { ROUTES } from '../src/ui/nav.js';
import { DRILLS } from '../src/drills.js';
import * as P from '../src/ui/demoPlan.js';
import * as F from '../src/ui/fastsim.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
// the snapshot in the repository, read past the redirect of `KANGS_SNAPSHOT` and `npm run test:long`
function committedData() {
  const fd = fs.openSync(new URL('../public/data/kangs.json', import.meta.url), 'r');
  try {
    return JSON.parse(fs.readFileSync(fd, 'utf8'));
  } finally {
    fs.closeSync(fd);
  }
}
const committed = () => JSON.stringify(data) === JSON.stringify(committedData());

test('the outcomes chapter has one next action in every state it can start from', () => {
  const live = { match: {}, finished: false },
    on = { match: null, finished: false },
    won = { match: null, finished: true, champion: true },
    out = { match: null, finished: true, champion: false };
  // a game on the court, live or held with its last play still drawn: finish it, its result opens
  assert.equal(P.outcomeStep(live, { played: true }), 'finish');
  assert.equal(P.outcomeStep(on, { held: true, played: true }), 'finish');
  // chapter 4 skipped, no game played since the demo's season began: play the close game to its end
  assert.equal(P.outcomeStep(on, { played: false, view: 'bracket' }), 'play');
  // a game played but its result not shown here yet (the close finish was left by a chapter's number)
  assert.equal(P.outcomeStep(on, { played: true, seen: false, view: 'bracket' }), 'result');
  // the result shown: the season's end
  assert.equal(P.outcomeStep(on, { played: true, seen: true, view: 'bracket' }), 'season');
  // the season over, on any screen but the journal: the journal with the report card
  assert.equal(P.outcomeStep(won, { played: true, seen: true, view: 'home' }), 'season');
  assert.equal(P.outcomeStep(out, { view: 'bracket' }), 'season');
  // on the journal: the banner in the gym, when there is one
  assert.equal(P.outcomeStep(won, { view: 'season' }), 'banner');
  assert.equal(P.outcomeStep(won, { view: 'game', banner: true }), 'done');
  // a season without the title has no banner to show, and says so
  assert.equal(P.outcomeStep(out, { view: 'season' }), 'noBanner');
  for (const id of ['finish', 'play', 'result', 'season', 'banner', 'noBanner', 'done'])
    assert.ok(P.OUTCOME_STEPS.includes(id), id);
  // only these have a button of their own; the others leave Next as the way forward
  assert.deepEqual(P.OUTCOME_STEPS.filter(P.outcomePress), ['finish', 'play', 'result', 'season', 'banner']);
});

// Plays chapter 5 as a presenter who presses only its next action, with the real engine. `ui`: what the screen holds.
function followOutcomes(s, ui) {
  const trail = [],
    act = {
      finish: () => {
        F.simToFinal(s);
        Object.assign(ui, { held: false, played: true, seen: true, view: 'bracket' });
      },
      play: () => {
        const landed = F.demoClose(data);
        for (const k of Object.keys(s)) delete s[k];
        Object.assign(s, landed);
        F.simToFinal(s);
        Object.assign(ui, { played: true, seen: true, view: 'bracket' });
      },
      result: () => (ui.seen = true),
      season: () => {
        P.playToEnd(s);
        ui.view = 'season';
      },
      banner: () => Object.assign(ui, { view: 'game', banner: true }),
    };
  for (let guard = 0; guard < 12; guard++) {
    const step = P.outcomeStep(s, ui);
    trail.push(step);
    if (!P.outcomePress(step)) return trail;
    act[step]();
  }
  throw Error(`the outcomes chapter never ended: ${trail.join(' → ')}`);
}

test('chapter 5 from a live close game: its result, the season’s end, the banner', () => {
  const s = F.demoClose(data);
  const trail = followOutcomes(s, { played: true, view: 'game' });
  assert.equal(trail[0], 'finish');
  assert.ok(s.finished, 'the season was played to its end');
  assert.equal(trail.at(-1), s.champion ? 'done' : 'noBanner');
  assert.deepEqual(trail.slice(0, 2), ['finish', 'season']);
});

test('chapter 5 with chapter 4 skipped plays the close game to its end honestly, then goes on the same way', t => {
  const s = E.demoSeason(data),
    start = s.results.length;
  const trail = followOutcomes(s, { played: false, view: 'bracket' });
  assert.equal(trail[0], 'play');
  assert.ok(s.results.length > start && s.finished);
  if (!committed()) return t.skip('another snapshot: the pinned outcome is for the committed data');
  // the close game with the default plan and no timeout, as the engine plays it: a win, and the title
  assert.deepEqual(trail, ['play', 'season', 'banner', 'done']);
  const r = s.results[F.CLOSE_PIN.week];
  assert.deepEqual([r.opponent, r.home, r.away, r.won], ['Issaquah', 65, 62, true]);
  assert.deepEqual([s.wins, s.losses, s.champion], [15, 3, true]);
});

test('the game the chapter shows is the close game when it was played, else the latest one', () => {
  const s = { results: [{}, {}, {}] };
  assert.equal(P.outcomeGame(s, 1), 1);
  assert.equal(P.outcomeGame(s, null), 2);
  assert.equal(P.outcomeGame(s, 7), 2, 'a close game not played yet is not there to show');
  assert.equal(P.outcomeGame({ results: [] }, null), -1);
});

test('a season’s end is named for what happened: the title, the final lost, out in the run, or the cut missed', () => {
  const won = E.demoSeason(data);
  if (P.playToEnd(won) === 'champion') {
    const end = P.seasonEnd(won);
    assert.deepEqual([end.kind, end.w, end.l], ['champion', won.wins, won.losses]);
  }
  // a season cut short at each place, from real seeded seasons
  const kinds = new Set();
  for (let seed = 1; seed <= 40 && kinds.size < 3; seed++) {
    const s = E.playTo(P.seededSeason(data, seed), Infinity);
    if (s.champion) continue;
    const end = P.seasonEnd(s),
      cut = E.seasonPlan(s).cut,
      last = s.results.at(-1);
    kinds.add(end.kind);
    assert.deepEqual([end.w, end.l], [s.wins, s.losses]);
    if (end.kind === 'cut') assert.equal(s.results.length, cut, 'never reached the final run');
    else {
      assert.equal(end.kind, s.results.length === s.schedule.length ? 'final' : 'run');
      assert.deepEqual([end.opp, end.home, end.away], [last.opponent, last.home, last.away]);
      assert.equal(last.won, false, 'the run ends on a loss');
    }
  }
  assert.ok(kinds.size >= 2, `several endings exist among real seeds: ${[...kinds].join(', ')}`);
});

test('the season without the title is a real seeded season: the demo’s twin on another seed', t => {
  const other = P.otherSeason(data);
  assert.ok(other.state.finished && !other.state.champion, 'it ends without the title');
  assert.ok(Number.isInteger(other.seed));
  assert.ok(!gymBanners(other.state).some(b => b.id === 'champion'), 'no champions banner hangs for it');
  assert.equal(other.state.level, E.demoSeason(data).level, 'the same team');
  if (!committed()) return t.skip('another snapshot: the pinned seed’s story is for the committed data');
  // seed 37: the same 5–2 midpoint as the demo season, into the final run 10–4, and the final lost to Bothell
  assert.equal(other.seed, P.OTHER_SEED);
  assert.equal(P.OTHER_SEED, 37);
  const mid = P.seededSeason(data, P.OTHER_SEED);
  assert.deepEqual([mid.week, mid.wins, mid.losses], [E.DEMO.week, 5, 2]);
  const s = other.state,
    last = s.results.at(-1);
  assert.deepEqual([s.wins, s.losses], [13, 5]);
  assert.equal(s.results.length, s.schedule.length, 'it reaches the last game');
  assert.deepEqual([last.opponent, last.home, last.away, last.won], ['Bothell', 48, 60, false]);
  assert.equal(P.seasonEnd(s).kind, 'final');
  // the same season every time
  assert.equal(JSON.stringify(P.otherSeason(data).state), JSON.stringify(s));
  // and the demo's own season is that builder on its own seed, so the two differ by the seed alone
  const own = E.demoSeason(data);
  let twin = null;
  for (let seed = 1; seed <= E.DEMO.seeds && !twin; seed++) {
    const g = P.seededSeason(data, seed);
    if (g.seed === own.seed) twin = g;
  }
  assert.equal(JSON.stringify(twin), JSON.stringify(own), 'E.demoSeason is seededSeason on its seed');
});

// A camera at `position` looking at `target` with a vertical field of view `fov` (degrees): where a point shows, in
// the view's own units (x and y from -1 to 1, left to right and bottom to top).
function project(p, { position, target }, { fov, aspect }) {
  const sub = (a, b) => a.map((v, i) => v - b[i]),
    dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0),
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    unit = a => a.map(v => v / Math.hypot(...a)),
    f = unit(sub(target, position)),
    r = unit(cross(f, [0, 1, 0])),
    u = cross(r, f),
    d = sub(p, position),
    half = Math.tan((fov * Math.PI) / 360),
    z = dot(d, f);
  return { x: dot(d, r) / (z * half * aspect), y: dot(d, u) / (z * half), z };
}
const BANNERS = { min: [-19.45, 5.1, -15.8], max: [-19.45, 7.9, -9] }; // three banners on the gym's end wall
const corners = b => [b.min, b.max].flatMap(a => [b.min, b.max].map(c => [b.min[0], a[1], c[2]]));

test('the banner shot holds every banner in the part of the gym the guide leaves free, tall enough to read', () => {
  for (const [name, view] of [
    ['a laptop’s stage with the guide over its left', { aspect: 1310 / 430, fov: 43, covered: 0.27 }],
    ['a laptop’s stage alone', { aspect: 1310 / 430, fov: 43, covered: 0 }],
    ['a phone’s stage', { aspect: 366 / 330, fov: 43, covered: 0 }],
    ['a tall phone’s stage', { aspect: 0.6, fov: 65, covered: 0 }],
  ]) {
    const shot = P.bannerShot(BANNERS, view),
      seen = corners(BANNERS).map(c => project(c, shot, view)),
      xs = seen.map(p => p.x),
      ys = seen.map(p => p.y),
      free = -1 + 2 * view.covered; // the left edge of what the guide leaves
    assert.ok(
      seen.every(p => p.z > 0),
      `${name}: the wall is in front of the camera`,
    );
    assert.ok(Math.min(...xs) >= free && Math.max(...xs) <= 1, `${name}: inside the free width (${xs})`);
    assert.ok(Math.min(...ys) >= -1 && Math.max(...ys) <= 1, `${name}: inside the height (${ys})`);
    const tall = (Math.max(...ys) - Math.min(...ys)) / 2,
      wide = (Math.max(...xs) - Math.min(...xs)) / 2;
    // as large as the view allows: over half its height, or (a narrow view) most of its free width
    assert.ok(
      tall >= 0.5 || wide >= 0.8 * (1 - view.covered),
      `${name}: ${Math.round(tall * 100)}% of the height, ${Math.round(wide * 100)}% of the width`,
    );
    if (view.aspect > 2) assert.ok(tall >= 0.55, `${name}: over half the stage’s height (${tall})`);
    // centred in the free part, and looking square at the wall from in front of it
    const mid = (Math.max(...xs) + Math.min(...xs)) / 2;
    assert.ok(Math.abs(mid - (free + 1) / 2) < 0.05, `${name}: centred in the free part (${mid})`);
    assert.ok(shot.position[0] > BANNERS.min[0] + 3, `${name}: the camera stands out from the wall`);
    // the gym's orbit camera keeps at least this far from what it looks at, and looks from above the horizon
    const reach = Math.hypot(...shot.position.map((v, i) => v - shot.target[i]));
    assert.ok(reach >= P.BANNER_VIEW.reach, `${name}: ${reach} from its target`);
    assert.ok(shot.position[1] > shot.target[1], `${name}: it looks slightly down`);
  }
  assert.equal(P.bannerShot(null, { aspect: 2, fov: 43 }), null, 'no banners: no shot');
});

test('the last chapter’s Q&A list opens four things, each a real place; 1v1 is nowhere in the timed talk', () => {
  assert.deepEqual(
    P.QA.map(q => q.id),
    ['duel', 'box', 'skills', 'gear'],
  );
  for (const q of P.QA) {
    if (q.view) assert.ok(ROUTES.includes(q.view), `${q.id}: ${q.view} is a route`);
    if (q.drill) assert.ok(DRILLS[q.drill], `${q.id}: ${q.drill} is a drill`);
    assert.ok(q.view || q.drill || q.id === 'box', `${q.id} opens something`);
  }
  assert.equal(P.QA.find(q => q.id === 'duel').drill, 'duel');
  assert.ok(!P.TOPIC.some(p => p.action === 'duel' || p.id === 'duel'), 'no topic plate opens 1v1');
  // the list is the last chapter's: on its own screen, and from any other screen there the guide shows the way back
  const last = P.CHAPTERS.at(-1);
  assert.equal(P.QA_BACK.step, P.CHAPTERS.length - 1);
  assert.equal(P.QA_BACK.view, last.view);
  assert.equal(P.qaPlace(last.id, last.view), 'home');
  assert.equal(P.qaPlace(last.id, 'skills'), 'away');
  assert.equal(P.qaPlace('outcomes', 'skills'), null);
});

test('the guide has one forward button: Next, unless the chapter shows a way of its own', () => {
  const last = P.CHAPTERS.length - 1;
  // Next is the way forward on an ordinary chapter
  assert.equal(P.guideWay({ step: 0 }), 'next');
  // the topic chapter away from Tryouts, the last chapter away from its journal, the other season: the way back
  assert.equal(P.guideWay({ step: 1, place: 'away' }), 'own');
  assert.equal(P.guideWay({ step: last, qa: 'away' }), 'own');
  assert.equal(P.guideWay({ step: 4, other: true }), 'own');
  // the outcomes chapter while its next action has a button
  assert.equal(P.guideWay({ step: 4, outcome: 'season' }), 'own');
  assert.equal(P.guideWay({ step: 4, outcome: 'done' }), 'next');
  assert.equal(P.guideWay({ step: 4, outcome: 'noBanner' }), 'next');
  // the last chapter has nothing after it: it never exits the demo, and its season stays on screen for questions
  assert.equal(P.guideWay({ step: last, qa: 'home' }), 'none');
});

test('the compact guide shows the outcomes chapter’s next action as its one thing', () => {
  assert.equal(P.compactBody('outcomes', false), 'outcome');
  assert.equal(P.compactBody('closing', false, null, 'home'), 'qa');
  assert.equal(P.compactBody('closing', false, null, 'away'), 'actions');
});

test('every next action and every ending has its words, in every language', () => {
  const need = [
    ...P.OUTCOME_STEPS.map(id => `demo.out.${id}`),
    'demo.out.seasonOver',
    ...['champion', 'final', 'run', 'cut'].map(kind => `demo.ended.${kind}`),
    'demo.over',
    'demo.other.open',
    'demo.other.label',
    'demo.other.same',
    'demo.other.back',
    'demo.qa.title',
    'demo.qa.back',
    'demo.qa.duel',
  ];
  for (const lang of ['en', 'es', 'zh', 'fr', 'ja', 'it', 'hi']) {
    const src = fs.readFileSync(new URL(`../src/i18n/locales/${lang}.js`, import.meta.url), 'utf8'),
      from = src.indexOf('\n  demo: {'),
      demo = src.slice(from, src.indexOf('\n  },', from));
    for (const key of need) {
      const [, block, leaf] = key.split('.');
      const found = leaf
        ? new RegExp(`\\n {4}${block}: \\{[\\s\\S]*?\\n {6}${leaf}:`).test(demo)
        : new RegExp(`\\n {4}${block}:`).test(demo);
      assert.ok(found, `${lang}: ${key}`);
    }
    // the words the guide no longer uses are gone: the last chapter has no Finish
    assert.doesNotMatch(demo, /\n {4}(finish|endChampion|endOut):/, `${lang}: no Finish`);
  }
});
