// Football's and soccer's skill trees (src/sports/skills.js, src/sports/<sport>/skills.js, src/sportSkillsView.js): the
// trees themselves, learning with basketball's rules for points, each skill's effect where the season layer builds
// the engine's player, the save, the Shop's page, the hub's line, the profile, the decision trail, Help and the
// strings. With nothing learned a seeded season plays as it did before the trees.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { SKILL_TREE } from '../src/skills.js';
import {
  treeNodes,
  treeNode,
  learnedSkills,
  canLearn,
  learnSkill,
  validLearned,
  skillsOf,
  skillBoost,
  skillsChapter,
} from '../src/sports/skills.js';
import { SKILLS as FOOTBALL } from '../src/sports/football/skills.js';
import { SKILLS as SOCCER } from '../src/sports/soccer/skills.js';
import * as FP from '../src/sports/football/players.js';
import * as SP from '../src/sports/soccer/players.js';
import * as FB from '../src/sports/football/engine.js';
import * as SC from '../src/sports/soccer/engine.js';
import * as F from '../src/sports/football/season.js';
import * as K from '../src/sports/soccer/season.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { hiddenPages, shownPages } from '../src/sports/screens.js';
import { NAV, breakFoot } from '../src/ui/nav.js';
import { hubPages } from '../src/ui/views/sectionHub.js';
import { skillTreeCard, skillSheet, selectSkill, selectedSkill, skillNeighbour } from '../src/skillsView.js';
import { skillModel } from '../src/skillsView.js';
import { sportSkillModel, sportSkillsLine, playerSkills, skillBadgeSvg } from '../src/sportSkillsView.js';
import { attributeRows, sportRatingsHtml } from '../src/ui/views/sportProfile.js';
import { chapterHtml } from '../src/ui/views/sportHelp.js';
import { logText } from '../src/narrative.js';
import { setLanguage, LANGUAGES, t, has, translateError } from '../src/i18n/index.js';

const read = path => JSON.parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'));
const SPORTS = [
  {
    id: 'football',
    tree: FOOTBALL,
    season: F,
    engine: FB,
    players: FP,
    data: read('./fixtures/football.json'),
    shape: { offense: 6, defense: 3, special: 7 },
  },
  {
    id: 'soccer',
    tree: SOCCER,
    season: K,
    engine: SC,
    players: SP,
    data: read('./fixtures/soccer.json'),
    shape: { attack: 7, defense: 6, keeper: 5 },
  },
];
const hoopsData = read('../public/data/kangs.json');
const newSeason = (sport, seed = 7) => sport.season.createGame(sport.data, 'Skills', 'standard', seed);
const roundTrip = s => JSON.parse(JSON.stringify(s));
const keysOf = tree => treeNodes(tree).map(n => n.key);
/* The skills that add to an attribute, and the signature moves the engine plays (the nodes with `flair`). */
const attrNodes = tree => treeNodes(tree).filter(n => !n.flair);
const flairNodes = tree => treeNodes(tree).filter(n => n.flair);
/* Every skill of the tree, in an order that respects each branch. */
const learnAll = (sport, s) => {
  s.tokens = 20000;
  for (const key of keysOf(sport.tree)) if (!s.skills?.includes(key)) learnSkill(sport.tree, s, key);
};
function prepare(s) {
  if (E.mean(s.players, 'energy') < 70 && s.actions > 0) E.train(s, 'recovery');
  while (s.actions > 0) E.train(s, s.chemistry < 85 ? 'bond' : 'shooting');
}
function playGame(sport, s) {
  sport.season.match.start(s);
  if (!s.match) return;
  sport.engine.simToEnd(s.match.m);
  sport.season.match.finish(s);
}
test.beforeEach(() => setLanguage('en', { persist: false }));

