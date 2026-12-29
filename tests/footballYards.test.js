// A play that went 1 yard says "1 yard", in every language. A line that says a number of yards is a block of its
// language's forms (`.one` and `.other`, src/sports/football/strings.json, as src/i18n `counted` reads them), and the
// play's yards pick one wherever the line is shown (src/i18n lineText): the live page's play-by-play and what a screen
// reader hears of a play (football/ui), and a past game's key moments (ui/views/sportResult.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { t, setLanguage, lineText } from '../src/i18n/index.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { COUNTED } from '../src/sports/football/text.js';
import { feedHtml } from '../src/sports/football/ui/views/panels.js';
import { sportResultHtml } from '../src/ui/views/sportResult.js';
import { buildSportSaves } from '../scripts/fixtures.mjs';

const root = new URL('..', import.meta.url).pathname;
const read = file => fs.readFileSync(new URL(file, import.meta.url), 'utf8');
const line = (key, yards) => ({
  key: `football.pbp.${key}`,
  params: { name: 'Eli Navarro', qb: 'Sam Cole', def: 'Ty Moss', yards },
});
const said = (key, yards) => lineText(line(key, yards), COUNTED);

test('a touchdown run of 1 yard is "1 yard" and of 2 "2 yards", in each language’s own forms', async () => {
  try {
    assert.equal(said('td.run.1', 1), 'Touchdown! Eli Navarro runs it in from 1 yard.');
    assert.equal(said('td.run.1', 2), 'Touchdown! Eli Navarro runs it in from 2 yards.');
    assert.equal(said('td.pass.1', 1), 'Touchdown! Sam Cole to Eli Navarro for 1 yard.');
    assert.equal(
      said('kickoff.return.1', 0),
      'Eli Navarro returns the kickoff 0 yards.',
      'English says 0 yards',
    );
    assert.equal(
      said('run.none.1'),
      t('football.pbp.run.none.1', line('run.none.1').params),
      'a line with no number',
    );

    await setLanguage('es', { persist: false });
    assert.match(said('td.run.1', 1), /desde 1 yarda\.$/);
    assert.match(said('td.run.1', 12), /desde 12 yardas\.$/);
    assert.match(said('sack.2', 1), /: 1 yarda perdida\.$/, 'the participle agrees too');

    await setLanguage('fr', { persist: false });
    assert.match(said('td.pass.1', 1), /, 1 yard\.$/);
    assert.match(said('kickoff.return.1', 0), /sur 0 yard\.$/, 'French counts 0 as one');
    assert.match(said('run.inside.3', 1), /1 yard de gagné\.$/);

    await setLanguage('it', { persist: false });
    assert.match(said('run.loss.2', 1), /1 yard persa\.$/);

    await setLanguage('hi', { persist: false });
    assert.match(said('run.inside.2', 1), /1 गज़ बनाया।$/);
    assert.match(said('run.inside.2', 3), /3 गज़ बनाए।$/);

    await setLanguage('ja', { persist: false });
    assert.match(said('td.run.1', 1), /1ヤード/);
  } finally {
    await setLanguage('en', { persist: false });
  }
});

test('the play-by-play, what a screen reader hears of a play and a past game’s key moments say "1 yard"', () => {
  const c = { t, up: s => String(s).toUpperCase(), n: (v, d = 0) => Number(v).toFixed(d) },
    feed = feedHtml(c, [
      { n: 7, side: 'home', period: 2, clock: '4:12', text: line('td.run.1', 1), tone: 'score', why: false },
    ]);
  assert.match(feed, /runs it in from 1 yard\.</, 'the live page’s play-by-play');

  const s = buildSportSaves(root, 'football').mid,
    r = s.results.at(-1),
    moment = r.keyMoments[0],
    markup = sportResultHtml(
      {
        ...r,
        keyMoments: [
          { ...moment, text: line('td.run.1', 1) },
          { ...moment, text: line('td.run.1', 2) },
        ],
      },
      sportById('football'),
      { state: s, avatar: p => `<i data-avatar="${p.id}"></i>`, reason: '', recap: '', next: '' },
    );
  assert.match(markup, /runs it in from 1 yard\./, 'a past game’s key moments');
  assert.match(markup, /runs it in from 2 yards\./);

  assert.match(
    read('../src/sports/football/ui/live.js'),
    /const describe = event =>\s+`\$\{event\.flair \? [^\n]+ : ''\}\$\{playLine\(host, event\.text\)\}`;/,
    'what the live page announces and its Why say the line as the feed does',
  );
});

// The timeout lines count timeouts left, and a count other than yards is not picked by lineText: no word in a line may
// have to agree with it. Spanish and Italian read as labels ("…restantes: 1", "…rimasti: 1"), never "le quedan 1".
test('a timeout line with one timeout left has no word that must agree with the number, in every language', async () => {
  const strings = JSON.parse(read('../src/sports/football/strings.json'));
  const PLURAL_VERB = { es: /quedan|queda/i, it: /restano|resta\b/i };
  const KEYS = ['football.pbp.timeout.1', 'football.pbp.timeout.2'];
  try {
    for (const lang of Object.keys(strings)) {
      await setLanguage(lang, { persist: false });
      for (const key of KEYS) {
        const text = t(key, { team: 'LW', left: 1 });
        assert.match(text, /1/, `${lang} ${key} shows the number: ${text}`);
        if (PLURAL_VERB[lang]) assert.doesNotMatch(text, PLURAL_VERB[lang], `${lang} ${key}: ${text}`);
      }
    }
  } finally {
    await setLanguage('en', { persist: false });
  }
});

// The Timeout button beside the feed counts the same timeouts, so it is a label too, not a verb that must agree.
test('the Timeout button with one timeout left has no word that must agree with the number, in every language', async () => {
  const strings = JSON.parse(read('../src/sports/football/ui/strings.json'));
  const PLURAL_WORD = { es: /quedan|queda/i, it: /\d\s*rimast[io]|restano|resta\b/i };
  try {
    for (const lang of Object.keys(strings)) {
      await setLanguage(lang, { persist: false });
      const text = t('football.ui.timeout', { n: 1 });
      assert.match(text, /1/, `${lang} shows the number: ${text}`);
      if (PLURAL_WORD[lang]) assert.doesNotMatch(text, PLURAL_WORD[lang], `${lang}: ${text}`);
    }
  } finally {
    await setLanguage('en', { persist: false });
  }
});
