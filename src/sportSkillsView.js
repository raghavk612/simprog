// Football's and soccer's skill trees as the Skill tree page draws them (src/skillsView.js): the tree's model built from
// the sport's own tree (its registry entry's `skills`: src/sports/<sport>/skills.js), in the sport's words
// (<names>.skills.name.<key>, .hint.<key>, .branch.<branch>, .branchHint.<branch>) and the trees' shared ones
// (sportSkills.<word>, else basketball's skills.<word>). A skill's badge is drawn here: the move badges' shield in its
// lane's colour with the skill's pictogram. Also what a learned skill shows elsewhere: the Shop hub's line, and a
// player's learned skills on his profile. Markup and words only, no DOM; basketball's tree has no part here.
import { t, has, formatNumber, localeTag } from './i18n/index.js';
import { otherSport, nameKey } from './sports/screens.js';
import { canLearn, learnSkill, learnedSkills, skillsOf } from './sports/skills.js';
import { framed } from './ui/drawings/index.js';
import { esc, html } from './ui/html.js';

/** What every tree's model works out from its tree: its lanes, its skills, how many there are to know and its tallest
    lane (skillsView.js says what a model holds). */
export const treeModel = m => {
  const branches = Object.keys(m.tree),
    all = Object.values(m.tree).flat();
  return {
    ...m,
    branches,
    all,
    total: m.basics.length + all.length,
    tiers: Math.max(...branches.map(b => m.tree[b].length)),
  };
};

/* A sport's three lanes wear basketball's lanes' colours and widths, in order (css/skills.css, by data-branch). */
const TONES = ['shooter', 'slasher', 'post'];
/* The badge's art, as the move badges' (ui/drawings/moves.js): the shield's rim in the lane's colour, gold trim, a
   night field, and the pictogram in white with gold accents. The colours are the art's own, as every drawing's. */
const RIM = {
  shooter: ['#ffe6bd', '#ff9f1c', '#8c5206', '#ffbf66', '#734305'],
  slasher: ['#ffd6da', '#ff4d5e', '#8c1f2b', '#ff8f9b', '#73161f'],
  post: ['#d8e8ff', '#3d8bff', '#224c8c', '#6ea8ff', '#1b3f73'],
};
const GOLD = '#f5b82e',
  INK = '#f4f1ff';
const line = (d, width = 7, colour = INK) =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (cx, cy, r, colour = GOLD) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${colour}"/>`;
const ring = (cx, cy, r, width = 6, colour = INK) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${colour}" stroke-width="${width}"/>`;
const cross = (cx, cy, r = 7) =>
  line(`M${cx - r} ${cy - r}l${2 * r} ${2 * r}M${cx + r} ${cy - r}l${-2 * r} ${2 * r}`, 5, GOLD);
