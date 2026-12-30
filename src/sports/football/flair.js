// Football's signature moves in the game: the skill tree's flair skills (skills.js, the nodes with `flair`) as the
// engine plays them. A team carries the keys it has learned (`team.flair`, from the season layer: season.js
// kangsTeam); a team without any plays exactly as before, roll for roll, because a move only ever adds to a chance
// that is rolled anyway (or to the yards of a run that has already broken the line) and never asks for a roll of
// its own.
//
//   a run    the back's juke on an outside run, his spin move inside, a hurdle near the goal line: points on the
//            chance the run breaks the line, named in the play's Why as football.why.flair; a stiff arm adds yards
//            to a run that has broken into the open field (a long gain)
//   a pass   a one-handed catch on a deep ball, a toe-tap on a short one or near the goal line, a hesitation move
//            on a screen or play-action, a Hail Mary on a long third or fourth down or as a half runs out: points
//            on the chance it is caught
//
// A move is told (`flair` on the event: its own line before the play's) when it was close: the play was made within
// `FLAIR.show` of failing; a stiff arm whenever it added its yards.
export const FLAIR = {
  show: 0.06,
  run: { juke: 0.02, spin: 0.02, hurdle: 0.03 },
  pass: { onehand: 0.025, toetap: 0.015, toetapGoal: 0.03, hesitation: 0.02, hailmary: 0.04 },
  stiffarm: { yards: 2 },
  /* A Hail Mary: a deep pass on third or fourth down with this far to go, or with this little left of a half. */
  hailmary: { toGo: 8, sec: 30 },
};
const knows = (c, key) => !!c.flair?.includes(key);

/** The move a run is made with: { key, pp }, or null. `goal`: the ball is near the goal line. */
export function runMove(c, goal) {
  if (!c.flair?.length) return null;
  if (goal && knows(c, 'hurdle')) return { key: 'hurdle', pp: FLAIR.run.hurdle };
  const key = c.family === 'runInside' ? 'spin' : 'juke';
  return knows(c, key) ? { key, pp: FLAIR.run[key] } : null;
}
/** The yards a learned stiff arm adds to a run that broke into the open field: 0 without it. */
export const stiffArm = c => (knows(c, 'stiffarm') ? FLAIR.stiffarm.yards : 0);
/** The move a pass is thrown or caught with: { key, pp, by: 'qb' | 'target' }, or null. */
export function passMove(c, goal) {
  if (!c.flair?.length) return null;
  const deep = c.family === 'deepPass',
    late = c.down >= 3 && c.toGo >= FLAIR.hailmary.toGo,
    dying = c.halfSec !== undefined && c.halfSec <= FLAIR.hailmary.sec;
  if (deep && (late || dying) && knows(c, 'hailmary'))
    return { key: 'hailmary', pp: FLAIR.pass.hailmary, by: 'qb' };
  if (goal && knows(c, 'toetap')) return { key: 'toetap', pp: FLAIR.pass.toetapGoal, by: 'target' };
  if (deep && knows(c, 'onehand')) return { key: 'onehand', pp: FLAIR.pass.onehand, by: 'target' };
  if ((c.family === 'screen' || c.family === 'playAction') && knows(c, 'hesitation'))
    return { key: 'hesitation', pp: FLAIR.pass.hesitation, by: 'target' };
  if (c.family === 'shortPass' && knows(c, 'toetap'))
    return { key: 'toetap', pp: FLAIR.pass.toetap, by: 'target' };
  return null;
}
/** An event's `flair`: the move's own line, with the name of the player who made it. */
export const flairLine = (key, player) => ({
  key: `football.pbp.flair.${key}`,
  params: { name: player.name },
});
