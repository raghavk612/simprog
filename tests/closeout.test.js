// The close-out drill (src/drillscenes.js closeout3d) and its pure parts (src/drillcloseout.js): the rules (press time ->
// verdict -> what the shooter does -> score) pinned to the drill as it was, the spots it is played from, the shooter's jump
// shot timed to the drill's release, and a camera behind the shooter with the backboard straight on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import * as P from '../src/shotphysics.js';
import * as TM from '../src/drilltiming.js';
import * as D from '../src/drillshot.js';
import * as C from '../src/drillcloseout.js';

/* ---- The rules ---- */
// Everything the player is judged and scored on, for a grid of press times, rounds and the timing assist: the verdict of
// a press and the release it moves, what the shot does (blocked, short, or in), the shot itself from each spot, and the
// score and the end of the drill over three rounds of presses. The digest was taken from the drill's inline code before
// it moved to src/drillcloseout.js (b3586a4, transcribed verbatim), so the same presses give the same verdicts and scores.
// (It hashes drillcloseout.js's functions; that drillscenes.js closeout3d calls them is checked by playing the drill:
// scripts/drill-sheet.mjs --mode colive.)
function rulesDigest(api) {
  const out = [];
  for (const assist of [false, true])
    for (let r = 0; r < 4; r++) {
      const rd = TM.closeoutRound(r, assist);
      out.push(JSON.stringify(rd));
      for (let i = 0; i <= 1000; i++) out.push(JSON.stringify(api.pressVerdict(i * 0.005, rd)));
    }
  for (const v of [null, 'hit', 'early', 'late']) for (let r = 0; r < 4; r++) out.push(api.launchKind(v, r));
  for (const sp of P.THREE_SPOTS.slice(0, 5))
    for (const kind of ['miss', 'made']) {
      const s = api.shotResult(kind, sp);
      out.push([
        sp.id,
        kind,
        s.made,
        s.reason,
        s.miss,
        s.flight,
        s.path.length,
        s.events.map(e => e.type + e.t.toFixed(5)).join(),
      ]);
    }
  const offs = [null, -0.6, -0.25, -0.1, 0, 0.12, 0.3];
  for (const assist of [false, true])
    for (const a of offs)
      for (const b of offs)
        for (const c of offs) {
          let made = 0;
          const seq = [];
          for (const [r, o] of [a, b, c].entries()) {
            const rd = TM.closeoutRound(r, assist),
              p = o === null ? null : api.pressVerdict(rd.ideal + o, rd),
              e = api.endRound(p ? p.verdict : null, r, made);
            made = e.made;
            seq.push(e);
            if (e.done) break;
          }
          out.push(JSON.stringify(seq));
        }
  return createHash('sha256').update(JSON.stringify(out)).digest('hex');
}
const PINNED = '90dc041cf85ec8c5d5488040986aebbf8fdb3cebcf9e2945cac592b266b4b894';

test('the rules are unchanged: press -> verdict -> release time -> shot -> score hash the same as the drill before', () => {
  assert.equal(rulesDigest(C), PINNED);
});

test('the spot feeds nothing the player is scored on: verdicts, release times and scores take no spot', () => {
  // pressVerdict, launchKind and endRound have no spot argument; the shot's path is the only thing a spot changes
  assert.equal(C.pressVerdict.length, 2);
  assert.equal(C.launchKind.length, 2);
  for (const sp of C.SPOTS.map(id => P.THREE_SPOTS.find(s => s.id === id)))
    for (const kind of ['miss', 'made']) assert.equal(C.shotResult(kind, sp).made, kind === 'made', sp.id);
});

