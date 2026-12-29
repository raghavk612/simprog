// Soccer's signature moves in the match: the skill tree's flair skills (skills.js, the nodes with `flair`) as the
// engine plays them. A team carries the keys it has learned (`team.flair`, from the season layer: season.js
// kangsTeam); a team without any plays exactly as before, roll for roll, because a move only ever adds to a chance
// that is rolled anyway and never asks for a roll of its own.
//
//   a carry   the man with the ball takes a defender on: the move that suits where he is and what he plays adds its
//             points to the chance the carry arrives (attack.js openPlay)
//   a shot    a rabona from out wide, a scorpion kick on a cross: a share of the shot's base chance, named in "Why
//             that shot?" as soccer.why.flair (shot.js chanceOf)
//   a penalty the Panenka: points on a kick from the mark, in the match and in kicks from the mark (shot.js
//             penaltyChance)
//
// A move is told (`flair` on the event: its own line before the play's) when it was close: the carry arrived within
// `FLAIR.show` of failing, or the shot went in.
import { GRID, colOf, rowOf } from './grid.js';

export const FLAIR = {
  show: 0.25,
  finalFrom: 8, // the first column of the last third (attack.js PLAY.finalFrom)
  /* Carries, the most telling first: who may use it, the points it adds, and where (the zone the ball is in and the
     one it is carried to). */
  carry: [
    ['rainbow', { pos: ['W', 'ST', 'AM'], pp: 0.04, when: z => z.toCol >= GRID.cols - 2 }],
    ['elastico', { pos: ['W', 'AM', 'FB'], pp: 0.03, when: z => z.final && z.wing }],
    ['roulette', { pos: ['AM', 'CM', 'ST'], pp: 0.03, when: z => z.final && !z.wing }],
    ['stepover', { pos: ['W', 'AM', 'ST', 'FB'], pp: 0.02, when: z => z.final }],
    ['aroundworld', { pos: ['W', 'ST', 'AM'], pp: 0.03, when: z => !z.final && z.col >= 4 }],
    ['croqueta', { pos: ['CM', 'DM', 'AM'], pp: 0.03, when: z => !z.final }],
    ['sombrero', { pos: ['CB', 'FB', 'DM'], pp: 0.03, when: z => z.col <= 5 }],
  ],
  /* Shots: a share of the base chance, and never more than `most` (a header from the goal line is near enough). */
  most: 0.05,
  shot: [
    ['scorpion', { pos: ['ST', 'CB', 'AM'], share: 0.15, when: a => a.header && a.via === 'cross' }],
    [
      'rabona',
      { pos: ['W', 'ST', 'AM', 'FB'], share: 0.12, when: a => !a.header && Math.abs(a.spot.y - 50) >= 14 },
    ],
  ],
  penalty: { key: 'panenka', pos: ['ST', 'AM', 'W', 'CM'], pp: 0.03 },
};
const wing = row => row <= 1 || row >= GRID.rows - 2;
const knows = (team, key) => !!team.flair?.includes(key);

/** The move a carry from zone `from` to zone `to` by `player` is made with: { key, pp }, or null (no move learned
    for the place, or none his position plays). */
export function carryMove(team, player, from, to) {
  if (!team.flair?.length || !player) return null;
  const col = colOf(from),
    z = { col, toCol: colOf(to), final: col >= FLAIR.finalFrom, wing: wing(rowOf(from)) };
  for (const [key, move] of FLAIR.carry)
    if (knows(team, key) && move.pos.includes(player.pos) && move.when(z)) return { key, pp: move.pp };
  return null;
}
/** The move a shot by `shooter` is struck with (`a`: shot.js shoot): { key, share }, or null. */
export function shotMove(team, shooter, a) {
  if (!team.flair?.length || !shooter || a.direct || a.from === 'penalty') return null;
  for (const [key, move] of FLAIR.shot)
    if (knows(team, key) && move.pos.includes(shooter.pos) && move.when(a)) return { key, share: move.share };
  return null;
}
/** The points a learned Panenka adds to `shooter`'s kick from the mark: 0 without it. */
export const penaltyMove = (team, shooter) =>
  knows(team, FLAIR.penalty.key) && FLAIR.penalty.pos.includes(shooter?.pos) ? FLAIR.penalty.pp : 0;
/** An event's `flair`: the move's own line, with the name of the player who made it. */
export const flairLine = (key, player) => ({ key: `soccer.pbp.flair.${key}`, params: { name: player.name } });
