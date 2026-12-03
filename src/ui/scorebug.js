// The season's standing figures read from the save: the next game and the tokens, which the bar's tiles and Home's
// strip show, and the season's track of games. No DOM here, so tests import it.
// One segment per scheduled game: 'played', the 'next' one (none once the season is over) and the games 'left'.
// It shows progress only; wins and losses are in the record, never in the track's colours.
export function seasonTrack(s) {
  return s.schedule.map((_, i) => (i < s.week ? 'played' : i === s.week && !s.finished ? 'next' : 'left'));
}
// The next game (its opponent, and whether it is at home; null once the season is over) and the tokens.
export function scorebugData(s) {
  const g = s.finished ? null : s.schedule[s.week];
  return {
    next: g ? { name: g.opponent, home: !!g.home } : null,
    tokens: s.tokens,
  };
}
