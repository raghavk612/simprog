// The crowd that follows the game: its level (src/crowdTension.js crowdLevel) from the margin, the time left, a scoring
// run and the night's stakes, never ahead of the play being drawn; the play call's crowd lines (crowdNotes); the
// ambience's gain curve (audio.js crowdGain); the fans' bounce (crowd.js bounceLevel); and the home court
// (engine.js homeCourt, visitorCourt) in the shot chance.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { t } from '../src/i18n/index.js';
import { gameStakes } from '../src/stakes.js';
import { CROWD, crowdLevel, crowdNotes, scoringRun, drawnScore, lateness } from '../src/crowdTension.js';
import { crowdGain, CROWD_BED } from '../src/audio.js';
import { bounceLevel } from '../src/crowd.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const varsity = () => E.createGame(data, 'Crowd', 'elite', 7);

// A match between possessions: `n` possessions played, the score, the clock where it stands.
const restMatch = ({ home = 0, away = 0, n = 48, period = E.periodOf(n), sec = 480, events = [] } = {}) => ({
  home,
  away,
  possession: n,
  clock: { period, sec },
  fouls: { home: [0, 0, 0, 0], away: [0, 0, 0, 0] },
  events,
});
// A match whose possessions are given as [kangsPoints, visitorsPoints, clock sec at the end] in the 4th quarter,
// starting at `start` – `start` after possession 48. Each play takes half the possession's seconds.
function playedMatch(trips, { home = 40, away = 40, startSec = 480 } = {}) {
  const events = [];
  let h = home,
    a = away,
    sec = startSec;
  trips.forEach(([hp, ap, end], i) => {
    const spent = sec - end;
    h += hp;
    a += ap;
    events.push({
      number: 49 + i,
      home: h,
      visitor: a,
      plays: [
        { team: 'home', points: hp, sec: spent / 2 },
        { team: 'away', points: ap, sec: spent / 2 },
      ],
      clock: { period: 4, sec: end },
      tf: [0, 0],
    });
    sec = end;
  });
  // the possession before the first: where the 4th quarter started
  events.unshift({ number: 48, home, visitor: away, plays: [], clock: { period: 3, sec: 0 }, tf: [0, 0] });
  return { ...restMatch({ home: h, away: a, n: 48 + trips.length, period: 4, sec }), events };
}
const shownAt = (m, number, index, resolved, extra = {}) => ({
  event: m.events.find(e => e.number === number),
  index,
  resolved,
  ...extra,
});

test('crowdLevel rises monotonically as a tied game’s 4th quarter runs out, and through the whole game', () => {
  // Arrange
  const quarter = [],
    game = [];

  // Act
  for (let sec = 480; sec >= 0; sec -= 10)
    quarter.push(crowdLevel(restMatch({ n: 56, period: 4, sec }), null));
  for (let p = 1; p <= 4; p++)
    for (let sec = 480; sec >= 0; sec -= 40) game.push(lateness({ period: p, sec }));

  // Assert
  quarter.slice(1).forEach((v, i) => assert.ok(v >= quarter[i], `${v} after ${quarter[i]}`));
  assert.ok(
    quarter.at(-1) - quarter[0] >= 0.3,
    'the horn of a tied game is much louder than the 4th’s start',
  );
  assert.ok(quarter.at(-1) >= 0.7);
  game.slice(1).forEach((v, i) => assert.ok(v >= game[i]));
  assert.equal(lateness({ period: 1, sec: 480 }), 0);
  assert.equal(lateness({ period: 4, sec: 480 }), 0.4);
  assert.equal(lateness({ period: 4, sec: 0 }), 1);
  assert.equal(lateness({ period: 5, sec: 200 }), 1);
});

test('a 20-point margin keeps the crowd low, whatever the night, the clock or a run', () => {
  // Arrange: an elimination game against Juanita, the biggest night there is
  const s = varsity(),
    night = gameStakes(
      s,
      s.schedule.findIndex((g, i) => i >= E.seasonPlan(s).cut && g.opponent === E.RIVAL),
    ),
    run = playedMatch(
      [
        [3, 0, 400],
        [3, 0, 320],
        [2, 0, 240],
        [2, 0, 30],
      ],
      { home: 50, away: 40 },
    );

  // Act
  const levels = [];
  for (let sec = 480; sec >= 0; sec -= 30)
    for (const stakes of [null, night])
      levels.push(crowdLevel(restMatch({ home: 70, away: 50, n: 60, period: 4, sec }), stakes));
  const withRun = crowdLevel(run, night);

  // Assert
  assert.ok(night.tags.includes('run') && night.tags.includes('rivalry'));
  assert.equal(run.home - run.away, 20);
  assert.ok(scoringRun(run), 'the Kangs are on a 10–0 run');
  for (const v of [...levels, withRun]) assert.ok(v <= 0.3, `${v} is low`);
});

