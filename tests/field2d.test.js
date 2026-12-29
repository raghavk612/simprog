// The 2D field view's pure parts (src/ui/field2d): yards to pixels and back, which way each side attacks, the ball
// along a play's path, when a play resolves, the drive chart (one bar per play; a kick grey, a turnover red, a score
// gold, a change of possession splitting the bar and starting a new drive) and the hand-made fixture the preview page
// and the browser scenario play (tests/fixtures/footballEvents.json), which must keep to the engine contract.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  FOOTBALL_FIELD,
  toFieldX,
  fromFieldX,
  otherSide,
  fitRect,
  fieldScale,
  footballLayout,
  footballHeight,
  soccerLayout,
} from '../src/ui/field2d/geometry.js';
import { cleanPath, pathDuration, ballAt, trailTo, decidedAt } from '../src/ui/field2d/path.js';
import { TIMING, makeTimeline, frameAt } from '../src/ui/field2d/timeline.js';
import {
  classify,
  endSpot,
  playBar,
  revealBar,
  segmentDrives,
  nextSituation,
} from '../src/ui/field2d/driveChart.js';
import { travel, decided, playRoles, actorsAt, playResult } from '../src/ui/field2d/footballPlay.js';
import { makeLabel, DEFAULT_LABELS } from '../src/ui/field2d/labels.js';
import { football, footballScene } from '../src/ui/field2d/football.js';
import { soccer, soccerTravel, SOCCER_SAMPLE } from '../src/ui/field2d/soccer.js';
import { PALETTE_NAMES } from '../src/ui/field2d/palette.js';

const fixture = JSON.parse(
  fs.readFileSync(new URL('./fixtures/footballEvents.json', import.meta.url), 'utf8'),
);
const { events } = fixture;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const byKind = kind => events.find(e => e.kind === kind);
const scoreBefore = e => (e.n ? events[e.n - 1].score : { home: 0, away: 0 });
const TRIES = ['pat'];

// ---- Geometry ----

test('home attacks left to right and away right to left: a yard line is counted from the acting side’s own goal', () => {
  assert.equal(toFieldX('home', 27), 27);
  assert.equal(toFieldX('away', 27), 73);
  assert.equal(toFieldX('away', 100), 0, 'away scores at the left goal line');
  assert.equal(toFieldX('away', 105), -5, 'and the end zone behind it');
  for (const side of ['home', 'away'])
    for (const x of [-10, 0, 33.5, 50, 100, 110]) assert.equal(fromFieldX(side, toFieldX(side, x)), x);
  assert.equal(otherSide('home'), 'away');
  assert.equal(otherSide('away'), 'home');
});
test('yards become pixels and back again, end zones included', () => {
  const rect = { x: 20, y: 10, w: 1200, h: 533 },
    s = fieldScale(rect, { min: -10, max: 110, width: 53.3 });
  assert.equal(s.x(-10), 20);
  assert.equal(s.x(110), 1220);
  assert.equal(s.x(50), 620, 'midfield is the middle');
  assert.equal(s.x(0), 120, 'a goal line is ten yards in');
  assert.equal(s.y(0), 10);
  assert.ok(near(s.y(53.3), 543));
  assert.ok(near(s.len(10), 100), 'ten yards');
  for (const x of [-10, 0, 12.5, 50, 99, 110]) assert.ok(near(s.yardsX(s.x(x)), x, 1e-9), `x ${x}`);
  for (const y of [0, 17.78, 26.65, 53.3]) assert.ok(near(s.yardsY(s.y(y)), y, 1e-9), `y ${y}`);
  assert.deepEqual(s.px({ x: 50, y: 26.65 }), { x: 620, y: 10 + 266.5 });
});
test('a rectangle of a given shape is fitted inside a box and centred', () => {
  assert.deepEqual(fitRect({ x: 0, y: 0, w: 400, h: 400 }, 2), { x: 0, y: 100, w: 400, h: 200 });
  assert.deepEqual(fitRect({ x: 10, y: 10, w: 400, h: 100 }, 2), { x: 110, y: 10, w: 200, h: 100 });
});
test('the football layout keeps the field’s shape, puts the drive chart under it on the same yards, and fits its box', () => {
  for (const width of [366, 820, 1100]) {
    const height = footballHeight(width),
      l = footballLayout(width, height),
      shape = (FOOTBALL_FIELD.length + 2 * FOOTBALL_FIELD.endZone) / FOOTBALL_FIELD.width;
    assert.ok(near(l.field.w / l.field.h, shape, 1e-6), `${width}: the field is 120 by 53.3 yards`);
    assert.equal(l.chart.x, l.field.x);
    assert.equal(l.chart.w, l.field.w, 'the chart shares the field’s yards');
    assert.ok(l.chart.y >= l.field.y + l.field.h, 'under the field');
    assert.ok(l.chart.y + l.chart.h <= height + 1e-6, 'inside the canvas');
    assert.ok(l.field.x >= 0 && l.field.x + l.field.w <= width + 1e-6);
    assert.ok(l.chart.h >= 44, 'room for the bars');
  }
  // a box too short for its width: the field shrinks to fit and stays centred
  const squat = footballLayout(1000, 300);
  assert.ok(squat.field.w < 900);
  assert.ok(near(squat.field.x + squat.field.w / 2, 500, 1e-6));
  assert.ok(squat.chart.y + squat.chart.h <= 300 + 1e-6);
});

// ---- The ball along a path ----

