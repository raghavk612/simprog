import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import en from '../src/i18n/locales/en.js';
import * as E from '../src/engine.js';
import {
  NAV,
  HUBS,
  ROUTES,
  navGroup,
  parentOf,
  weekPage,
  tabTarget,
  nextPanel,
  nextStepKey,
  nextStepLabel,
  dockedGo,
  dockedWay,
  subTabs,
  breakFoot,
  tabNumber,
} from '../src/ui/nav.js';
import { LESSONS } from '../src/ui/lessons.js';
import { CHAPTERS, TOPIC } from '../src/ui/demoPlan.js';

const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const shell = read('../src/ui/shell.js'),
  markup = read('../src/ui/markup.js'),
  actions = read('../src/ui/actions.js'),
  lessons = read('../src/ui/lessons.js');
const pages = Object.values(NAV).flat(),
  hubs = Object.values(HUBS);
const data = JSON.parse(read('../public/data/kangs.json'));
// A new season stands in its preseason break; `week` is past it, with the three prep slots still to plan.
const season = () => {
  const s = E.createGame(data, 'Nav', 'standard', 7);
  E.autoLineup(s);
  return s;
};
const week = () => {
  const s = season();
  E.endBreak(s);
  return s;
};
// One save for each kind of next step (engine nextStep), named by the step's id.
const STEPS = {
  practice: week,
  scout: () => Object.assign(week(), { actions: 2 }),
  tipoff: () => Object.assign(week(), { actions: 0 }),
  live: () => {
    const s = Object.assign(week(), { actions: 0 });
    E.startMatch(s);
    return s;
  },
  press: () => {
    const s = week();
    E.playTo(s, 1); // one game played, its press room not yet answered
    return s;
  },
  inbox: () => Object.assign(week(), { pendingEvent: { id: 'nav-test' } }),
  break: season,
  issues: () => {
    const s = week();
    s.players.find(p => p.starter).injury = 2;
    return s;
  },
  lineup: () => {
    const s = Object.assign(week(), { actions: 0 });
    for (const p of s.players) Object.assign(p, { starter: false, minutes: 0 });
    return s;
  },
  finished: () => Object.assign(week(), { finished: true }),
};
const at = id => {
  const s = STEPS[id]();
  assert.equal(E.nextStep(s).id, id, `the save built for "${id}" is at that step`);
  return s;
};