test('each sport’s tree has basketball’s shape and prices, and every skill adds to an attribute its positions are played with', () => {
  const hoops = Object.values(SKILL_TREE);
  for (const sport of SPORTS) {
    const { tree, players } = sport,
      positions = sport.engine.RULES.positions;
    assert.deepEqual(
      Object.fromEntries(Object.entries(tree).map(([b, nodes]) => [b, nodes.length])),
      sport.shape,
      sport.id,
    );
    // the same costs, lane by lane and tier by tier, as basketball's tree: the same rules for points
    assert.deepEqual(
      Object.values(tree).map(nodes => nodes.filter(n => !n.flair).map(n => n.cost)),
      hoops.map(nodes => nodes.map(n => n.cost)),
      `${sport.id}: costs`,
    );
    // the signature moves come after a lane's attribute skills, and cost what its dearest skills do
    for (const nodes of Object.values(tree)) {
      const first = nodes.findIndex(n => n.flair);
      if (first >= 0)
        assert.ok(
          nodes.slice(first).every(n => n.flair),
          `${sport.id}: flair last`,
        );
    }
    for (const n of flairNodes(tree)) assert.ok(n.cost >= 300 && n.cost <= 600, `${n.key}: ${n.cost}`);
    assert.equal(new Set(keysOf(tree)).size, treeNodes(tree).length, 'distinct keys');
    for (const nodes of Object.values(tree))
      nodes.forEach((n, i) => {
        assert.equal(
          n.requires,
          i ? nodes[i - 1].key : null,
          `${sport.id} ${n.key}: needs the one before it`,
        );
        assert.match(n.key, /^[a-z]{1,24}$/);
        assert.ok(n.label.length > 2);
        assert.ok(n.pos.length >= 1);
        for (const pos of n.pos) assert.ok(positions.includes(pos), `${n.key}: ${pos} is a position`);
        if (n.flair) return assert.deepEqual([n.attr, n.boost], [undefined, undefined], n.key);
        assert.ok(players.ATTRS.includes(n.attr), `${n.key}: ${n.attr} is an attribute`);
        assert.ok(Number.isInteger(n.boost) && n.boost >= 3 && n.boost <= 6, `${n.key}: a small boost`);
        for (const pos of n.pos) {
          assert.ok(
            players.ROLE_WEIGHTS[pos][n.attr] > 0,
            `${sport.id} ${n.key}: ${pos} is played with ${n.attr}, so the engine reads the boost`,
          );
        }
      });
    assert.equal(treeNode(tree, 'nope'), undefined);
  }
  // what the lane asked for: a quarterback's reads, a back's vision, a receiver's routes, a lineman's pass protection,
  // a defensive back's coverage, a kicker's range; finishing, passing range, dribbling, tackling, aerial duels, keeping
  const who = (tree, key) => treeNode(tree, key).pos.join();
  assert.equal(who(FOOTBALL, 'reads'), 'QB');
  assert.equal(who(FOOTBALL, 'vision'), 'RB');
  assert.equal(who(FOOTBALL, 'routes'), 'WR,TE');
  assert.equal(who(FOOTBALL, 'protection'), 'OL');
  assert.equal(who(FOOTBALL, 'coverage'), 'CB,S');
  assert.equal(who(FOOTBALL, 'range'), 'K,P');
  for (const key of ['finishing', 'passing', 'dribbling', 'tackling', 'aerial', 'keeping'])
    assert.ok(treeNode(SOCCER, key), key);
  assert.equal(who(SOCCER, 'keeping'), 'GK');
});

test('points: a skill costs tokens and no preparation slot, needs the one before it, and is refused as any purchase is', async () => {
  const said = new Set();
  for (const sport of SPORTS) {
    const { tree } = sport,
      s = newSeason(sport),
      [first, second, third] = Object.values(tree)[0].map(n => n.key),
      before = s.tokens;
    assert.equal(s.skills, undefined, 'a new season has learned nothing');
    assert.deepEqual(learnedSkills(tree, s), []);
    assert.deepEqual(canLearn(tree, s, first), { ok: true });
    assert.deepEqual(canLearn(tree, s, second), { ok: false, reason: 'locked' });
    learnSkill(tree, s, first);
    assert.equal(s.tokens, before - 150);
    assert.equal(s.actions, E.PREP_SLOTS, 'no preparation slot');
    assert.deepEqual(s.skills, [first]);
    assert.deepEqual(
      { k: s.log[0].k, p: s.log[0].p },
      { k: 'skillUnlock', p: { move: first, cost: 150, sport: sport.id } },
    );
    assert.equal(s.log[0].text, `Unlocked ${treeNode(tree, first).label} for 150 tokens.`);
    assert.deepEqual(canLearn(tree, s, first), { ok: false, reason: 'owned' });
    assert.deepEqual(canLearn(tree, s, second), { ok: true });
    assert.equal(canLearn(tree, { ...s, tokens: 249 }, second).reason, 'tokens');
    assert.equal(canLearn(tree, { ...s, tokens: 250 }, second).ok, true);
    assert.equal(canLearn(tree, { ...s, finished: true }, second).reason, 'season');
    assert.equal(canLearn(tree, { ...s, match: {} }, second).reason, 'game');
    assert.equal(canLearn(tree, { ...s, pendingEvent: { id: 'x' } }, second).reason, 'inbox');
    assert.equal(canLearn(tree, s, 'nope').ok, false);
    // refused: nothing changes, and the message is one the game already translates
    const kept = JSON.stringify(s),
      refused = (key, words, change = {}) => {
        const copy = { ...roundTrip(s), ...change },
          was = JSON.stringify(copy);
        assert.throws(() => learnSkill(tree, copy, key), words);
        assert.equal(JSON.stringify(copy), was, `${key}: refused without a change`);
        try {
          learnSkill(tree, copy, key);
        } catch (e) {
          said.add(e.message);
        }
      };
    refused(first, /already/);
    refused(third, /first/);
    refused('nope', /unavailable/);
    refused('corner', /unavailable/); // basketball's move is not this sport's
    refused(second, /tokens/, { tokens: 249 });
    refused(second, /inbox/, { pendingEvent: { id: 'x', params: {} } });
    refused(second, /complete/, { finished: true });
    refused(second, /Finish/, { match: {} });
    assert.equal(JSON.stringify(s), kept);
  }
  // every refusal is said in the reader's language (the engine's English is the errors table's key)
  assert.equal(said.size, 7);
  for (const { code } of LANGUAGES) {
    if (code === 'en') continue;
    await setLanguage(code, { persist: false });
    for (const message of said) assert.notEqual(translateError(message), message, `${code}: ${message}`);
  }
});