test('a path is cleaned: times start at 0 and never run backwards, and points that are not numbers are dropped', () => {
  const path = cleanPath([
    { x: 10, y: 5, t: 2, a: 'snap' },
    { x: 'no', y: 5, t: 3, a: 'throw' },
    { x: 20, y: 5, t: 1.5, a: 'catch' },
    { x: 30, y: 5, t: 4, a: 'tackle' },
  ]);
  assert.deepEqual(
    path.map(p => p.t),
    [0, 0, 2],
  );
  assert.equal(pathDuration(path), 2);
  assert.deepEqual(cleanPath(undefined), []);
  assert.deepEqual(cleanPath([{ x: 1 }]), []);
  assert.equal(pathDuration([]), 0);
});
test('a run stays on the ground, a pass arcs and a punt arcs higher', () => {
  const run = byKind('run'),
    pass = events.find(e => e.kind === 'pass' && e.gain > 0),
    punt = byKind('punt');
  const peak = e => {
    const path = cleanPath(e.path);
    let top = 0;
    for (let t = 0; t <= pathDuration(path); t += 0.05) top = Math.max(top, ballAt(path, t, travel).h);
    return top;
  };
  assert.equal(peak(run), 0);
  assert.ok(peak(pass) > 1, 'a pass leaves the ground');
  assert.ok(peak(punt) > peak(pass) * 1.5, 'a punt hangs higher than a pass');
  // the ball is on the ground at both ends of a throw, and halfway between them at its top
  const p = cleanPath(pass.path),
    [thr, cat] = [p.find(q => q.a === 'throw'), p.find(q => q.a === 'catch')],
    mid = ballAt(p, (thr.t + cat.t) / 2, travel);
  assert.equal(ballAt(p, thr.t, travel).h, 0);
  assert.equal(ballAt(p, cat.t, travel).h, 0);
  assert.ok(mid.air && near(mid.x, (thr.x + cat.x) / 2) && near(mid.y, (thr.y + cat.y) / 2));
  assert.equal(ballAt(p, 99, travel).x, p.at(-1).x, 'after the play the ball lies where it ended');
  assert.equal(ballAt(p, -1, travel).x, p[0].x);
});
test('the ball is not carried back after an incompletion or a touchback: it is set down at the spot', () => {
  const inc = events.find(e => e.path.some(p => p.a === 'incomplete')),
    path = cleanPath(inc.path),
    [fell, spot] = [path.find(p => p.a === 'incomplete'), path.at(-1)];
  assert.equal(spot.a, 'spot');
  const waiting = ballAt(path, (fell.t + spot.t) / 2, travel);
  assert.deepEqual([waiting.x, waiting.y], [fell.x, fell.y], 'it lies where it fell');
  assert.deepEqual([ballAt(path, spot.t, travel).x, ballAt(path, spot.t, travel).y], [spot.x, spot.y]);
  assert.equal(travel(fell, spot, 20).mode, 'jump');
});
test('the trail is the path as far as the ball has come', () => {
  const pass = events.find(e => e.kind === 'pass' && e.gain > 0),
    path = cleanPath(pass.path),
    thr = path.find(q => q.a === 'throw');
  assert.deepEqual(trailTo(path, 0, travel), []);
  const part = trailTo(path, thr.t + 0.3, travel);
  assert.equal(part.length, 2);
  assert.deepEqual([part[0].mode, part[0].u], ['ground', 1]);
  assert.equal(part[1].mode, 'air');
  assert.ok(part[1].u > 0 && part[1].u < 1);
  assert.equal(trailTo(path, 99, travel).length, path.length - 1);
  assert.ok(trailTo(path, 99, travel).every(s => s.u === 1));
});

// ---- When a play resolves ----

test('a play resolves when its outcome is decided: the tackle, the sack, the ball hitting the ground, the kick at the posts', () => {
  const at = (e, a) => e.path.find(p => p.a === a).t;
  const run = byKind('run'),
    inc = events.find(e => e.path.some(p => p.a === 'incomplete')),
    td = byKind('td');
  assert.equal(decided(run), at(run, 'tackle'));
  assert.equal(decided(byKind('sack')), at(byKind('sack'), 'sack'));
  assert.equal(decided(inc), at(inc, 'incomplete'), 'before the ball is put back at the spot');
  assert.equal(decided(td), at(td, 'score'), 'the goal line, not the catch and not the end of the run');
  assert.equal(decided(byKind('fg')), at(byKind('fg'), 'good'));
  assert.equal(
    decided(byKind('turnover')),
    at(byKind('turnover'), 'tackle'),
    'an interception’s return counts',
  );
  assert.equal(decided(byKind('penalty')), 1.4, 'with no deciding action, the end of the path');
  assert.equal(decided({ side: 'home', kind: 'run' }), 0, 'and no path at all resolves at once');
  assert.equal(
    decidedAt(
      cleanPath([
        { x: 0, y: 0, t: 0, a: 'x' },
        { x: 1, y: 0, t: 3, a: 'y' },
      ]),
      new Set(['z']),
    ),
    3,
  );
});
test('resolved turns true during every fixture play, after its start and before it is done', () => {
  for (const e of events) {
    const tl = makeTimeline({ duration: pathDuration(cleanPath(e.path)), decidedAt: decided(e) });
    assert.ok(tl.resolveAt > 0, `${e.n} ${e.kind}: not resolved as it starts`);
    assert.ok(tl.resolveAt < tl.total, `${e.n} ${e.kind}: resolved before it is done`);
    assert.equal(frameAt(tl, 0).resolved, false);
    assert.equal(frameAt(tl, tl.resolveAt - 0.01).resolved, false);
    assert.equal(frameAt(tl, tl.resolveAt).resolved, true);
    assert.equal(frameAt(tl, tl.resolveAt).done, false);
    assert.equal(frameAt(tl, tl.total).done, true);
    assert.equal(frameAt(tl, tl.total).pathTime, tl.travel, 'it ends on the last point of the path');
  }
});
test('the timeline leads in, follows the path and holds its end; with reduced motion it shows the end at once', () => {
  const tl = makeTimeline({ duration: 4, decidedAt: 3 });
  assert.deepEqual(
    [tl.lead, tl.travel, tl.tail, tl.total, tl.resolveAt],
    [TIMING.lead, 4, TIMING.tail, TIMING.lead + 4 + TIMING.tail, TIMING.lead + 3],
  );
  assert.equal(frameAt(tl, TIMING.lead / 2).pathTime, 0, 'the snap waits for the lead-in');
  assert.equal(frameAt(tl, TIMING.lead + 1.5).pathTime, 1.5);
  assert.equal(frameAt(tl, 1).fade, 1);
  const still = makeTimeline({ duration: 4, decidedAt: 3, reduced: true }),
    first = frameAt(still, 0);
  assert.deepEqual([first.pathTime, first.resolved, first.done], [4, true, false]);
  assert.equal(first.fade, 0, 'the end state fades in');
  assert.equal(frameAt(still, TIMING.fade).fade, 1);
  assert.equal(frameAt(still, TIMING.fade / 2).pathTime, 4, 'and never moves');
  assert.equal(frameAt(still, still.total).done, true);
  assert.equal(still.total, TIMING.reducedHold, 'held long enough to read');
});

// ---- The drive chart ----

