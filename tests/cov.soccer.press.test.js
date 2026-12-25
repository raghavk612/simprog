// Soccer's press room at its edges (src/sports/soccer/press.js through src/sports/press.js): which story each match
// tells (a hat trick, a brace, a rout either way, a lucky win), who is named when lines tie or are missing, the late
// winner only when it truly was one, and the answers' effects on the save and on the player a question names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pressRoom } from '../src/sports/press.js';
import SOCCER, { QUESTIONS } from '../src/sports/soccer/press.js';
import '../src/sports/register.js';

const room = pressRoom(SOCCER);
const question = id => QUESTIONS.find(q => q.id === id);
const PLAYERS = [
  { id: 1, name: 'Ada Stone', morale: 70, pos: 'ST' },
  { id: 2, name: 'Bo Reyes', morale: 70, pos: 'CM' },
  { id: 3, name: 'Cy Okafor', morale: 70, pos: 'GK', starter: true },
  { id: 4, name: 'Di Park', morale: 70, pos: 'CB' },
];
const schedule = n => Array.from({ length: n }, (_, i) => ({ opponent: `School ${i}`, type: 'League' }));
const team = (o = {}) => ({ xg: 1, red: 0, ...o });
/* A save one game into the season: `r` is the result told from the Kangs' side, `players` the report's lines. */
function save(r = {}, players = null, extra = {}) {
  const result = {
    week: 0,
    opponent: 'School 0',
    home: 2,
    away: 1,
    won: true,
    kangs: 'home',
    stats: { home: team({ xg: 1.2 }), away: team({ xg: 1 }) },
    box: {},
    keyMoments: [],
    ...r,
  };
  return {
    sport: 'soccer',
    seed: 5,
    week: 1,
    level: 'varsity',
    finished: false,
    match: null,
    schedule: schedule(10),
    players: PLAYERS.map(p => ({ ...p })),
    results: [result],
    lastGame: players && {
      week: 0,
      opp: 'School 0',
      final: { stats: { players }, keyMoments: r.moments ?? [] },
    },
    fans: 120,
    ripples: [],
    log: [],
    chemistry: 60,
    morale: 60,
    ...extra,
  };
}
const line = (side, pos, o = {}) => ({ side, pos, goals: 0, assists: 0, minutes: 80, ...o });
const asked = (s, id) => question(id).when(room.context(s));

test('one scorer’s story: three goals a hat trick, two a brace, one alone the scorer’s question', () => {
  // Arrange
  const hat = save({ home: 3, away: 0 }, { 1: line('home', 'ST', { goals: 3 }) }),
    brace = save({}, { 1: line('home', 'ST', { goals: 2 }) }),
    one = save({ home: 1, away: 0 }, { 2: line('home', 'CM', { goals: 1 }) });
  // Act / Assert
  assert.equal(asked(hat, 'hattrick'), true);
  assert.deepEqual(question('hattrick').params(room.context(hat)), { pid: 1, name: 'Ada Stone', n: 3 });
  assert.equal(asked(brace, 'brace'), true);
  assert.deepEqual(question('brace').params(room.context(brace)), { pid: 1, name: 'Ada Stone' });
  assert.equal(asked(brace, 'hattrick'), false);
  assert.equal(asked(one, 'scorer'), true);
  assert.equal(asked(one, 'scorers'), false);
});

test('several scorers: the count, the one with most first and, level, the lower number; the provider apart from him', () => {
  // Arrange: two with two goals each (the lower id is named), a third with one, and a provider
  const s = save(
    { home: 5, away: 1 },
    {
      4: line('home', 'CB', { goals: 2 }),
      2: line('home', 'CM', { goals: 2, assists: 1 }),
      1: line('home', 'ST', { goals: 1, assists: 3 }),
      9: line('away', 'ST', { goals: 1 }),
    },
  );
  // Act
  const c = room.context(s);
  // Assert
  assert.deepEqual(c.scorer, { id: 2, name: 'Bo Reyes', n: 2 }, 'level on goals: the lower id');
  assert.equal(c.scorers, 3, 'the Kangs’ scorers only');
  assert.deepEqual(question('scorers').params(c), { n: 3 });
  assert.deepEqual(question('provider').params(c), { pid: 1, name: 'Ada Stone', n: 3 });
  assert.equal(question('provider').when(c), true);
  // the provider who also scored most is not asked about twice
  const same = room.context(save({}, { 1: line('home', 'ST', { goals: 2, assists: 2 }) }));
  assert.equal(question('provider').when(same), false);
});

