// The post-game press room for the new sports (football, soccer). Basketball's press room (src/press.js) reads
// basketball's box; another sport's reporters ask about its own game: each sport hands a bank (its questions, and the
// facts it reads from its result) and this module runs it as basketball's runs its own: the same save fields
// (s.press), the same answers' effects (engine.js addMods, and a morale change for the player a question names), the
// same log line and ripple when it is done (finishPress). src/press.js hands a save whose sport is set here (setSportPress).
// A sport hands its bank as it registers (src/sports/football.js addPressBank): a basketball session never loads one.
//
// A bank (src/sports/football/press.js is the worked example):
//
//   words       where its words are: `<words>.<question>.q` and `<words>.<question>.a.<answer>`
//   questions   [{ id, story, when(c), params(c), fractions?, answers: [{ id, mods, player? }] }]: `story` is a
//               question about this game (asked before the season's: what comes next, a run, the final stretch);
//               `params` are the words' placeholders, and `pid` and `name` the player whose morale an answer's
//               `player` changes; `fractions` the params the words write with one decimal (soccer's expected goals),
//               whole or not
//   opening(c)  the first question's id (how the game went)
//   facts(s, r, last)   what happened, from the result (`r`, told from the Kangs' side) and the results dialog's report
//               of the same game (`last`, null when it is gone)
import { cap, hashStr, seasonPlan, addMods } from '../engine.js';
import { answerChips, finishPress, setSportPress } from '../press.js';

const FIRST_EXTRA = 3; // basketball's sizes: 3 questions, 4 after a close game or a run of 3, 5 in the final run
const CLOSE_EXTRA = 4;
const FINAL_EXTRA = 5;
const LONG_RUN = 3;
const FILLER = 'crowd'; // asked last, when there is room

/* The season around the game, as basketball's reporters see it: the run it extends (a tie ends one), the next
   opponent and whether the elimination run has begun. */
export function seasonFacts(s, r) {
  let streak = 0;
  if (!r.tied)
    for (let i = s.results.length - 1; i >= 0; i--) {
      const x = s.results[i];
      if (x.tied || x.won !== r.won) break;
      streak += r.won ? 1 : -1;
    }
  return {
    won: !!r.won,
    tied: !!r.tied,
    margin: r.home - r.away,
    streak,
    next: s.finished || s.week >= s.schedule.length ? null : (s.schedule[s.week]?.opponent ?? null),
    finalRun: r.week >= seasonPlan(s).cut,
  };
}
/* The results dialog's report, when it is of the same game (it is kept until the next game). */
const reportOf = (s, r) => {
  const g = s.lastGame;
  return g && !g.forfeit && g.final && g.week === r.week ? g : null;
};

/** The press room a bank makes: what src/press.js runs for a save of its sport. */
export function pressRoom(bank) {
  const find = id => bank.questions.find(x => x.id === id);
  function context(s) {
    const r = s.results.at(-1);
    if (!r) return null;
    return { ...seasonFacts(s, r), ...bank.facts(s, r, reportOf(s, r)) };
  }
  function start(s, max = FINAL_EXTRA) {
    if (s.finished || !s.results.length || s.match || s.results.at(-1).forfeit) return null;
    const c = context(s);
    if (!c) return null;
    const size = Math.min(
        max,
        c.finalRun ? FINAL_EXTRA : c.close || Math.abs(c.streak) >= LONG_RUN ? CLOSE_EXTRA : FIRST_EXTRA,
      ),
      first = bank.opening(c),
      order = x => hashStr(`${s.seed}|press|${s.week}|${x.id}`),
      asked = bank.questions
        .filter(x => x.id !== first && x.id !== FILLER && x.when(c))
        .sort((a, b) => Number(!!b.story) - Number(!!a.story) || order(a) - order(b)),
      picked = [find(first), ...asked, find(FILLER)].filter(Boolean).slice(0, size);
    s.press = {
      week: s.week,
      questions: picked.map(x => ({ id: x.id, params: x.params?.(c) ?? {}, answer: null })),
      done: false,
    };
    return s.press;
  }
  function preview(s) {
    return (s.press?.questions || []).map(x => {
      const d = find(x.id);
      return d
        ? {
            id: x.id,
            answered: x.answer,
            answers: d.answers.map(a => ({ id: a.id, chips: answerChips(x, a) })),
            fractions: d.fractions ?? [],
          }
        : { id: x.id, answers: [], fractions: [] };
    });
  }
  function answer(s, index, answerId) {
    const p = s.press;
    if (!p || p.done) throw Error('Nothing is waiting in the inbox.');
    const x = p.questions[index];
    if (!x || x.answer) throw Error('That choice is not available.');
    const a = find(x.id)?.answers.find(v => v.id === answerId);
    if (!a) throw Error('That choice is not available.');
    addMods(s, a.mods);
    if (a.player) {
      const named = s.players.find(pl => pl.id === x.params.pid);
      if (named) named.morale = cap(named.morale + a.player);
    }
    x.answer = a.id;
    if (p.questions.every(v => v.answer)) finishPress(s);
    return x;
  }
  return { words: bank.words, questions: bank.questions, context, start, preview, answer };
}
const ROOMS = new Map();
/** A sport's bank, handed as the sport registers: its press room, which src/press.js runs for a save of that sport. */
export function addPressBank(sport, bank) {
  const room = pressRoom(bank);
  ROOMS.set(sport, room);
  setSportPress(sport, room);
  return room;
}

/** The press room of a save's sport, or null for basketball (its own is src/press.js). */
export const pressRoomOf = s => (s?.sport && s.sport !== 'basketball' ? (ROOMS.get(s.sport) ?? null) : null);
