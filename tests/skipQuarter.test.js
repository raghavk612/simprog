// Skipping the rest of a quarter in a live game for tokens (engine.js skipQuarter, views/skipQuarter.js, playback.js
// skipQuarter): the game it leaves is exactly the game that watching every possession leaves, the cost is one named
// constant paid once, the button is offered only where it should be, and saves before and after a skip stay valid.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { ACTIONS, DEFAULT_KEYS } from '../src/keys.js';
import { DEMO_KEYS } from '../src/ui/fastsim.js';
import {
  skipQuarterHtml,
  skipOffered,
  skipModel,
  periodEnding,
  skipStep,
} from '../src/ui/views/skipQuarter.js';
import { restState } from '../src/gameClock.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');

function tipped(seed) {
  const s = E.createGame(data, 'Skip', 'standard', seed);
  E.autoLineup(s);
  s.pendingEvent = null;
  if (s.press) s.press.done = true;
  E.startMatch(s);
  return s;
}
// Watching: one possession at a time up to the same point.
function watchTo(s, end) {
  while (s.match && s.match.possession < end) E.possession(s);
}
// Everything a game in progress or over leaves behind, but the tokens and the decision trail (which a skip changes on
// purpose: the cost and its line).
const game = s =>
  JSON.stringify({
    match: s.match,
    result: s.results.at(-1) ?? null,
    seed: s.seed,
    players: s.players,
    week: s.week,
    wins: s.wins,
    losses: s.losses,
    fans: s.fans,
    standings: s.standings,
    finished: !!s.finished,
  });
const SKIP_LOG = ['skipQuarter', 'skipOvertime'];
const OVERTIME_SEEDS = 2000; // seeds searched for a double-overtime opener (6 to 10 of them play one on the snapshots seen)
const trail = s => JSON.stringify(s.log.filter(l => !SKIP_LOG.includes(l.k)));

test('the cost is one named constant, from the economy: a real but affordable part of one game', () => {
  const c = E.SKIP_QUARTER_COST;
  assert.ok(Number.isInteger(c) && c > 0);
  // a game pays at least ECON.base; a quarter of the base pay is about what one quarter earns
  assert.ok(c >= E.ECON.base / 4, 'not free: at least a quarter of what a game pays');
  assert.ok(c < E.ECON.base / 2, 'affordable: less than half the base pay of one game');
  assert.ok(4 * c > E.ECON.base, 'skipping a whole game costs more than a loss earns');
  // the number is written once: the interface takes it from the engine
  for (const f of ['../src/ui/playback.js', '../src/ui/views/skipQuarter.js', '../src/ui/screens/game.js'])
    assert.doesNotMatch(read(f), new RegExp(`\\b${c}\\b`), `${f} repeats the cost`);
});

test('a period ends at the next quarter break, the end of regulation or the end of this overtime', () => {
  assert.equal(E.periodEnd(0), 16);
  assert.equal(E.periodEnd(5), 16);
  assert.equal(E.periodEnd(16), 32);
  assert.equal(E.periodEnd(47), 48);
  assert.equal(E.periodEnd(48), 64);
  assert.equal(E.periodEnd(63), 64);
  assert.equal(E.periodEnd(64), 69);
  assert.equal(E.periodEnd(66), 69);
  assert.equal(E.periodEnd(69), 74);
});

test('skipping a quarter leaves the game exactly as watching it does', () => {
  for (const seed of [7, 16, 17, 41, 94]) {
    for (const from of [0, 5, 16, 31, 40, 48, 60, 63]) {
      const a = tipped(seed),
        b = tipped(seed);
      watchTo(a, from);
      watchTo(b, from);
      if (!a.match) continue;
      const end = E.periodEnd(a.match.possession),
        tokens = b.tokens;
      watchTo(a, end);
      const events = E.skipQuarter(b);
      assert.equal(game(b), game(a), `seed ${seed} from ${from}`);
      assert.equal(trail(b), trail(a), `seed ${seed} from ${from}: the trail but the skip's line`);
      assert.equal(b.tokens, a.tokens - E.SKIP_QUARTER_COST, 'the cost, paid once');
      assert.equal(b.tokens, tokens - E.SKIP_QUARTER_COST + (b.match ? 0 : a.tokens - tokens));
      assert.ok(events.length >= 1 && events.length <= E.RULES.perQuarter);
      if (b.match) {
        assert.equal(b.match.possession, end, 'it stops at the end of the period');
        assert.equal(b.match.events.length, a.match.events.length, 'the play-by-play is as long');
        assert.deepEqual(b.match.clock, a.match.clock);
        assert.deepEqual(b.match.fouls, a.match.fouls);
      }
      assert.equal(b.log.filter(l => SKIP_LOG.includes(l.k)).length, 1, 'the decision trail says so once');
    }
  }
});

