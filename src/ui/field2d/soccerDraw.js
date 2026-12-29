// Paints the soccer renderer's scene (soccer.js soccerScene) on a canvas 2D context: the pitch, the two elevens, the
// play and the shots of the match. Every colour is one of the frame's palette colours (palette.js, from the theme's
// tokens) and every size comes from the pitch's scale, so the same code draws a 390 px phone and a wide laptop.
// Colour is never the only cue: each team's players have a shape of their own (env.teams[side].shape, 'round' or
// 'diamond'; home round and away diamond-shaped when it is not given), a goal's ring is filled and a shot's is open, a
// card is a card's shape, and every result is a word.
import { SOCCER_PITCH as P, clamp } from './geometry.js';
import { soccerLabel } from './soccerLabels.js';

const SLANT = 0.2126; // the game's one slant (theme.css --slant: tan 12°), for the result plate
const LIFT = 0.5; // how far a unit of height lifts the ball up the screen
const ARC_STEPS = 18;
const STRIPES = 12; // mown bands along the pitch
const POP_S = 0.16; // a plate's arrival
const LETTERED_R = 8; // a dot this big holds its shirt number; a phone's dots go bare
const DOT_SCALE_MAX = 1.4;
const PLATE_ROOM = 0.13; // a plate's type, as a share of the pitch's height
const TEXT_MIN_PX = 11;
/* A shot's ring: its area is the chance (the radius goes with the square root of xG), over a floor so a half-chance
   can still be seen. In pitch units; an earlier shot of the match is drawn at `past` of that. */
const RING = { floor: 0.7, perRootXg: 3.6, past: 0.62, minPx: 4 };
const GOAL_SCALE = 1.7; // a goal's word, against any other result's: the largest thing written on the pitch
const GOAL_MIN_PX = 16; // and on a phone's pitch too
const NET_M = 2; // a goal's depth, in metres, as far as the canvas's margin has room for
/* A net with a ball in it (scene.net): its back bows out `bow` px for each px of dent, as far as the canvas has room,
   and its cords are drawn in towards the ball by `pinch` of the way at a dent of `full` metres; the dent spreads
   `spread` metres round the ball. A ball in the net is drawn no larger than `ball` of the net's depth, and is that
   small once it is `deep` metres in, so a phone's shallow net still holds it. */
const NET = { bow: 1.5, pinch: 0.7, full: 0.3, spread: 1.1, ball: 0.42, deep: 0.6, step: 2 };
const TONE_COLOR = { score: 'score', whistle: 'flag', dead: 'kick', 'card-yellow': 'flag' };
const CARD_RED = ['card-red', 'card-second'];
const M = P.metres;

const withAlpha = (c, alpha, draw) => {
  const before = c.globalAlpha;
  c.globalAlpha = before * alpha;
  draw();
  c.globalAlpha = before;
};
function roundedPath(c, x, y, w, h, r) {
  const q = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + q, y);
  c.arcTo(x + w, y, x + w, y + h, q);
  c.arcTo(x + w, y + h, x, y + h, q);
  c.arcTo(x, y + h, x, y, q);
  c.arcTo(x, y, x + w, y, q);
  c.closePath();
}
const line = (c, x0, y0, x1, y1) => {
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
};
const font = (k, weight, px, family = k.display) => `${weight} ${Math.round(px * 10) / 10}px ${family}`;
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/* Words are placed by their own baseline, never by the canvas's 'middle': browsers differ on where that is. Chrome and
   Firefox put the baseline a third of the type's size under the point given, WebKit (Safari) 0.4 of it, so a word sat
   low on its plate there and the letters on the grass off the middle. `drop` is a word's own nudge, in type sizes. */
const MIDDLE_EM = 1 / 3;
function write(c, text, x, y, size, drop = 0) {
  c.textBaseline = 'alphabetic';
  c.fillText(text, x, y + size * (MIDDLE_EM + drop));
}
const typeSize = (k, px) => Math.min(Math.max(TEXT_MIN_PX, px) * k.textScale, k.pitch.h * PLATE_ROOM);

/** The radius of a shot's ring in pitch units, from its expected goals. */
export const ringRadius = xg => RING.floor + RING.perRootXg * Math.sqrt(clamp(xg, 0, 1));

