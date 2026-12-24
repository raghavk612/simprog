// The football engine's events as the 2D field view reads them (src/sports/football/ui/fieldEvent.js): over whole
// seeded games, the view's reading of each play agrees with what the engine did.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../src/sports/football/engine.js';
import { classify, nextSituation, segmentDrives } from '../src/ui/field2d/driveChart.js';
import { playResult, playRoles } from '../src/ui/field2d/footballPlay.js';
import { onField } from '../src/ui/field2d/path.js';
import { toFieldEvent, toFieldEvents, situationOf, rosterOf } from '../src/sports/football/ui/fieldEvent.js';

const game = seed => {
  const m = F.createMatch({
    home: F.makeOpponent('Lake Washington', 62 + (seed % 20), seed * 2 + 1),
    away: F.makeOpponent('Juanita', 62 + ((seed * 7) % 20), seed * 2 + 2),
    seed,
  });
  F.simToEnd(m);
  return m;
};
const GAMES = Array.from({ length: 40 }, (_, i) => game(i + 1));

test('the adapter changes no engine event, and an event with no path comes back as it is', () => {
  const m = GAMES[0],
    before = JSON.stringify(m.events);
  const out = toFieldEvents(m.events);
  assert.equal(JSON.stringify(m.events), before);
  assert.equal(out.length, m.events.length);
  const whistle = m.events.find(e => e.kind === 'period');
  assert.equal(toFieldEvent(whistle), whistle);
});
test('the view reads every play as the engine played it: points, turnovers, who snaps next and where', () => {
  let plays = 0,
    seen = new Set();
  for (const m of GAMES) {
    let before = { home: 0, away: 0 };
    for (const raw of m.events) {
      if (!onField(raw)) continue;
      const e = toFieldEvent(raw),
        c = classify(e, before),
        at = `seed ${m.seedStart} #${raw.n} ${raw.kind}`;
      plays++;
      seen.add(raw.kind);
      assert.equal(c.points, raw.scored?.pts ?? 0, `${at}: points`);
      assert.equal(c.touchdown, raw.scored?.pts === F.RULES.points.td, `${at}: touchdown`);
      assert.equal(c.safety, raw.kind === 'safety', `${at}: safety`);
      assert.equal(c.tone === 'turnover', !!raw.turnover, `${at}: turnover (${raw.turnover})`);
      assert.equal(c.isTry, raw.kind === 'pat' || raw.kind === 'two', `${at}: try`);
      if (raw.kind === 'fg' || c.isTry) assert.equal(c.made, raw.chance.made, `${at}: made`);
      // overtime's series start where its rules say, which the page tells the view (situationOf)
      if (raw.next && raw.clock.period <= F.RULES.periods) {
        const next = nextSituation(e, before);
        assert.deepEqual(
          [next.side, next.yardLine],
          [raw.next.side, raw.next.yardLine],
          `${at}: the next snap`,
        );
      }
      before = raw.score;
    }
  }
  assert.ok(plays > 5000, `${plays} plays`);
  for (const kind of [
    'run',
    'pass',
    'incomplete',
    'sack',
    'int',
    'fumble',
    'td',
    'punt',
    'fg',
    'pat',
    'kickoff',
  ])
    assert.ok(seen.has(kind), `a ${kind} was read`);
});
test('the result plate says what happened: an interception, a fumble, a touchdown, a sack, a punt', () => {
  const want = {
    int: 'interception',
    fumble: 'fumble',
    sack: 'sack',
    incomplete: 'incomplete',
    punt: e => (e.scored ? 'touchdown' : e.touchback ? 'touchback' : 'punt'),
    td: 'touchdown',
    safety: 'safety',
    two: e => (e.chance.made ? 'good' : 'noGood'),
    pat: e => (e.chance.made ? 'good' : 'noGood'),
    fg: e => (e.chance.made ? 'fieldGoal' : 'noGood'),
  };
  for (const m of GAMES.slice(0, 20)) {
    let before = { home: 0, away: 0 };
    for (const raw of m.events) {
      if (!onField(raw)) continue;
      const e = toFieldEvent(raw),
        expected = typeof want[raw.kind] === 'function' ? want[raw.kind](raw) : want[raw.kind];
      const bar = segmentDrives([e], before)[0].bars[0];
      if (expected && raw.turnover !== 'downs')
        assert.equal(
          playResult(e, bar).key,
          `field2d.result.${expected}`,
          `seed ${m.seedStart} #${raw.n} ${raw.kind}`,
        );
      before = raw.score;
    }
  }
});
test('drives: a touchdown drive keeps its try, a two-point try included, and every drive has the side that had the ball', () => {
  for (const m of GAMES) {
    const drives = segmentDrives(toFieldEvents(m.events.filter(onField)));
    for (const d of drives) {
      assert.ok(d.side === 'home' || d.side === 'away');
      const tries = d.bars.filter(b => b.kind === 'pat' || b.kind === 'two-point').length;
      assert.ok(tries <= 1, 'one try at most');
      if (tries)
        assert.ok(d.result === 'td' || d.result === 'return-td', `a try follows a touchdown (${d.result})`);
    }
    const scored = drives.filter(d => d.result === 'td').length,
      own = m.events.filter(
        e => e.scored?.pts === 6 && e.scored.side === e.side && e.kind !== 'kickoff',
      ).length,
      kickRet = m.events.filter(e => e.scored?.pts === 6 && e.kind === 'kickoff').length;
    assert.equal(scored, own + kickRet, `seed ${m.seedStart}: touchdown drives`);
  }
});
test('the players of a play keep their sides: the interceptor is the defence’s, the returner the receiving team’s', () => {
  for (const m of GAMES.slice(0, 15)) {
    const roster = rosterOf(m);
    for (const raw of m.events) {
      if (!onField(raw)) continue;
      for (const actor of playRoles(toFieldEvent(raw)))
        assert.equal(
          actor.team,
          roster.get(actor.id).side,
          `seed ${m.seedStart} #${raw.n} ${raw.kind} ${actor.role}`,
        );
    }
  }
});
test('the situation at rest is the match’s own: the kickoff, the try, the down and distance, none once it is over', () => {
  const m = F.createMatch({ home: F.makeOpponent('A', 70, 1), away: F.makeOpponent('B', 70, 2), seed: 3 });
  assert.deepEqual(situationOf(m), {
    phase: 'kickoff',
    side: m.kick.side,
    down: 0,
    toGo: 0,
    yardLine: 40,
    goal: false,
  });
  F.placeBall(m, { side: 'away', yardLine: 94, down: 2, toGo: 6 });
  assert.deepEqual(situationOf(m), {
    phase: 'scrimmage',
    side: 'away',
    down: 2,
    toGo: 6,
    yardLine: 94,
    goal: true,
  });
  m.phase = 'try';
  assert.equal(situationOf(m).phase, 'try');
  F.simToEnd(m);
  assert.equal(situationOf(m), null);
});
