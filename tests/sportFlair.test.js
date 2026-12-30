// The signature moves of football's and soccer's skill trees in the match (src/sports/<sport>/flair.js): a team that
// has learned none plays as before, a learned move reaches the engine with the team, adds a small named part to the
// right chances, is told in the play-by-play by the player who made it, and a game with them saves and loads.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { treeNodes, learnSkill, flairOf } from '../src/sports/skills.js';
import { SKILLS as FOOTBALL } from '../src/sports/football/skills.js';
import { SKILLS as SOCCER } from '../src/sports/soccer/skills.js';
import * as FB from '../src/sports/football/engine.js';
import * as SC from '../src/sports/soccer/engine.js';
import * as F from '../src/sports/football/season.js';
import * as K from '../src/sports/soccer/season.js';
import * as FF from '../src/sports/football/flair.js';
import * as SF from '../src/sports/soccer/flair.js';
import { feedLines as footballFeed } from '../src/sports/football/ui/model.js';
import { feedLines as soccerFeed } from '../src/sports/soccer/ui/model.js';
import { feedHtml as soccerFeedHtml } from '../src/sports/soccer/ui/views/panels.js';
import { setLanguage, LANGUAGES, t, has } from '../src/i18n/index.js';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const SPORTS = [
  { id: 'football', tree: FOOTBALL, season: F, engine: FB, data: read('./fixtures/football.json') },
  { id: 'soccer', tree: SOCCER, season: K, engine: SC, data: read('./fixtures/soccer.json') },
];
const GAMES = 150;
const flairKeys = tree =>
  treeNodes(tree)
    .filter(n => n.flair)
    .map(n => n.key);
const newSeason = (sport, seed = 7) => sport.season.createGame(sport.data, 'Flair', 'standard', seed);
function learnAll(sport, s) {
  s.tokens = 20000;
  for (const n of treeNodes(sport.tree)) if (!s.skills?.includes(n.key)) learnSkill(sport.tree, s, n.key);
}
/* `GAMES` seeded games of the season's team against generated opponents: [{ m, side }]. */
function games(sport, team, from = 100) {
  const out = [];
  for (let seed = from; seed < from + GAMES; seed++) {
    const away = sport.engine.makeOpponent('Rivals', 62, seed),
      m = sport.engine.createMatch({ home: structuredClone(team), away, seed });
    sport.engine.simToEnd(m);
    out.push({ m, side: 'home' });
  }
  return out;
}
test.beforeEach(() => setLanguage('en', { persist: false }));

test('the season hands the learned signature moves to the engine with the team, and nothing with none learned', () => {
  for (const sport of SPORTS) {
    const s = newSeason(sport);
    assert.equal('flair' in sport.season.kangsTeam(s), false, `${sport.id}: no field with none`);
    assert.deepEqual(flairOf(sport.tree, s), []);
    learnAll(sport, s);
    assert.deepEqual(sport.season.kangsTeam(s).flair, flairKeys(sport.tree));
    assert.deepEqual(flairOf(sport.tree, s), flairKeys(sport.tree));
    // only the moves themselves: a save with the attribute skills alone hands none
    const some = newSeason(sport);
    some.tokens = 20000;
    for (const n of treeNodes(sport.tree).filter(x => !x.flair)) learnSkill(sport.tree, some, n.key);
    assert.equal('flair' in sport.season.kangsTeam(some), false);
  }
});

test('a team with no signature move plays the same match, roll for roll, with the field empty or missing', () => {
  for (const sport of SPORTS) {
    const team = sport.season.kangsTeam(newSeason(sport)),
      away = seed => sport.engine.makeOpponent('Rivals', 62, seed),
      play = (home, seed) => {
        const m = sport.engine.createMatch({ home: structuredClone(home), away: away(seed), seed });
        sport.engine.simToEnd(m);
        return m.events;
      };
    for (const seed of [3, 4, 5]) {
      const plain = play(team, seed);
      assert.deepEqual(play({ ...team, flair: [] }, seed), plain, `${sport.id} ${seed}: an empty list`);
      assert.deepEqual(play({ ...team, flair: ['nothing'] }, seed), plain, 'an unknown key');
      assert.ok(plain.every(e => e.flair === undefined));
    }
  }
});

