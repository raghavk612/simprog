// The soccer strings: every line the engine can say exists in seven languages with the same placeholders, in the
// format scripts/i18n-set.mjs reads, and the words agree with what happened.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import * as S from '../src/sports/soccer/engine.js';
import { PHRASES } from '../src/sports/soccer/text.js';
import { zoneOf } from '../src/sports/soccer/grid.js';

const LOCALES = ['en', 'es', 'zh', 'fr', 'ja', 'it', 'hi'];
const strings = JSON.parse(
  fs.readFileSync(new URL('../src/sports/soccer/strings.json', import.meta.url), 'utf8'),
);
const placeholders = text => [...text.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]).sort();
const keys = Object.keys(strings.en);
const stemOf = key => key.replace(/^soccer\.pbp\.|\.\d$/g, '');
const SHOTS = ['goal', 'save', 'miss', 'block'];

let told;
/* What the tests below read, played once: [{ m, events }], the events of one match, or of one moment of one, in order.
   100 whole matches: every rating from 60 to 84, playoffs, rough play, a bench of nobody, a keeper up front. And the
   moments whose lines are rare in those (a free kick struck in is one goal in 130), each set up by hand again and again
   and played through the next phase: free kicks, penalties, corners, the ball loose 21 metres out, a red card, and the
   kicks from the mark. */
function matches() {
  if (told) return told;
  told = [];
  const hard = { tweaks: ['hardTackling', 'shootOnSight'] },
    squads = seed => ({
      home: S.makeOpponent('Lake Washington', 60 + (seed % 25), seed * 2 + 1),
      away: S.makeOpponent('Juanita', 60 + ((seed * 7) % 25), seed * 2 + 2),
    });
  for (let seed = 1; seed <= 100; seed++) {
    const { home, away } = squads(seed),
      m = S.createMatch({
        // now and then eleven and no bench: a cautioned player leaves the team short until he comes back
        home: seed % 5 ? home : { ...home, players: home.players.slice(0, 11) },
        away,
        seed,
        playoff: seed % 3 > 0,
        tactics: seed % 3 ? undefined : { home: hard, away: seed % 6 ? undefined : hard },
      });
    if (seed % 7 === 0) {
      const { players } = m.teams.away; // a keeper up front: the fit factor
      S.substitute(m, 'away', players[m.lineup.away.slots[0]].id, players[m.lineup.away.slots[10]].id);
    }
    told.push({ m, events: S.simToEnd(m) });
  }
  const m = S.createMatch({ ...squads(5), seed: 5 });
  S.step(m);
  const players = [...m.teams.home.players, ...m.teams.away.players];
  for (const [turns, next] of [
    [300, { kind: 'freekick', zone: zoneOf(9, 3), x: 78, y: 45 }],
    [100, { kind: 'penalty' }],
    [2500, { kind: 'corner' }],
    [500, { kind: 'restart', zone: zoneOf(9, 3) }],
  ])
    for (let turn = 0; turn < turns; turn++) {
      for (const p of players) p.energy = 80;
      Object.assign(m.clock, { period: 1, sec: 600 });
      Object.assign(m, { dead: false, stoppage: null, booking: null, forced: null });
      m.next = { side: turn % 2 ? 'away' : 'home', ...next };
      const first = S.step(m);
      told.push({ m, events: [first, ...S.simTo(m, (x, e) => e.zone !== undefined)] });
    }
  for (let seed = 1; seed <= 12; seed++) {
    const x = S.createMatch({ ...squads(seed), seed, playoff: true });
    S.step(x);
    x.booking = { side: 'home', index: x.lineup.home.slots[9], red: true };
    const card = S.step(x);
    Object.assign(x.clock, { period: 4, sec: S.RULES.overtime.periodSec });
    Object.assign(x, { next: null, dead: false, stoppage: null });
    told.push({ m: x, events: [card, ...S.simToEnd(x)] });
  }
  // seven, and one of them sent off: the match ends there
  for (let seed = 1; seed <= 6; seed++) {
    const { home, away } = squads(seed),
      x = S.createMatch({
        home: { ...home, players: home.players.slice(0, S.RULES.minPlayers) },
        away,
        seed,
      });
    S.step(x);
    x.booking = { side: 'home', index: x.lineup.home.slots.findLast(i => i !== null), red: true };
    told.push({ m: x, events: S.simToEnd(x) });
  }
  return told;
}

