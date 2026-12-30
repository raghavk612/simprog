// Soccer's squad pictures (src/sports/soccer/squad.js, squadParts.js, cardPortrait.js, ui/squad.js, ui/squadMotion.js
// `plan`, and what views/pregame.js and the Roster's board draw from them): a starter's marks, the links between
// neighbours, where a card stands on Game day's pitch, the formations to choose from, the portrait's adapter, and
// which cards move when a picture is drawn again. The pages in the browser are scripts/e2e/soccerSquad.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { TACTICS } from '../src/sports/soccer/tactics.js';
import { depthChart, kangsTeam, kickoffOf, planOf, SPEC } from '../src/sports/soccer/season.js';
import {
  READY,
  READY_MOST,
  FORM_GAMES,
  PITCH,
  readyOf,
  kickoffSquad,
  linksOf,
  squadLinks,
  strongOf,
  formOf,
  spotAt,
  glyphOf,
  formationsOf,
  boardSquad,
} from '../src/sports/soccer/squad.js';
import { squadOf } from '../src/sports/soccer/ui/squad.js';
import { glyphHtml, linksHtml, pipsHtml } from '../src/sports/soccer/squadParts.js';
import { formHtml } from '../src/sports/soccer/ui/views/formGuide.js';
import { createPortraits, portraitMarkup } from '../src/sports/soccer/cardPortrait.js';
import { plan } from '../src/sports/soccer/ui/squadMotion.js';
import { pregameHtml } from '../src/sports/soccer/ui/views/pregame.js';
import { nextGameOf, elevenOf, setPlanOf } from '../src/sports/soccer/ui/adapters.js';
import { chartRating } from '../src/sports/soccer/screens.js';
import { pitchBoardHtml } from '../src/ui/views/pitchBoard.js';
import { t } from '../src/i18n/index.js';
import { lazySaves } from './fixtures/lazySaves.mjs';

const soccer = lazySaves('soccer'),
  football = lazySaves('football'),
  entry = sportById('soccer');
const FORMATIONS = Object.keys(TACTICS.formation);
const avatar = (p, px = 0) => `<i data-avatar="${p.id}" data-px="${px}"></i>`;
const count = (html, piece) => html.split(piece).length - 1;
const base = {
  t,
  up: text => text.toUpperCase(),
  n: (value, digits = 0) => Number(value).toFixed(digits),
  portrait: (p, px) => avatar(p, px),
};

test('a starter’s marks: in his position, fresh, in good spirits, three at most', () => {
  // Arrange
  const ready = { pos: 'CB', energy: READY.energy, morale: READY.morale },
    spent = { pos: 'CB', energy: READY.energy - 1, morale: READY.morale - 1 };
  // Act + Assert
  assert.deepEqual(readyOf(ready, 'CB'), { fit: true, fresh: true, spirits: true, points: READY_MOST });
  assert.deepEqual(readyOf(ready, 'ST'), { fit: false, fresh: true, spirits: true, points: 2 });
  assert.deepEqual(readyOf(spent, 'ST'), { fit: false, fresh: false, spirits: false, points: 0 });
  assert.equal(
    readyOf({ pos: 'GK' }, 'GK').points,
    1,
    'a player with no energy or morale yet has only his place',
  );
});

