// The one name a board has room for under a player (the Roster's formation board, soccer's eleven before kick-off):
// his surname, as the cards print it, unless another player of the same squad has it too. Generated squads draw
// from one pool of names, so two Azizes or three Tuiasosopos can play together: then the board puts before it the
// shortest start of his first name that none of the others with that surname shares, as box scores do ("P. Aziz",
// "Wy. Tuiasosopo" beside "We. Tuiasosopo"), or his whole first name where it is the start of another's. Words only,
// no DOM.

const wordsOf = name =>
  String(name ?? '')
    .trim()
    .split(/\s+/);
const surnameOf = name => wordsOf(name).at(-1);
const firstOf = name => {
  const words = wordsOf(name);
  return words.length > 1 ? words[0] : '';
};
// The shortest start of `first` that begins none of `others`, with a full stop; `first` itself if there is none.
function shortest(first, others) {
  const letters = [...first];
  for (let n = 1; n < letters.length; n++) {
    const start = letters.slice(0, n).join('');
    if (!others.some(o => o.startsWith(start))) return `${start}.`;
  }
  return first;
}

/** The board's name for each player of a squad, given every name in it: a function from a name to { first, last },
 *  his surname (`last`) and what tells him apart from the others who have it (`first`: '' where nobody else does).
 *  A name outside the squad, a surname the squad has once and a one-word name get the surname alone. */
export function boardNames(names) {
  const firsts = new Map();
  for (const name of names) {
    const surname = surnameOf(name);
    firsts.set(surname, [...(firsts.get(surname) ?? []), firstOf(name)]);
  }
  return name => {
    const last = surnameOf(name),
      first = firstOf(name),
      sharing = firsts.get(last) ?? [];
    if (sharing.length < 2 || !first) return { first: '', last };
    const others = [...sharing];
    others.splice(others.indexOf(first), 1); // the others: everyone with his surname but one of his own first name
    return { first: shortest(first, others), last };
  };
}
/** The board's name on one line: "P. Aziz", or the surname alone. */
export const boardLabel = ({ first, last }) => (first ? `${first} ${last}` : last);
