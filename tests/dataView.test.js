// The Real Kangs data page (src/ui/views/data.js): which game the hero plate shows, each team's record, the season
// grouped Upcoming / Final, and the markup. Every figure is read against the snapshot or a small schedule built here,
// never a literal the page could repeat by accident.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  gameStates,
  heroChoice,
  teamRecord,
  seasonGroups,
  recordText,
  dataHtml,
  sourceName,
  TEAM_PICKER,
} from '../src/ui/views/data.js';
import { hasScore } from '../src/ui/lists.js';
import { esc } from '../src/ui/html.js';
import { setLanguage, LANGUAGES, t, formatDate, formatDay, formatDateTime } from '../src/i18n/index.js';

const snapshot = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const count = (text, part) => text.split(part).length - 1;
const LEVELS = Object.keys(snapshot.levels);

const game = (opponent, points = null, against = null, extra = {}) => ({
  date: '12/1/2026',
  time: '7:15 PM',
  opponent,
  points,
  against,
  venue: `${opponent} HS`,
  type: 'Conference',
  home: false,
  ...extra,
});
// A snapshot of one team whose schedule is `games`, the other teams as published.
const withGames = (games, level = 'jv') => ({
  ...snapshot,
  levels: { ...snapshot.levels, [level]: { ...snapshot.levels[level], games } },
});
// Dates the tests stand on. `game()` is dated 12/1/2026, so BEFORE has every unscored game still to come.
const BEFORE = new Date(2026, 10, 1),
  DEC_10 = new Date(2026, 11, 10),
  AFTER = new Date(2027, 5, 1);
const on = (date, opponent, points = null, against = null) => game(opponent, points, against, { date });
const page = (extra = {}) =>
  dataHtml({ data: snapshot, today: BEFORE, pick: 'jv', coached: 'jv', kangsLogo: '/kangs.png', ...extra });
const kinds = (games, today) => gameStates(games, today).map(x => x.state);

// ---- The hero's choice ----

test('the hero is the next game: the first without a final score, whatever was played before it', () => {
  const games = [game('Bothell', 61, 50), game('Redmond'), game('Juanita')];
  assert.deepEqual(heroChoice(games, BEFORE), { kind: 'next', game: games[1] });
});

test('the hero is the next game from the first day, before any score exists', () => {
  const games = [game('Bothell'), game('Redmond')];
  assert.deepEqual(heroChoice(games, BEFORE), { kind: 'next', game: games[0] });
});

test('with nothing upcoming the hero is the last result', () => {
  const games = [game('Bothell', 61, 50), game('Redmond', 40, 52)];
  assert.deepEqual(heroChoice(games, BEFORE), { kind: 'last', game: games[1] });
});

test('a team with no games has no hero', () => {
  assert.equal(heroChoice([], BEFORE), null);
  assert.equal(heroChoice(undefined, BEFORE), null);
});

test('a score counts only when both numbers are published', () => {
  const half = game('Bothell', 61, null);
  assert.equal(hasScore(half), false);
  assert.deepEqual(heroChoice([half], BEFORE), { kind: 'next', game: half });
});

// ---- The record ----

test('a team’s record counts its wins and its losses from published finals only', () => {
  const games = [game('A', 61, 50), game('B', 40, 52), game('C', 70, 66), game('D'), game('E', 61, null)];
  assert.deepEqual(teamRecord(games), { wins: 2, losses: 1, ties: 0 });
  assert.equal(recordText(teamRecord(games)), '2–1');
});

test('a tie is a tie, not a loss: the record grows a third number only once there is one', () => {
  const games = [game('A', 61, 50), game('B', 55, 55), game('C', 40, 52)];
  assert.deepEqual(teamRecord(games), { wins: 1, losses: 1, ties: 1 });
  assert.equal(recordText(teamRecord(games)), '1–1–1');
  assert.equal(recordText({ wins: 3, losses: 2, ties: 0 }), '3–2');
});

