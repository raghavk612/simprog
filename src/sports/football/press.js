// Football's press room (run by src/sports/press.js): what its reporters ask after a game, read from the game itself.
// The player of the game and his line (passer, runner, receiver, defender or kicker, by what he did most), the
// turnovers, a fourth-down call that worked or failed, a comeback, a rout either way, a one-score game, and the
// defence's sacks and takeaways; then the season's questions basketball's reporters ask too. The answers' effects have
// the shape of basketball's (engine.js addMods: chem, morale, fans, energy, offense, defense, oppRating; `player`: the
// named player's morale). Words: `football.press.*` (src/sports/press.strings.json).
import { other } from './rules.js';

const ONE_SCORE = 8; // a touchdown and a two-point try
const ROUT = 21; // three scores
const COMEBACK = 10; // down two scores at some point, and won
const GIVEAWAYS = 3;
const SACKS = 3;
const TAKEAWAYS = 2;

const n = v => v || 0;
const playerOf = (s, id) => {
  const p = s.players.find(x => x.id === +id);
  return p ? { id: p.id, name: p.name } : null;
};
/* What a line is worth as each kind of player (season.js lineScore's terms, split by who he was today). */
const KINDS = {
  passer: l => n(l.passYds) / 25 + 4 * n(l.passTd),
  runner: l => n(l.rushYds) / 10 + 6 * n(l.rushTd),
  catcher: l => n(l.recYds) / 10 + 6 * n(l.recTd),
  defender: l => n(l.tackles) + 2 * n(l.sacks) + 4 * (n(l.defInt) + n(l.fumRec)) + 6 * n(l.defTd),
  kicker: l => 3 * n(l.fgm) + n(l.patm),
};
const LINES = {
  passer: l => ({ yds: n(l.passYds), td: n(l.passTd) }),
  runner: l => ({ yds: n(l.rushYds), td: n(l.rushTd) }),
  catcher: l => ({ yds: n(l.recYds), td: n(l.recTd) }),
  defender: l => ({ tackles: n(l.tackles), sacks: n(l.sacks), takeaways: n(l.defInt) + n(l.fumRec) }),
  kicker: l => ({ fg: n(l.fgm), xp: n(l.patm) }),
};
/* The player of the game, as the kind of player he was today and his line in that role. */
function starOf(s, pog) {
  const who = pog && playerOf(s, pog.id);
  if (!who) return null;
  const line = pog.stats || {};
  let kind = 'passer';
  for (const k of Object.keys(KINDS)) if (KINDS[k](line) > KINDS[kind](line)) kind = k;
  return { kind, ...who, ...LINES[kind](line) };
}
/* The most the Kangs trailed by, from the scores of the game's moments (engine sides). */
function deficitOf(moments, us) {
  let most = 0;
  for (const e of moments) if (e.score) most = Math.max(most, e.score[other(us)] - e.score[us]);
  return most;
}

function facts(s, r, last) {
  const ours = r.stats?.home ?? {},
    theirs = r.stats?.away ?? {},
    margin = r.home - r.away,
    won = !!r.won,
    lost = !won && !r.tied,
    deficit = deficitOf(last?.final?.keyMoments ?? r.keyMoments ?? [], r.kangs ?? 'home');
  return {
    close: !r.tied && Math.abs(margin) <= ONE_SCORE,
    rout: won && margin >= ROUT,
    routed: lost && -margin >= ROUT,
    comeback: won && deficit >= COMEBACK ? deficit : 0,
    star: starOf(s, r.pog),
    giveaways: n(ours.turnovers),
    fourth: n(ours.fourthConv) > 0 ? 'made' : n(ours.fourthAtt) > 0 ? 'failed' : null,
    sacks: n(theirs.sacked),
    takeaways: n(theirs.turnovers),
  };
}

const NONE = { id: 'deflect', mods: {} };
/* The player of the game named (pid, name: whose morale `player` changes) with his line. */
const starParams = ({ star: { kind, id, name, ...line } }) => ({ pid: id, name, ...line });
/* The player of the game's question, one for each kind of player he can be. */
const starQuestion = (kind, team) => ({
  id: kind,
  story: true,
  when: c => c.star?.kind === kind,
  params: starParams,
  answers: [{ id: 'praise', mods: { chem: -1 }, player: 6 }, { id: team, mods: { chem: 3 } }, NONE],
});

