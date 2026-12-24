// Paints the football renderer's scene (football.js footballScene) on a canvas 2D context: the field, the situation's
// two lines, the play and the drive chart. Every colour is one of the frame's palette colours (palette.js, from the
// theme's tokens) and every size comes from the field's scale, so the same code draws a 390 px phone and a wide laptop.
// Colour is never the only cue: the acting side's players are round and the other side's diamond-shaped, a kick's bar
// is hollow and dashed, a loss of yards is faded with an outline, a turnover's ends in a cross, a score's in a
// diamond, a penalty's is solid and starts with a flag.
import { FOOTBALL_FIELD as F, clamp } from './geometry.js';

const SLANT = 0.2126; // the game's one slant (theme.css --slant: tan 12°), for the result plate
const LIFT = 0.5; // how far a yard of height lifts the ball up the screen, in yards of field
const NUMBER_ROWS = [9, F.width - 9]; // the yard numbers sit 9 yards in from each sideline
// The yard numbers: never smaller than NUMBER_PX.min (a phone), and strong enough to read on the turf (about 6:1 in
// both themes); high contrast draws them solid, as it does all its text.
const NUMBER_PX = { min: 12, max: 30 };
const NUMBER_ALPHA = { normal: 0.7, highContrast: 1 };
// The text-size setting (frame.scale: the game's --ts times the language's --ls) scales every word drawn, each within
// its room: a yard number within six yards, a name's or a result's type within a share of the field's height, an end
// zone's name within the end zone. The dots grow with it up to DOT_SCALE_MAX, so their numbers do too.
const NUMBER_ROOM_YD = 6;
const PLATE_ROOM = 0.12; // a plate's type, as a share of the field's height
const END_ZONE_NAME = { share: 0.62, room: 0.8 }; // its type, as a share of the end zone's depth
const DOT_SCALE_MAX = 1.4;
const HASH_ROWS = [F.hash, F.width - F.hash];
const POP_S = 0.16; // the result plate's arrival
const MIN_ROWS = 5; // the chart always has room for this many plays, so a new drive's first bar is not huge
const MAX_ROW_PX = 16;
// No row is thinner than this, so every bar keeps room for its mark (a bar is its row less a pixel's gap). A drive
// with more plays than that leaves room for shows its latest, and a note in the top row counts the ones before.
const MIN_ROW_PX = 6;
const MARK_MIN_PX = 5; // a bar this tall has room for its flag, cross or diamond
const NOTE_PX = { min: 8, max: 10 }; // the note's type, within its row and the chart's top margin
const ARC_STEPS = 20;
const LETTERED_R = 8; // a dot this big holds its jersey number (from about a 756 px canvas); a phone's dots go bare
const TONE_COLOR = { kick: 'kick', turnover: 'turnover', score: 'score' };

const mid = F.width / 2;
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

/** Paints one frame. `scene` is footballScene(frame); `layout` is footballLayout(frame.width, frame.height). */
export function paintFootball(c, frame, scene, layout) {
  const u = layout.scale.len(1),
    textScale = frame.scale > 0 ? frame.scale : 1,
    k = {
      c,
      s: layout.scale,
      u,
      field: layout.field,
      colors: frame.colors,
      display: frame.display,
      body: frame.body,
      env: frame.env,
      highContrast: !!frame.highContrast,
      thin: clamp(u * 0.14, 1, 1.5),
      radius: clamp(u * 0.6, 3, 6),
      textScale,
      dot: clamp(u * 1.3, 5, 11) * clamp(textScale, 1, DOT_SCALE_MAX),
    };
  c.lineCap = 'butt';
  c.lineJoin = 'round';
  paintField(k);
  paintLines(k, scene.lines);
  paintChart(k, scene, layout.chart, !frame.atRest);
  if (scene.idle) return;
  withAlpha(c, frame.fade, () => {
    paintTrail(k, scene.trail);
    const tag = paintActors(k, scene.actors);
    paintBall(
      k,
      scene.ball,
      scene.trail.at(-1),
      scene.actors.some(a => a.ball),
    );
    paintResult(k, scene.result, frame.reduced ? 1 : clamp(frame.sinceResolved / POP_S, 0, 1), tag);
  });
}

