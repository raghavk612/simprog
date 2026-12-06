import test from 'node:test';
import assert from 'node:assert/strict';
import en from '../src/i18n/locales/en.js';
import { formatDate, setLanguage } from '../src/i18n/index.js';
import { clockText, liveClock, eventClock } from '../src/gameClock.js';
import {
  tickerHtml,
  tickerModel,
  TICKER_MAX_ITEMS,
  TICKER_PX_PER_S,
  TICKER_SWAP_MS,
} from '../src/ui/views/ticker.js';
import { buildSaves } from '../scripts/fixtures.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const saves = () => buildSaves(ROOT);
const ids = model => model.items.map(x => x.id);
const texts = model => model.items.map(x => x.text);
const textOf = (model, id) => model.items.find(x => x.id === id)?.text;
const isFbla = id => id.startsWith('fbla-');
const FBLA_EVENT = 'FBLA Computer Game & Simulation Programming',
  FBLA_TOPIC = 'Road to the Championship';
const LANGUAGES = ['en', 'es', 'fr', 'it', 'hi', 'ja', 'zh'];

test('the ticker is live while a game is on and reads the season otherwise', () => {
  // Arrange
  const { mid, live } = saves();

  // Act
  const season = tickerModel(mid),
    game = tickerModel(live);

  // Assert
  assert.equal(season.mode, 'season');
  assert.equal(game.mode, 'live');
  assert.deepEqual(Object.keys(season).sort(), ['items', 'mode']);
});

test('a live game leads with the score, the quarter and the clock', () => {
  // Arrange
  const { live } = saves(),
    m = live.match,
    opp = live.schedule[live.week].opponent;

  // Act
  const model = tickerModel(live);

  // Assert
  assert.equal(model.items[0].id, 'score');
  assert.equal(model.items[0].text, `Kangs ${m.home}–${m.away} ${opp} · 1st ${clockText(liveClock(m).sec)}`);
});

test('a live game lists the last three plays from the log, newest first, and nothing else', () => {
  // Arrange
  const { live } = saves(),
    opp = live.schedule[live.week].opponent,
    last = live.match.events.at(-1),
    before = live.match.events.at(-2),
    theirs = last.plays[1],
    ours = last.plays[0];

  // Act
  const model = tickerModel(live),
    plays = model.items.filter(x => x.id === 'play');

  // Assert
  assert.deepEqual(ids(model), ['score', 'play', 'play', 'play']);
  assert.ok(
    plays[0].text.startsWith(`${opp} · ${theirs.player} · ${en.shot[theirs.kind]} · `),
    plays[0].text,
  );
  assert.ok(plays[1].text.startsWith(`Kangs · ${ours.player} · ${en.shot[ours.kind]} · `), plays[1].text);
  assert.ok(plays[2].text.startsWith(`${opp} · ${before.plays[1].player} · `), plays[2].text);
  // a basket says its points, anything else the outcome in the game's own word
  for (const [play, item] of [
    [theirs, plays[0]],
    [ours, plays[1]],
  ])
    assert.ok(
      item.text.endsWith(play.points ? ` · +${play.points}` : ` · ${en.outcome[play.outcome]}`),
      item.text,
    );
});

test('a live game carries no FBLA headline and no season headline', () => {
  // Arrange
  const { live } = saves();

  // Act
  const model = tickerModel(live);

  // Assert
  assert.ok(!ids(model).some(isFbla));
  assert.ok(!texts(model).some(x => /FBLA|Championship/.test(x)));
  for (const id of ['result', 'table', 'next', 'scorer', 'tokens']) assert.ok(!ids(model).includes(id), id);
});

test('a game just tipped off shows the opening score and no plays', () => {
  // Arrange
  const { live } = saves(),
    opp = live.schedule[live.week].opponent,
    tipped = {
      ...live,
      match: { ...live.match, possession: 0, home: 0, away: 0, events: [], clock: { period: 1, sec: 480 } },
    };

  // Act
  const model = tickerModel(tipped);

  // Assert
  assert.deepEqual(model, { mode: 'live', items: [{ id: 'score', text: `Kangs 0–0 ${opp} · 1st 8:00` }] });
});