export const QUESTIONS = [
  {
    id: 'winwhy',
    when: c => c.won,
    answers: [{ id: 'team', mods: { chem: 3 } }, { id: 'trenches', mods: { offense: 2, morale: -3 } }, NONE],
  },
  {
    id: 'losswhy',
    when: c => !c.won && !c.tied,
    answers: [
      { id: 'own', mods: { chem: 2, morale: -1 } },
      { id: 'execution', mods: { offense: 1, morale: -3 } },
      NONE,
    ],
  },
  {
    id: 'tiewhy',
    when: c => c.tied,
    answers: [{ id: 'fight', mods: { morale: 2 } }, { id: 'finish', mods: { offense: 1, morale: -2 } }, NONE],
  },
  {
    id: 'comeback',
    story: true,
    when: c => c.comeback > 0,
    params: c => ({ n: c.comeback }),
    answers: [
      { id: 'belief', mods: { morale: 3 } },
      { id: 'halftime', mods: { offense: 1, chem: 1 } },
      { id: 'fans', mods: { fans: 10 } },
    ],
  },
  {
    id: 'rout',
    story: true,
    when: c => c.rout,
    params: c => ({ n: c.margin }),
    answers: [
      { id: 'hungry', mods: { defense: 1, chem: 1 } },
      { id: 'backups', mods: { chem: 2 } },
      { id: 'confident', mods: { fans: 10, oppRating: 1 } },
    ],
  },
  {
    id: 'routed',
    story: true,
    when: c => c.routed,
    params: c => ({ n: -c.margin }),
    answers: [
      { id: 'flush', mods: { morale: 2, chem: 1 } },
      { id: 'film', mods: { offense: 1, defense: 1, morale: -3 } },
      NONE,
    ],
  },
  {
    id: 'wire',
    story: true,
    when: c => c.close,
    answers: [
      { id: 'composure', mods: { chem: 2 } },
      { id: 'details', mods: { defense: 1, morale: -2 } },
      NONE,
    ],
  },
  starQuestion('passer', 'line'),
  starQuestion('runner', 'line'),
  starQuestion('catcher', 'team'),
  starQuestion('defender', 'team'),
  starQuestion('kicker', 'team'),
  {
    id: 'giveaways',
    story: true,
    when: c => c.giveaways >= GIVEAWAYS,
    params: c => ({ n: c.giveaways }),
    answers: [
      { id: 'security', mods: { offense: 1, morale: -2 } },
      { id: 'trust', mods: { morale: 2 } },
      NONE,
    ],
  },
  {
    id: 'fourthmade',
    story: true,
    when: c => c.fourth === 'made',
    answers: [
      { id: 'trust', mods: { chem: 2 } },
      { id: 'numbers', mods: { offense: 1 } },
      { id: 'bold', mods: { fans: 10, oppRating: 1 } },
    ],
  },
  {
    id: 'fourthfailed',
    story: true,
    when: c => c.fourth === 'failed',
    answers: [
      { id: 'own', mods: { chem: 2, morale: -1 } },
      { id: 'again', mods: { morale: 2, fans: 5 } },
      NONE,
    ],
  },
  {
    id: 'sacks',
    story: true,
    when: c => c.sacks >= SACKS,
    params: c => ({ n: c.sacks }),
    answers: [{ id: 'front', mods: { chem: 2 } }, { id: 'blitz', mods: { defense: 2, energy: -3 } }, NONE],
  },
  {
    id: 'takeaways',
    story: true,
    when: c => c.takeaways >= TAKEAWAYS,
    params: c => ({ n: c.takeaways }),
    answers: [{ id: 'hustle', mods: { defense: 2, morale: -2 } }, { id: 'team', mods: { chem: 3 } }, NONE],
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
  words: 'football.press',
  questions: QUESTIONS,
  opening: c => (c.tied ? 'tiewhy' : c.won ? 'winwhy' : 'losswhy'),
  facts,
};