test('the effect: a learned skill adds its points to its attribute for its positions where the engine’s player is built', () => {
  for (const sport of SPORTS) {
    const { tree, players } = sport;
    for (const node of attrNodes(tree)) {
      const s = newSeason(sport),
        plain = sport.season.kangsTeam(s);
      // learn the branch up to this skill, then compare the engine's players with the ones before
      s.tokens = 20000;
      const lane = Object.values(tree).find(nodes => nodes.includes(node)),
        upTo = lane.slice(0, lane.indexOf(node) + 1);
      for (const n of upTo) learnSkill(tree, s, n.key);
      const team = sport.season.kangsTeam(s);
      let moved = 0;
      team.players.forEach((p, i) => {
        const was = plain.players[i];
        assert.equal(p.id, was.id);
        for (const attr of players.ATTRS) {
          const add = upTo.reduce(
            (sum, n) => sum + (n.pos.includes(p.pos) && n.attr === attr ? n.boost : 0),
            0,
          );
          assert.equal(p.attrs[attr], Math.min(99, was.attrs[attr] + add), `${node.key}: ${p.pos} ${attr}`);
        }
        if (node.pos.includes(p.pos)) {
          moved++;
          assert.ok(
            players.roleRating(p, p.pos) > players.roleRating(was, p.pos),
            `${sport.id} ${node.key}: a ${p.pos} rates higher in his role`,
          );
        } else if (!upTo.some(n => n.pos.includes(p.pos))) assert.deepEqual(p.attrs, was.attrs);
      });
      assert.ok(moved > 0, `${sport.id} ${node.key}: the roster has a ${node.pos.join('/')}`);
      assert.ok(team.rating >= plain.rating, `${node.key}: the team is no weaker`);
      // the match the engine plays is built from the same players
      sport.season.match.start(s);
      assert.ok(s.match, `${sport.id}: the game starts`);
      const inMatch = s.match.m.teams[s.match.kangs].players.find(p => node.pos.includes(p.pos)),
        asBuilt = team.players.find(p => p.id === inMatch.id);
      assert.equal(inMatch.attrs[node.attr], asBuilt.attrs[node.attr], `${node.key}: in the match`);
    }
  }
});
test('the effect in the engines’ own figures: a quarterback’s reads, a kicker’s leg, a striker’s shot, a keeper’s claim', () => {
  const football = SPORTS[0],
    soccer = SPORTS[1];
  const withSkills = (sport, keys) => {
    const s = newSeason(sport);
    s.tokens = 20000;
    for (const key of keys) learnSkill(sport.tree, s, key);
    return sport.season.kangsTeam(s).players;
  };
  const best = (list, pos) => list.filter(p => p.pos === pos).sort((a, b) => b.ovr - a.ovr || a.id - b.id)[0];
  const fPlain = withSkills(football, []),
    fAll = withSkills(football, keysOf(FOOTBALL));
  const qb = best(fPlain, 'QB'),
    qbNow = fAll.find(p => p.id === qb.id);
  assert.equal(qbNow.attrs.awareness, Math.min(99, qb.attrs.awareness + 6));
  assert.ok(
    Math.abs(FP.rated(qbNow, 'QB') - FP.rated(qb, 'QB') - 6 * FP.ROLE_WEIGHTS.QB.awareness) < 1e-9 ||
      qbNow.attrs.awareness === 99,
    'his rating at quarterback rises by the boost times its weight',
  );
  const k = best(fPlain, 'K'),
    kNow = fAll.find(p => p.id === k.id);
  assert.equal(
    FP.unit([[kNow, 'K']])[0] - FP.unit([[k, 'K']])[0],
    Math.min(99, k.attrs.kicking + 3) - k.attrs.kicking,
  );
  const sPlain = withSkills(soccer, []),
    sAll = withSkills(soccer, keysOf(SOCCER));
  const st = best(sPlain, 'ST'),
    stNow = sAll.find(p => p.id === st.id);
  assert.ok(SP.skillRating(stNow, 'shot') > SP.skillRating(st, 'shot'), 'a striker’s shot');
  assert.ok(SP.skillRating(stNow, 'header') > SP.skillRating(st, 'header'), 'and his header (aerial duels)');
  const gk = best(sPlain, 'GK'),
    gkNow = sAll.find(p => p.id === gk.id);
  assert.ok(SP.skillRating(gkNow, 'save') > SP.skillRating(gk, 'save'), 'a keeper’s save');
  assert.ok(SP.skillRating(gkNow, 'claim') > SP.skillRating(gk, 'claim'), 'and his claim');
});
test('boosts: none with nothing learned, summed by position and attribute, and capped at 99 on the player', () => {
  for (const sport of SPORTS) {
    const { tree } = sport,
      s = newSeason(sport);
    for (const n of attrNodes(tree))
      for (const pos of n.pos) assert.equal(skillBoost(tree, s, pos, n.attr), 0);
    assert.deepEqual(skillsOf(tree, s, attrNodes(tree)[0].pos[0]), []);
    learnAll(sport, s);
    for (const n of attrNodes(tree))
      for (const pos of n.pos) {
        assert.ok(skillBoost(tree, s, pos, n.attr) >= n.boost);
        assert.ok(skillsOf(tree, s, pos).includes(n));
      }
    assert.equal(skillBoost(tree, s, 'nobody', attrNodes(tree)[0].attr), 0);
    const p = s.players.find(x => x.pos === attrNodes(tree)[0].pos[0]);
    p.attrs[attrNodes(tree)[0].attr] = 98;
    const built = sport.season.kangsTeam(s).players.find(x => x.id === p.id);
    assert.equal(built.attrs[attrNodes(tree)[0].attr], 99);
  }
});

