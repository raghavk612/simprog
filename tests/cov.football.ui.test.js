// The football game-day page's pure parts in the corners the other tests leave out: a game that goes to overtime (the
// score bug, the play-by-play, the results dialog and the decisions there), the next game read from a sparse save, the
// coach's choice refused for a decision or a call the engine does not have, a fourth-down call left over from the
// half, and the views' empty states. Everything is drawn with a translator that refuses a missing word.
import test from 'node:test';
import assert from 'node:assert/strict';
import en from '../src/i18n/locales/en.js';
import * as F from '../src/sports/football/engine.js';
import {
  decisionAt,
  fourthOptions,
  tryOptions,
  applyChoice,
  clearStaleCall,
  STAFF,
} from '../src/sports/football/ui/decisions.js';
import { bugModel, feedLines, periodName } from '../src/sports/football/ui/model.js';
import { situationOf } from '../src/sports/football/ui/fieldEvent.js';
import { nextGameOf, finishWithReport, shortName } from '../src/sports/football/ui/adapters.js';
import { bugHtml } from '../src/sports/football/ui/views/bug.js';
import { decisionHtml } from '../src/sports/football/ui/views/calls.js';
import { feedHtml, whyHtml } from '../src/sports/football/ui/views/panels.js';
import { pregameHtml } from '../src/sports/football/ui/views/pregame.js';
import { resultsHtml, resultsReport, drivesHtml } from '../src/sports/football/ui/views/results.js';
import { downDistance, ballOn } from '../src/sports/football/ui/views/words.js';

const OVERTIME_SEED = 21; // seeds 1–400 of these two teams: the first to need three overtime periods
const { RULES } = F;

function flatten(value, prefix = '', out = {}) {
  if (typeof value === 'string') out[prefix] = value;
  else for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}