// ---- The field ----

function paintField(k) {
  const { c, s, field: r, colors } = k;
  c.save();
  roundedPath(c, r.x, r.y, r.w, r.h, k.radius);
  c.clip();
  c.fillStyle = colors.turf;
  c.fillRect(r.x, r.y, r.w, r.h);
  // the mowing: every other ten yards a shade lighter
  c.fillStyle = colors.line;
  withAlpha(c, 0.05, () => {
    for (let x = 0; x < F.length; x += 20) c.fillRect(s.x(x), r.y, s.len(10), r.h);
  });
  paintEndZone(k, 'home', -F.endZone, -1);
  paintEndZone(k, 'away', F.length, 1);
  paintYardLines(k);
  paintNumbers(k);
  paintPosts(k);
  c.restore();
  c.strokeStyle = colors.line;
  c.lineWidth = k.thin;
  withAlpha(c, 0.6, () => {
    roundedPath(c, r.x, r.y, r.w, r.h, k.radius);
    c.stroke();
  });
}

// An end zone in its team's colour, the short name written up it (reading towards the field's middle).
function paintEndZone(k, side, x, turn) {
  const { c, s, field: r, colors, env } = k,
    w = s.len(F.endZone),
    name = env.up(env.teams[side].short),
    size = Math.min(w * END_ZONE_NAME.share * k.textScale, w * END_ZONE_NAME.room);
  c.fillStyle = colors[side];
  withAlpha(c, 0.92, () => c.fillRect(s.x(x), r.y, w, r.h));
  c.save();
  c.translate(s.x(x) + w / 2, r.y + r.h / 2);
  c.rotate((turn * Math.PI) / 2);
  c.font = font(k, 800, size);
  const fit = Math.min(1, (r.h * 0.82) / Math.max(1, c.measureText(name).width));
  c.font = font(k, 800, size * fit);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = colors[`${side}-ink`];
  c.fillText(name, 0, size * fit * 0.04);
  c.restore();
}

function paintYardLines(k) {
  const { c, s, field: r, colors, u } = k;
  c.strokeStyle = colors.line;
  for (let x = 0; x <= F.length; x += 5) {
    const goal = x === 0 || x === F.length;
    c.lineWidth = goal ? k.thin * 2 : k.thin;
    withAlpha(c, goal ? 0.9 : x % 10 === 0 ? 0.5 : 0.28, () => line(c, s.x(x), r.y, s.x(x), r.y + r.h));
  }
  if (u < 4.5) return; // a phone has no room for a tick every yard
  const tick = s.lenY(0.7),
    rows = [...HASH_ROWS.map(y => s.y(y) - tick / 2), r.y + s.lenY(0.5), r.y + r.h - s.lenY(0.5) - tick];
  c.lineWidth = k.thin;
  withAlpha(c, 0.4, () => {
    for (let x = 1; x < F.length; x++) if (x % 5) for (const y of rows) line(c, s.x(x), y, s.x(x), y + tick);
  });
}

function paintNumbers(k) {
  const { c, s, colors, u } = k;
  const size = clamp(u * 3.6, NUMBER_PX.min, NUMBER_PX.max) * k.textScale;
  c.font = font(k, 700, Math.min(Math.max(size, NUMBER_PX.min), u * NUMBER_ROOM_YD));
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = colors.line;
  withAlpha(c, k.highContrast ? NUMBER_ALPHA.highContrast : NUMBER_ALPHA.normal, () => {
    for (let x = 10; x < F.length; x += 10)
      for (const y of NUMBER_ROWS) c.fillText(String(Math.min(x, F.length - x)), s.x(x), s.y(y));
  });
}

