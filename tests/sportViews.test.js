// Another sport's coaching pages as markup (football: docs/multisport/screens.md): the depth chart, Full stats, the
// profile's pieces, the Standings' W-L-T table and leaders, Prep's board, the hubs without the pages football does not
// have, and a past game's dialog. The season's own figures are tests/sportScreens.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { depthChartHtml, chartOrder, chartTools } from '../src/ui/views/depthChart.js';
import { statsTableHtml, statRows, sportLeadersModel, sportLeadersHtml } from '../src/ui/views/sportStats.js';
import { sportResultHtml } from '../src/ui/views/sportResult.js';
import { profileHtml } from '../src/ui/views/profile.js';
import { playerCardHtml } from '../src/ui/views/playerCard.js';
import { leagueModel, leagueTableHtml, trophyModel } from '../src/ui/views/standings.js';
import { boardModel, boardHtml, sessionName } from '../src/ui/views/prepBoard.js';
import { tryoutCards, needsHtml } from '../src/ui/views/tryouts.js';
import { hubPages } from '../src/ui/views/sectionHub.js';
import { gradeWatchModel } from '../src/ui/views/gradeWatch.js';
import { trailRows, railModel, gameTiles } from '../src/ui/seasonModel.js';
import { openWord } from '../src/ui/views/gameTile.js';
import { stripHtml, trailHtml } from '../src/ui/views/journal.js';
import { headModel, headChips } from '../src/ui/pageHead.js';
import { standingsRows } from '../src/ui/lists.js';
import { breakFoot, nowText, nextStepKey } from '../src/ui/nav.js';
import { homePanels, homeHtml } from '../src/ui/views/hub.js';
import { sectionHubHtml } from '../src/ui/views/sectionHub.js';
import { sportArt } from '../src/ui/views/sportArt.js';
import { tickerModel } from '../src/ui/views/ticker.js';
import { scoreValues } from '../src/ui/navMotion.js';
import { recordText, recordParams } from '../src/ui/record.js';
import { recordOf } from '../src/sports/screens.js';
import { lastGame, seasonOver } from '../src/ui/sportGameDay.js';
import { t } from '../src/i18n/index.js';
import { logText } from '../src/narrative.js';
import { matchRating } from '../src/sports/season.js';
import { buildSaves, buildSportSaves } from '../scripts/fixtures.mjs';

const root = new URL('..', import.meta.url).pathname;
const football = buildSportSaves(root, 'football'),
  hoops = buildSaves(root),
  entry = sportById('football');
