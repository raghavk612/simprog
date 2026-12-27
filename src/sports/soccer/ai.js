// The team without a coach: the shape and width that suit its squad, and what it changes as the score and the
// clock ask (tactics.js AI_PLAN).
import { TACTICS, AI_PLAN, DEFAULT_TACTICS } from './tactics.js';
import { buildLineup, ratingTable, bySlot } from './players.js';
import { sectorsOf } from './sectors.js';
import { RULES } from './rules.js';
import { minuteOf } from './stats.js';

const WIDTH_GAP = 3; // rating points between the wings and the middle before the team plays to one of them

/** The plan a squad is set up with: the formation its best eleven rates highest in, and the width of its attack.
    Returns { tactics, slots }: the plan and that eleven. `table` is `ratingTable(players)` when the caller has it. */
export function aiPlan(players, table = ratingTable(players)) {
  let formation = DEFAULT_TACTICS.formation,
    slots = null,
    best = -1;
  for (const key of Object.keys(TACTICS.formation)) {
    const shape = TACTICS.formation[key].slots,
      eleven = buildLineup(players, key, table),
      total = eleven.reduce((sum, i, s) => sum + (i === null ? 0 : table[i][shape[s].role]), 0);
    if (total > best + 1e-9) [formation, slots, best] = [key, eleven, total];
  }
  const tactics = { ...DEFAULT_TACTICS, formation },
    { att } = sectorsOf(players, slots, tactics, bySlot(table, formation)),
    wings = (att[0] + att[2]) / 2 - att[1];
  return {
    tactics: { ...tactics, width: wings > WIDTH_GAP ? 'wide' : wings < -WIDTH_GAP ? 'narrow' : 'balanced' },
    slots,
  };
}

const same = (a, b) => a.length === b.length && a.every((key, i) => key === b[i]);

/**
 * Lets each AI side react to the match: when what the plan asks for now differs from what the team is doing, the
 * team changes (one side per call) and { side, stem } is returned for the event; otherwise null.
 */
export function aiChange(m) {
  const minute = minuteOf(m.clock),
    regulation = m.clock.period <= RULES.periods;
  for (const side of ['home', 'away']) {
    if (!m.ai[side]) continue;
    const lead = m.score[side] - m.score[side === 'home' ? 'away' : 'home'],
      row = regulation && AI_PLAN.find(r => minute >= r.from && lead >= r.lead[0] && lead <= r.lead[1]),
      want = row || m.plan[side],
      tactics = m.tactics[side];
    if (
      tactics.pressing === want.pressing &&
      tactics.tempo === want.tempo &&
      same(tactics.tweaks, want.tweaks)
    )
      continue;
    Object.assign(tactics, { pressing: want.pressing, tempo: want.tempo, tweaks: [...want.tweaks] });
    return {
      side,
      stem: want.tweaks.includes('pushForward')
        ? 'tactic.attack'
        : want.tweaks.includes('sitDeeper')
          ? 'tactic.defend'
          : 'tactic.settle',
    };
  }
  return null;
}