// The goal posts, seen from above: the crossbar on each end line.
function paintPosts(k) {
  const { c, s, colors, u } = k,
    inset = clamp(u * 0.35, 1.5, 3);
  c.strokeStyle = colors.first;
  c.lineWidth = clamp(u * 0.4, 2, 4);
  c.lineCap = 'round';
  for (const [x, way] of [
    [-F.endZone, 1],
    [F.length + F.endZone, -1],
  ])
    line(c, s.x(x) + way * inset, s.y(mid - F.posts / 2), s.x(x) + way * inset, s.y(mid + F.posts / 2));
  c.lineCap = 'butt';
}

// The line of scrimmage and the line to gain, each with a marker on both sidelines.
function paintLines(k, lines) {
  if (!lines) return;
  const { c, s, field: r, colors, u } = k,
    width = clamp(u * 0.32, 2, 3.2),
    mark = clamp(u * 0.9, 4, 8);
  const draw = (x, color) => {
    const px = s.x(x);
    c.strokeStyle = colors['ball-edge'];
    c.lineWidth = width + 2;
    withAlpha(c, 0.35, () => line(c, px, r.y, px, r.y + r.h));
    c.strokeStyle = c.fillStyle = color;
    c.lineWidth = width;
    line(c, px, r.y, px, r.y + r.h);
    for (const [y, way] of [
      [r.y, 1],
      [r.y + r.h, -1],
    ]) {
      c.beginPath();
      c.moveTo(px - mark, y);
      c.lineTo(px + mark, y);
      c.lineTo(px, y + way * mark * 1.2);
      c.closePath();
      c.fill();
    }
  };
  if (lines.gain !== null) {
    // the yards still to make, tinted: it also shows which way the offence is going
    c.fillStyle = colors.first;
    withAlpha(c, 0.1, () =>
      c.fillRect(
        Math.min(s.x(lines.scrimmage), s.x(lines.gain)),
        r.y,
        Math.abs(s.len(lines.gain - lines.scrimmage)),
        r.h,
      ),
    );
    draw(lines.gain, colors.first);
  }
  draw(lines.scrimmage, colors.los);
}

// ---- The play ----

// A point on a stretch of path, `t` of the way along, lifted off the grass when the ball is in the air.
function onStretch(k, seg, t) {
  const lift = seg.mode === 'air' ? 4 * seg.peak * t * (1 - t) * LIFT : 0;
  return {
    x: k.s.x(seg.from.x + (seg.to.x - seg.from.x) * t),
    y: k.s.y(seg.from.y + (seg.to.y - seg.from.y) * t) - k.s.len(lift),
  };
}
function paintTrail(k, trail) {
  const { c, colors, u } = k,
    carried = clamp(u * 0.45, 2.5, 4.5);
  c.lineCap = 'round';
  for (const seg of trail) {
    if (seg.mode === 'jump') continue;
    const air = seg.mode === 'air',
      steps = air ? Math.max(2, Math.ceil(ARC_STEPS * seg.u)) : 1,
      points = Array.from({ length: steps + 1 }, (_, i) => onStretch(k, seg, (seg.u * i) / steps)),
      stroke = () => {
        c.beginPath();
        points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
        c.stroke();
      };
    c.strokeStyle = colors['ball-edge'];
    c.lineWidth = (air ? carried * 0.55 : carried) + 2;
    withAlpha(c, 0.4, stroke);
    c.strokeStyle = air ? colors.ball : colors[seg.side];
    c.lineWidth = air ? carried * 0.55 : carried;
    c.setLineDash(air ? [carried * 1.6, carried * 1.4] : []);
    stroke();
    c.setLineDash([]);
  }
  c.lineCap = 'butt';
}