test('each fixture play is classed for its bar: kicks grey, turnovers red, scores gold, penalties flagged', () => {
  const tone = e => classify(e, scoreBefore(e)).tone;
  assert.equal(tone(byKind('run')), 'play');
  assert.equal(tone(byKind('sack')), 'play');
  assert.equal(tone(byKind('kickoff')), 'kick');
  assert.equal(tone(byKind('punt')), 'kick');
  assert.equal(tone(byKind('turnover')), 'turnover');
  assert.equal(tone(byKind('td')), 'score');
  assert.equal(tone(byKind('pat')), 'score');
  assert.equal(tone(byKind('fg')), 'score');
  assert.equal(classify(byKind('penalty'), scoreBefore(byKind('penalty'))).penalty, true);
  assert.equal(classify(byKind('run'), scoreBefore(byKind('run'))).penalty, false);
  // a missed kick is a kick, a failed fourth down is a turnover, and a score is read from the score when nothing else says
  const fg = byKind('fg'),
    missed = {
      ...fg,
      score: scoreBefore(fg),
      chance: { ...fg.chance, made: false },
      path: fg.path.map(p => (p.a === 'good' ? { ...p, a: 'miss' } : p)),
    };
  assert.equal(classify(missed, scoreBefore(fg)).tone, 'kick');
  assert.equal(classify(missed, scoreBefore(fg)).flips, true);
  const short = { ...byKind('run'), down: 4, toGo: 9, gain: 3 };
  assert.deepEqual(
    [classify(short, short.score).tone, classify(short, short.score).flips],
    ['turnover', true],
  );
  const bare = { side: 'home', kind: 'run', gain: 30, yardLine: 70, score: { home: 13, away: 0 } };
  assert.equal(classify(bare, { home: 7, away: 0 }).tone, 'score');
  assert.equal(classify(bare, { home: 13, away: 0 }).tone, 'play');
});
test('a bar is as long as the yards gained, drawn the way its side attacks', () => {
  const run = events[1],
    bar = playBar(run, scoreBefore(run));
  assert.deepEqual(bar.parts, [{ from: 27, to: 33, tone: 'play', side: 'home' }]);
  const awayRun = events[7];
  assert.deepEqual(playBar(awayRun, scoreBefore(awayRun)).parts, [
    { from: 81, to: 77, tone: 'play', side: 'away' },
  ]);
  const sack = byKind('sack');
  assert.deepEqual(playBar(sack, scoreBefore(sack)).parts, [
    { from: 51, to: 44, tone: 'play', side: 'home' },
  ]);
  const td = byKind('td');
  assert.deepEqual(
    playBar(td, scoreBefore(td)).parts,
    [{ from: 77, to: 100, tone: 'score', side: 'home' }],
    'a touchdown’s bar stops at the goal line',
  );
  const fg = byKind('fg');
  assert.deepEqual(
    playBar(fg, scoreBefore(fg)).parts,
    [{ from: 21, to: -10, tone: 'score', side: 'away' }],
    'a kick at goal runs to the posts on the end line',
  );
});
test('a change of possession splits the bar: the kick or the turnover, then the return the other way', () => {
  const punt = byKind('punt');
  assert.deepEqual(playBar(punt, scoreBefore(punt)).parts, [
    { from: 53, to: 88, tone: 'kick', side: 'home' },
    { from: 88, to: 81, tone: 'return', side: 'away' },
  ]);
  const pick = byKind('turnover');
  assert.deepEqual(playBar(pick, scoreBefore(pick)).parts, [
    { from: 77, to: 64, tone: 'turnover', side: 'away' },
    { from: 64, to: 70, tone: 'return', side: 'home' },
  ]);
  const kickoff = events[0];
  assert.deepEqual(playBar(kickoff, scoreBefore(kickoff)).parts, [
    { from: 60, to: 8, tone: 'kick', side: 'away' },
    { from: 8, to: 27, tone: 'return', side: 'home' },
  ]);
  const touchback = events[13];
  assert.deepEqual(
    playBar(touchback, scoreBefore(touchback)).parts,
    [{ from: 40, to: 103, tone: 'kick', side: 'home' }],
    'a touchback has no return',
  );
});
test('a bar grows with the ball while its play is drawn', () => {
  const run = playBar(events[1], scoreBefore(events[1]));
  assert.deepEqual(revealBar(run, { x: 24, flipped: false }).parts, [{ ...run.parts[0], to: 27 }]);
  assert.deepEqual(revealBar(run, { x: 30, flipped: false }).parts, [{ ...run.parts[0], to: 30 }]);
  assert.deepEqual(revealBar(run, { x: 40, flipped: false }).parts, run.parts);
  const punt = playBar(byKind('punt'), scoreBefore(byKind('punt')));
  assert.deepEqual(revealBar(punt, { x: 70, flipped: false }).parts, [{ ...punt.parts[0], to: 70 }]);
  assert.deepEqual(revealBar(punt, { x: 85, flipped: true }).parts, [
    punt.parts[0],
    { ...punt.parts[1], to: 85 },
  ]);
  assert.equal(revealBar(run, null), run, 'a play that is over shows its whole bar');
});
test('the fixture’s drives: a change of possession starts a new one, a kickoff opens the receiving side’s, a PAT stays with its touchdown', () => {
  const drives = segmentDrives(events);
  assert.deepEqual(
    drives.map(d => [d.side, d.bars.length, d.plays, d.yards, d.result]),
    [
      ['home', 7, 5, 26, 'punt'],
      ['away', 2, 2, 4, 'turnover'],
      ['home', 4, 2, 30, 'td'],
      ['away', 7, 5, 59, 'fg'],
      ['home', 2, 1, 3, null],
    ],
  );
  assert.equal(drives.flatMap(d => d.bars).length, events.length, 'one bar per play');
  assert.deepEqual(
    drives.flatMap(d => d.bars.map(b => b.n)),
    events.map(e => e.n),
  );
  assert.deepEqual(
    drives.map(d => d.open),
    [false, false, false, false, true],
  );
  assert.deepEqual(
    drives[0].bars.map(b => b.tone),
    ['kick', 'play', 'play', 'play', 'play', 'play', 'kick'],
  );
  assert.deepEqual(
    drives[2].bars.map(b => [b.tone, b.penalty]),
    [
      ['play', false],
      ['play', true],
      ['score', false],
      ['score', false],
    ],
  );
  // every play shown so far, one at a time: the last drive always holds the last play
  for (let i = 1; i <= events.length; i++)
    assert.equal(segmentDrives(events.slice(0, i)).at(-1).bars.at(-1).n, i - 1);
  assert.deepEqual(segmentDrives([]), []);
});
test('a penalty on fourth down replays the down: no turnover on downs, the drive goes on', () => {
  const delay = { n: 1, side: 'home', kind: 'penalty', down: 4, toGo: 3, yardLine: 40, gain: -5 },
    c = classify(delay);
  assert.deepEqual([c.tone, c.downs, c.flips, c.penalty], ['play', false, false, true]);
  assert.deepEqual(nextSituation(delay), {
    phase: 'scrimmage',
    side: 'home',
    down: 4,
    toGo: 8,
    yardLine: 35,
    goal: false,
  });
  // the defence's five yards on 4th & 8 leave 4th & 3, still home's ball
  const offside = { ...delay, toGo: 8, gain: 5, path: [{ x: 40, y: 26, t: 0, a: 'flag' }] };
  assert.equal(classify(offside).tone, 'play');
  assert.deepEqual(
    [nextSituation(offside).side, nextSituation(offside).down, nextSituation(offside).toGo],
    ['home', 4, 3],
  );
  const run = { n: 0, side: 'home', kind: 'run', down: 3, toGo: 5, yardLine: 38, gain: 2 },
    punt = { ...byKind('punt'), n: 2, down: 4, toGo: 8, yardLine: 35 },
    drives = segmentDrives([run, delay, punt]);
  assert.deepEqual(
    drives.map(d => [d.side, d.bars.length, d.result]),
    [['home', 3, 'punt']],
  );
});
test('a touchdown on a return ends the drive that lost the ball, and the try belongs to the side that scored', () => {
  const at = (x, t, a) => ({ x, y: 26, t, a }),
    run = {
      n: 0,
      side: 'home',
      kind: 'run',
      down: 3,
      toGo: 4,
      yardLine: 38,
      gain: 2,
      score: { home: 0, away: 0 },
    },
    punt = {
      n: 1,
      side: 'home',
      kind: 'punt',
      down: 4,
      toGo: 2,
      yardLine: 40,
      gain: 0,
      score: { home: 0, away: 6 },
      path: [at(40, 0, 'snap'), at(28, 1, 'punt'), at(85, 5, 'field'), at(0, 11, 'score')],
    },
    pat = {
      n: 2,
      side: 'away',
      kind: 'pat',
      down: 0,
      toGo: 0,
      yardLine: 97,
      gain: 0,
      score: { home: 0, away: 7 },
    },
    kickoff = { n: 3, side: 'away', kind: 'kickoff', yardLine: 40, gain: 0, score: { home: 0, away: 7 } },
    summary = list => segmentDrives(list).map(d => [d.side, d.bars.map(b => b.n), d.plays, d.result, d.open]);
  // the punt return: home punted, away scored
  assert.deepEqual(summary([run, punt, pat, kickoff]), [
    ['home', [0, 1], 1, 'punt', false],
    ['away', [2], 0, 'return-td', false],
    ['home', [3], 0, null, true],
  ]);
  assert.deepEqual(summary([run, punt]), [['home', [0, 1], 1, 'punt', false]]);
  // a pick-six
  const pick = {
    ...run,
    n: 1,
    kind: 'pass',
    down: 4,
    score: { home: 0, away: 6 },
    path: [at(38, 0, 'snap'), at(32, 1.5, 'throw'), at(50, 2.5, 'intercept'), at(0, 7, 'score')],
  };
  assert.deepEqual(summary([run, pick, pat, kickoff]), [
    ['home', [0, 1], 2, 'turnover', false],
    ['away', [2], 0, 'return-td', false],
    ['home', [3], 0, null, true],
  ]);
  // a kickoff returned all the way: the receiving side's drive is the touchdown, and its try stays with it
  const returned = {
      n: 0,
      side: 'away',
      kind: 'kickoff',
      yardLine: 40,
      gain: 0,
      score: { home: 6, away: 0 },
      path: [at(40, 0, 'kick'), at(95, 4, 'field'), at(0, 10, 'score')],
    },
    homePat = { ...pat, n: 1, side: 'home', score: { home: 7, away: 0 } };
  assert.deepEqual(summary([returned, homePat]), [['home', [0, 1], 0, 'td', false]]);
  // and a touchdown of the side's own still keeps its try
  assert.equal(
    segmentDrives(events)
      .find(d => d.result === 'td')
      .bars.at(-1).kind,
    'pat',
  );
});
test('a same-side run of plays is split where a drive ended: a punt the kicking side recovers starts a new drive', () => {
  const punt = byKind('punt'),
    muffed = {
      ...punt,
      path: punt.path.filter(p => p.a !== 'field').map(p => (p.a === 'tackle' ? { ...p, a: 'kept' } : p)),
    },
    after = { ...events[1], n: 2, side: 'home', yardLine: 81 },
    drives = segmentDrives([{ ...events[5], n: 0 }, { ...muffed, n: 1 }, after]);
  assert.deepEqual(
    drives.map(d => [d.side, d.bars.length]),
    [
      ['home', 2],
      ['home', 1],
    ],
  );
  assert.deepEqual(
    [nextSituation(muffed).side, nextSituation(muffed).yardLine, nextSituation(muffed).down],
    ['home', 81, 1],
    'the kicking side keeps it where it recovered',
  );
});
test('a kick nobody returns (out of bounds, downed, left to land) is the receiving side’s ball where it stopped', () => {
  const at = (x, t, a) => ({ x, y: 20, t, a }),
    punt = end => ({
      n: 6,
      side: 'home',
      kind: 'punt',
      down: 4,
      toGo: 8,
      yardLine: 40,
      gain: 0,
      path: [at(40, 0, 'snap'), at(28, 1.1, 'punt'), at(85, 5, end)],
    });
  for (const end of ['oob', 'down', 'land'])
    assert.deepEqual(
      nextSituation(punt(end)),
      { phase: 'scrimmage', side: 'away', down: 1, toGo: 10, yardLine: 15, goal: false },
      `a punt that ends ${end} at the 15`,
    );
  const kickoff = {
    n: 0,
    side: 'away',
    kind: 'kickoff',
    yardLine: 40,
    gain: 0,
    path: [at(40, 0, 'kick'), at(70, 3, 'oob'), at(65, 4, 'spot')],
  };
  assert.deepEqual(
    [nextSituation(kickoff).side, nextSituation(kickoff).yardLine],
    ['home', 35],
    'a kickoff out of bounds: the receiving side’s ball at the spot',
  );
  const onside = { ...kickoff, path: [at(40, 0, 'kick'), at(52, 2, 'kept')] };
  assert.deepEqual(
    [nextSituation(onside).side, nextSituation(onside).yardLine],
    ['away', 52],
    'an onside kick the kickers recover is theirs',
  );
  // the scene at rest after the punt out of bounds: away's ball, its line to gain towards the left goal
  const scene = footballScene({
    ...frameOf(0),
    model: football.model([punt('oob')]),
    event: punt('oob'),
    pathTime: 5,
  });
  assert.deepEqual(scene.lines, { scrimmage: 85, gain: 75 });
});