test('what the screen has not shown yet stays off the live ticker', () => {
  // Arrange: the possession is being drawn, so neither of its two plays nor its points are on the scoreboard
  const { live } = saves(),
    last = live.match.events.at(-1),
    before = live.match.events.at(-2),
    shown = { home: last.home - last.points, away: last.visitor - last.away, held: 2 };

  // Act
  const model = tickerModel(live, shown),
    plays = model.items.filter(x => x.id === 'play');

  // Assert
  assert.ok(model.items[0].text.startsWith(`Kangs ${shown.home}–${shown.away} `), model.items[0].text);
  assert.ok(plays[0].text.includes(` · ${before.plays[1].player} · `), plays[0].text);
  assert.ok(!plays.some(x => x.text === tickerModel(live).items[1].text));
});

test('the quarter and the clock are the presented possession’s, with its score', () => {
  // Arrange: the screen is still drawing an earlier possession than the save has reached
  const { live } = saves(),
    earlier = 3,
    later = { ...live, match: { ...live.match, possession: 20 } };

  // Act
  const shown = tickerModel(later, { home: 2, away: 0, possession: earlier }).items[0].text,
    saved = tickerModel(later).items[0].text;

  // Assert
  assert.match(
    shown,
    new RegExp(`^Kangs 2–0 .* · 1st ${clockText(eventClock(later.match, earlier).sec)}$`),
    shown,
  );
  assert.match(
    saved,
    new RegExp(` · 2nd ${clockText(liveClock(later.match).sec)}$`),
    'with nothing shown, the save’s own',
  );
});

test('held-back plays are counted off the log before a play with no player is left out', () => {
  // Arrange: the newest play names nobody (a dead ball), and the screen holds the newest two back
  const { live } = saves(),
    events = structuredClone(live.match.events),
    last = events.at(-1),
    hidden = 'Held Back'; // a name no other play has, whatever the fixture's game
  last.plays[0] = { ...last.plays[0], player: hidden };
  last.plays[1] = { ...last.plays[1], player: '' };
  const game = { ...live, match: { ...live.match, events } };

  // Act
  const plays = tickerModel(game, { held: 2 }).items.filter(x => x.id === 'play');

  // Assert
  assert.ok(
    !plays.some(x => x.text.includes(` · ${hidden} · `)),
    'the play still being drawn stays off the ticker',
  );
  assert.ok(plays[0].text.includes(` · ${events.at(-2).plays[1].player} · `), plays[0].text);
});

test('overtime is named instead of a fifth quarter', () => {
  // Arrange
  const { live } = saves(),
    overtime = { ...live, match: { ...live.match, possession: 66 } };

  // Act
  const score = tickerModel(overtime).items[0].text;

  // Assert
  assert.match(score, new RegExp(` · ${en.bug.ot} ${clockText(liveClock(overtime.match).sec)}$`));
});

test('the season ticker leads with the last result, then the table place and the next game', () => {
  // Arrange
  const { mid } = saves(),
    r = mid.results.at(-1),
    next = mid.schedule[mid.week];

  // Act
  const model = tickerModel(mid);

  // Assert
  assert.equal(model.items[0].id, 'result');
  assert.equal(textOf(model, 'result'), `Won ${r.home}–${r.away} at ${r.opponent}`);
  assert.equal(textOf(model, 'table'), '1st in the League table');
  assert.equal(textOf(model, 'next'), `Next vs ${next.opponent} · ${formatDate(next.date)}`);
  const game = ids(model).filter(id => !isFbla(id));
  assert.deepEqual(game, ['result', 'record', 'table', 'next', 'scorer', 'tokens']);
  assert.equal(textOf(model, 'record'), `1–0 · Game 2 of ${mid.schedule.length}`);
});

test('the season ticker names the top scorer and the tokens the last game earned', () => {
  // Arrange
  const { mid } = saves(),
    top = [...mid.players].sort((a, b) => b.points / (b.games || 1) - a.points / (a.games || 1))[0],
    earned = mid.log.find(e => e.k === 'budget').p.net;

  // Act
  const model = tickerModel(mid);

  // Assert
  assert.equal(
    textOf(model, 'scorer'),
    `Top scorer: ${top.name}, ${(top.points / top.games).toFixed(1)} PPG`,
  );
  assert.equal(textOf(model, 'tokens'), `Last game: +${earned} tokens`);
});