test('the night, a run and a close score each make the gym louder; old saves and no match are safe', () => {
  // Arrange
  const s = varsity(),
    plain = gameStakes(s, 1), // Redmond at home: nothing special
    big = gameStakes(s, 14), // Juanita at home in the run
    m = restMatch({ home: 30, away: 30, n: 30, sec: 200 }),
    // the last four possessions: 2–2, 2–0, 0–2, 2–0 (no run), or 3–0, 2–0, 2–0, 0–0 after a 2–2 (a 7–0 run)
    noRun = playedMatch([
      [2, 2, 450],
      [2, 0, 420],
      [0, 2, 390],
      [2, 0, 360],
    ]),
    run = playedMatch([
      [2, 2, 450],
      [3, 0, 420],
      [2, 0, 390],
      [2, 0, 360],
      [0, 0, 330],
    ]),
    sameScore = restMatch({ home: run.home, away: run.away, n: run.possession, period: 4, sec: 330 });

  // Act / Assert
  assert.deepEqual(plain.tags, []);
  assert.ok(crowdLevel(m, big) > crowdLevel(m, plain));
  assert.equal(crowdLevel(m, null), crowdLevel(m, plain));
  assert.ok(crowdLevel(restMatch({ home: 30, away: 26, n: 30, sec: 200 }), null) < crowdLevel(m, null));
  assert.equal(scoringRun(noRun), null);
  assert.deepEqual(scoringRun(run), { team: 'home', points: 7 });
  assert.ok(
    crowdLevel(run, null) > crowdLevel(sameScore, null),
    'the run is louder than the same score without it',
  );
  assert.equal(crowdLevel(null, null), CROWD.base);
  for (const v of [crowdLevel(m, big), crowdLevel(run, big)]) assert.ok(v >= 0 && v <= 1);
});

test('a run is a run only once its last basket is drawn, and the call says so then', () => {
  // Arrange: 40–40, then the Kangs go 2, 2, 2 while the visitors miss; the third basket makes it 6–0
  const m = playedMatch([
      [2, 0, 450],
      [2, 0, 420],
      [2, 0, 390],
    ]),
    at = (index, resolved, extra) => shownAt(m, 51, index, resolved, extra);

  // Act
  const before = scoringRun(m, at(0, false)),
    after = scoringRun(m, at(0, true)),
    notesBefore = crowdNotes(m, at(0, false), 'Bothell'),
    notesAfter = crowdNotes(m, at(0, true), 'Bothell'),
    levelBefore = crowdLevel(m, null, at(0, false)),
    levelAfter = crowdLevel(m, null, at(0, true)),
    visitorsPlay = crowdNotes(m, at(1, true), 'Bothell');

  // Assert
  assert.equal(before, null, 'the 6th point is still in the air');
  assert.deepEqual(after, { team: 'home', points: 6 });
  assert.deepEqual(notesBefore, []);
  assert.deepEqual(notesAfter, [{ key: 'crowd.runUs', params: { n: 6, opp: 'Bothell' } }]);
  assert.ok(levelAfter > levelBefore);
  assert.deepEqual(drawnScore(m, at(0, false)), { home: 44, away: 40 });
  assert.deepEqual(drawnScore(m, at(0, true)), { home: 46, away: 40 });
  assert.deepEqual(visitorsPlay, [], 'the visitors’ miss says nothing about the run');
  assert.equal(t('crowd.runUs', notesAfter[0].params), "That's a 6–0 run for the Kangs.");
});

test('an 8–0 run is told with "an", and a visitors’ run with their name', () => {
  // Arrange
  const us = playedMatch([
      [3, 0, 450],
      [3, 0, 420],
      [2, 0, 390],
    ]),
    them = playedMatch([
      [0, 3, 450],
      [0, 2, 420],
      [0, 3, 390],
      [0, 3, 360],
    ]);

  // Act
  const a = crowdNotes(us, shownAt(us, 51, 0, true), 'Bothell'),
    b = crowdNotes(them, shownAt(them, 52, 1, true), 'Bothell');

  // Assert
  assert.equal(t(a[0].key, a[0].params), "That's an 8–0 run for the Kangs.");
  assert.equal(t(b[0].key, b[0].params), "That's an 11–0 run for Bothell.");
});