test('each team of the snapshot has its own record, counted from its scored games', () => {
  for (const key of LEVELS) {
    const games = snapshot.levels[key].games,
      r = teamRecord(games);
    assert.equal(r.wins + r.losses + r.ties, games.filter(hasScore).length, key);
    assert.equal(r.wins, games.filter(g => hasScore(g) && g.points > g.against).length, key);
  }
});

test('the records differ when the teams’ results do', () => {
  const d = withGames([game('A', 61, 50), game('B', 40, 52), game('C', 70, 66)], 'jv');
  assert.deepEqual(teamRecord(d.levels.jv.games), { wins: 2, losses: 1, ties: 0 });
  assert.deepEqual(teamRecord(d.levels.varsity.games), teamRecord(snapshot.levels.varsity.games));
});

test('a past game without a score never counts for or against the record', () => {
  const games = [on('12/1/2026', 'A'), on('12/5/2026', 'B', 61, 50)];
  assert.deepEqual(teamRecord(games), { wins: 1, losses: 0, ties: 0 });
});

// ---- What is past, what is next ----

test('an unscored game dated before today is "unpublished", today’s and later ones are upcoming', () => {
  const games = [on('12/1/2026', 'A'), on('12/10/2026', 'B'), on('12/14/2026', 'C'), on('1/5/2027', 'D')];
  assert.deepEqual(kinds(games, DEC_10), ['unpublished', 'upcoming', 'upcoming', 'upcoming']);
  assert.deepEqual(kinds(games, BEFORE), ['upcoming', 'upcoming', 'upcoming', 'upcoming']);
  assert.deepEqual(kinds(games, AFTER), ['unpublished', 'unpublished', 'unpublished', 'unpublished']);
});

test('the next game is the first unscored game dated today or later, not a past one', () => {
  const games = [on('12/1/2026', 'A'), on('12/5/2026', 'B'), on('12/10/2026', 'C'), on('12/14/2026', 'D')];
  assert.deepEqual(heroChoice(games, DEC_10), { kind: 'next', game: games[2] }, 'today’s game is the next');
  assert.deepEqual(heroChoice(games, new Date(2026, 11, 11)), { kind: 'next', game: games[3] });
});

test('the time of day does not matter: a game today is still to come at 11 pm', () => {
  const games = [on('12/10/2026', 'A')];
  assert.deepEqual(kinds(games, new Date(2026, 11, 10, 23, 59)), ['upcoming']);
  assert.deepEqual(kinds(games, new Date(2026, 11, 11, 0, 1)), ['unpublished']);
});

test('the gap: an unscored game before a later final is "unpublished", never next or upcoming', () => {
  // a postponed or never-scored game, then two finals, then games to come; today is before all of them
  const games = [game('A', 61, 50), game('Gap'), game('C', 40, 52), game('D'), game('E')];
  assert.deepEqual(kinds(games, BEFORE), ['final', 'unpublished', 'final', 'upcoming', 'upcoming']);
  assert.deepEqual(heroChoice(games, BEFORE), { kind: 'next', game: games[3] });
  const g = seasonGroups(games, BEFORE);
  assert.deepEqual(
    g.upcoming.map(x => x.opponent),
    ['D', 'E'],
  );
  assert.deepEqual(
    g.unpublished.map(x => x.opponent),
    ['Gap'],
  );
  assert.deepEqual(
    g.final.map(x => x.opponent),
    ['C', 'A'],
  );
});

test('with nothing still to come the hero is the latest published result, though later games have no score', () => {
  const games = [on('12/1/2026', 'A', 61, 50), on('12/5/2026', 'B', 40, 52), on('12/8/2026', 'C')];
  assert.deepEqual(heroChoice(games, DEC_10), { kind: 'last', game: games[1] });
});

