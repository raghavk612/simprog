// The press room the new sports share (src/sports/press.js), run with a stand-in bank so the room's own rules are
// checked apart from football's and soccer's questions: the season facts around a game, when the room opens, how many
// questions it asks and in what order, the preview, and each refused or accepted answer. tests/sportPress.test.js
// checks the two real banks.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import * as P from '../src/press.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { pressRoom, pressRoomOf, seasonFacts } from '../src/sports/press.js';
import FOOTBALL from '../src/sports/football/press.js';
import SOCCER from '../src/sports/soccer/press.js';

const data = JSON.parse(fs.readFileSync(new URL('./fixtures/football.json', import.meta.url), 'utf8'));
const season = (seed = 7) => sportById('football').createGame(data, 'Press test', 'standard', seed);

// A result as the season layer stores it: told from the Kangs' side.
const result = (week, home, away, extra = {}) => ({ week, home, away, won: home > away, ...extra });
// The season `s` with these results, the week after the last one.
function played(s, results) {
  s.results = results.map((r, week) => ({ ...r, week }));
  s.week = results.length;
  return s;
}
const answer = (id, mods = {}, player) => ({ id, mods, ...(player ? { player } : {}) });
// A stand-in bank: an opening, a story, two season questions, one never asked, and the crowd filler.
function standInBank(log = []) {
  return {
    words: 'standIn.press',
    opening: c => (c.won ? 'win' : 'loss'),
    facts: (s, r, last) => {
      log.push({ week: r.week, last });
      return { close: Math.abs(r.home - r.away) <= 3, star: s.players[0] };
    },
    questions: [
      { id: 'win', when: c => c.won, answers: [answer('proud', { chem: 1 })] },
      { id: 'loss', when: c => !c.won, answers: [answer('regroup', { morale: 1 })] },
      {
        id: 'star',
        story: true,
        when: c => !!c.star,
        params: c => ({ pid: c.star.id, name: c.star.name, yds: 101.5 }),
        fractions: ['yds'],
        answers: [answer('praise', { fans: 4 }, 6), answer('humble', {}, -4)],
      },
      { id: 'next', when: c => c.next !== null, params: c => ({ opp: c.next }), answers: [answer('ready')] },
      { id: 'run', when: c => Math.abs(c.streak) >= 2, answers: [answer('focus', { offense: 1 })] },
      { id: 'never', when: () => false, answers: [answer('none')] },
      { id: 'crowd', when: () => true, answers: [answer('thanks', { fans: 2 })] },
    ],
  };
}

// ---- seasonFacts ----

test('seasonFacts: a run counts the same results before this one, and a tie ends it', () => {
  // Arrange
  const s = played(season(), [
    result(0, 7, 3),
    result(1, 0, 3, { tied: false }),
    result(2, 3, 3, { tied: true, won: false }),
    result(3, 14, 7),
    result(4, 21, 0),
  ]);

  // Act
  const facts = seasonFacts(s, s.results.at(-1));

  // Assert
  assert.equal(facts.streak, 2, 'two wins since the tie');
  assert.equal(facts.won, true);
  assert.equal(facts.tied, false);
  assert.equal(facts.margin, 21);
});

test('seasonFacts: a losing run is negative, a tie has none, and the margin is the Kangs’ score less the opponent’s', () => {
  // Arrange
  const losing = played(season(), [result(0, 21, 0), result(1, 0, 7), result(2, 3, 10), result(3, 6, 20)]),
    drawn = played(season(), [result(0, 0, 7), result(1, 10, 10, { tied: true, won: false })]);

  // Act
  const lost = seasonFacts(losing, losing.results.at(-1)),
    tied = seasonFacts(drawn, drawn.results.at(-1));

  // Assert
  assert.equal(lost.streak, -3);
  assert.equal(lost.margin, -14);
  assert.equal(tied.streak, 0);
  assert.equal(tied.tied, true);
});

test('seasonFacts: the next opponent is named until the season is over or the schedule runs out', () => {
  // Arrange
  const s = played(season(), [result(0, 7, 3)]),
    over = { ...s, finished: true },
    last = { ...s, week: s.schedule.length };

  // Act / Assert
  assert.equal(seasonFacts(s, s.results[0]).next, s.schedule[1].opponent);
  assert.equal(seasonFacts(over, s.results[0]).next, null);
  assert.equal(seasonFacts(last, s.results[0]).next, null);
});

test('seasonFacts: a game in the last four is in the final run', () => {
  // Arrange
  const s = season(),
    cut = E.seasonPlan(s).cut;

  // Act / Assert
  assert.equal(seasonFacts(s, result(cut - 1, 7, 0)).finalRun, false);
  assert.equal(seasonFacts(s, result(cut, 7, 0)).finalRun, true);
});

// ---- when the room opens ----

