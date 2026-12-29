// Football's pictures for the shared coaching pages' panels and cards (src/ui/views/sportArt.js draws them): Home's
// This week, Team and Shop as the shared scenes with football's field, ball and kit; its own still chalkboards where a
// session is named in its words; and which of the shared drawings (src/ui/drawings) fit football too. Every other
// shared drawing shows basketball (a court, a hoop, a ball, a jersey), so a football panel or card that has no picture
// here shows none: its plate's own scrim and gradient. The Staff page, the empty Journal and the ball on a notice's
// icon are football's too (tests/football.screens.art.test.js). Markup only, no DOM.

// The scenes' purple, gold and red, and their rounding (src/ui/drawings/scenes.js)
const P = '#7c4dff',
  G = '#f5b82e',
  RED = '#c23b4a';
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

// The Journal before the first game (css/theme.css .empty-art gives it its size), where the shared picture has a
// basketball on the bench: the team's bench with the playbook open at a play (the line, a route, two defenders), a
// pencil, and the ball lying on the plank.
const cross = (cx, cy) => `M${cx - 4} ${cy - 4}l8 8m0-8l-8 8`;
const emptyJournal = `<span class="empty-art journal-art" aria-hidden="true"><svg viewBox="0 0 400 300" focusable="false"><ellipse cx="200" cy="262" rx="150" ry="14" fill="#000" opacity=".3"/><path d="M92 182V258M308 182V258" stroke="#4a4d5c" stroke-width="14" stroke-linecap="round"/><path d="M52 164H348V184H52Z" fill="#d9a45c"/><path d="M52 164H348V170H52Z" fill="#f0c98c"/><g transform="translate(222 158)"><path d="M0 0Q-34 -20 -78 -6V-58Q-34 -72 0 -52Q34 -72 78 -58V-6Q34 -20 0 0Z" fill="#f4efe2"/><path d="M0 0V-52" stroke="#cfc6ae" stroke-width="3"/><path d="M-66 -44Q-36 -54 -12 -40M-66 -30Q-36 -40 -12 -26M-66 -16Q-40 -24 -24 -18" fill="none" stroke="#b6acd8" stroke-width="4" stroke-linecap="round"/><path d="M10 -24H70" stroke="#b6acd8" stroke-width="2.5" stroke-dasharray="4 4"/>${[22, 36, 50].map(cx => `<circle cx="${cx}" cy="-16" r="4.5" fill="none" stroke="${P}" stroke-width="3"/>`).join('')}<path d="M50 -22V-38L64 -46M64 -46l-7 -0.6M64 -46l-3 6.3" fill="none" stroke="${P}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="${cross(26, -42)}${cross(42, -50)}" stroke="${RED}" stroke-width="3" stroke-linecap="round"/></g><g transform="translate(304 156) rotate(-24)"><path d="M-22 -4H22V4H-22Z" fill="${G}"/><path d="M22 -4L34 0L22 4Z" fill="#e8c9a0"/></g><g transform="translate(100 141) rotate(32)">${ball(0, 0, 26)}</g></svg></span>`;

export const art = {
  staff: true, // the Staff cards show football's own sessions, as Prep's do (src/ui/views/staff.js)
  office: false, // the coaches' office stands over a basketball court (src/ui/screens/breaks.js)
  // the Locker room's room with footballs in its trophy case (images/ui, src/ui/views/lockerScene.js)
  lockerRoom: 'locker-room-football',
  // the ball on an achievement's and an inbox event's icon, a line drawing in 24 x 24 (src/ui/markup.js toastIcon):
  // the ball tipped up, its seam and two laces
  ball: '<path d="M3.6 20.4C1.4 10.3 10.3 1.4 20.4 3.6C22.6 13.7 13.7 22.6 3.6 20.4Z"/><path d="M8.9 15.1l6.2-6.2M9.8 12l2.2 2.2M12 9.8l2.2 2.2"/>',
  emptyJournal, // the Journal before the first game, where the shared picture has a basketball on the bench
  // Home's This week, Team and Shop: the shared scenes with football's pieces (src/ui/drawings/scenes.js
  // sectionScenes builds them; views/sportArt.js draws them): its field on the clipboard, its ball run in for a score
  // and held up, and the kit with shoulder pads and cleats
  scenes: { key: 'football', board: FIELD, ball, trick: 'ka-sc-bob', wear: 'pads' },
  own: {
    // the Shop's Gear and the Team's Locker room panels: a place for the 3D stage's scenes (./stage/index.js: a
    // Kang on the turntable, the huddle), empty where WebGL is refused, as both were before the stage
    pages: {
      gear: '<span class="st3d-slot" data-st3d="gear"></span>',
      locker: '<span class="st3d-slot" data-st3d="huddle"></span>',
    },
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
