// The football strings: every line the engine can say exists in seven languages with the same placeholders, in
// the format scripts/i18n-set.mjs reads (the foundation applies the file to the locale files).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import * as F from '../src/sports/football/engine.js';
import { PHRASES } from '../src/sports/football/text.js';

const LOCALES = ['en', 'es', 'zh', 'fr', 'ja', 'it', 'hi'];
const strings = JSON.parse(
  fs.readFileSync(new URL('../src/sports/football/strings.json', import.meta.url), 'utf8'),
);
const placeholders = text => [...text.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]).sort();
const keys = Object.keys(strings.en);

test('strings.json: seven locales, the same keys under football., the same placeholders, no markup', () => {
  assert.deepEqual(Object.keys(strings), LOCALES);
  for (const locale of LOCALES) {
    assert.deepEqual(Object.keys(strings[locale]), keys, `${locale} has the English keys in the same order`);
    for (const key of keys) {
      const text = strings[locale][key];
      assert.match(key, /^football\.(pbp|why|tactic|pos)\./);
      assert.ok(typeof text === 'string' && text.trim().length > 0, `${locale} ${key} is empty`);
      assert.ok(!/[<>]/.test(text), `${locale} ${key} contains markup`);
      assert.deepEqual(placeholders(text), placeholders(strings.en[key]), `${locale} ${key} placeholders`);
    }
  }
});

// A line that says a number of yards says it in its language's form for that number: "from 1 yard", "from 2 yards",
// French's "0 yard", Spanish's "1 yarda perdida". Its key is a block of the forms (`.one`, `.other`, as src/i18n
// `counted` reads them) in every language, and the yards pick one when the line is shown (src/i18n lineText).
const formsOf = key => key.replace(/\.(one|other)$/, '');
test('a line that says a number of yards has its singular and its plural, in every language', () => {
  const lines = [...new Set(keys.filter(key => strings.en[key].includes('{{yards}}')).map(formsOf))];
  assert.ok(lines.length >= 40, `${lines.length} lines say a number of yards`);
  for (const key of lines)
    for (const locale of LOCALES) {
      const one = strings[locale][`${key}.one`],
        more = strings[locale][`${key}.other`];
      assert.ok(one && more, `${locale} ${key}: a form for one yard and one for more`);
      assert.deepEqual(placeholders(one), placeholders(more), `${locale} ${key}: the same placeholders`);
    }
  const plural = {
    en: / yards\b/,
    es: / yardas\b|perdidas/,
    fr: / yards\b|gagnés|perdus/,
    it: /guadagnate|\bperse\b/,
    hi: /बनाए/,
  };
  for (const [locale, words] of Object.entries(plural))
    for (const key of lines)
      assert.doesNotMatch(strings[locale][`${key}.one`], words, `${locale} ${key}.one`);
});

test('translations are real: nearly every line differs from the English', () => {
  for (const locale of LOCALES.slice(1)) {
    const same = keys.filter(key => strings[locale][key] === strings.en[key]);
    assert.ok(
      same.length < keys.length * 0.12,
      `${locale}: ${same.length} of ${keys.length} lines are the English (${same.join(', ')})`,
    );
  }
});

test('every phrasing of every kind of line exists (2–4 each), and nothing is left over', () => {
  const expected = [];
  for (const [stem, count] of Object.entries(PHRASES)) {
    assert.ok(count >= 2 && count <= 4, `${stem} has ${count} phrasings`);
    for (let n = 1; n <= count; n++) expected.push(`football.pbp.${stem}.${n}`);
  }
  // (a signature move's line is one line a move, not a kind of play: tests/sportFlair.test.js holds those)
  const lines = new Set(
    keys
      .filter(key => key.startsWith('football.pbp.') && !key.startsWith('football.pbp.flair.'))
      .map(formsOf),
  ); // a line's forms are one line
  assert.deepEqual([...lines].sort(), expected.sort());
});