// The players' dots, and the ball holder's name; returns the name's plate ({ x, y, w, h }), or null for none.
function paintActors(k, actors) {
  const { c, s, colors, u, env } = k,
    r = k.dot;
  let tag = null;
  // whoever holds the ball is drawn last, on top
  for (const a of [...actors].sort((p, q) => Number(p.ball) - Number(q.ball))) {
    const { x, y } = s.px(a);
    c.beginPath();
    if (a.own) c.arc(x, y, r, 0, Math.PI * 2);
    else {
      const d = r * 1.2;
      c.moveTo(x, y - d);
      c.lineTo(x + d, y);
      c.lineTo(x, y + d);
      c.lineTo(x - d, y);
      c.closePath();
    }
    c.fillStyle = colors[a.team];
    c.fill();
    c.strokeStyle = colors['ball-edge'];
    c.lineWidth = clamp(u * 0.18, 1, 1.75);
    withAlpha(c, 0.85, () => c.stroke());
    const player = env.playerOf(a.id);
    if (!player) continue;
    if (r >= LETTERED_R && player.number != null) {
      c.font = font(k, 700, r * 1.05);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = colors[`${a.team}-ink`];
      c.fillText(String(player.number), x, y + r * 0.06);
    }
    // the name sits on its own plate, so it is shown whatever the dot's size
    if (a.ball && player.name) tag = paintNameTag(k, env.up(player.name), x, y, r);
  }
  return tag;
}

// Whoever has the ball is named, on a small plate under his dot (over it at the foot of the field).
function paintNameTag(k, name, x, y, r) {
  const { c, field, colors } = k,
    size = Math.min(11 * k.textScale, field.h * PLATE_ROOM),
    h = size * 1.5;
  c.font = font(k, 700, size);
  const w = c.measureText(name).width + size,
    below = y + r + 5 + h <= field.y + field.h - 2,
    left = clamp(x - w / 2, field.x + 2, field.x + field.w - w - 2),
    top = below ? y + r + 5 : y - r - 5 - h;
  c.fillStyle = colors.chip;
  withAlpha(c, 0.88, () => {
    roundedPath(c, left, top, w, h, 2);
    c.fill();
  });
  c.fillStyle = colors['chip-ink'];
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(name, left + w / 2, top + h / 2 + size * 0.06);
  return { x: left, y: top, w, h };
}

const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// The ball: on the grass, or lifted off its shadow by its height. It points the way it is going. In a player's hands
// it is drawn smaller and tucked at his shoulder, so his number stays readable.
function paintBall(k, ball, stretch, held) {
  if (!ball) return;
  const { c, s, colors, u } = k,
    tuck = held ? k.dot * 0.78 : 0,
    spot = s.px(ball),
    ground = { x: spot.x + tuck, y: spot.y - tuck },
    lift = s.len(ball.h * LIFT),
    rx = clamp(u * 1.15, 4.5, 9) * (held ? 0.72 : 1 + ball.h / 28),
    ry = rx * 0.62,
    heading = stretch
      ? Math.atan2(s.y(stretch.to.y) - s.y(stretch.from.y), s.x(stretch.to.x) - s.x(stretch.from.x))
      : 0;
  if (lift > 0.5) {
    c.fillStyle = colors['ball-edge'];
    withAlpha(c, 0.35, () => {
      c.beginPath();
      c.ellipse(ground.x, ground.y, rx * 0.9, ry * 0.7, heading, 0, Math.PI * 2);
      c.fill();
    });
  }
  c.save();
  c.translate(ground.x, ground.y - lift);
  c.rotate(heading);
  c.beginPath();
  c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = colors.ball;
  c.fill();
  c.strokeStyle = colors['ball-edge'];
  c.lineWidth = clamp(u * 0.2, 1.25, 2);
  c.stroke();
  if (rx >= 7) line(c, -rx * 0.4, 0, rx * 0.4, 0);
  c.restore();
}

const toneColor = (k, tone, side) => k.colors[TONE_COLOR[tone] ?? side];

