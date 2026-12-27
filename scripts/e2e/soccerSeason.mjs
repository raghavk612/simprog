// Scenarios for a soccer season in the real app (src/sports/chunks/soccer.js registers soccer's game-day page,
// src/sports/soccer/ui/game.js): from the title, the sport switch picks Soccer and a new season starts. Soccer's match
// clock (live.js tick) runs only while a match is on, so a session of another sport carries none. A final whistle
// still being drawn when the coach leaves Game day opens its result on Game day, not over the page he went to. Kick off
// asks first when it would skip prep days, the press room or a break, and waits for the inbox; closing the results
// dialog runs basketball's post-game flow (the press room, maybe the inbox), so the next kick-off costs no fans. A
// squad with fewer than seven who may play is warned before Kick off, forfeits, and its recap leads to the post-game flow.
// The coaching pages carry soccer's pictures and words, and Game day has an ending once the last match is played.
// No save is seeded (the harness's saves are basketball's): each scenario starts on the title screen.

const LAPTOP = [1366, 768];
const SETTLE_MS = 600; // a screen change or a dialog's opening
const WHISTLE_MS = 4000; // well past the final whistle's drawing at 1x
const FLOW_STEPS = 16; // dialogs in one post-game flow (press questions, the summary, an inbox event and its answer)

// ---- reading the game ----

// The save as the store holds it (the dev server gives the page the game's own modules).
const saveNow = page =>
  page.evaluate(async () => {
    const { state } = await import('/src/ui/store.js');
    return state
      ? {
          sport: state.sport ?? null,
          week: state.week,
          match: !!state.match,
          results: state.results.length,
          forfeit: !!state.results.at(-1)?.forfeit,
          press: state.press ? { week: state.press.week, done: state.press.done } : null,
          fans: state.fans,
          fansNext: state.nextMods?.fans ?? 0, // the press answers' crowd, added at the next kick-off
          pressSkips: state.log.filter(l => l.k === 'pressSkip').length,
        }
      : null;
  });
// The soccer page's controller, held on window for the checks below (they must be synchronous to be waited on).
const hook = page =>
  page.evaluate(async () => {
    window.__scPage = (await import('/src/sports/soccer/ui/game.js')).soccerGame;
  });

const viewNow = page => page.evaluate(() => document.body.dataset.view);
const modalOpen = page => page.evaluate(() => !!document.querySelector('#modal[open]'));

// ---- doing ----

// The title's sport switch, then Soccer's card: the title names the sport once the dialog has closed.
async function pickSoccer(page) {
  await page.click('#sport-switch');
  await page.waitForSelector('#modal[open] .sp-card[data-sport="soccer"]');
  await page.click('#modal .sp-card[data-sport="soccer"]');
  await page.waitForFunction(
    () =>
      /soccer/i.test(document.querySelector('#app .tt-sport')?.textContent ?? '') &&
      !document.querySelector('#modal[open]'),
  );
}
// The title's sport switch, then the card of `sport`; the title names it once the dialog has closed.
async function pickSport(page, sport) {
  await page.click('#sport-switch');
  await page.waitForSelector(`#modal[open] .sp-card[data-sport="${sport}"]`);
  await page.click(`#modal .sp-card[data-sport="${sport}"]`);
  await page.waitForFunction(
    id =>
      new RegExp(id, 'i').test(document.querySelector('#app .tt-sport')?.textContent ?? '') &&
      !document.querySelector('#modal[open]'),
    sport,
  );
}
// A new season from the start form. Soccer has no assistant coach's lessons (src/sports/soccer/screens.js
// `lessons: false`), so the form asks nothing about them; were it to ask, "Walk me through the first game" is left
// off and the first card's Hide tips pressed, so no card stands over what the scenario presses.
async function newSeason(page) {
  await page.click('#app [data-action="new-season-form"]');
  await page.fill('#coach', 'Tester');
  const tips = page.locator('#start-form input[name="tips"][value="tips"]');
  if (await tips.count()) await tips.check({ force: true });
  await page.click('#start-form button[type="submit"]');
  await page.waitForFunction(() => document.body.dataset.view === 'hub');
  const hide = await page
    .waitForSelector('.coach-card [data-action="lesson-hide"]', { timeout: 4000 })
    .catch(() => null);
  await hide?.click();
  await page.waitForTimeout(SETTLE_MS);
}
async function startFromTitle(page) {
  await pickSoccer(page);
  await newSeason(page);
  await hook(page);
}
// Kick off; when it asks first (prep days left, the press room, a break), kick off anyway. True when a match is on.
async function kickOff(page) {
  await page.click('#app [data-sc="kickoff"]');
  const ask = await page
    .waitForSelector('dialog.confirm-dlg[open] [data-yes]', { timeout: 1500 })
    .catch(() => null);
  await ask?.click();
  await page.waitForTimeout(SETTLE_MS);
  return !!(await saveNow(page)).match;
}
// The match in the save played on, unseen, to its last event: the next one is the final whistle. Game day is drawn
// again, so the page takes the match up where it now stands.
const toLastEvent = page =>
  page.evaluate(async () => {
    const SC = await import('/src/sports/soccer/engine.js');
    const { state, save } = await import('/src/ui/store.js');
    const { render } = await import('/src/ui/shell.js');
    const m = state.match.m,
      endsNext = () => {
        const ahead = JSON.parse(JSON.stringify(m));
        SC.step(ahead);
        return ahead.over;
      };
    while (!endsNext()) SC.step(m);
    save();
    render();
  });
