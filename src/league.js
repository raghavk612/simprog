// The league around the Kangs: a round of its games, and the season's rounds replayed from the save. The save keeps
// each school's record only (s.standings), but a round is a pure function of the week and the Kangs' game, so the
// games behind a record can be told again: who won each one (the Standings page's last-five strip) and how the table
// stood a week ago (its places gained and lost). Pure and without imports, so the engine plays a round with it.

export const YOU = 'Lake Washington'; // the Kangs' school, as the standings name it
// Where a league's games can be drawn, 26 of the round's 101 hash values around the even split are a draw: about the
// quarter of matches the soccer engine draws between equal teams (tests/soccer.realism.test.js).
const DRAW_BAND = { from: 36, to: 61 };

// One round, as [winner, loser] pairs. `names` are the league's schools in the standings' order, `week` is the index
// of the Kangs' game, `opponent` and `won` are that game. The other schools pair off down the list, which starts one
// place later each week; with an odd number, the last one rests. Saves hold records made by exactly this, so it never
// changes. `draws` is a league whose games can end level (a save with `leagueDraws`: soccer's): the band of DRAW_BAND
// is then a draw, a third `true` in the pair; every other game is won as it always was.
export function leagueRound(names, week, opponent, won, draws = false) {
  const games = [won ? [YOU, opponent] : [opponent, YOU]],
    others = names.filter(n => n !== YOU && n !== opponent),
    shift = week % others.length,
    order = [...others.slice(shift), ...others.slice(0, shift)];
  for (let i = 0; i + 1 < order.length; i += 2) {
    const [a, b] = [order[i], order[i + 1]];
    let hash = (week + 1) * 7919;
    for (const c of a + b) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
    const v = hash % 101;
    games.push(draws && v >= DRAW_BAND.from && v <= DRAW_BAND.to ? [a, b, true] : v > 48 ? [a, b] : [b, a]);
  }
  return games;
}

const emptyTable = names => Object.fromEntries(names.map(name => [name, { name, w: 0, l: 0 }]));
const copyTable = table => Object.fromEntries(Object.entries(table).map(([k, row]) => [k, { ...row }]));

// One game of a round into the replayed table and the schools' games. A draw (only another sport's result is ever
// `tied`: src/sports/season.js; a pair's third `true`, a league with draws) is a game in `t` for both schools and
// null in their games.
function addGame(table, played, [winner, loser, level], drawn) {
  if (drawn || level) {
    for (const n of [winner, loser]) {
      table[n].t = (table[n].t || 0) + 1;
      played[n].push(null);
    }
    return;
  }
  table[winner].w++;
  table[loser].l++;
  played[winner].push(true);
  played[loser].push(false);
}

// The season's rounds replayed from the results: { games, before }, or null where there is nothing to replay (no
// standings, or a result against a school outside them).
//   games   school → its games in order, true for a win (null for a draw). Only for a school whose replayed record is
//           the one the save holds: a save whose standings were made another way (an older version, an edited file)
//           gets none for it.
//   before  the table as it stood before the last round (same shape as s.standings), or null before any game and
//           where any school's record differs, since a place a week ago is only true if the whole table is.
export function leagueHistory(s) {
  const names = Object.keys(s?.standings ?? {}),
    results = s?.results ?? [];
  if (!names.includes(YOU) || results.some(r => r.opponent === YOU || !names.includes(r.opponent)))
    return null;
  const table = emptyTable(names),
    played = Object.fromEntries(names.map(n => [n, []]));
  let before = null;
  results.forEach((r, week) => {
    if (week === results.length - 1) before = copyTable(table);
    for (const pair of leagueRound(names, week, r.opponent, !!r.won, !!s.leagueDraws))
      addGame(table, played, pair, !!r.tied && pair.includes(YOU));
  });
  const exact = n =>
    table[n].w === s.standings[n].w &&
    table[n].l === s.standings[n].l &&
    (table[n].t || 0) === (s.standings[n].t || 0);
  return {
    games: Object.fromEntries(names.filter(exact).map(n => [n, played[n]])),
    before: names.every(exact) ? before : null,
  };
}
