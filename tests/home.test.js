import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import en from '../src/i18n/locales/en.js';
import * as E from '../src/engine.js';
import { formatDate, setLanguage } from '../src/i18n/index.js';
import { nextStepLabel } from '../src/ui/nav.js';
import { homePanels, homeHtml } from '../src/ui/views/hub.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
// A new season stands in its preseason break; `week` is past it, with the three prep days still to plan.
const season = () => {
  const s = E.createGame(data, 'Home', 'standard', 7);
  E.autoLineup(s);
  return s;
};
const week = () => {
  const s = season();
  E.endBreak(s);
  return s;
};
const byGroup = panels => Object.fromEntries(panels.map(p => [p.group, p]));
const GAMES = season().schedule.length; // the real schedule's length changes with the data (JV: 17, then 18)
const fill = (text, params) => text.replace(/\{\{(\w+)\}\}/g, (_, k) => params[k]);
const buttons = h => h.match(/<button\b[^>]*>/g) || [];
const ICONS = {
  week: '<svg id="w"/>',
  team: '<svg id="t"/>',
  season: '<svg id="s"/>',
  shop: '<svg id="h"/>',
};

test('a new season: 12/15 players · 5 starters, 0–0 · Game 1 of the schedule’s length, the tokens, and prep is the next step', () => {
  const s = week(),
    opp = E.opponent(s).opponent,
    panels = homePanels(s, { planned: 1 }),
    p = byGroup(panels);
  assert.equal(E.nextStep(s).id, 'practice');
  assert.deepEqual(
    panels.map(x => x.group),
    ['week', 'team', 'season', 'shop'],
  );
  assert.equal(p.team.line, '12/15 players · 5 starters');
  assert.equal(p.season.line, `0–0 · Game 1 of ${GAMES}`);
  // the preseason break pays for no goal: GPA counts from the midseason break on
  assert.equal(p.shop.line, '1,000 tokens');
  assert.equal(p.week.line, `Plan your week for ${opp} · 1/3 days planned`);
  assert.equal(homePanels(s).week?.line, undefined, 'a list, not a map');
  assert.match(homePanels(s)[0].line, / · 0\/3 days planned$/, 'no days planned unless the screen says so');
  // This week holds the step and opens Prep; the others open their hubs and carry no badge or plate.
  assert.deepEqual(
    { view: p.week.view, next: p.week.next, way: p.week.way },
    { view: 'practice', next: true, way: en.nudge.btn.practice },
  );
  assert.deepEqual(
    [p.team, p.season, p.shop].map(x => [x.view, x.next, x.way]),
    [
      ['hubTeam', false, ''],
      ['hubSeason', false, ''],
      ['hubShop', false, ''],
    ],
  );
});
test('This week’s line follows the step: scouting counts as prep, tip-off names the game, and the rest say the step', () => {
  const scout = Object.assign(week(), { actions: 2 });
  assert.equal(E.nextStep(scout).id, 'scout');
  assert.match(homePanels(scout, { planned: 2 })[0].line, /^Plan your week for .+ · 2\/2 days planned$/);
  const tip = Object.assign(week(), { actions: 0 }),
    g = E.opponent(tip),
    line = homePanels(tip)[0].line;
  assert.equal(E.nextStep(tip).id, 'tipoff');
  assert.equal(line, `Game day ${g.home ? 'vs' : 'at'} ${g.opponent}`);
  assert.equal(homePanels(tip)[0].view, 'game');
  const other = structuredClone(tip);
  other.schedule[other.week].home = !g.home;
  assert.equal(homePanels(other)[0].line, `Game day ${g.home ? 'at' : 'vs'} ${g.opponent}`, 'home or away');
  const press = week();
  E.playTo(press, 1);
  assert.equal(E.nextStep(press).id, 'press');
  const p = homePanels(press)[0];
  assert.deepEqual([p.line, p.view, p.next], ['Talk to the press', 'home', true]);
  assert.equal(homePanels(press)[2].line, `${press.wins}–${press.losses} · Game 2 of ${GAMES}`);
});
test('the lineup’s problem replaces Team’s line, and Team holds the next step', () => {
  const s = week(),
    hurt = s.players.find(x => x.starter);
  hurt.injury = 2;
  hurt.name = 'Al <b>"Ace"</b>';
  assert.equal(E.nextStep(s).id, 'issues');
  const p = byGroup(homePanels(s));
  assert.match(p.team.line, /Al <b>"Ace"<\/b>/, 'the line is text; the panel escapes it');
  assert.doesNotMatch(p.team.line, /players ·/);
  assert.deepEqual([p.team.view, p.team.next, p.team.way], ['roster', true, en.nudge.btn.issues]);
  assert.deepEqual([p.week.next, p.week.way, p.week.view], [false, '', 'home']);
  assert.equal(p.week.line, 'Fix your lineup');
  const h = homeHtml(s, {});
  assert.match(h, /Al &lt;b&gt;&quot;Ace&quot;&lt;\/b&gt;/);
  assert.doesNotMatch(h, /Al <b>/);
});
test('a finished season sends the next step to Season’s Journal', () => {
  const s = Object.assign(week(), { finished: true });
  const p = byGroup(homePanels(s));
  assert.deepEqual([p.season.view, p.season.next, p.season.way], ['season', true, en.nudge.btn.finished]);
  assert.equal(p.season.line, '0–0 · Season over');
  assert.equal(p.week.line, 'See how your season ended');
  assert.deepEqual([p.week.view, p.week.next], ['home', false]);
  assert.doesNotMatch(homeHtml(s, {}), /class="hm-next"/, 'no next game once the season is over');
});
test('a finished season never asks to fix the lineup: Team says its players and starters, as with no problem', () => {
  const s = Object.assign(week(), { finished: true }),
    hurt = s.players.find(x => x.starter);
  hurt.injury = 2;
  assert.ok(E.lineupIssues(s).length, 'a starter is hurt, as at the end of the judge demo’s season');
  const p = byGroup(homePanels(s)),
    starters = s.players.filter(x => x.starter).length; // the snapshot's roster, whatever its size
  assert.equal(p.team.line, `${s.players.length}/${E.rosterMax(s)} players · ${starters} starters`);
  assert.deepEqual([p.team.view, p.team.next, p.team.way], ['hubTeam', false, '']);
  assert.equal(p.season.line, '0–0 · Season over', 'Season still says the season is over');
  assert.doesNotMatch(homeHtml(s, {}), /can’t play|Fix the lineup/);
});
test('in the final run Season’s line names the stage in place of the game count', () => {
  const s = week();
  s.week = E.seasonPlan(s).cut;
  assert.equal(byGroup(homePanels(s)).season.line, '0–0 · Title run');
  s.level = 'varsity';
  s.week = E.seasonPlan(s).cut;
  assert.equal(byGroup(homePanels(s)).season.line, '0–0 · State run');
});
test('a break: This week says the break’s name and the Shop panel holds the next step, opening Tryouts', () => {
  const s = season();
  assert.equal(E.breakDue(s), 'pre');
  const p = byGroup(homePanels(s));
  assert.equal(p.week.line, en.flow.step.pre);
  assert.deepEqual([p.week.view, p.week.next, p.week.way], ['home', false, '']);
  assert.deepEqual([p.shop.view, p.shop.next, p.shop.way], ['recruit', true, en.flow.btn.pre]);
  assert.equal(p.shop.way, nextStepLabel(s));
});
test('every panel is one button, and only the next-step panel carries the purple plate', () => {
  const s = week(),
    h = homeHtml(s, { planned: 2, icons: ICONS }),
    panels = buttons(h).filter(b => /class="gp-panel/.test(b));
  assert.equal(panels.length, 4);
  assert.deepEqual(
    panels.map(b => /data-view="(\w+)"/.exec(b)[1]),
    ['practice', 'hubTeam', 'hubSeason', 'hubShop'],
  );
  for (const b of panels) {
    assert.equal((b.match(/data-(view|action)=/g) || []).length, 1, 'one hit area');
    assert.match(b, /aria-label="[^"]+"/);
  }
  assert.equal((h.match(/class="gp-way"/g) || []).length, 1);
  assert.equal((h.match(/class="gp-badge"/g) || []).length, 1);
  assert.match(panels[0], /gp-has-way/);
  assert.match(
    panels[0],
    /aria-label="This week\. Plan your week for [^"]+ · 2\/3 days planned\. Next step\. Plan practice"/,
  );
  assert.equal((h.match(/class="ka-art ka-art-sections"/g) || []).length, 4, 'each section’s drawing');
  for (const g of Object.keys(ICONS)) assert.ok(h.includes(ICONS[g]), `${g}: its disc icon`);
  // Nothing nests a control inside a panel: every button closes before the next opens.
  assert.doesNotMatch(h, /<button\b(?:(?!<\/button>)[\s\S])*<button\b/);
});
test('Home’s top strip: the brand, the tokens, the next game, and Settings and Help as named icon buttons', () => {
  const s = week(),
    g = E.opponent(s);
  s.tokens = 12345;
  const h = homeHtml(s, {}),
    strip = /<header class="hm-strip">[\s\S]*?<\/header>/.exec(h)[0],
    tools = buttons(strip);
  assert.ok(h.indexOf('hm-strip') < h.indexOf('gp-panel'), 'the strip comes first');
  assert.match(strip, /KANGS/);
  assert.match(strip, /class="hm-tokens"[\s\S]*?12,345/);
  assert.ok(strip.includes(g.opponent) && strip.includes(formatDate(g.date)), 'the opponent and the date');
  assert.equal(tools.length, 3, 'the next game, then Settings and Help');
  assert.match(tools[0], /class="hm-next" data-view="game"/, 'the next game opens Game day');
  assert.match(
    tools[0],
    new RegExp(
      `aria-label="Next game: ${g.home ? en.data.vs : en.data.at} ${g.opponent}, [^"]*Open Game day"`,
    ),
  );
  assert.match(tools[1], /data-action="settings"/);
  assert.match(tools[1], /aria-label="Settings"/);
  assert.match(tools[2], /data-action="rules"/);
  assert.match(tools[2], /aria-label="Help"/);
  assert.equal((strip.match(/<svg[^>]*aria-hidden="true"/g) || []).length, 2, 'their icons are decoration');
  assert.match(h, /<h1[^>]*tabindex="-1"[^>]*>Home<\/h1>/, 'the page’s heading, which takes focus');
  assert.match(
    homeHtml(s, { brand: '<img alt="">KANGS', coin: '<i class="c"></i>' }),
    /<img alt="">KANGS[\s\S]*<i class="c"><\/i>/,
  );
  const odd = structuredClone(s);
  odd.schedule[odd.week].opponent = '<Rival & Co>';
  assert.match(homeHtml(odd, {}), /&lt;Rival &amp; Co&gt;/);
  assert.doesNotMatch(homeHtml(odd, {}), /<Rival/);
  assert.equal(fill(en.home.line.tokens.other, { n: '12,345' }), homePanels(s)[3].line);
});
test('counts take their plural form: 0, 1 and 5 starters, 1 token, and a week with one day left', () => {
  const s = Object.assign(week(), { actions: 0 });
  const starters = k => {
    s.players.forEach((p, i) => (p.starter = i < k));
    return byGroup(homePanels(s)).team.line;
  };
  for (const p of s.players) Object.assign(p, { injury: 0, gpa: 4, energy: 100 });
  assert.deepEqual(E.lineupIssues(s), []);
  assert.deepEqual([0, 1, 5].map(starters), [
    '12/15 players · 0 starters',
    '12/15 players · 1 starter',
    '12/15 players · 5 starters',
  ]);
  const shop = n => byGroup(homePanels(Object.assign(s, { tokens: n }))).shop.line;
  assert.deepEqual([0, 1, 2].map(shop), ['0 tokens', '1 token', '2 tokens']);
  const one = Object.assign(week(), { actions: 1, scouted: true });
  assert.equal(E.nextStep(one).id, 'practice');
  assert.match(homePanels(one)[0].line, / · 0\/1 day planned$/);
  assert.match(homePanels(one, { planned: 1 })[0].line, / · 1\/1 day planned$/);
  assert.match(
    homePanels(week(), { planned: 1 })[0].line,
    / · 1\/3 days planned$/,
    'the days left decide the form',
  );
});
test('counts take each language’s plural form', async () => {
  const s = Object.assign(week(), { actions: 0 });
  for (const p of s.players) Object.assign(p, { injury: 0, gpa: 4, energy: 100 });
  const line = (k, tokens) => {
    s.players.forEach((p, i) => (p.starter = i < k));
    const p = byGroup(homePanels(Object.assign(s, { tokens })));
    return [p.team.line.split(' · ')[1], p.shop.line];
  };
  try {
    for (const code of ['es', 'zh', 'fr', 'ja', 'it', 'hi']) {
      const pack = (await import(`../src/i18n/locales/${code}.js`)).default.home.line;
      assert.deepEqual(Object.keys(pack.starters), ['one', 'many', 'other'], code);
      await setLanguage(code, { persist: false });
      assert.deepEqual(
        line(1, 1),
        [fill(pack.starters.one, { n: 1 }), fill(pack.tokens.one, { n: 1 })],
        code,
      );
      assert.deepEqual(
        line(5, 5),
        [fill(pack.starters.other, { n: 5 }), fill(pack.tokens.other, { n: 5 })],
        code,
      );
    }
    await setLanguage('fr', { persist: false });
    assert.deepEqual(line(0, 0), ['0 titulaire', '0 jeton'], 'French counts none as one');
    await setLanguage('es', { persist: false });
    assert.deepEqual(line(0, 2), ['0 titulares', '2 fichas']);
  } finally {
    await setLanguage('en', { persist: false });
  }
});
test('Home and the hubs have their names', () => {
  assert.deepEqual(
    [en.nav.hub, en.nav.hubTeam, en.nav.hubSeason, en.nav.hubShop],
    ['Home', 'Team', 'Season', 'Shop'],
  );
});
