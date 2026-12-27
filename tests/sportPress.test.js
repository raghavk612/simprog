// The press room after a football or soccer game (src/sports/press.js, src/sports/football/press.js,
// src/sports/soccer/press.js): each sport reads its own result into the facts its reporters ask about, asks in its own
// words and answers with basketball's effects (src/press.js addMods), while basketball's press room stays exact.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import * as P from '../src/press.js';
import * as F from '../src/sports/football/season.js';
import * as K from '../src/sports/soccer/season.js';
import * as FB from '../src/sports/football/engine.js';
import * as SC from '../src/sports/soccer/engine.js';
import { pressRoomOf } from '../src/sports/press.js';
import FOOTBALL from '../src/sports/football/press.js';
import SOCCER from '../src/sports/soccer/press.js';
import '../src/sports/register.js';

const LOCALES = ['en', 'es', 'zh', 'fr', 'ja', 'it', 'hi'];
const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const lookup = (pack, key) => key.split('.').reduce((o, k) => o?.[k], pack);
const packs = Object.fromEntries(
  await Promise.all(
    LOCALES.map(async code => [code, (await import(`../src/i18n/locales/${code}.js`)).default]),
  ),
);
const placeholders = text => [...text.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]).sort();
const roundTrip = s => JSON.parse(JSON.stringify(s));

const PLAYERS = [
  { id: 1, name: 'Ada Stone', morale: 70 },
  { id: 2, name: 'Bo Reyes', morale: 70 },
  { id: 3, name: 'Cy Okafor', morale: 70 },
];
const schedule = n => Array.from({ length: n }, (_, i) => ({ opponent: `School ${i}`, type: 'League' }));
// A save one game into the season: `r` is the result told from the Kangs' side, `last` the results dialog's report.
const save = (sport, r, last = null, extra = {}) => ({
  sport,
  seed: 5,
  week: 1,
  level: 'varsity',
  finished: false,
  match: null,
  schedule: schedule(10),
  players: PLAYERS.map(p => ({ ...p })),
  results: [{ week: 0, opponent: 'School 0', ...r }],
  lastGame: last && { week: 0, opp: 'School 0', ...last },
  fans: 120,
  ripples: [],
  log: [],
  ...extra,
});

/* ---- football ---- */

const fbTeam = (o = {}) => ({ turnovers: 0, fourthAtt: 0, fourthConv: 0, sacked: 0, ...o });
const fbResult = (o = {}) => ({
  home: 28,
  away: 14,
  won: true,
  kangs: 'home',
  stats: { home: fbTeam(), away: fbTeam() },
  keyMoments: [],
  ...o,
});
const football = (r, last, extra) => save('football', fbResult(r), last, extra);

test('football: the player of the game is read by what he did, with his own line', () => {
  const kinds = {
    passer: { passYds: 240, passTd: 3, int: 1 },
    runner: { rushYds: 160, rushTd: 2 },
    catcher: { recYds: 130, recTd: 1, rec: 7 },
    defender: { tackles: 9, sacks: 2, defInt: 1 },
    kicker: { fgm: 3, patm: 2 },
  };
  for (const [kind, stats] of Object.entries(kinds)) {
    const c = P.context(football({ pog: { id: 2, pts: 6, stats } }));
    assert.equal(c.star.kind, kind, JSON.stringify(stats));
    assert.equal(c.star.id, 2);
    assert.equal(c.star.name, 'Bo Reyes');
  }
  const pass = P.context(football({ pog: { id: 1, pts: 0, stats: kinds.passer } })).star;
  assert.deepEqual([pass.yds, pass.td], [240, 3]);
  const def = P.context(football({ pog: { id: 3, pts: 0, stats: kinds.defender } })).star;
  assert.deepEqual([def.tackles, def.sacks, def.takeaways], [9, 2, 1]);
  assert.equal(
    P.context(football({ pog: { id: 99, pts: 0, stats: kinds.runner } })).star,
    null,
    'nobody on the roster',
  );
  assert.equal(P.context(football({})).star, null, 'no player of the game');
  for (const stats of [{ retTd: 2 }, { puntYds: 210 }, { rushYds: -4 }, {}])
    assert.equal(
      P.context(football({ pog: { id: 2, pts: 12, stats } })).star,
      null,
      `no line to ask about: ${JSON.stringify(stats)}`,
    );
});

