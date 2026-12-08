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

/* The quarter break's card, as a called timeout sees it: up from the moment the break starts to be put up (its redraw
   runs before the card is open) until the card closes, by any way at all: Keep going, an adjustment, Escape, the ×.
   end() is called on each of them and on the dialog's close event; only the first ends the break (returns true). */
export function breakGate() {
  let up = false;
  return {
    get up() {
      return up;
    },
    start() {
      up = true;
    },
    end() {
      const was = up;
      up = false;
      return was;
    },
  };
}