test('a scorer the save no longer has is named by nobody: no scorer’s question', () => {
  // Arrange: the line is of a player released since
  const s = save({}, { 77: line('home', 'ST', { goals: 2 }) });
  // Act
  const c = room.context(s);
  // Assert
  assert.equal(c.scorer, null);
  assert.equal(question('brace').when(c), false);
});

test('a rout either way: the margin of a big win, and of a heavy defeat', () => {
  // Arrange
  const rout = save({ home: 5, away: 1 }),
    routed = save({ home: 0, away: 4, won: false });
  // Act
  const won = room.context(rout),
    lost = room.context(routed);
  // Assert
  assert.equal(question('rout').when(won), true);
  assert.deepEqual(question('rout').params(won), { n: 4 });
  assert.equal(question('routed').when(lost), true);
  assert.deepEqual(question('routed').params(lost), { n: 4 });
  assert.equal(question('tight').when(lost), false);
  assert.equal(question('losswhy').when(lost), true);
});

test('the luck of it: a win against the run of the chances is lucky; a draw that was dominated is unlucky', () => {
  // Arrange
  const lucky = save({ home: 1, away: 0, stats: { home: team({ xg: 0.4 }), away: team({ xg: 1.6 }) } }),
    unlucky = save({
      home: 1,
      away: 1,
      won: false,
      tied: true,
      stats: { home: team({ xg: 2.4 }), away: team({ xg: 0.3 }) },
    });
  // Act
  const a = room.context(lucky),
    b = room.context(unlucky);
  // Assert
  assert.equal(a.luck, 'lucky');
  assert.deepEqual(question('lucky').params(a), { us: 0.4, them: 1.6 });
  assert.equal(b.luck, 'unlucky');
  assert.deepEqual(question('unlucky').params(b), { us: 2.4, them: 0.3 });
  assert.equal(question('drawwhy').when(b), true);
  assert.equal(SOCCER.opening(b), 'drawwhy');
  assert.equal(SOCCER.opening(a), 'winwhy');
  assert.equal(SOCCER.opening(room.context(save({ won: false, home: 0, away: 1 }))), 'losswhy');
});

test('a clean sheet names the keeper who played most, else the starting keeper; with no keeper it is not asked', () => {
  // Arrange
  const lines = save(
      { home: 1, away: 0 },
      { 3: line('home', 'GK', { minutes: 50 }), 4: line('home', 'GK', { minutes: 30 }) },
    ),
    noLines = save({ home: 1, away: 0 }),
    noKeeper = save({ home: 1, away: 0 }, null, {
      players: PLAYERS.filter(p => p.pos !== 'GK').map(p => ({ ...p })),
    });
  // Act / Assert
  assert.deepEqual(room.context(lines).keeper, { id: 3, name: 'Cy Okafor' });
  assert.deepEqual(room.context(noLines).keeper, { id: 3, name: 'Cy Okafor' }, 'the starting keeper');
  assert.equal(room.context(noKeeper).keeper, null);
  assert.equal(question('cleansheet').when(room.context(noKeeper)), false);
  assert.deepEqual(question('cleansheet').params(room.context(lines)), { pid: 3, name: 'Cy Okafor' });
});

test('a red card names the first of the Kangs sent off; without the report’s lines it names nobody', () => {
  // Arrange
  const withLines = save(
      { stats: { home: team({ red: 1 }), away: team() } },
      { 4: line('home', 'CB', { red: 1 }) },
    ),
    without = save({ stats: { home: team({ red: 1 }), away: team() } });
  // Act / Assert
  assert.deepEqual(question('red').params(room.context(withLines)), { pid: 4, name: 'Di Park' });
  assert.equal(question('red').when(room.context(without)), false);
});