test('football: turnovers, the fourth-down call, the defence and the shape of the game', () => {
  const c = P.context(
    football({
      stats: {
        home: fbTeam({ turnovers: 3, fourthAtt: 2, fourthConv: 1 }),
        away: fbTeam({ sacked: 4, turnovers: 2 }),
      },
    }),
  );
  assert.deepEqual([c.giveaways, c.fourth, c.sacks, c.takeaways], [3, 'made', 4, 2]);
  assert.equal(
    P.context(football({ stats: { home: fbTeam({ fourthAtt: 1 }), away: fbTeam() } })).fourth,
    'failed',
  );
  assert.equal(P.context(football({})).fourth, null, 'never went for it');

  // a comeback: the most the Kangs trailed by, kept on the result (season.js finish reads every event, the tries too)
  const back = P.context(football({ home: 24, away: 20, deficit: 14 }));
  assert.equal(back.comeback, 14);
  assert.equal(back.close, true, 'a one-score game');
  const tdOnly = [{ kind: 'td', side: 'away', score: { home: 0, away: 13 } }]; // a touchdown's score is before its try
  assert.equal(
    P.context(football({ home: 24, away: 20, deficit: 14, keyMoments: tdOnly })).comeback,
    14,
    'the key moments leave the tries out, so they are not read',
  );
  assert.equal(P.context(football({ home: 24, away: 20, deficit: 9 })).comeback, 0, 'one score down');
  assert.equal(P.context(football({ home: 20, away: 24, won: false, deficit: 14 })).comeback, 0, 'not won');
  assert.equal(P.context(football({ home: 24, away: 20 })).comeback, 0, 'led throughout');

  const rout = P.context(football({ home: 42, away: 7 }));
  assert.deepEqual([rout.rout, rout.routed, rout.close], [true, false, false]);
  const routed = P.context(football({ home: 0, away: 35, won: false }));
  assert.deepEqual([routed.rout, routed.routed], [false, true]);
});

test('football: a real comeback is asked with the most the Kangs trailed by, the tries counted', () => {
  const data = read('./fixtures/football.json');
  let comebacks = 0;
  for (let seed = 1; seed <= 60 && comebacks < 3; seed++) {
    const s = F.createGame(data, 'Press test', 'standard', seed);
    for (let week = 0; week < 4 && !s.finished; week++) {
      while (s.actions > 0) E.train(s, 'recovery');
      F.match.start(s);
      if (!s.match) continue;
      FB.simToEnd(s.match.m);
      const us = s.match.kangs,
        them = us === 'home' ? 'away' : 'home',
        trailed = Math.max(0, ...s.match.m.events.map(e => e.score[them] - e.score[us]));
      F.match.finish(s);
      if (s.finished) break;
      const want = s.results.at(-1).won && trailed >= 10 ? trailed : 0;
      assert.equal(P.context(s).comeback, want, `seed ${seed} week ${week}: trailed by ${trailed}`);
      if (want) comebacks++;
    }
  }
  assert.equal(comebacks, 3, 'three comebacks in the seeded seasons');
});