test('every signature move is played and told: its line names the player, in seven languages, and the other team never has one', () => {
  for (const sport of SPORTS) {
    const s = newSeason(sport);
    learnAll(sport, s);
    const team = sport.season.kangsTeam(s),
      played = games(sport, team),
      told = new Map();
    for (const { m } of played)
      for (const e of m.events) {
        if (!e.flair) continue;
        assert.equal(e.side, 'home', `${sport.id}: only the team that learned them`);
        const key = e.flair.key.split('.').at(-1),
          who = m.teams.home.players.find(p => p.name === e.flair.params.name),
          node = treeNodes(sport.tree).find(n => n.key === key);
        assert.ok(node?.flair, e.flair.key);
        assert.ok(who, `${e.flair.key}: one of the team’s players`);
        assert.ok(e.players.includes(who.id) || sport.id === 'soccer', `${key}: he is in the play`);
        told.set(key, (told.get(key) ?? 0) + 1);
      }
    for (const key of flairKeys(sport.tree))
      assert.ok(told.get(key) > 0, `${sport.id}: ${key} was never told`);
    // a few a game: a move is news, not every play
    const total = [...told.values()].reduce((a, b) => a + b, 0);
    assert.ok(total / GAMES > 0.5 && total / GAMES < 12, `${sport.id}: ${total / GAMES} lines a game`);
    for (const { code } of LANGUAGES) {
      setLanguage(code, { persist: false });
      for (const key of flairKeys(sport.tree)) {
        const line = `${sport.id}.pbp.flair.${key}`;
        assert.ok(has(line), `${code} ${line}`);
        assert.ok(t(line, { name: 'Ada Kim' }).includes('Ada Kim'), `${code} ${line} names the player`);
        assert.ok(has(`${sport.id}.skills.effect.${key}`));
      }
      assert.ok(has(`${sport.id}.why.flair`));
    }
    setLanguage('en', { persist: false });
  }
});

test('a move’s part of a chance is small, named in the Why, and the parts still add up to the chance rolled', () => {
  for (const sport of SPORTS) {
    const s = newSeason(sport);
    learnAll(sport, s);
    const why = `${sport.id}.why.flair`;
    let seen = 0;
    for (const { m } of games(sport, sport.season.kangsTeam(s), 300))
      for (const e of m.events) {
        if (!e.chance) continue;
        const part = e.chance.factors.find(f => f.key === why);
        if (e.side !== 'home') assert.equal(part, undefined, 'the other team has no move');
        const sum = e.chance.factors.reduce((p, f) => p + f.pp / 100, e.chance.base);
        assert.ok(Math.abs(sum - e.chance.p) < 1e-9, `${sport.id}: the parts add up`);
        if (!part) continue;
        seen++;
        assert.ok(part.pp > 0 && part.pp <= 5, `${sport.id}: ${part.pp} points`);
      }
    assert.ok(seen > GAMES, `${sport.id}: ${seen} chances with a move`);
  }
});

test('the numbers of the moves are small and every move of a tree has its place in the engine', () => {
  const soccer = [...SF.FLAIR.carry.map(([key]) => key), ...SF.FLAIR.shot.map(([key]) => key), 'panenka'];
  assert.deepEqual(soccer.sort(), flairKeys(SOCCER).sort());
  for (const [, move] of SF.FLAIR.carry) assert.ok(move.pp > 0 && move.pp <= 0.05);
  for (const [, move] of SF.FLAIR.shot) assert.ok(move.share > 0 && move.share <= 0.2);
  assert.ok(SF.FLAIR.penalty.pp <= 0.05);
  const football = [...Object.keys(FF.FLAIR.run), 'onehand', 'toetap', 'hesitation', 'hailmary', 'stiffarm'];
  assert.deepEqual(football.sort(), flairKeys(FOOTBALL).sort());
  for (const pp of [...Object.values(FF.FLAIR.run), ...Object.values(FF.FLAIR.pass)])
    assert.ok(pp > 0 && pp <= 0.05);
  assert.ok(FF.FLAIR.stiffarm.yards <= 3);
  // who makes a move is who the tree says plays it
  const striker = { pos: 'ST', name: 'Nine' },
    keeper = { pos: 'GK', name: 'One' },
    team = { flair: flairKeys(SOCCER) };
  assert.equal(SF.penaltyMove(team, striker), SF.FLAIR.penalty.pp);
  assert.equal(SF.penaltyMove(team, keeper), 0);
  assert.equal(SF.penaltyMove({}, striker), 0);
  assert.equal(SF.carryMove(team, keeper, 80, 88), null);
  assert.equal(SF.carryMove({ flair: [] }, striker, 80, 88), null);
  assert.ok(
    treeNodes(SOCCER)
      .find(n => n.key === SF.carryMove(team, striker, 80, 88).key)
      .pos.includes('ST'),
  );
  // football: the call decides the move
  const c = { flair: flairKeys(FOOTBALL), family: 'runInside' };
  assert.equal(FF.runMove(c, false).key, 'spin');
  assert.equal(FF.runMove({ ...c, family: 'runOutside' }, false).key, 'juke');
  assert.equal(FF.runMove(c, true).key, 'hurdle');
  assert.equal(FF.runMove({ family: 'runInside' }, true), null);
  assert.equal(FF.passMove({ ...c, family: 'deepPass', down: 1, toGo: 10 }, false).key, 'onehand');
  assert.equal(FF.passMove({ ...c, family: 'deepPass', down: 3, toGo: 12 }, false).key, 'hailmary');
  assert.equal(
    FF.passMove({ ...c, family: 'deepPass', down: 1, toGo: 10, halfSec: 12 }, false).key,
    'hailmary',
  );
  assert.equal(FF.passMove({ ...c, family: 'shortPass', down: 1, toGo: 10 }, true).key, 'toetap');
  assert.equal(FF.passMove({ ...c, family: 'screen', down: 1, toGo: 10 }, false).key, 'hesitation');
  assert.equal(FF.stiffArm({}), 0);
});

