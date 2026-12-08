import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { advice, applyAdvice, adviceWho, ADVICE, ADVICE_KEYS, ADVICE_REASONS } from '../src/advice.js';
import { adviceHtml, advisedHuddle } from '../src/ui/views/advice.js';
import { t } from '../src/i18n/index.js';
// The assistant coach's advice at a timeout and a quarter break (src/advice.js), on match states built by hand.
const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url)));

/* A live game after n possessions with nothing to say: a tied score, no fouls, no shots in the book, fresh-ish legs,
   the plain system and tempo. Each test then sets the one thing it reads. */
function quiet(n = 20, seed = 42) {
  const s = E.createGame(data, 'Advice', 'standard', seed);
  E.autoLineup(s);
  E.startMatch(s);
  while (s.match.possession < n) E.possession(s);
  const m = s.match;
  Object.assign(m, {
    home: 30,
    away: 30,
    tactic: 'balanced',
    pace: 'steady',
    pf: {},
    out: [],
    fouls: { home: [0, 0, 0, 0], away: [0, 0, 0, 0] },
    events: [],
    stats: {},
    clock: E.clockFor(n),
  });
  delete m.sitting;
  delete m.playOn;
  s.scouted = false;
  s.players.forEach(p => (p.energy = 70));
  return s;
}
const keys = r => r.items.map(x => x.key);
const item = (r, key) => r.items.find(x => x.key === key);
const starter = s => s.players.find(p => p.starter);
// the visitors' unanswered points over the last possessions (crowdTension.js scoringRun reads the plays)
function visitorsRun(s, points) {
  const m = s.match;
  m.events = points.map((a, i) => ({
    number: m.possession - points.length + i + 1,
    home: m.home,
    visitor: m.away,
    plays: [
      { team: 'home', outcome: 'miss', points: 0 },
      { team: 'away', outcome: a ? 'made' : 'miss', points: a },
    ],
  }));
}

test('no game, no advice; always the assistant coach, whoever is on the staff (one voice with the lessons)', () => {
  const s = E.createGame(data, 'Advice', 'standard', 42);
  assert.deepEqual(advice(s), { who: 'advice.who', items: [] });
  assert.equal(adviceWho(s), 'advice.who');
  for (const k of ['recovery', 'development', 'culture', 'forged']) {
    s.assistant = k;
    assert.equal(adviceWho(s), 'advice.who', k);
  }
  const q = quiet();
  q.assistant = 'recovery';
  assert.equal(advice(q).who, 'advice.who');
});

test('a quiet game: nothing to change, at a timeout or a break', () => {
  const s = quiet();
  assert.deepEqual(advice(s).items, []);
  assert.deepEqual(advice(s, { at: 'break' }).items, []);
});

test('down 6 with under two minutes left: press, unless already pressing', () => {
  const s = quiet(63),
    m = s.match;
  m.clock = { period: 4, sec: 100 };
  m.home = 40;
  m.away = 46;
  const a = advice(s).items[0];
  assert.equal(a.key, 'lateDown');
  assert.deepEqual(a.params, { n: 6, clock: '1:40' });
  assert.deepEqual(a.action, { tactic: 'pressure' });
  assert.equal(a.reason, 'press');
  m.tactic = 'pressure';
  const r = advice(s);
  assert.ok(!keys(r).includes('lateDown'));
  assert.ok(!r.items.some(x => x.action?.tactic === 'pressure'), 'never the press already in force');
  assert.ok(!r.items.some(x => x.action?.tactic), 'nor back to balanced in the final two minutes');
  // closer than 3, further than 12, or with more than two minutes left: no press call
  m.tactic = 'balanced';
  for (const [home, sec] of [
    [44, 100],
    [33, 100],
    [40, ADVICE.late + 1],
  ]) {
    m.home = home;
    m.clock = { period: 4, sec };
    assert.ok(!keys(advice(s)).includes('lateDown'), `${home}–46 at ${sec}s`);
  }
});