test('the late winner: only the Kangs’ last goal, late, breaking a level score in a one-goal win', () => {
  // Arrange: the goals as the engine records them
  const goal = (minute, side, home, away, extra = {}) => ({
    kind: 'goal',
    side,
    minute,
    score: { home, away },
    players: [2],
    text: { key: 'soccer.pbp.goal.shot.1', params: { name: 'Bo Reyes', min: minute } },
    ...extra,
  });
  const late = [goal(20, 'home', 1, 0), goal(50, 'away', 1, 1), goal(76, 'home', 2, 1)],
    s = moments => save({ moments }, {}),
    released = [goal(76, 'home', 2, 1, { players: [77], text: { key: 'k', params: { name: 'Old Boy' } } })],
    nameless = [
      goal(76, 'home', 2, 1, { players: [77], text: { key: 'k', params: { name: { first: 'X' } } } }),
    ];
  // Act / Assert
  assert.deepEqual(room.context(s(late)).late, { name: 'Bo Reyes', min: 76 });
  assert.deepEqual(question('latewinner').params(room.context(s(late))), { name: 'Bo Reyes', min: 76 });
  assert.deepEqual(room.context(s(released)).late, { name: 'Old Boy', min: 76 }, 'named from the words');
  assert.equal(room.context(s(nameless)).late, null, 'no name to say');
  assert.equal(room.context(s([goal(40, 'home', 2, 1)])).late, null, 'not late');
  assert.equal(room.context(s([goal(76, 'away', 1, 2)])).late, null, 'not ours');
  assert.equal(
    room.context(s([goal(76, 'home', 3, 1)])).late,
    null,
    'not the one that broke the level score',
  );
  assert.equal(room.context(save({ home: 3, away: 1, moments: late }, {})).late, null, 'not a one-goal win');
  assert.equal(room.context(save({ moments: [] }, {})).late, null, 'no goals');
  assert.equal(
    room.context(save({ won: false, home: 1, away: 2, moments: late }, {})).late,
    null,
    'a defeat has no winner of ours',
  );
  assert.equal(
    room.context(save({ shootout: { us: 4, them: 3 }, moments: late }, {})).late,
    null,
    'won on kicks: no late winner',
  );
});

test('the away side’s figures: a match the Kangs played away is read from their side', () => {
  // Arrange: the report's lines carry engine sides; the Kangs were away
  const s = save(
    { kangs: 'away' },
    { 1: line('away', 'ST', { goals: 2 }), 5: line('home', 'ST', { goals: 1 }) },
  );
  // Act
  const c = room.context(s);
  // Assert
  assert.deepEqual(c.scorer, { id: 1, name: 'Ada Stone', n: 2 });
  assert.equal(c.scorers, 1);
});

test('the season’s questions: a winning run, a losing run, the final stretch, and the next opponent', () => {
  // Arrange
  const runOf = (won, n) =>
    Array.from({ length: n }, (_, i) => ({
      week: i,
      opponent: `School ${i}`,
      home: won ? 2 : 0,
      away: 1,
      won,
      kangs: 'home',
      stats: { home: team(), away: team() },
      box: {},
    }));
  const winning = save({}, null, { results: runOf(true, 4), week: 4 }),
    losing = save({}, null, { results: runOf(false, 3), week: 3 }),
    last = save({}, null, { finished: true });
  // Act / Assert
  assert.deepEqual(question('streakw').params(room.context(winning)), { n: 4 });
  assert.equal(question('streakw').when(room.context(winning)), true);
  assert.deepEqual(question('streakl').params(room.context(losing)), { n: 3 });
  assert.equal(question('next').when(room.context(last)), false, 'no next opponent once the season is over');
  assert.deepEqual(question('next').params(room.context(winning)), { opp: 'School 4' });
});

