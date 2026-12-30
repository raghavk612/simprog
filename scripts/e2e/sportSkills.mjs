// Scenarios for football's and soccer's skill trees (src/sports/<sport>/skills.js on the shared Skill tree page:
// src/skillsView.js, src/sportSkillsView.js): the Shop's hub leads to the tree, a skill is learned by holding its button
// (a key on a laptop, a finger in the phone's sheet), its badge is ticked, its effect is said beside it, the tokens are
// spent and the save keeps it over a reload; on a laptop the player it names shows it on his profile. Each in Chrome
// and in Safari's engine, at 1366 wide and on a 390 by 844 phone by touch. Each starts on the title screen, puts the
// sport's new season in the page's storage and continues.
import fs from 'node:fs';
import path from 'node:path';
import { buildSportSaves } from '../fixtures.mjs';
import { sportById } from '../../src/sports/index.js';
import { treeNode, treeNodes } from '../../src/sports/skills.js';
import { effectText } from '../../src/sportSkillsView.js';
import { t } from '../../src/i18n/index.js';

const DESKTOP = [1366, 768],
  PHONE = [390, 844];
const root = new URL('../..', import.meta.url).pathname;
const HOLD_MS = 700; // MOTION_MS.hold
const MOVING = { graphics: 'medium' }; // motion on, and Auto never steps a slow machine down to Low
const SHEET = '#modal.sheet[open]';
// How many skills a sport's tree has: its attribute skills and its signature moves.
const totalOf = sport => treeNodes(sportById(sport).skills.tree).length;
// Where the pictures go when KANGS_SKILL_SHOTS names a folder (for a person to look at; nothing reads them).
const SHOTS = process.env.KANGS_SKILL_SHOTS;
// The skill each sport's scenario learns, and how its player's profile is opened from the Roster (a laptop).
const SPORTS = {
  football: { key: 'reads', next: 'routes', player: '#app .dc-offense .dc-first' },
  soccer: { key: 'keeping', next: 'command', player: '#app .pt-keeper .pt-p' },
};

async function enter(page, sport) {
  const save = buildSportSaves(root, sport).new;
  await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {});
  await page.evaluate(
    ([key, s, id]) => {
      localStorage.setItem(key, s);
      localStorage.setItem('kangs-sport', id);
    },
    [sportById(sport).saveKey, JSON.stringify(save), sport],
  );
  await page.reload();
  await page.click('[data-action="continue"]');
  await page.waitForFunction(() => document.body.dataset.view && document.body.dataset.view !== 'landing');
  return save;
}
const saved = (page, sport) =>
  page.evaluate(key => JSON.parse(localStorage.getItem(key)), sportById(sport).saveKey);
const text = (page, selector) =>
  page.evaluate(s => document.querySelector(s)?.textContent.replace(/\s+/g, ' ').trim() ?? null, selector);
const shot = async (page, name) => {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
};
// What the tree shows now (in the page).
function treeNow(key) {
  const app = document.querySelector('#app'),
    digits = el => Number((el?.textContent ?? '').replace(/\D/g, '')),
    state = n => ['owned', 'open', 'blocked', 'locked'].find(s => n?.classList.contains(s)),
    node = app.querySelector(`#skill-${key}`),
    art = node?.querySelector('.st-badge svg'),
    tick = node?.querySelector('.st-badge .st-mark.check'),
    box = el => el?.getBoundingClientRect() ?? { width: 0, height: 0 };
  return {
    nodes: app.querySelectorAll('.st-node').length,
    lanes: [...app.querySelectorAll('.st-lane h3')].map(h => h.textContent.trim()),
    hidden: app.querySelectorAll('.sp-none').length,
    state: state(node),
    states: Object.fromEntries([...app.querySelectorAll('.st-node')].map(n => [n.dataset.key, state(n)])),
    art: art ? { cls: art.getAttribute('class'), w: box(art).width, h: box(art).height } : null,
    tick: tick ? { w: box(tick).width, shown: getComputedStyle(tick).display !== 'none' } : null,
    tokens: digits(app.querySelector('.st-tokens-n')),
    known: digits(app.querySelector('.st-n')),
    count: app.querySelector('.st-count')?.textContent.replace(/\s+/g, ' ').trim(),
    wide: document.documentElement.scrollWidth - window.innerWidth,
    toast: [...document.querySelectorAll('#toast .toast-card')].map(x => x.textContent).join(' | '),
  };
}
const tokensReach = (page, n) =>
  page.waitForFunction(
    want => Number(document.querySelector('#app .st-tokens-n')?.textContent.replace(/\D/g, '')) === want,
    n,
  );