/** Paints one frame. `scene` is soccerScene(frame); `layout` is soccerLayout(frame.width, frame.height). */
export function paintSoccer(c, frame, scene, layout) {
  const u = layout.scale.len(1),
    textScale = frame.scale > 0 ? frame.scale : 1,
    k = {
      c,
      s: layout.scale,
      u,
      pitch: layout.pitch,
      pad: layout.pad,
      m: layout.pitch.w / M.length, // pixels per metre
      colors: frame.colors,
      display: frame.display,
      body: frame.body,
      env: frame.env,
      label: soccerLabel(frame.env),
      highContrast: !!frame.highContrast,
      textScale,
      thin: clamp(u * 0.16, 1, 1.75),
      dot: clamp(u * 1.25, 4.2, 11) * clamp(textScale, 1, DOT_SCALE_MAX),
    };
  c.lineCap = 'butt';
  c.lineJoin = 'round';
  paintPitch(k, scene.net);
  paintPast(k, scene.past);
  if (scene.idle) return;
  const popped = frame.reduced ? 1 : clamp(frame.sinceResolved / POP_S, 0, 1);
  withAlpha(c, frame.fade, () => {
    paintDots(
      k,
      scene.dots.filter(d => !d.named),
    );
    paintTrail(k, scene.trail);
    paintShot(k, scene.shot);
    paintDots(
      k,
      scene.dots.filter(d => d.named),
    );
    paintBall(k, scene.ball);
    // the words keep clear of the players the event names and of each other
    const taken = scene.dots.filter(d => d.named).map(d => dotBox(k, d));
    for (const tag of scene.tags) taken.push(paintNameTag(k, tag, taken));
    if (scene.shot) taken.push(paintXg(k, scene.shot, taken));
    paintResult(k, scene.result, popped, taken);
    paintBanner(k, scene.banner, popped);
  });
}

// ---- The pitch ----