test('a losing week reads as a loss, on the road or at home', () => {
  // Arrange
  const { mid } = saves(),
    last = mid.results.at(-1),
    lost = { ...mid, results: [{ ...last, won: false, home: 40, away: 51 }] },
    atHome = { ...lost, schedule: mid.schedule.map((g, i) => (i === last.week ? { ...g, home: true } : g)) };

  // Act
  const away = textOf(tickerModel(lost), 'result'),
    home = textOf(tickerModel(atHome), 'result');

  // Assert
  assert.equal(away, `Lost 40–51 at ${last.opponent}`);
  assert.equal(home, `Lost 40–51 vs ${last.opponent}`);
});

test('a streak is a headline from two games in a row, right after the result', () => {
  // Arrange
  const { mid } = saves(),
    r = mid.results.at(-1),
    won3 = { ...mid, results: [{ ...r, won: false }, r, r, r] },
    lost2 = { ...mid, results: [r, { ...r, won: false }, { ...r, won: false }] };

  // Act
  const one = tickerModel(mid),
    three = tickerModel(won3),
    two = tickerModel(lost2);

  // Assert
  assert.ok(!ids(one).includes('streak'), 'one game is not a streak');
  assert.deepEqual(ids(three).slice(0, 2), ['result', 'streak']);
  assert.equal(textOf(three, 'streak'), 'Won 3 in a row');
  assert.equal(textOf(two, 'streak'), 'Lost 2 in a row');
});

test('the season ticker carries two or three FBLA lines, never first and never side by side', () => {
  // Arrange
  const all = saves();

  for (const name of ['mid', 'hurt', 'rich', 'finished']) {
    // Act
    const list = ids(tickerModel(all[name])),
      fbla = list.filter(isFbla);

    // Assert
    assert.ok(fbla.length >= 2 && fbla.length <= 3, `${name}: ${fbla.length} FBLA lines`);
    assert.ok(!isFbla(list[0]), `${name}: an FBLA line is first`);
    assert.ok(!isFbla(list[1]), `${name}: an FBLA line comes before the second game headline`);
    assert.ok(!list.some((id, i) => isFbla(id) && isFbla(list[i + 1] ?? '')), `${name}: ${list.join(' ')}`);
    assert.ok(fbla.length < list.length - fbla.length, `${name}: FBLA lines outnumber the game's`);
    assert.equal(new Set(fbla).size, fbla.length, `${name}: an FBLA line repeats`);
  }
});

test('the FBLA lines say the event, the topic and that the project is independent, in the game’s own words', () => {
  // Arrange
  const { mid } = saves();

  // Act
  const model = tickerModel(mid);

  // Assert
  assert.equal(textOf(model, 'fbla-event'), `${FBLA_EVENT} · 2026–27`);
  assert.equal(textOf(model, 'fbla-topic'), `Topic: ${FBLA_TOPIC}`);
  assert.equal(textOf(model, 'fbla-independent'), en.landing.footerNote);
  assert.ok(!texts(model).some(x => /endorsed by|official|sponsor/i.test(x)));
});