test('the room stays shut with no game played, a game on, after a forfeit or once the season is over', () => {
  // Arrange
  const room = pressRoom(standInBank()),
    fresh = season(),
    live = { ...played(season(), [result(0, 7, 0)]), match: { game: 1 } },
    forfeit = played(season(), [result(0, 0, 1, { forfeit: { eligible: 9 } })]),
    over = { ...played(season(), [result(0, 7, 0)]), finished: true };

  // Act / Assert
  for (const [name, s] of Object.entries({ fresh, live, forfeit, over }))
    assert.equal(room.start(s), null, name);
  assert.equal(room.context(fresh), null, 'no game: nothing to ask about');
  assert.equal(fresh.press, undefined, 'nothing written to the save');
});

test('the facts are the season’s and the bank’s, with the results dialog’s report of the same game only', () => {
  // Arrange
  const log = [],
    room = pressRoom(standInBank(log)),
    s = played(season(), [result(0, 7, 0), result(1, 14, 0)]);
  const report = { week: 1, final: true, drives: [] };

  // Act
  s.lastGame = report;
  const same = room.context(s);
  s.lastGame = { ...report, week: 0 };
  room.context(s);
  s.lastGame = { ...report, forfeit: true };
  room.context(s);
  s.lastGame = { ...report, final: false };
  room.context(s);

  // Assert
  assert.equal(same.streak, 2);
  assert.equal(same.star, s.players[0]);
  assert.deepEqual(
    log.map(x => x.last),
    [report, null, null, null],
    'another week’s report, a forfeit’s or one not final is not this game’s',
  );
});

test('three questions after an ordinary game: the opening, the story, then the season’s', () => {
  // Arrange
  const room = pressRoom(standInBank()),
    s = played(season(), [result(0, 0, 14), result(1, 28, 0)]);

  // Act
  const press = room.start(s);

  // Assert
  assert.equal(press, s.press);
  assert.deepEqual(press.questions.map(x => x.id).slice(0, 2), ['win', 'star']);
  assert.equal(press.questions.length, 3);
  assert.equal(press.week, s.week);
  assert.equal(press.done, false);
  assert.ok(!press.questions.some(x => x.id === 'never' || x.id === 'loss'));
  assert.deepEqual(press.questions[0].params, {}, 'a question with no params has none');
  assert.deepEqual(press.questions[1].params, { pid: s.players[0].id, name: s.players[0].name, yds: 101.5 });
  assert.ok(press.questions.every(x => x.answer === null));
});

test('four questions after a close game or a run of three, five in the final run; a cap keeps it smaller', () => {
  // Arrange
  const room = pressRoom(standInBank()),
    close = played(season(), [result(0, 10, 9)]),
    run = played(season(), [result(0, 0, 7), result(1, 0, 7), result(2, 0, 7)]),
    final = season();
  played(
    final,
    Array.from({ length: E.seasonPlan(final).cut + 1 }, () => result(0, 30, 0)),
  );

  // Act
  const sizes = [room.start(close), room.start(run), room.start(final)].map(p => p.questions.length),
    capped = room.start(structuredClone(final), 2);

  // Assert
  assert.deepEqual(sizes, [4, 4, 5]);
  assert.equal(capped.questions.length, 2);
  assert.equal(room.start(run).questions[0].id, 'loss', 'a loss opens with the loss');
});

test('the crowd question comes last when there is room, and the order of the rest is fixed by the season’s seed', () => {
  // Arrange
  const room = pressRoom(standInBank()),
    make = seed => {
      const s = played(season(seed), [result(0, 10, 9)]);
      s.seed = seed;
      return s;
    };

  // Act
  const once = room.start(make(11)).questions.map(x => x.id),
    again = room.start(make(11)).questions.map(x => x.id);

  // Assert
  assert.deepEqual(once, again, 'the same season asks in the same order');
  assert.equal(once.at(-1), 'crowd');
  assert.equal(new Set(once).size, once.length, 'no question twice');
});

test('the season questions after the story are put in an order each season’s seed decides', () => {
  // Arrange: a second straight win, a close one, so both the run and the next opponent are asked after the story
  const room = pressRoom(standInBank()),
    make = seed => {
      const s = played(season(seed), [result(0, 14, 0), result(1, 10, 9)]);
      s.seed = seed;
      return s;
    };

  // Act
  const orders = Array.from({ length: 20 }, (_, seed) =>
    room
      .start(make(seed + 1))
      .questions.map(x => x.id)
      .join(' '),
  );

  // Assert
  assert.deepEqual(
    [...new Set(orders)].sort(),
    ['win star next run', 'win star run next'],
    'the opening and the story first; the two season questions either way round, by the seed',
  );
});

test('a bank whose opening it does not know skips it and still asks the rest', () => {
  // Arrange
  const bank = { ...standInBank(), opening: () => 'missing' },
    room = pressRoom(bank),
    s = played(season(), [result(0, 21, 0)]);

  // Act
  const press = room.start(s);

  // Assert
  assert.ok(!press.questions.some(x => x.id === 'missing'));
  assert.equal(press.questions[0].id, 'star', 'the story first');
});