test('free throws still to come are not in the run until they are drawn', () => {
  // Arrange: the Kangs 2, 2, then a made layup and two free throws (4 points: 2 + 2)
  const m = playedMatch([
    [2, 0, 450],
    [2, 0, 420],
    [4, 0, 390],
  ]);
  m.events.at(-1).plays[0].ft = { att: 2, made: 2 };
  const at = ftAhead => shownAt(m, 51, 0, true, { ftAhead });

  // Act / Assert
  assert.deepEqual(scoringRun(m, at(true)), { team: 'home', points: 6 });
  assert.deepEqual(scoringRun(m, at(false)), { team: 'home', points: 8 });
  assert.deepEqual(drawnScore(m, at(true)), { home: 46, away: 40 });
});

test('the final minute of a close game is told by the play that takes the clock under a minute, once drawn', () => {
  // Arrange: the 4th quarter, 52–50 at 1:20, the next possession ends at 0:30 (its Kangs play at 0:55)
  const close = playedMatch(
      [
        [0, 0, 80],
        [0, 0, 30],
      ],
      { home: 52, away: 50, startSec: 120 },
    ),
    tied = playedMatch(
      [
        [0, 2, 80],
        [0, 0, 30],
      ],
      { home: 52, away: 50, startSec: 120 },
    ),
    wide = playedMatch(
      [
        [0, 0, 80],
        [0, 0, 30],
      ],
      { home: 60, away: 50, startSec: 120 },
    );

  // Act
  const unresolved = crowdNotes(close, shownAt(close, 50, 0, false)),
    crossing = crowdNotes(close, shownAt(close, 50, 0, true)),
    later = crowdNotes(close, shownAt(close, 50, 1, true)),
    blowout = crowdNotes(wide, shownAt(wide, 50, 0, true));

  // Assert
  assert.deepEqual(unresolved, []);
  assert.deepEqual(crossing, [{ key: 'crowd.finalMinute', params: { n: 2 } }]);
  assert.deepEqual(later, [], 'said once, by the play that crossed the minute');
  assert.deepEqual(blowout, []);
  assert.equal(t(crossing[0].key, crossing[0].params), 'Under a minute to play in a 2-point game.');
  // a play that stops the clock at 1:00 is not under a minute yet: the next one is
  const atMinute = playedMatch(
    [
      [0, 0, 80],
      [0, 0, 40],
    ],
    { home: 52, away: 50, startSec: 120 },
  );
  assert.deepEqual(crowdNotes(atMinute, shownAt(atMinute, 50, 0, true)), []);
  assert.deepEqual(crowdNotes(atMinute, shownAt(atMinute, 50, 1, true)), [
    { key: 'crowd.finalMinute', params: { n: 2 } },
  ]);
  const level = restMatch({ home: 50, away: 50, n: 50, period: 4, sec: 40 }),
    square = crowdNotes(tied, shownAt(tied, 50, 0, true));
  assert.deepEqual(square, [{ key: 'crowd.finalMinuteTied', params: {} }]);
  assert.equal(t(square[0].key), "Under a minute to play, and it's tied.");
  assert.ok(crowdLevel(level, null) > 0.7, 'a tied final minute fills the gym on any night');
});

test('the ambience’s gain follows the crowd level, the volume, mute, the crowd switch and reduced motion', () => {
  // Arrange
  const levels = Array.from({ length: 11 }, (_, i) => i / 10);

  // Act
  const gains = levels.map(l => crowdGain(l, { volume: 0.5 }));

  // Assert: louder and brighter with the level
  gains.slice(1).forEach((g, i) => {
    assert.ok(g.gain > gains[i].gain);
    assert.ok(g.cutoff > gains[i].cutoff);
  });
  assert.ok(Math.abs(gains[10].gain / gains[0].gain - 3) < 1e-9, 'the full gym is three times the empty one');
  // the old fixed bed (0.09 × volume) is the level of an ordinary early game
  assert.ok(Math.abs(crowdGain(0.25, { volume: 1 }).gain - 0.09) < 1e-9);
  // the volume scales it, mute and the crowd switch silence it
  assert.ok(
    Math.abs(crowdGain(0.6, { volume: 0.2 }).gain * 4 - crowdGain(0.6, { volume: 0.8 }).gain) < 1e-12,
  );
  assert.equal(crowdGain(1, { volume: 1, muted: true }).gain, 0);
  assert.equal(crowdGain(1, { volume: 1, on: false }).gain, 0);
  assert.equal(crowdGain(1, { volume: 0 }).gain, 0);
  // reduced motion: the same levels, reached by a slow glide instead of a swell
  assert.equal(crowdGain(0.7, { reduced: true }).gain, crowdGain(0.7).gain);
  assert.equal(crowdGain(0.7, { reduced: true }).tau, CROWD_BED.calmTau);
  assert.ok(CROWD_BED.calmTau > crowdGain(0.7).tau);
  // out-of-range input is clamped, never NaN
  assert.equal(crowdGain(5, { volume: 2 }).gain, crowdGain(1, { volume: 1 }).gain);
  assert.equal(crowdGain(NaN).gain, crowdGain(0.25).gain);
});