test('the event and the topic keep their English names in every language', async t => {
  // Arrange
  const { mid } = saves();
  t.after(() => setLanguage('en', { persist: false }));

  for (const code of LANGUAGES) {
    // Act
    await setLanguage(code, { persist: false });
    const model = tickerModel(mid);

    // Assert
    assert.ok(textOf(model, 'fbla-event').startsWith(FBLA_EVENT), code);
    assert.ok(textOf(model, 'fbla-topic').includes(FBLA_TOPIC), code);
    assert.ok(
      model.items.every(x => x.text && !/\{\{|\bticker\./.test(x.text)),
      `${code}: ${texts(model).join(' | ')}`,
    );
  }
});

test('an injured player is a headline, with how long he is out', () => {
  // Arrange
  const { hurt, mid } = saves(),
    out = hurt.players.find(p => p.injury > 0),
    oneGame = { ...hurt, players: hurt.players.map(p => (p.id === out.id ? { ...p, injury: 1 } : p)) };

  // Act
  const model = tickerModel(hurt);

  // Assert
  assert.equal(textOf(model, 'injury'), `${out.name} is hurt for ${out.injury} games`);
  assert.equal(textOf(tickerModel(oneGame), 'injury'), `${out.name} is hurt and misses the next game`);
  assert.ok(!ids(tickerModel(mid)).includes('injury'));
});

test('before the first game the ticker has the record and the opener, and no result, streak, table or tokens', () => {
  // Arrange
  const { pre } = saves(),
    first = pre.schedule[0];

  // Act
  const model = tickerModel(pre);

  // Assert
  for (const id of ['result', 'streak', 'table', 'scorer', 'tokens']) assert.ok(!ids(model).includes(id), id);
  assert.deepEqual(ids(model), ['record', 'next', 'fbla-event']);
  assert.equal(model.items[0].text, `0–0 · Game 1 of ${pre.schedule.length}`);
  assert.equal(
    model.items[1].text,
    `Next ${first.home ? 'vs' : 'at'} ${first.opponent} · ${formatDate(first.date)} · Season opener`,
    'the first game is the season opener (src/stakes.js)',
  );
});

test('a finished season says the final record and has no next game', () => {
  // Arrange
  const built = saves().finished,
    finished = { ...built, players: built.players.map((p, i) => (i ? p : { ...p, injury: 1 })) };

  // Act
  const model = tickerModel(finished);

  // Assert
  assert.equal(model.mode, 'season');
  assert.ok(!ids(model).includes('next'));
  assert.ok(!ids(model).includes('injury'), 'nobody misses a game that will not be played');
  assert.equal(model.items[0].id, 'record');
  assert.equal(model.items[0].text, `${finished.wins}–${finished.losses} · Season over`);
  for (const id of ['result', 'table', 'scorer']) assert.ok(ids(model).includes(id), id);
});

test('a missing or broken save gives an empty ticker instead of throwing', () => {
  // Arrange
  const { mid } = saves(),
    odd = [null, undefined, {}, 'save', 7, { players: null, schedule: 'x', results: {}, log: 3 }];

  for (const s of odd) {
    // Act
    const model = tickerModel(s);

    // Assert
    assert.deepEqual(model, { mode: 'season', items: [] });
  }
  assert.deepEqual(tickerModel({ match: {} }), { mode: 'live', items: [] });
  assert.doesNotThrow(() =>
    tickerModel({ ...mid, standings: undefined, log: undefined, players: undefined }),
  );
  assert.doesNotThrow(() => tickerModel({ ...mid, results: [{}], schedule: [] }));
  assert.doesNotThrow(() => tickerModel({ ...mid, match: { events: [{}, { plays: [null, {}] }] } }));
});

test('one rotation never holds more than the cap, and the game headlines survive it', () => {
  // Arrange: a busy week, with a streak and more injuries than the ticker lists
  const { mid } = saves(),
    r = mid.results.at(-1),
    busy = { ...mid, results: [r, r, r], players: mid.players.map(p => ({ ...p, injury: 2 })) };

  // Act
  const model = tickerModel(busy);

  // Assert
  assert.ok(Number.isInteger(TICKER_MAX_ITEMS) && TICKER_MAX_ITEMS >= 6);
  assert.ok(model.items.length <= TICKER_MAX_ITEMS, `${model.items.length} headlines`);
  assert.ok(ids(model).filter(id => id === 'injury').length < busy.players.length);
  for (const id of ['result', 'streak', 'record', 'table', 'next', 'injury', 'scorer', 'tokens'])
    assert.ok(ids(model).includes(id), id);
});

test('every headline has an id and plain, non-empty text', () => {
  // Arrange
  const all = saves();

  for (const [name, s] of Object.entries(all)) {
    // Act
    const model = tickerModel(s);

    // Assert
    assert.ok(model.items.length > 0 && model.items.length <= TICKER_MAX_ITEMS, name);
    for (const item of model.items) {
      assert.deepEqual(Object.keys(item).sort(), ['id', 'text'], name);
      assert.match(item.id, /^[a-z][a-z-]*$/, name);
      assert.ok(typeof item.text === 'string' && item.text.trim().length > 0, `${name}: ${item.id}`);
      assert.ok(!/[<>]|undefined|null|NaN/.test(item.text), `${name}: ${item.text}`);
    }
  }
});

test('the ticker does not change the save it reads', () => {
  // Arrange
  const { hurt, live } = saves(),
    before = [structuredClone(hurt), structuredClone(live)];

  // Act
  tickerModel(hurt);
  tickerModel(live);

  // Assert
  assert.deepEqual([hurt, live], before);
});

// ---- The markup ----

const itemsIn = h => [...h.matchAll(/<span class="gt-item">([^<]*)<\/span>/g)].map(m => m[1]);

test('the ticker’s track holds the headlines twice, for the eye only, and screen readers get them once as a list', () => {
  // Arrange
  const model = tickerModel(saves().mid);

  // Act
  const h = tickerHtml(model);

  // Assert
  assert.match(h, /^<div class="gtick gt-season" role="group" aria-label="Headlines: Season">/);
  assert.match(h, /<b class="gt-label" aria-hidden="true">Season<\/b>/);
  assert.match(h, /<div class="gt-view" aria-hidden="true">/);
  assert.equal((h.match(/class="gt-run"/g) || []).length, 2, 'two copies, so the roll has no seam');
  assert.equal(itemsIn(h).length, model.items.length * 2);
  const list = [...h.matchAll(/<li>([^<]*)<\/li>/g)].map(m => m[1]);
  assert.equal(list.length, model.items.length, 'once in the list');
  assert.match(h, /<ul class="sr-only">/);
});
test('the ticker is never a live region, so nothing is read out again as it rolls', () => {
  const h = tickerHtml(tickerModel(saves().live));
  assert.doesNotMatch(h, /aria-live|role="(status|alert|marquee|log|timer)"/);
  assert.match(h, /aria-label="Headlines: Live"/);
});
test('the ticker has one button, which pauses it or starts it again and says which', () => {
  const model = tickerModel(saves().mid),
    rolling = tickerHtml(model),
    paused = tickerHtml(model, { paused: true });
  assert.equal((rolling.match(/<button\b/g) || []).length, 1);
  assert.match(rolling, /<button class="gt-pause" data-action="ticker-pause" aria-label="Pause headlines"/);
  assert.doesNotMatch(rolling, /gt-paused/);
  assert.match(paused, /class="gtick gt-season gt-paused"/);
  assert.match(paused, /aria-label="Play headlines"/);
});
test('a headline’s text is escaped, and no headlines means no ticker', () => {
  const h = tickerHtml({ mode: 'season', items: [{ id: 'next', text: 'Next vs <Rival & Co>' }] });
  assert.doesNotMatch(h, /<Rival/);
  assert.equal(
    (h.match(/Next vs &lt;Rival &amp; Co&gt;/g) || []).length,
    3,
    'twice on the track, once in the list',
  );
  assert.equal(tickerHtml({ mode: 'season', items: [] }), '');
  assert.equal(tickerHtml(null), '');
});
test('the roll is readable and the still form leaves time to read', () => {
  // WCAG 2.2.2 asks for a way to pause; these are the pace the ticker keeps meanwhile.
  assert.ok(TICKER_PX_PER_S >= 40 && TICKER_PX_PER_S <= 60, `${TICKER_PX_PER_S} px a second`);
  assert.ok(TICKER_SWAP_MS >= 5000, `${TICKER_SWAP_MS} ms a headline`);
});

// The live ticker while a finished game's last possession is still drawn (shell.js passes the closing match): the save's
// week has already moved on, so the score line must name the game being drawn, not next week's opponent.
test('during a game’s last possession the live score names that game’s opponent, not the next one', async () => {
  // Arrange
  const E = await import('../src/engine.js'),
    s = (await import('../scripts/fixtures.mjs')).buildSaves(ROOT).mid;
  E.autoLineup(s);
  E.startMatch(s);
  while (s.match.possession < E.RULES.regulation - 1) E.possession(s);
  const drawn = s.schedule[s.week].opponent;
  let m = s.match;
  while (s.match) {
    m = s.match;
    E.possession(s);
  }
  const next = s.schedule[s.week]?.opponent;

  // Act
  const model = tickerModel({ ...s, match: m }, { closing: true }),
    line = textOf(model, 'score');

  // Assert
  assert.equal(s.results.at(-1).opponent, drawn);
  assert.notEqual(next, drawn, 'the fixture’s next game is another school');
  assert.ok(line.includes(drawn), line);
  assert.ok(!line.includes(next), line);
});