test('every text key and every factor an engine event carries is in strings.json, with the params it needs', () => {
  const said = new Set(),
    why = new Set();
  for (let seed = 1; seed <= 250; seed++) {
    const m = F.createMatch({
      home: F.makeOpponent('Lake Washington', 60 + (seed % 25), seed * 2 + 1),
      away: F.makeOpponent('Juanita', 60 + ((seed * 7) % 25), seed * 2 + 2),
      seed,
      tactics:
        seed % 3
          ? undefined
          : { home: { defense: 'blitz', fourth: 'aggressive', try: seed % 2 ? 'two' : 'auto' } },
    });
    if (seed % 7 === 0) {
      const players = m.teams.away.players; // a lineman at quarterback: the fit factor
      F.substitute(m, 'away', players[m.lineup.away.off[0]].id, players[m.lineup.away.off[6]].id);
    }
    if (seed % 10 === 0) {
      F.simTo(m, x => x.clock.period === 4);
      m.score = { home: 20, away: 20 }; // a close finish: timeouts, onside kicks and overtime
    }
    for (const e of F.simToEnd(m)) {
      const text = strings.en[e.text.key] ?? strings.en[`${e.text.key}.other`]; // a line, or its plural forms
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
  }
  const stems = new Set([...said].map(key => key.replace(/^football\.pbp\.|\.\d$/g, ''))),
    unused = Object.keys(PHRASES).filter(stem => !stems.has(stem));
  assert.deepEqual(unused, [], 'every kind of play-by-play line is reachable');
  const idle = keys.filter(
    // (a signature move's factor needs a team that has learned one: tests/sportFlair.test.js)
    key =>
      key.startsWith('football.why.') &&
      !why.has(key) &&
      !['football.why.limit', 'football.why.flair'].includes(key),
  );
  assert.deepEqual(idle, [], 'every factor shows up');
});

test('the line agrees with the yards: a catch or a run behind the line is a loss, one at the line no gain', () => {
  const seen = { loss: 0, none: 0 };
  for (let seed = 1; seed <= 200; seed++) {
    const m = F.createMatch({
      home: F.makeOpponent('Lake Washington', 70, seed * 2 + 1),
      away: F.makeOpponent('Juanita', 70, seed * 2 + 2),
      seed,
    });
    for (const e of F.simToEnd(m)) {
      if (e.kind !== 'pass' && e.kind !== 'run') continue;
      const stem = e.text.key.replace(/^football\.pbp\.|\.\d$/g, '');
      if (e.gain < 0) {
        assert.equal(stem, `${e.kind}.loss`, `seed ${seed} event ${e.n}: gain ${e.gain}`);
        assert.equal(e.text.params.yards, -e.gain);
        seen.loss += e.kind === 'pass';
      } else if (e.gain === 0) {
        assert.equal(stem, `${e.kind}.none`, `seed ${seed} event ${e.n}`);
        seen.none += e.kind === 'pass';
      } else assert.ok(!/\.(loss|none)$/.test(stem), `seed ${seed} event ${e.n}: ${stem} for ${e.gain}`);
    }
  }
  assert.ok(seen.loss > 20 && seen.none > 5, `${seen.loss} catches for a loss, ${seen.none} for no gain`);
});

test('every tactic, play family and position has a name (and each tactic a one-line hint)', () => {
  for (const [group, table] of Object.entries(F.TACTICS))
    for (const key of Object.keys(table))
      for (const part of ['name', 'hint'])
        assert.ok(strings.en[`football.tactic.${group}.${key}.${part}`], `${group}.${key}.${part}`);
  for (const pos of F.RULES.positions) assert.ok(strings.en[`football.pos.${pos}`], pos);
});

test('the file is in the format scripts/i18n-set.mjs applies: run on empty locale files, it writes every string', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kangs-football-strings-'));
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
    fs.copyFileSync(new URL('../src/sports/football/strings.json', import.meta.url), changes);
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