test('answering: the effects on the save, the named player’s morale, and every refusal', () => {
  // Arrange: a brace, so the first story question names the scorer
  const s = save({}, { 1: line('home', 'ST', { goals: 2 }) }),
    press = room.start(s);
  const index = press.questions.findIndex(q => q.id === 'brace');
  assert.ok(index > 0, 'the brace is asked');
  const before = s.players[0].morale;
  // Act: praise him
  room.answer(s, index, 'praise');
  // Assert
  assert.equal(s.players[0].morale, before + 6);
  assert.equal(press.questions[index].answer, 'praise');
  assert.throws(() => room.answer(s, index, 'praise'), /not available/, 'answered already');
  assert.throws(() => room.answer(s, 99, 'praise'), /not available/, 'no such question');
  assert.throws(() => room.answer(s, 0, 'nope'), /not available/, 'no such answer');
  // the preview says which are answered
  const preview = room.preview(s);
  assert.equal(preview[index].answered, 'praise');
  assert.ok(preview.every(q => Array.isArray(q.fractions)));
  // answer the rest: the press room is done, and nothing more is waiting
  press.questions.forEach((q, i) => {
    if (!q.answer) room.answer(s, i, question(q.id).answers[0].id);
  });
  assert.equal(s.press.done, true);
  assert.throws(() => room.answer(s, 0, 'praise'), /Nothing is waiting/);
  assert.throws(() => room.answer({ press: null }, 0, 'x'), /Nothing is waiting/);
});

test('no press room: before the first result, during a match, after a forfeit or once the season is over', () => {
  // Arrange / Act / Assert
  assert.equal(room.start(save({}, null, { results: [] })), null);
  assert.equal(room.context(save({}, null, { results: [] })), null);
  assert.equal(room.start(save({}, null, { match: { m: {} } })), null);
  assert.equal(room.start(save({ forfeit: true })), null);
  assert.equal(room.start(save({}, null, { finished: true })), null);
  // a question the bank no longer has is previewed with no answers
  const s = save();
  s.press = { week: 1, questions: [{ id: 'gone', params: {}, answer: null }], done: false };
  assert.deepEqual(room.preview(s), [{ id: 'gone', answers: [], fractions: [] }]);
});

test('every question asked of any of these matches has its words’ placeholders filled: nothing undefined or NaN', () => {
  // Arrange: a spread of matches, between them asking every question
  const saves = [
    save(
      { home: 3, away: 0, stats: { home: team({ xg: 2.9 }), away: team({ xg: 0.2 }) } },
      { 1: line('home', 'ST', { goals: 3 }), 3: line('home', 'GK') },
    ),
    save({ home: 1, away: 1, won: false, tied: true }, { 2: line('home', 'CM', { goals: 1, assists: 1 }) }),
    save(
      { home: 0, away: 5, won: false, stats: { home: team({ red: 1 }), away: team() } },
      { 4: line('home', 'CB', { red: 1 }) },
    ),
    save({ home: 1, away: 1, won: true, shootout: { us: 4, them: 2 } }),
    save({ home: 2, away: 2, won: false, shootout: { us: 3, them: 5 } }),
    save({}, null, {
      week: 9,
      results: [
        {
          week: 9,
          opponent: 'X',
          home: 2,
          away: 1,
          won: true,
          kangs: 'home',
          stats: { home: team(), away: team() },
        },
      ],
    }),
  ];
  const seen = new Set();
  // Act / Assert
  for (const s of saves) {
    const c = room.context(s);
    for (const q of QUESTIONS) {
      if (!q.when(c)) continue;
      seen.add(q.id);
      for (const [key, value] of Object.entries(q.params?.(c) ?? {}))
        assert.ok(value !== undefined && !Number.isNaN(value), `${q.id}.${key} is ${value}`);
    }
  }
  for (const id of [
    'hattrick',
    'deserved',
    'cleansheet',
    'drawwhy',
    'scorer',
    'routed',
    'red',
    'shootoutwon',
    'shootoutlost',
    'finalrun',
    'crowd',
  ])
    assert.ok(seen.has(id), `${id} is asked of one of them`);
});