// ---- The fixture keeps the contract ----

test('every fixture event has the contract’s shape', () => {
  const kinds = new Set(events.map(e => e.kind));
  for (const k of ['kickoff', 'run', 'pass', 'sack', 'punt', 'turnover', 'td', 'pat', 'fg', 'penalty'])
    assert.ok(kinds.has(k), `a ${k}`);
  assert.ok(
    events.some(e => e.kind === 'pass' && e.gain > 0),
    'a completed pass',
  );
  assert.ok(
    events.some(e => e.path.some(p => p.a === 'incomplete')),
    'an incompletion',
  );
  let score = { home: 0, away: 0 },
    clock = Infinity;
  events.forEach((e, i) => {
    const at = `event ${i} (${e.kind})`;
    assert.equal(e.n, i, at);
    assert.ok(['home', 'away'].includes(e.side), at);
    assert.ok(e.clock.period >= 1 && e.clock.sec <= clock && e.clock.sec >= 0, `${at}: the clock runs down`);
    clock = e.clock.sec;
    assert.match(e.text.key, /^football\./, at);
    assert.ok(fixture.strings[e.text.key], `${at}: ${e.text.key} has English`);
    for (const m of fixture.strings[e.text.key].matchAll(/\{\{(\w+)\}\}/g))
      assert.ok(m[1] in e.text.params, `${at}: ${m[1]}`);
    for (const id of e.players) assert.ok(fixture.players[id], `${at}: player ${id}`);
    assert.ok(e.score.home >= score.home && e.score.away >= score.away, `${at}: the score never drops`);
    score = e.score;
    for (const k of ['down', 'toGo', 'yardLine', 'gain']) assert.equal(typeof e[k], 'number', `${at}: ${k}`);
    assert.ok(e.path.length >= 2 && e.path[0].t === 0, `${at}: a path from 0 s`);
    e.path.forEach((p, j) => {
      assert.ok(p.x >= -10 && p.x <= 110 && p.y >= 0 && p.y <= 53.3, `${at}: point ${j} is on the field`);
      assert.ok(j === 0 || p.t > e.path[j - 1].t, `${at}: time moves on`);
      assert.equal(typeof p.a, 'string', at);
    });
    assert.equal(e.path[0].x, e.yardLine, `${at}: the path starts at the line of scrimmage`);
    if (e.chance) {
      const sum = e.chance.base + e.chance.factors.reduce((s, f) => s + f.pp, 0) / 100;
      assert.ok(near(e.chance.p, sum, 1e-9), `${at}: p is the base plus its factors`);
      assert.ok(e.chance.p > 0 && e.chance.p < 1, at);
      assert.equal(typeof e.chance.made, 'boolean', at);
    }
  });
  assert.deepEqual(score, { home: 7, away: 3 });
});
test('the end of each play’s path is the next play’s line of scrimmage, a score’s included', () => {
  for (let i = 0; i + 1 < events.length; i++) {
    const e = events[i],
      next = events[i + 1],
      at = `after event ${i} (${e.kind})`;
    assert.equal(
      toFieldX(e.side, endSpot(e)),
      toFieldX(next.side, next.yardLine),
      `${at}: the ball is snapped where it was left`,
    );
    if (next.kind === 'pat') {
      assert.equal(next.yardLine, FOOTBALL_FIELD.tryLine, `${at}: the try is snapped at the 3 (NFHS 8-3-1)`);
      assert.equal(next.side, e.side);
    }
    if (TRIES.includes(e.kind) || e.kind === 'fg') {
      assert.equal(next.kind, 'kickoff', `${at}: the scoring side kicks off`);
      assert.equal(next.yardLine, FOOTBALL_FIELD.kickoffLine, `${at}: from its own 40 (NFHS 6-1-1)`);
      assert.equal(next.side, e.side);
    }
  }
});
test('after a score the ball is set down at the next snap, not carried there', () => {
  for (const e of events.filter(x => x.kind === 'td' || TRIES.includes(x.kind) || x.kind === 'fg')) {
    const path = cleanPath(e.path),
      [goal, spot] = path.slice(-2),
      held = ballAt(path, (goal.t + spot.t) / 2, travel);
    assert.equal(spot.a, 'spot', `${e.n} ${e.kind}: it ends with the spot`);
    assert.equal(travel(goal, spot, 50).mode, 'jump', `${e.n}`);
    assert.deepEqual([held.x, held.y, held.h], [goal.x, goal.y, 0], `${e.n}: it waits where the play ended`);
    assert.ok(decided(e) <= goal.t, `${e.n}: decided before it is spotted`);
    const scene = footballScene({ ...frameOf(e.n + 1), pathTime: spot.t });
    assert.equal(scene.ball.x, toFieldX(e.side, spot.x), `${e.n}: drawn at the spot at the end`);
    assert.equal(scene.trail.at(-1).mode, 'jump', `${e.n}: no stretch is drawn to it`);
  }
});
test('the situation after each play is the next play’s down, distance, spot and side', () => {
  for (let i = 0; i + 1 < events.length; i++) {
    const next = events[i + 1],
      s = nextSituation(events[i], scoreBefore(events[i])),
      at = `after event ${i} (${events[i].kind})`;
    assert.equal(s.side, next.side, at);
    assert.equal(s.yardLine, next.yardLine, at);
    assert.equal(
      s.phase,
      next.kind === 'kickoff' ? 'kickoff' : next.kind === 'pat' ? 'try' : 'scrimmage',
      at,
    );
    if (s.phase === 'scrimmage') assert.deepEqual([s.down, s.toGo], [next.down, next.toGo], at);
  }
  // inside the 10 it is goal to go, and a first down is ten yards from wherever the ball is
  const run = { ...events[9], yardLine: 80, gain: 14 };
  assert.deepEqual(nextSituation(run, run.score), {
    phase: 'scrimmage',
    side: 'home',
    down: 1,
    toGo: 6,
    yardLine: 94,
    goal: true,
  });
});