function paintPitch(k, net) {
  const { c, s, pitch: r, colors, m } = k,
    across = v => (v / M.width) * P.width, // metres across the pitch, in units
    lines = k.highContrast ? 1 : 0.82;
  c.fillStyle = colors.turf;
  c.fillRect(r.x, r.y, r.w, r.h);
  // the mowing: every other band a shade lighter
  c.fillStyle = colors.line;
  withAlpha(c, 0.055, () => {
    const band = P.length / STRIPES;
    for (let i = 0; i < STRIPES; i += 2) c.fillRect(s.x(i * band), r.y, s.len(band), r.h);
  });
  paintLetters(k);
  c.strokeStyle = colors.line;
  c.fillStyle = colors.line;
  c.lineWidth = k.thin;
  withAlpha(c, lines, () => {
    c.strokeRect(r.x, r.y, r.w, r.h);
    line(c, s.x(50), r.y, s.x(50), r.y + r.h);
    c.beginPath();
    c.arc(s.x(50), s.y(50), P.circle * m, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(s.x(50), s.y(50), Math.max(1.5, m * 0.35), 0, Math.PI * 2);
    c.fill();
    for (const [goalLine, way] of [
      [0, 1],
      [P.length, -1],
    ]) {
      const gx = s.x(goalLine),
        box = (deep, wide) =>
          c.strokeRect(
            Math.min(gx, gx + way * deep * m),
            s.y(50 - across(wide) / 2),
            deep * m,
            s.lenY(across(wide)),
          ),
        spot = gx + way * P.spot * m,
        reach = Math.acos((M.box - P.spot) / P.circle);
      box(M.box, M.boxWidth);
      box(M.six, M.sixWidth);
      c.beginPath();
      c.arc(
        spot,
        s.y(50),
        P.circle * m,
        way > 0 ? -reach : Math.PI - reach,
        way > 0 ? reach : Math.PI + reach,
      );
      c.stroke();
      c.beginPath();
      c.arc(spot, s.y(50), Math.max(1.5, m * 0.3), 0, Math.PI * 2);
      c.fill();
      // the corner arcs: a metre's quarter circle in each corner
      for (const [cy, turn] of [
        [r.y, way > 0 ? 0 : Math.PI / 2],
        [r.y + r.h, way > 0 ? -Math.PI / 2 : Math.PI],
      ]) {
        c.beginPath();
        c.arc(gx, cy, Math.max(3, m), turn, turn + Math.PI / 2);
        c.stroke();
      }
    }
  });
  paintGoals(k, across, net);
}

// Each team's letters in the half it defends, large and faint under the markings: which way a team attacks is read
// at a glance, as the end zones say it on the football field.
function paintLetters(k) {
  const { c, s, pitch: r, colors, env } = k;
  for (const [side, x] of [
    ['home', 25],
    ['away', 75],
  ]) {
    const name = env.up(env.teams[side].short),
      size = r.h * 0.3;
    c.font = font(k, 800, size);
    const fit = Math.min(1, (r.w * 0.3) / Math.max(1, c.measureText(name).width));
    c.font = font(k, 800, size * fit);
    c.textAlign = 'center';
    c.fillStyle = colors[side];
    withAlpha(c, k.highContrast ? 0.5 : 0.3, () => write(c, name, s.x(x), s.y(50), size * fit, 0.04));
  }
}

// A goal's depth on the canvas, in px.
const netDepth = k => Math.max(3, Math.min(k.pad - 1, NET_M * k.m));
// How much of a dent a point of the net `y` px across the canvas takes: all of it at the ball, none far from it.
function dentShare(k, net, y) {
  const far = (y - k.s.y(net.y)) / (NET.spread * (k.pitch.h / M.width));
  return Math.exp(-far * far);
}
// The goals, seen from above: the posts on the goal line and the net behind it, in the canvas's margin. `net` is the
// net a ball is in (soccerNet.js): its back bows out where the ball pushes it and its cords are drawn in towards it.
function paintGoals(k, across, net) {
  const { c, s, colors } = k,
    depth = netDepth(k),
    top = s.y(50 - across(P.goal) / 2),
    bottom = s.y(50 + across(P.goal) / 2);
  for (const [goalLine, way] of [
    [0, -1],
    [P.length, 1],
  ]) {
    const gx = s.x(goalLine),
      back = gx + way * depth,
      dent = net && net.way === way ? net : null,
      room = Math.max(0, k.pad - depth - 0.5),
      bowPx = dent ? clamp(dent.dent * (depth / NET_M) * NET.bow, -room, room) : 0,
      pinch = dent ? clamp(dent.dent / NET.full, -0.5, 1) * NET.pinch : 0,
      // the back of the net at `y`, and where a cord that leaves the line at `y` meets it
      backAt = y => back + (dent ? way * bowPx * dentShare(k, dent, y) : 0),
      cordEnd = y => (dent ? y + (s.y(dent.y) - y) * pinch * dentShare(k, dent, y) : y),
      backLine = () => {
        c.beginPath();
        c.moveTo(back, top);
        if (dent) for (let y = top + NET.step; y < bottom; y += NET.step) c.lineTo(backAt(y), y);
        c.lineTo(back, bottom);
      };
    c.fillStyle = colors.chip;
    withAlpha(c, 0.7, () => {
      backLine();
      c.lineTo(gx, bottom);
      c.lineTo(gx, top);
      c.closePath();
      c.fill();
    });
    c.strokeStyle = colors.line;
    c.lineWidth = 1;
    withAlpha(c, 0.45, () => {
      for (let y = top + 3; y < bottom; y += 4) line(c, gx, y, backAt(cordEnd(y)), cordEnd(y));
      backLine();
      c.stroke();
    });
    c.lineWidth = clamp(k.thin * 2.2, 2, 4);
    c.lineCap = 'round';
    line(c, gx, top, gx, bottom);
    c.lineCap = 'butt';
  }
}

// ---- The shots ----

function ringPath(k, shot, share = 1) {
  const { c, s } = k,
    radius = Math.max(RING.minPx, s.len(ringRadius(shot.xg)) * share);
  c.beginPath();
  c.arc(s.x(shot.x), s.y(shot.y), radius, 0, Math.PI * 2);
  return radius;
}
// The earlier shots of the match: open rings in the team's colour, a goal's filled gold.
function paintPast(k, past) {
  const { c, colors } = k;
  for (const shot of past) {
    ringPath(k, shot, RING.past);
    if (shot.goal) {
      c.fillStyle = colors.score;
      withAlpha(c, 0.55, () => c.fill());
    }
    c.strokeStyle = shot.goal ? colors.score : colors[shot.side];
    c.lineWidth = k.thin;
    withAlpha(c, shot.goal ? 0.9 : 0.55, () => c.stroke());
  }
}
// The shot being drawn: its ring from the moment it is struck, gold and filled once it is a goal.
function paintShot(k, shot) {
  if (!shot) return;
  const { c, colors } = k,
    color = shot.goal ? colors.score : colors[shot.side];
  ringPath(k, shot);
  c.fillStyle = color;
  withAlpha(c, shot.goal ? 0.5 : 0.2, () => c.fill());
  c.strokeStyle = colors['ball-edge'];
  c.lineWidth = k.thin + 3;
  withAlpha(c, 0.35, () => c.stroke());
  c.strokeStyle = color;
  c.lineWidth = k.thin + 1;
  c.stroke();
}
// The chance's expected goals, on a small chip beside the ring (over it, or under it at the top of the pitch).
function paintXg(k, shot, avoid) {
  const { c, s, pitch: r, colors, env } = k,
    text = env.up(k.label('xg', { xg: Math.round(shot.xg * 100) / 100 })),
    size = typeSize(k, k.u * 1.3),
    h = size * 1.5,
    radius = Math.max(RING.minPx, s.len(ringRadius(shot.xg)));
  c.font = font(k, 700, size, k.body);
  const w = c.measureText(text).width + size,
    cx = s.x(shot.x),
    cy = s.y(shot.y),
    x = clamp(cx - w / 2, r.x + 2, r.x + r.w - w - 2),
    over = { x, y: cy - radius - 4 - h, w, h },
    under = { x, y: cy + radius + 4, w, h },
    fits = box => box.y >= r.y + 2 && box.y + box.h <= r.y + r.h - 2 && !avoid.some(a => overlaps(a, box)),
    lift = { ...over, y: over.y - h - 3 },
    drop = { ...under, y: under.y + h + 3 },
    box = [over, under, lift, drop].find(fits) ?? (over.y >= r.y + 2 ? over : under);
  c.fillStyle = colors.chip;
  withAlpha(c, 0.9, () => {
    roundedPath(c, box.x, box.y, box.w, box.h, 2);
    c.fill();
  });
  c.fillStyle = colors['chip-ink'];
  c.textAlign = 'center';
  write(c, text, box.x + box.w / 2, box.y + box.h / 2, size, 0.06);
  return box;
}

// ---- The players and the ball ----

// A team's dot shape: its own (the live page gives the coach's team 'round', as its charts draw it), else home round and
// away diamond-shaped.
export const shapeOf = (env, team) => env?.teams?.[team]?.shape ?? (team === 'home' ? 'round' : 'diamond');
function dotPath(c, shape, x, y, r) {
  c.beginPath();
  if (shape === 'round') {
    c.arc(x, y, r, 0, Math.PI * 2);
    return;
  }
  const d = r * 1.22;
  c.moveTo(x, y - d);
  c.lineTo(x + d, y);
  c.lineTo(x, y + d);
  c.lineTo(x - d, y);
  c.closePath();
}
// The square a named player's dot takes up, for the words to keep clear of.
function dotBox(k, d) {
  const { x, y } = k.s.px(d),
    r = k.dot * 1.3;
  return { x: x - r, y: y - r, w: 2 * r, h: 2 * r };
}
// Each team's players in its shape (shapeOf). A player the event names is larger, and the one the play belongs to
// has a ring round him.
function paintDots(k, dots) {
  const { c, s, colors, env } = k;
  for (const d of [...dots].sort((a, b) => Number(a.key) - Number(b.key))) {
    const { x, y } = s.px(d),
      r = k.dot * (d.named ? 1.08 : 0.8),
      shape = shapeOf(env, d.team);
    withAlpha(c, d.alpha * (d.named ? 1 : 0.9), () => {
      if (d.key) {
        dotPath(c, shape, x, y, r + 3.5);
        c.strokeStyle = colors.ball;
        c.lineWidth = 2;
        c.stroke();
      }
      dotPath(c, shape, x, y, r);
      c.fillStyle = colors[d.team];
      c.fill();
      c.strokeStyle = colors['ball-edge'];
      c.lineWidth = clamp(k.u * 0.16, 1, 1.75);
      withAlpha(c, 0.85, () => c.stroke());
      const number = r >= LETTERED_R ? env.playerOf(d.id)?.number : null;
      if (number == null) return;
      c.font = font(k, 700, r * 1.02);
      c.textAlign = 'center';
      c.fillStyle = colors[`${d.team}-ink`];
      write(c, String(number), x, y, r * 1.02, 0.06);
    });
  }
}

// A point on a stretch of path, `t` of the way along, lifted off the grass when the ball is in the air.
function onStretch(k, seg, t) {
  const lift = seg.mode === 'air' ? 4 * seg.peak * t * (1 - t) * LIFT : 0;
  return {
    x: k.s.x(seg.from.x + (seg.to.x - seg.from.x) * t),
    y: k.s.y(seg.from.y + (seg.to.y - seg.from.y) * t) - k.s.len(lift),
  };
}
// The stretch the ball has covered: on the ground in the side's colour, in the air a dashed arc.
function paintTrail(k, trail) {
  const { c, colors, u } = k,
    ground = clamp(u * 0.42, 2, 4);
  c.lineCap = 'round';
  for (const seg of trail) {
    const air = seg.mode === 'air',
      steps = air ? Math.max(2, Math.ceil(ARC_STEPS * seg.u)) : 1,
      points = Array.from({ length: steps + 1 }, (_, i) => onStretch(k, seg, (seg.u * i) / steps)),
      width = air ? ground * 0.6 : ground,
      stroke = () => {
        c.beginPath();
        points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
        c.stroke();
      };
    c.strokeStyle = colors['ball-edge'];
    c.lineWidth = width + 2;
    withAlpha(c, 0.4, stroke);
    c.strokeStyle = air ? colors.ball : colors[seg.side];
    c.lineWidth = width;
    c.setLineDash(air ? [ground * 1.6, ground * 1.4] : []);
    stroke();
    c.setLineDash([]);
  }
  c.lineCap = 'butt';
}

// Where a ball is on the canvas and how large: on the pitch as it is; behind a goal line, in the net as the canvas
// draws it (its depth is the margin's, not the pitch's scale), smaller the deeper it is and never past the net's back.
function ballSpot(k, ball) {
  const { s, u } = k,
    r = clamp(u * 0.85, 3.2, 6.5),
    beyond = ball.x > P.length ? ball.x - P.length : Math.min(0, ball.x);
  if (!beyond) return { ...s.px(ball), r };
  const depth = netDepth(k),
    deepM = (Math.abs(beyond) * M.length) / P.length,
    inNet = Math.min(r, Math.max(2, depth * NET.ball)),
    small = r + (inNet - r) * clamp(deepM / NET.deep, 0, 1),
    inPx = Math.min((deepM / NET_M) * depth, Math.max(0, depth - small * 0.6));
  // the ball is drawn larger than it is: by a side net it is kept inside the goal as drawn
  const post = ((P.goal / M.width) * P.width) / 2,
    room = Math.max(0, s.lenY(post) - small * 0.8),
    middle = s.y(P.width / 2);
  return {
    x: s.x(ball.x - beyond) + Math.sign(beyond) * inPx,
    y: clamp(s.y(ball.y), middle - room, middle + room),
    r: small,
  };
}
// The ball: on the grass, or lifted off its shadow by its height (larger as it rises).
function paintBall(k, ball) {
  if (!ball) return;
  const { c, s, colors, u } = k,
    ground = ballSpot(k, ball),
    lift = s.len(ball.h * LIFT),
    r = ground.r * (1 + ball.h / 30);
  if (lift > 0.5) {
    c.fillStyle = colors['ball-edge'];
    withAlpha(c, 0.35, () => {
      c.beginPath();
      c.ellipse(ground.x, ground.y, r * 0.95, r * 0.6, 0, 0, Math.PI * 2);
      c.fill();
    });
  }
  c.beginPath();
  c.arc(ground.x, ground.y - lift, r, 0, Math.PI * 2);
  c.fillStyle = colors.ball;
  c.fill();
  c.strokeStyle = colors['ball-edge'];
  c.lineWidth = clamp(u * 0.2, 1.25, 2);
  c.stroke();
}

// ---- The words ----

// A named player's name on a small plate under his dot (over it at the foot of the pitch, or when a name written
// before it is already there, so two names at one spot do not cover each other). Returns the plate's box.
function paintNameTag(k, tag, avoid) {
  const { c, s, pitch: r, colors, env } = k,
    { x, y } = s.px(tag),
    name = env.up(tag.name),
    size = typeSize(k, 11),
    h = size * 1.5,
    reach = k.dot * 1.3 + 5;
  c.font = font(k, 700, size);
  const w = c.measureText(name).width + size,
    left = clamp(x - w / 2, r.x + 2, r.x + r.w - w - 2),
    box = top => ({ x: left, y: top, w, h }),
    fits = b => b.y >= r.y + 2 && b.y + b.h <= r.y + r.h - 2 && !avoid.some(a => overlaps(a, b)),
    under = box(y + reach),
    over = box(y - reach - h),
    at = [under, over, box(under.y + h + 2), box(over.y - h - 2)].find(fits) ?? under;
  c.fillStyle = colors.chip;
  withAlpha(c, 0.9, () => {
    roundedPath(c, at.x, at.y, w, h, 2);
    c.fill();
  });
  c.fillStyle = colors[tag.team];
  c.fillRect(at.x, at.y + h - 2, w, 2);
  c.fillStyle = colors['chip-ink'];
  c.textAlign = 'center';
  write(c, name, at.x + w / 2, at.y + h / 2, size, 0.04);
  return at;
}

const toneColor = (k, tone, side) =>
  k.colors[CARD_RED.includes(tone) ? 'turnover' : (TONE_COLOR[tone] ?? side ?? 'ink')];

// A slanted plate with a stripe in `color` at its left, `text` on it, its top-left at (x, y). Returns its size.
function plate(k, text, size, color, place, alpha) {
  const { c, colors } = k,
    h = size * 1.75,
    lean = h * SLANT,
    stripe = clamp(size * 0.35, 4, 6);
  c.font = font(k, 800, size);
  const w = c.measureText(text).width + size * 1.4 + stripe + lean,
    { x, y } = place(w, h),
    shape = (x0, x1) => {
      c.beginPath();
      c.moveTo(x0 + lean, y);
      c.lineTo(x1 + lean, y);
      c.lineTo(x1, y + h);
      c.lineTo(x0, y + h);
      c.closePath();
    };
  withAlpha(c, alpha, () => {
    shape(x, x + w - lean);
    c.fillStyle = colors.chip;
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = 1.5;
    c.stroke();
    shape(x, x + stripe);
    c.fillStyle = color;
    c.fill();
    c.fillStyle = colors['chip-ink'];
    c.textAlign = 'left';
    write(c, text, x + stripe + lean / 2 + size * 0.7, y + h / 2, size, 0.05);
  });
  return { x, y, w, h };
}

// The play's result on a plate over the spot where it was decided, kept inside the pitch and clear of the names
// and the xG chip (`avoid`): it is moved up or down past whatever it would cover.
function paintResult(k, result, arrived, avoid) {
  if (!result) return;
  const { s, pitch: r, env } = k,
    ease = 1 - (1 - arrived) ** 3,
    anchor = s.px(result),
    clear = k.dot * 1.3 + 8;
  plate(
    k,
    env.up(k.label(result.word)),
    typeSize(k, result.tone === 'score' ? Math.max(GOAL_MIN_PX, k.u * 1.9 * GOAL_SCALE) : k.u * 1.9),
    toneColor(k, result.tone, result.side),
    (w, h) => {
      const x = clamp(anchor.x - w / 2, r.x + 4, r.x + r.w - w - 4),
        fits = y => y >= r.y + 2 && y + h <= r.y + r.h - 2 && !avoid.some(a => overlaps(a, { x, y, w, h })),
        tries = [
          anchor.y - clear - h,
          anchor.y + clear,
          anchor.y - clear - 2.4 * h,
          anchor.y + clear + 1.4 * h,
        ],
        y = tries.find(fits) ?? clamp(tries[0], r.y + 2, r.y + r.h - h - 2);
      return { x, y: y + (1 - ease) * 6 };
    },
    ease,
  );
}

// An event with no place on the pitch says its word across the upper middle: a card with the card's own shape, a
// change, a whistle; and the player it is about.
function paintBanner(k, banner, arrived) {
  if (!banner) return;
  const { c, s, pitch: r, env, colors } = k,
    ease = 1 - (1 - arrived) ** 3,
    word = env.up(k.label(banner.word)),
    text = banner.name ? `${word} · ${env.up(banner.name)}` : word,
    size = typeSize(k, k.u * 2.1),
    color = toneColor(k, banner.tone, banner.side),
    card = banner.tone.startsWith('card-'),
    box = plate(
      k,
      text,
      size,
      color,
      (w, h) => ({
        x: clamp(s.x(50) - w / 2 + (card ? h * 0.45 : 0), r.x + 4, r.x + r.w - w - 4),
        y: r.y + r.h * 0.16 + (1 - ease) * 6,
      }),
      ease,
    );
  if (!card) return;
  // the card itself, upright beside the plate
  const w = box.h * 0.62,
    x = box.x - w - 6;
  withAlpha(c, ease, () => {
    roundedPath(c, x, box.y, w, box.h, 2);
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = colors['ball-edge'];
    c.lineWidth = 1.25;
    c.stroke();
  });
}
