// The football game-day page's markup and words (src/sports/football/ui/views, adapters.js): every string it uses is
// in all seven languages, what is built at run time resolves, and every view draws from real matches without a
// missing word, an unescaped name or a number the model did not give.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import en from '../src/i18n/locales/en.js';
import { LANGUAGES } from '../src/i18n/index.js';
import * as F from '../src/sports/football/engine.js';
import {
  decisionAt,
  fourthOptions,
  tryOptions,
  defenseOptions,
} from '../src/sports/football/ui/decisions.js';
import { bugModel, feedLines, whyModel } from '../src/sports/football/ui/model.js';
import { boxScore, TEAM_ROWS } from '../src/sports/football/ui/summary.js';
import { situationOf } from '../src/sports/football/ui/fieldEvent.js';
import { nextGameOf, planOf, setPlanOf, shortName } from '../src/sports/football/ui/adapters.js';
import { bugHtml } from '../src/sports/football/ui/views/bug.js';
import { callsHtml, decisionHtml } from '../src/sports/football/ui/views/calls.js';
import { panelsHtml, feedHtml, whyHtml, boxHtml, TABS } from '../src/sports/football/ui/views/panels.js';
import { liveHtml, transportHtml, lastHtml } from '../src/sports/football/ui/views/live.js';
import { pageKeys, keyAction } from '../src/sports/football/ui/shortcuts.js';
import { DEFAULT_KEYS } from '../src/keys.js';
import { pregameHtml, PLAN_GROUPS } from '../src/sports/football/ui/views/pregame.js';
import {
  drivesHtml,
  resultsHtml,
  resultsReport,
  wpGraphHtml,
} from '../src/sports/football/ui/views/results.js';

const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const SHORT_COLS = ['yards', 'time', 'score']; // the drive summary's number columns, headed by short names on a phone
function flatten(value, prefix = '', out = {}) {
  if (typeof value === 'string') out[prefix] = value;
  else for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}
const flat = flatten(en);
const placeholders = s => [...s.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]).sort();
const strings = JSON.parse(read('../src/sports/football/ui/strings.json'));
const UI_DIR = '../src/sports/football/ui/';
const SOURCES = [
  ...fs
    .readdirSync(new URL(UI_DIR, import.meta.url))
    .filter(n => n.endsWith('.js'))
    .map(n => UI_DIR + n),
  ...fs.readdirSync(new URL(`${UI_DIR}views/`, import.meta.url)).map(n => `${UI_DIR}views/${n}`),
];

