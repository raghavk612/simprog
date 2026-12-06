import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { ACHIEVEMENTS } from '../src/achievements.js';
import { YOU } from '../src/league.js';
import { LANGUAGES, counted, setLanguage, t } from '../src/i18n/index.js';
import { standingsRows } from '../src/ui/lists.js';
import { esc } from '../src/ui/html.js';
import {
  FORM_GAMES,
  LEADER_STATS,
  leagueModel,
  reorderFrom,
  leadersModel,
  trophyModel,
  perGame,
  progressShare,
  leagueTableHtml,
  leadersHtml,
  trophyCaseHtml,
} from '../src/ui/views/standings.js';

// The Standings page's models and markup (src/ui/views/standings.js): the League table with its form strip and its
// moves, the season leaders and the trophy case.
const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const WEEKS = 8;
const fresh = () => E.createGame(data, 'Taylor', 'standard', 7);
const played = (weeks = WEEKS) => E.playTo(fresh(), weeks);
const ctx = {
  avatar: p => `<svg data-portrait="${p.id}"></svg>`,
  kangsLogo: '/images/kangs-logo-white.png',
  team: 'Junior Varsity',
  estSrc: 'last season',
};
const count = (text, part) => text.split(part).length - 1;
const rowOf = (markup, team) =>
  new RegExp(`<tr role="row" class="lg-row[^"]*" data-team="${team}">.*?</tr>`, 's').exec(markup)?.[0] ?? '';
const byName = model => Object.fromEntries(model.rows.map(r => [r.name, r]));

// ---- The League table's model ----

test('the table’s rows are the Standings ranking, each with its crest and the Kangs’ row marked', () => {
  // Arrange
  const s = played();

  // Act
  const model = leagueModel(s);

  // Assert
  assert.deepEqual(
    model.rows.map(r => [r.rank, r.name, r.w, r.l, r.you]),
    standingsRows(s.standings).map(r => [r.rank, r.name, r.w, r.l, r.you]),
  );
  const rows = byName(model);
  assert.equal(rows[YOU].you, true);
  assert.equal(rows[YOU].logo, null, 'the Kangs’ mark comes from the page, not the opponents’ logos');
  assert.match(rows.Bothell.logo, /images\/opponents\/bothell\.png$/);
  assert.equal(rows.Bothell.letters, 'BOT');
});

test('the form strip is a school’s last five games, oldest first, and the Kangs’ is their own results', () => {
  const s = played(),
    rows = byName(leagueModel(s));
  assert.deepEqual(
    rows[YOU].form,
    s.results.slice(-FORM_GAMES).map(r => r.won),
  );
  for (const r of Object.values(rows)) {
    assert.ok(r.form.length <= FORM_GAMES, r.name);
    assert.equal(
      r.form.length,
      Math.min(FORM_GAMES, r.w + r.l),
      `${r.name}: as many dots as games, up to five`,
    );
    assert.ok(
      r.form.filter(Boolean).length <= r.w,
      `${r.name}: no more wins in the strip than in the record`,
    );
  }
});

test('a school whose record the save cannot retell has no form, and nobody has a move', () => {
  // Arrange: standings made some other way than the season's rounds
  const s = played();
  s.standings.Redmond.l += 1;

  // Act
  const rows = byName(leagueModel(s));

  // Assert
  assert.equal(rows.Redmond.form, null);
  assert.ok(rows.Bothell.form.length > 0, 'the others keep theirs');
  assert.ok(Object.values(rows).every(r => r.move === null));
  assert.equal(leagueModel(s).before, null);
});

test('a move is the places gained since last week’s table, and there is none before the second game', () => {
  // Arrange
  const earlier = played(WEEKS - 1),
    now = played(WEEKS);
  const was = Object.fromEntries(standingsRows(earlier.standings).map(r => [r.name, r.rank]));

  // Act
  const model = leagueModel(now);

  // Assert
  for (const r of model.rows) assert.equal(r.move, was[r.name] - r.rank, r.name);
  assert.ok(model.rows.some(r => r.move > 0) && model.rows.some(r => r.move < 0), 'some rose and some fell');
  assert.deepEqual(
    model.before,
    standingsRows(earlier.standings).map(r => r.name),
  );
  for (const weeks of [0, 1]) {
    const first = leagueModel(played(weeks));
    assert.equal(first.before, null, `after ${weeks} games`);
    assert.ok(first.rows.every(r => r.move === null));
  }
});

