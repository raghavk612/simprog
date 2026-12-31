// Football's grips, measured on the model's own skin and fitted to it (src/sports/football/motion/grips.js keeps
// what is found). A held ball has to look held: along the forearm with the inside of it on the chest, the back point
// closed in the elbow and the hand over the nose; nothing of it sunk into the man.
//
//   node scripts/sport-grips.mjs                # every grip on the model and on the box figure, against the
//                                               # numbers it is held to (1 if one does not hold)
//   node scripts/sport-grips.mjs --fit tuck     # search the arm, the ball's place on the forearm and its tilt
//                                               # together for the tuck, standing and at a run; prints the entry
//   node scripts/sport-grips.mjs --fit chest    # a ball in both hands (chest, handoff, punt): its place and turn
//                                               # on the chest and where on it the palms sit
//   ... --evals 40000 (how long to search)   --seed 3 (where else to start from)
//
// Then look: npm run sport:sheet -- --scene core.grip.tuck --times 1 --cams front,side,quarter,back,top --across
import { compileScene } from '../src/sports/motion/index.js';
import { figureOf } from '../src/sports/motion/rig.js';
import { hash01 } from '../src/sports/motion/vec.js';
import { CONTACT } from '../src/sports/football/motion/contact.js';
import { GRIPS } from '../src/sports/football/motion/grips.js';
import { FOOTBALL_KINDS } from '../src/sports/football/motion/kinds.js';
import { readArgs } from './motion/lib.mjs';
import { gripProblems, measureGrip, wholeSkin } from './motion/skin.mjs';
import { buildFigures } from './sport-rig-measure.mjs';

const args = readArgs(),
  QUARTER = Math.PI / 2,
  TUCKED = new Set(['tuck', 'cover']),
  // the grips a standing man can be shown in, and the act he stands in for each
  SHOWN = { tuck: 'stand', cover: 'stand', chest: 'set', handoff: 'stand', punt: 'stand' },
  RUN_MOMENTS = [0.9, 0.95, 1.0, 1.05, 1.1, 1.15, 1.2, 1.25],
  cm = metres => (metres * 100).toFixed(1).padStart(5),
  r3 = value => Math.round(value * 1000) / 1000;

const catalogue = grips => ({ kinds: { ...FOOTBALL_KINDS, ...CONTACT }, grips });
/** A man with the ball in a grip: standing in an act, or carrying it at a run. */
function holding(grips, grip, side, run = false) {
  const path = run
    ? [
        { t: 0, at: [0, 0], v: 6.5, gait: 'carry' },
        { t: 2, at: [0, 13], v: 6.5 },
      ]
    : [{ t: 0, at: [0, 0], face: 0 }];
  return compileScene(
    {
      sport: 'football',
      duration: 2,
      actors: [
        {
          id: 'runner',
          team: 'kangs',
          number: 8,
          path,
          acts: [{ t: 0, do: SHOWN[grip] ?? 'stand' }],
          holds: [{ t: 0, grip, side }],
        },
      ],
      touches: [],
    },
    catalogue(grips),
  );
}

const figures = await buildFigures(),
  skins = Object.fromEntries(
    ['football', 'box.football'].map(name => [name, wholeSkin(figures[name], figureOf(name))]),
  );

/** Every grip that can be shown, measured on a figure: [{ grip, side, figure, m, problems }]. */
function table(grips, names = Object.keys(SHOWN)) {
  const out = [];
  for (const grip of names)
    for (const side of ['r', 'l'])
      for (const figure of Object.keys(skins)) {
        const m = measureGrip(skins[figure], holding(grips, grip, side), 1),
          rules = { tucked: TUCKED.has(grip), model: figure === 'football' },
          problems = gripProblems(m, rules);
        // a carried ball is carried at a run: nothing of a driving thigh or a turning trunk gets into it
        if (TUCKED.has(grip) && rules.model) {
          const perf = holding(grips, grip, side, true),
            worst = Math.max(...RUN_MOMENTS.map(t => measureGrip(skins[figure], perf, t).inside));
          m.running = worst;
          if (worst > 0.01)
            problems.push(`at a run something of him is ${cm(worst).trim()} cm inside the ball`);
        }
        out.push({ grip, side, figure, m, problems });
      }
  return out;
}
function print(rows) {
  for (const { grip, side, figure, m, problems } of rows) {
    console.log(
      `${grip.padEnd(8)} ${side} ${figure.padEnd(13)} inside ${cm(m.inside)}  ribs ${cm(m.ribs)}  forearm ${cm(m.forearm)}  hand ${cm(m.hand)}  palm ${cm(m.palm)}  front ${cm(m.front)} cm  nose ${m.noseUp.toFixed(0).padStart(3)}°  axis ${m.axis.toFixed(0).padStart(2)}°  palm faces ${m.palmFace.toFixed(0).padStart(3)}° off  upper arm ${cm(m.upper)}  under ${cm(m.under)}  across ${cm(m.across)} cm${
        m.running === undefined ? '' : `  running ${cm(m.running)} cm`
      }`,
    );
    for (const problem of problems) console.log(`    ${problem}`);
  }
}

