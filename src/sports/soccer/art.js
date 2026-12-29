// Soccer's pictures for the shared coaching pages' panels and cards (src/ui/views/sportArt.js draws them): its own
// where the shared drawing (src/ui/drawings) shows basketball (a court, a hoop, a ball, a jersey), and which of the
// shared ones fit soccer too. The scenes are in ./scenes.js; the two sessions named in soccer's words are still
// tactics boards, below. Every panel and card a soccer save can show has a picture (tests/soccerViews.test.js).
// Markup only, no DOM.
import { emptyJournal, field, gear, pages, sections, sessions } from './scenes.js';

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
  staff: true, // the Staff cards show soccer's own sessions, as Prep's do (src/ui/views/staff.js)
  office: false, // the coaches' office stands over a basketball court (src/ui/screens/breaks.js)
  // the Locker room's room with soccer balls in its trophy case (images/ui, src/ui/views/lockerScene.js)
  lockerRoom: 'locker-room-soccer',
  // the ball on an achievement's and an inbox event's icon, a line drawing in 24 x 24 (src/ui/markup.js toastIcon)
  ball: '<circle cx="12" cy="12" r="9"/><path d="M12 8.4l3.4 2.5-1.3 4H9.9l-1.3-4zM12 8.4V3M15.4 10.9l5.1-1.7M14.1 14.9l3.2 4.4M9.9 14.9l-3.2 4.4M8.6 10.9L3.5 9.2"/>',
  emptyJournal, // the Journal before the first match, where the shared picture has a basketball on the bench
  coin: 'plain', // the bar's token as the Shop's gold coin: its render is a basketball (src/ui/markup.js tokenCoin)
  field, // the ground behind the title, Home and Overview (src/ui/shell.js stage())
  own: {
    sections,
    // the Team's Locker room and the Shop's Gear panels are places for the 3D stage's scenes (./stage/index.js: the
    // huddle, a Kang on the turntable); the drawing under each is what shows where WebGL is refused
    pages: {
      ...pages,
      locker: `${pages.locker}<span class="st3d-slot" data-st3d="huddle"></span>`,
      gear: `${pages.gear}<span class="st3d-slot" data-st3d="gear"></span>`,
    },
    gear, // the Shop's cleats and gloves (src/gearView.js)
    sessions: {
      ...sessions,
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