// ---- the preview and the answers ----

test('the preview lists each question’s answers with their chips, and which words are fractions', () => {
  // Arrange
  const room = pressRoom(standInBank()),
    s = played(season(), [result(0, 21, 0)]);
  room.start(s);
  s.press.questions.push({ id: 'retired', params: {}, answer: null });

  // Act
  const preview = room.preview(s);

  // Assert
  const star = preview.find(x => x.id === 'star');
  assert.deepEqual(star.fractions, ['yds']);
  assert.deepEqual(
    star.answers.map(a => a.id),
    ['praise', 'humble'],
  );
  assert.deepEqual(star.answers[0].chips, [
    { k: 'fans', v: 4, who: 'next' },
    { k: 'morale', v: 6, who: s.players[0].name },
  ]);
  assert.deepEqual(preview[0].fractions, [], 'none unless the bank says');
  assert.equal(preview[0].answered, null);
  assert.deepEqual(
    preview.at(-1),
    { id: 'retired', answers: [], fractions: [] },
    'a question no longer in the bank',
  );
  assert.deepEqual(room.preview(season()), [], 'no press room: nothing to preview');
});

test('answers that cannot be taken are refused in the inbox’s words, and change nothing', () => {
  // Arrange
  const room = pressRoom(standInBank()),
    s = played(season(), [result(0, 21, 0)]);

  // Act / Assert
  assert.throws(() => room.answer(s, 0, 'proud'), /Nothing is waiting/);
  room.start(s);
  const before = structuredClone(s.press);
  assert.throws(() => room.answer(s, 9, 'proud'), /not available/);
  assert.throws(() => room.answer(s, 0, 'boast'), /not available/);
  room.answer(s, 0, 'proud');
  assert.throws(() => room.answer(s, 0, 'proud'), /not available/, 'answered once only');
  assert.deepEqual(s.press.questions.slice(1), before.questions.slice(1));
  s.press.questions.push({ id: 'retired', params: {}, answer: null });
  assert.throws(() => room.answer(s, s.press.questions.length - 1, 'any'), /not available/);
});

test('an answer adds its edges to the next game and moves the named player’s morale, within the limits', () => {
  // Arrange
  const room = pressRoom(standInBank()),
    s = played(season(), [result(0, 21, 0)]);
  room.start(s);
  const star = s.players[0],
    at = s.press.questions.findIndex(x => x.id === 'star');
  star.morale = 97;

  // Act
  const taken = room.answer(s, at, 'praise');

  // Assert
  assert.equal(taken.answer, 'praise');
  assert.equal(star.morale, 100, 'capped at 100');
  assert.equal(s.nextMods.fans, 4);
});

test('an answer naming a player no longer on the roster changes nobody’s morale', () => {
  // Arrange
  const room = pressRoom(standInBank()),
    s = played(season(), [result(0, 21, 0)]);
  room.start(s);
  const at = s.press.questions.findIndex(x => x.id === 'star');
  s.press.questions[at].params.pid = -1;
  const morale = s.players.map(p => p.morale);

  // Act
  room.answer(s, at, 'humble');

  // Assert
  assert.deepEqual(
    s.players.map(p => p.morale),
    morale,
  );
});

test('the last answer closes the press room with its log line and ripple; another answer is then refused', () => {
  // Arrange
  const room = pressRoom(standInBank()),
    s = played(season(), [result(0, 21, 0)]);
  room.start(s);

  // Act
  for (const [i, q] of s.press.questions.entries()) {
    const id = room.preview(s)[i].answers[0].id;
    assert.equal(s.press.done, false, `still open before ${q.id}`);
    room.answer(s, i, id);
  }

  // Assert
  assert.equal(s.press.done, true);
  assert.equal(s.ripples[0].k, 'press');
  assert.equal(s.log[0].k, 'press', 'the newest log line');
  assert.deepEqual(s.log[0].p, { n: s.press.questions.length });
  assert.throws(() => room.answer(s, 0, 'proud'), /Nothing is waiting/);
});

// ---- which room a save gets ----

test('pressRoomOf: each new sport has its own room; basketball, a save with no sport and an unknown sport have none', () => {
  // Arrange / Act
  const football = pressRoomOf({ sport: 'football' }),
    soccer = pressRoomOf({ sport: 'soccer' });

  // Assert
  assert.equal(football.words, FOOTBALL.words);
  assert.equal(soccer.words, SOCCER.words);
  assert.equal(pressRoomOf({ sport: 'basketball' }), null);
  assert.equal(pressRoomOf({}), null);
  assert.equal(pressRoomOf(null), null);
  assert.equal(pressRoomOf({ sport: 'cricket' }), null);
  assert.equal(P.pressWords({ sport: 'soccer' }), SOCCER.words, 'src/press.js runs the sport’s room');
  assert.equal(P.pressWords({}), 'press');
});
