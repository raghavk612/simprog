// Which pages are played and which are read. The game is dark in both themes; the light theme lightens only what is
// read (the owner's ruling, 2026-12-14). shell.js render() writes a page's stage on <body> as data-stage, and
// theme.css gives a game stage the dark tokens whatever the theme. The Help dialog is read too, over any page
// (theme.css names it). No DOM here, so tests import it.

// The pages that are read rather than played: tables of real figures and their sources.
export const READING_PAGES = ['data'];
export const STAGES = ['game', 'read'];
// A page's stage: 'read' for a reading page, 'game' for everything else (an unknown route is a game screen, so
// nothing is ever light by accident).
export const stageOf = view => (READING_PAGES.includes(view) ? 'read' : 'game');