test('a whole game skipped quarter by quarter, overtimes too, is the watched game', () => {
  // the coach's decisions at the breaks, the same in both
  const decide = s => {
    const m = s.match;
    if (m?.possession === 16) {
      const sg = E.quarterReport(s).suggestions[0];
      if (sg) E.applyAdjustment(s, sg.id);
    }
    if (m?.possession === 32 && m.timeouts > 0) E.timeout(s, 'calm');
  };
  // a game that goes to a second overtime, found on this data (which seed plays one changes with the snapshot: the
  // opener's real result, once published, sets the opponent's strength)
  const overtimesWatched = seed => {
    const s = tipped(seed);
    let played = 0;
    while (s.match) {
      E.possession(s);
      played++;
    }
    return E.periodOf(played - 1) - 4;
  };
  const twice = Array.from({ length: OVERTIME_SEEDS }, (_, i) => i + 1).find(
    seed => overtimesWatched(seed) >= 2,
  );
  assert.ok(twice, `a seed in 1–${OVERTIME_SEEDS} plays two overtimes`);
  let overtimes = 0;
  for (const seed of [7, 16, twice])
    for (const decisions of [false, true]) {
      const a = tipped(seed),
        b = tipped(seed);
      let played = 0,
        skips = 0;
      while (a.match) {
        if (decisions) decide(a);
        E.possession(a);
        played++;
      }
      while (b.match) {
        if (decisions) decide(b);
        E.skipQuarter(b);
        skips++;
      }
      assert.equal(game(b), game(a), `seed ${seed}`);
      assert.equal(trail(b), trail(a));
      assert.equal(b.tokens, a.tokens - skips * E.SKIP_QUARTER_COST);
      assert.equal(skips, E.periodOf(played - 1), 'one skip a period');
      const skipped = b.log.filter(l => l.k === 'skipOvertime').length;
      if (seed === twice && !decisions)
        assert.ok(skipped >= 2, `seed ${seed}: both overtimes skipped (${skipped})`);
      overtimes += skipped;
    }
  assert.ok(overtimes >= 2, `overtimes skipped too (${overtimes}; seed ${twice} plays two)`);
});

test('without enough tokens, or without a game, nothing changes', () => {
  const s = tipped(7);
  s.tokens = E.SKIP_QUARTER_COST - 1;
  const before = JSON.stringify(s);
  assert.throws(() => E.skipQuarter(s), /tokens/);
  assert.equal(JSON.stringify(s), before);
  const idle = E.createGame(data, 'Skip', 'standard', 7);
  assert.throws(() => E.skipQuarter(idle), /game/);
  s.tokens = E.SKIP_QUARTER_COST;
  E.skipQuarter(s);
  assert.equal(s.tokens, 0, 'the last tokens can be spent');
});

test('saves: an old save in a game still loads and skips; a skip in the middle survives a reload', () => {
  const s = tipped(16);
  watchTo(s, 7);
  // an old save: nothing new is stored on the match or the save for a skip
  const old = JSON.parse(JSON.stringify(s));
  assert.ok(E.validSave(old));
  E.skipQuarter(old);
  watchTo(s, 16);
  assert.deepEqual(
    Object.keys(old.match).sort(),
    Object.keys(JSON.parse(JSON.stringify(s.match))).sort(),
    'a skip adds no field to the match',
  );
  const reloaded = JSON.parse(JSON.stringify(old));
  assert.ok(E.validSave(reloaded), 'a save after a skip is valid');
  assert.equal(reloaded.match.possession, 16);
  while (reloaded.match) E.skipQuarter(reloaded);
  assert.ok(E.validSave(JSON.parse(JSON.stringify(reloaded))), 'and so is the save after the final');
});

