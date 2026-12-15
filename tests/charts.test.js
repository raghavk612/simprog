// The halftime report's and the result's charts (src/charts.js, src/ui/views/charts.js): where each Kangs shot is
// placed on the half court, that the made and missed marks add up to the box score, and that the score-margin graph
// has one point per possession.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import * as C from '../src/charts.js';
import { SHOTS } from '../src/basketball.js';
import { shotChartSvg, marginSvg, shotChartHtml, marginHtml } from '../src/ui/views/charts.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const newGame = seed => {
  const s = E.createGame(data, 'Charts', 'standard', seed);
  E.autoLineup(s);
  E.startMatch(s);
  return s;
};
const playOut = s => {
  const m = s.match;
  while (s.match) E.possession(s);
  return m;
};
const sum = (line, k) => Object.values(line).reduce((a, l) => a + (l[k] || 0), 0);
const { rim, arc, lane } = C.COURT;
const outsideArc = p =>
  p.y <= rim.y ? Math.abs(p.x - rim.x) > arc : Math.hypot(p.x - rim.x, p.y - rim.y) > arc;
const inPaint = p => Math.abs(p.x - rim.x) < lane.half && p.y > 0 && p.y < lane.depth;

test('the shot chart places threes outside the arc, paint shots in the lane and jumpers inside the arc', () => {
  const kinds = [...Object.keys(SHOTS), 'putback'];
  let n = 0;
  for (const kind of kinds)
    for (const side of [1, -1])
      for (let number = 1; number <= 80; number++) {
        const shot = { n: number, kind, lane: side, made: number % 2 === 0 },
          p = C.spot(shot, number % 3);
        n++;
        assert.ok(p.x > 0 && p.x < C.COURT.width && p.y > 0 && p.y < C.COURT.shown, `${kind} on the court`);
        if (C.isThree(shot))
          assert.ok(outsideArc(p), `${kind} #${number} outside the arc: ${JSON.stringify(p)}`);
        else assert.ok(!outsideArc(p), `${kind} #${number} inside the arc: ${JSON.stringify(p)}`);
        if (C.inside(shot)) assert.ok(inPaint(p), `${kind} #${number} in the paint: ${JSON.stringify(p)}`);
      }
  assert.equal(n, kinds.length * 160);
  // the play's lane is the side of the floor: a mirror image
  const a = C.spot({ n: 7, kind: 'catch', lane: 1, made: true }),
    b = C.spot({ n: 7, kind: 'catch', lane: -1, made: true });
  assert.ok(a.x > rim.x && b.x < rim.x);
});

test('made and missed shots add up to the box score, game after game', () => {
  for (const seed of [3, 11, 29, 47]) {
    const s = newGame(seed),
      m = playOut(s),
      r = s.results.at(-1),
      shots = C.readChart(r.chart).shots;
    assert.deepEqual(shots, C.shotsOf(m.events));
    assert.equal(shots.length, sum(r.line, 'fga'), `seed ${seed}: attempts`);
    assert.equal(shots.filter(x => x.made).length, sum(r.line, 'fgm'), `seed ${seed}: made`);
    assert.equal(shots.filter(C.isThree).length, sum(r.line, 'tpa'), `seed ${seed}: threes`);
    assert.equal(
      shots.filter(x => x.made && C.isThree(x)).length,
      sum(r.line, 'tpm'),
      `seed ${seed}: threes made`,
    );
    // the chart draws one mark per attempt, a filled dot when made and a cross when missed (not colour alone)
    const svg = shotChartSvg(shots, 'label');
    assert.equal((svg.match(/class="sc-made"/g) || []).length, sum(r.line, 'fgm'));
    assert.equal((svg.match(/class="sc-miss"/g) || []).length, sum(r.line, 'fga') - sum(r.line, 'fgm'));
    assert.match(svg, /<circle class="sc-made"/);
    assert.match(svg, /<path class="sc-miss"/);
  }
});

