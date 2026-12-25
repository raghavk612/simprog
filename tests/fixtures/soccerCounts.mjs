// What thousands of soccer matches add up to, for tests/soccer.realism.test.js: each count plays the match of a seed (or
// the end of one) and adds what it saw to a plain object of numbers. The matches are shared out between this thread and
// a second one, so a run of the file uses two cores: `node --test` gives a machine of two cores one file at a time.
import { once } from 'node:events';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { random } from '../../src/engine.js';
import * as S from '../../src/sports/soccer/engine.js';
import { kicksOdds } from '../../src/sports/soccer/kicks.js';
import { squads } from './soccerMatches.mjs';

const SHOTS = ['goal', 'save', 'miss', 'block'];
const SIDES = ['home', 'away'];

/* Adds `value` under a path of names: add(sum, 1, 'marks', 'GK', 'n'). */
function add(sum, value, ...path) {
  const last = path.pop();
  for (const name of path) sum = sum[name] ??= {};
  sum[last] = (sum[last] ?? 0) + value;
}
function merge(into, from) {
  for (const [key, value] of Object.entries(from))
    if (typeof value === 'number') into[key] = (into[key] ?? 0) + value;
    else merge((into[key] ??= {}), value);
  return into;
}
/* What a result is worth to the home team, a draw being half a win. */
const pointsOf = winner => (winner === 'home' ? 1 : winner === null ? 0.5 : 0);
/* Is the win probability honest? Every 8th event's number against the result, by tenths of the scale. */
function wpAgainst(sum, m, winner) {
  for (let i = 0; i < m.events.length; i += 8) {
    const { wp } = m.events[i],
      tenth = Math.min(9, Math.floor(wp * 10));
    add(sum, 1, 'wp', tenth, 'count');
    add(sum, pointsOf(winner), 'wp', tenth, 'won');
    add(sum, wp, 'wp', tenth, 'said');
  }
}
/* The chance of each number of goals from shots that go in with chances `ps`. */
function goalsFrom(ps) {
  let out = [1];
  for (const p of ps) {
    const next = Array(out.length + 1).fill(0);
    out.forEach((chance, goals) => {
      next[goals] += chance * (1 - p);
      next[goals + 1] += chance * p;
    });
    out = next;
  }
  return out;
}
/* What the shots of these events were worth: how often the home team wins, and draws, when each is taken again with its
   own chance. The same as the results on average, near enough (a goal changes the match after it: 57% for 58% of wins
   ten points better, 14% for 12% fifteen worse), without the luck of the finish: a quarter of the matches tell as much. */
function worthOf(events) {
  const [home, away] = SIDES.map(side =>
    goalsFrom(events.filter(e => e.side === side && SHOTS.includes(e.kind)).map(e => e.chance.p)),
  );
  let win = 0,
    draw = 0;
  home.forEach((h, i) =>
    away.forEach((a, j) => {
      if (i > j) win += h * a;
      if (i === j) draw += h * a;
    }),
  );
  return { win, draw };
}
/* The same moment of a match with other luck from here on. The events so far stay behind: it writes its own from 0. */
function again(m, seed) {
  const { events, ...now } = m,
    copy = structuredClone(now);
  return Object.assign(copy, { events: [], seed });
}

