// The week's Prep picks as data: what each one changes, why one can't be picked, and the two one-click plans
// ("Suggested plan", "Repeat last week"). Pure functions of the save; src/ui/screens/prep.js shows them.
import * as E from './engine.js';

// Everything a week can hold, in the order Prep lists it: the original sessions, clinic and film, then 1v1 on key 8.
export const PREP = [...Object.keys(E.plans).filter(k => k !== 'duel'), 'fundraise', 'film', 'duel'];

export const planCap = s => Math.max(0, Math.min(3, s?.actions ?? 0));

// Prep's one purple button, the same way forward Home shows: 'run' (Run the week) while planning the week is the next
// step, 'game' (Go to the game) when tip-off is, and otherwise 'step': that next step (the press room, a break, the
// lineup...) is purple and Run the week waits as a secondary button.
export function prepPrimary(s) {
  const n = E.nextStep(s);
  if (n.view === 'practice' && planCap(s) > 0) return 'run';
  return n.id === 'tipoff' ? 'game' : 'step';
}
// Whether Prep also shows a secondary Go to the game: not when its purple button is that, or is the next step and that
// step is on Game day (a live game), since one button there already goes to the game.
export function prepOffersGame(s) {
  const way = prepPrimary(s);
  return way === 'run' || (way === 'step' && E.nextStep(s).view !== 'game');
}

const r2 = n => Math.round(n * 100) / 100;
const r1 = n => Math.round(n * 10) / 10; // skill, as the engine keeps it on a player (train rounds to a tenth)
// What a pick changes for the whole team, as chips ({ k, v }) for chipHtml, with the hired assistant's and the
// Training facility's bonuses included (the same rules as E.train). Zero changes are left out.
export function planEffects(s, key) {
  const p = E.plans[key];
  if (key === 'fundraise')
    return [
      { k: 'tokens', v: E.CLINIC.tokens },
      { k: 'fans', v: E.CLINIC.fans },
      { k: 'energy', v: E.CLINIC.energy },
    ];
  if (key === 'film') return E.filmCost(s) ? [{ k: 'tokens', v: -E.filmCost(s) }] : [];
  if (!p) return [];
  const culture = s.assistant === 'culture' && key === 'bond' ? 3 : 0;
  return [
    {
      k: 'skill',
      v: p.skill
        ? r1(
            (p.skill + (s.assistant === 'development' ? 1 : 0)) *
              (E.hasUpgrade(s, 'facility') ? E.UPG.facility : 1) *
              E.seasonScale(s),
          )
        : 0,
    },
    { k: 'energy', v: p.energy + (s.assistant === 'recovery' && key === 'recovery' ? 8 : 0) },
    { k: 'morale', v: p.morale + culture },
    { k: 'chem', v: p.chem + culture },
    { k: 'gpa', v: r2(E.planGpa(s, key)) },
  ].filter(c => c.v);
}

// Why a pick can't go in this week's plan, as a locale key (and its number), or null when it can.
export function prepBlock(s, key) {
  if (key === 'fundraise' && s.conversation) return { key: 'office.checkDone' };
  if (key === 'film' && s.scouted) return { key: 'prep.filmDone' };
  if (key === 'film' && s.tokens < E.filmCost(s))
    return { key: 'office.needTokens', n: E.filmCost(s) - s.tokens };
  return null;
}

// The plan with picks added to its empty slots, in the order given. A pick the coach already made stays where it is,
// and a pick that is unknown, already in the plan or blocked is skipped. Returns a new array.
export function fillPlan(s, plan, picks) {
  const out = [...plan];
  for (const k of picks) {
    if (out.length >= planCap(s)) break;
    if (canPick(s, out, k)) out.push(k);
  }
  return out;
}

// A pick can join a plan when it is known, not already in it and not blocked.
const canPick = (s, placed, key) => PREP.includes(key) && !placed.includes(key) && !prepBlock(s, key);

// The week as three day slots (a key or null each). The first 3 - cap days are already done this week, so only the
// last cap days can hold a card. Every function returns a new array.
const WEEK_DAYS = 3;
const openDays = (slots, cap) =>
  slots.map((k, i) => (k === null && i >= WEEK_DAYS - cap ? i : -1)).filter(i => i >= 0);