test('with no score at all and nothing to come the hero is the latest past game, as unpublished', () => {
  const games = [on('12/1/2026', 'A'), on('12/5/2026', 'B')];
  assert.deepEqual(heroChoice(games, DEC_10), { kind: 'unpublished', game: games[1] });
});

test('a date that cannot be read is never called past', () => {
  assert.deepEqual(kinds([on('TBD', 'A')], AFTER), ['upcoming']);
});

test('every game is in exactly one group, whatever the date', () => {
  for (const key of LEVELS)
    for (const today of [BEFORE, DEC_10, AFTER]) {
      const games = snapshot.levels[key].games,
        g = seasonGroups(games, today);
      assert.equal(g.upcoming.length + g.unpublished.length + g.final.length, games.length, key);
      assert.equal(new Set([...g.upcoming, ...g.unpublished, ...g.final]).size, games.length, key);
    }
});

// ---- The season's groups ----

test('the season is grouped: upcoming in schedule order, finals with the latest first, nothing dropped', () => {
  const games = [game('A', 61, 50), game('B', 40, 52), game('C'), game('D')],
    g = seasonGroups(games, BEFORE);
  assert.deepEqual(
    g.upcoming.map(x => x.opponent),
    ['C', 'D'],
  );
  assert.deepEqual(
    g.final.map(x => x.opponent),
    ['B', 'A'],
  );
  assert.equal(g.upcoming.length + g.final.length, games.length);
});

// ---- The markup ----

test('the hero plate shows the coached team’s next game from the snapshot, whichever team’s tab is open', () => {
  const next = heroChoice(snapshot.levels.jv.games, BEFORE).game;
  for (const pick of LEVELS) {
    const hero = /<section class="card dk-hero[\s\S]*?<\/section>/.exec(page({ pick }))[0];
    assert.ok(hero.includes(t('bracket.status.next')), 'it says it is the next game');
    assert.ok(hero.includes(t('team.jv')), 'and whose');
    assert.ok(hero.includes(next.opponent));
    assert.ok(hero.includes(formatDate(next.date)));
    assert.ok(hero.includes(next.venue));
    assert.equal(hero.match(/class="dk-crest[ "]/g).length, 2, 'the Kangs’ crest and the opponent’s');
    assert.ok(!/<button|class="[^"]*\bprimary\b/.test(hero), 'it informs; it is no button, and never purple');
  }
});

test('with nothing upcoming the hero is the last result: the score and W or L in words', () => {
  const last = game('Redmond', 40, 52, { home: true }),
    html = page({ data: withGames([game('Bothell', 61, 50), last]) }),
    hero = /<section class="card dk-hero[\s\S]*?<\/section>/.exec(html)[0];
  assert.ok(hero.includes(t('rail.last')));
  assert.ok(hero.includes('Redmond'));
  assert.match(hero, /dk-hero-score[^>]*>40–<b>52<\/b>/, 'the score, the winner’s number bold');
  assert.ok(hero.includes(t('result.loss')), 'the loss is said in words');
  assert.ok(!hero.includes(t('bracket.status.next')));
});

test('a team with no games published says so in the hero', () => {
  const hero = /<section class="card dk-hero[\s\S]*?<\/section>/.exec(page({ data: withGames([]) }))[0];
  assert.ok(hero.includes(t('data.noGames')));
  assert.ok(!/class="dk-crest[ "]/.test(hero));
});