test('with no skill learned a seeded season is unchanged: `skills` missing, empty or of unknown keys play the same games', () => {
  for (const sport of SPORTS) {
    const play = skills => {
      const s = newSeason(sport, 11);
      if (skills) s.skills = skills;
      for (let i = 0; i < 3; i++) {
        prepare(s);
        playGame(sport, s);
      }
      return s;
    };
    const plain = play(null),
      empty = play([]),
      // keys that are not this tree's: basketball's move, and a skill no tree has
      stray = play(['corner', 'removed']);
    delete empty.skills;
    delete stray.skills;
    assert.deepEqual(empty, plain, `${sport.id}: an empty list changes nothing`);
    assert.deepEqual(stray, plain, `${sport.id}: keys of another tree change nothing`);
    assert.deepEqual(
      plain.results.map(r => [r.home, r.away]),
      play([]).results.map(r => [r.home, r.away]),
    );
    // and a learned tree does reach the field: the same seed, another season
    const s = newSeason(sport, 11);
    learnAll(sport, s);
    s.tokens = plain.tokens;
    assert.notDeepEqual(
      sport.season.kangsTeam(s).players,
      sport.season.kangsTeam(newSeason(sport, 11)).players,
    );
  }
});

test('save and load: learned skills are kept, checked against the sport’s own tree, and a game plays on after a reload', () => {
  for (const sport of SPORTS) {
    const { tree } = sport,
      valid = sportById(sport.id).validSave,
      s = newSeason(sport),
      [first, second] = Object.values(tree)[0].map(n => n.key);
    assert.equal(valid(s), true);
    learnSkill(tree, s, first);
    const loaded = roundTrip(s);
    assert.equal(valid(loaded), true, `${sport.id}: a save with a learned skill loads`);
    assert.deepEqual(loaded.skills, [first]);
    assert.deepEqual(
      sport.season.kangsTeam(loaded),
      sport.season.kangsTeam(s),
      'the same team after a reload',
    );
    // every skill, mid-game, reloaded
    learnAll(sport, loaded);
    assert.equal(valid(roundTrip(loaded)), true);
    sport.season.match.start(loaded);
    const live = roundTrip(loaded);
    assert.equal(valid(live), true, `${sport.id}: a save in a game with every skill loads`);
    sport.engine.simToEnd(live.match.m);
    sport.season.match.finish(live);
    assert.equal(valid(roundTrip(live)), true);
    assert.deepEqual([...live.skills].sort(), keysOf(tree).sort());
    // what is refused
    const bad = skills => valid({ ...roundTrip(s), skills });
    assert.equal(bad([second]), false, 'a skill without the one before it');
    assert.equal(bad([first, first]), false, 'a skill twice');
    assert.equal(bad(['corner']), false, 'basketball’s move');
    assert.equal(bad('reads'), false);
    assert.equal(bad([first, 'nope']), false);
    assert.equal(bad([]), true);
    assert.equal(validLearned(tree, {}), true);
  }
  // and basketball's save keeps basketball's tree
  const hoops = E.createGame(hoopsData, 'Skills', 'standard', 42);
  assert.equal(E.validSave({ ...hoops, skills: ['corner'] }), true);
  assert.equal(E.validSave({ ...hoops, skills: ['reads'] }), false);
});