// A translator that refuses a key English lacks or a placeholder left unfilled: a view that draws with it has every
// word it needs.
const used = new Set();
function t(key, params = {}) {
  assert.equal(typeof flat[key], 'string', `no string for ${key}`);
  used.add(key);
  const text = flat[key].replace(/\{\{(\w+)\}\}/g, (all, name) => {
    assert.ok(name in params, `${key}: {{${name}}} was not given`);
    return String(params[name]);
  });
  return text;
}
const base = { t, up: s => String(s).toUpperCase(), n: (v, d = 0) => Number(v).toFixed(d) };
const match = (seed, kangs = 'home') => {
  const m = F.createMatch({
    home: F.makeOpponent('Lake Washington', 72, seed * 2 + 1),
    away: F.makeOpponent('O’Dea <b>', 70, seed * 2 + 2),
    seed,
  });
  return { m, c: { ...base, side: kangs, teams: { home: m.teams.home, away: m.teams.away } } };
};
const clean = markup => {
  assert.ok(
    !/undefined|NaN|\[object|football\.ui\.|field2d\./.test(markup),
    markup.match(/.{0,40}(undefined|NaN|\[object|football\.ui\.|field2d\.).{0,40}/)?.[0],
  );
  assert.ok(!/O’Dea <b>/.test(markup), 'a team name is escaped');
  return markup;
};

test('the page’s strings are in all seven languages with the same placeholders, and applied to the locale files', async () => {
  const codes = LANGUAGES.map(l => l.code),
    keys = Object.keys(strings.en);
  assert.deepEqual(Object.keys(strings).sort(), [...codes].sort());
  assert.ok(keys.length > 120 && keys.every(k => k.startsWith('football.ui.')));
  for (const code of codes) {
    const pack = flatten((await import(`../src/i18n/locales/${code}.js`)).default);
    assert.deepEqual(Object.keys(strings[code]).sort(), [...keys].sort(), `${code} has the English keys`);
    for (const key of keys) {
      assert.equal(pack[key], strings[code][key], `${code}.${key} is applied`);
      assert.deepEqual(placeholders(strings[code][key]), placeholders(strings.en[key]), `${code}.${key}`);
    }
    if (code !== 'en') {
      const same = keys.filter(k => strings[code][k] === strings.en[k] && /[a-z]{4}/i.test(strings.en[k]));
      assert.ok(same.length < keys.length * 0.15, `${code}: ${same.length} strings are still English`);
    }
  }
  const locale = Object.keys(flat).filter(k => k.startsWith('football.ui.'));
  assert.deepEqual(
    locale.sort(),
    [...keys].sort(),
    'no football.ui key in the locales is missing from strings.json',
  );
});
test('every key the page’s source names exists in English', () => {
  const missing = [];
  for (const file of SOURCES) {
    const source = read(file);
    for (const m of source.matchAll(/\bui\(c, '([a-zA-Z0-9_.]+)'/g))
      if (typeof flat[`football.ui.${m[1]}`] !== 'string') missing.push(`${file}: football.ui.${m[1]}`);
    for (const m of source.matchAll(/(?:\bt|\.t)\('([a-zA-Z0-9_.]+)'/g))
      if (typeof flat[m[1]] !== 'string') missing.push(`${file}: ${m[1]}`);
    for (const m of source.matchAll(/'(football\.ui\.[a-zA-Z0-9_.]+)'/g))
      if (!Object.keys(flat).some(k => k === m[1] || k.startsWith(m[1]))) missing.push(`${file}: ${m[1]}`);
  }
  assert.deepEqual(missing, []);
});
test('every key built at run time resolves', () => {
  const need = [];
  for (const k of ['watch', 'watchKey', 'pause', 'resume', 'why.yes', 'why.no', 'res.final', 'res.finalOt'])
    need.push(`football.ui.${k}`);
  for (const k of ['say.simmed', 'res.wpAria']) need.push(`football.ui.${k}.one`, `football.ui.${k}.other`); // counted
  for (const k of ['go', 'punt', 'fg', 'kick', 'two', 'staff']) need.push(`football.ui.opt.${k}`);
  for (const k of ['go', 'punt', 'fg', 'kick', 'two']) need.push(`football.ui.note.${k}`);
  for (const k of ['range', 'overtime']) need.push(`football.ui.reason.${k}`);
  for (const k of ['sack', 'runBreak', 'shortPass', 'deepPass', 'bigPlay']) need.push(`football.ui.fx.${k}`);
  for (const k of ['run', 'pass', 'protect', 'kick', 'two']) need.push(`football.ui.why.head.${k}`);
  for (const k of ['passing', 'rushing', 'receiving', 'defense'])
    need.push(`football.ui.box.${k}`, `football.ui.box.line.${k}`);
  for (const k of TEAM_ROWS) need.push(`football.ui.team.${k}`);
  for (const k of ['team', 'start', 'from', 'plays', 'yards', 'time', 'result', 'score'])
    need.push(`football.ui.drv.${k}`);
  for (const k of SHORT_COLS) need.push(`football.ui.drv.short.${k}`);
  for (const k of ['td', 'fg', 'missedFg', 'punt', 'turnover', 'downs', 'safety', 'returnTd', 'half', 'end'])
    need.push(`football.ui.drv.r.${k}`);
  for (const k of Object.keys(PLAN_GROUPS)) need.push(`football.ui.pre.${k}`);
  for (const k of [1, 2, 3, 4]) need.push(`football.ui.period.q${k}`);
  need.push('football.ui.period.ot', 'football.ui.period.otN');
  for (const k of need) assert.equal(typeof flat[k], 'string', k);
});

test('the boost line says what going for it adds or costs, never a minus boost, and a toss-up only beside a gap', () => {
  // Arrange: fourth and 10 at the own 18 (out of field-goal range), and a try after a touchdown
  const { m, c } = match(3);
  F.placeBall(m, { side: 'home', down: 4, toGo: 10, yardLine: 18, period: 1, sec: 30 });
  const situation = situationOf(m),
    fourth = [
      { id: 'go', available: true, wp: 0.94, rate: 0.29 },
      { id: 'punt', available: true, wp: 0.949 },
      { id: 'fg', available: false, reason: 'range', yards: 99, p: 0 },
    ],
    tries = [
      { id: 'kick', available: true, wp: 0.6, p: 0.94 },
      { id: 'two', available: true, wp: 0.58, p: 0.45 },
    ],
    line = (kind, options, weighed) =>
      clean(
        decisionHtml(c, {
          decision: { kind, key: kind },
          weighed: { options, recommend: options[1].id, samples: 200, ...weighed },
          situation,
        }),
      ).match(/class="fbg-boost">([^<]*)</)[1];
  // Act / Assert
  assert.equal(
    line('fourth', fourth, { goBoost: -0.9, tossUp: false }),
    'Going for it costs 0.9 points of win probability against the best kick.',
  );
  assert.equal(
    line('fourth', fourth, { goBoost: 1.24, tossUp: false }),
    'Going for it adds 1.2 points of win probability over the best kick.',
  );
  assert.equal(
    line('fourth', fourth, { goBoost: -0.4, tossUp: true }),
    'Going for it costs 0.4 points of win probability against the best kick. It is a toss-up: the calls are within a point of each other.',
  );
  assert.equal(
    line('fourth', fourth, { goBoost: 0.03, tossUp: true }),
    'Going for it and the best kick leave the same win probability.',
    'a gap that rounds to nothing is said once, as even',
  );
  assert.equal(
    line('try', tries, { goBoost: -2, tossUp: false }),
    'Going for two costs 2.0 points of win probability against the kick.',
  );
  assert.equal(
    line('try', tries, { goBoost: 0.6, tossUp: true }),
    'Going for two adds 0.6 points of win probability over the kick. It is a toss-up: the calls are within a point of each other.',
  );
  assert.equal(
    line('try', tries, { goBoost: -0.01, tossUp: true }),
    'Going for two and the kick leave the same win probability.',
  );
});
test('a whole game draws: the bug, the calls, each decision, the panels and the page, with every word found', () => {
  const kinds = new Set();
  for (const [seed, side] of [
    [3, 'home'],
    [8, 'away'],
    [21, 'home'],
  ]) {
    const { m, c } = match(seed, side);
    while (!F.isOver(m)) {
      const d = decisionAt(m, side);
      if (d && !kinds.has(`${d.kind}${m.ot ? '-ot' : ''}`)) {
        kinds.add(`${d.kind}${m.ot ? '-ot' : ''}`);
        const weighed = { fourth: fourthOptions, try: tryOptions, defense: defenseOptions }[d.kind](m, side),
          markup = clean(decisionHtml(c, { decision: d, weighed, situation: situationOf(m) }));
        assert.equal(
          markup.match(/data-fb="choose"/g).length,
          weighed.options.length + (d.kind === 'defense' ? 0 : 1),
        );
        if (d.kind !== 'defense') assert.match(markup, /class="fbg-tag"/, 'one choice is recommended');
        const way = markup.match(/<button[^>]*class="[^"]*\bprimary\b[^"]*"[^>]*>/g) ?? [];
        assert.equal(way.length, 1, `one purple choice: the way forward (${d.kind})`);
        const id = d.kind === 'defense' ? weighed.current : weighed.recommend;
        assert.match(
          way[0],
          new RegExp(`data-id="${id}"`),
          'the recommended call, or the standing one on defence',
        );
      }
      const e = F.step(m);
      if (e.n % 9) continue;
      clean(bugHtml(c, bugModel({ m, side }), { home: '2–1', away: '' }));
      clean(bugHtml(c, bugModel({ m, side, shown: { event: e, resolved: false, done: false, ...e.score } })));
      const phase = m.phase !== 'scrimmage' ? 'none' : m.ball.side === side ? 'offense' : 'defense';
      clean(callsHtml(c, { tactics: m.tactics[side], phase }));
      clean(feedHtml(c, feedLines(m.events, 12)));
      clean(whyHtml(c, whyModel(m.events.findLast(x => x.chance)), 'A play.'));
      clean(boxHtml(c, boxScore(m.stats)));
    }
    clean(bugHtml(c, bugModel({ m, side })));
    const report = resultsReport(m, side);
    assert.deepEqual(
      JSON.parse(JSON.stringify(report)),
      report,
      'the report is plain data, safe in the save',
    );
    const dialog = clean(resultsHtml(base, report));
    assert.equal(dialog.match(/<tr class=/g).length, report.drives.length, 'a row per drive');
    assert.match(dialog, /data-fb="results-close"/);
    assert.match(dialog, new RegExp(`<strong>${report.score.home}</strong>`));
    const graph = wpGraphHtml({ ...c, teams: report.teams, side: report.side }, report);
    assert.equal(graph.match(/class="fbr-mark/g).length, report.wp.marks.length, 'a mark per score');
    assert.ok(!/<text/.test(graph), 'the graph’s labels are text beside it, not drawn in it');
  }
  assert.ok(kinds.has('fourth') && kinds.has('try') && kinds.has('defense'), [...kinds].join());
});
test('the drive summary gives an overtime drive no time: overtime is untimed', () => {
  const { m } = match(4);
  m.clock = { period: F.RULES.periods, sec: 0, running: false };
  F.simToEnd(m);
  const report = resultsReport(m, 'home'),
    rows = resultsHtml(base, report)
      .split('<tr class=')
      .slice(1)
      .map(row => [...row.matchAll(/<td class="num[^"]*">([^<]*)<\/td>/g)].map(x => x[1]));
  assert.ok(
    report.overtime > 0 && report.drives.some(d => d.period > F.RULES.periods),
    'overtime was played',
  );
  report.drives.forEach((d, i) => {
    const [, , time] = rows[i];
    if (d.period > F.RULES.periods) assert.equal(time, '–', `overtime drive ${i}`);
    else assert.match(time, /^\d+:\d\d$/, `drive ${i}`);
  });
});
test('on a phone the drive summary heads its number columns by short names; a screen reader still hears the full ones', () => {
  // Arrange
  const { m } = match(5);
  F.simToEnd(m);
  const report = resultsReport(m, 'home');
  // Act
  const head = clean(drivesHtml({ ...base, teams: report.teams, side: report.side }, report)).match(
      /<thead>([\s\S]*?)<\/thead>/,
    )[1],
    cells = Object.fromEntries(
      [...head.matchAll(/<th scope="col" class="fbr-c-(\w+)[^"]*">([\s\S]*?)<\/th>/g)].map(x => [x[1], x[2]]),
    );
  // Assert
  for (const k of SHORT_COLS)
    assert.equal(
      cells[k],
      `<span class="fbr-long">${t(`football.ui.drv.${k}`)}</span><span class="fbr-short" aria-hidden="true">${t(`football.ui.drv.short.${k}`)}</span>`,
      k,
    );
  for (const k of ['team', 'start', 'from', 'plays', 'result'])
    assert.equal(cells[k], t(`football.ui.drv.${k}`), `${k} has its one name`);
  for (const [code, words] of Object.entries(strings))
    for (const k of SHORT_COLS)
      assert.ok(
        words[`football.ui.drv.short.${k}`].length <= words[`football.ui.drv.${k}`].length,
        `${code} ${k}: the short name is no longer than the full one`,
      );
});
test('on a phone the drive summary’s hidden full names are placed in its own frame, so only the frame scrolls sideways', () => {
  // At a larger text size the drive table is wider than its frame, which scrolls it. The phone hides the number
  // columns' full names as .fbg-sr hides text, absolutely placed, so against the nearest positioned box: were that the
  // dialog, they stood past its edge ('Punteggio' 134 px past it at text 1.8) and the whole dialog scrolled sideways
  // (scripts/e2e/footballGame.mjs checks it in every language).
  // Arrange
  const rules = file =>
      [
        ...read(file)
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .matchAll(/([^{}]+)\{([^{}]*)\}/g),
      ].map(([, selector, body]) => ({ selector: selector.trim(), body })),
    declared = (list, part, prop) =>
      list
        .filter(r => r.selector.includes(part))
        .flatMap(r => [...r.body.matchAll(new RegExp(`(?:^|;)\\s*${prop}\\s*:\\s*([^;]+)`, 'g'))])
        .map(m => m[1].trim());
  // Act
  const phone = rules('../src/ui/css/footballgame.compact.css'),
    frame = rules('../src/ui/css/footballresult.css').filter(r =>
      r.selector.split(',').some(s => s.trim() === '.fbr-drives-wrap'),
    );
  // Assert
  assert.deepEqual(
    declared(phone, '.fbr-drives .fbr-long', 'position'),
    ['absolute'],
    'the phone hides them',
  );
  assert.deepEqual(
    declared(frame, '.fbr-drives-wrap', 'overflow-x'),
    ['auto'],
    'the frame scrolls the table',
  );
  assert.deepEqual(declared(frame, '.fbr-drives-wrap', 'position'), ['relative'], 'the frame places them');
});
test('each Why button in the play-by-play is named for its play, not all alike', () => {
  const { m, c } = match(3);
  F.simTo(m, x => x.events.length > 80);
  const markup = clean(feedHtml(c, feedLines(m.events, 60))),
    buttons = [...markup.matchAll(/<button[^>]*class="fbg-whybtn"[^>]*>/g)].map(x => x[0]),
    names = buttons.map(b => b.match(/aria-label="([^"]*)"/)[1]);
  assert.ok(buttons.length > 20, `${buttons.length} Why buttons`);
  for (const name of names) assert.match(name, /^Why that play\? (1st|2nd|3rd|4th) \d+:\d\d$/, name);
  for (const b of buttons) {
    const what = b.match(/aria-describedby="([^"]*)"/)?.[1];
    assert.ok(what && markup.includes(`id="${what}"`), `${b}: described by its play's line`);
  }
  assert.equal(new Set(buttons.map(b => b.match(/aria-describedby="([^"]*)"/)[1])).size, buttons.length);
});
test('the transport: Watch is the one purple button, and a decision takes it and the Next buttons away', () => {
  const { c } = match(2),
    state = {
      watching: false,
      paused: false,
      keyMoments: false,
      speed: 2,
      busy: false,
      decision: false,
      over: false,
      timeouts: 2,
      clockRunning: true,
    },
    open = clean(transportHtml(c, state));
  assert.equal(open.match(/class="primary/g).length, 1);
  for (const fb of ['watch', 'next', 'decision', 'key', 'final', 'speed', 'timeout'])
    assert.match(open, new RegExp(`data-fb="${fb}"`));
  assert.match(open, /data-speed="2" aria-pressed="true"/);
  assert.ok(!/disabled/.test(open), 'nothing is off while the game can be played');
  const held = transportHtml(c, { ...state, decision: true });
  assert.ok(!/data-fb="(watch|next|decision)"/.test(held));
  const stopped = transportHtml(c, { ...state, clockRunning: false });
  assert.match(stopped, /data-fb="timeout"[^>]*disabled[^>]*aria-describedby="fbg-to-why"/);
  assert.match(stopped, /id="fbg-to-why">The clock is stopped\./, 'a button that is off says why beside it');
  const drawn = transportHtml(c, { ...state, busy: true });
  assert.ok(!/data-fb="timeout"[^>]*disabled/.test(drawn), 'a timeout can be called while a play is drawn');
  const asked = transportHtml(c, { ...state, decision: true });
  assert.match(asked, /data-fb="timeout"[^>]*disabled[^>]*aria-describedby="fbg-to-why"/);
  assert.match(asked, /id="fbg-to-why">Make your call first\./, 'during a decision it says why too');
  assert.match(transportHtml(c, { ...state, timeouts: 0 }), /id="fbg-to-why">No timeouts left\./);
  assert.match(transportHtml(c, { ...state, watching: true }), />Pause</);
  assert.match(transportHtml(c, { ...state, paused: true }), />Resume</);
  assert.match(transportHtml(c, { ...state, keyMoments: true }), /Watch key moments/);
});
test('the page’s shortcuts are the coach’s: a binding comes before a fixed letter, and every button and the hint say so', () => {
  const { c } = match(2),
    state = { speed: 2, timeouts: 2, clockRunning: true },
    shortcut = (markup, fb) =>
      markup
        .match(new RegExp(`<button[^>]*data-fb="${fb}"[^>]*>`))[0]
        .match(/aria-keyshortcuts="([^"]*)"/)?.[1];
  // the defaults
  assert.deepEqual(pageKeys(DEFAULT_KEYS), {
    watch: ['Space', 'KeyW'],
    next: ['KeyN', 'ArrowRight'],
    timeout: ['KeyT'],
    speed: ['KeyS'],
    decision: ['KeyD'],
    key: ['KeyK'],
    final: ['KeyF'],
  });
  const open = transportHtml(c, { ...state, keys: DEFAULT_KEYS });
  assert.deepEqual(
    ['watch', 'next', 'decision', 'key', 'final', 'timeout'].map(fb => shortcut(open, fb)),
    ['Space W', 'N ArrowRight', 'D', 'K', 'F', 'T'],
  );
  // the coach binds the timeout to F and Watch to P: F is the timeout's now, and To the final has no key
  const mine = { ...DEFAULT_KEYS, timeout: 'KeyF', playPause: 'KeyP' },
    moved = transportHtml(c, { ...state, keys: mine });
  assert.equal(shortcut(moved, 'timeout'), 'F');
  assert.equal(shortcut(moved, 'final'), undefined, 'F is no longer the final’s');
  assert.equal(shortcut(moved, 'watch'), 'Space P');
  assert.equal(keyAction(mine, 'KeyF'), 'timeout', 'F calls the timeout, not the sim to the final');
  assert.equal(keyAction(mine, 'KeyT'), null, 'T does nothing once it is unbound');
  assert.equal(keyAction(mine, 'KeyP'), 'watch');
  // a letter bound to the app's own (sound, Settings, Help) is the app's
  assert.equal(keyAction({ ...DEFAULT_KEYS, sound: 'KeyK' }, 'KeyK'), null);
  assert.equal(keyAction(DEFAULT_KEYS, 'KeyK'), 'key');
  // Space is the focused control's; a digit is a call only while one is asked
  assert.equal(keyAction(DEFAULT_KEYS, 'Space'), 'watch');
  assert.equal(keyAction(DEFAULT_KEYS, 'Space', { onControl: true }), null);
  assert.equal(keyAction(DEFAULT_KEYS, 'Digit2', { deciding: true }), 'call');
  assert.equal(keyAction(DEFAULT_KEYS, 'Digit2'), null);
  // the hint under the page names the coach's keys, and drops a letter a binding has taken
  const hint = keys =>
    liveHtml(c, { title: '', meta: '', bug: '', last: '', calls: '', transport: '', panels: '', keys }).match(
      /<p class="fbg-keys">([^<]*)<\/p>/,
    )[1];
  assert.equal(
    hint(DEFAULT_KEYS),
    'Space / W: watch or pause · N / →: next play · D: next decision · K: key moments · F: to the final · T: timeout · S: speed · 1–5: your call',
  );
  assert.equal(
    hint(mine),
    'Space / P: watch or pause · N / →: next play · D: next decision · K: key moments · F: timeout · S: speed · 1–5: your call',
  );
});
test('the page composes its parts in the rail’s order: the decision first while one is asked, else the transport', () => {
  const { c } = match(2),
    parts = {
      title: 'A v. B',
      meta: '',
      bug: '<i id="b"></i>',
      last: lastHtml(c, null),
      calls: '<i id="c"></i>',
      transport: '<i id="t"></i>',
      panels: panelsHtml(c, { tab: TABS[0], body: '' }),
    };
  const page = clean(liveHtml(c, parts));
  assert.ok(page.indexOf('id="t"') < page.indexOf('id="c"'));
  const deciding = liveHtml(c, { ...parts, deciding: true });
  assert.ok(deciding.indexOf('id="c"') < deciding.indexOf('id="t"'));
  assert.match(page, /<h1 tabindex="-1">A v\. B<\/h1>/);
  assert.match(page, /id="fbg-field"/);
  assert.equal(page.match(/aria-pressed="true"/g).length, 1, 'one panel is open');
});

test('before the kickoff: the matchup from the save, the standing plan from the engine’s tactics, one way forward', () => {
  const s = {
    week: 1,
    wins: 3,
    losses: 1,
    schedule: [
      {},
      {
        date: '9/25/2026',
        time: '7:00 PM',
        opponent: 'Mount Si',
        venue: 'Mount Si HS',
        type: 'Conference',
        home: false,
      },
    ],
    standings: { 'Mount Si': { name: 'Mount Si', w: 2, l: 2 } },
  };
  const game = nextGameOf(s, { name: 'Lake Washington' }, { date: d => `on ${d}` });
  assert.deepEqual(game, {
    kangs: { name: 'Lake Washington', short: 'LW', record: '3–1' },
    opp: { name: 'Mount Si', short: 'MS', record: '2–2' },
    home: false,
    when: 'on 9/25/2026, 7:00 PM',
    venue: 'Mount Si HS',
    type: 'Conference',
  });
  // a playoff row names its round in place of the generic type (the schedule's 'Postseason')
  const playoff = { ...s, schedule: [{}, { ...s.schedule[1], type: 'Postseason', round: 'semi' }] },
    words = { type: x => `type ${x}`, round: id => `round ${id}` };
  assert.equal(nextGameOf(playoff, { name: 'K' }, words).type, 'round semi');
  assert.equal(
    nextGameOf(s, { name: 'K' }, words).type,
    'type Conference',
    'a regular-season row keeps its type',
  );
  assert.equal(nextGameOf(playoff, { name: 'K' }, { type: x => `type ${x}` }).type, 'type Postseason');
  assert.equal(nextGameOf({ ...s, finished: true }, { name: 'K' }), null);
  assert.equal(nextGameOf({ ...s, week: 5 }, { name: 'K' }), null);
  assert.deepEqual(
    [shortName('Juanita'), shortName('North Creek'), shortName('  lake   washington ')],
    ['JUA', 'NC', 'LW'],
  );
  assert.deepEqual(planOf(s), { offense: 'balanced', defense: 'base', fourth: 'balanced' });
  assert.deepEqual(planOf({ tactics: { offense: 'air', defense: 'toString', fourth: 'aggressive' } }), {
    offense: 'air',
    defense: 'base',
    fourth: 'aggressive',
  });
  setPlanOf(s, 'defense', 'zone');
  assert.equal(planOf(s).defense, 'zone');
  assert.throws(() => setPlanOf(s, 'defense', 'constructor'), /unknown plan choice/);
  assert.throws(() => setPlanOf(s, 'tempo', 'hurry'), /unknown plan choice/);
  const page = clean(pregameHtml(base, { game, plan: planOf(s) }));
  assert.equal(page.match(/class="primary/g).length, 1);
  assert.match(page, /data-fb="kickoff">Kick off</);
  assert.match(
    page,
    /data-group="defense" data-key="zone"[^>]*>|aria-pressed="true" data-fb="plan" data-group="defense" data-key="zone"/,
  );
  assert.match(page, /3–1 · Away/);
  const blocked = pregameHtml(base, { game, plan: planOf(s), blocked: 'Answer the inbox first.' });
  assert.match(blocked, /data-fb="kickoff" disabled aria-describedby="fbp-why"/);
  assert.match(blocked, /id="fbp-why">Answer the inbox first\./);
  assert.match(clean(pregameHtml(base, { game: null, plan: planOf(s) })), /No game is scheduled\./);
});
