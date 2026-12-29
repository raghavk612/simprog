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
const skill = (key, label, cost, requires, pos, attr, boost) =>
  Object.freeze({ key, label, cost, requires, pos: Object.freeze(pos), attr, boost });

export const SKILLS = Object.freeze({
  attack: Object.freeze([
    skill('finishing', 'Finishing', 150, null, ['ST', 'AM'], 'finishing', 4),
    skill('dribbling', 'Dribbling', 250, 'finishing', ['W', 'AM'], 'dribbling', 4),
    skill('passing', 'Passing range', 350, 'dribbling', ['CM', 'DM'], 'passing', 4),
  ]),
  defense: Object.freeze([
    skill('tackling', 'Tackling', 150, null, ['CB', 'FB', 'DM'], 'tackling', 3),
    skill('aerial', 'Aerial duels', 300, 'tackling', ['CB', 'ST'], 'aerial', 4),
    skill('overlap', 'Overlapping runs', 400, 'aerial', ['FB'], 'pace', 3),
  ]),
  keeper: Object.freeze([
    skill('keeping', 'Shot stopping', 150, null, ['GK'], 'goalkeeping', 3),
    skill('command', 'Command of the area', 250, 'keeping', ['GK'], 'aerial', 6),
  ]),
});
