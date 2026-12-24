// Soccer's pictures for the shared coaching pages' panels and cards (src/ui/views/sportArt.js draws them): its own
// still tactics boards where a session is named in its words, and which of the shared drawings (src/ui/drawings) fit
// soccer too. Every other shared drawing shows basketball (a court, a hoop, a ball, a jersey), so a soccer panel or
// card that has no picture here shows none: its plate's own scrim and gradient. Markup only, no DOM.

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