/* The pictograms, each in the shield's window (x 40 to 160, y 30 to 140). By sport and skill key. */
const ICONS = {
  football: {
    // an eye on the defense
    reads: line('M44 86Q100 34 156 86Q100 138 44 86Z') + ring(100, 86, 15) + dot(100, 86, 6),
    // a route run up the field and broken to the post
    routes: line('M66 138V92L122 50') + line('M100 46L124 48L120 72', 7, GOLD) + cross(140, 108),
    // a cut between two defenders
    vision: line('M60 138Q60 104 100 92Q138 80 136 40') + cross(74, 72) + cross(128, 116),
    // a bolt through the line
    rush: line('M112 32L70 94H100L88 142L132 76H102Z', 7, GOLD) + line('M48 142H152', 5),
    // two players meeting
    tackling:
      line('M44 88H84M68 70L86 88L68 106') + line('M156 88H116M132 70L114 88L132 106') + dot(100, 88, 8),
    // an umbrella over the deep field
    coverage: line('M46 96A54 54 0 0 1 154 96Z') + line('M100 96V132Q100 142 90 140', 7, GOLD),
    // a wall in front of the passer
    protection: line('M100 34L146 52V88C146 112 126 130 100 142C74 130 54 112 54 88V52Z') + dot(100, 86, 10),
    // the ball over the uprights
    range: line('M100 142V108M64 108H136M64 108V52M136 108V52') + dot(100, 58, 9),
    // one arm up to the ball
    onehand: line('M70 140L96 84L104 62') + dot(110, 46, 12),
    // two feet inside the sideline
    toetap: line('M52 128H148', 5) + line('M76 104L92 122M104 104L120 122', 7, GOLD) + dot(100, 62, 11),
    // a throw as high as it is long
    hailmary: line('M48 130Q100 -6 152 118') + line('M56 108L48 130L70 126', 6, GOLD) + dot(152, 118, 10),
    // a cut one way and away the other
    juke: line('M60 138L92 100L64 78L120 40') + cross(120, 106),
    // a full turn
    spin: line('M130 86A30 30 0 1 1 100 56') + line('M92 44L104 56L90 66', 7, GOLD) + dot(100, 86, 7),
    // a stop, then away
    hesitation:
      line('M100 140V114') + line('M88 102V86M112 102V86', 8, GOLD) + line('M100 74V38M86 52L100 38L114 52'),
    // a straight arm on the tackler
    stiffarm: line('M52 96H120') + line('M120 72V120', 9, GOLD) + cross(142, 96),
    // over the tackler
    hurdle: line('M48 122Q100 10 152 122') + line('M84 134H116M100 134V106', 6, GOLD),
  },
  soccer: {
    // the ball in the net
    finishing: line('M46 132V52H154V132') + line('M46 78H154M82 52V132M118 52V132', 3) + dot(112, 104, 11),
    // the ball woven between cones
    dribbling:
      line('M50 132Q76 132 76 100Q76 68 104 68Q132 68 132 44') +
      line('M92 118L100 100L108 118Z', 5, GOLD) +
      line('M120 98L128 80L136 98Z', 5, GOLD) +
      dot(132, 40, 9),
    // a long ball between two players
    passing: ring(58, 118, 11) + ring(142, 60, 11) + line('M72 104Q104 60 128 62', 6, GOLD),
    // the ball won on the ground
    tackling: line('M48 118H112L140 132H160') + line('M72 118L96 76') + dot(140, 104, 11),
    // rising over the ball
    aerial: line('M100 142V88M74 112L100 86L126 112') + dot(100, 52, 13),
    // a run round the outside
    overlap: line('M76 142V44', 5) + line('M100 142Q146 112 122 58') + line('M106 62L122 54L128 74', 7, GOLD),
    // a glove
    keeping: line(
      'M70 142V92a8 8 0 0 1 16 0V54a8 8 0 0 1 16 0V92V50a8 8 0 0 1 16 0V96l10-14a8 8 0 0 1 13 10L118 116V142Z',
    ),
    // a crown: the area is the keeper's
    command: line('M50 126L58 66L82 98L100 54L118 98L142 66L150 126Z') + dot(100, 110, 7),
    // the foot round the ball
    stepover:
      dot(100, 98, 12) + line('M64 98A36 24 0 1 1 136 98', 6) + line('M126 84L138 98L122 104', 6, GOLD),
    // out, and snapped back in
    elastico: line('M60 136L124 88L84 54') + line('M84 76L82 54L104 56', 7, GOLD) + dot(124, 88, 8),
    // a full turn over the ball
    roulette:
      dot(100, 86, 10) + line('M66 86A34 34 0 0 1 134 86') + line('M134 86A34 34 0 0 1 66 86', 7, GOLD),
    // the ball over the defender
    rainbow: line('M52 128Q100 8 148 128', 7, GOLD) + cross(100, 116) + dot(148, 128, 9, INK),
    // a lift over the man who presses
    sombrero: line('M56 124Q100 36 144 124') + line('M100 134V106', 7, GOLD) + dot(100, 62, 9),
    // from one foot to the other
    croqueta: line('M56 118H96L104 70H144') + dot(100, 94, 9),
    // the heels over the back
    scorpion: line('M56 116H112Q148 116 144 76Q140 48 116 56') + dot(100, 46, 10),
    // a chip down the middle of the goal
    panenka: line('M46 124V60H154V124') + line('M100 140Q128 70 100 88', 6, GOLD) + dot(100, 88, 8),
    // the kicking leg behind the standing one
    rabona: line('M76 44L112 132') + line('M124 44L88 110L64 122', 7, GOLD) + dot(52, 128, 9),
    // the foot's circle round the ball in the air
    aroundworld: dot(100, 86, 13, INK) + line('M52 86A48 20 0 1 0 148 86A48 20 0 1 0 52 86', 5, GOLD),
  },
};
const SHIELD = 'M50 4H150L196 38V138L158 196H42L4 138V38Z',
  WINDOW = 'M54 16H146L184 44V134L178 150H22L16 134V44Z';