test('football: the questions are football’s, never basketball’s tired legs or points allowed', () => {
  const s = football({
    home: 21,
    away: 20,
    pog: { id: 1, pts: 6, stats: { rushYds: 140, rushTd: 1 } },
    stats: { home: fbTeam({ fourthAtt: 1, fourthConv: 1 }), away: fbTeam() },
  });
  const press = P.startPress(s, 5);
  const ids = press.questions.map(q => q.id);
  assert.equal(ids[0], 'winwhy');
  assert.ok(
    ids.every(id => FOOTBALL.questions.some(q => q.id === id)),
    ids.join(),
  );
  assert.ok(!ids.includes('tired') && !ids.includes('stops'), ids.join());
  assert.equal(ids.length, 4, 'a one-score game asks four');
  const star = press.questions.find(q => q.id === 'runner');
  if (star) assert.deepEqual(star.params, { pid: 1, name: 'Ada Stone', yds: 140, td: 1 });
  // the game's story comes before the season's: with two questions, the second is about this game
  const two = P.startPress(roundTrip({ ...s, press: undefined }), 2).questions.map(q => q.id);
  assert.ok(FOOTBALL.questions.find(q => q.id === two[1]).story, two.join());
});

/* ---- soccer ---- */

const scTeam = (o = {}) => ({ xg: 1, red: 0, ...o });
const scResult = (o = {}) => ({
  home: 2,
  away: 1,
  won: true,
  kangs: 'home',
  stats: { home: scTeam({ xg: 1.4 }), away: scTeam({ xg: 0.9 }) },
  box: {},
  keyMoments: [],
  ...o,
});
const soccer = (r, last, extra) => save('soccer', scResult(r), last, extra);
const line = (side, pos, o = {}) => ({ side, pos, goals: 0, assists: 0, minutes: 80, ...o });
const report = (players, keyMoments = []) => ({ final: { stats: { players }, keyMoments } });

test('soccer: the scorers and the one who set them up, from the report or else the box', () => {
  const players = {
    1: line('home', 'ST', { goals: 2 }),
    2: line('home', 'CM', { assists: 2 }),
    3: line('home', 'GK'),
    o1: line('away', 'ST', { goals: 1 }),
  };
  const c = P.context(soccer({}, report(players)));
  assert.deepEqual(c.scorer, { id: 1, name: 'Ada Stone', n: 2 });
  assert.equal(c.scorers, 1);
  assert.deepEqual(c.provider, { id: 2, name: 'Bo Reyes', n: 2 });
  assert.deepEqual(c.keeper, { id: 3, name: 'Cy Okafor' });
  const box = P.context(soccer({ box: { 1: 1, 3: 1 } }));
  assert.equal(box.scorers, 2, 'no report: the box says who scored');
  assert.equal(box.provider, null);
  assert.equal(P.context(soccer({ home: 0, away: 0, won: false, tied: true })).scorer, null);
});