test('a save from before the standings were kept lists the Kangs and the schools they met, with only their own form', () => {
  // Arrange
  const s = played(3);
  delete s.standings;

  // Act
  const model = leagueModel(s),
    rows = byName(model);

  // Assert
  assert.deepEqual([rows[YOU].w, rows[YOU].l], [s.wins, s.losses]);
  assert.equal(model.rows.length, 1 + new Set(s.results.map(r => r.opponent)).size);
  assert.deepEqual(
    rows[YOU].form,
    s.results.map(r => r.won),
  );
  assert.ok(model.rows.filter(r => !r.you).every(r => r.form === null && r.move === null));
});

test('the table’s key changes with the games played, and the reorder starts from last week only for a table not yet shown', () => {
  // Arrange
  const model = leagueModel(played()),
    earlier = leagueModel(played(WEEKS - 1));

  // Act and assert
  assert.notEqual(model.key, earlier.key);
  assert.deepEqual(reorderFrom(model, earlier.key), model.before, 'a new table: from last week’s order');
  assert.deepEqual(reorderFrom(model, null), model.before, 'never shown before');
  assert.equal(reorderFrom(model, model.key), null, 'shown already: nothing moves');
  assert.equal(reorderFrom(leagueModel(played(1)), null), null, 'no table to have moved from');
  const still = { ...model, before: model.rows.map(r => r.name) };
  assert.equal(reorderFrom(still, null), null, 'nobody changed places');
});

// ---- The League table's markup ----

test('the table is a table for a screen reader: its roles, a header per column and a row header per school', () => {
  const s = played(),
    markup = leagueTableHtml(leagueModel(s), ctx);
  assert.equal(count(markup, '<table role="table"'), 1);
  assert.equal(count(markup, 'role="columnheader"'), 7, 'place, team, W, L, Pct, GB, form');
  assert.equal(count(markup, 'role="rowheader"'), Object.keys(s.standings).length);
  assert.equal(count(markup, 'role="row"'), Object.keys(s.standings).length + 1);
  assert.match(markup, new RegExp(`<span class="sr-only">${t('journal.col.formFull')}</span>`));
  assert.ok(markup.includes(t('journal.tableNote')), 'the fictional-standings note stays');
});

test('the Kangs’ row is the marked one, says "you" and carries their own mark', () => {
  const markup = leagueTableHtml(leagueModel(played()), ctx),
    row = rowOf(markup, YOU);
  assert.match(row, /class="lg-row you"/);
  assert.ok(row.includes(t('journal.you', { team: t('game.kangs') })));
  assert.match(
    row,
    /<span class="lg-crest lg-own" aria-hidden="true"><img src="\/images\/kangs-logo-white\.png"/,
  );
  assert.equal(count(markup, 'lg-row you'), 1);
});

test('a row shows its last five as lettered dots with the words for a screen reader, empty places first', () => {
  // Arrange: three games in, so two places of the strip are empty
  const s = played(3),
    row = rowOf(leagueTableHtml(leagueModel(s), ctx), YOU);

  // Assert
  assert.equal(count(row, '<span class="lg-dot" aria-hidden="true"></span>'), FORM_GAMES - 3);
  const wins = s.results.filter(r => r.won).length;
  assert.equal(count(row, 'class="lg-dot w"'), wins);
  assert.equal(count(row, 'class="lg-dot l"'), 3 - wins);
  assert.equal(count(row, `<span class="sr-only">${t('result.win')}</span>`), wins);
  assert.ok(row.indexOf('lg-dot" aria-hidden') < row.indexOf('lg-dot w') || wins === 0);
});

test('a row with no game on record says so in place of dots', () => {
  const markup = leagueTableHtml(leagueModel(fresh()), ctx);
  assert.equal(count(markup, 'lg-dots'), 0);
  assert.equal(count(markup, t('standings.noForm')), Object.keys(fresh().standings).length);
});