test('the marks read a player as the engine takes him into the match, so a team in high chemistry has strong links', () => {
  // Arrange: four weeks in, the week's energy is low on the save and the team's chemistry is high
  const s = soccer.mid,
    squad = squadOf(s),
    atKickoff = kickoffSquad(s),
    engine = new Map(kangsTeam(s).players.map(p => [p.id, p]));
  // Assert: the same numbers the engine plays with
  for (const p of s.players) {
    assert.deepEqual(kickoffOf(s, p), {
      energy: atKickoff.get(p.id).energy,
      morale: atKickoff.get(p.id).morale,
    });
    if (engine.has(p.id)) {
      assert.equal(engine.get(p.id).energy, atKickoff.get(p.id).energy, p.name);
      assert.equal(engine.get(p.id).morale, atKickoff.get(p.id).morale, p.name);
    }
  }
  assert.ok(s.chemistry >= 90, `chemistry ${s.chemistry}`);
  assert.ok(
    squad.strong > squad.links.length / 2,
    `${squad.strong} of ${squad.links.length} links are strong at chemistry ${squad.chemistry}`,
  );
  assert.equal(boardSquad({ ...s, depth: depthChart(s) }).strong, squad.strong, 'the board agrees');
  // a starter the week has emptied loses his mark; chemistry lifts a low morale over the line
  const low = structuredClone(s),
    one = low.players.find(p => p.id === squad.players[0].id);
  Object.assign(one, { energy: 15, morale: READY.morale - 5 });
  const after = readyOf(kickoffSquad(low).get(one.id), squad.players[0].role);
  assert.equal(after.fresh, false);
  assert.equal(after.spirits, true, 'the team’s chemistry carries him');
  assert.equal(readyOf(kickoffSquad({ ...low, chemistry: 20 }).get(one.id), one.pos).spirits, false);
});

test('every formation links each player to a neighbour, never across a team-mate, and the keeper only to his backs', () => {
  for (const formation of FORMATIONS) {
    // Act
    const links = linksOf(formation),
      slots = TACTICS.formation[formation].slots,
      linked = new Set(links.flat());
    // Assert
    assert.equal(linked.size, slots.length, `${formation}: everyone has a link`);
    assert.ok(links.length >= 14 && links.length <= 24, `${formation}: ${links.length} links`);
    assert.ok(
      links.every(([i, j]) => i < j),
      `${formation}: each pair once`,
    );
    for (const [i, j] of links.filter(([i]) => i === 0))
      assert.ok(
        ['CB', 'FB'].includes(slots[j].role),
        `${formation}: the keeper links to ${slots[j].role} ${i}`,
      );
    assert.equal(linksOf(formation), links, 'worked out once');
  }
  assert.throws(() => linksOf('f999'), /unknown formation/);
});

test('a link is as strong as the less ready of its two players, and one to an empty place is left out', () => {
  // Arrange
  const s = structuredClone(soccer.mid);
  for (const p of s.players) Object.assign(p, { energy: 90, morale: 80 });
  const depth = depthChart(s),
    byId = new Map(s.players.map(p => [p.id, p]));
  // Act
  const all = squadLinks(depth.formation, depth.slots, byId);
  byId.get(depth.slots[0]).energy = 10; // the keeper is spent
  const tired = squadLinks(depth.formation, depth.slots, byId),
    short = squadLinks(depth.formation, [null, ...depth.slots.slice(1)], byId);
  // Assert
  assert.equal(strongOf(all), all.length, 'a fit, fresh, happy eleven is all strong');
  assert.equal(all.length, linksOf(depth.formation).length);
  const keepers = tired.filter(link => link.a === depth.slots[0]);
  assert.ok(
    keepers.length >= 2 && keepers.every(link => link.level === 'fair'),
    'the keeper’s links are fair',
  );
  assert.equal(strongOf(tired), all.length - keepers.length);
  assert.equal(short.length, all.length - keepers.length, 'nobody in goal: his links are gone');
  assert.deepEqual(Object.keys(all[0]).sort(), ['a', 'b', 'from', 'level', 'to']);
});

test('the form guide is the last five results, the oldest first, a draw a draw', () => {
  // Arrange
  const results = [
    { won: true },
    { won: false, tied: true },
    { won: false },
    { won: true },
    { won: true },
    { won: false },
  ];
  // Act + Assert
  assert.deepEqual(formOf({ results }), ['D', 'L', 'W', 'W', 'L']);
  assert.equal(formOf({ results }).length, FORM_GAMES);
  assert.deepEqual(formOf({}), []);
});

