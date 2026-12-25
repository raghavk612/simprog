// Soccer's press room (run by src/sports/press.js): what its reporters ask after a match, read from the match itself.
// The scorer (one goal, a brace, a hat trick) or the scorers, the one who set them up, xG for and against (a win
// deserved or lucky, a match lost or drawn that the Kangs created more in), a clean sheet, a red card, a late winner,
// a shootout won or lost, a rout either way and a one-goal match; then the season's questions basketball's reporters
// ask too. The answers' effects have the shape of basketball's (engine.js addMods: chem, morale, fans, energy, offense,
// defense, oppRating; `player`: the named player's morale). Words: `soccer.press.*` (src/sports/press.strings.json).
import { other } from './rules.js';

const ROUT = 3;
const LATE = 70; // of 80 minutes: a winner from here on is a late one (golden-goal overtime too)
const DESERVED = 0.8; // xG ahead by this much: the win was earned
const LUCKY = 0.5; // xG behind by this much and won anyway
const UNLUCKY = 0.8; // xG ahead by this much and did not win
const XG = ['us', 'them']; // the xG questions' fractions: written with one decimal, a whole number too ("2.0")

const n = v => v || 0;
const round1 = x => Math.round(n(x) * 10) / 10;
const playerOf = (s, id) => {
  const p = s.players.find(x => x.id === +id);
  return p ? { id: p.id, name: p.name } : null;
};
/* The Kangs' players' lines: the report's (every figure), or else the result's box (goals only). */
function linesOf(r, last) {
  const us = r.kangs ?? 'home';
  if (last?.final?.stats?.players)
    return Object.entries(last.final.stats.players).filter(([, l]) => l.side === us);
  return Object.entries(r.box ?? {}).map(([id, goals]) => [id, { goals }]);
}
/* The one with the most of `key` (then the lower id), named from the save; null when nobody has any. */
function topOf(s, lines, key) {
  let best = null;
  for (const [id, l] of lines)
    if (n(l[key]) > 0 && (!best || l[key] > best.n || (l[key] === best.n && +id < best.id)))
      best = { id: +id, n: l[key] };
  const who = best && playerOf(s, best.id);
  return who && { ...who, n: best.n };
}
/* The keeper who played most, and the first player sent off. */
function keeperOf(s, lines) {
  const gk = lines.filter(([, l]) => l.pos === 'GK').sort((a, b) => n(b[1].minutes) - n(a[1].minutes))[0];
  return gk ? playerOf(s, gk[0]) : null;
}
const sentOff = (s, lines) => {
  const red = lines.find(([, l]) => n(l.red) > 0);
  return red ? playerOf(s, red[0]) : null;
};
/* The winner, when the Kangs' last goal came late and broke a level score. Its scorer is the first of the goal's
   players (the report's moments are the engine's events); the result's own moments keep only the words, which name
   him. */
function lateWinner(s, r, moments) {
  const us = r.kangs ?? 'home',
    goals = moments.filter(e => e.kind === 'goal' && e.score),
    e = goals.at(-1);
  if (!r.won || r.shootout || !e || e.side !== us || e.minute < LATE) return null;
  if (e.score[us] - e.score[other(us)] !== 1 || r.home - r.away !== 1) return null;
  const words = e.text?.params?.name,
    name = playerOf(s, e.players?.[0])?.name ?? (typeof words === 'string' ? words : null);
  return name ? { name, min: e.minute } : null;
}
function luckOf(won, xg) {
  if (won && xg.us - xg.them >= DESERVED) return 'deserved';
  if (won && xg.them - xg.us >= LUCKY) return 'lucky';
  if (!won && xg.us - xg.them >= UNLUCKY) return 'unlucky';
  return null;
}

