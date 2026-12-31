// The motions by name. Scene code and the kinds never name a recorded clip: they name a motion ('cycle.run',
// 'kick.instep', 'fall.back.ground'), and here it is resolved: worked out (the procedural motion this core is made
// of) unless ./mocap/adopt.js adopts it, and then only once its clips have loaded. Until then, and wherever the
// data did not come, the procedural motion plays.
import { runCycleAt } from './cycles.js';
import { ADOPTED, loadAdopted } from './mocap/adopt.js';

/** Every motion a scene may name. */
export const MOTION_NAMES = Object.freeze([
  'cycle.jog',
  'cycle.run',
  'cycle.sprint',
  'cycle.backpedal',
  'cycle.shuffle',
  'cycle.carry',
  'cycle.dribble',
  'start.fromStand',
  'stop.toStand',
  'cut.run',
  'kick.instep',
  'kick.stand',
  'throw.qb',
  'catch.chest',
  'jump.vertical',
  'leap.run',
  'fall.back.ground',
  'fall.front.ground',
  'fall.side.ground',
  'fall.slip',
  'stumble.forward',
  'getUp.back',
  'getUp.front',
  'getUp.side',
  'celebrate',
]);
const LOAD_LIMIT_MS = 6000;
const state = { ready: false, loading: null };

/** What plays an adopted motion, once its clips are in; null while the motion is procedural. */
export const adopted = name => (state.ready ? (ADOPTED[name] ?? null) : null);
/**
 * A motion by name: { name, source: 'procedural' | 'mocap', ...what adopts it }. Throws for a name that is not one.
 */
export function motion(name) {
  if (!MOTION_NAMES.includes(name)) throw new Error(`no motion named ${name}`);
  const own = adopted(name);
  return own ? { name, source: 'mocap', ...own } : { name, source: 'procedural' };
}
/**
 * A stride by name ('cycle.run', or 'run'): the motion, and `at(speed)`, the stride's own numbers at a speed (step,
 * contact, lift, knee and arm angles: ./cycles.js).
 */
export function cycle(name) {
  const full = name.startsWith('cycle.') ? name : `cycle.${name}`;
  return { ...motion(full), at: runCycleAt };
}
/**
 * Loads what the adopted motions need. Resolves true when every motion will play as it is meant to (at once when
 * none is adopted), false when the clips did not come in time: it never rejects, and the procedural motions play.
 */
export function loadMotion() {
  if (!loadAdopted || !Object.keys(ADOPTED).length) return Promise.resolve(true);
  state.loading ??= Promise.race([
    Promise.resolve()
      .then(loadAdopted)
      .then(
        () => (state.ready = true),
        () => false,
      ),
    new Promise(resolve => setTimeout(() => resolve(false), LOAD_LIMIT_MS)),
  ]);
  return state.loading;
}
