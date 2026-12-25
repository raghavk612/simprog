// The live soccer page's and the results dialog's markup on real matches at their edges (src/sports/soccer/ui/views):
// the kicks from the mark in the play-by-play and in Why, a bench with tired legs, a caution and a player out of his
// position, a squad with nobody on the bench, the results of a goalless draw and of a golden goal, and the page before
// kick-off with nothing scheduled, no eleven, or a reason it cannot start.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as SC from '../src/sports/soccer/engine.js';
import {
  feedLines,
  whyModel,
  squadModel,
  kicksModel,
  bugModel,
  oddsOf,
} from '../src/sports/soccer/ui/model.js';
import { boxScore, resultsReport } from '../src/sports/soccer/ui/summary.js';
import {
  feedHtml,
  whyHtml,
  squadHtml,
  ratingsHtml,
  statsHtml,
} from '../src/sports/soccer/ui/views/panels.js';
import { resultsHtml } from '../src/sports/soccer/ui/views/results.js';
import { pregameHtml } from '../src/sports/soccer/ui/views/pregame.js';
import { bugHtml } from '../src/sports/soccer/ui/views/bug.js';
import { kicksHtml } from '../src/sports/soccer/ui/views/kicks.js';
import { DEFAULT_TACTICS } from '../src/sports/soccer/tactics.js';

const t = (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key);
const base = { t, up: s => String(s).toUpperCase(), n: (v, d = 0) => Number(v).toFixed(d) };
const ctx = (m, side = 'home') => ({ ...base, side, teams: { home: m.teams.home, away: m.teams.away } });
const SEARCH = 300;
const newMatch = (seed, { playoff = false, home = null } = {}) =>
  SC.createMatch({
    home: home ?? SC.makeOpponent('Lake Washington', 70, seed * 2 + 1),
    away: SC.makeOpponent('Juanita', 70, seed * 2 + 2),
    seed,
    playoff,
  });