test('soccer: xG for and against, the clean sheet, the red card, the late winner and the shootout', () => {
  const xg = P.context(soccer({ stats: { home: scTeam({ xg: 0.64 }), away: scTeam({ xg: 2.17 }) } }));
  assert.deepEqual(xg.xg, { us: 0.6, them: 2.2 });
  assert.equal(xg.luck, 'lucky', 'won with far less xG');
  const unlucky = P.context(
    soccer({ home: 0, away: 1, won: false, stats: { home: scTeam({ xg: 2.4 }), away: scTeam({ xg: 0.5 }) } }),
  );
  assert.equal(unlucky.luck, 'unlucky');
  const deserved = P.context(soccer({ stats: { home: scTeam({ xg: 2.6 }), away: scTeam({ xg: 0.4 }) } }));
  assert.equal(deserved.luck, 'deserved');
  assert.equal(P.context(soccer({})).luck, null, 'close on xG: nothing to ask');

  const players = { 1: line('home', 'GK'), 2: line('home', 'CB', { red: 1 }) };
  const clean = P.context(
    soccer({ home: 1, away: 0, stats: { home: scTeam({ red: 1 }), away: scTeam() } }, report(players)),
  );
  assert.equal(clean.cleanSheet, true);
  // a forfeit goes down as 1–0 whatever was scored before it: a keeper who was beaten has no clean sheet
  const beaten = { n: 9, minute: 20, side: 'away', kind: 'goal', text: { key: 'x', params: {} } };
  assert.equal(P.context(soccer({ home: 1, away: 0, keyMoments: [beaten] })).cleanSheet, false);
  // nor was it a one-goal match to the end: the referee ended it, at any score
  const whistle = { n: 10, minute: 8, side: 'away', kind: 'period', text: { key: 'x', params: {} } };
  assert.equal(P.context(soccer({ home: 1, away: 0 })).close, true);
  assert.equal(P.context(soccer({ home: 1, away: 0, keyMoments: [whistle] })).close, false);
  assert.deepEqual(clean.keeper, { id: 1, name: 'Ada Stone' });
  assert.deepEqual(clean.red, { id: 2, name: 'Bo Reyes' });

  // goals as the engine records them (soccer/engine.js push): the scorer is the first of the goal's players, and its
  // words name him; the result keeps only the words (season.js finish), the report every field
  const goal = (side, minute, score, id, name) => ({
    n: minute,
    kind: 'goal',
    side,
    minute,
    score,
    players: [id],
    text: { key: 'soccer.pbp.goal.shot.1', params: { name, min: minute } },
  });
  const late = [
    goal('away', 20, { home: 0, away: 1 }, 'o1', 'Rival'),
    goal('home', 51, { home: 1, away: 1 }, 1, 'Ada Stone'),
    goal('home', 78, { home: 2, away: 1 }, 2, 'Bo Reyes'),
  ];
  assert.deepEqual(P.context(soccer({}, report({}, late))).late, { name: 'Bo Reyes', min: 78 });
  const kept = late.map(({ n, minute, side, kind, text, score }) => ({ n, minute, side, kind, text, score }));
  assert.deepEqual(
    P.context(soccer({ keyMoments: kept })).late,
    { name: 'Bo Reyes', min: 78 },
    'no report: the result’s moments name him in their words',
  );
  assert.equal(
    P.context(soccer({}, report({}, late.slice(0, 2).concat({ ...late[2], minute: 40 })))).late,
    null,
  );
  const ahead = [
    { ...late[1], minute: 30, score: { home: 1, away: 0 } },
    { ...late[2], score: { home: 2, away: 0 } },
  ];
  assert.equal(P.context(soccer({ away: 0 }, report({}, ahead))).late, null, 'a second goal is no winner');

  const kicks = P.context(soccer({ home: 1, away: 1, won: true, shootout: { us: 4, them: 3 } }));
  assert.deepEqual(kicks.shootout, { us: 4, them: 3 });
  assert.equal(kicks.close, false, 'a shootout is its own question');
  const level = { home: 0, away: 0, shootout: { us: 4, them: 3 } },
    xgs = { home: scTeam({ xg: 1.9 }), away: scTeam({ xg: 0.6 }) };
  const onKicks = soccer({ ...level, won: true, stats: xgs });
  assert.equal(P.context(onKicks).luck, null, 'a level match won on kicks was not comfortable');
  const ids = P.startPress(onKicks, 3).questions.map(q => q.id);
  assert.ok(ids.includes('shootoutwon') && !ids.includes('deserved'), ids.join());
  assert.equal(P.context(soccer({ ...level, won: false, stats: xgs })).luck, null, 'lost on kicks');
});

