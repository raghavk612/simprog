// A timeout called while a possession is drawn (playback.js askTimeout): its huddle opens at the whistle, so the
// assistant's advice in it reads only what the gym has shown. No DOM, so tests read it.
//   none   nothing called
//   wait   the possession is still drawn, a dialog is open, or a quarter break is due or up (the break that the same
//          whistle brings comes first, and the timeout is honoured after it)
//   open   open the huddle now
//   drop   no timeouts left, or the coach left Game day (the possession went on without the huddle)
export function calledTimeout({ called, timeouts, view, modalOpen, playing, breakPending, breakOpen }) {
  if (!called) return 'none';
  if (!(timeouts > 0) || view !== 'game') return 'drop';
  if (playing || modalOpen || breakPending || breakOpen) return 'wait';
  return 'open';
}