test('strings.json: seven locales, the same keys under soccer., the same placeholders, no markup', () => {
  assert.deepEqual(Object.keys(strings), LOCALES);
  for (const locale of LOCALES) {
    assert.deepEqual(Object.keys(strings[locale]), keys, `${locale} has the English keys in the same order`);
    for (const key of keys) {
      const text = strings[locale][key];
      assert.match(key, /^soccer\.(pbp|why|tactic|group|pos)\./);
      assert.ok(typeof text === 'string' && text.trim().length > 0, `${locale} ${key} is empty`);
      assert.ok(!/[<>]/.test(text), `${locale} ${key} contains markup`);
      assert.deepEqual(placeholders(text), placeholders(strings.en[key]), `${locale} ${key} placeholders`);
    }
  }
});

test('translations are real: nearly every line differs from the English', () => {
  for (const locale of LOCALES.slice(1)) {
    const same = keys.filter(key => strings[locale][key] === strings.en[key]);
    assert.ok(
      same.length < keys.length * 0.06,
      `${locale}: ${same.length} of ${keys.length} lines are the English (${same.join(', ')})`,
    );
    // a word every language borrows (Italian "Pressing") may stay as it is
    const LOANWORDS = ['soccer.group.pressing'];
    for (const key of same)
      assert.ok(
        strings.en[key].length < 8 || LOANWORDS.includes(key),
        `${locale} ${key}: "${strings.en[key]}"`,
      );
  }
  for (const locale of ['zh', 'ja', 'hi'])
    for (const key of keys.filter(k => !/formation\.\w+\.name$/.test(k)))
      assert.ok(
        /[^\x00-\x7f]/.test(strings[locale][key].replace(/\{\{\w+\}\}/g, '')),
        `${locale} ${key} is in its own script`,
      );
});

test('every phrasing of every kind of line exists (2–4 each), and nothing is left over', () => {
  const expected = [];
  for (const [stem, count] of Object.entries(PHRASES)) {
    assert.ok(count >= 2 && count <= 4, `${stem} has ${count} phrasings`);
    for (let n = 1; n <= count; n++) expected.push(`soccer.pbp.${stem}.${n}`);
  }
  // (a signature move's line is one line a move, not a kind of play: tests/sportFlair.test.js holds those)
  assert.deepEqual(
    keys.filter(key => key.startsWith('soccer.pbp.') && !key.startsWith('soccer.pbp.flair.')).sort(),
    expected.sort(),
  );
});

test('every text key and every factor an engine event carries is in strings.json, with the params it needs', () => {
  const said = new Set(),
    why = new Set();
  for (const { events } of matches())
    for (const e of events) {
      const text = strings.en[e.text.key];
      assert.ok(text, `no string for ${e.text.key}`);
      for (const name of placeholders(text))
        assert.ok(
          e.text.params[name] !== undefined && e.text.params[name] !== '',
          `${e.text.key} needs {{${name}}}`,
        );
      said.add(e.text.key);
      for (const f of e.chance?.factors ?? []) {
        assert.ok(strings.en[f.key], `no string for ${f.key}`);
        why.add(f.key);
      }
    }
  const stems = new Set([...said].map(stemOf)),
    unused = Object.keys(PHRASES).filter(stem => !stems.has(stem));
  assert.deepEqual(unused, [], 'every kind of play-by-play line is reachable');
  // (a signature move's factor needs a team that has learned one: tests/sportFlair.test.js)
  const idle = keys.filter(
    key => key.startsWith('soccer.why.') && !why.has(key) && key !== 'soccer.why.flair',
  );
  assert.deepEqual(idle, [], 'every factor shows up');
});