test('on Game day’s pitch, lying or standing, no card of any formation lies over another or off the grass', () => {
  for (const formation of FORMATIONS)
    for (const way of ['lying', 'standing']) {
      // Arrange
      const { height, card } = PITCH[way],
        [w, h] = card,
        at = TACTICS.formation[formation].slots.map(slot => {
          const { x, y } = spotAt(slot)[way];
          return [x, (y * height) / 100]; // both in hundredths of the pitch's width
        });
      // Act
      const off = at.filter(
          ([x, y]) => x - w / 2 < 0 || x + w / 2 > 100 || y - h / 2 < 0 || y + h / 2 > height,
        ),
        over = at.flatMap((a, i) =>
          at.slice(i + 1).filter(b => Math.abs(a[0] - b[0]) < w && Math.abs(a[1] - b[1]) < h),
        );
      // Assert
      assert.deepEqual(off, [], `${formation} ${way}: off the pitch`);
      assert.deepEqual(over, [], `${formation} ${way}: one over another`);
    }
  // the keeper is at the left of a lying pitch and at the foot of a standing one, the striker opposite
  const keeper = spotAt(TACTICS.formation.f433.slots[0]),
    striker = spotAt(TACTICS.formation.f433.slots[10]);
  assert.ok(keeper.lying.x < 15 && striker.lying.x > 85);
  assert.ok(keeper.standing.y > 85 && striker.standing.y < 15);
  assert.equal(keeper.lying.y, 50);
});

test('the formations to choose from: the plan’s five, the one in use on, each with eleven dots', () => {
  // Arrange
  const s = structuredClone(soccer.mid);
  // Act
  const list = formationsOf(s);
  // Assert
  assert.deepEqual(
    list.map(f => f.key),
    FORMATIONS,
  );
  assert.deepEqual(
    list.filter(f => f.on).map(f => f.label),
    [TACTICS.formation[planOf(s).formation].label],
  );
  for (const f of list) {
    assert.equal(f.dots.length, 11);
    assert.ok(f.dots.every(d => d.x >= 0 && d.x <= 100 && d.y >= 0 && d.y <= 100));
    assert.deepEqual(f.dots, glyphOf(f.key));
  }
  assert.equal(glyphOf('f442')[0].y, 92, 'the keeper at the foot');
});

test('Game day’s squad: eleven cards with their figures, the links, the chemistry and the form; null when nobody can be picked', () => {
  // Arrange
  const s = structuredClone(soccer.mid);
  // Act
  const squad = squadOf(s),
    eleven = elevenOf(s);
  // Assert
  assert.equal(squad.players.length, 11);
  assert.deepEqual(
    squad.players.map(p => [p.id, p.label, p.role, p.fit]),
    eleven.players.map(p => [p.id, p.label, p.role, p.fit]),
    'the same eleven the page had',
  );
  for (const p of squad.players) {
    assert.ok(Number.isInteger(p.ovr) && ['legend', 'elite', 'gold', 'silver', 'bronze'].includes(p.tier));
    assert.equal(
      p.player,
      s.players.find(x => x.id === p.id),
    );
    assert.ok(p.ready.points >= 0 && p.ready.points <= READY_MOST);
    assert.deepEqual(Object.keys(p.spot), ['lying', 'standing']);
  }
  assert.equal(squad.chemistry, Math.round(s.chemistry));
  assert.equal(squad.bench, eleven.bench);
  assert.equal(squad.strong, strongOf(squad.links));
  assert.deepEqual(squad.form, formOf(s));
  for (const p of s.players) p.injury = 3;
  assert.equal(squadOf(s), null);
});

test('the board’s squad is of the eleven the save holds, and locks during a match', () => {
  // Arrange
  const s = structuredClone(soccer.mid);
  // Act
  const squad = boardSquad(s),
    live = boardSquad(soccer.live),
    none = boardSquad({ ...s, depth: null });
  // Assert
  assert.equal(squad.ready.size, 11);
  assert.equal(squad.links.length, linksOf(s.depth.formation).length);
  assert.equal(squad.locked, false);
  assert.equal(live.locked, true);
  assert.deepEqual([none.links, none.ready.size, none.formations.length], [[], 0, FORMATIONS.length]);
});