// ---- The players drawn ----

test('the key players are read from the event: passer and receiver, carrier and tackler, kicker and returner', () => {
  const roles = e => playRoles(e).map(r => `${r.role}:${r.team}:${r.id}`);
  assert.deepEqual(roles(events[2]), ['passer:home:1', 'receiver:home:3', 'tackler:away:109']);
  assert.deepEqual(roles(events[1]), ['carrier:home:2', 'tackler:away:105']);
  assert.deepEqual(roles(byKind('sack')), ['passer:home:1', 'tackler:away:108']);
  assert.deepEqual(roles(byKind('punt')), ['kicker:home:5', 'returner:away:107', 'tackler:home:6']);
  assert.deepEqual(roles(byKind('turnover')), ['passer:away:101', 'defender:home:7', 'tackler:away:102']);
  assert.deepEqual(roles(byKind('fg')), ['kicker:away:104']);
  assert.deepEqual(roles(byKind('penalty')), []);
  // an adapter may name them itself
  assert.deepEqual(playRoles({ ...events[1], roles: [{ id: 9, role: 'carrier', team: 'home' }] }), [
    { id: 9, role: 'carrier', team: 'home' },
  ]);
});
test('the players move with the play: the passer stays where he threw, the receiver meets the ball, the tackler arrives at the tackle', () => {
  const pass = events[2],
    at = a => pass.path.find(p => p.a === a),
    who = (t, role) => actorsAt(pass, t).find(a => a.role === role);
  assert.deepEqual([who(4, 'passer').x, who(4, 'passer').y], [at('throw').x, at('throw').y]);
  assert.equal(who(1, 'passer').ball, true, 'he has the ball until he throws it');
  assert.equal(who(at('throw').t + 0.1, 'passer').ball, false);
  const catchAt = who(at('catch').t, 'receiver');
  assert.ok(near(catchAt.x, at('catch').x, 1e-6) && near(catchAt.y, at('catch').y, 1e-6));
  assert.equal(who(at('catch').t + 0.1, 'receiver').ball, true);
  assert.equal(who(0, 'receiver').x, pass.yardLine, 'the receiver starts on the line');
  const end = who(at('tackle').t, 'tackler');
  assert.ok(Math.hypot(end.x - at('tackle').x, end.y - at('tackle').y) < 1.5, 'the tackler is at the tackle');
  assert.ok(
    Math.hypot(who(0, 'tackler').x - at('tackle').x, who(0, 'tackler').y - at('tackle').y) > 4,
    'and came from somewhere',
  );
  // a punt: the returner waits under the ball, then carries it
  const punt = byKind('punt'),
    field = punt.path.find(p => p.a === 'field'),
    ret = t => actorsAt(punt, t).find(a => a.role === 'returner');
  assert.deepEqual([ret(1).x, ret(1).y, ret(1).ball], [field.x, field.y, false]);
  assert.equal(ret(field.t + 0.5).ball, true);
  for (const e of events)
    for (const a of actorsAt(e, decided(e)))
      assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y), `${e.n}: ${a.role} has a place`);
});
test('each play has a result to show when it resolves', () => {
  const result = e => playResult(e, playBar(e, scoreBefore(e)));
  assert.deepEqual(result(events[1]), { key: 'field2d.result.gain', params: { n: 6 }, tone: 'play' });
  assert.deepEqual(result(byKind('sack')), { key: 'field2d.result.sack', params: { n: 7 }, tone: 'play' });
  assert.equal(result(events[3]).key, 'field2d.result.incomplete');
  assert.equal(result(byKind('turnover')).key, 'field2d.result.interception');
  assert.deepEqual(result(byKind('punt')), { key: 'field2d.result.punt', params: { n: 35 }, tone: 'kick' });
  assert.equal(result(byKind('td')).key, 'field2d.result.touchdown');
  assert.equal(result(byKind('pat')).key, 'field2d.result.good');
  assert.equal(result(byKind('fg')).key, 'field2d.result.fieldGoal');
  assert.equal(result(events[13]).key, 'field2d.result.touchback');
  assert.equal(result(byKind('penalty')).key, 'field2d.result.flag');
  assert.deepEqual(result(events[16]), { key: 'field2d.result.loss', params: { n: 2 }, tone: 'play' });
  for (const e of events) assert.ok(DEFAULT_LABELS[result(e).key], `${e.n}: ${result(e).key} has words`);
});

