// The Journal's and the Bracket's markup (src/ui/views/gameTile.js, journal.js, climb.js): the state-coded tile both
// pages share, the strip with the run's divider, the decision trail's rows, and the climb with its gauge and trophy.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { GOAL_TOKENS, goalStanding } from '../src/goals.js';
import { TILE_STATES, gameTiles, climbModel, trailRows, seasonPhases } from '../src/ui/seasonModel.js';
import { tileHtml } from '../src/ui/views/gameTile.js';
import { stripHtml, trailHtml } from '../src/ui/views/journal.js';
import { climbHtml, phasesHtml, FINAL_ROUND } from '../src/ui/views/climb.js';
import { goalsCardHtml, goalFigure } from '../src/ui/views/goals.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const season = () => {
  const s = E.createGame(data, 'View', 'standard', 7);
  E.autoLineup(s);
  return s;
};
const played = (won, { finished = false } = {}) => {
  const s = season();
  s.results = won.map((w, i) => ({
    ...s.schedule[i],
    won: w,
    home: w ? 60 : 40,
    away: w ? 40 : 60,
    week: i,
    line: {},
    box: {},
    events: [],
    ripples: [],
  }));
  s.week = won.length;
  s.finished = finished;
  return s;
};
const many = (n, w) => Array.from({ length: n }, () => w);
const count = (text, part) => text.split(part).length - 1;
const TILE = {
  index: 2,
  n: '03',
  run: false,
  round: null,
  opponent: 'Bothell',
  home: true,
  date: '12/8/2026',
  time: '7:00 PM',
  score: null,
  forfeit: false,
};
const tile = (state, extra = {}) => tileHtml({ ...TILE, state, ...extra }, { lead: '03', said: 'Game 3' });

test('every state draws one tile that names its state, its game and its opponent', () => {
  for (const state of TILE_STATES) {
    const score = ['won', 'lost'].includes(state) ? { for: 61, against: 50 } : null,
      m = tile(state, { score });
    assert.match(m, new RegExp(`^<li class="gt gt-${state}"[^>]* data-state="${state}"`), state);
    assert.match(m, / data-game="2"/, 'the game it links to its trail row by');
    assert.match(m, /Game 3/);
    assert.match(m, /Bothell/);
    assert.equal(count(m, '<li'), 1);
  }
});
test('detail follows the state: a result when played, the date when not, and nothing a state has not earned', () => {
  const won = tile('won', { score: { for: 61, against: 50 } }),
    lost = tile('lost', { score: { for: 44, against: 50 } });
  assert.match(won, /61–50/);
  assert.match(won, /Win/);
  assert.match(lost, /44–50/);
  assert.match(lost, /Loss/);
  for (const m of [won, lost]) assert.doesNotMatch(m, /Dec 8/, 'a played game shows no date');
  const next = tile('next'),
    upcoming = tile('upcoming');
  assert.match(next, /Next game/);
  for (const m of [next, upcoming]) {
    assert.match(m, /Dec 8/);
    assert.match(m, /Home/);
    assert.doesNotMatch(m, /–\d/, 'no score before the game');
  }
  assert.doesNotMatch(upcoming, /Next game/);
  assert.match(tile('upcoming', { home: false }), /Away/);
  assert.match(tile('out'), /Out/);
  assert.match(tile('missed'), /Not reached/);
  for (const m of [tile('out'), tile('missed')]) assert.doesNotMatch(m, /Dec 8|–\d/);
});
test('a played tile is a button that opens its result; a forfeit says so and offers its reason, not a replay', () => {
  const won = tile('won', { score: { for: 61, against: 50 } });
  assert.match(won, /<button class="gt-face" data-action="result" data-index="2"/);
  assert.match(won, /Replay/);
  const forfeit = tile('lost', { score: { for: 0, against: 2 }, forfeit: true });
  assert.match(forfeit, /class="gt gt-lost gt-forfeit"/);
  assert.match(forfeit, /0–2/);
  assert.match(forfeit, /Forfeit/);
  assert.match(forfeit, /See why/);
  assert.doesNotMatch(forfeit, /Replay/);
  for (const state of ['next', 'upcoming', 'out', 'missed'])
    assert.doesNotMatch(tile(state), /<button/, `${state}: nothing to open`);
});
test('a name from the data is escaped, and a rung may carry a kicker and a gold check', () => {
  assert.match(tile('upcoming', { opponent: '<b>x</b>' }), /&lt;b&gt;x&lt;\/b&gt;/);
  const rung = tileHtml(
    { ...TILE, state: 'won', score: { for: 61, against: 50 } },
    { lead: '2', said: 'Quarterfinal', kicker: 'Quarterfinal', check: true, cls: 'gt-rung' },
  );
  assert.match(rung, /class="gt gt-won gt-rung"/);
  assert.match(rung, /class="gt-k[^"]*">Quarterfinal</);
  assert.match(rung, /class="gt-check"/);
  assert.doesNotMatch(tile('won', { score: { for: 61, against: 50 } }), /gt-check/);
  assert.doesNotMatch(
    tileHtml(
      { ...TILE, state: 'lost', score: { for: 1, against: 2 } },
      { lead: '2', said: 'x', check: true },
    ),
    /gt-check/,
    'only a win is checked',
  );
});