test('the line agrees with what happened: the kind, where it came from, the header, the distance, the corner, the names', () => {
  const seen = {};
  for (const { m, events } of matches()) {
    const nameOf = Object.fromEntries(
        [...m.teams.home.players, ...m.teams.away.players].map(p => [p.id, p.name]),
      ),
      sideOf = Object.fromEntries([
        ...m.teams.home.players.map(p => [p.id, 'home']),
        ...m.teams.away.players.map(p => [p.id, 'away']),
      ]);
    events.forEach((e, n) => {
      const stem = stemOf(e.text.key),
        where = `seed ${m.seedStart} event ${e.n}: ${stem}`,
        params = e.text.params,
        other = e.side === 'home' ? 'away' : 'home';
      seen[stem] = (seen[stem] ?? 0) + 1;
      if (SHOTS.includes(e.kind)) {
        const [kind, how] = stem.split('.');
        assert.equal(kind, e.kind, where);
        assert.equal(params.name, nameOf[e.players[0]], where);
        assert.equal(sideOf[e.players[0]], e.side, `${where}: the shooter plays for the team shooting`);
        // a free kick struck at goal is its own line; one swung into the area is worded as the shot it became
        const struck = e.from === 'penalty' || (e.from === 'freekick' && e.path[0].a === 'shot');
        if (how === 'penalty' || how === 'freekick') assert.ok(e.from === how && struck, where);
        else assert.ok(!struck || ['hold', 'corner', 'loose'].includes(how), where);
        assert.equal(/^(header|head|cornerHead)$/.test(how), e.header === true, where);
        if (how === 'far') assert.ok(e.distance >= 20 && !e.header, where);
        if (['shot', 'assist'].includes(how) && e.kind === 'goal')
          assert.ok(e.distance <= 20 && !e.header, where);
        if (how === 'counter') assert.equal(e.from, 'counter', where);
        if (how === 'assist' || (kind === 'goal' && how === 'header')) {
          assert.equal(params.from, nameOf[e.players[1]], where);
          assert.equal(sideOf[e.players[1]], e.side, where);
        }
        if (kind === 'save') {
          assert.equal(params.keeper, nameOf[e.players[1]], where);
          assert.equal(sideOf[e.players[1]], other, where);
          assert.equal(m.teams[other].players.find(p => p.id === e.players[1]).pos, 'GK', where);
        }
        if (kind === 'block')
          assert.deepEqual([params.def, sideOf[e.players[1]]], [nameOf[e.players[1]], other], where);
        // a corner is said exactly when a corner follows
        const next = events.slice(n + 1).find(x => x.zone !== undefined || x.kind === 'period');
        if (next && next.kind !== 'period')
          assert.equal(/^corner(Head)?$/.test(how), next.from === 'corner', where);
      }
      if (['tackle', 'intercept'].includes(e.kind)) {
        assert.deepEqual([params.name, params.on], [nameOf[e.players[0]], nameOf[e.players[1]]], where);
        assert.deepEqual(
          [sideOf[e.players[0]], sideOf[e.players[1]]],
          [other, e.side],
          `${where}: a defender wins it from an attacker`,
        );
        assert.equal(e.path.at(-1).a, e.kind, where);
      }
      if (e.kind === 'foul') {
        assert.equal(sideOf[e.players[0]], e.foulBy, `${where}: the first name is the player who fouled`);
        assert.notEqual(sideOf[e.players[1]], e.foulBy, where);
        assert.equal(
          stem,
          e.penalty ? 'foul.penalty' : e.foulBy === e.side ? 'foul.attacker' : 'foul.freekick',
          where,
        );
        if (e.penalty)
          assert.ok(e.side === 'home' ? e.path.at(-1).x > 84 : e.path.at(-1).x < 16, `${where}: in the area`);
      }
      if (e.kind === 'clear' || e.kind === 'claim') assert.equal(sideOf[e.players[0]], other, where);
      if (e.kind === 'claim')
        assert.equal(m.teams[other].players.find(p => p.id === e.players[0]).pos, 'GK', where);
      if (e.kind === 'out')
        assert.ok(
          [0, 100].includes(e.path.at(-1).x) || [0, 100].includes(e.path.at(-1).y),
          `${where}: over a line`,
        );
      if (e.kind === 'card') assert.equal(stem, `card.${e.card}`, where);
      if (e.kind === 'period') assert.equal(stem, `period.${e.period}`, where);
      if (e.kind === 'pk') {
        assert.equal(stem, `pk.${e.chance.made ? 'goal' : stem.split('.')[1]}`, where);
        assert.equal(e.chance.made, stem === 'pk.goal', where);
      }
      if (e.kind === 'sub')
        assert.deepEqual([params.name, params.off], [nameOf[e.players[0]], nameOf[e.players[1]]], where);
    });
  }
  assert.ok(
    seen['goal.header'] > 10 &&
      seen['goal.far'] > 0 &&
      seen['save.corner'] > 50 &&
      seen['foul.attacker'] > 50,
    JSON.stringify(seen),
  );
});