// The page at rest once a skill is learned. Not h.idle(): the notification that names the skill counts down for
// longer than idle waits (its timer is a motion that ends), so only what moves outside the notifications is waited for.
const atRest = page =>
  page.waitForFunction(
    () =>
      !document
        .getAnimations()
        .some(
          a =>
            a.playState === 'running' &&
            !a.effect?.target?.closest?.('#toast, .ka-art') &&
            Number.isFinite(a.effect?.getComputedTiming().endTime),
        ),
    null,
    { polling: 'raf' },
  );

function scenario(sport, browser, phone) {
  const { key, next, player } = SPORTS[sport],
    entry = () => sportById(sport),
    where = phone ? 'a 390 by 844 phone by touch' : 'a laptop at 1366',
    tag = `${sport}-${browser}-${phone ? 'phone' : 'laptop'}`;
  return {
    name: `sport skills: ${sport} (${browser}, ${where}): a skill is learned, its badge is ticked and its effect is said`,
    viewport: phone ? PHONE : DESKTOP,
    touch: phone,
    browser,
    at: 'title',
    settings: MOVING,
    run: async (page, h) => {
      const node = treeNode(entry().skills.tree, key),
        name = t(`${sport}.skills.name.${key}`),
        hint = t(`${sport}.skills.hint.${key}`),
        effect = effectText(entry(), node),
        s = await enter(page, sport);

      // the Shop's hub leads to it, with its count
      await h.open('hubShop');
      const panel = await text(page, '#app .gp-panel[data-view="skills"]');
      h.check(!!panel, 'the Shop has no Skill tree panel');
      h.check(
        (panel ?? '').includes(`0 / ${totalOf(sport)} skills learned`),
        `the panel does not count the skills: "${panel}"`,
      );

      await shot(page, `${tag}-0-hub`);

      h.check(await h.open('skills'), 'the Skill tree opens');
      const before = await page.evaluate(treeNow, key);
      h.check(before.hidden === 0, 'the page still says it is not in this sport');
      h.check(before.nodes === totalOf(sport), `the tree has ${before.nodes} skills, not ${totalOf(sport)}`);
      h.check(before.lanes.length === 3, `the tree has ${before.lanes.length} lanes: ${before.lanes.join()}`);
      h.check(before.state === 'open', `${name} is ready to learn (${before.state})`);
      h.check(before.states[next] === 'locked', `the skill after it is locked (${before.states[next]})`);
      h.check(before.tokens === s.tokens, `the tokens are the save's (${before.tokens})`);
      h.check(
        !!before.art && before.art.cls.includes(`ka-key-skills-${sport}-${key}`) && before.art.w >= 30,
        `${name} has its own drawn badge (${JSON.stringify(before.art)})`,
      );
      h.check(!before.tick, 'a skill not learned yet is ticked');
      h.check(before.wide <= 0, `the page is ${before.wide}px wider than the window`);
      const page0 = await text(page, '#app');
      h.check(
        !/NaN|undefined|sportSkills\.|\.skills\./.test(page0),
        'the tree shows a key, NaN or undefined',
      );
      h.check(!/moves known|Basic moves|Corner three/.test(page0), 'the tree shows basketball’s words');
      await shot(page, `${tag}-1-tree`);

      // its detail: what it does and its effect, then the hold
      if (phone) {
        await page.tap(`#app #skill-${key}`);
        await page.waitForSelector(SHEET);
        await h.idle();
        const sheet = await text(page, '#modal');
        h.check(sheet.includes(hint), `the sheet does not say what ${name} does: "${sheet}"`);
        h.check(sheet.includes(effect), `the sheet does not say its effect ("${effect}"): "${sheet}"`);
        const small = await h.targets();
        h.check(!small.length, `controls under 44 px in the sheet: ${small.join('; ')}`);
        await shot(page, `${tag}-2-sheet`);
        const hold = await page.locator('#modal .st-hold').boundingBox();
        await h.touchPress(hold.x + hold.width / 2, hold.y + hold.height / 2, HOLD_MS + 250);
        await page.waitForSelector(`#app #skill-${key}.owned`);
        const after = await text(page, '#modal');
        h.check(after.includes(effect), 'the sheet still says the effect once the skill is learned');
        h.check(/Unlocked/.test(after), `the sheet says the skill is learned: "${after}"`);
        await shot(page, `${tag}-3-learned-sheet`);
        // the sheet closes itself after a hold; a press closes it sooner
        await page
          .waitForFunction(() => !document.querySelector('#modal[open]'), null, { timeout: 4000 })
          .catch(() => page.keyboard.press('Escape'));
        await page.waitForFunction(() => !document.querySelector('#modal[open]'));
      } else {
        await page.click(`#app #skill-${key}`);
        const detail = await text(page, '#app .st-detail');
        h.check(detail.includes(hint), `the panel does not say what ${name} does: "${detail}"`);
        h.check(detail.includes(effect), `the panel does not say its effect ("${effect}"): "${detail}"`);
        await shot(page, `${tag}-2-panel`);
        await page.focus('#app .st-hold');
        await page.keyboard.down('Space');
        await page.waitForSelector(`#app #skill-${key}.owned`);
        await page.keyboard.up('Space');
      }
      await tokensReach(page, s.tokens - node.cost);
      await atRest(page);

      // learned: the badge is ticked, the count and the tokens moved, the next skill is ready
      const after = await page.evaluate(treeNow, key);
      h.check(after.state === 'owned', `${name} is learned (${after.state})`);
      h.check(
        !!after.tick && after.tick.shown && after.tick.w > 8,
        `its badge is ticked (${JSON.stringify(after.tick)})`,
      );
      h.check(after.states[next] === 'open', `the skill after it is ready (${after.states[next]})`);
      h.check(
        after.known === 1 && after.count.includes(`1 / ${totalOf(sport)} skills learned`),
        `the count moved: "${after.count}"`,
      );
      h.check(
        after.tokens === s.tokens - node.cost,
        `the tokens went down by ${node.cost} (${after.tokens})`,
      );
      h.check(after.toast.includes(name), `a notification names the skill: "${after.toast}"`);
      h.check(after.wide <= 0, `the page is ${after.wide}px wider than the window`);
      if (!phone) {
        const detail = await text(page, '#app .st-detail');
        h.check(
          detail.includes(effect) && /Unlocked/.test(detail),
          `the panel says it is learned and what it adds: "${detail}"`,
        );
      }
      await shot(page, `${tag}-4-learned`);
      const kept = await saved(page, sport);
      h.check(
        JSON.stringify(kept.skills) === JSON.stringify([key]),
        `the save keeps it: ${JSON.stringify(kept.skills)}`,
      );
      h.check(kept.tokens === s.tokens - node.cost, 'the save spent the tokens');

      // the player it names shows it on his profile (the Roster on a laptop)
      if (!phone) {
        await h.open('roster');
        await page.locator(player).first().click();
        await page.waitForSelector('#modal[open] .pf');
        const up = await text(page, '#modal .pa-up'),
          chip = await text(page, '#modal .pa-skill');
        h.check(!!up && up.startsWith(`+${node.boost}`), `his attribute shows the points: "${up}"`);
        h.check(
          !!chip && chip.includes(name) && chip.includes(`+${node.boost}`),
          `his profile names the skill: "${chip}"`,
        );
        await shot(page, `${tag}-5-profile`);
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !document.querySelector('#modal[open]'));
      }

      // and a reload keeps it
      await page.waitForLoadState('networkidle', { timeout: 30_000 }).catch(() => {});
      await page.reload();
      await page.click('[data-action="continue"]');
      await page.waitForFunction(
        () => document.body.dataset.view && document.body.dataset.view !== 'landing',
      );
      h.check(await h.open('skills'), 'the Skill tree opens after a reload');
      const again = await page.evaluate(treeNow, key);
      h.check(
        again.state === 'owned' && again.known === 1,
        `the skill is still learned after a reload (${again.state})`,
      );
    },
  };
}

export const scenarios = Object.keys(SPORTS).flatMap(sport =>
  ['chrome', 'webkit'].flatMap(browser => [false, true].map(phone => scenario(sport, browser, phone))),
);