test('the fans’ bounce: unchanged without a level, higher in a tense game, a standing bounce only near the end', () => {
  // Arrange / Act / Assert
  for (const cheer of [0, 0.2, 0.5, 1, 1.6]) assert.equal(bounceLevel(cheer, null), Math.min(1, cheer * 1.6));
  assert.equal(bounceLevel(0, 0.5), 0, 'no basket and no close finish: only the breathing sway');
  assert.ok(bounceLevel(0, 0.9) > 0);
  assert.ok(bounceLevel(1, 1) > bounceLevel(1, 0.3));
  assert.ok(bounceLevel(1.6, 1) <= 1.3);
});

test('homeCourt: +1.0 at home, +1.5 at home against Juanita or in the run, 0 away; the visitors get it on away games', () => {
  // Arrange
  const s = varsity(),
    P = E.seasonPlan(s),
    find = fn => s.schedule.findIndex((g, i) => fn(g, i)),
    homePlain = find(
      (g, i) => g.home && g.opponent !== E.RIVAL && i < P.cut && g.venue === 'Lake Washington HS',
    ),
    awayPlain = find((g, i) => !g.home && g.opponent !== E.RIVAL && i < P.cut),
    rivalHome = find((g, i) => g.home && g.opponent === E.RIVAL),
    rivalAway = find((g, i) => !g.home && g.opponent === E.RIVAL && i < P.cut),
    runHome = find((g, i) => g.home && i >= P.cut && g.opponent !== E.RIVAL),
    runAway = find((g, i) => !g.home && i >= P.cut),
    showare = find(g => g.venue === 'ShoWare Center');

  // Act
  const both = i => [E.homeCourt(s, i), E.visitorCourt(s, i)];

  // Assert
  assert.ok([homePlain, awayPlain, rivalHome, rivalAway, runHome, runAway, showare].every(i => i >= 0));
  assert.deepEqual(both(homePlain), [1, 0]);
  assert.deepEqual(both(awayPlain), [0, 1]);
  assert.deepEqual(both(rivalHome), [1.5, 0]);
  assert.deepEqual(both(rivalAway), [0, 1.5]);
  assert.deepEqual(both(runHome), [1.5, 0]);
  assert.deepEqual(both(runAway), [0, 1.5]);
  // a neutral floor: the Kent ShoWare Center (listed as a Kangs home game) and any game marked neutral, run included
  assert.equal(E.venueSide(s, showare), 'neutral');
  assert.deepEqual(both(showare), [0, 0]);
  s.schedule[runAway].neutral = true;
  s.schedule[runHome].neutral = true;
  assert.deepEqual(both(runAway), [0, 0]);
  assert.deepEqual(both(runHome), [0, 0]);
  assert.deepEqual(both(s.schedule.length), [0, 0], 'off the schedule: nobody');
  assert.equal(E.homeCourt(s), E.homeCourt(s, s.week), 'the week defaults to the save’s');
});

test('the home court is in the shot chance of the side that has it, as a factor of its own', () => {
  // Arrange: a home game and an away game, a possession each
  const playAt = week => {
    const s = varsity();
    s.week = week;
    E.autoLineup(s);
    E.startMatch(s);
    return { s, e: E.possession(s) };
  };
  const s0 = varsity(),
    home = s0.schedule.findIndex(
      (g, i) =>
        g.home && g.venue === 'Lake Washington HS' && i < E.seasonPlan(s0).cut && g.opponent !== E.RIVAL,
    ),
    away = s0.schedule.findIndex((g, i) => !g.home && i < E.seasonPlan(s0).cut && g.opponent !== E.RIVAL);

  // Act
  const h = playAt(home),
    a = playAt(away);

  // Assert
  assert.equal(h.e.plays[0].impacts.court, 1);
  assert.equal(h.e.plays[1].impacts.court, undefined);
  assert.equal(a.e.plays[0].impacts.court, undefined);
  assert.equal(a.e.plays[1].impacts.court, 1);
  // the written-out model still gives the Kangs' chance, home court included
  const k = h.e.plays[0];
  assert.equal(
    Math.round(E.modelChance(k.impacts, { three: k.three, difficulty: 'elite' }) * 100),
    k.shotChance,
  );
  assert.equal(t('impact.court'), 'Home court');
});