test('the page is in the Shop for both sports: off the hidden list, on the hub with its count, and in the break’s walk', () => {
  for (const sport of SPORTS) {
    const s = newSeason(sport),
      entry = sportById(sport.id);
    assert.deepEqual(hiddenPages(s), { locker: 'noJerseys' });
    assert.equal(entry.skills.tree, sport.tree);
    assert.deepEqual(shownPages(s, NAV.shop), ['recruit', 'staff', 'skills', 'gear']);
    const line = () => hubPages(s, 'shop').find(p => p.view === 'skills').line;
    const total = treeNodes(sport.tree).length;
    assert.equal(line(), `0 / ${total} skills learned`);
    assert.equal(sportSkillsLine(s), line());
    learnSkill(sport.tree, s, Object.values(sport.tree)[1][0].key);
    assert.equal(line(), `1 / ${total} skills learned`);
    assert.equal(breakFoot(newSeason(sport), 'staff').next, 'skills');
    assert.equal(breakFoot(newSeason(sport), 'skills').next, 'gear');
  }
  const hoops = E.createGame(hoopsData, 'Skills', 'standard', 42);
  assert.equal(sportSkillsLine(hoops), null);
  assert.equal(sportSkillModel(hoops), null);
  assert.equal(sportSkillModel(null), null);
  assert.equal(hubPages(hoops, 'shop').find(p => p.view === 'skills').line, '5 / 13 moves known');
});

const nodeHtml = (html, key) =>
  html.match(new RegExp(`<button class="st-node[^"]*" id="skill-${key}"[\\s\\S]*?</button>`))[0];