test('a move is an arrow and a number on screen, and a sentence for a screen reader; a held place keeps its room', () => {
  // Arrange
  const model = leagueModel(played()),
    up = model.rows.find(r => r.move > 0),
    down = model.rows.find(r => r.move < 0),
    held = model.rows.find(r => r.move === 0),
    markup = leagueTableHtml(model, ctx);

  // Assert
  const rose = rowOf(markup, up.name);
  assert.ok(rose.includes(`<span aria-hidden="true">▲${up.move}</span>`));
  assert.ok(
    rose.includes(`<span class="sr-only">${counted('standings.up', up.move, { n: up.move })}</span>`),
  );
  const fell = rowOf(markup, down.name);
  assert.ok(fell.includes(`<span aria-hidden="true">▼${-down.move}</span>`));
  assert.ok(fell.includes(counted('standings.down', -down.move, { n: -down.move })));
  assert.ok(rowOf(markup, held.name).includes('<span class="lg-move" aria-hidden="true"></span>'));
  assert.equal(count(leagueTableHtml(leagueModel(played(1)), ctx), 'lg-move'), 0, 'no moves after one game');
});

test('a school with no logo shows its letters, and a name from the save is escaped', () => {
  // Arrange: a school the game has no logo for, with markup in its name
  const s = played(2),
    name = '<b>Nowhere</b> High';
  s.standings[name] = { name, w: 0, l: 0 };

  // Act
  const markup = leagueTableHtml(leagueModel(s), ctx);

  // Assert
  assert.ok(!markup.includes('<b>Nowhere</b>'));
  assert.ok(markup.includes('&lt;b&gt;Nowhere&lt;/b&gt; High'));
  assert.match(markup, /<span class="lg-crest lg-letters" aria-hidden="true">[A-Z]+<\/span>/);
});

test('the places gained and lost have their words in every language, for one place and for several', async () => {
  try {
    for (const { code } of LANGUAGES) {
      await setLanguage(code, { persist: false });
      for (const key of ['standings.up', 'standings.down'])
        for (const n of [1, 2, 5])
          assert.match(counted(key, n, { n }), new RegExp(String(n)), `${code} ${key} ${n}`);
    }
  } finally {
    await setLanguage('en', { persist: false });
  }
});

// ---- The season leaders ----

test('there is one leader card per stat, in order, each with the roster’s own player', () => {
  const s = played(),
    model = leadersModel(s),
    top = E.leaders(s);
  assert.deepEqual(
    model.cards.map(c => c.stat),
    LEADER_STATS,
  );
  assert.deepEqual(LEADER_STATS, ['ppg', 'rpg', 'apg', 'bpg', 'spg']);
  assert.equal(model.est, false);
  for (const c of model.cards) {
    assert.equal(c.value, top[c.stat].value, c.stat);
    assert.equal(
      c.player,
      s.players.find(p => p.id === top[c.stat].id),
      c.stat,
    );
  }
  assert.equal(leadersModel(fresh()).est, true, 'estimates before the first game');
});

test('a leader card is a button that opens its player’s profile, named by what it shows', () => {
  // Arrange
  const s = played(),
    model = leadersModel(s),
    lead = model.cards[0];

  // Act
  const markup = leadersHtml(model, ctx);

  // Assert
  assert.equal(count(markup, '<button class="ld-card" data-action="player"'), LEADER_STATS.length);
  assert.ok(markup.includes(`data-action="player" data-id="${lead.player.id}" data-stat="ppg"`));
  assert.ok(markup.includes(`<svg data-portrait="${lead.player.id}"></svg>`), 'the portrait');
  // the name as the markup writes it (escaped: a leader can be called O'Hare)
  assert.ok(markup.includes(t('leaders.ppg')) && markup.includes(esc(lead.player.name)));
  // the figure that counts is hidden from a screen reader, which has its own copy that never changes
  const figure = perGame(lead.value);
  assert.ok(markup.includes(`<b class="ld-val" aria-hidden="true" data-count="${lead.value}">${figure}</b>`));
  assert.ok(markup.includes(`<span class="sr-only">${figure}. ${t('leaders.open')}</span>`));
  assert.ok(!/aria-label=/.test(markup), 'named by its own words');
  assert.ok(markup.includes(t('leaders.title', { team: ctx.team })));
  assert.ok(markup.includes(t('leaders.note')));
});

test('a stat nobody has yet is a card that says so and opens nothing; estimates say what they are built from', () => {
  // Arrange: nobody has blocked a shot
  const s = played();
  const model = leadersModel(s),
    without = {
      ...model,
      cards: model.cards.map(c => (c.stat === 'bpg' ? { stat: 'bpg', player: null } : c)),
    };

  // Act
  const markup = leadersHtml(without, ctx),
    early = leadersHtml(leadersModel(fresh()), ctx);

  // Assert
  assert.equal(count(markup, '<button class="ld-card"'), LEADER_STATS.length - 1);
  assert.ok(markup.includes('<div class="ld-card ld-none">'));
  assert.ok(markup.includes(t('leaders.none')));
  assert.ok(early.includes(t('leaders.est', { src: ctx.estSrc })));
});