const OVERTIME_SEARCH = 200; // seeds tried for a game that goes to overtime (about one game in twenty does)
test('the margin graph has one point per possession, overtime included', () => {
  // Five seeds, and the first seed whose game goes to overtime: which seed that is depends on the opponent's rating,
  // so on the schedule and its real scores, and it is searched for rather than named (it was 16 on a 12-game schedule).
  const overtime = Array.from({ length: OVERTIME_SEARCH }, (_, i) => i + 1).find(seed => {
    const s = newGame(seed);
    return playOut(s).events.length > E.RULES.regulation;
  });
  assert.ok(overtime, `an overtime game among the first ${OVERTIME_SEARCH} seeds`);
  for (const seed of [3, 11, 16, 29, 47, overtime]) {
    const s = newGame(seed),
      m = playOut(s),
      r = s.results.at(-1),
      { margin } = C.readChart(r.chart);
    assert.equal(margin.length, m.events.length);
    if (seed === overtime) assert.ok(m.events.length > E.RULES.regulation, 'an overtime game');
    assert.equal(margin.at(-1), r.home - r.away);
    m.events.forEach((e, i) => assert.equal(margin[i], e.home - e.visitor));
    const svg = marginSvg(margin, 'label'),
      points = /<polyline[^>]* points="([^"]+)"/.exec(svg)[1].trim().split(/\s+/);
    assert.equal(points.length, m.events.length, `seed ${seed}: one point per possession`);
  }
});

test('the charts carry a text alternative and no colour of their own', () => {
  const s = newGame(5),
    m = playOut(s),
    r = s.results.at(-1),
    { shots, margin } = C.readChart(r.chart);
  for (const out of [shotChartHtml(shots), marginHtml(margin, r.opponent)]) {
    assert.match(out, /<svg[^>]* role="img"[^>]* aria-label="[^"]{20,}"/);
    assert.doesNotMatch(out, /#[0-9a-f]{3,8}\b|rgb\(|hsl\(|fill="(?!none)|stroke="(?!none)/i);
  }
  assert.ok(m.events.length >= E.RULES.regulation);
});

test('the halftime report: only at the halftime break, from the first half alone', () => {
  const s = newGame(8);
  while (s.match.possession < E.HALFTIME - 1) {
    E.possession(s);
    assert.equal(E.halftime(s), null);
  }
  E.possession(s);
  const h = E.halftime(s),
    m = s.match;
  assert.ok(h);
  assert.deepEqual(h.fouls, {
    home: m.fouls.home[0] + m.fouls.home[1],
    away: m.fouls.away[0] + m.fouls.away[1],
  });
  assert.equal(h.shots.length, sum(m.line, 'fga'));
  assert.ok(h.shots.every(x => x.n <= E.HALFTIME));
  for (const l of h.leaders) {
    const best = Math.max(...Object.values(m.line).map(x => x[l.k] || 0));
    assert.equal(l.n, best);
    assert.equal(m.line[l.id][l.k], best);
  }
  assert.deepEqual(
    h.leaders.map(l => l.k),
    ['pts', 'reb', 'ast'].filter(k => sum(m.line, k) > 0),
  );
  E.possession(s);
  assert.equal(E.halftime(s), null, 'gone once the 3rd quarter starts');
});

test('a save whose charts are not what the game writes is refused', () => {
  const s = newGame(13);
  playOut(s);
  assert.equal(E.validSave(s), true);
  const bad = [
    c => (c.shots[0][1] = '<img>'),
    c => (c.shots[0][2] = 3),
    c => (c.shots[0][3] = 'yes'),
    c => (c.margin[0] = 'x'),
    c => (c.margin = new Array(600).fill(0)),
    c => (c.extra = 1),
  ];
  for (const spoil of bad) {
    const x = structuredClone(s);
    spoil(x.results[0].chart);
    assert.equal(E.validSave(x), false, String(spoil));
  }
  const old = structuredClone(s);
  delete old.results[0].chart; // a game from before the charts
  assert.equal(E.validSave(old), true);
});