/* ---- The fits: what is searched for each kind of grip, and how far a candidate is from holding ---- */

const over = (value, most) => Math.max(0, value - most),
  outside = (value, low, high) => Math.max(0, low - value, value - high),
  measured = (grips, name, side) => measureGrip(skins.football, holding(grips, name, side), 1);

// A tucked ball: the arm, the ball's place on the forearm and its tilt, searched together.
const TUCK = {
  // [name, least, most, first step]
  params: [
    ['swing', -0.1, 0.8, 0.12],
    ['out', 0.02, 0.4, 0.06],
    ['elbow', 1.6, 2.45, 0.1],
    ['twist', -0.6, 0.6, 0.12],
    ['roll', -1.2, 1.2, 0.2],
    ['atX', 0.03, 0.2, 0.02],
    ['atY', -0.3, -0.14, 0.02],
    ['atZ', -0.1, 0.12, 0.02],
    ['tilt', -0.6, 0.3, 0.08],
    ['lean', -0.5, 0.5, 0.08],
  ],
  // the grip as it is, the design's own first fit
  starts: g => [
    [
      g.arm.swing,
      g.arm.out,
      g.arm.elbow,
      g.arm.twist ?? 0,
      g.arm.roll ?? 0,
      ...g.at,
      g.turn[1],
      g.turn[0] - QUARTER,
    ],
    [0.6, 0.05, 1.9, 0, 0, 0.125, -0.17, 0, -0.26, 0],
  ],
  entry: (base, x) => ({
    ...base,
    at: [x[5], x[6], x[7]],
    turn: [QUARTER + x[9], x[8], 0],
    arm: { swing: x[0], out: x[1], elbow: x[2], twist: x[3], roll: x[4] },
  }),
  /** How far a candidate tuck is from what a tuck is: nothing when it holds every number with room to spare. */
  cost(name, x) {
    const grips = { ...GRIPS, [name]: TUCK.entry(GRIPS[name], x) },
      m = measured(grips, name, 'r'),
      run = holding(grips, name, 'r', true),
      running = Math.max(...RUN_MOMENTS.map(t => measureGrip(skins.football, run, t).inside));
    return (
      4e4 * over(m.inside, 0.003) ** 2 +
      4e4 * over(running, 0.005) ** 2 +
      2e4 * outside(m.ribs, 0, 0.01) ** 2 +
      2e4 * outside(m.forearm, -0.003, 0.01) ** 2 +
      4e4 * over(m.hand, 0.004) ** 2 +
      1e4 * over(m.front, 0.015) ** 2 +
      1e4 * over(Math.abs(m.palm), 0.006) ** 2 +
      2e-3 * over(m.palmFace, 30) ** 2 +
      2e-2 * outside(m.noseUp, 36, 43) ** 2 +
      2e-2 * over(m.axis, 12) ** 2 +
      // on his chest, on the arm's own side of it: not up at the shoulder
      2e3 * outside(m.under, 0.13, 0.23) ** 2 +
      2e3 * outside(m.across, 0.07, 0.17) ** 2 +
      // the arm a carrier has: the upper arm down his ribs, the elbow closed, the wrist above the elbow
      4 * outside(x[0], 0, 0.3) ** 2 +
      4 * outside(x[1], 0.04, 0.3) ** 2 +
      4 * outside(x[2], 2.1, 2.4) ** 2 +
      // the back point closed in the elbow: on the arm above it, or nearly
      2e4 * outside(m.upper, -0.004, 0.02) ** 2 +
      0.3 * outside(x[3], -0.45, 0.2) ** 2 +
      0.02 * x[4] ** 2
    );
  },
  print(entry, x) {
    console.log(`    at: [${entry.at.map(r3).join(', ')}],`);
    console.log(`    turn: [QUARTER ${x[9] >= 0 ? '+' : '-'} ${Math.abs(r3(x[9]))}, ${r3(x[8])}, 0],`);
    console.log(
      `    arm: { ${Object.entries(entry.arm)
        .map(([key, value]) => `${key}: ${r3(value)}`)
        .join(', ')} },`,
    );
  },
};
// A ball both hands have at the chest (or the belly): its place and turn on the chest, and where on it the palms
// sit (the one the mirror image of the other).
const HELD_UNDER = { chest: [0.12, 0.2], handoff: [0.33, 0.43], punt: [0.36, 0.46] }; // under the shoulders' line
const HELD = {
  params: [
    ['atY', 0.05, 0.45, 0.03],
    ['atZ', 0.18, 0.45, 0.02],
    ['turnX', -1.2, 0.6, 0.12],
    ['turnY', -0.6, 0.6, 0.1],
    ['palmUp', -0.9, 0.9, 0.15],
    ['palmBack', -1.2, 0.6, 0.15],
  ],
  starts: g => [
    [
      g.at[1],
      g.at[2],
      g.turn[0],
      g.turn[1],
      g.palms.hold[1] / -g.palms.hold[0],
      g.palms.hold[2] / -g.palms.hold[0],
    ],
  ],
  entry: (base, x) => ({
    ...base,
    at: [base.at[0], x[0], x[1]],
    turn: [x[2], x[3], base.turn[2] ?? 0],
    palms: { hold: [-1, x[4], x[5]], other: [1, x[4], x[5]] },
  }),
  cost(name, x) {
    const grips = { ...GRIPS, [name]: HELD.entry(GRIPS[name], x) },
      sides = ['r', 'l'].map(side => measured(grips, name, side)),
      worst = key => Math.max(...sides.map(m => m[key])),
      m = sides[0];
    return (
      4e4 * over(worst('inside'), 0.003) ** 2 +
      4e4 * over(worst('hand'), 0.004) ** 2 +
      2e-2 * over(worst('palmFace'), 25) ** 2 +
      // at the chest: on it, or a finger's breadth off; further down it is carried clear of him
      2e4 * outside(m.ribs, ...(name === 'chest' ? [0, 0.03] : [0.005, 0.08])) ** 2 +
      2e3 * outside(m.under, ...HELD_UNDER[name]) ** 2
    );
  },
  print(entry) {
    console.log(`    at: [${entry.at.map(r3).join(', ')}],`);
    console.log(`    turn: [${entry.turn.map(r3).join(', ')}],`);
    console.log(
      `    palms: { hold: [${entry.palms.hold.map(r3).join(', ')}], other: [${entry.palms.other.map(r3).join(', ')}] },`,
    );
  },
};