const avatar = (p, px = 0) => `<i data-avatar="${p.id}" data-px="${px}"></i>`;
const count = (html, piece) => html.split(piece).length - 1;
const clean = html =>
  assert.ok(!/NaN|undefined|\[object/.test(html), 'no NaN, undefined or object in the markup');
const tie = save => {
  // the last game told again as a tie: the result, the record and both schools' rows
  const s = structuredClone(save),
    last = s.results.at(-1),
    you = s.standings['Lake Washington'],
    them = s.standings[last.opponent];
  if (last.won) (s.wins--, you.w--, them.l--);
  else (s.losses--, you.l--, them.w--);
  Object.assign(last, { won: false, tied: true, away: last.home });
  s.ties = 1;
  you.t = them.t = 1;
  return s;
};

test('the depth chart: three groups, a row a slot, each player one button that opens his profile', () => {
  const html = depthChartHtml(football.mid, entry, { avatar });
  clean(html);
  assert.equal(count(html, 'class="dc-unit '), 3);
  assert.equal(count(html, '<th scope="row"'), 25, 'eleven, eleven and three slots');
  assert.equal(count(html, 'dc-p dc-first'), 25);
  assert.match(html, /30 \/ 40 roster spots/);
  assert.match(html, /data-action="auto-lineup"/);
  assert.ok(!html.includes('data-action="rv-card"'), 'nothing of basketball’s court');
  for (const m of html.matchAll(/<button class="dc-p[^>]*>/g)) {
    assert.match(m[0], /data-action="player" data-id="\d+"/);
    assert.match(m[0], /aria-label="[^"]+ overall[^"]*Opens profile"/);
  }
  assert.match(html, /Quarterback/);
  assert.match(html, /Kick returner/);
});

test('the chart says when it is out of date, marks who cannot play, and locks during a game', () => {
  const s = structuredClone(football.mid),
    qb = s.players.find(p => p.id === s.depth.off[0]);
  assert.equal(chartTools(s, entry).stale, false);
  qb.injury = 2;
  s.captain = qb.id;
  const html = depthChartHtml(s, entry, { avatar });
  assert.equal(chartTools(s, entry).stale, true);
  assert.match(html, /class="notice dc-stale"/);
  assert.equal(count(html, 'dc-first dc-out'), 1, 'the hurt quarterback, in his slot and nowhere else');
  assert.match(html, new RegExp(`aria-label="${qb.name}[^"]*, captain[^"]*, Injured`));
  const live = depthChartHtml(football.live, entry, { avatar });
  assert.match(live, /class="dc dc-locked"/);
  assert.match(live, /data-action="auto-lineup" disabled aria-describedby="dc-best-why"/);
  assert.ok(!live.includes('dc-stale'));
  assert.match(depthChartHtml(football.finished, entry, { avatar }), /id="dc-best-why">The season is over/);
});

test('a player the chart has no place for is said to be off it, never a string he is not on', () => {
  const s = structuredClone(football.mid),
    qb = s.players.find(p => p.id === s.depth.off[0]),
    top = Math.max(...s.players.map(p => p.id));
  for (let i = 1; i <= 3; i++) s.players.push({ ...structuredClone(qb), id: top + i, name: `Extra Qb${i}` });
  const html = depthChartHtml(s, entry, { avatar }),
    rest = html.slice(html.indexOf('class="dc-rest"'));
  const off = entry.roster.chart(s).rest;
  assert.ok(off.length >= 1, 'three more quarterbacks than the chart has room for');
  const labels = [...rest.matchAll(/<button class="dc-p[^>]*aria-label="([^"]+)"/g)].map(m => m[1]);
  assert.equal(labels.length, off.length);
  for (const label of labels) {
    assert.match(label, /, not on the depth chart,/);
    assert.doesNotMatch(label, /string/);
  }
  assert.match(
    html.slice(0, html.indexOf('class="dc-rest"')),
    /, 3rd string,/,
    'the chart’s own still say theirs',
  );
});

test('a player whose surname another of the squad has carries what tells him apart, for a phone’s later strings', () => {
  // Arrange: a starter and two players who start nowhere share a surname; everyone else's is his own
  const s = structuredClone(football.mid),
    d = s.depth,
    starting = new Set([...d.off, ...d.def, d.k, d.p, d.kr]),
    starter = s.players.find(p => p.id === d.off[0]),
    [isaiah, ivan] = s.players.filter(p => !starting.has(p.id));
  for (const [i, p] of s.players.entries()) p.name = `Kai Player${i}`;
  starter.name = 'Tobias Chen';
  isaiah.name = 'Isaiah Chen';
  ivan.name = 'Ivan Chen';

  // Act
  const html = depthChartHtml(s, entry, { avatar }),
    plates = id =>
      [...html.matchAll(/<button class="dc-p[^"]*" data-action="player" data-id="(\d+)"[\s\S]*?<\/button>/g)]
        .filter(m => m[1] === String(id))
        .map(m => m[0]);

  // Assert
  const chens = [
    [starter, 'T.'],
    [isaiah, 'Is.'],
    [ivan, 'Iv.'],
  ].map(([p, tell]) => ({ p, tell, own: plates(p.id) }));
  for (const { p, tell, own } of chens) {
    assert.ok(own.length > 0, `${p.name} is on the chart`);
    for (const plate of own) {
      assert.match(plate, new RegExp(`<span class="dc-tell">${tell.replace('.', '\\.')}</span>`), p.name);
      assert.match(plate, /<b>Chen<\/b>/, 'his surname as it was');
    }
  }
  assert.equal(
    count(html, 'class="dc-tell"'),
    chens.reduce((n, c) => n + c.own.length, 0),
    'nobody else, whose surname is his own',
  );
});

test('a group with a third string is marked deep, for the laptop layout gives it the whole row (sportpages.full.css)', () => {
  // Arrange: two more quarterbacks put a third string under the one quarterback's slot
  const s = structuredClone(football.mid),
    qb = s.players.find(p => p.id === s.depth.off[0]),
    top = Math.max(...s.players.map(p => p.id));
  const before = depthChartHtml(s, entry, { avatar });
  for (let i = 1; i <= 2; i++) s.players.push({ ...structuredClone(qb), id: top + i, name: `Extra Qb${i}` });

  // Act
  const html = depthChartHtml(s, entry, { avatar });

  // Assert
  assert.equal(count(before, 'dc-deep'), 0, 'two strings in every group');
  assert.match(html, /<section class="dc-unit dc-offense dc-deep"[^>]*>[\s\S]*?style="--dc-strings:3"/);
  assert.equal(count(html, 'dc-deep'), 1, 'the defense and the special teams still show two');
});

test('profiles flip down the chart: every player once, the starting quarterback first', () => {
  const order = chartOrder(football.mid, entry);
  assert.equal(order[0], football.mid.depth.off[0]);
  assert.equal(new Set(order).size, order.length);
  assert.deepEqual(
    [...order].sort((a, b) => a - b),
    football.mid.players.map(p => p.id).sort((a, b) => a - b),
  );
});

test('Full stats: football’s columns under their groups, a new season all dashes, a header sorts', () => {
  const ctx = { avatar, captain: () => '', sort: null, team: 'JV', record: '1–3–0' },
    fresh = statsTableHtml(football.new, entry, ctx),
    mid = statsTableHtml(football.mid, entry, ctx);
  clean(fresh);
  clean(mid);
  for (const group of ['Passing', 'Rushing', 'Receiving', 'Defense', 'Kicking'])
    assert.match(mid, new RegExp(`<th scope="colgroup" colspan="\\d">${group}</th>`));
  assert.ok(!/PPG|RPG|APG|class="est"/.test(mid), 'no basketball column and no estimate');
  assert.equal(
    count(fresh, '<tr class='),
    football.new.players.length + 1,
    'a row a player, under the groups’',
  );
  assert.equal(
    count(fresh, 'ss-zero'),
    football.new.players.length * 17,
    'every figure of a new season is a dash',
  );
  const qb = football.mid.players.find(p => p.id === football.mid.depth.off[0]);
  assert.match(mid, new RegExp(`${qb.stats.cmp}/${qb.stats.att}`));
  const byRush = statRows(football.mid, entry, { key: 'rushYds', dir: 'desc' });
  assert.equal(byRush[0].pos, 'RB');
  assert.deepEqual(
    statRows(football.mid, entry, { key: 'ppg', dir: 'desc' }),
    football.mid.players,
    'a basketball column left in the store sorts nothing',
  );
});

test('Full stats bolds a column’s best, and a figure where less is better is never bold for being the most', () => {
  const s = structuredClone(football.mid),
    qb = s.players.find(p => p.id === s.depth.off[0]),
    ctx = { avatar, captain: () => '', sort: null, team: 'JV', record: '' };
  qb.stats.int = 997; // more interceptions thrown than anybody
  qb.stats.passYds = 9876; // and more passing yards
  const html = statsTableHtml(s, entry, ctx);
  assert.deepEqual(entry.stats.lower, ['int']);
  assert.match(html, /<b>9,876<\/b>/, 'the most passing yards are bold');
  assert.ok(html.includes('>997<'), 'the interceptions are shown');
  assert.ok(!html.includes('<b>997</b>'), 'the most interceptions thrown are not the team’s best');
});

test('the profile and the card: football’s position, attributes and counted figures; basketball’s keep their own', () => {
  const s = football.mid,
    qb = s.players.find(p => p.id === s.depth.off[0]),
    html = profileHtml(qb, { state: s, avatar }, { index: 0, total: 30 });
  clean(html);
  assert.match(html, /Quarterback/);
  assert.equal(count(html, 'class="pf-vital pa-row'), 10);
  assert.equal(count(html, 'pa-row pa-key'), 3);
  assert.ok(!html.includes('pf-hex'), 'no ratings hexagon');
  assert.match(html, new RegExp(`data-count="${qb.stats.passYds}"`));
  assert.ok(!/PPG|FG%/.test(html));
  assert.match(
    profileHtml(football.new.players[0], { state: football.new, avatar }, { index: 0, total: 30 }),
    /No games played yet/,
  );
  const card = playerCardHtml(qb, { state: s, avatar }, { size: 'big', role: 'starter' });
  clean(card);
  assert.match(card, /PASS YDS/);
  assert.match(card, /<span class="pc-arch">Quarterback<\/span>/);
  const guard = hoops.mid.players[0],
    theirs = profileHtml(guard, { state: hoops.mid, avatar }, { index: 0, total: 12 });
  assert.match(theirs, /pf-hex/);
  assert.ok(!theirs.includes('pa-row'));
});

test('Standings: W-L-T for another sport, a tie as a tie’s dot, and football’s leaders', () => {
  const s = tie(football.mid),
    model = leagueModel(s),
    html = leagueTableHtml(model, { kangsLogo: 'logo' }),
    you = model.rows.find(r => r.you);
  assert.equal(model.ties, true);
  assert.equal(you.t, 1);
  assert.equal(you.form.at(-1), null);
  assert.match(html, /class="lg-table lg-ties"/);
  assert.match(
    html,
    /<span class="lg-dot t"><span aria-hidden="true">T<\/span><span class="sr-only">Tie<\/span>/,
  );
  assert.equal(
    count(html, '<td role="cell" class="lg-num">'),
    model.rows.length * 5,
    'W, L, T, Pct and GB a row',
  );
  assert.equal(you.pct, (you.w + 0.5) / (you.w + you.l + 1), 'a tie counts as half a win');
  // a football table with no tie yet still has the column; basketball's never does
  assert.match(leagueTableHtml(leagueModel(football.new), { kangsLogo: 'logo' }), /lg-ties/);
  const theirs = leagueModel(hoops.mid);
  assert.equal(theirs.ties, false);
  assert.ok(!leagueTableHtml(theirs, { kangsLogo: 'logo' }).includes('lg-ties'));
  assert.ok(!('t' in standingsRows(hoops.mid.standings)[0]));
  const leaders = sportLeadersHtml(sportLeadersModel(football.mid, entry), { avatar, team: 'JV' });
  clean(leaders);
  assert.match(leaders, /Passing yards/);
  assert.ok(!/Per Game|data-count/.test(leaders));
  assert.equal(
    count(sportLeadersHtml(sportLeadersModel(football.new, entry), { avatar, team: 'JV' }), 'ld-none'),
    6,
  );
  // a perfect drill can be earned in football's own drills; a five at full energy is basketball's
  assert.ok(!trophyModel(football.mid).trophies.some(a => a.id === 'fullStrength'));
  assert.ok(trophyModel(football.mid).trophies.some(a => a.id === 'perfectDrill'));
  assert.equal(trophyModel(hoops.mid).trophies.length, 7);
});

test('every record line counts the ties where the sport’s table does; basketball’s is W–L as it was', () => {
  const s = tie(football.mid),
    w = s.wins,
    l = s.losses;
  assert.deepEqual(recordOf(s), [w, l, 1]);
  assert.equal(recordText(s), `${w}–${l}–1`);
  assert.deepEqual(recordParams(s), { w, l: `${l}–1` });
  assert.ok(
    homePanels(s)
      .find(p => p.group === 'season')
      .line.startsWith(`${w}–${l}–1 · `),
  );
  assert.ok(tickerModel(s).items.some(x => x.id === 'record' && x.text.startsWith(`${w}–${l}–1 · `)));
  assert.equal(scoreValues(s).rec, `${w}-${l}-1`, 'a tie changes the record that flashes');
  assert.equal(
    recordText(football.mid),
    `${football.mid.wins}–${football.mid.losses}–0`,
    'football’s table is W-L-T',
  );
  const b = hoops.mid;
  assert.deepEqual(recordOf(b), [b.wins, b.losses]);
  assert.equal(recordText(b), `${b.wins}–${b.losses}`);
  assert.deepEqual(recordParams(b), { w: b.wins, l: b.losses });
  assert.ok(
    homePanels(b)
      .find(p => p.group === 'season')
      .line.startsWith(`${b.wins}–${b.losses} · `),
  );
  assert.equal(scoreValues(b).rec, `${b.wins}-${b.losses}`);
});

test('Prep: football’s seven sessions in its words, the note about drills, and its own key hints', () => {
  const s = structuredClone(football.mid);
  s.press = { week: s.week, questions: [], done: true };
  const model = boardModel(s, [null, null, null]),
    html = boardHtml(s, [null, null, null], { opp: 'Woodinville' });
  clean(html);
  assert.deepEqual(
    model.sessions.map(x => x.key),
    ['shooting', 'defense', 'recovery', 'study', 'bond', 'fundraise', 'film'],
  );
  assert.equal(sessionName('shooting', s), 'Offense install');
  assert.equal(sessionName('recovery', s), sessionName('recovery'));
  assert.equal(sessionName('shooting', hoops.mid), 'Shooting lab');
  assert.match(
    html,
    /Offense install, Defensive fits and Team dinner are each earned in a playable 3D drill/,
  );
  assert.equal(count(html, 'chip pb-drill'), 3, 'the three sessions with a drill say so on their cards');
  assert.equal(count(boardHtml(hoops.mid, [null, null, null], { opp: 'Woodinville' }), 'pb-drill'), 0);
  assert.match(html, /Keys 1–7/);
  assert.match(html, /press 1–7/);
  assert.match(html, /Energy at kickoff/);
  assert.equal(count(html, 'class="ka-art sa-art"'), 2, 'the two sessions football names have its own art');
  assert.ok(!/Shooting lab|1v1|tip-off/.test(html));
  assert.equal(boardModel(hoops.mid, [null, null, null]).sessions.length, 8);
  E.train(s, 'shooting');
  assert.match(logText(s.log[0], s), /^Offense install/);
  assert.match(logText(s.log[0]), /^Shooting lab/);
});

test('Tryouts: a position’s own attributes and the lower-rated side, never basketball’s ratings', () => {
  const cards = tryoutCards(football.new);
  assert.equal(cards.length, 6);
  for (const c of cards) {
    assert.equal(c.ovr, Math.round(c.player.skill));
    assert.equal(c.facts.length, 4);
    assert.ok(!c.facts.some(f => /Skill|Mid-range|Inside/.test(f.label)), c.facts.map(f => f.label).join());
  }
  const qb = cards.find(c => c.pos === 'QB');
  assert.deepEqual(
    qb.facts.slice(0, 2).map(f => f.label),
    ['Passing', 'Awareness'],
  );
  const needs = needsHtml(football.mid);
  assert.match(needs, /Lower-rated side/);
  assert.match(needs, /Offense|Defense/);
  assert.match(needsHtml(hoops.mid), /Lowest rating of your five/);
});

test('Home, the hubs and Prep draw no basketball picture for football: its own, a shared one that fits, or none', () => {
  const drawn = html => [...html.matchAll(/ka-key-(\w+)-([\w-]+)/g)].map(m => `${m[1]}.${m[2]}`);
  // Home: the Season panel's trophy fits every sport; This week, Team and Shop are football's own scenes, with its
  // field on the clipboard, its ball, its shoulder pads and its cleats where basketball's court, ball and kit are
  assert.deepEqual(drawn(homeHtml(football.mid)), [
    'sections.week-football',
    'sections.team-football',
    'sections.season',
    'sections.shop-football',
  ]);
  const week = sportArt(football.mid, 'sections', 'week');
  assert.match(week, /^<span class="ka-art ka-art-sections" aria-hidden="true"><svg class="ka ka-g-sc /);
  assert.match(week, /id="ka-week-football-bg-\d+"/, 'its ids are its copy’s own');
  assert.ok(!week.includes('#e8742a"/><circle cx='), 'no basketball in it');
  assert.notEqual(week, sportArt(football.mid, 'sections', 'week'), 'each copy has its own ids');
  assert.deepEqual(drawn(homeHtml(hoops.mid)), [
    'sections.week',
    'sections.team',
    'sections.season',
    'sections.shop',
  ]);
  assert.equal(count(homeHtml(football.mid), 'class="gp-panel'), 4, 'the four panels stay, with their scrim');
  // the hubs: the Locker room and Gear are basketball's pictures
  assert.deepEqual(drawn(sectionHubHtml(football.mid, 'team')), ['pages.roster']);
  assert.deepEqual(drawn(sectionHubHtml(football.mid, 'season')), [
    'pages.journal',
    'pages.bracket',
    'pages.standings',
    'pages.data',
  ]);
  assert.deepEqual(drawn(sectionHubHtml(football.mid, 'shop')), ['pages.tryouts', 'pages.staff']);
  assert.deepEqual(drawn(sectionHubHtml(hoops.mid, 'team')), ['pages.roster', 'pages.locker']);
  // Prep: football's own chalkboards for its two named sessions, the shared recovery and dinner, nothing for the
  // clinic's hoop, the film's court or the study hall's ball
  const s = structuredClone(football.mid);
  s.press = { week: s.week, questions: [], done: true };
  const board = boardHtml(s, ['fundraise', 'recovery', 'shooting'], { opp: 'Woodinville' });
  assert.deepEqual([...new Set(drawn(board))].sort(), ['sessions.bond', 'sessions.recovery']);
  assert.equal(count(board, 'class="ka-art sa-art"'), 3, 'the two cards and the day football draws itself');
  assert.equal(new Set(drawn(boardHtml(hoops.mid, [null, null, null], { opp: 'X' }))).size, 8);
  assert.equal(sportArt(s, 'sessions', 'film'), '', 'sessions.film has no picture');
  // Gear and the Locker room have no drawing either, only the place its 3D stage fills (src/sports/football/stage)
  for (const [key, scene] of [
    ['gear', 'gear'],
    ['locker', 'huddle'],
  ])
    assert.equal(
      sportArt(s, 'pages', key),
      `<span class="ka-art sa-art" aria-hidden="true"><span class="st3d-slot" data-st3d="${scene}"></span></span>`,
      `pages.${key} is the stage's place`,
    );
  assert.equal(sportArt(s, 'sections', 'season'), null, 'the shared trophy');
  assert.equal(sportArt(hoops.mid, 'sections', 'week'), null, 'basketball’s own drawings');
});

test('the hubs, the break and the page header leave out what football does not have', () => {
  assert.deepEqual(
    hubPages(football.new, 'shop').map(p => p.view),
    ['recruit', 'staff', 'skills', 'gear'],
  );
  assert.equal(hubPages(hoops.pre, 'shop').length, 5);
  assert.equal(E.breakDue(football.new), 'pre');
  assert.equal(breakFoot(football.new, 'staff').next, 'skills');
  assert.equal(breakFoot(football.new, 'skills').next, 'gear');
  assert.equal(breakFoot(football.new, 'gear').next, null, 'Gear is the break’s last page');
  assert.equal(breakFoot(football.new, 'locker'), null);
  assert.equal(breakFoot(hoops.pre, 'gear').next, 'locker');
  for (const view of ['practice', 'roster', 'standings', 'recruit'])
    assert.equal(headModel(view, football.mid).hero, '', `${view} has no basketball render`);
  assert.equal(headModel('roster', hoops.mid).hero, 'hero-team');
  assert.deepEqual(headChips('practice', football.mid), [
    { id: 'opp', label: 'head.opp', value: Math.round(matchRating(football.mid)) },
  ]);
});

test('the rail, the trail and the grade watch speak football: a rating, no game plan, eleven', () => {
  const rail = railModel(football.mid, 'standings');
  assert.equal(rail.next.rating, Math.round(matchRating(football.mid)));
  assert.ok(!('rating' in railModel(hoops.mid, 'standings').next));
  const rows = trailRows(football.mid);
  assert.ok(rows.length >= 4);
  assert.ok(
    rows.every(r => r.plan === null),
    'no basketball system and tempo',
  );
  assert.ok(rows.some(r => r.sessions.some(x => x.words === 'football.prep.shooting.name')));
  assert.ok(trailRows(hoops.mid).some(r => r.plan));
  const short = structuredClone(football.mid);
  short.press = { week: short.week, questions: [], done: true };
  short.players.forEach((p, i) => {
    if (i >= 10) p.gpa = 1.5;
  });
  const watch = gradeWatchModel(short);
  assert.equal(watch.tone, 'short');
  assert.match(watch.why, /^11 must be able to play/);
  assert.match(gradeWatchModel(hoops.short).why, /^Five must start/);
});

test('football’s grade watch and Prep’s meter speak of its starters and sessions, never drills or a rotation', () => {
  const s = structuredClone(football.mid);
  s.press = { week: s.week, questions: [], done: true };
  s.players.find(p => p.starter).gpa = 2.01; // a starter a game from the line
  const watch = gradeWatchModel(s);
  assert.equal(watch.tone, 'watch');
  assert.doesNotMatch(watch.why, /drill/i);
  assert.match(watch.why, /practice sessions cost more/);
  const b = structuredClone(hoops.mid);
  b.players.find(p => p.minutes > 0).gpa = 2.01;
  assert.equal(gradeWatchModel(b).why, t('grades.watchWhy'));
  const board = boardHtml(s, [null, null, null], { opp: 'Woodinville' });
  assert.ok(!board.includes(t('tipoff.energy')), 'basketball’s rotation');
  assert.match(board, /Starters’ energy/);
  assert.ok(boardHtml(hoops.mid, [null, null, null], { opp: 'X' }).includes(t('tipoff.energy')));
});

test('the week’s next step counts to football’s eleven when too few can play; basketball’s says five', () => {
  const s = structuredClone(football.mid);
  s.press = { week: s.week, questions: [], done: true };
  s.players.forEach((p, i) => {
    if (i >= 10) p.gpa = 1.5;
  });
  assert.equal(E.nextStep(s).id, 'short');
  assert.equal(nowText(s, E.nextStep(s)), 'Get 11 players ready to play.');
  assert.equal(homePanels(s).find(p => p.group === 'week').line, 'Get 11 players ready to play');
  const b = structuredClone(hoops.short);
  b.actions = 2; // a prep day left, so the step is to get them ready rather than the forfeit
  assert.equal(E.nextStep(b).id, 'short');
  assert.equal(nowText(b, E.nextStep(b)), 'Get five players ready to play.');
  assert.equal(homePanels(b).find(p => p.group === 'week').line, 'Get five players ready to play');
  // every other step is basketball's words, the opponent named where the step names him
  const live = E.nextStep(hoops.mid);
  assert.equal(nowText(hoops.mid, live, { opp: 'X' }), t(`flow.now.${nextStepKey(live)}`, { opp: 'X' }));
});

test('a past football game opens as its result: no button promises a replay it does not have', () => {
  const played = gameTiles(football.mid).tiles.filter(x => x.state === 'won' || x.state === 'lost');
  assert.ok(played.length);
  for (const tile of played) assert.equal(openWord(tile), 'Result');
  const rows = trailRows(football.mid).filter(r => r.state !== 'next');
  assert.ok(rows.length);
  for (const row of rows) assert.equal(openWord(row), 'Result');
  assert.equal(openWord(railModel(football.mid, 'standings').last), 'Result');
  assert.ok(!stripHtml(gameTiles(football.mid), { runName: 'Run' }).includes('Replay'));
  assert.ok(!trailHtml(trailRows(football.mid)).includes('Replay'));
  // basketball's replay as it was, and a forfeit says why in both
  const hoopsTile = gameTiles(hoops.mid).tiles.find(x => x.state === 'won' || x.state === 'lost');
  assert.equal(openWord(hoopsTile), 'Replay');
  assert.ok(!('replay' in hoopsTile));
  assert.equal(openWord({ ...played[0], forfeit: true }), t('journal.why'));
});

test('a past game’s dialog: the score, the player of the game’s own line, football’s keys and its moments', () => {
  const s = football.mid,
    r = s.results.at(-1),
    html = sportResultHtml(r, entry, {
      state: s,
      avatar,
      reason: 'Why.',
      recap: '',
      next: '<button>Continue</button>',
    });
  clean(html);
  assert.match(html, new RegExp(`<h1>${r.home}–${r.away}</h1>`));
  for (const row of ['Total yards', 'First downs', 'Rushing yards', 'Passing yards', 'Turnovers'])
    assert.match(html, new RegExp(row));
  assert.ok(!/Rebounds|Assists|Steals/.test(html), 'none of basketball’s keys');
  assert.match(html, /Player of the game/i);
  assert.match(html, /Key moments/);
  assert.equal(count(html, '<li>'), Math.min(8, r.keyMoments.length));
  assert.match(
    sportResultHtml({ ...r, tied: true, won: false }, entry, {
      state: s,
      avatar,
      reason: '',
      recap: '',
      next: '',
    }),
    /Final · Tie/i,
  );
});

// The ticker's season headlines in another sport: a level game is a draw (soccer) or a tie (football), never a loss,
// and it ends a run of wins or losses (soccer-mid's D, W, D, L: the loss after a draw is no "Lost 2 in a row").
const headlines = save =>
  Object.fromEntries(
    tickerModel(save)
      .items.filter(x => !x.id.startsWith('fbla'))
      .map(x => [x.id, x.text]),
  );
test('the ticker tells a draw or a tie as one, and a level game ends a run of wins or losses', () => {
  const soccer = buildSportSaves(root, 'soccer'),
    // the fixture's first results, told as `run` says (its own run moves whenever the match engine does)
    after = run => {
      const c = structuredClone(soccer.mid),
        as = { D: [3, 3], L: [0, 2] };
      c.results = c.results.slice(0, run.length);
      c.results.forEach((r, i) => {
        const [home, away] = as[run[i]];
        delete r.shootout;
        Object.assign(r, { home, away, won: false, tied: run[i] === 'D' });
      });
      return headlines(c);
    };
  const mid = after('DLDL');
  assert.match(mid.result, /^Lost 0–2 /);
  assert.equal(mid.streak, undefined, 'one loss since the last draw is no run');
  const level = after('DLD');
  assert.match(level.result, /^Drew 3–3 /, level.result);
  assert.equal(level.streak, undefined, 'a draw starts no losing run');
  const lost = structuredClone(soccer.mid);
  lost.results.forEach(r => Object.assign(r, { tied: false, won: false }));
  assert.equal(headlines(lost).streak, 'Lost 4 in a row', 'four losses are still a run');
  const tied = headlines(tie(football.mid));
  assert.match(tied.result, /^Tied 21–21 /, tied.result);
  assert.equal(tied.streak, undefined);
  // basketball's, as it was
  // (worked out from the save: the score and the opponent move with the data snapshot, as tests/ticker.test.js does)
  const last = hoops.mid.results.at(-1),
    place = hoops.mid.schedule[last.week]?.home === false ? 'at' : 'vs';
  assert.equal(
    headlines(hoops.mid).result,
    `${last.won ? 'Won' : 'Lost'} ${last.home}–${last.away} ${place} ${last.opponent}`,
  );
});

test('the ticker names another sport’s leader in its own stat, never basketball’s points per game', () => {
  const soccer = buildSportSaves(root, 'soccer');
  for (const [save, stat] of [
    [soccer.mid, 'Goals'],
    [soccer.finished, 'Goals'],
    [football.mid, 'Passing yards'],
  ]) {
    const all = tickerModel(save)
      .items.map(x => x.text)
      .join(' | ');
    assert.doesNotMatch(all, /PPG|Top scorer/, all);
    const lead = headlines(save).leader;
    assert.match(lead ?? '', new RegExp(`^${stat} leader: [^,]+, [\\d,.]+$`), lead);
    clean(lead);
  }
  const fresh = headlines(buildSportSaves(root, 'soccer').new);
  assert.equal(fresh.leader, undefined, 'nobody leads before a game is played');
  const top = [...hoops.mid.players]
    .filter(p => p.games > 0)
    .sort((x, y) => y.points / y.games - x.points / x.games)[0];
  assert.equal(
    headlines(hoops.mid).scorer,
    `Top scorer: ${top.name}, ${(top.points / top.games).toFixed(1)} PPG`,
    'basketball’s, as it was',
  );
});

// Another sport's Game day around its games (football's and soccer's hosts): the last game in a line, and once the
// season is over its record and the one way on, the Journal, so the page is never a dead end.
test('Game day after the season: the last game and the season over, for football and soccer alike', () => {
  const soccer = buildSportSaves(root, 'soccer');
  for (const save of [football.finished, soccer.finished]) {
    const over = seasonOver(save),
      last = lastGame(save),
      g = save.lastGame;
    assert.equal(over.title, 'The season is over.');
    assert.equal(over.next, 'Open the season journal');
    assert.equal(over.record, `Record ${recordText(save)}`, 'its ties or draws counted');
    assert.equal(last.label, 'Last game');
    assert.equal(last.text, `Final: Lake Washington ${g.score.us}, ${g.opp} ${g.score.them}`);
  }
  assert.equal(seasonOver(soccer.finished).record.split('–').length, 3, 'wins, draws and losses');
  assert.equal(seasonOver(football.finished).record, 'Record 5–4–0');
  assert.equal(seasonOver(soccer.mid), null, 'nothing over mid-season');
  assert.equal(lastGame(soccer.new), null, 'no last game before the first');
});

// Home after the season, on the same path as basketball's (views/hub.js): Team says its players and starters, never
// asks to fix a lineup there is no game left for, even with a starter hurt; Season's Journal holds the next step.
test('Home after a football or soccer season: Team’s players and starters, Season over, the Journal next', () => {
  const soccer = buildSportSaves(root, 'soccer');
  for (const save of [football.finished, soccer.finished]) {
    const s = structuredClone(save);
    s.players.find(p => p.starter).injury = 2;
    const p = Object.fromEntries(homePanels(s).map(x => [x.group, x])),
      starters = s.players.filter(x => x.starter).length;
    assert.equal(
      p.team.line,
      `${s.players.length}/${E.rosterMax(s)} players · ${starters} starters`,
      `${s.sport}: its players and starters`,
    );
    assert.equal(p.season.line, `${recordText(s)} · Season over`, `${s.sport}: the season is over`);
    assert.equal(p.week.line, 'See how your season ended');
    assert.deepEqual(
      [p.season.view, p.season.next, p.team.next],
      ['season', true, false],
      'the Journal is next',
    );
    assert.doesNotMatch(homeHtml(s), /can’t play|Fix the lineup/);
  }
});

// A Journal row already says its game: the kick-off and a draw's result are not repeated among its other entries, as
// basketball's tip-off and result are not.
test('the Journal’s rows do not repeat a sport game’s kick-off or its draw in their other entries', () => {
  const soccer = buildSportSaves(root, 'soccer');
  for (const save of [football.mid, soccer.mid, soccer.finished]) {
    const repeated = trailRows(save).flatMap(r => r.more.filter(l => ['kickoff', 'resultTie'].includes(l.k)));
    assert.deepEqual(
      repeated.map(l => l.text),
      [],
      'no row lists them again',
    );
  }
  assert.ok(
    soccer.mid.log.some(l => l.k === 'kickoff') && soccer.mid.log.some(l => l.k === 'resultTie'),
    'the saves log them',
  );
});

// The jersey wall (the locker) is basketball's: football and soccer hide the page, so their seasons unlock no jersey
// and their Journal never says one was.
test('a football or soccer season unlocks no jerseys, so its Journal never announces one', () => {
  const soccer = buildSportSaves(root, 'soccer');
  for (const save of [football.finished, soccer.finished]) {
    assert.deepEqual(
      save.log.filter(l => l.k === 'kitUnlocked').map(l => l.text),
      [],
      `${save.sport}: no jersey unlocked`,
    );
    assert.deepEqual(save.unlockedKits ?? [], []);
    assert.ok(
      save.results.every(r => !r.kits),
      'no result announces one',
    );
  }
  assert.ok(
    hoops.finished.log.some(l => l.k === 'kitUnlocked'),
    'basketball’s still do',
  );
});