test('the button: secondary, its cost, Skip overtime in overtime, disabled with the reason beside it', () => {
  const t = (k, p = {}) => `${k}${JSON.stringify(p)}`; // the keys, to read what is chosen
  const base = { cost: E.SKIP_QUARTER_COST, tokens: 500, period: 2, key: 'Q', t };
  const on = skipQuarterHtml(skipModel(base));
  assert.match(on, /data-action="skip-quarter"/);
  assert.match(on, /class="secondary/);
  assert.doesNotMatch(on, /primary/, 'never the purple button');
  assert.match(on, /skip\.quarter/);
  assert.match(on, new RegExp(`cost&quot;:${E.SKIP_QUARTER_COST}\\b`));
  assert.match(on, /aria-keyshortcuts="Q"/);
  assert.doesNotMatch(on, /disabled/);
  assert.match(on, /skip\.have/, 'the balance, the live game’s token counter');
  assert.match(skipQuarterHtml(skipModel({ ...base, period: 5 })), /skip\.overtime/);
  const poor = skipQuarterHtml(skipModel({ ...base, tokens: E.SKIP_QUARTER_COST - 1 }));
  assert.match(poor, /disabled/);
  assert.match(poor, /aria-describedby="skip-why"/);
  assert.match(poor, /id="skip-why"[^>]*>skip\.short/);
  const ending = skipQuarterHtml(skipModel({ ...base, ending: true }));
  assert.match(ending, /disabled/);
  assert.match(ending, /id="skip-why"[^>]*>skip\.ending/);
});

test('every active game offers the paid skip, including the first-game walkthrough and demo', () => {
  const live = { demo: false, match: true, closing: false, walkthrough: false };
  assert.equal(skipOffered(live), true);
  assert.equal(skipOffered({ ...live, match: false }), false, 'no game');
  assert.equal(skipOffered({ ...live, closing: true }), false, 'the game is over');
  assert.equal(skipOffered({ ...live, walkthrough: true }), true, 'the first-game walkthrough');
  assert.equal(skipOffered({ ...live, demo: true }), true, 'the judge demo also shows the paid skip');
  assert.equal(skipQuarterHtml(null), '');
});

test('its shortcut is Q, rebindable, and not a demo key', () => {
  assert.ok(ACTIONS.includes('skipQuarter'));
  assert.equal(DEFAULT_KEYS.skipQuarter, 'KeyQ');
  assert.ok(!Object.keys(DEMO_KEYS).includes('KeyQ'));
  assert.match(read('../src/ui/handbook.js'), /key\('skipQuarter'\)/, 'Help lists it');
  assert.match(read('../src/ui/keyboard.js'), /skipQuarter/, 'the key presses the button');
});

test('while the period’s last possession is drawn, there is nothing of it left to skip', () => {
  assert.equal(periodEnding({ possession: 16, playing: true }), true, 'the 1st quarter’s last play');
  assert.equal(
    periodEnding({ possession: 64, playing: true }),
    true,
    'regulation’s last play (a tie: overtime next)',
  );
  assert.equal(periodEnding({ possession: 69, playing: true }), true, 'an overtime’s last play');
  assert.equal(
    periodEnding({ possession: 16, playing: false }),
    false,
    'at a break, the next quarter can be skipped',
  );
  assert.equal(periodEnding({ possession: 17, playing: true }), false);
  assert.equal(periodEnding({ possession: 16, playing: true, replay: true }), false);
});

test('a quarter break not yet shown comes first: the press opens it, charges nothing and skips nothing', () => {
  // e.g. a reload at halftime: the save sits on possession 32 and its card has not opened
  assert.equal(skipStep({ breakPending: true, tokens: 500, cost: E.SKIP_QUARTER_COST }), 'break');
  assert.equal(skipStep({ breakPending: true, tokens: 0, cost: E.SKIP_QUARTER_COST }), 'break');
  assert.equal(skipStep({ breakPending: false, tokens: 500, cost: E.SKIP_QUARTER_COST }), 'ask');
  assert.equal(skipStep({ breakPending: false, tokens: 1, cost: E.SKIP_QUARTER_COST }), 'none');
  assert.match(read('../src/ui/playback.js'), /skipStep\(/, 'the handler asks skipStep');
});

test('between possessions at a period’s start, the shot clock is full, not the last play’s', () => {
  for (const seed of [7, 16]) {
    const s = tipped(seed);
    E.skipQuarter(s); // at the 1st quarter break
    assert.equal(s.match.possession, 16);
    assert.equal(restState(s.match).shot, E.RULES.shotClock, 'the 2nd quarter starts with a full shot clock');
    E.possession(s);
    const last = s.match.events.at(-1).plays[1];
    assert.equal(
      restState(s.match).shot,
      Math.max(0, E.RULES.shotClock - last.sec),
      'mid-quarter: where the shot went up',
    );
  }
});

test('after a final skip the line counts the tokens left after the cost, not the game’s pay', () => {
  const src = read('../src/ui/playback.js');
  assert.doesNotMatch(src, /state\.match \? state\.tokens : left/, 'no ternary that passes the same value');
  assert.match(src, /state\.tokens - E\.SKIP_QUARTER_COST/, 'left is taken before the game pays');
});