test('late and down within a press: foul trouble or the bonus never call off the press (no Pressure/Balanced flip)', () => {
  const s = quiet(63),
    m = s.match,
    p = starter(s);
  m.clock = { period: 4, sec: 100 };
  m.home = 40;
  m.away = 46;
  m.fouls.home[3] = 5;
  m.pf[p.id] = 4;
  // not pressing: press, and the fouls are said without a button
  let r = advice(s);
  assert.deepEqual(keys(r), ['lateDown', 'troubleOut', 'bonus']);
  assert.deepEqual(r.items[0].action, { tactic: 'pressure' });
  assert.ok(r.items.slice(1).every(x => x.action === null));
  // the coach takes it; the next timeout does not take it back
  m.tactic = 'pressure';
  r = advice(s);
  assert.deepEqual(keys(r), ['troubleOut', 'bonus']);
  assert.ok(!r.items.some(x => x.action?.tactic), 'no Switch to Balanced while the late press is the plan');
  assert.deepEqual(
    r.items.map(x => x.reason),
    ['sits', 'twoShots'],
  );
  // with more than two minutes left, or out of the press's range, easing off the press is advice again
  m.clock = { period: 4, sec: ADVICE.late + 30 };
  assert.deepEqual(item(advice(s), 'troubleOut').action, { tactic: 'balanced' });
  m.clock = { period: 4, sec: 100 };
  m.home = 46;
  assert.deepEqual(
    item(advice(s), 'troubleOut').action,
    { tactic: 'balanced' },
    'tied late: no press to keep',
  );
});

test('up 4 late at a fast tempo: slow it down; at a steady tempo there is nothing to say', () => {
  const s = quiet(63),
    m = s.match;
  m.clock = { period: 4, sec: 90 };
  m.home = 50;
  m.away = 46;
  m.pace = 'fast';
  const a = item(advice(s), 'lateUp');
  assert.deepEqual(a.action, { pace: 'steady' });
  assert.deepEqual(a.params, { n: 4, clock: '1:30' });
  m.pace = 'steady';
  assert.equal(item(advice(s), 'lateUp'), undefined);
  // fresh legs (the quarter-break read pushes the pace at 75+) still do not ask to run with the lead: the next
  // timeout would only say slow it down again (no Steady/Fast flip)
  s.players.forEach(p => (p.energy = 80));
  assert.deepEqual(keys(advice(s)), []);
  assert.deepEqual(keys(advice(s, { at: 'break' })), []);
  // behind or tied late, or with more than two minutes left, the push is still a read
  m.home = 46;
  assert.equal(item(advice(s), 'push')?.action?.pace, 'fast');
  m.home = 50;
  m.clock = { period: 4, sec: ADVICE.late + 30 };
  assert.equal(item(advice(s), 'push')?.action?.pace, 'fast');
});

test('four fouls: one more is a foul-out; the press draws fouls, so ease off it', () => {
  const s = quiet(20),
    p = starter(s),
    m = s.match;
  m.pf[p.id] = 4;
  const a = advice(s).items[0];
  assert.equal(a.key, 'troubleOut');
  assert.deepEqual(a.params, { name: p.name, num: p.number, pf: 4 });
  assert.equal(a.action, null, 'the engine already sits him half his minutes: no control to press');
  assert.equal(a.reason, 'sits');
  m.tactic = 'pressure';
  const b = advice(s).items[0];
  assert.deepEqual(b.action, { tactic: 'balanced' });
  assert.equal(b.reason, 'pressFouls');
});

test('three fouls: before the half, in the 3rd quarter, and no longer trouble in the 4th', () => {
  const s = quiet(20),
    p = starter(s);
  s.match.pf[p.id] = 3;
  assert.equal(advice(s).items[0].key, 'troubleHalf');
  const t3 = quiet(40);
  t3.match.pf[starter(t3).id] = 3;
  assert.equal(advice(t3).items[0].key, 'trouble');
  const t4 = quiet(50);
  t4.match.pf[starter(t4).id] = 3;
  assert.deepEqual(keys(advice(t4)), []);
  // a player fouled out is gone, not in trouble
  const out = quiet(20);
  out.match.pf[starter(out).id] = 5;
  out.match.out = [starter(out).id];
  assert.deepEqual(keys(advice(out)), []);
});

test("their run: at a timeout show belief (the message's card is the button); a break stops it by itself", () => {
  const s = quiet(30);
  visitorsRun(s, [2, 3, 0, 3]);
  const a = item(advice(s), 'run');
  assert.deepEqual(a.params, { n: 8 });
  assert.deepEqual(a.action, { huddle: 'belief' });
  assert.equal(item(advice(s, { at: 'break' }), 'run'), undefined);
  // under six, or answered: no run
  visitorsRun(s, [2, 0, 0, 3]);
  assert.equal(item(advice(s), 'run'), undefined);
});