test('the spots: top and the two slots only (no wings, where the board is seen at 62 degrees), the same random draws', () => {
  assert.deepEqual([...C.SPOTS].sort(), ['slotL', 'slotR', 'top']);
  const shuffle = (a, r) => {
    a = [...a];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  for (let seed = 1; seed < 60; seed++) {
    let x = seed,
      calls = 0;
    const rnd = () => (calls++, (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296);
    const ids = C.closeoutSpots(a => shuffle(a, rnd), 3);
    assert.deepEqual([...ids].sort(), ['slotL', 'slotR', 'top'], `seed ${seed}: each spot once`);
    // the drill drew its spots by shuffling all five: as many draws as before, so nothing after it moves
    assert.equal(calls, 4, `seed ${seed}: four random draws`);
  }
});

/* ---- The shooter: the shooting drill's jump shot (drillshot.js shotFrame), timed to this drill's release ---- */
const rounds = [0, 1, 2].flatMap(r => [false, true].map(a => TM.closeoutRound(r, a)));

test('the release is at the drill release st.TR: the shot is let go RISE before it and the ball leaves the hand at TR', () => {
  for (const rd of rounds)
    for (const TR of [rd.release, rd.release + 0.9]) {
      const at = rt => C.shooterAt(rt, { catchT: rd.catchT, TR });
      assert.equal(at(TR - D.RISE).u, 0, 'let go RISE before the release');
      assert.ok(Math.abs(at(TR).u - D.RISE) < 1e-9, 'the release (u = RISE) at TR');
      assert.equal(D.shotFrame(at(TR - 1e-4).u, { c0: 1 }).held, true, 'held just before TR');
      assert.equal(D.shotFrame(at(TR).u, { c0: 1 }).held, false, 'gone at TR');
    }
});

// the shooter as drillscenes.js draws him, at 120 frames a second: the dip eased (drillcloseout.js easeCrouch), the depth
// he let go at kept for the rise, the frame held at the release until the ball has gone; `press` (seconds into the
// round) moves the release the way the drill does
function drawn(rd, press = null) {
  let TR = rd.release,
    crouch = null,
    c0 = 1,
    atLetGo = null,
    pressed = false;
  const out = [];
  for (let i = 0; ; i++) {
    const rt = rd.catchT + i / 120;
    if (press !== null && !pressed && rt >= press) {
      pressed = true;
      TR = C.pressVerdict(Math.max(press, 0.1), rd).TR;
    }
    if (rt >= TR) break;
    const s = C.shooterAt(rt, { catchT: rd.catchT, TR });
    if (s.u < 0) {
      crouch = crouch === null ? s.crouch : C.easeCrouch(crouch, s.crouch, 1 / 120);
      c0 = crouch;
    } else atLetGo ??= c0;
    out.push({ rt, f: D.shotFrame(s.u < 0 ? -1 : Math.min(s.u, D.RISE - 1e-4), { crouch, c0 }) });
  }
  return { out, atLetGo };
}

test('as drawn, the ball is in his hands from the catch to the release and moves smoothly, the dip eased, an early close-out or not', () => {
  for (const rd of rounds)
    for (const press of [null, rd.ideal - rd.half - 0.05, rd.ideal - 0.6, 0.3]) {
      const { out, atLetGo } = drawn(rd, press);
      let last = null;
      for (const { rt, f } of out) {
        assert.ok(f.held && f.R.on, `${rt.toFixed(3)}: held in the shooting hand`);
        if (last) {
          const jump = Math.hypot(...f.ball.map((v, i) => v - last[i]));
          assert.ok(
            jump < 0.35,
            `press ${press}, ${rt.toFixed(3)}: the ball jumps ${jump.toFixed(3)} ft in a frame`,
          );
        }
        last = f.ball;
      }
      // deep enough that the ball is in the shooting pocket when the rise starts from it (shotFrame: from 0.8 of the dip)
      assert.ok(atLetGo > 0.85, `press ${press}: ${atLetGo?.toFixed(2)} into the dip at the let-go`);
    }
});

test('the catch and the jab: before the catch the hands show a target; between the catch and the dip he bobs', () => {
  const rd = TM.closeoutRound(0),
    at = rt => C.shooterAt(rt, { catchT: rd.catchT, TR: rd.release });
  assert.equal(at(0.2).phase, 'pass');
  assert.ok(at(0.2).pass > 0 && at(0.2).pass < 1);
  assert.equal(at(rd.catchT + 0.3).phase, 'hold');
  assert.equal(at(rd.catchT + 0.3).bob, 1);
  assert.equal(at(rd.release - D.RISE + 0.01).bob, 0, 'no bob in the shot');
  // the bob fades out through the dip rather than stopping
  for (let rt = rd.catchT; rt < rd.release; rt += 1 / 120) {
    const a = at(rt).bob,
      b = at(rt + 1 / 120).bob;
    assert.ok(Math.abs(a - b) < 0.2, `${rt.toFixed(3)}: bob fades (${a} -> ${b})`);
  }
});

/* ---- The camera: behind the shooter, the backboard straight on ---- */
const SPOT = id => P.THREE_SPOTS.find(s => s.id === id);
const deg = r => (r * 180) / Math.PI;
const angleH = (a, b) => {
  let d = Math.atan2(a[0], a[1]) - Math.atan2(b[0], b[1]);
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(deg(d));
};
// the bound on each spot: top is straight behind him and straight at the board; the slots (32 degrees round) split it, the
// camera turned about 18 degrees round from the board's centre line toward his
const LINE_MAX = { top: 2, slotL: 15, slotR: 15 },
  BOARD_MAX = { top: 2, slotL: 20, slotR: 20 };
// the stage's camera (drills3d.js createStage fit(): a stage narrower than minAspect widens the lens)
function stageCamera(c, aspect) {
  const m = C.CAMERA.minAspect,
    fov =
      aspect < m ? (2 * Math.atan((Math.tan((c.fov * Math.PI) / 360) * m) / aspect) * 180) / Math.PI : c.fov;
  const cam = new THREE.PerspectiveCamera(fov, aspect, 0.5, 400);
  cam.position.set(...c.pos);
  cam.lookAt(...c.look);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return p => new THREE.Vector3(...p).project(cam);
}
// every moment of a round: the pose (the drill's opening view) and the view following a shot's flight
function views(id) {
  const sp = SPOT(id),
    c = C.closeoutCamera(sp),
    out = [['set', c]];
  for (const kind of ['made', 'miss'])
    for (const q of C.shotResult(kind, sp).path.filter((_, i) => i % 10 === 0))
      out.push([`${kind} ${q.t.toFixed(2)}`, C.closeoutView(c, [q.x, q.y, q.z], 1)]);
  return out;
}

for (const id of C.SPOTS)
  test(`camera at ${id}: looks down his line to the rim within ${LINE_MAX[id]} degrees and at the board within ${BOARD_MAX[id]} degrees of square, at every moment`, () => {
    const p = P.placeShooter({ spot: SPOT(id) }),
      line = [-p.x, -p.z];
    for (const [when, v] of views(id)) {
      const fwd = [v.look[0] - v.pos[0], v.look[2] - v.pos[2]];
      const a = angleH(fwd, line);
      assert.ok(a <= LINE_MAX[id], `${when}: ${a.toFixed(1)} degrees off his line`);
      // the board's normal (+z) against the way the camera looks, and against the way to the camera from the board
      const b = angleH(fwd, [0, -1]),
        bc = angleH([v.pos[0], v.pos[2] - P.BOARD_Z], [0, 1]);
      assert.ok(
        b <= BOARD_MAX[id] && bc <= BOARD_MAX[id],
        `${when}: the board ${b.toFixed(1)} / ${bc.toFixed(1)} off square`,
      );
      // behind him: farther from the rim than he is, on his side of the court
      assert.ok(Math.hypot(v.pos[0], v.pos[2]) > p.dist + 10, `${when}: behind him`);
      assert.ok(Math.abs(v.pos[0]) <= 44 && v.pos[2] < 56, `${when}: inside the gym`);
    }
  });

test('the camera shows the shooter, the ring, the defender, the ball at the release, the rim and the board, desktop and phone', () => {
  for (const id of C.SPOTS)
    for (const aspect of [16 / 9, 4 / 5]) {
      const sp = SPOT(id),
        c = C.closeoutCamera(sp),
        pr = stageCamera(c, aspect),
        p = P.placeShooter({ spot: sp }),
        f = [-p.x / p.dist, -p.z / p.dist],
        lat = [-f[1], f[0]],
        tag = `${id} ${aspect.toFixed(2)}`;
      const pts = {
        feet: [p.x, 0, p.z],
        release: [p.x + f[0], 6 + D.JUMP + D.BALL.release[1] + 0.4, p.z + f[1]],
        rim: [0, P.RIM_H, 0],
        net: [0, P.RIM_H - 1.4, 0],
        boardTop: [0, P.BOARD.y1, P.BOARD_Z],
        boardSide: [P.BOARD.halfW * Math.sign(p.x || 1), P.BOARD.y0, P.BOARD_Z],
        // the green band (2.6 ft round him), all the way round
        ...Object.fromEntries(
          [0, 1, 2, 3].map(i => {
            const a = (i * Math.PI) / 2;
            return [`band${i}`, [p.x + Math.cos(a) * 3, 0, p.z + Math.sin(a) * 3]];
          }),
        ),
        // the defender where he starts (10 ft toward the rim, 2.6 ft to the side) and his head there
        defender: [p.x + f[0] * 10 + lat[0] * 2.6, 0, p.z + f[1] * 10 + lat[1] * 2.6],
        defenderHead: [p.x + f[0] * 10 + lat[0] * 2.6, 6.3, p.z + f[1] * 10 + lat[1] * 2.6],
      };
      for (const [n, q] of Object.entries(pts)) {
        const s = pr(q);
        assert.ok(
          Math.abs(s.x) < 0.95 && Math.abs(s.y) < 0.95,
          `${tag}: ${n} in the picture (${s.x.toFixed(2)}, ${s.y.toFixed(2)})`,
        );
      }
    }
});

test('the ball stays in the picture all the way to the rim, made or short', () => {
  for (const id of C.SPOTS)
    for (const aspect of [16 / 9, 4 / 5]) {
      const sp = SPOT(id),
        c = C.closeoutCamera(sp);
      for (const kind of ['made', 'miss']) {
        const r = C.shotResult(kind, sp),
          end = r.events.find(e => e.type === 'rim' || e.type === 'net' || e.type === 'board')?.t ?? 1;
        for (const q of r.path.filter(q => q.t <= end + 0.05)) {
          const v = C.closeoutView(c, [q.x, q.y, q.z], 1),
            s = stageCamera(v, aspect)([q.x, q.y, q.z]);
          assert.ok(
            Math.abs(s.x) < 0.97 && Math.abs(s.y) < 0.97,
            `${id} ${aspect.toFixed(2)} ${kind} at ${q.t.toFixed(2)} s: (${s.x.toFixed(2)}, ${s.y.toFixed(2)})`,
          );
        }
      }
    }
});

/* ---- The result banner (src/style.css .d3-banner) never sits on the board or the rim ---- */
// Where the banner goes on the close-out's stage: its own rule (`.d3-co .d3-banner`) if it has one, else the shared one.
import fs from 'node:fs';
function bannerPlace() {
  const css = fs.readFileSync(new URL('../src/style.css', import.meta.url), 'utf8'),
    rule = sel => css.match(new RegExp(`(?:^|\\n)${sel.replace(/\./g, '\\.')}\\s*\\{([^}]*)\\}`))?.[1] ?? '',
    pct = (body, prop) => {
      const m = body.match(new RegExp(`(?:^|[;\\s])${prop}:\\s*([\\d.]+)%`));
      return m ? +m[1] / 100 : null;
    },
    own = rule('.d3-co .d3-banner'),
    base = rule('.d3-banner');
  const bottom = pct(own, 'bottom');
  return bottom !== null && /top:\s*auto/.test(own)
    ? { bottom }
    : { top: pct(own, 'top') ?? pct(base, 'top') };
}
test('the result banner leaves the board, the rim and the net in sight: desktop and phone, their smallest stages, larger text', () => {
  const place = bannerPlace();
  // the stages (drills3d.js createStage, style.css .d3-stage): the 1280x800 page's and the 390x844 phone's, and the
  // smallest each can be (min-height); the banner's height: lines of its font (32 px, 24 px on a phone) at line height
  // 1.1, padding 8 + 8 and a 2 px border. The longest message ("Too early: he saw you coming and blew by.") takes one
  // line on the desktop stage and two on the phone's (scripts/drill-sheet.mjs --mode colive measures them); this allows
  // twice that, and more for larger text (Settings, up to 1.5x on desktop and 1.25x on a phone).
  const stages = [
    { name: 'desktop', w: 885, h: 414, aspect: 16 / 9, font: 32, lines: 2 },
    { name: 'desktop, smallest', w: 391, h: 220, aspect: 16 / 9, font: 32, lines: 2 },
    { name: 'phone', w: 306, h: 383, aspect: 4 / 5, font: 24, lines: 4 },
    { name: 'phone, smallest', w: 224, h: 280, aspect: 4 / 5, font: 24, lines: 4 },
    { name: 'desktop, text x1.5', w: 885, h: 414, aspect: 16 / 9, font: 48, lines: 3 },
    { name: 'phone, text x1.25', w: 306, h: 383, aspect: 4 / 5, font: 30, lines: 5 },
  ];
  for (const st of stages) {
    const bh = (st.lines * st.font * 1.1 + 20) / st.h,
      // the banner's band, as fractions of the stage's height from its top
      band = place.bottom != null ? [1 - place.bottom - bh, 1 - place.bottom] : [place.top, place.top + bh];
    for (const id of C.SPOTS) {
      const sp = SPOT(id),
        c = C.closeoutCamera(sp);
      // the result shows while the ball is still in the air, at the rim or bouncing away: every tilt the view takes
      const tilts = [c, ...C.shotResult('made', sp).path.map(q => C.closeoutView(c, [q.x, q.y, q.z], 1))];
      for (const v of tilts) {
        const pr = stageCamera(v, st.aspect);
        for (const [n, q] of Object.entries({
          'the board': [P.BOARD.halfW, P.BOARD.y0, P.BOARD_Z],
          'the board ': [-P.BOARD.halfW, P.BOARD.y0, P.BOARD_Z],
          'the rim': [0, P.RIM_H, P.RIM_R],
          'the net': [0, P.RIM_H - 1.5, 0],
        })) {
          const y = (1 - pr(q).y) / 2; // from the top
          assert.ok(
            y < band[0] - 0.02 || y > band[1] + 0.02,
            `${st.name} at ${id}: ${n.trim()} at ${(y * 100).toFixed(0)}% under the banner (${(band[0] * 100).toFixed(0)}-${(band[1] * 100).toFixed(0)}%)`,
          );
        }
      }
    }
  }
});
