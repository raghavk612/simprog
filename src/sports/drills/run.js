// A playable drill's run (football's and soccer's practice drills): a few attempts one after another, each a moment
// to set, a time to play, the ball's flight and its result, and the score they add up to. Pure: a run is a frozen
// value and every function here gives the next one, so node's tests play a whole drill (tests/sportDrills.test.js)
// and the page only draws it (./shell.js, in 3D). No random numbers: a drill is the same every time, and nothing here
// reads or changes the season.
//
// A game (src/sports/<sport>/drills/<name>.js) is:
//   id, reps, need             its name, how many attempts and how many must be made to pass
//   steps                      how many presses an attempt takes (1; a meter read twice takes 2; 0: none, the attempt
//                              is judged when its clock runs out, as a keeper's save is)
//   hold                       true: the two presses are one press held and let go (a shot's power)
//   keyGo                      true: an arrow key aims and presses at once (a side to break to)
//   follow(layout, aim, want, dt)   where the aim has got to on its way to `want` (a keeper's gloves), if it trails
//   rep(i, { assist })         attempt i's set-up (its `clock`: the seconds there are to play)
//   aim0(layout)               where the aim starts
//   clamp(layout, aim)         an aim kept in bounds
//   aimFrom(layout, point)     the aim a point of the drill's surface asks for (a pointer), or null for none
//   moved(layout, aim, dx, dy) the aim one key press on (dx, dy: -1, 0 or 1, as the screen reads them)
//   resolve(layout, steps, aim) the attempt played, `steps` the moments of its presses: { made, kind, flight, ... }
//   expire(layout, steps, aim) the attempt whose clock ran out
//   solve(layout)              a way to make the attempt: { aim, at: [the moments to press] } (the tests, the browser
//                              scenarios)

/** The seconds an attempt stands still before its clock runs, the eye finding the players. */
export const SET_S = 1;
/** The seconds a result is shown before the next attempt. */
export const RESULT_S = 1.5;

/** A drill the coach did not play: the session is run as it was planned (ui/screens/prep.js), neither earned nor
 *  missed, and never a perfect one. */
export const AUTO = Object.freeze({ skipped: true, passed: true, perfect: false, made: 0, total: 0 });

const frozen = o => Object.freeze(o);
const attemptOf = (base, i) => {
  const layout = base.game.rep(i, { assist: base.assist }),
    aim = base.game.aim0(layout);
  return frozen({
    game: base.game,
    assist: base.assist,
    outcomes: base.outcomes,
    i,
    layout,
    phase: 'set',
    since: 0, // seconds in this phase
    play: 0, // seconds since the attempt's clock started
    aim,
    want: aim,
    steps: frozen([]),
    shot: null,
  });
};

/** A new run of `game`. `assist` is Settings' timing assist: slower, with more room. */
export function startRun(game, { assist = false } = {}) {
  return attemptOf({ game, assist: !!assist, outcomes: frozen([]) }, 0);
}

const settled = (run, shot) =>
  frozen({ ...run, phase: 'result', since: 0, shot, outcomes: frozen([...run.outcomes, shot]) });
const next = run =>
  run.i + 1 < run.game.reps ? attemptOf(run, run.i + 1) : frozen({ ...run, phase: 'done', since: 0 });

/** The run `dt` seconds on. */
export function tick(run, dt) {
  if (run.phase === 'done' || !(dt > 0)) return run;
  const since = run.since + dt,
    { game, layout } = run;
  if (run.phase === 'set')
    return frozen(since >= SET_S ? { ...run, phase: 'aim', since: 0 } : { ...run, since });
  if (run.phase === 'aim') {
    const play = run.play + dt,
      aim = game.follow ? game.follow(layout, run.aim, run.want, dt) : run.aim;
    return play >= layout.clock
      ? settled({ ...run, play: layout.clock, aim }, game.expire(layout, run.steps, aim))
      : frozen({ ...run, since, play, aim });
  }
  if (run.phase === 'flight')
    return since >= run.shot.flight ? settled(run, run.shot) : frozen({ ...run, since, play: run.play + dt });
  return since >= RESULT_S ? next(run) : frozen({ ...run, since });
}

const aiming = run => run.phase === 'set' || run.phase === 'aim';
function aimed(run, aim) {
  if (!aim) return run;
  const kept = run.game.clamp(run.layout, aim);
  return frozen(run.game.follow ? { ...run, want: kept } : { ...run, aim: kept, want: kept });
}
/** The run aimed where `point` of the drill's surface asks (a pointer); unchanged while nothing can be aimed. */
export const aimAt = (run, point) => (aiming(run) ? aimed(run, run.game.aimFrom(run.layout, point)) : run);
const NOWHERE = Object.freeze({ x: 0, y: 0, z: 0 });
/** Whether a pointer aims this run's drill. One it does not (a kick, timed and nothing else) has no reason to wait
 *  for the pointer to lift: its press counts as it comes down, as a key's and a button's do. */
export const pointerAims = run => run.game.aimFrom(run.layout, NOWHERE) !== null;
/** The run aimed at `aim`, one of the game's own (its aim0's shape), kept in bounds. */
export const setAim = (run, aim) => (aiming(run) ? aimed(run, aim) : run);
/** The run's aim one key press on. */
export const nudge = (run, dx, dy) =>
  aiming(run) ? aimed(run, run.game.moved(run.layout, run.want, dx, dy)) : run;

/** A press (a throw, a kick, a meter read). Only while the clock runs: before it and once the ball is away, nothing
 *  happens. The attempt's last press plays it. */
export function press(run) {
  const need = run.game.steps ?? 1;
  if (run.phase !== 'aim' || run.steps.length >= need) return run;
  const steps = frozen([...run.steps, run.play]);
  if (steps.length < need) return frozen({ ...run, steps });
  const shot = run.game.resolve(run.layout, steps, run.aim);
  return shot.flight > 0
    ? frozen({ ...run, steps, phase: 'flight', since: 0, shot })
    : settled({ ...run, steps }, shot);
}

/** The score so far: { made, total, need, passed, perfect }. */
export function scoreOf(run) {
  const made = run.outcomes.filter(o => o.made).length,
    { reps: total, need } = run.game;
  return { made, total, need, passed: made >= need, perfect: made === total };
}
/** A finished run's result, as basketball's drills hand theirs to Prep: { passed, perfect, made, total }. */
export function resultOf(run) {
  const { made, total, passed, perfect } = scoreOf(run);
  return { passed, perfect, made, total };
}

/** A whole run played by `player(run)`, who is asked each step what to do: { aim?, press? }. For the tests: the
 *  finished run. `step` is the seconds between two looks. */
export function playThrough(game, player, { assist = false, step = 1 / 60 } = {}) {
  let run = startRun(game, { assist });
  for (let n = 0; run.phase !== 'done' && n < 60 * 600; n++) {
    const move = player(run) ?? {};
    if (move.aim) run = setAim(run, move.aim);
    if (move.press) run = press(run);
    run = tick(run, step);
  }
  return run;
}
/** A player who makes every attempt the way the game's own `solve` says. */
export function solver(game) {
  let rep = -1,
    plan = null;
  return run => {
    if (run.i !== rep) [rep, plan] = [run.i, game.solve(run.layout)];
    if (run.phase !== 'aim') return { aim: plan.aim };
    const due = plan.at[run.steps.length];
    return { aim: plan.aim, press: due !== undefined && run.play >= due };
  };
}
