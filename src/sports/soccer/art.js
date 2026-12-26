// Soccer's pictures for the shared coaching pages' panels and cards (src/ui/views/sportArt.js draws them): Home's
// This week, Team and Shop as the shared scenes with soccer's pitch, ball and kit; its own still tactics boards where
// a session is named in its words; and which of the shared drawings (src/ui/drawings) fit soccer too. Every other
// shared drawing shows basketball (a court, a hoop, a ball, a jersey), so a soccer panel or card that has no picture
// here shows none: its plate's own scrim and gradient. Markup only, no DOM.

// The scenes' purple, and their rounding (src/ui/drawings/scenes.js)
const P = '#7c4dff';
const f = n => +n.toFixed(1);

// The ball at (x, y), radius r: white, a black pentagon in the middle, and a seam from each of its corners out to
// one of the five more that the rim cuts.
const at = (r, deg) => {
  const a = (deg * Math.PI) / 180;
  return `${f(r * Math.cos(a))} ${f(r * Math.sin(a))}`;
};
const ball = (x, y, r) => {
  const corners = [0, 1, 2, 3, 4].map(i => -90 + i * 72),
    middle = corners.map(d => at(r * 0.36, d)).join(' '),
    seams = corners.map(d => `M${at(r * 0.36, d)}L${at(r * 0.66, d)}`).join(''),
    rims = corners
      .map(
        c =>
          `M${at(r, c - 20)}L${at(r * 0.82, c - 12)}L${at(r * 0.66, c)}L${at(r * 0.82, c + 12)}L${at(r, c + 20)}A${r} ${r} 0 0 0 ${at(r, c - 20)}Z`,
      )
      .join('');
  return `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#f4f4f8"/><circle cx="${f(-r * 0.3)}" cy="${f(-r * 0.35)}" r="${f(r * 0.5)}" fill="#fff" opacity=".6"/><path d="${seams}" stroke="#1d1e27" stroke-width="${f(Math.max(0.8, r / 12))}"/><polygon points="${middle}" fill="#1d1e27"/><path d="${rims}" fill="#1d1e27"/><circle r="${r}" fill="none" stroke="#2a2a35" stroke-opacity=".6" stroke-width="${f(Math.max(0.8, r / 12))}"/></g>`;
};

// The clipboard's pitch: the goal at the top, its box, goal area, spot and arc, and the halfway circle at the foot.
const BOX = `<g fill="none" stroke="${P}" stroke-width="2.2"><path d="M130 124H270V296H130Z"/><path d="M156 124V174H244V124"/><path d="M182 124V140H218V124"/><path d="M184 174A20 20 0 0 0 216 174"/><path d="M172 296A28 28 0 0 1 228 296"/></g><circle cx="200" cy="160" r="2.4" fill="${P}"/><path d="M186 124V114H214V124" fill="none" stroke="#e8742a" stroke-width="2.6" stroke-linejoin="round"/>`;

// Drawn on a 200 x 120 board whose middle band (y 20 to 100) holds every piece: Prep's cards and days are wide and
// short, and the drawing is sliced to fill them. The goal line is the board's top edge, with the penalty area and the
// goal area under it. Drawn in the session's colour (currentColor: css/sportpages.css .sa-art): a ring is one of
// ours, a cross one of theirs.
const PITCH =
  '<path d="M44 14V62H156V14M76 14V32H124V14" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".3"/><path d="M82 62a20 20 0 0 0 36 0" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".3"/>';
const ring = (cx, cy) =>
  `<circle cx="${cx}" cy="${cy}" r="6.5" fill="none" stroke="currentColor" stroke-width="3.5"/>`;
const cross = (cx, cy) =>
  `<path d="M${cx - 5} ${cy - 5}l10 10M${cx + 5} ${cy - 5}l-10 10" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" opacity=".7"/>`;
const run = d =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
const pass = d =>
  `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="2 7"/>`;
const board = body =>
  `<svg viewBox="14 8 172 104" preserveAspectRatio="xMidYMid slice" focusable="false">${PITCH}${body}</svg>`;

export const art = {
  // Home's This week, Team and Shop: the shared scenes with soccer's pieces (src/ui/drawings/scenes.js sectionScenes
  // builds them; views/sportArt.js draws them): its box on the clipboard, its ball, and the kit with sleeves and cleats
  scenes: { key: 'soccer', board: BOX, ball, wear: 'sleeves' },
  own: {
    sessions: {
      // a move down the right: the ball played wide, the winger's run, the cross, and the striker's run to meet it
      shooting: board(
        `${ring(96, 92)}${ring(150, 76)}${ring(88, 62)}${pass('M104 90l38-11')}${run('M158 70l12-30')}${run('M166 46l5-8 4 9')}${pass('M166 38l-54-6')}${run('M90 54l14-18')}${run('M96 38l9-3-1 9')}${cross(120, 44)}${cross(78, 42)}`,
      ),
      // the back four in a line with two holding in front, the whole block stepping across to the ball's side
      defense: board(
        `${[52, 84, 116, 148].map(cx => ring(cx, 50)).join('')}${ring(84, 76)}${ring(116, 76)}${[60, 92, 124].map(cx => run(`M${cx} 92h18l-5-5m5 5l-5 5`)).join('')}${cross(164, 84)}${cross(136, 98)}`,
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
