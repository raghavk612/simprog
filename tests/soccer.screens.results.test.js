// A past match on the shared pages of a soccer save: a playoff that kicks from the mark decided says so wherever its
// level score stands, the result's dialog names every goal with its minute, and short names are spelled out.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
import { t } from '../src/i18n/index.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { railModel, gameTiles, trailRows } from '../src/ui/seasonModel.js';
import { tileHtml } from '../src/ui/views/gameTile.js';
import { trailHtml } from '../src/ui/views/journal.js';
import { sportResultHtml } from '../src/ui/views/sportResult.js';
import { pitchBoardHtml } from '../src/ui/views/pitchBoard.js';
import { tryoutCards } from '../src/ui/views/tryouts.js';
import { lockerBody } from '../src/locker.js';
import { dataHtml } from '../src/ui/views/data.js';
import { tickerModel } from '../src/ui/views/ticker.js';
import { lazySaves } from './fixtures/lazySaves.mjs';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname,
  soccer = lazySaves('soccer'),
  football = lazySaves('football'),
  hoops = lazySaves('basketball'),
  entry = sportById('soccer');
const avatar = (p, px = 0) => `<i data-avatar="${p.id}" data-px="${px}"></i>`;
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const dialog = (r, sport, state) =>
  sportResultHtml(r, sport, { state, avatar, reason: '', recap: '', next: '' });
/* A level match the Kangs won on kicks, as the season settles one: put in the place of the last result. */
function onKicks() {
  const s = structuredClone(soccer.mid),
    last = s.results.at(-1);
  Object.assign(last, { home: 1, away: 1, won: true, overtime: 2, shootout: { us: 4, them: 2 } });
  delete last.tied;
  return s;
}

test('a win on kicks from the mark says so beside its level score: the tile, the trail, the rail and the dialog', () => {
  const s = onKicks(),
    i = s.results.length - 1,
    tile = tileHtml(gameTiles(s).tiles[i], { lead: '4', said: 'Game 4' }),
    trail = trailHtml(trailRows(s), s);
  for (const [name, html] of Object.entries({ tile, trail })) {
    assert.match(html, /<span aria-hidden="true">PK 4–2<\/span>/, name);
    assert.match(html, /<span class="sr-only">Kicks from the mark 4–2<\/span>/, `${name}, as it is said`);
  }
  assert.equal(trail.split('PK 4–2').length - 1, 1, 'only on the match it decided');
  assert.deepEqual(railModel(s, 'standings').last.kicks.short, ['soccer.result.kicks', { us: 4, them: 2 }]);
  assert.match(text(dialog(s.results[i], entry, s)), /1–1 Kicks from the mark 4–2/);
  const kick = { n: 999, minute: 100, kind: 'pk', text: { key: 'soccer.pbp.pk.goal.1', params: {} } },
    kicked = { ...s.results[i], keyMoments: [...s.results[i].keyMoments, kick] };
  assert.equal(
    dialog(kicked, entry, s).split('<li>').length,
    dialog(s.results[i], entry, s).split('<li>').length,
    'the kicks are summed up under the score, not half listed among the moments',
  );
  const whole = structuredClone(s.results[i]);
  whole.stats.home.xg = 2.04;
  assert.match(dialog(whole, entry, s), />2\.0</, 'expected goals keep their decimal');
  const golden = { ...s.results[i], home: 2, shootout: undefined };
  assert.match(text(dialog(golden, entry, s)), /2–1 After overtime/);
  assert.doesNotMatch(
    text(dialog({ ...golden, overtime: 0 }, entry, s)),
    /After overtime|Kicks from the mark/,
  );
});

test('a match abandoned with a side under seven says so among its moments, however many came before', () => {
  const s = soccer.mid,
    r = structuredClone(s.results.at(-1)),
    last = {
      n: 999,
      minute: 61,
      side: 'home',
      kind: 'period',
      text: { key: 'soccer.pbp.period.abandoned.1', params: { team: 'LW', home: 0, away: 1 } },
      score: { home: 0, away: 1 },
    };
  // the sending-off that ended it comes after enough early chances to fill the list
  const chance = r.keyMoments.find(e => e.kind !== 'goal'),
    red = {
      ...last,
      n: 998,
      kind: 'card',
      text: { key: 'soccer.pbp.card.red.1', params: { name: 'Ada Stone', team: 'LW' } },
      score: { home: 0, away: 0 },
    };
  assert.notEqual(t(red.text.key, red.text.params), red.text.key, 'a line of the game');
  r.keyMoments = [...Array.from({ length: 10 }, (_, i) => ({ ...chance, n: i, minute: i + 1 })), red, last];
  const said = text(dialog(r, entry, s));
  for (const e of [red, last]) assert.ok(said.includes(t(e.text.key, e.text.params)), e.kind);
});