test('a header is never called a shot, nor a shot a header: every line of every shot', () => {
  const HEAD = /\.(header|head|cornerHead)$/,
    headWords = /\bhead(s|er|ed)?\b/i,
    footWords = /\b(shoots?|shot|strikes?|curls|lets fly|finish(es)?|long-range)\b/i,
    count = { headers: 0, feet: 0 },
    stems = {};
  for (const { m, events } of matches())
    for (const e of events) {
      if (!SHOTS.includes(e.kind)) continue;
      const stem = stemOf(e.text.key),
        english = strings.en[e.text.key],
        where = `seed ${m.seedStart} event ${e.n}: ${e.text.key} "${english}"`;
      count[e.header ? 'headers' : 'feet']++;
      if (e.header) stems[stem] = (stems[stem] ?? 0) + 1;
      assert.equal(HEAD.test(stem), e.header === true, `${where} for a ${e.header ? 'header' : 'shot'}`);
      if (e.header) assert.ok(!footWords.test(english), `${where}: a header in the words of a shot`);
      else assert.ok(!headWords.test(english), `${where}: a shot in the words of a header`);
      // the header lines that do not score say so in every language's own word for it
      if (e.header) assert.match(english, headWords, where);
    }
  assert.ok(count.headers > 400 && count.feet > 1500, JSON.stringify(count));
  for (const stem of [
    'goal.header',
    'miss.header',
    'save.head',
    'save.cornerHead',
    'block.head',
    'block.cornerHead',
  ])
    assert.ok(stems[stem] > 0, `${stem}: ${stems[stem]} (${JSON.stringify(stems)})`);
  // each language names the head in its header lines (cabeza/cabezazo/cabecea, tête, testa, 头球 or 顶, ヘディング/頭, हेडर/सिर)
  const word = {
    en: /head/i,
    es: /cabe[cz]/i,
    fr: /tête/i,
    it: /testa/i,
    zh: /头球|顶/,
    ja: /ヘディング|頭/,
    hi: /हेडर|सिर/,
  };
  for (const locale of LOCALES)
    for (const key of keys.filter(k => k.startsWith('soccer.pbp.') && HEAD.test(stemOf(k))))
      assert.match(strings[locale][key], word[locale], `${locale} ${key}`);
});

test('every tactic, group and position has a name (and each tactic a one-line hint)', () => {
  for (const [group, table] of Object.entries(S.TACTICS)) {
    assert.ok(strings.en[`soccer.group.${group}`], group);
    for (const key of Object.keys(table))
      for (const part of ['name', 'hint'])
        assert.ok(strings.en[`soccer.tactic.${group}.${key}.${part}`], `${group}.${key}.${part}`);
  }
  for (const [key, { label }] of Object.entries(S.TACTICS.formation))
    for (const locale of LOCALES) assert.equal(strings[locale][`soccer.tactic.formation.${key}.name`], label);
  for (const pos of S.RULES.positions) assert.ok(strings.en[`soccer.pos.${pos}`], pos);
  const named = keys.filter(key => /^soccer\.(tactic|group|pos)\./.test(key)).length;
  assert.equal(named, 25 * 2 + 7 + 8, 'and nothing else');
});

test('the file is in the format scripts/i18n-set.mjs applies: run on empty locale files, it writes every string', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kangs-soccer-strings-'));
  try {
    fs.mkdirSync(path.join(dir, 'scripts'));
    fs.mkdirSync(path.join(dir, 'src', 'i18n', 'locales'), { recursive: true });
    fs.copyFileSync(
      new URL('../scripts/i18n-set.mjs', import.meta.url),
      path.join(dir, 'scripts', 'i18n-set.mjs'),
    );
    for (const locale of LOCALES)
      fs.writeFileSync(path.join(dir, 'src', 'i18n', 'locales', `${locale}.js`), 'export default {\n};\n');
    const changes = path.join(dir, 'strings.json');
    fs.copyFileSync(new URL('../src/sports/soccer/strings.json', import.meta.url), changes);
    execFileSync(process.execPath, [path.join(dir, 'scripts', 'i18n-set.mjs'), changes], { stdio: 'pipe' });
    const flatten = (node, prefix = '', out = {}) => {
      for (const [key, value] of Object.entries(node))
        typeof value === 'string' ? (out[prefix + key] = value) : flatten(value, `${prefix}${key}.`, out);
      return out;
    };
    for (const locale of LOCALES) {
      const file = path.join(dir, 'src', 'i18n', 'locales', `${locale}.js`),
        pack = (await import(pathToFileURL(file).href)).default;
      assert.deepEqual(flatten(pack), strings[locale], `${locale} after i18n-set`);
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