test('the freshness strip names the source as a link, the last successful check, and keeps the update button', () => {
  const html = page(),
    strip = /<section class="dk-src[\s\S]*?<\/section>/.exec(html)[0];
  assert.ok(strip.includes(`href="${esc(snapshot.source)}"`), 'the link is the snapshot’s own source');
  assert.match(strip, /target="_blank" rel="noreferrer"/);
  assert.ok(strip.includes(`>${sourceName(snapshot.source)}<`), 'named by the site the link points to');
  assert.equal(sourceName('https://www.example.org/team/?a=1'), 'example.org');
  assert.equal(sourceName('not a link'), 'not a link');
  assert.ok(strip.includes(t('a11y.newTab')));
  assert.ok(strip.includes(formatDateTime(snapshot.checkedAt)), 'the date is the snapshot’s checkedAt');
  assert.match(
    strip,
    /<button class="secondary[^"]*" data-action="refresh"/,
    'the update button, a secondary',
  );
  assert.ok(strip.includes(t('data.noStats')), 'no individual statistics, said plainly');
  assert.ok(strip.includes(t('data.safe')), 'and that an update never changes a saved season');
  assert.ok(!/class="[^"]*\bprimary\b/.test(html), 'the page draws no purple button of its own');
});

test('the team tabs are one segmented row: each team with its record, the open one checked, the coached one marked', () => {
  const html = page({ pick: 'varsity', coached: 'c' }),
    radios = [...html.matchAll(/<button [^>]*role="radio"[^>]*>.*?<\/button>/g)].map(m => m[0]);
  assert.match(html, /role="radiogroup"[^>]*data-picker="data-team"/);
  assert.equal(radios.length, LEVELS.length);
  for (const [i, key] of LEVELS.entries()) {
    assert.ok(radios[i].includes(`data-key="${key}"`));
    assert.ok(radios[i].includes(t(`team.${key}`)));
    assert.ok(
      radios[i].includes(recordText(teamRecord(snapshot.levels[key].games))),
      `${key} shows its record`,
    );
    assert.equal(radios[i].includes('aria-checked="true"'), key === 'varsity');
    assert.equal(
      radios[i].includes(`data-yours="${t('data.yours')}"`),
      key === 'c',
      `${key} marked only if coached`,
    );
  }
});

test('the season list has every game of the open team once, upcoming first with the next game flagged', () => {
  const games = [game('Anacortes', 61, 50), game('Blaine', 40, 52), game('Cashmere'), game('Dayton')],
    html = page({ data: withGames(games) }),
    list = /<section class="card dk-season[\s\S]*?<\/section>/.exec(html)[0];
  assert.equal(count(list, '<li class="dk-game'), games.length);
  const order = ['Cashmere', 'Dayton', 'Blaine', 'Anacortes'].map(n => list.indexOf(`>${n}<`));
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
    'upcoming in order, then finals from the latest',
  );
  assert.ok(order.every(i => i > 0));
  assert.equal(count(list, 'dk-game dk-upcoming dk-next'), 1, 'one game is the next');
  assert.ok(list.indexOf('dk-game dk-upcoming dk-next') < list.indexOf('>Dayton<'));
  assert.ok(list.indexOf(t('data.upcoming')) < list.indexOf(t('data.final')), 'Upcoming, then Final');
});

