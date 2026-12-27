// Credits & sources in a soccer season: the schedule, the rules and the published methods the match is built on, in
// every language, beside the game's own sources. Basketball's and football's page is what it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LANGUAGES, setLanguage } from '../src/i18n/index.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { sportCreditsHtml } from '../src/ui/views/sportCredits.js';

const link = (href, text) => `<a href="${href}">${text}</a>`;

test('soccer names its schedule, its rules and its methods, each with a link, in every language', async () => {
  const { credits } = sportById('soccer');
  for (const language of LANGUAGES.map(l => l.code)) {
    await setLanguage(language, { persist: false });
    const page = sportCreditsHtml(credits, link);
    assert.equal(page.match(/<li>/g).length, credits.length, language);
    for (const named of ['KingCo Athletics', 'NFHS', 'WIAA', 'Karun Singh', 'socceraction', 'soccer_xg'])
      assert.ok(page.includes(named), `${language}: ${named}`);
    assert.ok(!/\{\{|soccer\.credits/.test(page), `${language}: every key and value is there`);
    for (const [, href] of page.matchAll(/href="([^"]+)"/g)) assert.equal(new URL(href).protocol, 'https:');
  }
  await setLanguage('en', { persist: false });
});

test('the sources document lists every address the page names', () => {
  const sources = fs.readFileSync(new URL('../docs/sources.md', import.meta.url), 'utf8');
  for (const [, links] of sportById('soccer').credits)
    for (const [href] of Object.values(links)) assert.ok(sources.includes(href), href);
});

test('a sport with no credits of its own adds nothing: basketball’s and football’s page is unchanged', () => {
  for (const id of ['basketball', 'football'])
    assert.equal(sportCreditsHtml(sportById(id).credits, link), '', id);
});