// Puts a card in day `at` (0-based) when that day is open, else in the first open day. Null when no day is open; a
// card already placed comes back as an unchanged copy.
export function placeCard(slots, key, cap, at = null) {
  if (slots.includes(key)) return [...slots];
  const open = openDays(slots, cap);
  if (!open.length) return null;
  const day = open.includes(at) ? at : open[0];
  return slots.map((k, i) => (i === day ? key : k));
}

// Empties the day that holds the card; the other days stay where they are.
export const takeCard = (slots, key) => slots.map(k => (k === key ? null : k));

// Fills the open days in order with picks fillPlan would accept. Cards already placed never move.
export function fillSlots(s, slots, picks) {
  const out = [...slots],
    open = openDays(out, planCap(s));
  for (const k of picks) {
    if (!open.length) break;
    if (canPick(s, out, k)) out[open.shift()] = k;
  }
  return out;
}

// After a run used some days: the cards still to play, in order, go into the last `cap` days.
export function reseat(slots, cap) {
  const cards = slots.filter(Boolean).slice(0, cap);
  return Array.from({ length: WEEK_DAYS }, (_, i) => cards[i - (WEEK_DAYS - cap)] ?? null);
}

// The filled keys in day order: what Run the week plays.
export const slotsPlan = slots => slots.filter(Boolean);

// What ran last week, in the order it ran, read from the decision trail (so it survives a reload).
// The trail numbers weeks from 1 at the time of writing, so last week's entries carry the current week index.
const FROM_LOG = { talkFundraise: 'fundraise', scout: 'film' };
export function lastWeekPlan(s) {
  const out = [];
  for (const e of [...(s.log || [])].reverse()) {
    if (e.week !== s.week) continue;
    const k = e.k === 'train' ? e.p?.plan : FROM_LOG[e.k];
    if (k && PREP.includes(k) && !out.includes(k)) out.push(k);
  }
  return out;
}

// Picks ranked by what the rotation needs: recovery for the hurt or tired, study hall for slipping grades, film when it
// hasn't been watched, a team dinner for low chemistry or morale, then skill work. fillPlan takes as many as fit.
export function suggestedPlan(s) {
  const rot = s.players.filter(p => p.starter || p.minutes > 0),
    team = rot.length ? rot : s.players,
    out = [];
  const short = E.shortRoster(s),
    grades = E.gradeWatch(s).level;
  // too few can play, or soon will: what brings players back comes first (grades before legs when both are short)
  if (short?.gpa || ['forfeit', 'danger'].includes(grades)) out.push('study');
  if (team.some(p => p.injury > 0 || p.energy < 40) || E.mean(team, 'energy') < 65 || short)
    out.push('recovery');
  if (team.some(p => p.gpa < 2.3) && !out.includes('study')) out.push('study');
  if (!prepBlock(s, 'film')) out.push('film');
  if (s.chemistry < 55 || E.mean(team, 'morale') < 60) out.push('bond');
  for (const k of ['shooting', 'defense', 'recovery', 'study', 'bond']) if (!out.includes(k)) out.push(k);
  return out;
}

// Prep's one hero plate, and the small plates beside it. `planned` is how many sessions are in the week's days.
//   kind      'run' (Run the week), 'step' (the week's next step, which is somewhere else) or 'game' (Go to the game)
//   disabled  Run the week with nothing to run yet: the line under it says what to do
//   more      what else is offered, small: 'step' (the next step, while Run the week leads in its place), 'game'
// Run the week leads whenever it can run; otherwise the hero is the actual next step.
export function prepHero(s, planned) {
  const way = prepPrimary(s),
    canRun = planCap(s) > 0 && planned > 0 && !s.match && !s.finished,
    game = prepOffersGame(s) ? ['game'] : [];
  if (canRun) return { kind: 'run', disabled: false, more: [...(way === 'step' ? ['step'] : []), ...game] };
  if (way === 'run') return { kind: 'run', disabled: true, more: game };
  return { kind: way, disabled: false, more: way === 'game' ? [] : game };
}
