// Soccer's coaching pages as markup (docs/multisport/screens.md): the Roster's pitch board, Full stats, the profile and
// the player card, the Standings' points table and leaders, Prep's board, the hubs without the pages soccer does not
// have, the record's lines and a past match's dialog. What the descriptor says is tests/soccerScreens.test.js;
// football's pages are tests/sportViews.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { pitchBoardHtml, boardModel as pitchModel } from '../src/ui/views/pitchBoard.js';
import { pitchMarks, PITCH_VIEW } from '../src/sports/soccer/pitch.js';
import { chartOrder } from '../src/ui/views/depthChart.js';
import { statsTableHtml, statRows, sportLeadersModel, sportLeadersHtml } from '../src/ui/views/sportStats.js';
import { sportResultHtml } from '../src/ui/views/sportResult.js';
import { profileHtml } from '../src/ui/views/profile.js';
import { playerCardHtml } from '../src/ui/views/playerCard.js';
import { leagueModel, leagueTableHtml, trophyModel } from '../src/ui/views/standings.js';
import { boardModel, boardHtml, sessionName } from '../src/ui/views/prepBoard.js';
import { tryoutCards, needsHtml } from '../src/ui/views/tryouts.js';
import { hubPages } from '../src/ui/views/sectionHub.js';
import { gradeWatchModel } from '../src/ui/views/gradeWatch.js';
import { railModel, gameTiles, trailRows } from '../src/ui/seasonModel.js';
import { resultHtml, tileHtml } from '../src/ui/views/gameTile.js';
import { trailHtml } from '../src/ui/views/journal.js';
import { standingsRows } from '../src/ui/lists.js';
import { standingsRank, weekSnapshot, whatChanged } from '../src/recap.js';
import { nowText } from '../src/ui/nav.js';
import { homePanels, homeHtml } from '../src/ui/views/hub.js';
import { sportArt } from '../src/ui/views/sportArt.js';
import { tickerModel } from '../src/ui/views/ticker.js';
import { lastGame } from '../src/ui/sportGameDay.js';
import { scoreValues } from '../src/ui/navMotion.js';
import { recordText, recordParams } from '../src/ui/record.js';
import {
  dataHtml,
  teamRecord as dataTeamRecord,
  recordText as dataRecordText,
} from '../src/ui/views/data.js';
import { tableKey } from '../src/sports/screens.js';
import { t } from '../src/i18n/index.js';
import { buildSaves, buildSportSaves } from '../scripts/fixtures.mjs';

const root = new URL('..', import.meta.url).pathname;
const soccer = buildSportSaves(root, 'soccer'),
  football = buildSportSaves(root, 'football'),
  hoops = buildSaves(root),
  entry = sportById('soccer');