// Changes the save as the season would have, then saves it and redraws the page. `change(state)` runs in the page (its
// source is sent there, so it reads nothing from the scenario).
const alter = (page, change) =>
  page.evaluate(`(async () => {
    const { state, save } = await import('/src/ui/store.js');
    const { render } = await import('/src/ui/shell.js');
    (${change})(state);
    save();
    render();
  })()`);
// After the results dialog: each dialog of the post-game flow is answered with its first choice (the press room's
// questions and its summary, an inbox event and its answer, a forfeit's recap) until none is open. Returns what opened.
async function postGame(page) {
  const seen = [];
  for (let i = 0; i < FLOW_STEPS; i++) {
    await page.waitForTimeout(SETTLE_MS);
    const kind = await page.evaluate(() => {
      const m = document.querySelector('#modal[open]');
      if (!m) return null;
      if (m.querySelector('[data-action="pick-press"]')) return 'press';
      if (m.querySelector('[data-action="press-after"]')) return 'pressDone';
      if (m.querySelector('[data-action="pick-event"]')) return 'inbox';
      if (m.querySelector('[data-action="inbox-done"]')) return 'inboxDone';
      if (m.querySelector('[data-sc="results-close"]')) return 'results';
      if (m.querySelector('[data-action="close"]')) return 'close';
      return 'other';
    });
    if (!kind) return seen;
    seen.push(kind);
    const press = {
      press: '#modal [data-action="pick-press"]:not([disabled])',
      pressDone: '#modal [data-action="press-after"]',
      inbox: '#modal [data-action="pick-event"]:not([disabled])',
      inboxDone: '#modal [data-action="inbox-done"]',
      results: '#modal [data-sc="results-close"]',
      close: '#modal [data-action="close"]',
    }[kind];
    if (press) await page.click(`${press} >> nth=0`);
    else await page.keyboard.press('Escape');
  }
  return seen;
}
// To the final (it asks first), then the results dialog.
async function toFinal(page) {
  await page.click('#app [data-sc="final"]');
  await page.click('dialog.confirm-dlg[open] [data-yes]');
  return !!(await page
    .waitForSelector('#modal[open] [data-sc="results-close"]', { timeout: 8000 })
    .catch(() => null));
}

