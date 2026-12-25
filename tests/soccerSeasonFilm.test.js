// Film study in soccer (engine.js scout, src/sports/season.js matchRating): what a week's film takes off the opponent
// is the sport's own number (SPEC.scoutEdge), the pages say that number, and football's is what it has always been.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import * as S from '../src/sports/season.js';
import * as SC from '../src/sports/soccer/engine.js';
import * as K from '../src/sports/soccer/season.js';
import * as F from '../src/sports/football/season.js';
import '../src/sports/register.js';
import { opponentRating } from '../src/sports/screens.js';
import { boardHtml } from '../src/ui/views/prepBoard.js';
import { fillPlan, suggestedPlan } from '../src/prepPlan.js';
import { LONG_ONLY } from './fixtures/soccerMatches.mjs';
import { data as SOCCER, DIFFICULTIES, season, prepare } from './fixtures/soccerSeasons.mjs';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const FOOTBALL = read('./fixtures/football.json');
const round1 = n => Math.round(n * 10) / 10;

/* Every week of a season, as the week before its game, filmed and not, with and without a press answer's edge. */
function ratings(difficulties, make) {
  const out = [];
  for (const difficulty of difficulties) {
    const s = make(difficulty);
    for (let week = 0; week < s.schedule.length; week++)
      for (const nextMods of [null, { offense: 2, defense: 1, oppRating: 1 }]) {
        const at = { ...s, week, nextMods };
        out.push({
          base: S.nextOpponent(at).rating + (nextMods ? 1 - 3 * S.MOD_EDGE : 0),
          plain: S.matchRating({ ...at, scouted: false }),
          filmed: S.matchRating({ ...at, scouted: true }),
        });
      }
  }
  return out;
}

test('football’s film study takes one point off the opponent, in every week of every level, as before', () => {
  const rows = ratings(DIFFICULTIES, difficulty => F.createGame(FOOTBALL, 'Film', difficulty, 7));
  assert.ok(rows.length > 60);
  for (const { base, plain, filmed } of rows) {
    assert.equal(plain, round1(base));
    assert.equal(filmed, round1(base - 1));
  }
  assert.equal(S.SCOUT_EDGE, 1);
  assert.equal(S.scoutEdge(F.createGame(FOOTBALL, 'Film', 'standard', 7)), 1);
});

test('soccer’s film study takes its own number off, and the match is played against what is left', () => {
  // a week of practice is worth more the further a squad has to go, so film has to be worth more there too
  const { c, jv, varsity } = K.LEVEL;
  assert.ok(S.SCOUT_EDGE < c.film && c.film < jv.film && jv.film < varsity.film);
  for (const difficulty of DIFFICULTIES)
    for (const { base, plain, filmed } of ratings([difficulty], d => K.createGame(SOCCER, 'Film', d, 7))) {
      assert.equal(plain, round1(base));
      assert.equal(filmed, round1(base - K.LEVEL[E.DIFFICULTIES[difficulty].level].film), difficulty);
    }
  const s = K.createGame(SOCCER, 'Film', 'standard', 7),
    edge = jv.film,
    rating = S.nextOpponent(s).rating;
  E.scout(s);
  assert.equal(opponentRating(s), Math.round(rating - edge), 'the pages show the opponent as he will play');
  K.match.start(s);
  const them = s.match.kangs === 'home' ? 'away' : 'home';
  assert.equal(s.match.rating, round1(rating - edge));
  assert.equal(s.match.m.teams[them].rating, s.match.rating);
});

test('Prep promises exactly what film study takes off in soccer', () => {
  for (const difficulty of DIFFICULTIES) {
    const s = K.createGame(SOCCER, 'Film', difficulty, 7),
      page = boardHtml(s, [null, null, null], { opp: 'Hazen' }).replace(/<[^>]+>/g, ' ');
    assert.ok(
      page.includes(`Takes ${K.LEVEL[s.level].film} off Hazen’s strength in the next match.`),
      difficulty,
    );
  }
});

/* The two coaches: one who follows Prep's suggested plan, which has film in it every week, and one who only practises. */
const COACHES = {
  suggested(s) {
    for (const key of fillPlan(s, [], suggestedPlan(s))) key === 'film' ? E.scout(s) : E.train(s, key);
  },
  practice: prepare,
};
/* What a Varsity league is for a coach over `seasons`: the share of its matches won, the win chance the engine gives at
   each kick-off (as a share too), and how often the week had film in it. */
function varsity(coach, seasons) {
  let won = 0,
    chance = 0,
    played = 0,
    films = 0;
  for (let seed = 1; seed <= seasons; seed++) {
    const s = season('elite', seed),
      { cut } = E.seasonPlan(s);
    while (!s.finished && s.week < cut) {
      COACHES[coach](s);
      films += s.scouted;
      K.match.start(s);
      if (!s.match) continue;
      chance += SC.outcome(s.match.m)[s.match.kangs];
      SC.simToEnd(s.match.m);
      K.match.finish(s);
    }
    won += s.wins;
    played += s.results.length;
  }
  return { won: (100 * won) / played, chance: (100 * chance) / played, films: films / played };
}
test('Prep’s suggested plan costs a Varsity coach no wins: its chance at the kick-off is 45 % on average, and 42 % on practice alone', t => {
  // The level where a day of practice is worth most: with film at one point a match, as it was, the suggested plan's
  // chances were the worse. A season's average varies by 0.8 points from seed to seed (over 14), so three tell.
  const [suggested, practice] = [varsity('suggested', 3), varsity('practice', 3)];
  t.diagnostic(`suggested ${suggested.chance.toFixed(1)} %, practice ${practice.chance.toFixed(1)} %`);
  assert.ok(suggested.films > 0.9 && practice.films === 0, 'film nearly every week');
  assert.ok(
    suggested.chance >= practice.chance,
    `${suggested.chance.toFixed(1)} % on the suggested plan, ${practice.chance.toFixed(1)} % on practice alone`,
  );
});
test('Prep’s suggested plan costs a Varsity coach no wins, by the results of 80 seasons', LONG_ONLY, () => {
  // With film at one point a match, as it was, the suggested plan won 37 % of the league matches there and a coach who
  // only practises 44 %; now 45 % (300 seasons). Over 40 the difference swings by about 3.
  const [suggested, practice] = [varsity('suggested', 40), varsity('practice', 40)];
  assert.ok(
    suggested.won >= practice.won - 3,
    `${suggested.won.toFixed(1)} % won on the suggested plan, ${practice.won.toFixed(1)} % on practice alone`,
  );
});