const avatar = (p, px = 0) => `<i data-avatar="${p.id}" data-px="${px}"></i>`;
const count = (html, piece) => html.split(piece).length - 1;
const clean = html =>
  assert.ok(!/NaN|undefined|\[object/.test(html), 'no NaN, undefined or object in the markup');
const YOU = 'Lake Washington';

test('the pitch board: eleven places in four lines, each player one button that opens his profile, then the bench', () => {
  const s = soccer.mid,
    html = pitchBoardHtml(s, entry, { avatar });
  clean(html);
  assert.equal(count(html, 'class="pt-slot'), 11);
  assert.equal(count(html, '<ul class="pt-line '), 4);
  assert.match(html, /class="pt-line pt-keeper" aria-label="Goalkeeper"/);
  assert.match(html, /aria-label="The starting eleven in a 4-4-2, from the goalkeeper forward"/);
  assert.match(html, /<b class="pt-shape">4-4-2<\/b>/);
  assert.match(html, new RegExp(`${s.players.length} / 24 roster spots`));
  assert.match(html, /data-action="auto-lineup"[^>]*>.*Pick my best eleven/s);
  assert.ok(!html.includes('data-action="rv-card"') && !html.includes('ct-court'), 'nothing of the court');
  const buttons = [...html.matchAll(/<button class="pt-p[^>]*>/g)].map(m => m[0]);
  assert.equal(buttons.length, s.players.length, 'everyone on the roster is on the board once');
  for (const b of buttons) {
    assert.match(b, /data-action="player" data-id="\d+"/);
    assert.match(b, /aria-label="[^"]+ overall[^"]*Opens profile"/);
  }
  const eleven = html.slice(html.indexOf('class="pt-pitch'), html.indexOf('class="pt-side'));
  assert.equal(count(eleven, '<button class="pt-p'), 11);
  assert.equal(count(eleven, ', starting eleven,'), 11);
  assert.match(eleven, /aria-label="[^"]+, Goalkeeper, starting eleven, \d+ overall/);
  // each place stands where the formation puts it
  const first = /class="pt-slot[^"]*" style="--x:([\d.]+);--y:([\d.]+);/.exec(eleven);
  assert.deepEqual([+first[1], +first[2]], [4, 50], 'the keeper, on his line');
  const side = html.slice(html.indexOf('class="pt-side'));
  assert.equal(count(side, ', on the bench,'), s.depth.bench.length);
  assert.match(side, new RegExp(`Bench <span class="pt-n">${s.depth.bench.length}</span>`));
  assert.match(html, /11 start: the best player who may play in each position of your formation\./);
});

test('the board’s pitch has the markings the match pages draw, with the penalty marks and the centre spot', () => {
  const html = pitchBoardHtml(soccer.mid, entry, { avatar });
  assert.ok(html.includes(`<svg class="pt-marks" viewBox="${PITCH_VIEW}"`));
  assert.ok(html.includes(pitchMarks({ spots: 'pt-spot' })));
  assert.equal(count(html, 'class="pt-spot"'), 3);
});

test('the board’s model: the bench and those left out apart, and profiles flip from the keeper forward', () => {
  const s = structuredClone(soccer.mid),
    hurt = s.players.find(p => p.id === s.depth.bench[0]);
  hurt.injury = 2;
  entry.roster.setBest(s);
  const model = pitchModel(s, entry);
  assert.equal(model.label, '4-4-2');
  assert.ok(!model.bench.includes(hurt.id));
  assert.ok(model.out.includes(hurt.id), 'a player who cannot play is listed after the bench');
  assert.equal(model.slots.length, 11);
  assert.equal(model.filled, 11);
  const order = chartOrder(s, entry);
  assert.equal(order[0], s.depth.slots[0]);
  assert.deepEqual(order.slice(0, 11), s.depth.slots);
  assert.equal(new Set(order).size, s.players.length);
  const html = pitchBoardHtml(s, entry, { avatar }),
    rest = html.slice(html.indexOf('id="pt-out-h"'));
  assert.match(rest, new RegExp(`aria-label="${hurt.name}[^"]*, not in the matchday squad,[^"]*, Injured`));
});

test('the board says when the eleven is out of date, marks who cannot play or is out of position, and locks', () => {
  const s = structuredClone(soccer.mid),
    keeper = s.players.find(p => p.id === s.depth.slots[0]);
  keeper.injury = 2;
  s.captain = keeper.id;
  const html = pitchBoardHtml(s, entry, { avatar });
  assert.match(html, /class="notice dc-stale"[^>]*>The eleven is out of date/);
  assert.equal(count(html.slice(0, html.indexOf('class="pt-side')), 'pt-p pt-out'), 1);
  assert.match(html, new RegExp(`aria-label="${keeper.name}[^"]*, captain[^"]*, Injured`));
  const away = structuredClone(soccer.mid);
  away.depth.slots[1] = away.depth.slots.at(-1); // a striker at full-back
  assert.match(pitchBoardHtml(away, entry, { avatar }), /filling in out of position \(Striker\)/);
  const live = pitchBoardHtml(soccer.live, entry, { avatar });
  assert.match(live, /class="dc pt dc-locked"/);
  assert.match(live, /data-action="auto-lineup" disabled aria-describedby="dc-best-why"/);
  assert.ok(!live.includes('dc-stale'));
  assert.match(pitchBoardHtml(soccer.finished, entry, { avatar }), /id="dc-best-why">The season is over/);
});

test('with fewer than eleven the board keeps its empty places and says the eleven starts short', () => {
  const s = structuredClone(soccer.mid);
  s.players.forEach((p, i) => Object.assign(p, i < 9 ? { injury: 0, energy: 80, gpa: 3 } : { injury: 2 }));
  entry.roster.setBest(s);
  const html = pitchBoardHtml(s, entry, { avatar });
  clean(html);
  assert.equal(count(html, 'class="pt-slot'), 11);
  assert.equal(count(html, 'class="pt-none"'), 2);
  // an empty place says which place it is, as the dashed ring shows it
  assert.equal(count(html, '<span class="sr-only">No player at '), 2);
  assert.ok(!html.includes('<span class="sr-only">Nobody</span>'));
  assert.match(html, /<span class="sr-only">No player at (Striker|Winger)<\/span>/);
  assert.match(html, /class="notice pt-short"[^>]*>Only 9 can play: the eleven starts short\./);
  s.players.forEach((p, i) => {
    if (i >= 6) p.injury = 2;
  });
  entry.roster.setBest(s);
  const none = pitchBoardHtml(s, entry, { avatar });
  assert.equal(count(none, 'class="pt-none"'), 11);
  assert.match(none, /<span class="sr-only">No player at Goalkeeper<\/span>/);
  assert.match(none, /7 must be able to play, or this game is a forfeit loss\./);
  assert.ok(!none.includes('ct-meter'), 'no rating without an eleven');
});

test('Full stats: soccer’s columns under their groups, a new season all dashes, a rating to one decimal', () => {
  const ctx = { avatar, captain: () => '', sort: null, team: 'JV', record: 'W–D–L 0–0–0' },
    fresh = statsTableHtml(soccer.new, entry, ctx);
  clean(fresh);
  for (const group of ['Attacking', 'Defending', 'Goalkeeping', 'Cards'])
    assert.match(fresh, new RegExp(`<th scope="colgroup" colspan="\\d">${group}</th>`));
  for (const col of ['GP', 'MIN', 'RTG', 'G', 'A', 'SH', 'xG', 'TKL', 'INT', 'SV', 'CS', 'GA', 'YC', 'RC'])
    assert.match(fresh, new RegExp(`data-key="[a-zA-Z]+"[^>]*>${col}<`), col);
  assert.ok(!/PPG|RPG|APG/.test(fresh));
  assert.equal(count(fresh, 'ss-zero'), soccer.new.players.length * 14);
  const mid = statsTableHtml(soccer.mid, entry, ctx);
  clean(mid);
  assert.match(mid, /<td class="ss-num">(<b>)?\d\.\d(<\/b>)?<\/td>/, 'an average rating like 6.4');
  const byGoals = statRows(soccer.finished, entry, { key: 'goals', dir: 'desc' });
  assert.equal(byGoals[0].stats.goals, Math.max(...soccer.finished.players.map(p => p.stats.goals || 0)));
  // goals let in and cards are never bold for being the most
  const keeper = soccer.finished.players.find(p => p.stats.conceded > 0),
    row = statsTableHtml(soccer.finished, entry, ctx)
      .split('<tr class="')
      .find(r => r.includes(`data-id="${keeper.id}"`)),
    cells = [...row.matchAll(/<td class="ss-num">(.*?)<\/td>/g)].map(m => m[1]);
  assert.equal(cells.length, 14);
  assert.equal(cells[11], String(keeper.stats.conceded), 'conceded, plain');
});

test('the profile and the card: soccer’s position, ten attributes and counted figures', () => {
  const s = soccer.mid,
    keeper = s.players.find(p => p.id === s.depth.slots[0]),
    profile = profileHtml(keeper, { state: s, avatar }, { index: 0, total: s.players.length });
  clean(profile);
  assert.match(profile, /Goalkeeper/);
  assert.equal(count(profile, 'pa-row'), 10);
  assert.equal(count(profile, 'pa-row pa-key'), 4, 'the four a keeper is played with');
  assert.match(profile, /Goalkeeping/);
  assert.ok(!profile.includes('pf-hex'), 'no basketball hexagon');
  assert.ok(!/PPG|RPG/.test(profile));
  assert.match(profile, /title="Clean sheets"/);
  assert.match(profile, /<dd>\d\.\d<\/dd>/, 'his average rating, to one decimal and not counted up');
  const card = playerCardHtml(keeper, { state: s, avatar }, { size: 'small', role: 'starter' });
  clean(card);
  assert.match(card, /SAVES/);
  assert.match(card, /RATING/);
  assert.ok(!/PPG/.test(card));
  const fresh = profileHtml(soccer.new.players[0], { state: soccer.new, avatar }, { index: 0, total: 21 });
  assert.match(fresh, /No games played yet/);
});

test('Standings: W, D, L and points, three for a win and one for a draw; a draw is a draw’s dot', () => {
  const s = soccer.mid,
    model = leagueModel(s),
    html = leagueTableHtml(model, { kangsLogo: 'logo' }),
    you = model.rows.find(r => r.you);
  clean(html);
  assert.ok(model.points, 'a points table');
  assert.equal(model.ties, false, 'not the W-L-T table');
  assert.deepEqual([you.w, you.t, you.l], [s.wins, s.ties, s.losses]);
  assert.equal(you.pts, 3 * s.wins + s.ties);
  for (const r of model.rows) assert.equal(r.pts, 3 * r.w + (r.t || 0), r.name);
  for (let i = 1; i < model.rows.length; i++)
    assert.ok(model.rows[i - 1].pts >= model.rows[i].pts, 'ranked by points');
  const heads = [
    ...html.matchAll(/<th role="columnheader"[^>]*>(?:<span aria-hidden="true">)?([^<]+)</g),
  ].map(m => m[1]);
  assert.deepEqual(heads, ['#', 'Team', 'W', 'D', 'L', 'Pts', 'Form']);
  assert.ok(!html.includes('lg-ties') && !/Pct|GB/.test(html));
  assert.equal(
    count(html, '<td role="cell" class="lg-num">'),
    model.rows.length * 4,
    'W, D, L and Pts a row',
  );
  assert.ok(s.results.some(r => r.tied));
  const dots = [
    ...html
      .split('lg-row you')[1]
      .split('</tr>')[0]
      .matchAll(/class="lg-dot ([wlt])"/g),
  ].map(m => m[1]);
  assert.deepEqual(
    dots,
    s.results.slice(-5).map(r => (r.tied ? 't' : r.won ? 'w' : 'l')),
  );
  assert.match(
    html,
    /<span class="lg-dot t"><span aria-hidden="true">D<\/span><span class="sr-only">Draw<\/span>/,
  );
  assert.match(html, /Three points for a win, one for a draw\./);
  // football's is still W-L-T by percentage, basketball's W-L
  assert.equal(leagueModel(football.mid).points, null);
  assert.equal(leagueModel(hoops.mid).points, null);
  assert.match(leagueTableHtml(leagueModel(football.mid), { kangsLogo: 'logo' }), /lg-ties/);
});

test('a points table ranks by points, then wins: two draws are under a win, level schools share a place', () => {
  const rows = standingsRows(
    {
      A: { name: 'A', w: 1, l: 1 },
      B: { name: 'B', w: 0, l: 0, t: 2 },
      [YOU]: { name: YOU, w: 2, l: 0, t: 1 },
      C: { name: 'C', w: 1, l: 1 },
      D: { name: 'D', w: 0, l: 3 },
    },
    undefined,
    { win: 3, draw: 1 },
  );
  assert.deepEqual(
    rows.map(r => [r.rank, r.name, r.pts, r.you]),
    [
      [1, YOU, 7, true],
      [2, 'A', 3, false],
      [2, 'C', 3, false],
      [4, 'B', 2, false],
      [5, 'D', 0, false],
    ],
  );
  assert.deepEqual(
    rows.map(r => r.t),
    [1, 0, 0, 2, 0],
  );
  // by percentage, as basketball's and football's tables are, the two draws and the win and a loss are level
  const byPct = standingsRows({ A: { name: 'A', w: 1, l: 1 }, B: { name: 'B', w: 0, l: 0, t: 2 } });
  assert.equal(byPct[0].pct, byPct[1].pct);
  assert.ok(!('pts' in byPct[0]));
});

test('every page ranks the table the same way: the recap’s place and the rail’s top are the Standings’', () => {
  for (const s of [soccer.mid, soccer.finished]) {
    const rows = leagueModel(s).rows,
      you = rows.find(r => r.you);
    assert.deepEqual(standingsRank(s), { rank: you.rank, of: rows.length });
    const top = railModel(s, 'season').top;
    assert.deepEqual(
      top.rows.map(r => [r.rank, r.name, r.pts]),
      rows.slice(0, top.rows.length).map(r => [r.rank, r.name, r.pts]),
    );
    assert.deepEqual([t(top.ptsLabel), t(top.ptsUnit)], ['Points', 'Pts']);
  }
  const b = railModel(hoops.mid, 'season').top;
  assert.ok(b.rows.every(r => !('pts' in r)) && !('ptsLabel' in b));
});

test('the leaders’ cards: soccer’s six, an average rating written to one decimal, nobody before a match', () => {
  const leaders = sportLeadersHtml(sportLeadersModel(soccer.finished, entry), { avatar, team: 'JV' });
  clean(leaders);
  for (const label of ['Goals', 'Assists', 'Average rating', 'Tackles', 'Saves', 'Clean sheets'])
    assert.match(leaders, new RegExp(`<span class="ld-stat">${label}</span>`));
  assert.match(leaders, /data-stat="avg">.*?<b class="ld-val" aria-hidden="true">\d\.\d<\/b>/s);
  assert.ok(!/Per Game|data-count/.test(leaders));
  assert.equal(
    count(sportLeadersHtml(sportLeadersModel(soccer.new, entry), { avatar, team: 'JV' }), 'ld-none'),
    6,
  );
  assert.ok(!trophyModel(soccer.mid).trophies.some(a => ['perfectDrill', 'fullStrength'].includes(a.id)));
});

test('a record reads W–D–L for soccer on every line; football’s stays W–L–T and basketball’s W–L', () => {
  const s = { ...structuredClone(soccer.mid), wins: 5, ties: 3, losses: 1 },
    [w, d, l] = [s.wins, s.ties, s.losses];
  assert.equal(recordText(s), `${w}–${d}–${l}`);
  assert.deepEqual(recordParams(s), { w, l: `${d}–${l}` });
  assert.ok(
    homePanels(s)
      .find(p => p.group === 'season')
      .line.startsWith(`${w}–${d}–${l} · `),
  );
  assert.ok(tickerModel(s).items.some(x => x.id === 'record' && x.text.startsWith(`${w}–${d}–${l} · `)));
  assert.equal(scoreValues(s).rec, `${w}-${d}-${l}`);
  assert.equal(
    t(tableKey(entry, 'record', 'sportScreens.record'), { w, l, t: d, c: 80 }),
    `W–D–L ${w}–${d}–${l} · Team chemistry 80%`,
  );
  assert.equal(
    t(tableKey(entry, 'reportRecord', 'sportScreens.reportRecord'), { w, l, t: d }),
    `Record ${w}–${d}–${l} (W–D–L)`,
  );
  const f = football.mid;
  assert.equal(tableKey(sportById('football'), 'record', 'sportScreens.record'), 'sportScreens.record');
  assert.equal(recordText(f), `${f.wins}–${f.losses}–${f.ties}`);
  assert.deepEqual(recordParams(hoops.mid), { w: hoops.mid.wins, l: hoops.mid.losses });
});

test('a drawn match is a draw wherever a result is shown: the Journal’s tiles and trail, the rail’s last result', () => {
  const s = soccer.mid,
    at = s.results.findIndex(r => r.tied),
    tile = gameTiles(s).tiles[at],
    lost = gameTiles(s).tiles[s.results.findIndex(r => !r.tied && !r.won)];
  assert.deepEqual(tile.level, { letter: 'soccer.table.col.d', word: 'soccer.table.draw' });
  assert.ok(!('level' in lost));
  assert.match(resultHtml(tile), /aria-hidden="true">D<\/b><span class="sr-only">Draw <\/span>/);
  assert.match(resultHtml(lost), /aria-hidden="true">L<\/b><span class="sr-only">Loss <\/span>/);
  assert.match(tileHtml(tile, { lead: '01', said: 'Game 1' }), /class="gt gt-lost gt-level"/);
  const rows = trailRows(s),
    row = rows.find(r => r.index === at);
  assert.deepEqual(row.level, tile.level);
  assert.match(trailHtml(rows), /class="tr-row tr-lost tr-level"/);
  // the rail's last result, where the last match was drawn
  const drawn = structuredClone(s);
  drawn.results = drawn.results.slice(0, at + 1);
  const rail = railModel(drawn, 'standings');
  assert.deepEqual(rail.last.level, tile.level);
  assert.equal(rail.last.won, false);
  // football's level game is a tie in its own words; basketball's tiles have no such thing
  const f = structuredClone(football.mid);
  Object.assign(f.results[0], { won: false, tied: true });
  assert.deepEqual(gameTiles(f).tiles[0].level, { letter: 'sportScreens.col.t', word: 'sportScreens.tie' });
  assert.ok(gameTiles(hoops.mid).tiles.every(x => !('level' in x)));
});

// The same result's kicks seen from the other screens (and the test below, the result dialog and Game day): views/
// gameTile.js shootoutText, one wording wherever the match is shown.
test('a match won on kicks says so after its score: the tiles, the climb, the trail, the rail and the headlines', () => {
  const s = structuredClone(soccer.mid),
    at = s.results.length - 1;
  Object.assign(s.results[at], { won: true, home: 1, away: 1, shootout: { us: 5, them: 4 } });
  delete s.results[at].tied;
  const tile = gameTiles(s).tiles[at],
    kicks = { us: 5, them: 4 },
    words = '5–4 on penalty kicks';
  assert.deepEqual(tile.shootout, kicks);
  assert.match(
    resultHtml(tile),
    /<span class="gt-score sn-i">1–1<\/span><span class="gt-tag gt-pk sn-l" aria-hidden="true">PKs 5–4<\/span><span class="sr-only"> 5–4 on penalty kicks<\/span>/,
  );
  assert.match(tileHtml(tile, { lead: '01', said: 'Game 1' }), /PKs 5–4/);
  const rows = trailRows(s);
  assert.deepEqual(rows.find(r => r.index === at).shootout, kicks);
  assert.ok(trailHtml(rows).includes(words));
  assert.deepEqual(railModel(s, 'standings').last.shootout, kicks);
  assert.match(
    tickerModel(s).items.find(x => x.id === 'result').text,
    /^Won 1–1 (at|vs) .+ · 5–4 on penalty kicks$/,
  );
  // a match settled in play has none, and basketball's tiles never do
  assert.ok(
    gameTiles(s)
      .tiles.slice(0, at)
      .every(x => !('shootout' in x)),
  );
  assert.ok(!('shootout' in railModel(soccer.mid, 'standings').last));
  assert.ok(gameTiles(hoops.mid).tiles.every(x => !('shootout' in x)));
});

test('a school’s record on the rail counts its draws, in the sport’s order', () => {
  const s = structuredClone(soccer.mid),
    opp = s.schedule[s.week].opponent;
  s.standings[opp] = { name: opp, w: 3, l: 1, t: 2 };
  assert.deepEqual(railModel(s, 'standings').next.record.all, [3, 2, 1]);
  const f = structuredClone(football.mid),
    theirs = f.schedule[f.week].opponent;
  f.standings[theirs] = { name: theirs, w: 3, l: 1, t: 2 };
  assert.deepEqual(railModel(f, 'standings').next.record.all, [3, 1, 2]);
  const b = railModel(hoops.mid, 'standings').next.record;
  assert.deepEqual(Object.keys(b), ['w', 'l']);
});

test('Prep: soccer’s seven sessions in its words, and the note that its drills are not in this build', () => {
  const s = structuredClone(soccer.mid);
  s.press = { week: s.week, questions: [], done: true };
  const model = boardModel(s, [null, null, null]),
    html = boardHtml(s, [null, null, null], { opp: 'Interlake' });
  clean(html);
  assert.equal(model.sessions.length, 7);
  assert.equal(sessionName('shooting', s), 'Attacking patterns');
  assert.equal(sessionName('defense', s), 'Defensive shape');
  assert.equal(sessionName('recovery', s), sessionName('recovery', hoops.mid));
  assert.match(html, /Attacking patterns/);
  assert.match(html, /Soccer drills are not in this build/);
  assert.ok(!/Shooting lab|1v1|Offense install/.test(html));
  assert.match(sportArt(s, 'sessions', 'shooting'), /class="ka-art sa-art"/);
  assert.equal(sportArt(s, 'sessions', 'study'), '', 'a basketball picture is left out');
  assert.equal(sportArt(s, 'sessions', 'recovery'), null, 'a shared one that fits is kept');
});

test('Home draws soccer’s own This week, Team and Shop, and the shared trophy: nothing of basketball', () => {
  // Arrange
  const drawn = html => [...html.matchAll(/ka-key-(\w+)-([\w-]+)/g)].map(m => `${m[1]}.${m[2]}`);
  // Act
  const html = homeHtml(soccer.mid);
  // Assert
  assert.deepEqual(drawn(html), [
    'sections.week-soccer',
    'sections.team-soccer',
    'sections.season',
    'sections.shop-soccer',
  ]);
  for (const key of ['week', 'team', 'shop'])
    assert.match(sportArt(soccer.mid, 'sections', key), new RegExp(`ka-key-sections-${key}-soccer`));
  assert.equal(sportArt(soccer.mid, 'pages', 'gear'), '', 'the gear rack is basketball’s');
});

test('Tryouts: a position’s own attributes and the lower-rated line, never basketball’s ratings', () => {
  const s = soccer.new,
    cards = tryoutCards(s);
  assert.equal(cards.length, s.pool.length);
  for (const c of cards) {
    assert.ok(c.facts.length >= 4);
    assert.ok(Number.isFinite(c.facts[0].value));
  }
  const labels = cards.flatMap(c => c.facts.slice(0, 2).map(f => f.label));
  assert.ok(labels.includes('Goalkeeping') && labels.includes('Finishing'));
  const needs = needsHtml(s);
  clean(needs);
  assert.match(needs, /Lower-rated line/);
  assert.match(needs, /<b>(Defense|Midfield|Attack)<\/b>/);
});

test('the hubs leave out the skill tree and the jerseys, and the grade watch and next step count to seven', () => {
  assert.deepEqual(
    hubPages(soccer.mid, 'shop').map(p => p.view ?? p),
    hubPages(football.mid, 'shop').map(p => p.view ?? p),
  );
  const s = structuredClone(soccer.mid);
  s.players.forEach((p, i) => {
    if (i >= 6) p.gpa = 1.5;
  });
  s.press = { week: s.week, questions: [], done: true };
  const step = E.nextStep(s);
  assert.equal(step.id, 'short');
  assert.equal(nowText(s, step), 'Get 7 players ready to play.');
  const watch = gradeWatchModel(s);
  assert.equal(watch.tone, 'short');
  assert.match(watch.why, /^7 must be able to play/);
});

test('a past match’s dialog: a draw is called a draw, with soccer’s rows head to head and its key moments', () => {
  const s = soccer.mid,
    drawn = s.results.find(r => r.tied),
    html = sportResultHtml(drawn, entry, { state: s, avatar, reason: 'Why', recap: '', next: '' });
  clean(html);
  assert.match(html, /Draw/);
  assert.ok(!/\bTie\b/.test(html));
  for (const label of ['Possession (%)', 'Shots', 'Shots on target', 'Expected goals', 'Corners', 'Fouls'])
    assert.ok(html.includes(label), label);
  assert.match(html, /Key moments/);
  assert.match(html, /RATING/, 'the player of the match’s own line has his mark');
  const lost = football.mid.results[0];
  assert.ok(
    !sportResultHtml({ ...lost, tied: true, won: false }, sportById('football'), {
      state: football.mid,
      avatar,
      reason: '',
      recap: '',
      next: '',
    }).includes('Draw'),
    'football’s level game is still a tie',
  );
});

test('the Data page writes soccer’s real records W–D–L and a level game as a draw; football’s and basketball’s keep W–L–T', () => {
  const snap = JSON.parse(fs.readFileSync(new URL('../public/data/soccer.json', import.meta.url), 'utf8')),
    jv = dataTeamRecord(snap.levels.jv.games),
    drawn = snap.levels.c.games.find(g => g.points !== null && g.points === g.against),
    page = sport =>
      dataHtml({
        data: snap,
        today: new Date(2027, 5, 1),
        pick: 'c',
        coached: 'c',
        kangsLogo: '/k.png',
        sport,
      });
  assert.ok(jv.ties > 0 && drawn, 'the snapshot has a drawn game to show');
  assert.equal(dataRecordText(jv, entry), `${jv.wins}–${jv.ties}–${jv.losses}`);
  assert.equal(dataRecordText({ ...jv, ties: 0 }, entry), `${jv.wins}–0–${jv.losses}`, 'W–D–L has its three');
  const html = page(entry);
  clean(html);
  assert.ok(html.includes(`${dataRecordText(jv, entry)}`));
  assert.match(
    html,
    /<span class="dk-chip dk-t sn-i"><span aria-hidden="true">D<\/span><span class="sr-only">Draw<\/span>/,
  );
  assert.ok(!/aria-hidden="true">T<\/span>|sr-only">Tie</.test(html), 'no T or Tie on soccer’s page');
  // football and basketball: unchanged
  assert.equal(dataRecordText(jv, sportById('football')), `${jv.wins}–${jv.losses}–${jv.ties}`);
  assert.equal(page(sportById('football')), page(null));
  assert.match(page(null), /aria-hidden="true">T<\/span><span class="sr-only">Tie<\/span>/);
});

// Football's and soccer's snapshots list no players (their players are fictional): the Data page has no empty roster
// table or opponent-roster drawer there, one plain line in their place (with the team's KingCo page, data.js
// rosterHtml), and the page's intro promises no rosters.
test('the Data page of a sport with fictional players shows no empty roster table or opponent rosters', () => {
  const page = (file, sport, pick = 'varsity') =>
    dataHtml({
      data: JSON.parse(fs.readFileSync(new URL(`../public/data/${file}.json`, import.meta.url), 'utf8')),
      today: new Date(2027, 5, 1),
      pick,
      coached: 'varsity',
      kangsLogo: '/k.png',
      sport,
    });
  for (const [file, sport] of [
    ['soccer', entry],
    ['football', sportById('football')],
  ])
    for (const pick of ['varsity', 'jv', 'c']) {
      const html = page(file, sport, pick);
      clean(html);
      assert.ok(!html.includes('<table'), `${file} ${pick}: no roster table`);
      assert.ok(!html.includes('dk-opps'), `${file} ${pick}: no opponent rosters`);
      assert.ok(html.includes(t('data.noRoster')), `${file} ${pick}`);
      assert.equal((html.match(/class="primary/g) || []).length, 0, 'no purple button of its own');
    }
  const hoopsPage = page('kangs', null);
  assert.ok(
    hoopsPage.includes('<table') && hoopsPage.includes('dk-opps'),
    'basketball’s rosters are still shown',
  );
  assert.ok(!hoopsPage.includes(t('data.noRoster')));
  const screen = fs.readFileSync(new URL('../src/ui/screens/season.js', import.meta.url), 'utf8');
  assert.match(screen, /t\(otherSport\(state\) \? 'data\.sportIntro' : 'data\.intro'/);
});

test('the result’s “What changed” keeps the standings move after a season that opened with draws only', () => {
  const s = { ...structuredClone(soccer.mid), wins: 0, losses: 0, ties: 1 },
    before = weekSnapshot(s);
  assert.equal(before.games, 1, 'a draw is a game played');
  const rank = whatChanged(before, weekSnapshot(s)).at(-1);
  assert.equal(rank.k, 'rank');
  assert.equal(rank.from, standingsRank(s).rank, 'the move is shown from the place the draw left');
  assert.equal(weekSnapshot({ ...structuredClone(hoops.mid), wins: 2, losses: 1 }).games, 3);
});

test('a leader nobody has yet says “nobody yet” once games are played, and waits for the first game before', () => {
  const mid = sportLeadersHtml(sportLeadersModel(soccer.mid, entry), { avatar, team: 'JV' }),
    fresh = sportLeadersHtml(sportLeadersModel(soccer.new, entry), { avatar, team: 'JV' });
  assert.ok(soccer.mid.results.length > 0);
  assert.match(mid, /<span class="ld-stat">Clean sheets<\/span><span class="ld-wait">nobody yet<\/span>/);
  assert.ok(!mid.includes(t('leaders.none')), 'not “appears after your first game” after four games');
  assert.equal(count(fresh, t('leaders.none')), 6);
  assert.ok(!fresh.includes('nobody yet'));
});

test('the player card’s plate names a soccer position in its short card words; its label says it in full', () => {
  const s = soccer.mid,
    byPos = pos => s.players.find(p => p.pos === pos),
    cm = byPos('CM'),
    card = playerCardHtml(cm, { state: s, avatar }, { size: 'small', role: 'starter' });
  assert.match(card, /<span class="pc-arch">Midfielder<\/span>/);
  assert.match(card, /aria-label="[^"]*Central midfielder/);
  for (const pos of entry.positions) {
    const p = byPos(pos);
    if (!p) continue;
    const plate = playerCardHtml(p, { state: s, avatar }, { size: 'small', role: 'starter' }).match(
      /<span class="pc-arch">([^<]*)<\/span>/,
    )[1];
    assert.equal(plate, t(`soccer.posCard.${pos}`), pos);
    assert.ok(plate.length <= 10, `${pos}: ${plate}`);
  }
  const fb = football.mid.players[0];
  assert.match(
    playerCardHtml(fb, { state: football.mid, avatar }, { size: 'small', role: 'starter' }),
    new RegExp(`<span class="pc-arch">${t(`football.pos.${fb.pos}`)}</span>`),
    'football’s card keeps its full names',
  );
});

// The rows the stand-up pitch draws, from the forwards down to the keeper: each row's roles from the left touchline.
const STANDING = {
  f442: [['ST', 'ST'], ['W', 'CM', 'CM', 'W'], ['FB', 'CB', 'CB', 'FB'], ['GK']],
  f433: [['W', 'ST', 'W'], ['CM', 'CM'], ['DM'], ['FB', 'CB', 'CB', 'FB'], ['GK']],
  f352: [['ST', 'ST'], ['W', 'CM', 'CM', 'W'], ['DM'], ['CB', 'CB', 'CB'], ['GK']],
  f4231: [['ST'], ['W', 'AM', 'W'], ['DM', 'DM'], ['FB', 'CB', 'CB', 'FB'], ['GK']],
  f532: [['ST', 'ST'], ['CM', 'CM', 'CM'], ['FB', 'CB', 'CB', 'CB', 'FB'], ['GK']],
};
const withFormation = formation => {
  const s = structuredClone(soccer.mid);
  s.tactics = { ...s.tactics, formation };
  entry.roster.setBest(s);
  return s;
};

test('the stand-up pitch keeps each formation’s rows whole: their counts, left to right, each place in its own columns', () => {
  for (const [formation, want] of Object.entries(STANDING)) {
    const model = pitchModel(withFormation(formation), entry),
      rows = [...model.lines]
        .reverse()
        .flatMap(line =>
          [...new Set(line.slots.map(slot => slot.row))]
            .sort((a, b) => a - b)
            .map(r => line.slots.filter(slot => slot.row === r)),
        );
    assert.deepEqual(
      rows.map(row => row.map(slot => slot.pos)),
      want,
      formation,
    );
    for (const row of rows) {
      assert.deepEqual(
        row.map(slot => slot.y),
        row.map(slot => slot.y).sort((a, b) => a - b),
        `${formation}: a row is in its places’ order from the left touchline`,
      );
      row.forEach((slot, i) => {
        assert.ok(slot.c0 >= 1 && slot.c1 <= 101 && slot.c0 < slot.c1, `${formation} ${slot.pos} columns`);
        assert.ok(slot.c1 - slot.c0 >= 16, `${formation} ${slot.pos}: a sixth of the row at least`);
        assert.ok(
          slot.c0 - 1 <= slot.y && slot.y <= slot.c1 - 1,
          `${formation} ${slot.pos} stands over its y`,
        );
        if (i) assert.ok(row[i - 1].c1 <= slot.c0, `${formation}: ${row[i - 1].pos} and ${slot.pos} overlap`);
      });
    }
  }
});

test('the pitch’s markup is in the order it is seen: the lines from the keeper, each row from the back, left to right', () => {
  for (const formation of Object.keys(STANDING)) {
    const s = withFormation(formation),
      html = pitchBoardHtml(s, entry, { avatar }),
      pitch = html.slice(html.indexOf('class="pt-pitch'), html.indexOf('class="pt-side')),
      places = [
        ...pitch.matchAll(
          /class="pt-slot[^"]*" style="--x:([\d.]+);--y:([\d.]+);--r:(\d+);--c0:(\d+);--c1:(\d+)"/g,
        ),
      ].map(m => ({ x: +m[1], y: +m[2], r: +m[3] })),
      model = pitchModel(s, entry);
    assert.equal(places.length, 11, formation);
    assert.deepEqual(
      places.map(p => p.y),
      model.slots.map(slot => slot.y),
      formation,
    );
    for (const line of model.lines)
      line.slots.forEach((slot, i) => {
        const before = line.slots[i - 1];
        if (before)
          assert.ok(
            before.row > slot.row || (before.row === slot.row && before.y < slot.y),
            `${formation}: ${before.pos} is read before ${slot.pos}`,
          );
      });
  }
  assert.ok(
    !/order:\s*var\(--y\)/.test(
      fs.readFileSync(new URL('../src/ui/css/pitchboard.css', import.meta.url), 'utf8'),
    ),
    'no CSS reorders the places',
  );
});

// A level playoff match decided by kicks from the mark (soccer/season.js finish: `won` from the kicks, `shootout`
// { us, them } kept on the result and on s.lastGame) says so wherever its result is shown, so a "Win 2–2" is never
// left unexplained: the Journal's tile, the result dialog, the rail's last game, the ticker and Game day's last line.
test('a playoff match won or lost on penalty kicks says so wherever its result is shown', () => {
  for (const won of [true, false]) {
    const s = structuredClone(soccer.mid),
      r = s.results.at(-1);
    Object.assign(r, { home: 2, away: 2, won, shootout: won ? { us: 5, them: 4 } : { us: 3, them: 4 } });
    delete r.tied;
    s.lastGame = {
      ...s.lastGame,
      week: r.week,
      opp: r.opponent,
      won,
      tied: false,
      score: { us: 2, them: 2 },
      shootout: r.shootout,
    };
    const kicks = won ? '5–4' : '3–4',
      words = `${kicks} on penalty kicks`;
    assert.ok(entry.validSave(JSON.parse(JSON.stringify(s))), 'a valid save');
    const tile = gameTiles(s).tiles[s.results.length - 1];
    assert.deepEqual(tile.shootout, r.shootout);
    const shown = resultHtml(tile);
    assert.ok(shown.includes(`PKs ${kicks}`) && shown.includes(words), shown);
    clean(tileHtml(tile, { lead: '01', said: 'Game 1' }));
    assert.ok(trailHtml(trailRows(s)).includes(words), 'the decision trail’s row');
    const dialog = sportResultHtml(r, entry, { state: s, avatar, reason: 'Why', recap: '', next: '' });
    assert.ok(dialog.includes(words), 'the result dialog');
    assert.deepEqual(railModel(s, 'bracket').last.shootout, r.shootout, 'the rail’s last game');
    const ticker = tickerModel(s).items.find(x => x.id === 'result');
    assert.ok(ticker.text.includes(words), ticker.text);
    assert.ok(lastGame(s).text.includes(words), lastGame(s).text);
  }
  // a game with no kicks says nothing of them
  const plain = gameTiles(soccer.mid).tiles.find(x => x.score);
  assert.equal(plain.shootout, undefined);
  assert.ok(!resultHtml(plain).includes('PKs'));
  const rail = fs.readFileSync(new URL('../src/ui/rail.js', import.meta.url), 'utf8');
  assert.match(
    rail,
    /r\.shootout \? ` · \$\{esc\(shootoutText\(r\.shootout\)\)\}` : ''/,
    'the rail card says it',
  );
});