test('soccer: a real late winner is asked about, its scorer named from the goal the engine recorded', () => {
  const data = read('./fixtures/soccer.json'),
    found = [];
  for (let seed = 1; seed <= 40 && found.length < 2; seed++) {
    const s = K.createGame(data, 'Press test', 'standard', seed);
    for (let week = 0; week < 4 && !s.finished; week++) {
      while (s.actions > 0) E.train(s, 'recovery');
      K.match.start(s);
      if (!s.match) continue;
      SC.simToEnd(s.match.m);
      K.match.finish(s);
      if (s.finished) break;
      const r = s.results.at(-1),
        last = s.lastGame.final.keyMoments.filter(e => e.kind === 'goal').at(-1);
      if (r.won && !r.shootout && r.home - r.away === 1 && last?.side === r.kangs && last.minute >= 70) {
        const scorer = s.players.find(p => p.id === last.players[0]);
        assert.deepEqual(
          P.context(s).late,
          { name: scorer.name, min: last.minute },
          `seed ${seed} week ${week}`,
        );
        const asked = P.startPress(s, 5).questions.map(q => q.id),
          stories = pressRoomOf(s)
            .questions.filter(q => q.story)
            .map(q => q.id);
        // only a room already full of the match's other stories (a red card, a comeback) leaves it out
        assert.ok(
          asked.includes('latewinner') || asked.slice(1).every(id => stories.includes(id)),
          `seed ${seed} week ${week}: the late winner is asked about`,
        );
        if (asked.includes('latewinner')) found.push(seed);
      }
      s.press = null;
    }
  }
  assert.equal(found.length, 2, 'two late winners in the seeded seasons');
});

test('soccer: the preview says which words are fractions, so expected goals keep their decimal when whole', () => {
  const s = soccer({ stats: { home: scTeam({ xg: 1.96 }), away: scTeam({ xg: 0.4 }) } });
  s.press = {
    week: 1,
    done: false,
    questions: [
      { id: 'winwhy', params: {}, answer: null },
      { id: 'deserved', params: { us: 2, them: 0.4 }, answer: null },
    ],
  };
  assert.deepEqual(
    P.previewPress(s).map(q => q.fractions),
    [[], ['us', 'them']],
  );
  for (const id of ['deserved', 'lucky', 'unlucky'])
    assert.deepEqual(SOCCER.questions.find(q => q.id === id).fractions, ['us', 'them'], id);
});

test('soccer: a draw opens with a draw’s question, and its questions are soccer’s', () => {
  const s = soccer({ home: 1, away: 1, won: false, tied: true, box: { 1: 1 } });
  const ids = P.startPress(s, 5).questions.map(q => q.id);
  assert.equal(ids[0], 'drawwhy');
  assert.ok(
    ids.every(id => SOCCER.questions.some(q => q.id === id)),
    ids.join(),
  );
  assert.equal(P.context(s).streak, 0, 'a draw ends a run');
});

/* ---- both ---- */

// The scorer's questions are asked after any result (they are gated on goals only): a scorer's in a 1–2 loss or a 1–1
// draw. Their words ask whether he was the player of the match, never whether he won it.
test('soccer: a scorer’s questions fit any result: never “the match-winner” after a loss or a draw', () => {
  const strings = read('../src/sports/press.strings.json'),
    WON = {
      en: /winner|won/i,
      zh: /决定者|赢/,
      ja: /勝利/,
      hi: /जिता/,
      es: /ganador/i,
      fr: /vainqueur/i,
      it: /vincitore/i,
    };
  for (const id of ['hattrick', 'brace', 'scorer']) {
    const q = SOCCER.questions.find(x => x.id === id);
    assert.ok(q && !q.when.toString().includes('won'), `${id} is asked after any result`);
    for (const locale of LOCALES) {
      const text = lookup(packs[locale], `soccer.press.${id}.q`);
      assert.doesNotMatch(text, WON[locale], `${locale} ${id}: ${text}`);
      assert.equal(
        strings[locale][`soccer.press.${id}.q`],
        text,
        `${locale} ${id}: the mirror says the same`,
      );
    }
  }
});