test('the strip has every game and one divider, standing before the run’s first game', () => {
  const s = played([true, false]),
    m = gameTiles(s),
    strip = stripHtml(m, { runName: 'Title run' });
  assert.equal(count(strip, '<li class="gt '), s.schedule.length);
  assert.equal(count(strip, 'class="sn-run'), 1);
  const at = strip.indexOf('class="sn-run'),
    before = strip.slice(0, at),
    after = strip.slice(at);
  assert.equal(count(before, '<li class="gt '), m.runAt, 'the regular season before it');
  assert.equal(count(after, '<li class="gt '), E.runBracket(s).rounds.length, 'the run after it');
  assert.match(after, /Title run/);
  assert.match(strip, new RegExp(`data-run-at="${E.seasonPlan(s).cut}"`));
  assert.equal(count(strip, 'gt-next'), 1);
});

test('the trail draws a row a game, linked to its tile, with its plates and its way into the result', () => {
  const s = season();
  E.endBreak(s);
  s.pendingEvent = null;
  E.train(s, 'shooting');
  E.train(s, 'shooting');
  E.startMatch(s);
  while (s.match) E.possession(s);
  const r = s.results[0],
    trail = trailHtml(trailRows(s));
  assert.equal(count(trail, '<li class="tr-row'), 1);
  assert.match(trail, /<li class="tr-row tr-(won|lost)" data-game="0"/);
  assert.match(trail, new RegExp(`${r.home}–${r.away}`));
  assert.match(trail, /Shooting lab/);
  assert.match(trail, /×2/);
  assert.match(trail, /Balanced/);
  assert.match(trail, /Steady/);
  assert.match(trail, /Budget/);
  assert.match(trail, /data-action="result" data-index="0"[^>]*>Replay</);
  assert.equal(count(trail, 'Game 1'), 1, 'the game is named once, not once an entry');
  assert.equal(trailHtml([]), '', 'no rows, no list: the page says so itself');
});
test('a row’s drawer is named for what it holds, entries, not all of them decisions; and a won trophy says so once in every language', async () => {
  const { setLanguage, LANGUAGES, t } = await import('../src/i18n/index.js');
  const s = season();
  E.endBreak(s);
  s.pendingEvent = null;
  E.startMatch(s);
  while (s.match) E.possession(s);
  E.log(s, 'Jersey unlocked: Throwback.', 'kitUnlocked', { kit: 'throwback' });
  const trail = trailHtml(trailRows(s));
  assert.match(trail, /<summary>\d+ more (entry|entries)<\/summary>/);
  assert.doesNotMatch(trail, /more decision/);
  assert.match(trail, /Jersey unlocked: Throwback/);
  try {
    for (const lang of LANGUAGES.map(l => l.code ?? l)) {
      await setLanguage(lang, { persist: false });
      assert.notEqual(
        t('bracket.trophy'),
        t('bracket.lifted'),
        `${lang}: the trophy’s name and "won" differ`,
      );
    }
  } finally {
    await setLanguage('en', { persist: false });
  }
});
test('a forfeit’s row says the forfeit, why, and "See why"', () => {
  const s = season();
  E.endBreak(s);
  s.pendingEvent = null;
  s.players.forEach(p => (p.gpa = 1));
  E.startMatch(s);
  const trail = trailHtml(trailRows(s));
  assert.match(trail, /0–2/);
  assert.match(trail, /Forfeit/);
  assert.match(trail, /Only 0 of \d+ players could play/);
  assert.match(trail, />See why</);
  assert.doesNotMatch(trail, /Replay|Balanced/);
});