/* The first seeded match that reaches `moment`, stopped there. */
function caught(moment, options) {
  for (let seed = 1; seed <= SEARCH; seed++) {
    const m = newMatch(seed, options);
    SC.simTo(m, moment);
    if (moment(m)) return m;
  }
  throw new Error('no seeded match reached the moment');
}
const clean = html =>
  assert.doesNotMatch(html, /undefined|NaN|\[object/, 'no undefined, NaN or object in the markup');

test('the kicks from the mark: each kick in the feed is written as the kicks, and Why reads a kick made and one missed', () => {
  // Arrange: a playoff in its kicks, a kick made and one missed among them
  const m = caught(
      x =>
        x.phase === 'shootout' &&
        [true, false].every(made => x.events.some(e => e.kind === 'pk' && e.chance.made === made)),
      { playoff: true },
    ),
    c = ctx(m),
    pks = m.events.filter(e => e.kind === 'pk'),
    made = pks.find(e => e.chance.made),
    missed = pks.find(e => !e.chance.made);
  // Act
  const feed = feedHtml(c, feedLines(m.events, 6)),
    yes = whyHtml(c, whyModel(made), 'the kick'),
    no = whyHtml(c, whyModel(missed)),
    bug = bugHtml(
      c,
      bugModel({
        m,
        side: 'home',
        shown: null,
        told: m.events.length - 1,
        odds: { before: oddsOf(m, 'home'), now: oddsOf(m, 'home') },
      }),
      {},
      kicksModel(m.events),
    );
  // Assert
  clean(feed + yes + no + bug);
  assert.match(feed, /soccer\.ui\.period\.kicks/, 'a kick has no minute: it is one of the kicks');
  assert.match(yes, /class="fbg-why-play">the kick</);
  assert.match(yes, /class="yes">soccer\.ui\.why\.yes</);
  assert.doesNotMatch(yes, /soccer\.ui\.why\.from/, 'a kick from the mark has no distance written');
  assert.match(no, /class="no">soccer\.ui\.why\.no</);
  assert.doesNotMatch(no, /fbg-why-play/, 'no line: none written');
  assert.match(whyHtml(c, null), /soccer\.ui\.why\.none/);
  const board = kicksHtml(c, kicksModel(m.events));
  assert.equal(
    (board.match(/class="scg-kick scg-kick-(?!todo)/g) ?? []).length,
    pks.length,
    'a mark for every kick taken',
  );
});

test('the bench late in a match: tired legs marked low, a caution shown, the out-of-position player said', () => {
  // Arrange: late on, a caution given and someone tired; then a formation that leaves a player out of position
  const m = caught(x => {
    const squad = squadModel(x, 'home');
    return x.yellow.home.length > 0 && squad.on.some(p => p.tired);
  });
  SC.setTactic(m, 'home', 'formation.f352');
  const c = ctx(m),
    squad = squadModel(m, 'home');
  // Act
  const html = squadHtml(c, squad);
  // Assert
  clean(html);
  assert.match(html, /class="scg-energy low"/, 'a tired player’s energy is marked low');
  assert.match(html, /soccer\.ui\.squad\.booked/, 'the cautioned player carries his card');
  const outOfPosition = squad.on.filter(p => !p.fit).length;
  assert.ok(outOfPosition > 0, 'the new formation puts someone out of his position');
  assert.equal(
    (html.match(/class="scg-role out" title="soccer\.ui\.squad\.outOfPosition"/g) ?? []).length,
    outOfPosition,
    'each of them said',
  );
});

test('a squad of eleven has nobody on the bench, and says so', () => {
  // Arrange: a keeper and ten outfield players, nobody else
  const team = SC.makeOpponent('Lake Washington', 70, 31),
    keeper = team.players.find(p => p.pos === 'GK'),
    eleven = [keeper, ...team.players.filter(p => p !== keeper).slice(0, 10)],
    m = newMatch(15, { home: { ...team, players: eleven } });
  // Act
  const html = squadHtml(ctx(m), squadModel(m, 'home'));
  // Assert
  clean(html);
  assert.match(html, /<p class="fbg-hint">soccer\.ui\.squad\.empty<\/p>/);
});

test('the marks of a whole match: a player sent off carries his red card, a cautioned one his yellow', () => {
  // Arrange: a match in which one side had a player sent off and another cautioned
  const linesOf = (x, side) => Object.values(SC.result(x).stats.players).filter(l => l.side === side),
    both = (x, side) => ['red', 'yellow'].every(card => linesOf(x, side).some(l => l[card] > 0)),
    m = caught(x => x.over && ['home', 'away'].some(side => both(x, side))),
    box = boxScore(SC.result(m).stats),
    side = both(m, 'home') ? 'home' : 'away';
  // Act
  const html = ratingsHtml(ctx(m), box, side),
    stats = statsHtml(ctx(m), box);
  // Assert
  clean(html + stats);
  const lines = Object.values(SC.result(m).stats.players).filter(l => l.side === side);
  assert.equal((html.match(/scg-card red/g) ?? []).length, lines.filter(l => l.red > 0).length);
  assert.ok(
    lines.some(l => l.yellow > 0),
    'a caution in the same side’s match',
  );
  assert.equal((html.match(/scg-card yellow/g) ?? []).length, lines.filter(l => l.yellow > 0).length);
});

test('the results of a goalless draw: full time, a draw, no list of goals', () => {
  // Arrange
  const m = caught(x => x.over && x.score.home === 0 && x.score.away === 0);
  // Act
  const html = resultsHtml(base, resultsReport(m, 'home'));
  // Assert
  clean(html);
  assert.match(html, /SOCCER\.UI\.RES\.FULL · SOCCER\.UI\.RES\.DRAW/, 'the eyebrow: full time, a draw');
  assert.doesNotMatch(html, /scr-goals/, 'no goals, no list');
  assert.match(html, /class="fbr scr drawn"/);
});

test('the results of a golden goal: after overtime, the winner’s goals listed with how they came', () => {
  // Arrange: a playoff won in overtime without kicks
  const m = caught(x => x.over && SC.result(x).overtime > 0 && !x.shootout, { playoff: true }),
    report = resultsReport(m, 'away');
  // Act
  const html = resultsHtml(base, report);
  // Assert
  clean(html);
  assert.match(html, /SOCCER\.UI\.RES\.OVERTIME · RESULT\.(WIN|LOSS)/, 'the eyebrow: after overtime');
  assert.equal(report.minutes > 80, true);
  assert.match(html, /class="scr-goals"/);
  assert.match(html, new RegExp(`class="fbr scr ${report.winner === 'away' ? 'won' : 'lost'}"`));
});

test('the results list a goal’s maker and how it came, in brackets after the scorer', () => {
  // Arrange: a report with a penalty and an assisted header
  const m = caught(x => x.over && x.score.home + x.score.away >= 2),
    report = resultsReport(m, 'home'),
    goals = [
      { n: 1, minute: 12, side: 'home', scorer: 'A. One', assist: 'B. Two', how: 'header' },
      { n: 2, minute: 30, side: 'home', scorer: 'A. One', assist: null, how: 'penalty' },
      { n: 3, minute: 50, side: 'away', scorer: 'C. Three', assist: null, how: 'open' },
    ];
  // Act
  const html = resultsHtml(base, { ...report, goals, xg: [], momentum: { home: [0.5], away: [] } });
  // Assert
  clean(html);
  assert.match(html, /A\. One <small>\(B\. Two, soccer\.ui\.res\.how\.header\)<\/small>/);
  assert.match(html, /A\. One <small>\(soccer\.ui\.res\.how\.penalty\)<\/small>/);
  assert.match(html, /C\. Three<\/li>/, 'an open-play goal with no maker has no brackets');
});

test('before kick-off: nothing scheduled, no eleven, a reason it cannot start, a playoff’s note', () => {
  // Arrange
  const plan = { ...DEFAULT_TACTICS, tweaks: [] },
    game = {
      kangs: { name: 'Lake Washington', short: 'LW', record: '' },
      opp: { name: 'Juanita', short: 'JUA', record: '3–1–0' },
      home: false,
      when: '',
      venue: 'Juanita Field',
      type: 'Semifinal',
      playoff: true,
    },
    eleven = {
      formation: 'f442',
      bench: 4,
      players: [{ id: 1, name: 'Ada Stone', number: 9, pos: 'CB', role: 'ST', x: 80, y: 50, fit: false }],
    };
  // Act
  const none = pregameHtml(base, { game: null, plan }),
    short = pregameHtml(base, { game, plan, eleven: null, blocked: 'the inbox waits' }),
    ready = pregameHtml(base, { game, plan, eleven });
  // Assert
  clean(none + short + ready);
  assert.match(none, /soccer\.ui\.pre\.none/);
  assert.match(short, /soccer\.ui\.pre\.short/);
  assert.match(short, /data-sc="kickoff" disabled aria-describedby="scp-why"/);
  assert.match(short, /id="scp-why">the inbox waits</);
  assert.match(ready, /soccer\.ui\.pre\.notePlayoff/);
  assert.match(ready, /<small>game\.awayGame<\/small>/, 'no record: only where');
  assert.match(ready, /<small>3–1–0 · game\.homeGame<\/small>/);
  assert.match(ready, /class="scp-spot out"/);
  assert.match(ready, /soccer\.ui\.pre\.outOf/);
  assert.match(ready, /Semifinal · Juanita Field/);
});