// The play's result on a slanted plate over the spot where it was decided, kept inside the field and clear of the
// ball holder's name (`avoid`): when both would sit under the spot (a tackle by the sideline), the result goes under
// the name.
function paintResult(k, result, arrived, avoid) {
  if (!result) return;
  const { c, s, field: r, colors, env, u } = k,
    text = env.up(env.label(result.key, result.params)),
    size = Math.min(clamp(u * 1.9, 12, 17) * k.textScale, r.h * PLATE_ROOM),
    h = size * 1.75,
    lean = h * SLANT,
    stripe = clamp(size * 0.35, 4, 6),
    ease = 1 - (1 - arrived) ** 3;
  c.font = font(k, 800, size);
  const w = c.measureText(text).width + size * 1.4 + stripe + lean,
    anchor = s.px(result),
    clear = k.dot + 8,
    above = anchor.y - clear - h >= r.y + 2,
    x = clamp(anchor.x - w / 2, r.x + 4, r.x + r.w - w - 4),
    rest = placeClear({ x, y: above ? anchor.y - clear - h : anchor.y + clear, w, h }, avoid, r),
    y = rest + (1 - ease) * (above ? 6 : -6),
    plate = (x0, x1) => {
      c.beginPath();
      c.moveTo(x0 + lean, y);
      c.lineTo(x1 + lean, y);
      c.lineTo(x1, y + h);
      c.lineTo(x0, y + h);
      c.closePath();
    },
    color = result.tone === 'play' ? colors[result.side] : toneColor(k, result.tone, result.side);
  withAlpha(c, ease, () => {
    plate(x, x + w - lean);
    c.fillStyle = colors.chip;
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = 1.5;
    c.stroke();
    plate(x, x + stripe);
    c.fillStyle = color;
    c.fill();
    c.fillStyle = colors['chip-ink'];
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(text, x + stripe + lean / 2 + size * 0.7, y + h / 2 + size * 0.05);
  });
}

// The plate's top: where it was put, or past the name's plate when it would cover it (under it if the field has
// room, else over it).
function placeClear(plate, avoid, field) {
  if (!avoid || !overlaps(plate, avoid)) return plate.y;
  const under = avoid.y + avoid.h + 3;
  return under + plate.h <= field.y + field.h - 2 ? under : avoid.y - 3 - plate.h;
}

// ---- The drive chart ----

function paintChart(k, scene, r, live) {
  const { c, s, colors } = k,
    pad = r.h > 60 ? 5 : 3,
    room = r.h - 2 * pad,
    fit = Math.max(2, Math.floor(room / MIN_ROW_PX)),
    // too many plays for the rows: the latest, under a row that counts the rest
    hidden = scene.bars.length > fit ? scene.bars.length - (fit - 1) : 0,
    bars = scene.bars.slice(hidden),
    rows = Math.max(bars.length + (hidden ? 1 : 0), MIN_ROWS),
    rowH = Math.min(room / rows, MAX_ROW_PX),
    top = r.y + pad + (hidden ? rowH : 0);
  c.save();
  roundedPath(c, r.x, r.y, r.w, r.h, k.radius);
  c.clip();
  c.fillStyle = colors.chart;
  c.fillRect(r.x, r.y, r.w, r.h);
  for (const [side, x] of [
    ['home', -F.endZone],
    ['away', F.length],
  ]) {
    c.fillStyle = colors[side];
    withAlpha(c, 0.22, () => c.fillRect(s.x(x), r.y, s.len(F.endZone), r.h));
  }
  c.strokeStyle = colors.line;
  c.lineWidth = k.thin;
  for (let x = 0; x <= F.length; x += 10)
    withAlpha(c, x % F.length ? 0.14 : 0.4, () => line(c, s.x(x), r.y, s.x(x), r.y + r.h));
  if (live && bars.length) {
    c.fillStyle = colors.ink;
    withAlpha(c, 0.07, () => c.fillRect(r.x, top + (bars.length - 1) * rowH, r.w, rowH));
  }
  if (hidden) paintEarlier(k, hidden, r, r.y + pad + rowH / 2, rowH + pad);
  bars.forEach((bar, i) => paintBar(k, bar, top + i * rowH, rowH));
  c.restore();
}

// How many of the drive's plays are not drawn: a note at the chart's top left, centred on `y`, `room` px tall at most.
function paintEarlier(k, hidden, r, y, room) {
  const { c, colors, env } = k;
  c.font = font(k, 600, clamp(room - 1, NOTE_PX.min, NOTE_PX.max), k.body);
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.fillStyle = colors.ink;
  withAlpha(c, 0.75, () => c.fillText(env.label('field2d.chart.earlier', { n: hidden }), r.x + 4, y));
}