test('the parts: a diagram’s dots, the links as lines by level, the marks as pips, the form as letters with its words', () => {
  // Arrange
  const links = [
    { from: { x: 4, y: 50 }, to: { x: 18, y: 36 }, level: 'strong' },
    { from: { x: 18, y: 36 }, to: { x: 18, y: 64 }, level: 'weak' },
  ];
  const words = {
    label: 'Form',
    W: 'Win',
    D: 'Draw',
    L: 'Loss',
    none: 'no matches yet',
    letters: { W: 'W', D: 'D', L: 'L' },
  };
  // Act
  const glyph = glyphHtml(glyphOf('f352')),
    lines = linksHtml(links, at => ({ x: at.x, y: at.y }), 'mine'),
    pips = pipsHtml(2),
    form = formHtml(['W', 'D', 'L'], words),
    empty = formHtml([], words);
  // Assert
  assert.equal(count(glyph, '<circle'), 11);
  assert.match(glyph, /aria-hidden="true"/);
  assert.match(lines, /class="sq-links mine"/);
  assert.match(lines, /data-level="strong" x1="4" y1="50" x2="18" y2="36"/);
  assert.equal(count(lines, '<line'), 2);
  assert.equal(count(pips, 'class="on"'), 2);
  assert.equal(count(pips, '<i'), READY_MOST);
  assert.match(form, /role="img" aria-label="Form: Win, Draw, Loss"/);
  assert.equal(count(form, 'class="sq-res"'), 3);
  assert.match(empty, /aria-label="Form: no matches yet"/);
});