test('the climb shows the run’s rungs and the trophy from day one, with the gauge under them', () => {
  const s = season(),
    P = E.seasonPlan(s),
    c = climbHtml(climbModel(s), { runName: 'Title run' });
  assert.equal(count(c, '<li class="gt gt-upcoming gt-rung"'), E.runBracket(s).rounds.length);
  assert.equal(count(c, 'class="cl-trophy cl-ahead"'), 1);
  assert.ok(c.indexOf('cl-trophy') > c.lastIndexOf('<li class="gt '), 'the trophy is the climb’s last step');
  assert.match(c, new RegExp(`<b>0</b> / ${P.need} wins`));
  assert.match(c, new RegExp(`${P.cut} left`));
  assert.match(c, /--cl-fill:0;/);
  assert.match(c, new RegExp(`--cl-line:${(P.need / P.cut).toFixed(4)};`));
  assert.match(c, /Final/);
  assert.match(c, /Round 1/);
  assert.doesNotMatch(c, /empty-art|<img[^>]*empty-bracket/, 'no pedestal render');
});
test('the climb’s states: a win is checked, the next rung is the gold one, a lost run greys what is left', () => {
  const P = E.seasonPlan(season());
  const inRun = climbHtml(climbModel(played([...many(P.cut, true), true])), { runName: 'Title run' });
  assert.equal(count(inRun, 'gt-won gt-rung'), 1);
  assert.equal(count(inRun, 'class="gt-check"'), 1);
  assert.equal(count(inRun, 'gt-next gt-rung'), 1);
  assert.match(inRun, /Qualified/);
  assert.doesNotMatch(inRun, /cl-seed/, 'no projected seed once the run is real');
  const lost = climbHtml(climbModel(played([...many(P.cut, true), false], { finished: true })), {
    runName: 'Title run',
  });
  assert.equal(count(lost, 'gt-lost gt-rung'), 1);
  assert.equal(count(lost, 'gt-out gt-rung'), E.runBracket(season()).rounds.length - 1);
  assert.match(lost, /cl-trophy cl-lost/);
  const missed = climbHtml(climbModel(played(many(P.cut, false), { finished: true })), {
    runName: 'Title run',
  });
  assert.equal(count(missed, 'gt-missed gt-rung'), E.runBracket(season()).rounds.length);
  assert.match(missed, /Did not qualify/);
  const champ = played(many(season().schedule.length, true), { finished: true });
  champ.champion = true;
  assert.match(climbHtml(climbModel(champ), { runName: 'Title run' }), /cl-trophy cl-won/);
});
test('a forfeited run game is a rung lost that says it was a forfeit', () => {
  const P = E.seasonPlan(season()),
    s = played([...many(P.cut, true), false], { finished: true });
  s.results[P.cut] = {
    ...s.results[P.cut],
    ...E.FORFEIT_SCORE,
    forfeit: { eligible: 3, gpa: 9, injured: 0, tired: 0 },
  };
  const c = climbHtml(climbModel(s), { runName: 'Title run' });
  assert.match(c, /gt-lost gt-forfeit gt-rung/);
  assert.match(c, /Forfeit/);
  assert.match(c, /See why/);
});
test('the last round is the Final however long the run is', () => {
  const s = season(),
    rungs = climbModel(s).rungs;
  const short = climbHtml({ ...climbModel(s), rungs: rungs.slice(-2) }, { runName: 'Title run' });
  assert.match(short, /Semifinal/);
  assert.match(short, /Final/);
  assert.doesNotMatch(short, /Round 1|Quarterfinal/);
  assert.equal(FINAL_ROUND, 3, 'the last of the locales’ round names');
});

test('the season’s phases: one is current, the ones before it are done', () => {
  const s = season(),
    P = E.seasonPlan(s);
  assert.deepEqual(
    seasonPhases(s).map(p => [p.key, p.state]),
    [
      ['regular', 'current'],
      ['stretch', 'ahead'],
      ['run', 'ahead'],
    ],
  );
  s.week = P.stretch;
  assert.deepEqual(
    seasonPhases(s).map(p => p.state),
    ['done', 'current', 'ahead'],
  );
  s.week = P.cut;
  assert.deepEqual(
    seasonPhases(s).map(p => p.state),
    ['done', 'done', 'current'],
  );
  const strip = phasesHtml(
    seasonPhases(s).map(p => ({ ...p, label: p.key })),
    'Season stages',
  );
  assert.equal(count(strip, '<li class="sn-phase'), 3);
  assert.equal(count(strip, 'aria-current="step"'), 1);
});

test('a goal is a reward plate: its figure, its bar, the tokens it pays and a stamp once met', () => {
  const s = season();
  s.goals = ['run', 'gpa', 'develop'].map(id => ({ id, target: goalStanding(s, id).target }));
  const card = goalsCardHtml(s),
    run = goalStanding(s, 'run');
  assert.equal(count(card, '<li class="gl '), 3);
  assert.match(card, new RegExp(`<b>0</b> / ${run.target}`));
  assert.equal(count(card, `+${GOAL_TOKENS}`), 3, 'each plate says what it pays');
  assert.doesNotMatch(card, /gl-stamp/, 'nothing met yet');
  assert.deepEqual(goalFigure(run), { now: '0', of: String(run.target), share: 0 });
  assert.deepEqual(goalFigure({ ...run, progress: 1 }), {
    now: '1',
    of: String(run.target),
    share: 1 / run.target,
  });
  assert.equal(goalFigure({ ...run, progress: run.target + 3 }).share, 1, 'the bar never passes its end');
  assert.deepEqual(goalFigure({ id: 'gpa', target: 3, progress: 3.07 }), {
    now: '3.07',
    of: '3.0',
    share: 1,
  });
  assert.deepEqual(goalFigure({ id: 'develop', target: 8, progress: 2 }), {
    now: '+2.0',
    of: '8',
    share: 0.25,
  });
  const P = E.seasonPlan(s),
    done = played([...many(P.cut, true), true, true]);
  done.goals = s.goals;
  const met = goalsCardHtml(done);
  assert.equal(count(met, 'gl-stamp'), 1);
  assert.match(met, /class="gl gl-met"/);
  assert.match(met, /Met/);
});