const words = flatten(en);
function t(key, params = {}) {
  assert.equal(typeof words[key], 'string', `no string for ${key}`);
  return words[key].replace(/\{\{(\w+)\}\}/g, (all, name) => {
    assert.ok(name in params, `${key}: {{${name}}} was not given`);
    return String(params[name]);
  });
}
const base = { t, up: s => String(s).toUpperCase(), n: (v, d = 0) => Number(v).toFixed(d) };
const teams = seed => ({
  home: F.makeOpponent('Lake Washington', 70, seed * 2 + 1),
  away: F.makeOpponent('Juanita', 70, seed * 2 + 2),
});
const newMatch = seed => F.createMatch({ ...teams(seed), seed });
const contextOf = (m, side = 'home') => ({
  ...base,
  side,
  teams: { home: m.teams.home, away: m.teams.away },
});
const clean = markup => {
  assert.doesNotMatch(markup, /undefined|NaN|\[object|football\.ui\.|field2d\./);
  return markup;
};
// The overtime game, played to its end once.
const overtime = (() => {
  const m = newMatch(OVERTIME_SEED);
  F.simToEnd(m);
  return m;
})();

/* ---- overtime ---- */

test('an overtime game: periods past the fourth are overtime, numbered from the second, with no clock', () => {
  // Arrange
  const extra = overtime.events.filter(e => e.clock.period > RULES.periods);
  // Act
  const lines = feedLines(overtime.events),
    names = [5, 6, 7].map(periodName);
  // Assert
  assert.ok(extra.length > 0);
  assert.deepEqual(
    names.map(n => n.key),
    ['football.ui.period.ot', 'football.ui.period.otN', 'football.ui.period.otN'],
  );
  assert.deepEqual(names[2].params, { n: 3 });
  for (const line of lines.filter(l => l.period > RULES.periods)) assert.equal(line.clock, '');
  const feed = clean(feedHtml(contextOf(overtime), lines.slice(0, 5)));
  assert.match(feed, /OT/);
});

test('the score bug in overtime counts the overtime timeouts and shows no clock', () => {
  // Arrange: the match as it stands at the start of the first overtime series
  const m = newMatch(OVERTIME_SEED);
  F.simTo(m, (_, e) => e.kind === 'period' && e.period === 'overtime');
  // Act
  const bug = bugModel({ m, side: 'away' }),
    markup = clean(bugHtml(contextOf(m, 'away'), bug, {}));
  // Assert
  assert.equal(bug.clock, '');
  assert.equal(bug.timeoutsMax, RULES.overtime.timeouts);
  assert.equal(bug.periodName.key, 'football.ui.period.ot');
  assert.equal((markup.match(/<i[ >]/g) ?? []).length, 2 * RULES.overtime.timeouts + 1);
});

test('the results of an overtime game: the final says OT, overtime has its own column and its drives no clock', () => {
  // Arrange
  const report = resultsReport(overtime, 'home');
  // Act
  const markup = clean(resultsHtml(base, report)),
    drives = drivesHtml({ ...base, teams: report.teams, side: 'home' }, report);
  // Assert
  assert.equal(report.overtime, 3, 'three overtime periods');
  assert.equal(report.wp.overtime, true);
  assert.match(markup, new RegExp(t('football.ui.res.finalOt').toUpperCase()));
  assert.match(markup, /flex-grow:0\.\d+/, 'overtime’s column is narrower than a quarter’s');
  assert.equal((markup.match(/<span style="flex-grow/g) ?? []).length, RULES.periods + 1);
  const otRows = report.drives.filter(d => d.period > RULES.periods);
  assert.ok(otRows.length > 0);
  assert.match(drives, />OT<\/td>/, 'an overtime drive starts at no time on the clock');
  assert.ok(
    report.drives.some(d => d.points > 0),
    'scoring drives are marked',
  );
});

test('a game lost by the coach’s side reads as a loss; won, as a win', () => {
  // Arrange
  const lost = resultsReport(overtime, overtime.score.home > overtime.score.away ? 'away' : 'home'),
    won = resultsReport(overtime, lost.side === 'home' ? 'away' : 'home');
  // Act
  const a = resultsHtml(base, lost),
    b = resultsHtml(base, won);
  // Assert
  assert.match(a, /class="fbr lost"/);
  assert.match(a, new RegExp(t('result.loss').toUpperCase()));
  assert.match(b, /class="fbr won"/);
});

test('fourth down in overtime: no punt (there is nothing to punt to), and a field goal out of range is refused', () => {
  // Arrange: a fourth and long from the opponent's 45 in the first overtime series
  const m = newMatch(OVERTIME_SEED);
  F.simTo(m, (_, e) => e.kind === 'period' && e.period === 'overtime');
  const side = m.ot.order[0];
  F.placeBall(m, { side, yardLine: 55, down: 4, toGo: 12 });
  // Act
  const d = decisionAt(m, side),
    weighed = fourthOptions(m, side),
    byId = id => weighed.options.find(o => o.id === id),
    markup = clean(decisionHtml(contextOf(m, side), { decision: d, weighed, situation: situationOf(m) }));
  // Assert
  assert.equal(d.kind, 'fourth');
  assert.equal(byId('punt').available, false);
  assert.equal(byId('punt').reason, 'overtime');
  assert.equal(byId('fg').available, false);
  assert.equal(byId('fg').reason, 'range');
  assert.equal(weighed.goBoost, null, 'no kick to weigh going for it against');
  assert.equal(weighed.recommend, 'go');
  assert.equal(weighed.tossUp, false);
  assert.match(markup, /data-id="punt"[^>]*disabled/);
  assert.match(markup, new RegExp(t('football.ui.reason.overtime')));
  assert.doesNotMatch(markup, /class="fbg-boost">[^<]+</, 'no boost line without a kick to compare');
});

test('the try in the second overtime series decides the game: weighed as won or lost outright', () => {
  // Arrange: the second team of the first overtime period has just scored a touchdown, a point behind
  const m = newMatch(OVERTIME_SEED);
  F.simTo(m, (_, e) => e.kind === 'period' && e.period === 'overtime');
  const [first, second] = m.ot.order;
  m.ot.turn = 1;
  m.score[first] = 28;
  m.score[second] = 27;
  m.phase = 'try';
  m.ball = { side: second, yardLine: RULES.tryLine, down: 0, toGo: 100 - RULES.tryLine, y: 26.65 };
  // Act
  const weighed = tryOptions(m, second),
    kick = weighed.options.find(o => o.id === 'kick'),
    two = weighed.options.find(o => o.id === 'two');
  // Assert
  assert.equal(decisionAt(m, second).kind, 'try');
  assert.ok(kick.wp > 0 && kick.wp < 1, 'a made kick ties it and plays on: neither won nor lost');
  assert.ok(Math.abs(two.wp - two.p) < 1e-9, 'two points win it outright: worth its chance');
  const markup = clean(
    decisionHtml(contextOf(m, second), {
      decision: decisionAt(m, second),
      weighed,
      situation: situationOf(m),
    }),
  );
  assert.match(markup, new RegExp(t('football.ui.decision.methodTry')));
});

/* ---- the next game, read from the save ---- */

test('the next game from a sparse save: a record of 0–0, no standings, an away game, no date or type words', () => {
  // Arrange
  const s = { week: 0, schedule: [{ opponent: 'Mount Si', home: false, date: 'Sep 5', type: 'League' }] };
  // Act
  const g = nextGameOf(s, { name: 'Lake Washington Kangs' });
  // Assert
  assert.equal(g.kangs.short, shortName('Lake Washington Kangs'));
  assert.equal(g.kangs.short, 'LWK');
  assert.equal(g.kangs.record, '0–0');
  assert.equal(g.opp.record, '');
  assert.equal(g.home, false);
  assert.equal(g.when, 'Sep 5', 'the date as the schedule has it');
  assert.equal(g.venue, '');
  assert.equal(g.type, 'League');
});

test('the next game in the words of the language: the date, the type, and a playoff round named for its round', () => {
  // Arrange
  const s = {
      week: 1,
      wins: 3,
      losses: 1,
      standings: { Bothell: { w: 2, l: 2 } },
      schedule: [
        { opponent: 'Mount Si' },
        {
          opponent: 'Bothell',
          date: 'Nov 7',
          time: '7:00 PM',
          venue: 'Pop Keeney',
          type: 'Postseason',
          round: 'quarter',
        },
      ],
    },
    say = {
      date: d => `date(${d})`,
      type: x => `type(${x})`,
      round: id => `round(${id})`,
    };
  // Act
  const g = nextGameOf(s, { name: 'Kangs', short: 'K' }, say),
    noRoundWords = nextGameOf(s, { name: 'Kangs', short: 'K' }, { type: say.type });
  // Assert
  assert.equal(g.kangs.short, 'K');
  assert.equal(g.kangs.record, '3–1');
  assert.equal(g.opp.record, '2–2');
  assert.equal(g.when, 'date(Nov 7), 7:00 PM');
  assert.equal(g.venue, 'Pop Keeney');
  assert.equal(g.type, 'round(quarter)');
  assert.equal(noRoundWords.type, 'type(Postseason)', 'with no words for a round, its type');
});

test('no next game: a finished season, a week past the schedule, a row with no opponent, or no save at all', () => {
  // Arrange
  const kangs = { name: 'Kangs' };
  // Act + Assert
  assert.equal(nextGameOf({ finished: true, week: 0, schedule: [{ opponent: 'X' }] }, kangs), null);
  assert.equal(nextGameOf({ week: 3, schedule: [{ opponent: 'X' }] }, kangs), null);
  assert.equal(nextGameOf({ week: 0, schedule: [{ date: 'Sep 5' }] }, kangs), null);
  assert.equal(nextGameOf(null, kangs), null);
});

test('finishWithReport with no match on keeps no report: s.lastGame is what the season layer returned', () => {
  // Arrange
  const s = { match: null },
    settled = { week: 2, won: false };
  // Act
  const last = finishWithReport(s, () => settled);
  // Assert
  assert.equal(last, settled);
  assert.equal(s.lastGame, settled);
  assert.equal('report' in last, false);
});

/* ---- the coach's choice ---- */

test('a choice the engine does not have is refused: an unknown decision, fourth-down call or try', () => {
  // Arrange
  const m = newMatch(3);
  // Act + Assert
  assert.throws(() => applyChoice(m, 'home', { kind: 'onside' }, 'go'), /unknown decision "onside"/);
  assert.throws(() => applyChoice(m, 'home', { kind: 'fourth' }, 'kneel'), /unknown call "kneel"/);
  assert.throws(() => applyChoice(m, 'home', { kind: 'try' }, 'three'), /unknown call "three"/);
  assert.throws(() => applyChoice(m, 'home', { kind: 'defense' }, 'nickel'), /defense/);
});

test('left to the staff, a try and a defensive call change nothing in the match', () => {
  // Arrange
  const m = newMatch(3),
    before = JSON.stringify(m.tactics);
  // Act
  const undoTry = applyChoice(m, 'home', { kind: 'try' }, STAFF),
    undoDefense = applyChoice(m, 'home', { kind: 'defense' }, STAFF);
  undoTry();
  undoDefense();
  // Assert
  assert.equal(JSON.stringify(m.tactics), before);
});

test('a fourth-down call the half took away is dropped; one still waiting for its snap is kept', () => {
  // Arrange: the coach called "go" for a fourth down
  const m = newMatch(3);
  F.placeBall(m, { side: 'home', yardLine: 60, down: 4, toGo: 3 });
  applyChoice(m, 'home', { kind: 'fourth' }, 'go');
  // Act: still fourth down for the same side
  clearStaleCall(m, 'home');
  // Assert
  assert.equal(F.decidedFourth(m, 'home'), 'go');
  // Act: the ball is now somewhere else (a new series)
  F.placeBall(m, { side: 'home', yardLine: 30, down: 1 });
  clearStaleCall(m, 'home');
  // Assert
  assert.equal(F.decidedFourth(m, 'home'), null);
});

/* ---- the views' empty states ---- */

test('the words of nothing: no situation has no down and distance and no spot', () => {
  // Arrange
  const c = contextOf(newMatch(3));
  // Act + Assert
  assert.equal(downDistance(c, null), '');
  assert.equal(ballOn(c, null), '');
});

test('situationOf: a match over, before its toss, or in a phase with no snap has no next snap', () => {
  // Act + Assert
  assert.equal(situationOf({ over: true }), null);
  assert.equal(situationOf({ over: false, ball: null, kick: null }), null);
  assert.equal(situationOf({ over: false, ball: { side: 'home' }, kick: null, phase: 'over' }), null);
});

test('a play-by-play line with no side and no clock, and Why without its play’s line', () => {
  // Arrange
  const c = contextOf(newMatch(3)),
    lines = [
      { n: 0, side: null, period: 5, clock: '', text: { key: 'football.ui.live.lastNone' }, tone: 'info' },
    ],
    why = {
      n: 1,
      about: 'run',
      made: false,
      p: 0.4,
      base: 0.45,
      factors: [{ key: 'football.why.energy', pp: -5 }],
      sum: 40,
    };
  // Act
  const feed = clean(feedHtml(c, lines)),
    panel = whyHtml(c, why);
  // Assert
  assert.match(feed, /class="fbg-line info">/);
  assert.match(feed, /<span class="fbg-when">OT<\/span>/);
  assert.doesNotMatch(panel, /fbg-why-play/);
  assert.match(panel, /class="no"/);
});

test('before kickoff with no records yet: the matchup shows each team’s home or away alone', () => {
  // Arrange
  const game = {
    kangs: { name: 'Kangs', short: 'K', record: '' },
    opp: { name: 'Bothell', short: 'B', record: '' },
    home: true,
    when: '',
    venue: '',
    type: '',
  };
  // Act
  const page = clean(
    pregameHtml(base, { game, plan: { offense: 'balanced', defense: 'auto', fourth: 'balanced' } }),
  );
  // Assert
  assert.match(page, new RegExp(`<small>${t('game.homeGame')}</small>`));
  assert.match(page, new RegExp(`<small>${t('game.awayGame')}</small>`));
  assert.doesNotMatch(page, / · /);
});