function facts(s, r, last) {
  const lines = linesOf(r, last),
    margin = r.home - r.away,
    won = !!r.won,
    xg = { us: round1(r.stats?.home?.xg), them: round1(r.stats?.away?.xg) },
    moments = last?.final?.keyMoments ?? r.keyMoments ?? [],
    keeper = keeperOf(s, lines) ?? playerOf(s, s.players.find(p => p.pos === 'GK' && p.starter)?.id);
  return {
    // (a match the referee ended early was close to no end: its one whistle among the moments says so)
    close: !r.tied && !r.shootout && Math.abs(margin) === 1 && !moments.some(e => e.kind === 'period'),
    rout: won && margin >= ROUT,
    routed: !won && !r.tied && -margin >= ROUT,
    scorer: topOf(s, lines, 'goals'),
    scorers: lines.filter(([, l]) => n(l.goals) > 0).length,
    provider: topOf(s, lines, 'assists'),
    xg,
    luck: r.shootout ? null : luckOf(won, xg), // a match settled on kicks has the shootout's questions
    // (a forfeit goes down as 1–0 whatever was scored before it)
    cleanSheet: r.away === 0 && !moments.some(e => e.kind === 'goal' && e.side !== (r.kangs ?? 'home')),
    keeper,
    red: n(r.stats?.home?.red) > 0 ? sentOff(s, lines) : null,
    late: lateWinner(s, r, moments),
    shootout: r.shootout ? { us: r.shootout.us, them: r.shootout.them } : null,
  };
}

const NONE = { id: 'deflect', mods: {} };
const who = p => ({ pid: p.id, name: p.name });
const PRAISE = { id: 'praise', mods: { chem: -1 }, player: 6 };
const TEAM = { id: 'team', mods: { chem: 3 } };

