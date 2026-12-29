// Soccer's skill tree (the Shop's Skill tree page, drawn by src/skillsView.js from src/sportSkillsView.js): position
// skills on three branches, learned for tokens with basketball's rules (../skills.js). Each adds a few points to one
// attribute its positions are played with (players.js ROLE_WEIGHTS), for every player at those positions; the season
// layer adds them where it builds the engine's player (season.js enginePlayer), so the engine reads them in the
// ratings of the roles those players fill and of the moments that ask for the attribute (players.js SKILL: a shot's
// finishing, a header's and a claim's aerial, a save's goalkeeping). No DOM and no words but `label`, the decision
// trail's stored English (the pages say soccer.skills.name.<key>).
//
//   attack   finishing (strikers, attacking midfielders)   dribbling (wingers, attacking midfielders)
//            passing (central and holding midfielders)
//   defense  tackling (centre-backs, full-backs, holding midfielders)   aerial (centre-backs, strikers)
//            overlap (full-backs: pace)
//   keeper   keeping (goalkeeper: goalkeeping)   command (goalkeeper: aerial)
//
// Past those, each branch goes on to signature moves (`flair`): they add no attribute. The match engine plays them
// (flair.js says where and for how much): a step-over, an elastico, a Maradona roulette and a rainbow flick in
// attack; a sombrero flick, la croqueta and a scorpion kick behind them; a Panenka, a rabona and around the world
// on the last branch. `pos` is who plays them, and the title screen's reel shows the ones a save has learned.
const skill = (key, label, cost, requires, pos, attr, boost) =>
  Object.freeze({ key, label, cost, requires, pos: Object.freeze(pos), attr, boost });
const flair = (key, label, cost, requires, pos) =>
  Object.freeze({ key, label, cost, requires, pos: Object.freeze(pos), flair: true });

export const SKILLS = Object.freeze({
  attack: Object.freeze([
    skill('finishing', 'Finishing', 150, null, ['ST', 'AM'], 'finishing', 4),
    skill('dribbling', 'Dribbling', 250, 'finishing', ['W', 'AM'], 'dribbling', 4),
    skill('passing', 'Passing range', 350, 'dribbling', ['CM', 'DM'], 'passing', 4),
    flair('stepover', 'Step-over', 300, 'passing', ['W', 'AM', 'ST', 'FB']),
    flair('elastico', 'Elastico', 400, 'stepover', ['W', 'AM', 'FB']),
    flair('roulette', 'Maradona roulette', 500, 'elastico', ['AM', 'CM', 'ST']),
    flair('rainbow', 'Rainbow flick', 600, 'roulette', ['W', 'ST', 'AM']),
  ]),
  defense: Object.freeze([
    skill('tackling', 'Tackling', 150, null, ['CB', 'FB', 'DM'], 'tackling', 3),
    skill('aerial', 'Aerial duels', 300, 'tackling', ['CB', 'ST'], 'aerial', 4),
    skill('overlap', 'Overlapping runs', 400, 'aerial', ['FB'], 'pace', 3),
    flair('sombrero', 'Sombrero flick', 300, 'overlap', ['CB', 'FB', 'DM']),
    flair('croqueta', 'La croqueta', 400, 'sombrero', ['CM', 'DM', 'AM']),
    flair('scorpion', 'Scorpion kick', 550, 'croqueta', ['ST', 'CB', 'AM']),
  ]),
  keeper: Object.freeze([
    skill('keeping', 'Shot stopping', 150, null, ['GK'], 'goalkeeping', 3),
    skill('command', 'Command of the area', 250, 'keeping', ['GK'], 'aerial', 6),
    flair('panenka', 'Panenka', 350, 'command', ['ST', 'AM', 'W', 'CM']),
    flair('rabona', 'Rabona', 450, 'panenka', ['W', 'ST', 'AM', 'FB']),
    flair('aroundworld', 'Around the world', 550, 'rabona', ['W', 'ST', 'AM']),
  ]),
});