test('a game with signature moves saves and loads, and the feed tells the move before the play', () => {
  for (const sport of SPORTS) {
    const s = newSeason(sport);
    learnAll(sport, s);
    sport.season.match.start(s);
    const m = s.match.m;
    let steps = 0;
    while (!m.over && !m.events.some(e => e.flair) && steps++ < 4000) sport.engine.step(m);
    const event = m.events.find(e => e.flair);
    assert.ok(event, `${sport.id}: a move in the first game`);
    const saved = JSON.parse(JSON.stringify(s));
    assert.equal(sport.season.validSave(saved), true, `${sport.id}: the save loads`);
    saved.match.m.events.find(e => e.flair).flair = { key: 5 };
    assert.equal(sport.season.validSave(saved), false, 'a damaged line is refused');
    const feed = sport.id === 'soccer' ? soccerFeed : footballFeed,
      line = feed(m.events).find(l => l.n === event.n);
    assert.deepEqual(line.flair, event.flair);
    assert.equal(feed(m.events).find(l => !m.events[l.n].flair).flair, null);
  }
  // the words on the page: the move, then the play
  const html = soccerFeedHtml(
    { t, n: String, side: 'home', teams: { home: { short: 'LW' }, away: { short: 'RV' } } },
    [
      {
        n: 1,
        side: 'home',
        period: 1,
        minute: 12,
        tone: 'play',
        why: false,
        text: { key: 'soccer.pbp.goal.shot.2', params: { name: 'Ada Kim' } },
        flair: { key: 'soccer.pbp.flair.rainbow', params: { name: 'Ada Kim' } },
      },
    ],
  );
  assert.match(html, /<strong>Ada Kim flicks a rainbow over the defender!<\/strong> Ada Kim scores!/);
});

/* The figures a move's effect line must say, from the engine's own constants: points are hundredths of a chance, a
   shot's share is a percentage, and football's Hail Mary names when it is thrown. */
const points = pp => Math.round(pp * 1000) / 10;
const EFFECT_FIGURES = {
  soccer: {
    ...Object.fromEntries(SF.FLAIR.carry.map(([key, move]) => [key, [points(move.pp)]])),
    ...Object.fromEntries(SF.FLAIR.shot.map(([key, move]) => [key, [points(move.share)]])),
    [SF.FLAIR.penalty.key]: [points(SF.FLAIR.penalty.pp)],
  },
  football: {
    juke: [points(FF.FLAIR.run.juke)],
    spin: [points(FF.FLAIR.run.spin)],
    hurdle: [points(FF.FLAIR.run.hurdle)],
    onehand: [points(FF.FLAIR.pass.onehand)],
    toetap: [points(FF.FLAIR.pass.toetap), points(FF.FLAIR.pass.toetapGoal)],
    hesitation: [points(FF.FLAIR.pass.hesitation)],
    hailmary: [FF.FLAIR.hailmary.toGo, FF.FLAIR.hailmary.sec, points(FF.FLAIR.pass.hailmary)],
    stiffarm: [FF.FLAIR.stiffarm.yards],
  },
};
// The numbers a line says, smallest first: a decimal comma is a decimal point (es, fr, it).
const figuresIn = text =>
  (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map(n => Number(n.replace(',', '.'))).sort((a, b) => a - b);

test('a signature move’s effect line says the engine’s own figures, in every language', () => {
  const strings = read('../src/sports/skills.strings.json');
  for (const sport of SPORTS) {
    const figures = EFFECT_FIGURES[sport.id];
    assert.deepEqual(Object.keys(figures).sort(), flairKeys(sport.tree).sort(), `${sport.id}: every move`);
    for (const [key, want] of Object.entries(figures))
      for (const { code } of LANGUAGES) {
        const line = strings[code][`${sport.id}.skills.effect.${key}`];
        assert.deepEqual(
          figuresIn(line),
          [...want].sort((a, b) => a - b),
          `${code} ${sport.id} ${key}: "${line}"`,
        );
      }
  }
});
