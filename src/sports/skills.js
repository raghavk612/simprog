// A skill tree for a sport on the shared season layer (football's: ./football/skills.js, soccer's:
// ./soccer/skills.js), with basketball's rules for learning (src/skills.js): three branches where each skill needs the
// one before it, learned once for tokens (no preparation slot), and blocked like any purchase (the season's end, a
// game in progress, the inbox, the tokens). No DOM, and nothing of either sport: a tree is handed in.
//
//   tree   { [branch]: [{ key, label, cost, requires, pos, attr, boost }] }, in the order a branch is learned;
//          a signature move is { key, label, cost, requires, pos, flair: true }: no attribute
//
// A skill's effect is `boost` points of the attribute `attr` for every player whose position is in `pos`, from the
// moment it is learned. The sport's season layer adds it where it builds the engine's player (its season.js
// enginePlayer), so the match engine reads it as it reads any attribute: through the ratings of the roles a player
// fills. The learned keys are the save's `skills`, the field basketball's tree uses. With nothing learned every boost
// is 0, and a seeded season plays exactly as it did before the tree. A signature move (`flair`) adds no attribute: the
// season layer hands the learned ones to the engine with the team (`flairOf`), and the sport's flair.js plays them.
import { log } from '../engine.js';

/** Every skill of a tree, branch after branch. */
export const treeNodes = tree => Object.values(tree).flat();
/** A skill by its key; undefined for a key the tree has not. */
export const treeNode = (tree, key) => treeNodes(tree).find(n => n.key === key);
/** The skills a save has learned: its `skills` that are the tree's. */
export const learnedSkills = (tree, s) =>
  Array.isArray(s?.skills) ? s.skills.filter(key => !!treeNode(tree, key)) : [];

/** Why a skill cannot be learned now, in basketball's words (src/skills.js canUnlock): owned, locked (the skill before
    it in its branch is missing), or what blocks any purchase. */
export function canLearn(tree, s, key) {
  const n = treeNode(tree, key),
    own = learnedSkills(tree, s),
    no = reason => ({ ok: false, reason });
  if (!n) return no('locked');
  if (own.includes(key)) return no('owned');
  if (n.requires && !own.includes(n.requires)) return no('locked');
  if (s.finished) return no('season');
  if (s.match) return no('game');
  if (s.pendingEvent) return no('inbox');
  if (s.tokens < n.cost) return no('tokens');
  return { ok: true };
}
/* What a refused purchase says: the messages basketball's tree and its shop throw (engine.js unlockSkill, spend). */
const REFUSED = {
  owned: 'You already know this move.',
  locked: 'Learn the previous move in this branch first.',
  season: 'This season is complete. Start a new season to play again.',
  game: 'Finish the current game first.',
  inbox: 'Answer the coach’s inbox first.',
  tokens: 'Not enough program tokens.',
};
/** Learns a skill: its tokens are spent and its key joins the save's `skills`, with a line in the decision trail
    (the trail's own kind, `skillUnlock`, naming the sport so the line is read in its words). Throws, changing nothing,
    when it cannot be learned. */
export function learnSkill(tree, s, key) {
  const n = treeNode(tree, key);
  if (!n) throw Error('Move unavailable.');
  const c = canLearn(tree, s, key);
  if (!c.ok) throw Error(REFUSED[c.reason]);
  s.tokens -= n.cost;
  (s.skills ??= []).push(key);
  log(s, `Unlocked ${n.label} for ${n.cost} tokens.`, 'skillUnlock', {
    move: key,
    cost: n.cost,
    sport: s.sport,
  });
}
/** A save's `skills`: optional; otherwise distinct keys of the tree, each with the skill before it present. */
export function validLearned(tree, s) {
  if (s.skills === undefined) return true;
  const nodes = treeNodes(tree);
  return (
    Array.isArray(s.skills) &&
    s.skills.length <= nodes.length &&
    new Set(s.skills).size === s.skills.length &&
    s.skills.every(key => {
      const n = treeNode(tree, key);
      return !!n && (n.requires === null || s.skills.includes(n.requires));
    })
  );
}
/** The learned skills a player of position `pos` plays with: the tree's skills that name it, in the tree's order. */
export const skillsOf = (tree, s, pos) =>
  treeNodes(tree).filter(n => n.pos.includes(pos) && learnedSkills(tree, s).includes(n.key));
/** What the learned skills add to one attribute of a player at `pos`: 0 with none learned. */
export const skillBoost = (tree, s, pos, attr) =>
  skillsOf(tree, s, pos).reduce((sum, n) => sum + (n.attr === attr ? n.boost : 0), 0);

/** The signature moves a save has learned: the keys of the tree's `flair` skills, in the tree's order. */
export const flairOf = (tree, s) => {
  const own = learnedSkills(tree, s);
  return treeNodes(tree)
    .filter(n => n.flair && own.includes(n.key))
    .map(n => n.key);
};

/** The Skill tree's topic of a sport's Help (the handbook: ui/views/sportHelp.js draws it; a sport's help.js says what
    a topic holds), from the tree itself, so Help says the costs and the effects the page does: how many skills there
    are and what they cost and add, each skill with its effect (its positions by their codes, which the sport's Help
    names), and how the engine reads one. `names` is the sport's locale block. */
export function skillsChapter(tree, names) {
  const nodes = treeNodes(tree),
    span = (values, sign = '') => `${sign}${Math.min(...values)}–${Math.max(...values)}`;
  return {
    lead: ['sportSkills.help.lead'],
    chips: [
      [`${nodes.length}`, ['sportSkills.help.count']],
      [span(nodes.map(n => n.cost)), ['sportSkills.help.cost']],
      [
        span(
          nodes.filter(n => !n.flair).map(n => n.boost),
          '+',
        ),
        ['sportSkills.help.points'],
      ],
      [`${nodes.filter(n => n.flair).length}`, ['sportSkills.help.flairCount']],
    ],
    terms: nodes.map(n => [
      [`${names}.skills.name.${n.key}`],
      n.flair
        ? [`${names}.skills.effect.${n.key}`]
        : ['sportSkills.effect', { n: n.boost, attr: [`${names}.attr.${n.attr}`], who: n.pos.join(', ') }],
    ]),
    lines: [['sportSkills.help.engine'], ['sportSkills.help.flair'], ['sportSkills.help.rules']],
  };
}