test('in the bonus: no reaching; the period count only (a new quarter starts at zero)', () => {
  const s = quiet(20),
    m = s.match;
  m.fouls.home[1] = 5; // the 2nd quarter
  const a = item(advice(s), 'bonus');
  assert.equal(a.action, null);
  assert.equal(a.reason, 'twoShots');
  m.tactic = 'pressure';
  assert.deepEqual(item(advice(s), 'bonus').action, { tactic: 'balanced' });
  // the break after the 2nd quarter: the 3rd starts with no team fouls
  const b = quiet(32);
  b.match.fouls.home[1] = 6;
  assert.equal(item(advice(b, { at: 'break' }), 'bonus'), undefined);
  // overtime keeps the 4th quarter's count
  const ot = quiet(63);
  ot.match.possession = 66;
  ot.match.clock = E.clockFor(66);
  ot.match.fouls.home[3] = 5;
  assert.ok(item(advice(ot), 'bonus'));
});

test('tired legs (energy under 55): a steady tempo, else at a timeout calm the team; never the tempo in force', () => {
  const s = quiet(30);
  s.players.forEach(p => (p.energy = 50));
  s.match.pace = 'fast';
  assert.deepEqual(item(advice(s), 'tired').action, { pace: 'steady' });
  assert.deepEqual(item(advice(s, { at: 'break' }), 'tired').action, { pace: 'steady' });
  s.match.pace = 'steady';
  assert.deepEqual(item(advice(s), 'tired').action, { huddle: 'calm' });
  assert.equal(item(advice(s, { at: 'break' }), 'tired'), undefined);
  s.players.forEach(p => (p.energy = ADVICE.tired));
  assert.equal(item(advice(s), 'tired'), undefined);
});

test('the quarter-break reads come after the game state, with their reasons', () => {
  const s = quiet(16);
  s.scouted = true;
  const style = E.opponent(s).style;
  assert.equal(style, 'perimeter', 'week 1 plays a perimeter team');
  const a = item(advice(s, { at: 'break' }), 'counter');
  assert.deepEqual(a.action, { tactic: 'zone' });
  assert.deepEqual(a.params, { style, tactic: 'zone' });
  assert.equal(a.reason, 'counter');
  s.match.tactic = 'zone';
  assert.equal(item(advice(s, { at: 'break' }), 'counter'), undefined, 'never the counter already in force');
  // with a foul-out risk on the floor, the game state comes first
  s.match.tactic = 'balanced';
  s.match.pf[starter(s).id] = 4;
  assert.deepEqual(keys(advice(s, { at: 'break' })), ['troubleOut', 'counter']);
});

test('two items never carry the same control: the later one keeps its words without the button', () => {
  const s = quiet(20),
    m = s.match;
  m.tactic = 'pressure';
  m.pf[starter(s).id] = 4;
  m.fouls.home[1] = 5;
  const r = advice(s);
  assert.deepEqual(keys(r), ['troubleOut', 'bonus']);
  assert.deepEqual(r.items[0].action, { tactic: 'balanced' });
  assert.equal(r.items[1].action, null);
  assert.equal(r.items[1].reason, 'twoShots');
});

test('the most urgent first, at most three, no repeats of what is in force, every string there (sweep)', () => {
  let seen = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const s = E.createGame(data, 'Advice', 'standard', seed);
    E.autoLineup(s);
    s.scouted = seed % 2 === 0;
    E.startMatch(s);
    const tactics = ['balanced', 'zone', 'pressure', 'perimeter'],
      paces = ['steady', 'fast'];
    while (s.match) {
      const m = s.match;
      m.tactic = tactics[(seed + m.possession) % 4];
      m.pace = paces[(seed * 3 + m.possession) % 2];
      for (const at of ['timeout', 'break']) {
        const r = advice(s, { at });
        assert.ok(r.items.length <= ADVICE.max);
        assert.equal(new Set(keys(r)).size, r.items.length, 'each item once');
        const kinds = r.items.filter(x => x.action).map(x => Object.keys(x.action)[0]);
        assert.equal(new Set(kinds).size, kinds.length, 'one item per control');
        for (const x of r.items) {
          assert.ok(ADVICE_KEYS.includes(x.key), x.key);
          assert.ok(ADVICE_REASONS.includes(x.reason), x.reason);
          assert.notEqual(x.action?.tactic, m.tactic, `${x.key} repeats the system in force`);
          assert.notEqual(x.action?.pace, m.pace, `${x.key} repeats the tempo in force`);
          if (at === 'break') assert.ok(!x.action?.huddle, 'a break has no huddle');
        }
        const order = r.items
          .map(x => ADVICE_KEYS.indexOf(x.key))
          .filter(i => i < ADVICE_KEYS.indexOf('balanced'));
        assert.deepEqual(
          order,
          [...order].sort((a, b) => a - b),
          'most urgent first',
        );
        seen += r.items.length;
      }
      E.possession(s);
    }
  }
  assert.ok(seen > 100, `the sweep met advice (${seen} items)`);
});