const COUNTS = {
  /* A league match of two teams, `home` and `away` their ratings: everything the box score and the events say of it. */
  league(sum, seed, { home, away }) {
    const m = S.createMatch({ ...squads(seed, home, away), seed });
    add(sum, 1, 'matches');
    add(sum, S.outcome(m).home, 'saidAtKickoff');
    S.simToEnd(m);
    const r = S.result(m);
    add(sum, 1, 'won', r.winner ?? 'nobody');
    add(sum, m.events.length, 'events');
    add(sum, Math.abs(r.stats.team.home.possession - 50), 'possessionSpread');
    for (const side of SIDES) {
      const team = r.stats.team[side];
      for (const key in team) add(sum, team[key], 'team', side, key);
    }
    const worth = worthOf(m.events);
    add(sum, worth.win, 'worth', 'home');
    add(sum, 1 - worth.win - worth.draw, 'worth', 'away');
    const posOf = Object.fromEntries(SIDES.flatMap(side => m.teams[side].players.map(p => [p.id, p.pos])));
    for (const e of m.events) {
      if (e.kind === 'sub') add(sum, 1, 'subs');
      if (e.zone !== undefined) add(sum, 1, 'phases');
      if (!SHOTS.includes(e.kind)) continue;
      const pos = posOf[e.players[0]];
      add(sum, 1, 'shots', 'from', e.from);
      if (e.distance > 20) add(sum, 1, 'shots', 'far');
      if (e.header) add(sum, 1, 'shots', 'header');
      add(sum, e.chance.base, 'shots', 'expected');
      add(sum, e.chance.p, 'shots', 'worth');
      // who scores, by what their shots were worth
      add(sum, e.chance.p, 'worthBy', 'all', pos);
      if (e.from === 'corner') add(sum, e.chance.p, 'worthBy', 'corner', pos);
      if (e.from === 'corner' && e.header) add(sum, e.chance.p, 'worthBy', 'cornerHead', pos);
      if (e.from === 'penalty') add(sum, 1, 'penalties', pos);
      if (e.kind !== 'goal') continue;
      add(sum, 1, 'goals', 'from', e.from);
      if (e.minute > 40) add(sum, 1, 'goals', 'late');
    }
    wpAgainst(sum, m, r.winner);
    // the marks out of ten
    const lines = Object.values(r.stats.players);
    for (const p of lines) {
      if (p.minutes > 0 && p.minutes <= 30) {
        add(sum, 1, 'marks', 'late', 'n');
        add(sum, p.rating, 'marks', 'late', 'sum');
      }
      if (p.minutes < 60) continue;
      add(sum, 1, 'marks', p.pos, 'n');
      add(sum, p.rating, 'marks', p.pos, 'sum');
      add(sum, p.rating ** 2, 'marks', p.pos, 'squares');
    }
    add(sum, 1, 'best', lines.reduce((a, b) => (b.rating > a.rating ? b : a)).pos);
  },
  /* A playoff between teams 8 points apart (the better at home for odd seeds) that comes to the end of its 80 minutes
     level, played on from there eight times: what the whistle gives the better team, and what it takes. Taken by the
     chances, not the luck: a shot is the golden goal as often as its own chance says, and what is left goes to the
     kicks, worth exactly their odds (tests/soccer.engine.test.js). */
  overtimes(sum, seed) {
    const better = seed % 2 ? 'home' : 'away',
      forBetter = chance => (better === 'home' ? chance : 1 - chance),
      m = S.createMatch({ ...squads(seed, seed % 2 ? 74 : 66, seed % 2 ? 66 : 74), seed, playoff: true }),
      luck = { seed },
      kicks = [];
    let golden = 0; // what is left after the shots of an overtime that did not reach the kicks
    S.simTo(m, x => x.clock.period === 2 && x.clock.sec >= 39 * 60 && !x.booking && !x.forced);
    Object.assign(m.clock, { period: 2, sec: S.RULES.periodSec });
    Object.assign(m.score, { home: 1, away: 1 });
    Object.assign(m, { over: false, phase: 'play', next: null });
    for (let turn = 0; turn < 8; turn++) {
      const x = again(m, Math.floor(random(luck) * 2 ** 32));
      add(sum, 1, 'overtimes');
      add(sum, forBetter(S.step(x).wp), 'said');
      let left = 1;
      for (const e of S.simTo(x, y => y.phase === 'shootout')) {
        if (!SHOTS.includes(e.kind)) continue;
        if (e.side === better) add(sum, left * e.chance.p, 'took');
        left *= 1 - e.chance.p;
      }
      if (x.over) golden += left;
      else {
        kicks.push(forBetter(kicksOdds(x.shootout)));
        add(sum, 1, 'shootouts');
        add(sum, kicks.at(-1), 'kicksOdds');
        add(sum, left * kicks.at(-1), 'took');
      }
    }
    if (kicks.length) add(sum, (golden * kicks.reduce((a, b) => a + b)) / kicks.length, 'took');
    else add(sum, golden / 2, 'took');
  },
};

/* The seeds 1 to `matches` in handfuls, each taken by whichever thread is free: `next` is where the two stand. */
const HANDFUL = 8;
function countShare({ what, matches, options, next }) {
  const sum = {},
    taken = new Int32Array(next);
  for (;;) {
    const from = Atomics.add(taken, 0, HANDFUL);
    if (from >= matches) return sum;
    for (let seed = from + 1; seed <= Math.min(matches, from + HANDFUL); seed++)
      COUNTS[what](sum, seed, options);
  }
}
let other; // the second thread: started by the first count, kept warm for the next, and no reason to stay for the process
/** Adds up a count (`what`: a name of COUNTS) over the seeds 1 to `matches`. */
export async function count(what, matches, options = {}) {
  other ??= new Worker(fileURLToPath(import.meta.url));
  other.ref();
  const job = { what, matches, options, next: new SharedArrayBuffer(4) },
    reply = once(other, 'message'); // (or its error)
  other.postMessage(job);
  const ours = countShare(job),
    [theirs] = await reply;
  other.unref();
  return merge(ours, theirs);
}
if (!isMainThread) parentPort.on('message', job => parentPort.postMessage(countShare(job)));