test('a final shows W or L as a chip with the word, and the winner’s score bold', () => {
  const html = page({ data: withGames([game('Anacortes', 61, 50), game('Blaine', 40, 52)]) }),
    rows = [...html.matchAll(/<li class="dk-game[\s\S]*?<\/li>/g)].map(m => m[0]),
    won = rows.find(r => r.includes('Anacortes')),
    lost = rows.find(r => r.includes('Blaine'));
  assert.match(won, /dk-chip dk-w/);
  assert.ok(won.includes(t('journal.col.w')) && won.includes(t('result.win')));
  assert.match(won, /<b>61<\/b>–50/);
  assert.match(lost, /dk-chip dk-l/);
  assert.ok(lost.includes(t('journal.col.l')) && lost.includes(t('result.loss')));
  assert.match(lost, /40–<b>52<\/b>/);
});

test('a group with nothing in it says so instead of vanishing', () => {
  const none = page(); // the snapshot's own state decides which line shows
  const r = teamRecord(snapshot.levels.jv.games);
  assert.equal(none.includes(t('data.noFinal')), r.wins + r.losses + r.ties === 0);
  const all = page({ data: withGames([game('Anacortes', 61, 50)]) });
  assert.ok(all.includes(t('data.noUpcoming')));
  assert.ok(!all.includes(t('data.noFinal')));
});

test('a past game without a score says "Score not published yet" in a dashed tag, with no W, L or score', () => {
  const games = [on('12/1/2026', 'Anacortes'), on('12/5/2026', 'Blaine'), on('12/14/2026', 'Cashmere')],
    html = page({ data: withGames(games), today: DEC_10 }),
    rows = [...html.matchAll(/<li class="dk-game[\s\S]*?<\/li>/g)].map(m => m[0]),
    past = rows.filter(r => r.includes('data-state="unpublished"'));
  assert.equal(past.length, 2);
  for (const r of past) {
    assert.match(r, /dk-tag dk-unpublished/);
    assert.ok(r.includes(t('data.unpublished')));
    assert.ok(!/dk-chip|dk-score|dk-flag/.test(r), 'no result is invented, and it is not the next game');
  }
  const next = rows.find(r => r.includes('dk-next'));
  assert.ok(next.includes('Cashmere'), 'the next game is the one still to come');
  assert.equal(count(html, 'dk-game dk-upcoming dk-next'), 1);
  // the list: upcoming, then the unpublished from the latest back
  const order = ['Cashmere', 'Blaine', 'Anacortes'].map(n => html.lastIndexOf(`>${n}<`));
  assert.deepEqual(
    order,
    [...order].sort((a, b) => a - b),
  );
  // and the hero is the game to come, not Dec 1
  const hero = /<section class="card dk-hero[\s\S]*?<\/section>/.exec(html)[0];
  assert.ok(hero.includes('Cashmere') && !hero.includes('Anacortes'));
});

test('with no score and nothing to come the hero names the latest game and says its score is not published', () => {
  const games = [on('12/1/2026', 'Anacortes'), on('12/5/2026', 'Blaine')],
    html = page({ data: withGames(games), today: DEC_10 }),
    hero = /<section class="card dk-hero[\s\S]*?<\/section>/.exec(html)[0];
  assert.match(hero, /dk-hero-unpublished/);
  assert.ok(hero.includes(t('data.latest')) && hero.includes('Blaine'));
  assert.ok(hero.includes(t('data.unpublished')));
  assert.ok(!/dk-chip|dk-hero-score/.test(hero), 'no result is invented');
  assert.ok(!hero.includes(t('bracket.status.next')));
  assert.ok(html.includes(t('data.noUpcoming')));
});

test('the group of unpublished games shows only when there is one', () => {
  // a schedule built here: the published one may hold a game whose score never came (JV's 12/5 Redmond game did)
  const none = page({ data: withGames([game('Blaine', 61, 50), game('Anacortes')]) });
  assert.equal(count(none, 'data-state="unpublished"'), 0);
  assert.equal(count(none, `>${t('data.unpublished')} <`), 0, 'no empty group');
  // the published schedule before its first game: only an unscored game with a final after it is unpublished
  const jv = snapshot.levels.jv.games,
    gaps = jv.filter((g, i) => !hasScore(g) && i < jv.findLastIndex(hasScore)).length,
    early = page();
  assert.equal(count(early, 'data-state="unpublished"'), gaps);
  assert.equal(count(early, `>${t('data.unpublished')} <`), gaps ? 1 : 0, 'one group, or none');
  const some = page({ today: AFTER });
  assert.equal(
    count(some, 'data-state="unpublished"'),
    snapshot.levels.jv.games.filter(g => !hasScore(g)).length,
  );
});

test('a tie is drawn as T with its word, neither score bold, and the tab shows it', () => {
  const html = page({ data: withGames([game('Anacortes', 55, 55), game('Blaine', 61, 50)]) }),
    row = [...html.matchAll(/<li class="dk-game[\s\S]*?<\/li>/g)]
      .map(m => m[0])
      .find(r => r.includes('Anacortes'));
  assert.match(row, /dk-chip dk-t /);
  assert.ok(row.includes(t('data.tieShort')) && row.includes(t('data.tie')));
  assert.ok(!row.includes(t('result.loss')), 'a tie is not a loss');
  assert.match(row, /<span class="dk-score">55–55<\/span>/);
  assert.ok(html.includes(`${t('team.jv')} 1–0–1`));
});

test('words that stand side by side are separated for a screen reader', () => {
  const text = h => h.replace(/<[^>]+>/g, ''),
    html = page({ data: withGames([game('Blaine', 61, 50), game('Anacortes')]) }),
    season = text(/<section class="card dk-season[\s\S]*?<\/section>/.exec(html)[0]),
    hero = text(/<section class="card dk-hero[\s\S]*?<\/section>/.exec(html)[0]);
  assert.ok(season.includes(`${t('data.upcoming')} 1`), 'a group’s name, then its count');
  assert.ok(season.includes(`${t('data.final')} 1`));
  assert.ok(season.includes(`${formatDay('12/1/2026')} 7:15 PM`), 'a row’s date, then its time');
  assert.ok(hero.includes(`${formatDate('12/1/2026')} 7:15 PM`), 'the hero’s date, then its time');
  assert.ok(hero.includes('Anacortes Anacortes HS'), 'the opponent, then where');
});

test('the strip says "dated snapshot" once', () => {
  const strip = /<section class="dk-src[\s\S]*?<\/section>/.exec(page())[0].toLowerCase();
  assert.equal(strip.match(/\bdated\b/g).length, 1);
  assert.equal(count(strip, 'snapshot'), 2, 'the badge and the button, not the notes');
});

test('a jersey number the game assigned is marked on its badge and explained by the note; a published one is not', () => {
  const c = page({ pick: 'c', coached: 'c' }),
    assigned = snapshot.levels.c.players.filter(p => p.numberAssigned).length;
  assert.ok(assigned > 0, 'the snapshot has assigned numbers to show');
  assert.equal(count(c, 'dk-num dk-num-set'), assigned);
  assert.ok(c.includes(t('data.assignedTitle')));
  assert.ok(c.includes(t('data.assignedNote')));
  const v = page({ pick: 'varsity' });
  assert.equal(
    count(v, 'dk-num dk-num-set'),
    snapshot.levels.varsity.players.filter(p => p.numberAssigned).length,
  );
  assert.equal(
    v.includes(t('data.assignedNote')),
    snapshot.levels.varsity.players.some(p => p.numberAssigned),
  );
});

test('the roster is the open team’s, and a name still on the coached roster opens that player', () => {
  const players = snapshot.levels.jv.players,
    html = page({ ownId: name => (name === players[0].name ? 'p7' : null) });
  for (const p of players) assert.ok(html.includes(esc(p.name)), p.name);
  assert.equal(count(html, 'class="player-link"'), 1);
  assert.match(html, /<button class="player-link" data-action="player" data-id="p7">/);
});

test('an opponent’s roster says whether its names are KingCo’s or fictional', () => {
  const opponents = {
    Bothell: { real: true, players: [{ number: 1, name: 'Real One' }] },
    Nowhere: { real: false, players: [{ number: 2, name: 'Made Up' }] },
  };
  const d = { ...snapshot, levels: { ...snapshot.levels, jv: { ...snapshot.levels.jv, opponents } } },
    html = page({ data: d }),
    blocks = [...html.matchAll(/<li class="dk-opp-team[\s\S]*?<\/li>/g)].map(m => m[0]);
  assert.equal(blocks.length, 2);
  assert.match(blocks[0], /dk-tag dk-real/);
  assert.ok(blocks[0].includes(t('data.oppReal')) && !blocks[0].includes(t('data.oppFictional')));
  assert.match(blocks[1], /dk-tag dk-fiction/);
  assert.ok(blocks[1].includes(t('data.oppFictional')) && !blocks[1].includes(t('data.oppReal')));
});

test('text from the snapshot is escaped', () => {
  const evil = '<img src=x onerror=1>',
    d = withGames([game(evil, null, null, { venue: evil })]),
    html = page({
      data: { ...d, levels: { ...d.levels, jv: { ...d.levels.jv, players: [{ number: 1, name: evil }] } } },
    });
  assert.ok(!html.includes(evil));
  assert.ok(html.includes('&lt;img'));
});

test('the page renders in every language, with the snapshot’s own figures', async () => {
  try {
    for (const { code } of LANGUAGES) {
      await setLanguage(code);
      const html = page();
      assert.ok(html.includes(t('data.yours')), code);
      assert.ok(html.includes(formatDateTime(snapshot.checkedAt)), code);
      assert.ok(
        !html.includes('undefined') && !/\bdata\.[a-zA-Z]+\b/.test(html),
        `${code}: no missing string`,
      );
    }
  } finally {
    await setLanguage('en');
  }
});

// ---- Where the page stands ----

test('the screen draws the view, keeps the update action, and reads the team from the picker', () => {
  const screen = read('../src/ui/screens/season.js'),
    actions = read('../src/ui/actions.js');
  assert.match(screen, /dataHtml\(/);
  assert.match(actions, /refresh: \(\) => refresh\(\)/);
  assert.match(actions, /el\.id === TEAM_PICKER/);
  assert.equal(TEAM_PICKER, 'data-team');
  assert.match(read('../src/main.js'), /import '\.\/ui\/css\/data\.css'/);
});

test('the page’s stylesheet takes its colours from tokens and its sizes from the text scale', () => {
  const css = read('../src/ui/css/data.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.deepEqual(css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [], [], 'no hex colours');
  // The hero and the season are query boxes: 16px of their own at any text size, which sets no text (what is in them
  // takes back the page's size), so their em breakpoints keep their px at any text size and Safari zoom (live.css;
  // tests/zoomSafe.test.js keeps every query box so).
  const QUERY_BOXES = /\.dk-(?:hero|season) \{\s*container-type: inline-size;\s*font-size: 16px;\s*\}/g;
  assert.equal(
    count(css, ':where(.dk-hero, .dk-season) > * {\n  font-size: calc(15px * var(--ts, 1) * var(--ls, 1));'),
    1,
    'their contents take it back',
  );
  for (const m of css.replace(QUERY_BOXES, '').matchAll(/font(?:-size)?:[^;]*?(\d+(?:\.\d+)?)px[^;]*;/g))
    assert.match(m[0], /var\(--ts, 1\)/, `${m[0]} follows the text size`);
  assert.equal(css.match(QUERY_BOXES)?.length, 2, 'the two query boxes');
  assert.ok(!/--tier-gold|var\(--score\)/.test(css), 'one gold, and it is not the tier’s or the score’s');
  assert.equal(count(css, 'var(--sec-team)'), 1, 'the section gold is named once, as --dk-next');
  assert.equal(count(css, '--dk-next: var(--sec-team)'), 1);
  const a11y = read('../src/a11y.css'),
    block = a11y.slice(a11y.indexOf('The Real Kangs data page'));
  assert.ok(!/var\(--score\)/.test(block) && /var\(--dk-next\)/.test(block), 'in high contrast too');
  assert.match(
    css,
    /grid-template-columns: calc\(76px \* var\(--ts, 1\) \* var\(--ls, 1\)\)/,
    'the date column',
  );
  assert.deepEqual(css.match(/calc\(\d+px \* var\(--ts, 1\)\)/g) ?? [], [], 'no size leaves out --ls');
  assert.ok(
    !/transition:[^;]*\b(width|height|top|left|margin|padding)\b/.test(css),
    'only paint and transform move',
  );
});