test('Game day with its squad: the readout, shield cards with overall, tier, portrait and marks, both sets of links', () => {
  // Arrange
  const s = structuredClone(soccer.mid),
    squad = { ...squadOf(s), rating: chartRating(s) };
  // Act
  const markup = pregameHtml(base, {
    game: nextGameOf(s, { name: 'Lake Washington' }),
    plan: planOf(s),
    eleven: elevenOf(s),
    squad,
  });
  // Assert
  assert.ok(!/NaN|undefined|\[object/.test(markup));
  assert.equal(count(markup, '<li class="scp-spot'), 11);
  assert.equal(count(markup, 'class="sq-card" data-sq-move data-tier="'), 11);
  assert.equal(count(markup, '<b class="sq-ovr">'), 11);
  assert.equal(count(markup, 'data-avatar='), 11, 'each card has the host’s portrait');
  assert.equal(count(markup, 'class="sq-pips"'), 11);
  assert.match(markup, /class="sq-links sq-links-lying"/);
  assert.match(markup, /class="sq-links sq-links-standing"/);
  assert.equal(count(markup, '<line class="sq-link"'), squad.links.length * 2);
  assert.match(markup, /<dt>Team rating<\/dt>/);
  assert.match(markup, new RegExp(`<dt>Chemistry</dt><dd><b class="sq-big">${squad.chemistry}</b>`));
  assert.match(markup, new RegExp(`${squad.strong} of ${squad.links.length} strong`));
  assert.match(markup, /class="fbp-matchup sq-hero"/);
  assert.match(markup, /aria-label="Form: /);
  assert.equal(count(markup, 'class="primary'), 1, 'one purple button');
  assert.equal(count(markup, 'class="sq-glyph"'), FORMATIONS.length, 'each formation chip has its diagram');
  assert.match(markup, /\d+ [^<]+, [^<]+, \d+ overall, \d of 3 marks</, 'a card is said once, in full');
  // without a squad (a host that has only the eleven) the cards are plain and nothing is missing
  const plain = pregameHtml(base, {
    game: nextGameOf(s, { name: 'Lake Washington' }),
    plan: planOf(s),
    eleven: elevenOf(s),
  });
  assert.ok(!/NaN|undefined|\[object/.test(plain));
  assert.equal(count(plain, 'class="sq-card sq-plain"'), 11);
  assert.ok(!plain.includes('sq-readout') && !plain.includes('sq-ovr'));
});

test('the Roster’s board with a squad: formation chips, chemistry and links, marks on the eleven only; off during a match', () => {
  // Arrange
  const s = structuredClone(soccer.mid);
  // Act
  const html = pitchBoardHtml(s, entry, { avatar }),
    pitch = html.slice(html.indexOf('class="pt-pitch'), html.indexOf('class="pt-side')),
    live = pitchBoardHtml(soccer.live, entry, { avatar });
  // Assert
  assert.match(html, /class="pt-board pt-sq"/);
  assert.equal(count(html, 'data-action="roster-formation"'), FORMATIONS.length);
  assert.match(html, /data-action="roster-formation" data-key="f442" aria-pressed="true">/);
  assert.match(html, /role="group" aria-label="Formation"/);
  assert.match(pitch, /data-sq-scene="board" data-formation="f442"/);
  assert.equal(count(pitch, 'data-sq-id="'), 11);
  assert.equal(count(pitch, 'class="sq-pips"'), 11 - count(pitch, 'pt-p pt-out'));
  assert.equal(
    count(html.slice(html.indexOf('class="pt-side')), 'class="sq-pips"'),
    0,
    'the bench has no marks',
  );
  assert.equal(count(pitch, '<line class="sq-link"'), linksOf('f442').length);
  assert.match(html, /<dt>Chemistry<\/dt><dd>\d+<\/dd>/);
  assert.equal(
    count(html, 'data-sq-portrait="soccer|'),
    s.players.length,
    'every card’s portrait is a holder',
  );
  assert.equal(
    count(live, 'data-action="roster-formation"'),
    count(live, 'aria-pressed="true" disabled') + count(live, 'aria-pressed="false" disabled'),
  );
  // another sport's board (none asks for one today) and football's chart draw no squad
  const plain = pitchBoardHtml(
    s,
    { ...entry, roster: { ...entry.roster, squad: undefined, portrait: undefined } },
    { avatar },
  );
  assert.ok(!plain.includes('pt-sq') && !plain.includes('roster-formation') && !plain.includes('sq-pips'));
  assert.equal(sportById('football').roster.squad, undefined);
  assert.ok(football.mid.players.length > 0);
});

test('a formation chosen on the board is the plan’s, and the eleven picked again in it is the board’s', () => {
  // Arrange
  const s = structuredClone(soccer.mid);
  // Act: what the board's action does (ui/squadPage.js)
  setPlanOf(s, 'formation', 'f352');
  SPEC.refresh(s);
  const html = pitchBoardHtml(s, entry, { avatar });
  // Assert
  assert.equal(s.depth.formation, 'f352');
  assert.match(html, /<b class="pt-shape">3-5-2<\/b>/);
  assert.match(html, /data-key="f352" aria-pressed="true"/);
  assert.ok(!html.includes('dc-stale'), 'the eleven is not out of date');
});

test('the portrait’s adapter: the drawn face until the module draws one, then the designed one, kept for the next page', async () => {
  // Arrange: a page of two holders, and a module that draws one of the two
  const player = { id: 7, name: 'Ada Stone' },
    other = { id: 9, name: 'Bo Reed' },
    calls = [];
  const portraits = createPortraits({
    load: async () => ({
      renderPortrait: (sport, p, options) => {
        calls.push([sport, p.id, options.size]);
        if (p.id === 9) throw new Error('no WebGL');
        return 'data:image/png;base64,AAAA';
      },
    }),
  });
  const holder = markup => {
    const key = /data-sq-portrait="([^"]+)"/.exec(markup)[1],
      attrs = new Map([['data-sq-portrait', key]]);
    return {
      innerHTML: markup,
      isConnected: true,
      getAttribute: name => attrs.get(name) ?? null,
      setAttribute: (name, value) => attrs.set(name, value),
      drawn: () => attrs.has('data-sq-drawn'),
    };
  };
  const first = portraits.html('soccer', player, 48, avatar, 'home'),
    holders = [holder(first), holder(portraits.html('soccer', other, 48, avatar, 'home'))],
    root = { querySelectorAll: () => holders.filter(h => !h.drawn()) },
    byId = id => [player, other].find(p => String(p.id) === id);
  // Act
  const filled = await portraits.hydrate(root, byId),
    again = portraits.html('soccer', player, 48, avatar, 'home'),
    away = portraits.html('soccer', player, 48, avatar, 'away');
  // Assert
  assert.match(first, /^<span class="sq-portrait" data-sq-portrait="soccer\|7\|48\|home"><i data-avatar="7"/);
  assert.equal(filled, 1);
  assert.deepEqual(calls, [
    ['soccer', 7, 48],
    ['soccer', 9, 48],
  ]);
  assert.match(holders[0].innerHTML, /^<img src="data:image\/png;base64,AAAA" alt=""/);
  assert.ok(!holders[1].drawn(), 'the one that failed keeps its drawn face');
  assert.match(again, /data-sq-drawn><img src="data:image/, 'the next page has the designed one at once');
  assert.match(away, /data-avatar="7"/, 'another kit is another portrait');
  // no module (today's build, and node): nothing is filled, nothing throws
  const none = createPortraits({ load: async () => null });
  assert.equal(
    await none.hydrate({ querySelectorAll: () => [holder(none.html('soccer', player, 48, avatar))] }, byId),
    0,
  );
  const broken = createPortraits({
    load: async () => {
      throw new Error('chunk failed');
    },
  });
  assert.equal(await broken.hydrate({ querySelectorAll: () => [holder(first)] }, byId), 0);
  assert.equal(
    await createPortraits().hydrate({ querySelectorAll: () => [holder(first)] }, byId),
    0,
    'the module is not in this tree',
  );
});

test('what the module gives is read as markup, an address, a canvas, an element or an object; anything else is nothing', () => {
  assert.equal(portraitMarkup('<svg></svg>'), '<svg></svg>');
  assert.match(portraitMarkup('/p/7.png'), /^<img src="\/p\/7.png"/);
  assert.match(portraitMarkup({ toDataURL: () => 'data:x' }), /src="data:x"/);
  assert.equal(portraitMarkup({ outerHTML: '<canvas></canvas>' }), '<canvas></canvas>');
  assert.equal(portraitMarkup({ html: '<b></b>' }), '<b></b>');
  assert.match(portraitMarkup({ url: 'a"b' }), /src="a&#34;b"/);
  for (const nothing of [null, undefined, '', 0, {}, { src: '' }])
    assert.equal(portraitMarkup(nothing), null);
});

test('which cards move: all rise when a picture opens, those with a new place slide, a newcomer fades in, a resize moves nothing', () => {
  // Arrange
  const at = pairs => new Map(pairs.map(([id, x, y]) => [id, { x, y }])),
    before = {
      scene: 'pregame',
      width: 600,
      at: at([
        ['1', 10, 50],
        ['2', 100, 20],
        ['3', 100, 80],
      ]),
    },
    moved = {
      scene: 'pregame',
      width: 600,
      at: at([
        ['1', 10, 50],
        ['2', 160, 20],
        ['4', 100, 80],
      ]),
    };
  // Act
  const open = plan(null, before),
    other = plan({ ...before, scene: 'board' }, before),
    move = plan(before, moved),
    still = plan(before, before),
    resized = plan(before, { ...moved, width: 400 }),
    empty = plan(before, { scene: 'pregame', width: 600, at: new Map() });
  // Assert
  assert.equal(open.kind, 'open');
  assert.deepEqual(open.cards, [
    { id: '1', order: 0 },
    { id: '2', order: 1 },
    { id: '3', order: 2 },
  ]);
  assert.equal(other.kind, 'open', 'another picture opens too');
  assert.equal(move.kind, 'move');
  assert.deepEqual(move.cards, [{ id: '2', from: { dx: -60, dy: 0 } }, { id: '4' }]);
  assert.deepEqual([still.kind, resized.kind, empty.kind], ['still', 'still', 'still']);
});