test('a past match lists every goal, each moment with its minute, and never more than fits but for goals', () => {
  let crowded = 0;
  for (const s of [soccer.mid, soccer.finished])
    for (const r of s.results) {
      const items = [...dialog(r, entry, s).matchAll(/<li>(.*?)<\/li>/gs)].map(m => m[1]),
        goals = r.keyMoments.filter(e => e.kind === 'goal');
      assert.equal(goals.length, r.home + r.away, 'the season keeps every goal');
      assert.ok(items.length <= Math.max(8, goals.length));
      for (const g of goals)
        assert.ok(
          items.some(
            x =>
              x.includes(`>${g.minute}’</small>`) &&
              x.includes(
                `<b>${r.kangs === 'away' ? `${g.score.away}–${g.score.home}` : `${g.score.home}–${g.score.away}`}</b>`,
              ),
          ),
          `week ${r.week}: the goal at ${g.minute}’`,
        );
      crowded += r.keyMoments.length > 8;
      const minutes = items.map(x => Number(/sr-min">(\d+)/.exec(x)[1]));
      assert.deepEqual(
        minutes,
        [...minutes].sort((a, b) => a - b),
        'in the order they came',
      );
    }
  assert.ok(crowded > 0, 'some match has more moments than the list holds');
});

test('football’s past games and basketball’s tiles are as they were', () => {
  const r = football.mid.results.find(x => x.keyMoments?.length);
  assert.doesNotMatch(dialog(r, sportById('football'), football.mid), /sr-min|sr-after/);
  assert.equal(
    gameTiles(hoops.eight).tiles.some(x => 'kicks' in x),
    false,
  );
  assert.equal(
    gameTiles(football.finished).tiles.some(x => 'kicks' in x),
    false,
  );
});

test('a position is spelled out where only its code stood: under the board, on a tryout, on a locker', () => {
  const s = soccer.mid,
    key = /<p class="footnote pt-key" aria-hidden="true">(.*?)<\/p>/s.exec(
      pitchBoardHtml(s, entry, { avatar }),
    )[1];
  for (const pos of entry.positions) assert.ok(key.includes(`<b>${pos}</b> ${t(`soccer.pos.${pos}`)}`), pos);
  for (const c of tryoutCards(s)) assert.equal(c.pos, t(`soccer.pos.${c.player.pos}`));
  for (const c of tryoutCards(football.mid)) assert.equal(c.pos, E.bio(c.player).position);
  const plates = [
    ...lockerBody({ state: s, avatar, part: 'lockers' }).matchAll(/class="lc-arch">([^<]*)</g),
  ].map(m => m[1]);
  assert.equal(plates.length, s.players.length);
  assert.ok(plates.includes(t('soccer.posCard.AM')) && !plates.includes(t('soccer.pos.AM')));
});

test('Real Kangs data claims no roster soccer does not have: a sentence, no empty table, no opponents’ names', () => {
  const load = file => JSON.parse(fs.readFileSync(`${root}public/data/${file}.json`, 'utf8')),
    page = (data, sport) =>
      dataHtml({ data, today: new Date(2026, 5, 1), pick: 'jv', coached: 'jv', kangsLogo: '/k.png', sport }),
    html = page(load('soccer'), entry);
  assert.ok(text(html).includes(t('soccer.data.noRoster')));
  assert.doesNotMatch(html, /<table role="table" aria-labelledby="dk-roster-h"|dk-opps|dk-real/);
  assert.match(html, /<a href="https:\/\/www\.kingcoathletics\.com/);
  // football, which has no line of its own, says it in the shared one
  assert.ok(text(page(load('football'), sportById('football'))).includes(t('data.fictional')));
});

test('the headlines call a draw a draw, never a loss, and count the top scorer’s goals', () => {
  const s = structuredClone(soccer.mid),
    say = results => {
      const c = { ...s, results: results.map((r, i) => ({ ...s.results[i], ...r })) };
      return tickerModel(c).items.map(x => x.text);
    },
    W = { home: 2, away: 1, won: true, tied: undefined },
    D = { home: 3, away: 3, won: false, tied: true },
    L = { home: 0, away: 2, won: false, tied: undefined };
  const drawn = say([D, L, D]);
  assert.ok(
    drawn.some(x => x.startsWith('Drew 3–3 ')),
    drawn.join(' | '),
  );
  assert.ok(!drawn.some(x => /^Lost/.test(x)), 'no loss, and no run of losses with draws in it');
  assert.ok(say([D, L, L]).includes('Lost 2 in a row'));
  assert.ok(!say([L, W, D]).some(x => /in a row/.test(x)));
  assert.ok(say([L, W, W]).includes('Won 2 in a row'));
  const kicks = say([L, W, { ...D, tied: undefined, won: true, shootout: { us: 4, them: 2 } }]);
  assert.ok(
    kicks.some(x => /^Won 3–3 PK 4–2 /.test(x)),
    kicks.join(' | '),
  );
  const best = Math.max(...s.players.map(p => p.stats?.goals ?? 0)),
    scorer = drawn.find(x => x.startsWith('Goals leader'));
  assert.match(scorer, new RegExp(`, ${best}$`));
  assert.ok(!drawn.some(x => /PPG/.test(x)));
});

test('basketball’s headlines are as they were', () => {
  assert.match(tickerModel(hoops.eight).items.find(x => x.id === 'scorer').text, /PPG$/);
});