test('every question and answer has its words in all seven languages, with the placeholders its params fill', () => {
  for (const bank of [FOOTBALL, SOCCER]) {
    const ids = bank.questions.map(q => q.id);
    assert.equal(new Set(ids).size, ids.length, `${bank.words}: ids are unique`);
    for (const q of bank.questions) {
      assert.match(q.id, /^[a-z0-9]{1,24}$/);
      assert.ok(q.answers.length === 3, `${q.id}: three answers`);
      for (const code of LOCALES) {
        const text = lookup(packs[code], `${bank.words}.${q.id}.q`);
        assert.ok(typeof text === 'string' && text.length, `${code} ${bank.words}.${q.id}.q`);
        for (const a of q.answers) {
          assert.match(a.id, /^[a-z0-9]{1,24}$/);
          assert.ok(lookup(packs[code], `${bank.words}.${q.id}.a.${a.id}`), `${code} ${q.id}.a.${a.id}`);
        }
        assert.deepEqual(
          placeholders(text),
          placeholders(lookup(packs.en, `${bank.words}.${q.id}.q`)),
          `${code} ${q.id} placeholders`,
        );
      }
    }
  }
});

test('answers change what basketball’s do: the next game’s edges, and the named player’s morale', () => {
  const s = football({ pog: { id: 1, pts: 12, stats: { passYds: 300, passTd: 3 } } });
  s.press = {
    week: 1,
    done: false,
    questions: [
      { id: 'passer', params: { pid: 1, name: 'Ada Stone', yds: 300, td: 3 }, answer: null },
      { id: 'crowd', params: {}, answer: null },
    ],
  };
  const preview = P.previewPress(s);
  const praise = preview[0].answers.find(a => a.id === 'praise');
  assert.ok(
    praise.chips.some(c => c.k === 'morale' && c.who === 'Ada Stone'),
    JSON.stringify(praise.chips),
  );
  P.answerPress(s, 0, 'praise');
  assert.ok(s.players[0].morale > 70, 'the passer is lifted');
  assert.throws(() => P.answerPress(s, 0, 'praise'), /not available/);
  assert.throws(() => P.answerPress(s, 1, 'nope'), /not available/);
  P.answerPress(s, 1, preview[1].answers[0].id);
  assert.equal(s.press.done, true);
  assert.equal(s.log[0].k, 'press');
  assert.equal(s.ripples[0].k, 'press');
});

test('real seasons: a football and a soccer press room ask their own questions and keep the save valid', () => {
  const sports = [
    { mod: F, engine: FB, bank: FOOTBALL, data: read('./fixtures/football.json') },
    { mod: K, engine: SC, bank: SOCCER, data: read('./fixtures/soccer.json') },
  ];
  for (const { mod, engine, bank, data } of sports) {
    const s = mod.createGame(data, 'Press test', 'standard', 11);
    const seen = new Set();
    for (let week = 0; week < 6 && !s.finished; week++) {
      while (s.actions > 0) E.train(s, 'recovery');
      mod.match.start(s);
      if (!s.match) continue;
      engine.simToEnd(s.match.m);
      mod.match.finish(s);
      if (s.finished) {
        assert.equal(P.startPress(s, 5), null, 'no press room once the season is over');
        break;
      }
      const press = P.startPress(s, 5);
      assert.ok(press, `${bank.words} week ${week}: a press room`);
      for (const q of press.questions) {
        assert.ok(
          bank.questions.some(x => x.id === q.id),
          `${bank.words}: ${q.id}`,
        );
        seen.add(q.id);
      }
      P.previewPress(s).forEach((q, i) => P.answerPress(s, i, q.answers[i % 3].id));
      assert.ok(s.press.done);
      assert.ok(mod.validSave(roundTrip(s)), `${bank.words} week ${week}: still a valid save`);
    }
    assert.ok(seen.size >= 4, `${bank.words}: ${[...seen].join()}`);
  }
});

test('basketball’s press room is its own: no sport room for a save without a sport', () => {
  assert.equal(pressRoomOf({}), null);
  assert.equal(pressRoomOf({ sport: 'basketball' }), null);
  assert.equal(pressRoomOf({ sport: 'football' }).words, 'football.press');
  assert.equal(P.pressWords({}), 'press');
  assert.equal(P.pressWords({ sport: 'soccer' }), 'soccer.press');
  assert.ok(
    P.QUESTIONS.some(q => q.id === 'tired'),
    'basketball’s bank is untouched',
  );
});