test('a per-game figure always has one decimal, in the reader’s number format', async () => {
  assert.deepEqual([perGame(18), perGame(19.46), perGame(0)], ['18.0', '19.5', '0.0']);
  try {
    await setLanguage('fr', { persist: false });
    assert.equal(perGame(19.5), '19,5');
  } finally {
    await setLanguage('en', { persist: false });
  }
});

// ---- The trophy case ----

test('the trophy case lists every achievement with its name, what earns it and its state in words', () => {
  // Arrange
  const s = played(),
    model = trophyModel(s);

  // Act
  const markup = trophyCaseHtml(model);

  // Assert
  assert.equal(model.of, ACHIEVEMENTS.length);
  assert.equal(model.earned, model.trophies.filter(a => a.earned).length);
  assert.ok(model.earned > 0 && model.earned < model.of, 'some earned, some locked');
  assert.ok(markup.includes(t('ach.count', { n: model.earned, of: model.of })));
  for (const id of ACHIEVEMENTS) {
    assert.ok(markup.includes(t(`ach.items.${id}.name`)), `${id} name`);
    assert.ok(markup.includes(t(`ach.items.${id}.desc`)), `${id} description`);
  }
  assert.equal(count(markup, `<b class="tc-state">${t('ach.earned')}</b>`), model.earned);
  assert.equal(count(markup, `<b class="tc-state">${t('ach.locked')}</b>`), model.of - model.earned);
  assert.equal(count(markup, '<li class="tc-item earned"'), model.earned);
  assert.equal(count(markup, '<svg class="tc-svg"'), model.of, 'a trophy each');
  assert.equal(count(markup, 'aria-hidden="true" focusable="false"'), model.of, 'the art is never read out');
});

test('a locked trophy with a count shows how far along it is, and an earned one does not', () => {
  // Arrange
  const model = trophyModel(played()),
    streak = model.trophies.find(a => a.id === 'streak10'),
    markup = trophyCaseHtml(model);
  const item = id => new RegExp(`<li class="tc-item [a-z]+" data-id="${id}">.*?</li>`, 's').exec(markup)[0];

  // Assert
  assert.equal(streak.earned, false);
  assert.ok(item('streak10').includes(t('ach.progress', streak.progress)));
  assert.ok(item('streak10').includes(`--tc-share:${progressShare(streak.progress).toFixed(3)}`));
  assert.ok(!item('firstWin').includes('tc-prog'), 'earned: no progress');
  assert.ok(!item('champion').includes('tc-prog'), 'locked with nothing to count: no progress');
});

test('a trophy’s progress is a share from 0 to 1, whatever the count', () => {
  assert.deepEqual(
    [
      { n: 1, of: 10 },
      { n: 13, of: 13 },
      { n: 20, of: 10 },
      { n: -1, of: 10 },
      { n: 1, of: 0 },
      undefined,
    ].map(progressShare),
    [0.1, 1, 1, 0, 0, 0],
  );
});

// ---- The crest the table and the rail's matchup cards share ----

test('a crest takes its classes from the prefix: a logo on its disc, the Kangs’ own mark, or a school’s letters', async () => {
  const { crestHtml } = await import('../src/ui/views/crest.js');
  assert.equal(
    crestHtml('mu', { logo: '/images/opponents/bothell.png', letters: 'BOT' }),
    '<span class="mu-crest" aria-hidden="true"><img src="/images/opponents/bothell.png" alt="" decoding="async"></span>',
  );
  assert.match(
    crestHtml('lg', { logo: '/k.png', letters: 'K', own: true }),
    /^<span class="lg-crest lg-own" aria-hidden="true"><img /,
  );
  assert.equal(
    crestHtml('mu', { logo: null, letters: '<NH>' }),
    '<span class="mu-crest mu-letters" aria-hidden="true">&lt;NH&gt;</span>',
  );
  assert.ok(
    !crestHtml('lg', { logo: '"><script>', letters: '' }).includes('<script>'),
    'a URL is escaped too',
  );
});