const stateOf = (html, key) => nodeHtml(html, key).match(/class="st-node (\w+)/)[1];
const detailOf = html => html.match(/<div class="st-detail[\s\S]*?<!--\/detail-->/)[0];
test('the Skill tree page draws the sport’s tree: three lanes in its words, a badge a skill, and the selected skill’s effect', () => {
  for (const sport of SPORTS) {
    const { tree } = sport,
      s = newSeason(sport),
      html = skillTreeCard(s),
      entry = sportById(sport.id);
    assert.deepEqual(
      [...html.matchAll(/aria-labelledby="skill-branch-(\w+)"/g)].map(m => m[1]),
      Object.keys(tree),
    );
    // the lanes wear basketball's three lanes' colours, in order
    assert.deepEqual(
      [...html.matchAll(/<div class="st-lane" data-branch="(\w+)"/g)].map(m => m[1]),
      Object.keys(SKILL_TREE),
    );
    assert.doesNotMatch(html, /undefined|NaN|\{\{|sportSkills\.|skills\.(name|hint|branch)|shot\./);
    assert.doesNotMatch(
      html,
      /moves known|basic moves|Corner three|Hook shot|playbook/i,
      'nothing of basketball’s',
    );
    const total = treeNodes(tree).length;
    assert.ok(html.includes(`0</b> / ${total} skills learned`));
    assert.match(
      html,
      /<h3 id="skill-basics">Fundamentals<\/h3><p class="st-base-line">Practice lifts every attribute/,
    );
    for (const [b, nodes] of Object.entries(tree)) {
      assert.ok(html.includes(t(`${sport.id}.skills.branch.${b}`)));
      assert.ok(html.includes(t(`${sport.id}.skills.branchHint.${b}`)));
      nodes.forEach((n, i) => {
        const button = nodeHtml(html, n.key);
        assert.equal(stateOf(html, n.key), i ? 'locked' : 'open', n.key);
        assert.ok(button.includes(`ka-key-skills-${sport.id}-${n.key}`), `${n.key}: its own badge`);
        assert.ok(
          button.includes(
            `<span class="st-name">${t(`${sport.id}.skills.name.${n.key}`).replace('’', '’')}</span>`,
          ),
        );
      });
    }
    // every skill's panel says what it does and its effect, as the engine applies it
    for (const n of treeNodes(tree)) {
      selectSkill(n.key, s);
      assert.equal(selectedSkill(s), n.key);
      const panel = detailOf(skillTreeCard(s)),
        attr = t(`${entry.names}.attr.${n.attr}`);
      assert.ok(panel.includes(t(`${sport.id}.skills.hint.${n.key}`)), `${n.key}: what it does`);
      assert.match(panel, new RegExp(`${n.cost} tokens`));
      if (n.flair) {
        // a signature move's note is what the match does with it, in its own words
        const effect = t(`${sport.id}.skills.effect.${n.key}`);
        assert.ok(panel.includes(`<p class="st-note">${effect}</p>`), `${n.key}: its effect`);
        assert.ok(skillSheet(s).includes(effect), 'the phone’s sheet says it too');
        continue;
      }
      assert.match(
        panel,
        new RegExp(`<p class="st-note">\\+${n.boost} ${attr} for [^<]+, in every game</p>`),
      );
      for (const pos of n.pos)
        assert.ok(panel.includes(t(`${entry.names}.pos.${pos}`)), `${n.key}: names ${pos}`);
      assert.match(panel, new RegExp(`${n.cost} tokens`));
      assert.ok(skillSheet(s).includes(`+${n.boost} ${attr}`), 'the phone’s sheet says it too');
    }
    // learning the first skill of the first lane: its badge is ticked, the next is ready, the count moves
    const [first, second] = Object.values(tree)[0];
    selectSkill(first.key, s);
    assert.match(detailOf(skillTreeCard(s)), /data-hold="skill-unlock"/);
    skillModel(s).learn(s, first.key);
    const after = skillTreeCard(s);
    assert.equal(stateOf(after, first.key), 'owned');
    assert.match(nodeHtml(after, first.key), /st-mark check/);
    assert.equal(stateOf(after, second.key), 'open');
    assert.ok(after.includes(`1</b> / ${total} skills learned`));
    assert.match(detailOf(after), /class="st-state owned"/);
    // the arrow keys walk the sport's own tree
    const lanes = Object.values(tree);
    assert.equal(skillNeighbour(first.key, 'ArrowUp', 'up', s), second.key);
    assert.equal(skillNeighbour(first.key, 'ArrowRight', 'up', s), lanes[1][0].key);
    assert.equal(skillNeighbour(lanes[2].at(-1).key, 'ArrowUp', 'up', s), null);
    assert.equal(skillNeighbour('corner', 'ArrowUp', 'up', s), null, 'basketball’s move is not on it');
    selectSkill('corner', s);
    assert.notEqual(selectedSkill(s), 'corner');
  }
  assert.equal(skillNeighbour('corner', 'ArrowUp'), 'stepback', 'basketball’s tree, with no save handed in');
});
test('a skill’s badge is a shield in its lane’s colour with its own pictogram, in every state the tree shows', () => {
  for (const sport of SPORTS) {
    const seen = new Set();
    for (const n of treeNodes(sport.tree)) {
      const svg = skillBadgeSvg(sport.id, n.key, 'shooter');
      assert.match(svg, /^<svg class="ka ka-g-mv [^"]+" focusable="false" viewBox="0 0 200 200"/);
      assert.doesNotMatch(svg, /undefined|NaN/);
      const picture = svg.slice(svg.indexOf('</circle>'), svg.lastIndexOf('<path d="M54 16'));
      assert.ok((svg.match(/<path|<circle/g) ?? []).length > 9, `${n.key} has a pictogram`);
      seen.add(picture.length + svg.length);
      assert.notEqual(svg, skillBadgeSvg(sport.id, n.key, 'post'), 'the lane’s colour');
    }
    assert.ok(seen.size >= 6, `${sport.id}: the badges differ`);
  }
});

test('the profile shows a learned skill on the attribute it lifts and names it; the engine’s number is the page’s', () => {
  for (const sport of SPORTS) {
    const { tree } = sport,
      entry = sportById(sport.id),
      s = newSeason(sport),
      node = Object.values(tree)[0][0],
      p = s.players.find(x => x.pos === node.pos[0]),
      other = s.players.find(
        x =>
          !treeNodes(tree)
            .slice(0, 1)
            .some(n => n.pos.includes(x.pos)),
      );
    const row = () => attributeRows(entry, p, s).find(r => r.key === node.attr);
    const base = row().value;
    assert.equal(row().learned, 0);
    assert.deepEqual(playerSkills(s, p), []);
    assert.doesNotMatch(sportRatingsHtml(entry, p, s), /pa-up|pa-skills/);
    learnSkill(tree, s, node.key);
    assert.equal(row().value, Math.min(99, base + node.boost));
    assert.equal(row().learned, node.boost);
    assert.equal(
      row().value,
      sport.season.kangsTeam(s).players.find(x => x.id === p.id).attrs[node.attr],
      'the engine’s attribute',
    );
    const html = sportRatingsHtml(entry, p, s),
      attr = t(`${entry.names}.attr.${node.attr}`);
    assert.match(
      html,
      new RegExp(
        `<span class="pa-up">\\+${node.boost}<span class="sr-only"> from the skill tree</span></span>`,
      ),
    );
    assert.ok(
      html.includes(
        `<div class="pa-skills"><h3>Skill tree</h3><ul><li class="pa-skill"><b>${t(`${sport.id}.skills.name.${node.key}`)}</b> +${node.boost} ${attr}</li></ul></div>`,
      ),
    );
    assert.deepEqual(
      playerSkills(s, p).map(x => x.key),
      [node.key],
    );
    // a player the skill does not name, and a page with no save handed in, show nothing of it
    assert.doesNotMatch(sportRatingsHtml(entry, other, s), /pa-up|pa-skills/);
    assert.doesNotMatch(sportRatingsHtml(entry, p), /pa-up|pa-skills/);
    assert.equal(attributeRows(entry, p).find(r => r.key === node.attr).value, base);
    // at the cap the label says the points the player really plays with, not the skill's
    p.attrs[node.attr] = 99 - (p.skill - (p.skill0 ?? p.skill)) - 1;
    assert.equal(row().value, 99);
    assert.equal(row().learned, 1, `${sport.id}: one point to the cap`);
    assert.match(sportRatingsHtml(entry, p, s), /<span class="pa-up">\+1</);
  }
  assert.deepEqual(playerSkills(E.createGame(hoopsData, 'Skills', 'standard', 42), { pos: 'QB' }), []);
});

test('the decision trail names a learned skill in the sport’s words, in every language; basketball’s line is as it was', async () => {
  for (const { code } of LANGUAGES) {
    await setLanguage(code, { persist: false });
    for (const sport of SPORTS) {
      const s = newSeason(sport),
        key = Object.values(sport.tree)[2][0].key;
      learnSkill(sport.tree, s, key);
      const text = logText(s.log[0], s);
      assert.ok(text.includes(t(`${sport.id}.skills.name.${key}`)), `${code} ${sport.id}: ${text}`);
      assert.ok(text.includes('150'));
      assert.equal(logText(s.log[0]), text, 'with no save handed in too');
    }
  }
  await setLanguage('en', { persist: false });
  assert.equal(
    logText({ k: 'skillUnlock', p: { move: 'euro', cost: 150 }, text: 'x' }),
    'Unlocked Euro-step layup for 150 tokens.',
  );
  assert.equal(
    logText({ k: 'skillUnlock', p: { move: 'reads', cost: 150, sport: 'football' }, text: 'x' }),
    'Unlocked Reading the defense for 150 tokens.',
  );
  assert.equal(
    logText({ k: 'skillUnlock', p: { move: 'gone', cost: 1, sport: 'football' }, text: 'x' }),
    'Unlocked gone for 1 tokens.',
  );
});

test('Help has a Skill tree topic in both sports, with the tree’s own costs and effects', () => {
  const ctx = {
    keys: {},
    kbd: k => `<kbd>${k}</kbd>`,
    row: (caps, words) => `<div>${caps}<span>${words}</span></div>`,
    chips: list => list.map(([a, b]) => `<p><strong>${a}</strong><span>${b}</span></p>`).join(''),
  };
  for (const sport of SPORTS) {
    const { help, names } = sportById(sport.id);
    assert.ok(help.tabs.includes('skills'));
    assert.equal(t(help.tabName('skills')), 'Skill tree');
    const chapter = help.chapter('skills', {});
    assert.deepEqual(chapter, skillsChapter(sport.tree, names));
    const html = chapterHtml(chapter, ctx);
    assert.doesNotMatch(html, /undefined|NaN|\{\{|sportSkills\.|\.skills\./);
    const all = treeNodes(sport.tree);
    assert.ok(html.includes(`<strong>${all.length}</strong><span>skills in three lanes</span>`));
    assert.ok(
      html.includes(`<strong>${all.filter(n => n.flair).length}</strong><span>signature moves</span>`),
    );
    assert.match(html, /<strong>150–600<\/strong><span>tokens a skill<\/span>/);
    assert.match(html, /signature moves\. They add no attribute/);
    assert.match(html, /<strong>\+3–6<\/strong><span>points of one attribute<\/span>/);
    for (const n of treeNodes(sport.tree)) {
      const attr = t(`${names}.attr.${n.attr}`);
      if (n.flair) {
        const said = `<dt>${t(`${names}.skills.name.${n.key}`)}</dt><dd>${t(`${names}.skills.effect.${n.key}`)}</dd>`;
        assert.ok(html.includes(said), `${sport.id} ${n.key}`);
        continue;
      }
      assert.ok(
        html.includes(
          `<dt>${t(`${names}.skills.name.${n.key}`)}</dt><dd>+${n.boost} ${attr} for ${n.pos.join(', ')}, in every game</dd>`,
        ),
        `${sport.id} ${n.key}`,
      );
    }
    assert.match(html, /no preparation slot/);
  }
});

test('the trees’ strings: seven languages with the same keys and placeholders, applied, real translations, all used', async () => {
  const strings = read('../src/sports/skills.strings.json'),
    locales = ['en', 'es', 'zh', 'fr', 'ja', 'it', 'hi'],
    keys = Object.keys(strings.en),
    holes = text => [...text.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]).sort();
  assert.deepEqual(Object.keys(strings), locales);
  for (const locale of locales) {
    const pack = (await import(`../src/i18n/locales/${locale}.js`)).default;
    assert.deepEqual(Object.keys(strings[locale]), keys, `${locale} has the English keys`);
    for (const key of keys) {
      assert.match(key, /^(sportSkills|football\.skills|soccer\.skills)\./);
      assert.ok(!/[<>]/.test(strings[locale][key]), `${locale} ${key} has markup`);
      assert.deepEqual(holes(strings[locale][key]), holes(strings.en[key]), `${locale} ${key}`);
      assert.equal(
        key.split('.').reduce((o, k) => o?.[k], pack),
        strings[locale][key],
        `${locale} ${key} is applied`,
      );
    }
    assert.equal(pack.football.hidden.noSkills, undefined, 'the reason the page was hidden is gone');
    assert.equal(pack.soccer.hidden.noSkills, undefined);
    assert.equal(pack.football.skills && Object.keys(pack.sportSkills).length > 5, true);
    if (locale === 'en') continue;
    // (a few names are the same word in two languages: "Dribbling" in Italian, "Pass rush")
    const same = keys.filter(k => strings[locale][k] === strings.en[k]);
    // (and a few signature moves are known by one name everywhere: the elastico, the sombrero, la croqueta)
    assert.ok(same.length <= 6, `${locale} leaves in English: ${same.join(', ')}`);
  }
  // every skill and lane of each tree has its name and its line, and no key is left over
  const expected = [];
  for (const sport of SPORTS) {
    for (const b of Object.keys(sport.tree))
      expected.push(`${sport.id}.skills.branch.${b}`, `${sport.id}.skills.branchHint.${b}`);
    for (const key of keysOf(sport.tree))
      expected.push(`${sport.id}.skills.name.${key}`, `${sport.id}.skills.hint.${key}`);
    // a signature move says what the match does with it
    for (const n of flairNodes(sport.tree)) expected.push(`${sport.id}.skills.effect.${n.key}`);
  }
  assert.deepEqual(keys.filter(k => !k.startsWith('sportSkills.')).sort(), expected.sort());
  const source = ['../src/sportSkillsView.js', '../src/sports/skills.js', '../src/ui/views/sportProfile.js']
    .map(p => fs.readFileSync(new URL(p, import.meta.url), 'utf8'))
    .join('\n');
  const words = ['progressN', 'moreSoon', 'laneEnd', 'unlockedTitle', 'unlockedMsg']; // the model's `word(key)`
  for (const key of keys.filter(k => k.startsWith('sportSkills.')))
    assert.ok(source.includes(`'${key}'`) || words.includes(key.split('.')[1]), `${key} is used`);
  for (const word of words) assert.ok(has(`skills.${word}`), `${word} takes the place of basketball’s`);
});

test('the profile’s skill chips keep their own type inside the dialog: their rules start with .pa', () => {
  // the dialog's own `.modal-content li` (style.css) would win over a single class (css/roster-profile.css says so)
  const css = fs.readFileSync(new URL('../src/ui/css/sportpages.css', import.meta.url), 'utf8'),
    selectors = [...css.matchAll(/^([^\n{}]*\.pa-skill\b(?!s)[^\n{}]*)\{/gm)].map(m => m[1].trim());
  assert.ok(selectors.length >= 2);
  for (const sel of selectors) assert.match(sel, /^\.pa \.pa-skill\b/, sel);
});