export const scenarios = [
  {
    name: 'soccerSeason: a short squad is warned, Kick off forfeits, and the forfeit’s recap opens and leads to the post-game flow',
    viewport: LAPTOP,
    run: async (page, h) => {
      await startFromTitle(page);
      h.check(await h.open('game'), 'Game day opens');
      await alter(page, s => {
        s.players.forEach((p, i) => {
          if (i >= 6) p.injury = 3;
        });
      });
      const warned = await page.evaluate(
        () => document.querySelector('#app .scp-eleven [role="status"]')?.textContent ?? '',
      );
      h.check(/forfeits/i.test(warned), `the page warns that kicking off forfeits (${warned})`);
      await kickOff(page);
      const recap = await page
        .waitForSelector('#modal[open]', { timeout: 4000 })
        .then(() => page.evaluate(() => document.querySelector('#modal').textContent.replace(/\s+/g, ' ')))
        .catch(() => '');
      h.check(
        /forfeit/i.test(recap) && /needs 7 to start/.test(recap),
        `the forfeit's recap opens, with soccer's seven (${recap.slice(0, 200)})`,
      );
      const settled = await saveNow(page);
      h.check(
        !settled.match && settled.forfeit,
        `the match is settled as a forfeit (${JSON.stringify(settled)})`,
      );
      const flow = await postGame(page);
      h.check(flow[0] === 'close', `closing the recap runs the post-game flow (${flow})`);
      h.check((await viewNow(page)) === 'home', `which ends on Home (${await viewNow(page)})`);
    },
  },
  {
    name: 'soccerSeason: Kick off asks before skipping prep and waits for the inbox; the results lead to the press room, and the next kick-off costs no fans',
    viewport: LAPTOP,
    run: async (page, h) => {
      await startFromTitle(page);
      h.check(await h.open('game'), 'Game day opens');
      await page.click('#app [data-sc="kickoff"]');
      const asked = await page
        .waitForSelector('dialog.confirm-dlg[open] #confirm-msg', { timeout: 1500 })
        .then(el => el.textContent())
        .catch(() => '');
      h.check(/prep/i.test(asked), `kicking off with prep days left asks first (${asked})`);
      await page.click('dialog.confirm-dlg[open] [data-no]');
      await page.waitForTimeout(SETTLE_MS);
      const stayed = await saveNow(page);
      h.check(!stayed.match, 'told no, it does not kick off');
      h.check((await viewNow(page)) === 'practice', `and Back to prep opens Prep (${await viewNow(page)})`);
      h.check(await h.open('game'), 'Game day opens again');
      h.check(await kickOff(page), 'kick off anyway: the match is on');
      h.check(await toFinal(page), 'the results dialog opens');
      const flow = await postGame(page);
      h.check(flow.includes('press'), `closing it opens the press room (${flow})`);
      const after = await saveNow(page);
      h.check(
        after.press?.done && after.press.week === after.week,
        `the press room is done for the week (${JSON.stringify(after.press)})`,
      );
      h.check((await viewNow(page)) === 'home', `the flow ends on Home (${await viewNow(page)})`);

      // the inbox waits: Kick off is off, and says why next to it (set on Game day: Home drops an event it cannot use)
      h.check(await h.open('game'), 'Game day opens');
      await alter(page, s => {
        s.pendingEvent = { id: 'test', params: {} };
      });
      const waits = await page.evaluate(() => {
        const b = document.querySelector('#app [data-sc="kickoff"]');
        return {
          off: !!b?.disabled,
          why: document.getElementById(b?.getAttribute('aria-describedby') ?? '')?.textContent ?? '',
        };
      });
      h.check(
        waits.off && /inbox/i.test(waits.why),
        `Kick off waits for the inbox (${JSON.stringify(waits)})`,
      );
      await alter(page, s => {
        s.pendingEvent = null;
      });
      const before = await saveNow(page);
      h.check(await kickOff(page), 'the next match is on');
      const next = await saveNow(page);
      h.check(
        next.fans === before.fans + before.fansNext && next.pressSkips === 0,
        `the next kick-off costs no fans: only the press answers' ${before.fansNext} are added (${before.fans} → ${next.fans}, ${next.pressSkips} press rooms skipped)`,
      );
    },
  },
  {
    name: 'soccerSeason: a final whistle drawn after the coach left Game day opens its result there, not over the Team page',
    viewport: LAPTOP,
    run: async (page, h) => {
      await startFromTitle(page);
      h.check(await h.open('game'), 'Game day opens');
      h.check(await kickOff(page), 'the match is on');
      await toLastEvent(page);
      await page.waitForTimeout(SETTLE_MS);
      await page.keyboard.press('n'); // the final whistle, drawn at 1x
      h.check(await h.open('hubTeam'), 'the Team page opens while it is drawn');
      await page.waitForTimeout(WHISTLE_MS);
      h.check(
        (await viewNow(page)) === 'hubTeam',
        `the coach is still on the Team page (${await viewNow(page)})`,
      );
      h.check(!(await modalOpen(page)), 'no results dialog opens over it');
      const waiting = await saveNow(page);
      h.check(
        waiting.match && waiting.results === 0,
        `the match waits, unsettled (${JSON.stringify(waiting)})`,
      );
      h.check(await h.open('game'), 'Game day opens again');
      h.check(
        !!(await page
          .waitForSelector('#modal[open] [data-sc="results-close"]', { timeout: 4000 })
          .catch(() => null)),
        'and its results dialog opens there',
      );
      const settled = await saveNow(page);
      h.check(!settled.match && settled.results === 1, `the match is settled (${JSON.stringify(settled)})`);
    },
  },
  {
    name: 'soccerSeason: after the season’s last match Game day is the ending card: the record, the story and a new season',
    viewport: LAPTOP,
    run: async (page, h) => {
      await startFromTitle(page);
      h.check(await h.open('game'), 'Game day opens');
      await alter(page, s => {
        s.week = s.schedule.length - 1; // the final
      });
      h.check(await kickOff(page), 'the final is on');
      h.check(await toFinal(page), 'the results dialog opens');
      const under = await page.evaluate(() => !!document.querySelector('#app [data-scg="live"]'));
      h.check(under, 'the match stays under its result while the dialog is open');
      await page.click('#modal [data-sc="results-close"]');
      await page.waitForTimeout(SETTLE_MS);
      const ending = () =>
        page.evaluate(() => {
          const card = document.querySelector('#app .card.ending');
          return {
            card: !!card,
            record: /\d+–\d+–\d+/.test(card?.textContent ?? ''),
            story: !!card?.querySelector('[data-action="journal"].primary'),
            again: !!card?.querySelector('[data-action="new-season"]'),
            focus: document.activeElement?.tagName ?? '',
          };
        });
      const end = await ending();
      h.check(
        (await viewNow(page)) === 'game' && end.card && end.story && end.again,
        `Game day is the ending card, with the story and a new season (${JSON.stringify(end)})`,
      );
      h.check(end.record, 'its record has the draws: wins–draws–losses');
      h.check(end.focus === 'H1', `focus is on the page's heading (${end.focus})`);
      h.check(await h.open('hubTeam'), 'the Team page opens');
      h.check(await h.open('game'), 'Game day opens again');
      h.check((await ending()).card, 'and is still the ending card');
    },
  },
  {
    name: 'soccerSeason: soccer’s match clock runs only while a match is on: none in a basketball session',
    viewport: LAPTOP,
    run: async (page, h) => {
      // every interval live.js starts and has not cleared, counted from before the app loads
      await page.addInitScript(() => {
        const open = new Set(),
          [start, stop] = [window.setInterval, window.clearInterval];
        window.__scClocks = () => open.size;
        window.setInterval = function (...args) {
          const id = start.apply(this, args);
          if (/soccer\/ui\/live\.js/.test(new Error().stack ?? '')) open.add(id);
          return id;
        };
        window.clearInterval = function (id) {
          open.delete(id);
          return stop.call(this, id);
        };
      });
      await page.reload();
      await page.waitForSelector('#app [data-action="new-season-form"]');
      const clocks = () => page.evaluate(() => window.__scClocks());
      h.check((await clocks()) === 0, `none on the title of a basketball session (${await clocks()})`);
      await startFromTitle(page);
      h.check(await h.open('game'), 'Game day opens');
      h.check((await clocks()) === 0, `none before the kick-off (${await clocks()})`);
      h.check(await kickOff(page), 'the match is on');
      h.check((await clocks()) === 1, `one while it is played (${await clocks()})`);
      h.check(await toFinal(page), 'the results dialog opens');
      h.check((await clocks()) === 1, `still one while its result is on screen (${await clocks()})`);
      await page.click('#modal [data-sc="results-close"]');
      await page.waitForTimeout(SETTLE_MS);
      h.check((await clocks()) === 0, `none once its result is closed (${await clocks()})`);
    },
  },
  {
    name: 'soccerSeason: the coaching pages are soccer’s: every panel has a picture, the Shop sells cleats, and Help and the keys name no basketball',
    viewport: LAPTOP,
    run: async (page, h) => {
      await startFromTitle(page);
      // a panel or a session without a picture of its own shows an empty plate
      const cards = () =>
        page.evaluate(() => {
          const all = [...document.querySelectorAll('#app .gp-panel, #app .pb-card')];
          return {
            n: all.length,
            blank: all
              .filter(c => !c.querySelector('.ka-art svg'))
              .map(c => c.textContent.replace(/\s+/g, ' ').trim().slice(0, 30)),
          };
        });
      for (const view of ['hub', 'hubTeam', 'hubSeason', 'hubShop', 'practice']) {
        h.check(await h.open(view), `${view} opens`);
        const { n, blank } = await cards();
        h.check(
          n > 1 && !blank.length,
          `every card of ${view} has a picture (${n}; without: ${blank.join(', ')})`,
        );
      }
      h.check(await h.open('gear'), 'Gear opens');
      const gear = await page.evaluate(() => document.querySelector('#app').textContent);
      h.check(/cleats/i.test(gear) && !/court shoes/i.test(gear), 'the Shop sells cleats, not court shoes');
      const dialogText = async (action, tab) => {
        await page.click(`#app [data-action="${action}"] >> visible=true`);
        await page.waitForSelector('#modal[open]');
        if (tab) await page.click(`#modal [role="tab"]:has-text("${tab}")`);
        await page.waitForTimeout(SETTLE_MS);
        const text = await page.evaluate(() => document.querySelector('#modal').innerText);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(SETTLE_MS);
        return text;
      };
      const BASKETBALL = /basketball|tip-?off|quarter|dribbl|free throw|three-point|shot clock|rebound/i;
      const help = await dialogText('rules');
      h.check(/match|goal/i.test(help) && !BASKETBALL.test(help), `Help is soccer's (${help.slice(0, 160)})`);
      const keys = await dialogText('settings', 'Controls');
      h.check(!BASKETBALL.test(keys), `Settings lists the keys a match answers (${keys.slice(0, 200)})`);
    },
  },
  {
    // Football's Game day keeps its controller for the rest of the page's session, watching every redraw of the page:
    // a soccer match played after a switch of sport must never be opened as football's (it threw on each redraw).
    name: 'soccerSeason: a football Game day drawn earlier in the session leaves a soccer match alone',
    viewport: LAPTOP,
    run: async (page, h) => {
      await pickSport(page, 'football');
      await newSeason(page);
      h.check(await h.open('game'), 'football’s Game day opens');
      h.check(!!(await page.$('#app [data-fbg]')), 'and is football’s page');
      await page.evaluate(async () => (await import('/src/ui/shell.js')).go('landing'));
      await page.waitForSelector('#sport-switch');
      await startFromTitle(page);
      h.check(await h.open('game'), 'soccer’s Game day opens');
      h.check(await kickOff(page), 'the match is on');
      for (let i = 0; i < 3; i++) await alter(page, () => {}); // the whole page drawn again, as each change does
      await page.waitForTimeout(SETTLE_MS);
      h.check(!!(await page.$('#app [data-scg="live"]')), 'soccer’s live match is still on the page');
      const football = await page.evaluate(
        async () => !!(await import('/src/sports/football/ui/game.js')).footballGame.live,
      );
      h.check(!football, 'and football’s page has opened no match of its own');
    },
  },
];