/** Searches a grip: from where it is and a dozen other places, a step at a time in whatever helps, steps halving. */
function fit(name) {
  const kind = TUCKED.has(name) ? TUCK : HELD,
    { params } = kind,
    evals = Number(args.evals) || 20000,
    seed = Number(args.seed) || 1,
    starts = [
      ...kind.starts(GRIPS[name]),
      ...Array.from({ length: 12 }, (_, k) =>
        params.map(([, low, high], i) => low + (high - low) * hash01(seed + k * 31, i)),
      ),
    ];
  let best = null,
    spent = 0;
  starts.forEach((start, n) => {
    const x = start.map((value, i) => Math.min(params[i][2], Math.max(params[i][1], value))),
      steps = params.map(p => p[3]);
    let now = kind.cost(name, x);
    for (let round = 0; round < 80 && spent < (evals * (n + 1)) / starts.length; round++) {
      let moved = false;
      for (let i = 0; i < x.length; i++)
        for (const way of [1, -1]) {
          const keep = x[i],
            tried = Math.min(params[i][2], Math.max(params[i][1], keep + way * steps[i]));
          if (tried === keep) continue;
          x[i] = tried;
          const then = kind.cost(name, x);
          spent++;
          if (then < now - 1e-9) {
            now = then;
            moved = true;
            break;
          }
          x[i] = keep;
        }
      if (!moved) {
        if (Math.max(...steps) < 0.004) break;
        for (let i = 0; i < steps.length; i++) steps[i] /= 2;
      }
    }
    console.log(`  from ${start.map(v => v.toFixed(2)).join(' ')}: ${now.toFixed(5)}`);
    if (!best || now < best.cost) best = { cost: now, x: [...x] };
  });
  const entry = kind.entry(GRIPS[name], best.x);
  console.log(`\n${name}: what was left ${best.cost.toFixed(5)} after ${spent} tries\n`);
  kind.print(entry, best.x);
  console.log('');
  print(table({ ...GRIPS, [name]: entry }, [name]));
}

if (args.fit) {
  const name = String(args.fit);
  if (!GRIPS[name] || !(TUCKED.has(name) || HELD_UNDER[name])) {
    console.error(`sport-grips: --fit takes one of ${[...TUCKED, ...Object.keys(HELD_UNDER)].join(', ')}`);
    process.exit(2);
  }
  fit(name);
  process.exit(0);
}
const rows = table(GRIPS);
print(rows);
const wrong = rows.filter(row => row.problems.length).length;
console.log(wrong ? `${wrong} of ${rows.length} do not hold` : `${rows.length} grips hold`);
process.exit(wrong ? 1 : 0);