// ---- Words ----

test('labels come from the page’s translator, or from the English kept with the view', () => {
  const label = makeLabel();
  assert.equal(label('field2d.downDistance', { down: '2nd', toGo: 6 }), '2nd & 6');
  assert.equal(label('field2d.result.gain', { n: 6 }), '+6 yd');
  assert.equal(label('field2d.nope'), 'field2d.nope', 'a missing key shows itself');
  const fr = makeLabel((key, params) => (key === 'field2d.result.gain' ? `+${params.n} v` : key));
  assert.equal(fr('field2d.result.gain', { n: 6 }), '+6 v');
  assert.equal(fr('field2d.cell.drive'), 'Drive', 'a key the page lacks falls back to English');
});
test('the strings file gives every label in all seven languages with the same placeholders', () => {
  const strings = JSON.parse(
      fs.readFileSync(new URL('../src/ui/field2d/strings.json', import.meta.url), 'utf8'),
    ),
    holes = s =>
      [...String(s).matchAll(/\{\{(\w+)\}\}/g)]
        .map(m => m[1])
        .sort()
        .join();
  assert.deepEqual(Object.keys(strings).sort(), ['en', 'es', 'fr', 'hi', 'it', 'ja', 'zh']);
  assert.deepEqual(strings.en, DEFAULT_LABELS, 'English is the view’s own fallback');
  for (const [lang, table] of Object.entries(strings)) {
    assert.deepEqual(Object.keys(table).sort(), Object.keys(DEFAULT_LABELS).sort(), lang);
    for (const [k, v] of Object.entries(table))
      assert.equal(holes(v), holes(DEFAULT_LABELS[k]), `${lang} ${k}`);
  }
});