/** A skill's badge art: a 200 by 200 shield in the lane's colour (`tone`) with the skill's pictogram. */
export function skillBadgeSvg(sport, key, tone) {
  const [c0, c1, c2, c3, c4] = RIM[tone] ?? RIM.post,
    id = `ka-sk-${sport}-${key}`;
  return html`
    <svg class="ka ka-g-mv ka-key-skills-${sport}-${key}" focusable="false" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="${id}-r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset=".22" stop-color="${c1}"/><stop offset=".5" stop-color="${c2}"/><stop offset=".78" stop-color="${c3}"/><stop offset="1" stop-color="${c4}"/></linearGradient>
        <linearGradient id="${id}-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0b5"/><stop offset=".5" stop-color="${GOLD}"/><stop offset="1" stop-color="#b9780e"/></linearGradient>
        <linearGradient id="${id}-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f3978"/><stop offset="1" stop-color="#161e4d"/></linearGradient>
        <radialGradient id="${id}-l"><stop offset="0" stop-color="${c1}" stop-opacity=".55"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/></radialGradient>
      </defs>
      <path d="${SHIELD}" transform="translate(0 3)" fill="#000" opacity=".4"/>
      <path d="${SHIELD}" fill="url(#${id}-r)" stroke="#170a3a" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="M52 11H148L189 41V136L155 189H45L11 136V41Z" fill="#160a3a" stroke="url(#${id}-g)" stroke-width="1.6" stroke-linejoin="round"/>
      <path d="${WINDOW}" fill="url(#${id}-b)"/>
      <circle cx="100" cy="86" r="70" fill="url(#${id}-l)"/>
      ${ICONS[sport]?.[key] ?? ''}
      <path d="${WINDOW}" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="1"/>
      <path d="M22 150H178" stroke="url(#${id}-g)" stroke-width="1.6"/>
      <circle cx="100" cy="170" r="7.4" fill="#0d0524"/>
      <circle cx="100" cy="170" r="5.4" fill="url(#${id}-g)" stroke="#fff3c4" stroke-width=".8"/>
      <path d="M100 1l9 8-9 8-9-8z" fill="url(#${id}-g)" stroke="#170a3a" stroke-width="1.2" stroke-linejoin="round"/>
    </svg>`;
}

/* A few names as the reader's language lists them: "Wide receiver and Tight end". */
const listed = names =>
  new Intl.ListFormat(localeTag(), { style: 'long', type: 'conjunction' }).format(names);
/** A skill's effect in words: the points, the attribute and the positions they are added for. */
export const effectText = (entry, n) =>
  n.flair
    ? t(nameKey(entry, 'skills', `effect.${n.key}`)) // a signature move: what the match does with it, in its words
    : effectLine(entry, n);
const effectLine = (entry, n) =>
  t('sportSkills.effect', {
    n: formatNumber(n.boost),
    attr: t(nameKey(entry, 'attr', n.attr)),
    who: listed(n.pos.map(pos => t(nameKey(entry, 'pos', pos)))),
  });
const skillName = (entry, key) => t(nameKey(entry, 'skills', `name.${key}`));

/* One model a sport: its words are read when they are shown, so a change of language needs no new one. */
const MODELS = new Map();
function modelOf(entry) {
  const tree = entry.skills.tree,
    tones = Object.fromEntries(Object.keys(tree).map((b, i) => [b, TONES[i % TONES.length]])),
    toneOf = Object.fromEntries(
      Object.entries(tree).flatMap(([b, nodes]) => nodes.map(n => [n.key, tones[b]])),
    );
  return treeModel({
    tree,
    basics: [],
    name: key => skillName(entry, key),
    hint: key => t(nameKey(entry, 'skills', `hint.${key}`)),
    note: n => esc(effectText(entry, n)),
    branch: b => t(nameKey(entry, 'skills', `branch.${b}`)),
    branchHint: b => t(nameKey(entry, 'skills', `branchHint.${b}`)),
    tone: b => tones[b],
    art: key => framed('moves', skillBadgeSvg(entry.id, key, toneOf[key])),
    own: s => learnedSkills(tree, s),
    can: (s, key) => canLearn(tree, s, key),
    word: (key, params) => t(has(`sportSkills.${key}`) ? `sportSkills.${key}` : `skills.${key}`, params),
    // The base plate: a sport's tree stands on practice, which lifts every attribute.
    base: () =>
      `<h3 id="skill-basics">${t('sportSkills.basic')}</h3><p class="st-base-line">${t('sportSkills.basicLine')}</p>`,
    learn: (s, key) => learnSkill(tree, s, key),
  });
}
/** The Skill tree's model for a save of a sport that has its own tree (football, soccer); null for basketball's. */
export function sportSkillModel(s) {
  const entry = otherSport(s);
  if (!entry?.skills) return null;
  if (!MODELS.has(entry.id)) MODELS.set(entry.id, modelOf(entry));
  return MODELS.get(entry.id);
}
/** The Shop hub's line on the Skill tree for such a save ("2 / 8 skills learned"); null for basketball's. */
export function sportSkillsLine(s) {
  const m = sportSkillModel(s);
  return m && t('sportSkills.progressN', { n: formatNumber(m.own(s).length), total: formatNumber(m.total) });
}
/** The learned skills a player plays with, for his profile: [{ key, name, attr, boost, effect }]; none for
    basketball's save, for a player with no position yet, or with nothing learned for his position. */
export function playerSkills(s, p) {
  const entry = otherSport(s);
  if (!entry?.skills) return [];
  return skillsOf(entry.skills.tree, s, p.pos).map(n => ({
    key: n.key,
    name: skillName(entry, n.key),
    attr: n.attr,
    boost: n.boost,
    flair: !!n.flair,
    effect: effectText(entry, n),
  }));
}