export const QUESTIONS = [
  {
    id: 'winwhy',
    when: c => c.won,
    answers: [TEAM, { id: 'shape', mods: { defense: 2, morale: -3 } }, NONE],
  },
  {
    id: 'losswhy',
    when: c => !c.won && !c.tied,
    answers: [
      { id: 'own', mods: { chem: 2, morale: -1 } },
      { id: 'finishing', mods: { offense: 1, morale: -3 } },
      NONE,
    ],
  },
  {
    id: 'drawwhy',
    when: c => c.tied,
    answers: [
      { id: 'point', mods: { morale: 2 } },
      { id: 'finishing', mods: { offense: 1, morale: -2 } },
      NONE,
    ],
  },
  {
    id: 'hattrick',
    story: true,
    when: c => c.scorer?.n >= 3,
    params: c => ({ ...who(c.scorer), n: c.scorer.n }),
    answers: [PRAISE, { id: 'service', mods: { chem: 3 } }, { id: 'fans', mods: { fans: 10 } }],
  },
  {
    id: 'brace',
    story: true,
    when: c => c.scorer?.n === 2,
    params: c => who(c.scorer),
    answers: [PRAISE, { id: 'service', mods: { chem: 3 } }, NONE],
  },
  {
    id: 'scorer',
    story: true,
    when: c => c.scorer?.n === 1 && c.scorers === 1,
    params: c => who(c.scorer),
    answers: [PRAISE, TEAM, NONE],
  },
  {
    id: 'scorers',
    story: true,
    when: c => c.scorers >= 2,
    params: c => ({ n: c.scorers }),
    answers: [{ id: 'spread', mods: { chem: 2 } }, { id: 'attack', mods: { offense: 2, morale: -2 } }, NONE],
  },
  {
    id: 'provider',
    story: true,
    when: c => !!c.provider && c.provider.id !== c.scorer?.id,
    params: c => ({ ...who(c.provider), n: c.provider.n }),
    answers: [PRAISE, { id: 'vision', mods: { offense: 1, chem: 1 } }, NONE],
  },
  {
    id: 'deserved',
    story: true,
    when: c => c.luck === 'deserved',
    params: c => ({ us: c.xg.us, them: c.xg.them }),
    fractions: XG,
    answers: [
      { id: 'process', mods: { chem: 2 } },
      { id: 'more', mods: { offense: 1, morale: -2 } },
      { id: 'confident', mods: { fans: 10, oppRating: 1 } },
    ],
  },
  {
    id: 'lucky',
    story: true,
    when: c => c.luck === 'lucky',
    params: c => ({ us: c.xg.us, them: c.xg.them }),
    fractions: XG,
    answers: [
      { id: 'honest', mods: { defense: 1, morale: -2 } },
      { id: 'earned', mods: { morale: 2 } },
      NONE,
    ],
  },
  {
    id: 'unlucky',
    story: true,
    when: c => c.luck === 'unlucky',
    params: c => ({ us: c.xg.us, them: c.xg.them }),
    fractions: XG,
    answers: [
      { id: 'keepgoing', mods: { morale: 3 } },
      { id: 'finishing', mods: { offense: 2, morale: -2 } },
      NONE,
    ],
  },
  {
    id: 'cleansheet',
    story: true,
    when: c => c.cleanSheet && !!c.keeper,
    params: c => who(c.keeper),
    answers: [PRAISE, { id: 'backline', mods: { defense: 1, chem: 1 } }, NONE],
  },
  {
    id: 'red',
    story: true,
    when: c => !!c.red,
    params: c => who(c.red),
    answers: [
      { id: 'support', mods: { chem: 1 }, player: 4 },
      { id: 'discipline', mods: { defense: 1, chem: -1 }, player: -4 },
      NONE,
    ],
  },
  {
    id: 'latewinner',
    story: true,
    when: c => !!c.late,
    params: c => ({ name: c.late.name, min: c.late.min }),
    answers: [
      { id: 'belief', mods: { morale: 3 } },
      { id: 'fitness', mods: { energy: 3 } },
      { id: 'fans', mods: { fans: 10 } },
    ],
  },
  {
    id: 'shootoutwon',
    story: true,
    when: c => !!c.shootout && c.won,
    params: c => ({ us: c.shootout.us, them: c.shootout.them }),
    answers: [
      { id: 'nerve', mods: { chem: 2 } },
      { id: 'practice', mods: { offense: 1, morale: -2 } },
      { id: 'fans', mods: { fans: 10 } },
    ],
  },
  {
    id: 'shootoutlost',
    story: true,
    when: c => !!c.shootout && !c.won,
    params: c => ({ us: c.shootout.us, them: c.shootout.them }),
    answers: [
      { id: 'lottery', mods: { morale: 2 } },
      { id: 'practice', mods: { offense: 1, morale: -2 } },
      NONE,
    ],
  },
  {
    id: 'rout',
    story: true,
    when: c => c.rout,
    params: c => ({ n: c.margin }),
    answers: [
      { id: 'hungry', mods: { defense: 1, chem: 1 } },
      { id: 'bench', mods: { chem: 2 } },
      { id: 'confident', mods: { fans: 10, oppRating: 1 } },
    ],
  },
  {
    id: 'routed',
    story: true,
    when: c => c.routed,
    params: c => ({ n: -c.margin }),
    answers: [
      { id: 'reset', mods: { morale: 2, chem: 1 } },
      { id: 'shape', mods: { defense: 2, morale: -3 } },
      NONE,
    ],
  },
  {
    id: 'tight',
    story: true,
    when: c => c.close,
    answers: [
      { id: 'composure', mods: { chem: 2 } },
      { id: 'details', mods: { defense: 1, morale: -2 } },
      NONE,
    ],
  },
  {
    id: 'next',
    when: c => !!c.next,
    params: c => ({ opp: c.next }),
    answers: [
      { id: 'confident', mods: { fans: 15, oppRating: 2 } },
      { id: 'respect', mods: { oppRating: -1 } },
      { id: 'step', mods: { morale: 1 } },
    ],
  },
  {
    id: 'streakw',
    when: c => c.streak >= 3,
    params: c => ({ n: c.streak }),
    answers: [
      { id: 'routine', mods: { chem: 2 } },
      { id: 'confident', mods: { fans: 15, oppRating: 2 } },
      { id: 'fans', mods: { fans: 10 } },
    ],
  },
  {
    id: 'streakl',
    when: c => c.streak <= -2,
    params: c => ({ n: -c.streak }),
    answers: [
      { id: 'rally', mods: { morale: 3, chem: 1 } },
      { id: 'honest', mods: { chem: 2, morale: -2 } },
      NONE,
    ],
  },
  {
    id: 'finalrun',
    when: c => c.finalRun,
    answers: [
      { id: 'focus', mods: { defense: 2, morale: -2 } },
      { id: 'loose', mods: { morale: 3, offense: -1 } },
      { id: 'confident', mods: { fans: 15, oppRating: 2 } },
    ],
  },
  {
    id: 'crowd',
    when: () => true,
    answers: [{ id: 'fans', mods: { fans: 10 } }, { id: 'earn', mods: { chem: 1 } }, NONE],
  },
];

export default {
  words: 'soccer.press',
  questions: QUESTIONS,
  opening: c => (c.tied ? 'drawwhy' : c.won ? 'winwhy' : 'losswhy'),
  facts,
};