// ---- The football renderer's scene ----

const env = {
  teams: fixture.teams,
  label: makeLabel(),
  up: s => s.toUpperCase(),
  playerOf: id => fixture.players[id] ?? null,
};
// The frame view.js hands the renderer: the events so far, the last of them `pathTime` seconds along its path.
const frameOf = (count, { pathTime = null, resolved = true, atRest = true, situation = null } = {}) => {
  const event = events[count - 1] ?? null;
  return {
    width: 900,
    height: football.heightFor(900),
    model: football.model(events.slice(0, count)),
    env,
    event,
    pathTime: pathTime ?? (event ? football.plan(event).duration : 0),
    resolved: event ? resolved : false,
    atRest,
    fade: 1,
    sinceResolved: 1,
    reduced: false,
    situation,
  };
};

test('while a play is drawn the field shows the situation it was snapped in, and nothing the play has not yet done', () => {
  // the 18-yard pass on 2nd & 4 from the LW 33, with the ball in the air
  const live = frameOf(3, { pathTime: 2.5, resolved: false, atRest: false }),
    scene = footballScene(live);
  assert.deepEqual(scene.lines, { scrimmage: 33, gain: 37 });
  assert.ok(scene.ball.h > 0, 'the ball is in the air');
  assert.equal(scene.result, null, 'no result before it resolves');
  assert.equal(scene.bars.length, 3, 'the kickoff, the run and this play');
  assert.equal(scene.bars.at(-1).parts[0].to, scene.ball.x, 'its bar has grown as far as the ball has come');
  assert.deepEqual([scene.drive.plays, scene.drive.yards], [1, 6], 'the drive does not count it yet');
  const cells = Object.fromEntries(football.cells(live).map(c => [c.id, c.value]));
  assert.deepEqual(cells, { down: '2nd & 4', ballOn: 'LW 33', drive: 'LW · 1 play, 6 yd' });
  assert.match(
    football.summary(live),
    /^Football field, seen from above\. Lake Washington ball\. 2nd & 4, Ball on LW 33\./,
  );
});
test('once a play resolves its result shows and the drive counts it; at rest the lines are the next snap’s', () => {
  const tail = frameOf(3, { atRest: false }),
    resolved = footballScene(tail);
  assert.equal(resolved.result.key, 'field2d.result.gain');
  assert.deepEqual([resolved.result.x, resolved.result.y], [51, 11], 'over the tackle');
  assert.deepEqual([resolved.drive.plays, resolved.drive.yards], [2, 24]);
  assert.deepEqual(
    resolved.lines,
    { scrimmage: 33, gain: 37 },
    'the snap’s lines stay until the play is done',
  );
  const rest = footballScene(frameOf(3));
  assert.deepEqual(rest.lines, { scrimmage: 51, gain: 61 });
  assert.deepEqual(Object.fromEntries(football.cells(frameOf(3)).map(c => [c.id, c.value])), {
    down: '1st & 10',
    ballOn: 'JUA 49',
    drive: 'LW · 2 plays, 24 yd',
  });
  // the page knows the real situation (a penalty the event did not carry): it replaces the one worked out
  const told = footballScene(
    frameOf(3, {
      situation: { phase: 'scrimmage', side: 'home', down: 1, toGo: 20, yardLine: 41, goal: false },
    }),
  );
  assert.deepEqual(told.lines, { scrimmage: 41, gain: 61 });
});
test('until a play resolves its bar gives nothing away: no turnover or score tone, no return touchdown', () => {
  const told = new Set();
  events.forEach((e, i) => {
    if (!e.path) return;
    const full = footballScene(frameOf(i + 1)).bars.at(-1),
      tl = makeTimeline(football.plan(e), TIMING),
      shown = [0, tl.resolveAt - 0.01].map(t => frameAt(tl, t)),
      neutral = ['kickoff', 'punt', 'fg', 'pat'].includes(e.kind) ? 'kick' : 'play';
    told.add(full.tone);
    for (const { pathTime } of shown) {
      const bar = footballScene(frameOf(i + 1, { pathTime, resolved: false, atRest: false })).bars.at(-1),
        at = `${e.n} ${e.kind} at ${pathTime}s`;
      assert.equal(bar.tone, neutral, at);
      for (const part of bar.parts)
        assert.equal(part.tone, part.side === e.side ? neutral : 'return', `${at}: a part`);
    }
    const resolved = footballScene(frameOf(i + 1, { atRest: false })).bars.at(-1);
    assert.equal(resolved.tone, full.tone, `${e.n} ${e.kind}: resolved, it shows what it was`);
  });
  for (const tone of ['turnover', 'score', 'kick', 'play'])
    assert.ok(told.has(tone), `the fixture has a ${tone}`);
});
test('away’s plays are drawn right to left, and a kick or a try has no line to gain', () => {
  const away = footballScene(frameOf(8, { pathTime: 0, resolved: false, atRest: false }));
  assert.deepEqual(away.lines, { scrimmage: 81, gain: 71 }, 'away’s 19, ten yards towards the left goal');
  assert.equal(away.ball.x, 81);
  assert.ok(
    away.actors.every(a => a.x >= 70 && a.x <= 100),
    'the players are on away’s side of the field',
  );
  assert.equal(
    footballScene(frameOf(1, { pathTime: 0, resolved: false, atRest: false })).lines,
    null,
    'a kickoff',
  );
  assert.deepEqual(footballScene(frameOf(13, { pathTime: 0, resolved: false, atRest: false })).lines, {
    scrimmage: 97,
    gain: null,
  });
  assert.deepEqual(Object.fromEntries(football.cells(frameOf(12)).map(c => [c.id, c.value])), {
    down: 'Extra point',
    ballOn: 'JUA 3',
    drive: 'LW · 2 plays, 30 yd',
  });
  assert.equal(football.cells(frameOf(13))[0].value, 'Kickoff');
});
test('the drive chart shows one bar per play of the drive the last play belongs to', () => {
  const drives = segmentDrives(events);
  let shown = 0;
  for (let count = 1; count <= events.length; count++) {
    const scene = footballScene(frameOf(count)),
      drive = drives.find(d => d.bars.some(b => b.n === count - 1));
    assert.equal(
      scene.bars.length,
      drive.bars.findIndex(b => b.n === count - 1) + 1,
      `after play ${count - 1}`,
    );
    assert.equal(scene.drive.side, drive.side);
    shown += 1;
  }
  assert.equal(shown, events.length);
  const idle = footballScene(frameOf(0));
  assert.deepEqual([idle.idle, idle.bars.length, idle.lines], [true, 0, null]);
  assert.deepEqual(
    football.cells(frameOf(0)).map(c => c.value),
    ['–', '–', 'None yet'],
  );
  assert.match(football.summary(frameOf(0)), /No play yet\.$/);
});
test('the soccer stub plans a play from its path and says where the ball is', () => {
  const [save, goal] = SOCCER_SAMPLE;
  assert.deepEqual(soccer.plan(save), { duration: 4.8, decidedAt: 4.8 });
  // a goal is decided on the line, and its play lasts until the ball lies still in the net (tests/goalNet.test.js)
  assert.equal(soccer.plan(goal).decidedAt, 2.3);
  assert.ok(soccer.plan(goal).duration > 2.3 + 0.5 && soccer.plan(goal).duration < 2.3 + 4);
  const frame = { event: save, pathTime: 2.1, resolved: false, env };
  assert.ok(soccer.snapshot(frame).ball.x > 55 && soccer.snapshot(frame).ball.x < 74);
  assert.equal(soccer.snapshot({ ...frame, pathTime: 3.5 }).ball.h > 0, true, 'a cross is lofted');
  assert.equal(soccerTravel({ a: 'pass' }, { a: 'shot' }, 20).mode, 'ground');
  for (const method of ['heightFor', 'plan', 'model', 'draw', 'cells', 'legend', 'summary', 'snapshot'])
    for (const renderer of [football, soccer])
      assert.equal(typeof renderer[method], 'function', `${renderer.id}.${method}`);
  assert.ok(soccerLayout(800, soccer.heightFor(800)).pitch.w > 700);
});
test('the stylesheet takes every colour from a theme token, and names each colour the canvas asks for', () => {
  const css = fs
      .readFileSync(new URL('../src/ui/css/field2d.css', import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, ''),
    theme = fs.readFileSync(new URL('../src/theme.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'no hex colour');
  assert.doesNotMatch(css, /\brgba?\(|\bhsla?\(/, 'no literal colour');
  assert.doesNotMatch(
    css,
    /gradient\(|theme-light|\binfinite\b|text-transform|italic/,
    'what tests/theme.test.js forbids in src/ui/css',
  );
  for (const [decl] of css.matchAll(/font(?:-size)?:[^;]*;/g))
    assert.doesNotMatch(
      decl.replace(/calc\(\d+px \* var\(--ts, 1\) \* var\(--ls, 1\)\)/g, ''),
      /\dpx/,
      `${decl} a font size follows the text-size setting`,
    );
  for (const name of PALETTE_NAMES)
    assert.match(css, new RegExp(`--f2d-${name}:\\s*var\\(--[a-z0-9-]+\\)`), name);
  for (const m of css.matchAll(/var\((--(?!f2d-|ts\b|ls\b|display\b|body\b)[a-z0-9-]+)/g))
    assert.ok(theme.includes(`${m[1]}:`), `${m[1]} is a theme token`);
});
test('an event with nowhere on the field (a timeout) leaves the field, the lines and the chart as the last play left them', () => {
  const timeout = {
      n: 3,
      side: 'home',
      kind: 'timeout',
      score: events[2].score,
      clock: { period: 1, sec: 652 },
    },
    so = [...events.slice(0, 3), timeout],
    frame = {
      ...frameOf(3),
      model: football.model(so),
      event: timeout,
      pathTime: 0,
      resolved: false,
      atRest: false,
    },
    scene = footballScene(frame),
    rest = footballScene(frameOf(3));
  assert.deepEqual(football.plan(timeout), { duration: 0, decidedAt: 0 });
  assert.deepEqual(scene.lines, rest.lines);
  assert.deepEqual(scene.ball, rest.ball);
  assert.equal(scene.bars.length, rest.bars.length, 'no bar for it');
  assert.deepEqual([scene.drive.plays, scene.drive.yards], [rest.drive.plays, rest.drive.yards]);
  assert.deepEqual(football.cells(frame), football.cells(frameOf(3)));
  assert.equal(football.snapshot(frame).bars, 3);
  // and as the very first event it draws an empty field
  const first = { ...frame, model: football.model([timeout]) };
  assert.equal(footballScene(first).idle, true);
  assert.deepEqual(football.model([timeout]).drives, []);
});
test('the legend draws each key as the chart does: a cross for a turnover, a diamond for a score, both sides for a play', () => {
  const css = fs
      .readFileSync(new URL('../src/ui/css/field2d.css', import.meta.url), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, ''),
    // every declaration made for `selector`, alone or in a list
    rule = selector =>
      [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(m => m[1].split(',').some(s => s.trim() === selector))
        .map(m => m[2])
        .join(';'),
    points = body =>
      (/clip-path:\s*polygon\(([^)]*)\)/.exec(body)?.[1] ?? '').split(',').filter(Boolean).length;
  const cross = rule('.f2d-key-turnover .f2d-swatch::after'),
    diamond = rule('.f2d-key-score .f2d-swatch::after');
  assert.match(cross, /var\(--f2d-turnover\)/);
  assert.equal(points(cross), 12, 'a turnover’s key ends in a cross');
  assert.match(diamond, /var\(--f2d-score\)/);
  assert.equal(points(diamond), 4, 'a score’s key ends in a diamond');
  assert.match(rule('.f2d-key-turnover .f2d-swatch::before'), /var\(--f2d-turnover\)/, 'after its bar');
  assert.match(rule('.f2d-key-score .f2d-swatch::before'), /var\(--f2d-score\)/);
  const flag = rule('.f2d-key-penalty .f2d-swatch::after');
  assert.match(flag, /var\(--f2d-flag\)/);
  assert.equal(points(flag), 3, 'a penalty’s key has its flag');
  for (const key of ['play', 'loss', 'penalty']) {
    assert.match(rule('.f2d-swatch'), /var\(--f2d-home\)/);
    assert.match(
      rule(`.f2d-key-${key} .f2d-swatch::before`),
      /var\(--f2d-away\)/,
      `${key}: either side’s colour`,
    );
  }
});