function paintBar(k, bar, top, rowH) {
  const { c, s, colors } = k,
    gap = rowH >= 8 ? 2.5 : 1,
    h = rowH - gap,
    y = top + gap / 2,
    way = bar.side === 'home' ? 1 : -1;
  for (const part of bar.parts) {
    const x0 = s.x(part.from),
      x1 = s.x(part.to),
      left = Math.min(x0, x1),
      w = Math.abs(x1 - x0),
      color = part.tone === 'return' ? colors[part.side] : toneColor(k, part.tone, part.side);
    c.fillStyle = c.strokeStyle = color;
    if (w < 1) {
      // no yards (an incompletion, a stuffed run): a ring on the line of scrimmage
      c.lineWidth = Math.max(1, h * 0.18);
      c.beginPath();
      c.arc(x0, y + h / 2, Math.max(1.5, h / 2 - c.lineWidth / 2), 0, Math.PI * 2);
      c.stroke();
    } else if (part.tone === 'kick') {
      withAlpha(c, 0.28, () => c.fillRect(left, y, w, h));
      c.lineWidth = 1;
      c.setLineDash([4, 3]);
      c.strokeRect(left + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
      c.setLineDash([]);
    } else if (part.tone === 'return') {
      c.fillRect(left, y + h * 0.25, w, h * 0.5);
    } else {
      // yards lost on a play (a sack, a run stopped behind the line): faded and outlined. A penalty is solid, whichever
      // way it went: its flag says what it is
      const lost = !bar.penalty && part.tone === 'play' && (part.to - part.from) * way < 0;
      withAlpha(c, lost ? 0.5 : 1, () => c.fillRect(left, y, Math.max(w, 2), h));
      if (lost) {
        c.lineWidth = 1;
        c.strokeRect(left + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(0, h - 1));
      }
    }
  }
  if (h >= MARK_MIN_PX) paintBarMarks(k, bar, y, h);
}

// What a bar means, in a shape: a flag where a penalty was marked, a cross past a turnover, a diamond past a score.
function paintBarMarks(k, bar, y, h) {
  const { c, s, colors } = k,
    first = bar.parts[0],
    last = bar.parts.at(-1),
    m = clamp(h * 0.42, 2.5, 5),
    cy = y + h / 2,
    { x: left, w } = k.field,
    // just past the end of a part, the way it ran, but never off the chart
    past = (part, by) =>
      clamp(s.x(part.to) + Math.sign(part.to - part.from || 1) * by, left + by, left + w - by);
  if (bar.penalty) {
    const x = s.x(first.from);
    c.fillStyle = c.strokeStyle = colors.flag;
    c.lineWidth = 1.25;
    line(c, x, y - 1, x, y + h + 1);
    c.beginPath();
    c.moveTo(x, y - 1);
    c.lineTo(x + m * 1.8, y + h * 0.22);
    c.lineTo(x, y + h * 0.5);
    c.closePath();
    c.fill();
  }
  if (bar.tone === 'turnover') {
    const x = past(first, m + 3);
    c.strokeStyle = colors.turnover;
    c.lineWidth = Math.max(1.5, m * 0.45);
    line(c, x - m, cy - m, x + m, cy + m);
    line(c, x - m, cy + m, x + m, cy - m);
  }
  if (bar.tone === 'score' || last.tone === 'score') {
    const x = past(last, m + 3);
    c.fillStyle = colors.score;
    c.beginPath();
    c.moveTo(x, cy - m * 1.2);
    c.lineTo(x + m * 1.2, cy);
    c.lineTo(x, cy + m * 1.2);
    c.lineTo(x - m * 1.2, cy);
    c.closePath();
    c.fill();
    c.strokeStyle = colors.chart; // an edge, for a diamond that had to sit on its own bar
    c.lineWidth = 1;
    c.stroke();
  }
}
