// The Real Kangs data page (src/ui/views/data.js): which game the hero plate shows, each team's record, the season
// grouped Upcoming / Final, and the markup. Every figure is read against the snapshot or a small schedule built here,
// never a literal the page could repeat by accident.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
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
import { setLanguage, LANGUAGES, t, formatDate, formatDateTime } from '../src/i18n/index.js';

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
const page = (extra = {}) =>
  dataHtml({ data: snapshot, pick: 'jv', coached: 'jv', kangsLogo: '/kangs.png', ...extra });

// ---- The hero's choice ----

test('the hero is the next game: the first without a final score, whatever was played before it', () => {
  const games = [game('Bothell', 61, 50), game('Redmond'), game('Juanita')];
  assert.deepEqual(heroChoice(games), { kind: 'next', game: games[1] });
});

test('the hero is the next game from the first day, before any score exists', () => {
  const games = [game('Bothell'), game('Redmond')];
  assert.deepEqual(heroChoice(games), { kind: 'next', game: games[0] });
});

test('with nothing upcoming the hero is the last result', () => {
  const games = [game('Bothell', 61, 50), game('Redmond', 40, 52)];
  assert.deepEqual(heroChoice(games), { kind: 'last', game: games[1] });
});

test('a team with no games has no hero', () => {
  assert.equal(heroChoice([]), null);
  assert.equal(heroChoice(undefined), null);
});

test('a score counts only when both numbers are published', () => {
  const half = game('Bothell', 61, null);
  assert.equal(hasScore(half), false);
  assert.deepEqual(heroChoice([half]), { kind: 'next', game: half });
});

// ---- The record ----

test('a team’s record counts its wins, its losses and what is still to come', () => {
  const games = [game('A', 61, 50), game('B', 40, 52), game('C', 70, 66), game('D')];
  assert.deepEqual(teamRecord(games), { wins: 2, losses: 1, upcoming: 1 });
  assert.equal(recordText(teamRecord(games)), '2–1');
});

test('each team of the snapshot has its own record, and every game is counted once', () => {
  for (const key of LEVELS) {
    const games = snapshot.levels[key].games,
      r = teamRecord(games);
    assert.equal(r.wins + r.losses + r.upcoming, games.length, key);
    assert.equal(r.wins, games.filter(g => hasScore(g) && g.points > g.against).length, key);
    assert.equal(r.upcoming, games.filter(g => !hasScore(g)).length, key);
  }
});

test('the records differ when the teams’ results do', () => {
  const d = withGames([game('A', 61, 50), game('B', 40, 52), game('C', 70, 66)], 'jv');
  assert.deepEqual(teamRecord(d.levels.jv.games), { wins: 2, losses: 1, upcoming: 0 });
  assert.deepEqual(teamRecord(d.levels.varsity.games), teamRecord(snapshot.levels.varsity.games));
});

// ---- The season's groups ----

test('the season is grouped: upcoming in schedule order, finals with the latest first, nothing dropped', () => {
  const games = [game('A', 61, 50), game('B', 40, 52), game('C'), game('D')],
    g = seasonGroups(games);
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
  const next = heroChoice(snapshot.levels.jv.games).game;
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
  assert.equal(count(list, 'dk-game dk-next'), 1, 'one game is the next');
  assert.ok(list.indexOf('dk-game dk-next') < list.indexOf('>Dayton<'));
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
  assert.equal(none.includes(t('data.noFinal')), r.wins + r.losses === 0);
  const all = page({ data: withGames([game('Anacortes', 61, 50)]) });
  assert.ok(all.includes(t('data.noUpcoming')));
  assert.ok(!all.includes(t('data.noFinal')));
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
  for (const m of css.matchAll(/font(?:-size)?:[^;]*?(\d+(?:\.\d+)?)px[^;]*;/g))
    assert.match(m[0], /var\(--ts, 1\)/, `${m[0]} follows the text size`);
  assert.ok(
    !/transition:[^;]*\b(width|height|top|left|margin|padding)\b/.test(css),
    'only paint and transform move',
  );
});