test('one tap applies the action: system or tempo as the sideline sets it, a message as the timeout; stale keys throw', () => {
  const s = quiet(63),
    m = s.match;
  m.clock = { period: 4, sec: 100 };
  m.home = 40;
  m.away = 46;
  const e = applyAdvice(s, 'lateDown');
  assert.equal(m.tactic, 'pressure');
  assert.equal(e.k, 'adviceTactic');
  assert.deepEqual(e.p, { tactic: 'pressure' });
  assert.throws(() => applyAdvice(s, 'lateDown'), /no longer available/, 'applied once, then gone');
  assert.throws(() => applyAdvice(s, 'forged'), /no longer available/);
  // undone the way the sideline control does it
  m.tactic = 'balanced';
  assert.ok(item(advice(s), 'lateDown'));
  // a message spends a timeout
  const t = quiet(30);
  visitorsRun(t, [3, 3, 2, 0]);
  const before = t.match.timeouts,
    morale = t.players[0].morale;
  assert.equal(applyAdvice(t, 'run'), null);
  assert.equal(t.match.timeouts, before - 1);
  assert.ok(t.players[0].morale >= morale);
  assert.throws(() => applyAdvice(t, 'run', { at: 'break' }), /no longer available/);
  // at a break the decision trail names the quarter, as before
  const b = quiet(16);
  b.players.forEach(p => (p.energy = 50));
  b.match.pace = 'fast';
  const eb = applyAdvice(b, 'tired', { at: 'break' });
  assert.equal(b.match.pace, 'steady');
  assert.equal(eb.k, 'adjustPace');
  assert.deepEqual(eb.p, { q: 1, pace: 'steady' });
});

test('an old save: a match from before the rules (no fouls, clock or out list) still gets advice', () => {
  const s = quiet(20),
    m = s.match;
  for (const k of ['fouls', 'pf', 'out', 'clock', 'secs', 'shot']) delete m[k];
  s.players.forEach(p => (p.energy = 40));
  m.pace = 'fast';
  assert.deepEqual(keys(advice(s)), ['tired']);
  assert.doesNotThrow(() => advice(s, { at: 'break' }));
});

test('the markup: the assistant as a plain label, a secondary button only for a system or tempo, the message card marked', () => {
  const s = quiet(63),
    m = s.match;
  m.clock = { period: 4, sec: 100 };
  m.home = 40;
  m.away = 46;
  visitorsRun(s, [3, 3, 0, 0]);
  const model = advice(s),
    out = adviceHtml(model, 'timeout');
  assert.deepEqual(keys(model), ['lateDown', 'run']);
  assert.match(out, /<h2 class="advice-who" id="advice-who">Assistant coach<\/h2>/);
  assert.ok(out.includes(t('advice.say.lateDown', { n: 6, clock: '1:40' })));
  assert.ok(out.includes(t('advice.why.press')));
  const buttons = out.match(/<button[^>]*>[^<]*<\/button>/g);
  assert.equal(buttons.length, 1, 'the run has no button of its own: its message card is the tap');
  assert.match(
    buttons[0],
    /class="secondary small advice-do" data-action="advice" data-key="lateDown" data-at="timeout"/,
  );
  assert.ok(buttons[0].includes(t('advice.do.tactic', { tactic: t('tactic.pressure') })));
  assert.ok(!out.includes('primary'), 'the dialog keeps its own way forward');
  assert.equal(advisedHuddle(model), 'belief');
  // nothing to change: said once
  const none = adviceHtml(advice(quiet()), 'break');
  assert.ok(none.includes(t('advice.none')));
  assert.ok(!none.includes('<ul'));
  // a name from the save is escaped
  const q = quiet(20);
  q.players.find(p => p.starter).name = '<b>Kai</b>';
  q.match.pf[q.players.find(p => p.starter).id] = 4;
  assert.ok(adviceHtml(advice(q), 'timeout').includes('&lt;b&gt;Kai&lt;/b&gt;'));
});
