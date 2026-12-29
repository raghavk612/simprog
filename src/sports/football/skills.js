// Football's skill tree (the Shop's Skill tree page, drawn by src/skillsView.js from src/sportSkillsView.js): position
// skills on three branches, learned for tokens with basketball's rules (../skills.js). Each adds a few points to one
// attribute its positions are played with (players.js ROLE_WEIGHTS), for every player at those positions; the season
// layer adds them where it builds the engine's player (season.js enginePlayer), so the engine reads them in the
// ratings of the roles those players fill: a quarterback's reads in every pass, the line's protection against the
// rush, a kicker's range in every field goal. No DOM and no words but `label`, the decision trail's stored English
// (the pages say football.skills.name.<key>).
//
//   offense   reads (quarterback: awareness)   routes (receivers, tight end: hands)   vision (running back: agility)
//   defense   rush (defensive line: strength)  tackling (linebackers: tackling)       coverage (corners, safeties)
//   special   protection (offensive line: blocking)   range (kicker, punter: kicking)
const skill = (key, label, cost, requires, pos, attr, boost) =>
  Object.freeze({ key, label, cost, requires, pos: Object.freeze(pos), attr, boost });

export const SKILLS = Object.freeze({
  offense: Object.freeze([
    skill('reads', 'Reading the defense', 150, null, ['QB'], 'awareness', 6),
    skill('routes', 'Route running', 250, 'reads', ['WR', 'TE'], 'hands', 4),
    skill('vision', 'Back’s vision', 350, 'routes', ['RB'], 'agility', 4),
  ]),
  defense: Object.freeze([
    skill('rush', 'Pass rush', 150, null, ['DL'], 'strength', 3),
    skill('tackling', 'Open-field tackling', 300, 'rush', ['LB'], 'tackling', 3),
    skill('coverage', 'Coverage', 400, 'tackling', ['CB', 'S'], 'coverage', 3),
  ]),
  special: Object.freeze([
    skill('protection', 'Pass protection', 150, null, ['OL'], 'blocking', 3),
    skill('range', 'Kicking range', 250, 'protection', ['K', 'P'], 'kicking', 3),
  ]),
});
