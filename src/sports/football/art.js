// Football's pictures for the shared coaching pages' panels and cards (src/ui/views/sportArt.js draws them): Home's
// This week, Team and Shop as the shared scenes with football's field, ball and kit; its own still chalkboards where a
// session is named in its words; and which of the shared drawings (src/ui/drawings) fit football too. Every other
// shared drawing shows basketball (a court, a hoop, a ball, a jersey), so a football panel or card that has no picture
// here shows none: its plate's own scrim and gradient. Markup only, no DOM.

// The scenes' purple, and their rounding (src/ui/drawings/scenes.js)
const P = '#7c4dff';
const f = n => +n.toFixed(1);

// The ball at (x, y), r its half height: leather, laces and the white stripes near its points, tipped up the field.
const ball = (x, y, r) =>
  `<g transform="translate(${x} ${y}) rotate(-32)"><ellipse rx="${f(r * 1.45)}" ry="${f(r * 0.9)}" fill="#8b4a24"/><ellipse cx="${f(-r * 0.35)}" cy="${f(-r * 0.32)}" rx="${f(r * 0.75)}" ry="${f(r * 0.32)}" fill="#c27845" opacity=".45"/><path d="M${f(-r)} ${f(-r * 0.65)}Q${f(-r * 1.12)} 0 ${f(-r)} ${f(r * 0.65)}M${f(r)} ${f(-r * 0.65)}Q${f(r * 1.12)} 0 ${f(r)} ${f(r * 0.65)}" fill="none" stroke="#f4f4f8" stroke-width="${f(Math.max(1, r / 6))}"/><path d="M${f(-r * 0.5)} 0H${f(r * 0.5)}${[-2, -1, 0, 1, 2].map(i => `M${f(i * r * 0.2)} ${f(-r * 0.17)}V${f(r * 0.17)}`).join('')}" fill="none" stroke="#f4f4f8" stroke-width="${f(Math.max(0.9, r / 9))}" stroke-linecap="round"/><ellipse rx="${f(r * 1.45)}" ry="${f(r * 0.9)}" fill="none" stroke="#3a1a0a" stroke-opacity=".6" stroke-width="${f(Math.max(0.8, r / 12))}"/></g>`;

// The clipboard's field: the end zone at the top under its goal post, a yard line every 32, hashes between them.
const FIELD = `<g fill="none" stroke="${P}" stroke-width="2.2"><path d="M130 124H270V296H130Z"/><path d="M130 150H270" stroke-width="3.5"/><path d="M130 182H270M130 214H270M130 246H270M130 278H270" stroke-opacity=".55"/><path d="${[166, 198, 230, 262].map(y => `M174 ${y}h10M216 ${y}h10`).join('')}" stroke-width="1.6"/></g><path d="M200 146V132M186 132H214M186 132V118M214 132V118" fill="none" stroke="#e8742a" stroke-width="2.6" stroke-linecap="round"/>`;

// Drawn on a 200 x 120 board whose middle band (y 20 to 100) holds every piece: Prep's cards and days are wide and
// short, and the drawing is sliced to fill them. Drawn in the session's colour (currentColor: css/sportpages.css
// .sa-art).
const BOARD =
  '<path d="M0 34H200M0 86H200" stroke="currentColor" stroke-width="1" opacity=".2"/><path d="M0 60H200" stroke="currentColor" stroke-width="2" opacity=".55" stroke-dasharray="7 7"/>';
const o = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="7" fill="none" stroke="#fff" stroke-width="3.5"/>`;
const x = (cx, cy) =>
  `<path d="M${cx - 6} ${cy - 6}l12 12M${cx + 6} ${cy - 6}l-12 12" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>`;
const route = d =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
const LINE = [64, 82, 100, 118, 136];
const board = body =>
  `<svg viewBox="14 8 172 104" preserveAspectRatio="xMidYMid slice" focusable="false">${BOARD}${body}</svg>`;

export const art = {
  // Home's This week, Team and Shop: the shared scenes with football's pieces (src/ui/drawings/scenes.js
  // sectionScenes builds them; views/sportArt.js draws them): its field on the clipboard, its ball run in for a score
  // and held up, and the kit with shoulder pads and cleats
  scenes: { key: 'football', board: FIELD, ball, trick: 'ka-sc-bob', wear: 'pads' },
  own: {
    sessions: {
      // the offense as circles under the line of scrimmage, a back behind them, and two routes run past it
      shooting: board(
        `${LINE.map(cx => o(cx, 72)).join('')}${o(100, 94)}${o(30, 72)}${o(170, 72)}${route('M30 62V38l26-12')}${route('M170 62V44l-28-8')}${route('M48 20l9 6-9 6')}`,
      ),
      // the defense as crosses over the line, its linebackers coming down into the gaps
      defense: board(
        `${[73, 91, 109, 127].map(cx => x(cx, 48)).join('')}${[64, 100, 136].map(cx => x(cx, 26)).join('')}${x(26, 40)}${x(174, 40)}${route('M64 36l8 24')}${route('M136 36l-8 24')}${LINE.map(cx => o(cx, 74)).join('')}`,
      ),
    },
  },
  // the shared drawings with nothing of basketball in them: a trophy, player cards, a playbook, a bracket, a chart,
  // the data desk, a runner among cones, the coaches' bench, a stretch and a team dinner
  shared: {
    sections: ['season'],
    pages: ['roster', 'journal', 'bracket', 'standings', 'data', 'tryouts', 'staff'],
    sessions: ['recovery', 'bond'],
  },
};