test('four top tabs, the Shop holds every page that spends tokens, and each tab has its icon', () => {
  assert.deepEqual(Object.keys(NAV), ['week', 'team', 'season', 'shop']);
  assert.deepEqual(NAV.shop, ['recruit', 'staff', 'skills', 'gear', 'locker']);
  const icons = /export const TAB_ICONS = \{([\s\S]*?)\n\};/
    .exec(markup)[1]
    .match(/^ {2}(\w+):/gm)
    .map(k => k.trim().slice(0, -1));
  assert.deepEqual(icons, Object.keys(NAV), 'every top tab has its icon, in the same order');
});
test('Home, three section hubs and the Locker room join the routes; none is listed twice', () => {
  assert.deepEqual(NAV.team, ['roster', 'lockers'], 'the Locker room is a Team page');
  assert.deepEqual(NAV.week, ['home', 'practice', 'game']);
  assert.deepEqual(NAV.season, ['season', 'bracket', 'standings', 'data']);
  assert.deepEqual(HUBS, { team: 'hubTeam', season: 'hubSeason', shop: 'hubShop' }, 'This week has no hub');
  assert.deepEqual(ROUTES, ['hub', 'hubTeam', 'hubSeason', 'hubShop', ...pages]);
  assert.equal(new Set(ROUTES).size, ROUTES.length);
  for (const [g, hub] of Object.entries(HUBS)) assert.equal(navGroup(hub), g, `${hub} belongs to ${g}`);
  assert.equal(navGroup('lockers'), 'team');
  assert.equal(navGroup('gear'), 'shop');
  assert.equal(navGroup('nowhere'), 'week');
});
test('each page goes up one level: a page to its hub, a hub to Home, a week page to Home', () => {
  for (const g of Object.keys(HUBS)) for (const v of NAV[g]) assert.equal(parentOf(v), HUBS[g], v);
  for (const hub of hubs) assert.equal(parentOf(hub), 'hub', hub);
  for (const v of NAV.week) assert.equal(parentOf(v), 'hub', v);
  assert.equal(parentOf('hub'), null, 'Home is the top');
  assert.equal(parentOf('landing'), null, 'the title screen is outside the levels');
});
test('This week opens the week’s current step: Prep, Game day or Overview', () => {
  const want = {
    practice: 'practice',
    scout: 'practice',
    tipoff: 'game',
    live: 'game',
    press: 'home',
    inbox: 'home',
    break: 'home',
    issues: 'home',
    lineup: 'home',
    finished: 'home',
  };
  assert.deepEqual(Object.keys(want), Object.keys(STEPS), 'every kind of next step');
  for (const [id, view] of Object.entries(want)) {
    const s = at(id);
    assert.equal(weekPage(s), view, id);
    assert.equal(tabTarget(s, 'week'), view, `${id}: the tab opens the same page`);
    for (const g of Object.keys(HUBS)) assert.equal(tabTarget(s, g), HUBS[g], `${id}: ${g} opens its hub`);
  }
});
test('only This week keeps tabs at its top: its three pages, numbered like the Shop’s break order', () => {
  for (const v of NAV.week) assert.deepEqual(subTabs(v), NAV.week, v);
  for (const v of ['hub', ...hubs, ...NAV.team, ...NAV.season, ...NAV.shop, 'nowhere'])
    assert.deepEqual(subTabs(v), [], `${v}: the section hubs replace the tabs`);
  assert.deepEqual(NAV.week.map(tabNumber), ['01', '02', '03']);
  assert.deepEqual(NAV.shop.map(tabNumber), ['01', '02', '03', '04', '05']);
  for (const v of [...NAV.season, ...NAV.team, ...hubs, 'hub', 'nowhere']) assert.equal(tabNumber(v), '', v);
});
test('the next step lives on the panel the table names, and that panel opens its page', () => {
  const table = {
    practice: { group: 'week', view: 'practice' },
    scout: { group: 'week', view: 'practice' },
    tipoff: { group: 'week', view: 'game' },
    live: { group: 'week', view: 'game' },
    press: { group: 'week', view: 'home' },
    inbox: { group: 'week', view: 'home' },
    break: { group: 'shop', view: 'recruit' },
    issues: { group: 'team', view: 'roster' },
    lineup: { group: 'team', view: 'roster' },
    finished: { group: 'season', view: 'season' },
  };
  assert.deepEqual(Object.keys(table), Object.keys(STEPS), 'one save per row');
  for (const [id, panel] of Object.entries(table)) {
    const s = at(id);
    assert.deepEqual(nextPanel(s), panel, id);
    assert.ok(
      NAV[panel.group].includes(panel.view),
      `${id}: a page of that section, never a dialog or a hub`,
    );
    if (panel.group === 'week') assert.equal(panel.view, weekPage(s), `${id}: where This week opens anyway`);
  }
});
test('the next step’s label: the break’s own during a break, and scouting is part of planning practice', () => {
  assert.equal(nextStepLabel(at('break')), en.flow.btn.pre);
  assert.equal(nextStepLabel(at('practice')), en.nudge.btn.practice);
  assert.equal(nextStepLabel(at('scout')), en.nudge.btn.practice);
  assert.equal(nextStepLabel(at('tipoff')), en.nudge.btn.tipoff);
  assert.equal(nextStepLabel(at('finished')), en.nudge.btn.finished);
  for (const id of Object.keys(STEPS)) {
    const s = at(id),
      key = nextStepKey(E.nextStep(s));
    assert.equal(typeof en.flow.now[key], 'string', `${id}: its line (flow.now.${key})`);
    assert.notEqual(nextStepLabel(s), '', id);
    assert.doesNotMatch(nextStepLabel(s), /^(flow|nudge)\./, `${id}: a real string, not its key`);
  }
});
test('Shop pages open at any time; during a break their foot walks the tabs and the last one ends the break', () => {
  const s = season();
  assert.equal(E.breakDue(s), 'pre');
  assert.deepEqual(breakFoot(s, 'recruit'), { pause: 'pre', next: 'staff' });
  assert.deepEqual(breakFoot(s, 'skills'), { pause: 'pre', next: 'gear' });
  assert.deepEqual(breakFoot(s, 'locker'), { pause: 'pre', next: null });
  assert.equal(breakFoot(s, 'home'), null, 'only Shop pages have the break foot');
  assert.equal(breakFoot(s, 'hubShop'), null, 'the Shop hub marks the next page with a badge instead');
  E.endBreak(s);
  for (const v of NAV.shop) assert.equal(breakFoot(s, v), null, `${v}: no break foot outside a break`);
  assert.doesNotMatch(shell, /setView\('home'\)/, 'render() never sends Shop pages back to Overview');
});
test('the docked way forward: on the hubs, the Skill tree and the Locker room; ending the break on Shop pages and the Shop hub; never on the page it would open', () => {
  const s = at('practice');
  // This week's pages carry their own (Overview's next-step bar, Run the week, Tip off), and Home's panel is the way.
  for (const v of [...NAV.week, 'hub']) assert.equal(dockedGo(s, v), null, v);
  // Everywhere else the week's next step is docked: the hubs, and every Team, Season and Shop page.
  for (const v of [...hubs, ...NAV.team, ...NAV.season, ...NAV.shop]) assert.equal(dockedGo(s, v), 'next', v);
  // A lineup problem: the Roster's own "Pick my best five" is the way forward there, and only there.
  const hurt = at('issues');
  assert.equal(dockedGo(hurt, 'roster'), null, 'the Roster shows its own fix');
  for (const v of ['lockers', 'hubTeam', 'standings', 'skills'])
    assert.equal(dockedGo(hurt, v), 'next', `${v} still points at the next step`);
  // Never the page the step would open.
  const done = at('finished');
  assert.equal(dockedGo(done, 'season'), null, 'the Journal is the step: no button to open it again');
  for (const v of ['hubSeason', 'bracket']) assert.equal(dockedGo(done, v), 'next', v);
  const five = at('lineup');
  assert.equal(dockedGo(five, 'roster'), null, 'picking the five happens on the Roster');
  assert.equal(dockedGo(five, 'lockers'), 'next');
  // A step that opens a dialog (the press room, the inbox) is on no page, so it is docked everywhere outside the week.
  for (const v of [...hubs, 'roster', 'season', 'gear']) assert.equal(dockedGo(at('press'), v), 'next', v);
  // During a break a Shop page and the Shop hub end the break; other screens still dock the next step (opening it).
  const pre = at('break');
  for (const v of [...NAV.shop, 'hubShop']) assert.equal(dockedGo(pre, v), 'break', v);
  for (const v of [...NAV.season, ...NAV.team, 'hubSeason', 'hubTeam'])
    assert.equal(dockedGo(pre, v), 'next', v);
  for (const v of [...NAV.week, 'hub']) assert.equal(dockedGo(pre, v), null, v);
});
test('the docked way forward as a button: the next step’s label with its page or its action, or ending the break', () => {
  const s = at('practice');
  assert.deepEqual(dockedWay(s, 'skills'), { label: nextStepLabel(s), action: null, view: 'practice' });
  assert.equal(dockedWay(s, 'practice'), null, 'none where dockedGo has none');
  assert.equal(dockedWay(s, 'hub'), null);
  // The press room is a dialog: the button runs the step's action instead of opening a page.
  const press = at('press'),
    step = E.nextStep(press);
  assert.ok(step.action, 'the press step has an action');
  assert.deepEqual(dockedWay(press, 'roster'), {
    label: nextStepLabel(press),
    action: step.action,
    view: null,
  });
  // During a break a Shop page ends the break, in the break's own words.
  const pre = at('break');
  assert.deepEqual(dockedWay(pre, 'hubShop'), {
    label: en.flow.done[E.breakDue(pre)],
    action: 'break-done',
    view: null,
  });
});
test('the Shop lessons follow the Shop tabs in order, one line each', () => {
  const shop = LESSONS.filter(l => l.chapter === 'shop');
  assert.deepEqual(
    shop.map(l => l.route),
    NAV.shop,
  );
  for (const l of shop) {
    assert.equal(l.steps.length, 1, l.id);
    assert.equal(typeof en.tutorial.c.shop[l.route], 'string', `lesson text: ${l.id}`);
  }
});
test('the gear shop is wired: every button on it has a handler, and the player picker changes the page', () => {
  // written out in the markup, or handed to the shared buy plate as its action
  const view = read('../src/gearView.js'),
    used = [...view.matchAll(/data-action="([\w-]+)"/g), ...view.matchAll(/\baction: '([\w-]+)'/g)].map(
      m => m[1],
    );
  for (const a of ['gear-buy', 'gear-equip', 'gear-remove', 'gear-filter'])
    assert.ok(used.includes(a), `the page has ${a}`);
  for (const a of used) assert.match(actions, new RegExp(`'${a}':`), a);
  assert.match(actions, /el\.id === 'gear-player'/);
  assert.match(actions, /el\.id === 'gear-filter'/, 'the filter row changes the page too');
});
test('the judge demo and the lessons only use screens that exist', () => {
  const demo = [...CHAPTERS.map(c => c.view), ...TOPIC.map(p => p.view).filter(Boolean)];
  const tour = [
    ...[...lessons.matchAll(/view (?:===|!==) '(\w+)'/g)].map(m => m[1]),
    ...LESSONS.map(l => l.route).filter(Boolean),
  ];
  assert.ok(demo.length >= 5, 'the demo names its screens');
  assert.ok(tour.length >= 5, 'the lessons name their screens');
  for (const v of [...demo, ...tour]) assert.ok(ROUTES.includes(v), v);
});
test('every screen has a page to draw and a name on its tab', () => {
  const drawn = /const PAGES = \{([^}]*)\}/
    .exec(shell)[1]
    .split(',')
    .map(x => x.split(':')[0].trim())
    .filter(Boolean);
  for (const v of ROUTES) {
    assert.ok(drawn.includes(v), `${v} needs a page`);
    assert.equal(typeof en.nav[v], 'string', `${v} needs a name`);
  }
  for (const g of Object.keys(NAV)) assert.equal(typeof en.nav.groups[g], 'string', g);
});
