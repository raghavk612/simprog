// Scenarios for a football season in the real app (src/sports/pages.js registers football's live game page,
// src/sports/football/ui/game.js): from the title, the sport switch picks Football and a new season starts; the hub's
// next step opens the preseason break; Game day kicks off (asking first about the prep days it skips), plays a few
// snaps, takes a defensive call and a fourth-down decision, goes to the final and opens the results dialog with its
// win-probability graph; closing it runs basketball's post-game flow (the press room, maybe the inbox) and lands on
// Home with the next week, where Game day can open the last result again. A reload in the middle of a game resumes at
// the same play, through the hub's next step. A whole season plays to its end and the Journal's report card (a strong
// roster, so its playoff game days are seen naming their round). Kick off waits for the inbox; a short roster is warned
// before Kick off, forfeits, and its recap leads to the post-game flow. A final whistle still being drawn when the
// coach leaves for the title opens its result on Game day, not over the title. Football's game clock (live.js tick)
// runs only while a match is on, so a basketball session carries none. The page is looked at on a phone.
// No save is seeded (the harness's saves are basketball's): each scenario starts on the title screen.

const LAPTOP = [1366, 768],
  PHONE = [390, 844];
const SHOTS = '.references/2026-12-23-multi-sport/screenshots';
const DECISION_STEPS = 400; // presses of Next decision before the wanted decision is given up on
const SETTLE_MS = 600; // a screen change or a dialog's opening
const WHISTLE_MS = 3000; // well past the final whistle's drawing at 1x (about 1.2 s)
const FLOW_STEPS = 16; // dialogs in one post-game flow (press questions, the summary, an inbox event and its answer)
const SEASON_GAMES = 20; // more than any level's schedule (10 + 4 at varsity)
const REGULAR_GAMES = 6; // the default level's (JV) games before its playoffs: a season plays them at least
const ROUND_NAMES = {
  round16: 'Round of 16',
  quarter: 'Quarterfinal',
  semi: 'Semifinal',
  final: 'Championship game',
};

// ---- reading the game ----

// The save as the store holds it (the dev server gives the page the game's own modules).
const saveNow = page =>
  page.evaluate(async () => {
    const { state } = await import('/src/ui/store.js');
    return state
      ? {
          sport: state.sport ?? null,
          week: state.week,
          finished: state.finished,
          match: !!state.match,
          events: state.match?.m.events.length ?? null,
          results: state.results.length,
          forfeit: !!state.results.at(-1)?.forfeit,
          report: !!state.lastGame?.report,
          press: state.press ? { week: state.press.week, done: state.press.done } : null,
          fans: state.fans,
        }
      : null;
  });
// The football page's controller, held on window for the checks below (they must be synchronous to be waited on).
const hook = page =>
  page.evaluate(async () => {
    window.__fbPage = (await import('/src/sports/football/ui/game.js')).footballGame;
  });
// The match on the football page: what has been played and told, and what is asked.
const liveNow = page =>
  page.evaluate(() => {
    const l = window.__fbPage.live;
    return l
      ? {
          events: l.m.events.length,
          said: l.said,
          asked: l.decision?.kind ?? null,
          over: l.m.over || l.closing,
          playing: !!l.view?.isPlaying(),
          last: document.querySelector('#fbg-last')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
        }
      : null;
  });
const atRest = page =>
  page.waitForFunction(() => {
    const l = window.__fbPage.live;
    return !l || !l.view || !l.view.isPlaying();
  });
const viewNow = page => page.evaluate(() => document.body.dataset.view);
const modalText = page =>
  page.evaluate(() => document.querySelector('#modal[open]')?.textContent.replace(/\s+/g, ' ').trim() ?? '');
const shot = (page, name) => page.screenshot({ path: `${SHOTS}/real-football-${name}.png` });

// ---- doing ----

// The title's sport switch, then Football's card: the title names the sport once the dialog has closed.
async function pickFootball(page) {
  await page.click('#sport-switch');
  await page.waitForSelector('#modal[open] .sp-card[data-sport="football"]');
  await page.click('#modal .sp-card[data-sport="football"]');
  await page.waitForFunction(
    () =>
      /football/i.test(document.querySelector('#app .tt-sport')?.textContent ?? '') &&
      !document.querySelector('#modal[open]'),
  );
}
// A new season from the start form, with "Walk me through the first game" left off (a coach who has coached before),
// then Hide tips on the assistant coach's first card, so no card stands over what the scenario presses.
async function newSeason(page) {
  await page.click('#app [data-action="new-season-form"]');
  await page.fill('#coach', 'Tester');
  const tips = await page.$('#start-form input[name="tips"][value="tips"]');
  await tips?.check({ force: true }); // a sport without the assistant coach's lessons does not ask
  await page.click('#start-form button[type="submit"]');
  await page.waitForFunction(() => document.body.dataset.view === 'hub');
  const hide = await page
    .waitForSelector('.coach-card [data-action="lesson-hide"]', { timeout: 4000 })
    .catch(() => null);
  await hide?.click();
  await page.waitForTimeout(SETTLE_MS);
}
async function startFromTitle(page) {
  await pickFootball(page);
  await newSeason(page);
  await hook(page);
}
// Kick off; when it asks first (prep days left, the press room, a break), kick off anyway. True when a match is on.
async function kickOff(page) {
  await page.click('#app [data-fb="kickoff"]');
  const ask = await page
    .waitForSelector('dialog.confirm-dlg[open] [data-yes]', { timeout: 1500 })
    .catch(() => null);
  await ask?.click();
  await page.waitForTimeout(SETTLE_MS);
  return !!(await saveNow(page)).match;
}
// Next decision until the one of `kind` is asked, the staff taking every other. False when the game ends first.
const STAFF_CALL = '#app [data-fb="choose"][data-id="staff"], #app [data-kind="defense"] .fbg-opt.primary';
async function reach(page, kind) {
  for (let i = 0; i < DECISION_STEPS; i++) {
    await atRest(page);
    const l = await liveNow(page);
    if (!l || l.over) return false;
    if (l.asked === kind) return true;
    if (l.asked) await page.click(STAFF_CALL);
    else await page.click('#app [data-fb="decision"]');
  }
  return false;
}
// The next snap: Next play, which is away while the game waits for a decision; then the staff takes the call first (a
// fourth down or a try is snapped at once on it; a defensive call stands, and Next play snaps).
async function nextSnap(page) {
  await atRest(page);
  const asked = (await liveNow(page))?.asked;
  if (asked) {
    await page.click(STAFF_CALL);
    if (asked !== 'defense') return;
  }
  await page.click('#app [data-fb="next"]');
}
// Changes the save as the season would have, then saves it and redraws the page. `change(state)` runs in the page (its
// source is sent there, so it reads nothing from the scenario) and may be async.
const alter = (page, change) =>
  page.evaluate(`(async () => {
    const { state, save } = await import('/src/ui/store.js');
    const { render } = await import('/src/ui/shell.js');
    await (${change})(state);
    save();
    render();
  })()`);
// The match in the save played on, unseen, to its last event: the next one is the final whistle.
const toLastPlay = page =>
  page.evaluate(async () => {
    const F = await import('/src/sports/football/engine.js');
    const { state, save } = await import('/src/ui/store.js');
    const m = state.match.m,
      endsNext = () => {
        const ahead = JSON.parse(JSON.stringify(m));
        F.step(ahead);
        return ahead.over;
      };
    while (!endsNext()) F.step(m);
    save();
  });
// A reload in the middle of a game: the title, Continue, then Game day, which takes the match up where it stands.
async function resume(page) {
  await page.reload();
  await page.waitForSelector('#app [data-action="continue"]');
  await page.click('#app [data-action="continue"]');
  await page.waitForFunction(() => document.body.dataset.view === 'hub');
  await hook(page);
}
// To the final (it asks first), then the results dialog.
async function toFinal(page) {
  await page.click('#app [data-fb="final"]');
  await page.click('dialog.confirm-dlg[open] [data-yes]');
  return !!(await page.waitForSelector('#modal[open] .fbr', { timeout: 8000 }).catch(() => null));
}
// The press room's first question, answered by its first plate: which question it is (its sport's own, in its sport's
// words, its placeholders filled), and whether the answer is kept. Null when no question opens.
async function answerOnePress(page, sport) {
  const open = await page
    .waitForSelector('#modal[open] [data-action="pick-press"]', { timeout: 3000 })
    .catch(() => null);
  if (!open) return null;
  const asked = await page.evaluate(async sport => {
    const { state } = await import('/src/ui/store.js');
    const { QUESTIONS } = await import(`/src/sports/${sport}/press.js`);
    const { pressWords } = await import('/src/press.js');
    const i = state.press.questions.findIndex(q => !q.answer),
      q = state.press.questions[i],
      plate = document.querySelector('#modal[open] [data-action="pick-press"]:not([disabled])');
    return {
      i,
      id: q.id,
      name: q.params?.name ?? null,
      ours: QUESTIONS.some(x => x.id === q.id),
      words: pressWords(state),
      text: document.querySelector('#modal[open] .inbox-text')?.textContent.trim() ?? '',
      answer: plate?.dataset.a ?? null,
    };
  }, sport);
  await page.click('#modal [data-action="pick-press"]:not([disabled]) >> nth=0');
  await page.waitForTimeout(SETTLE_MS);
  asked.kept = await page.evaluate(
    async i => (await import('/src/ui/store.js')).state.press.questions[i]?.answer ?? null,
    asked.i,
  );
  return asked;
}
// What answerOnePress saw, checked: a question of the sport's own bank, in its words, about its game.
function checkPress(h, asked, sport) {
  h.check(!!asked, 'the press room asks a question');
  if (!asked) return;
  h.check(
    asked.ours && asked.words === `${sport}.press`,
    `it is ${sport}’s question (${asked.id}, ${asked.words})`,
  );
  h.check(
    asked.text.length > 10 && !/\{\{|tired late|held them to/i.test(asked.text),
    `in ${sport}’s words, its placeholders filled (“${asked.text}”)`,
  );
  h.check(!asked.name || asked.text.includes(asked.name), `it names ${asked.name ?? 'nobody'}`);
  h.check(asked.kept === asked.answer, `the answer is kept (${asked.answer} → ${asked.kept})`);
}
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
      if (m.querySelector('[data-fb="results-close"]')) return 'results';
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
      results: '#modal [data-fb="results-close"]',
      close: '#modal [data-action="close"]',
    }[kind];
    if (press) await page.click(`${press} >> nth=0`);
    else await page.keyboard.press('Escape');
  }
  return seen;
}
// The playoff round the next game is in (its schedule row's), or null in the regular season.
const roundNow = page =>
  page.evaluate(async () => {
    const { state } = await import('/src/ui/store.js');
    return state.finished ? null : (state.schedule[state.week]?.round ?? null);
  });
const metaOf = (page, selector) =>
  page.evaluate(sel => document.querySelector(sel)?.textContent ?? '', selector);
// Every player at the top of every attribute, so the season reaches the playoffs and their game days are seen.
const strengthen = page =>
  page.evaluate(async () => {
    const { state, save } = await import('/src/ui/store.js');
    const best = attrs => Object.fromEntries(Object.keys(attrs).map(key => [key, 99]));
    state.players = state.players.map(p => (p.attrs ? { ...p, attrs: best(p.attrs) } : p));
    save();
  });
// One whole game from Game day at once: kick off, to the final, the results, the post-game flow. A playoff game's
// pregame and live headers name its round, not the schedule's generic "Postseason" (each round seen is added to
// `rounds`).
async function quickGame(page, h, rounds = []) {
  if (!(await h.open('game'))) return 'no game day';
  if (await page.$('#app [data-fbg="pregame"] [data-view="season"]')) return 'over';
  const round = await roundNow(page),
    named = round ? ROUND_NAMES[round] : null;
  if (named) {
    const meta = await metaOf(page, '#app .fbp-meta');
    rounds.push(round);
    h.check(meta.includes(named), `the ${round} game day names its round (${meta})`);
  }
  if (!(await kickOff(page))) {
    await postGame(page); // a forfeit: its recap, then the flow
    return 'forfeit';
  }
  if (named)
    h.check(
      (await metaOf(page, '#app [data-fbg="live"] .fbg-head p')).includes(named),
      `the ${round} live header names its round`,
    );
  if (!(await toFinal(page))) return 'no results';
  await postGame(page);
  return 'played';
}

export const scenarios = [
  {
    name: 'footballSeason: from the title’s sport switch to a football game played, decided, finished and its post-game, on to the next week',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('console', m => m.type() === 'error' && errors.push(m.text()));
      await startFromTitle(page);
      const fresh = await saveNow(page);
      h.check(
        fresh?.sport === 'football' && fresh.week === 0,
        `a new football season (${JSON.stringify(fresh)})`,
      );

      // the hub's next step: the preseason break; its way forward starts the season
      const way = await page.textContent('#app .gp-has-way');
      await page.click('#app .gp-has-way');
      await page.waitForTimeout(SETTLE_MS);
      h.check(
        (await viewNow(page)) === 'recruit',
        `the hub’s next step (${way.trim()}) opens the preseason break`,
      );
      await page.click('#app [data-action="break-done"]');
      await page.waitForTimeout(SETTLE_MS);

      // Game day before the kickoff: football's page, one purple button
      h.check(await h.open('game'), 'Game day opens');
      h.check(!!(await page.$('#app [data-fbg="pregame"]')), 'football’s own game day');
      h.check((await page.locator('#app .primary').count()) === 1, 'one purple button: Kick off');
      await page.click('#app [data-fb="kickoff"]');
      const ask = await page.waitForSelector('dialog.confirm-dlg[open]', { timeout: 3000 }).catch(() => null);
      h.check(
        /skips 3 unused prep slots/.test((await ask?.textContent()) ?? ''),
        'Kick off asks first: it would skip the week’s prep days',
      );
      await page.click('dialog.confirm-dlg[open] [data-yes]');
      await page.waitForSelector('#fbg-field .f2d-canvas');
      h.check((await saveNow(page)).match, 'the match is on');

      // a few snaps, each told
      for (let i = 0; i < 4; i++) await nextSnap(page);
      await atRest(page);
      const snaps = await liveNow(page);
      h.check(
        snaps.events >= 4 && snaps.said === snaps.events - 1,
        `four snaps, each told (${JSON.stringify(snaps)})`,
      );
      await shot(page, 'gameday-1366');

      // a defensive call: the standing one, the purple choice
      h.check(await reach(page, 'defense'), 'a defensive call is asked');
      await shot(page, 'decision-1366');
      await page.click('#app [data-kind="defense"] .fbg-opt.primary');
      h.check((await liveNow(page)).asked === null, 'the call is made');

      // a fourth down: go for it, played as called
      h.check(await reach(page, 'fourth'), 'a fourth down is asked');
      const before = (await liveNow(page)).events;
      await page.click('#app [data-fb="choose"][data-id="go"]');
      await atRest(page);
      const went = await page.evaluate(from => {
        const l = window.__fbPage.live;
        const e = l.m.events.slice(from).find(x => x.path); // the snap the call was played on
        return { kind: e?.kind ?? null, down: e?.down ?? null };
      }, before);
      h.check(
        (await liveNow(page)).events > before && went.down === 4 && !['punt', 'fg'].includes(went.kind),
        `going for it is played from scrimmage (${JSON.stringify(went)})`,
      );

      // a reload in the middle of the game: the title, Continue, the hub's next step, the same play
      const held = await liveNow(page);
      await page.reload();
      await page.waitForSelector('#app [data-action="continue"]');
      await page.click('#app [data-action="continue"]');
      await page.waitForFunction(() => document.body.dataset.view === 'hub');
      const step = (await page.textContent('#app .gp-has-way')).trim();
      h.check(/game day/i.test(step), `the hub’s next step goes back to the game (${step})`);
      await hook(page);
      await page.click('#app .gp-has-way');
      await page.waitForSelector('#fbg-field .f2d-canvas');
      const resumed = await liveNow(page);
      h.check(
        resumed.events === held.events && resumed.last === held.last && resumed.said === held.said,
        `it resumes at the same play (${held.events}: “${held.last}” → ${resumed.events}: “${resumed.last}”)`,
      );

      // to the final: the results dialog with its WP graph
      h.check(await toFinal(page), 'the final whistle opens the results dialog');
      const dialog = await page.evaluate(() => ({
        graph: !!document.querySelector('#modal[open] .fbr-graph path.fbr-line'),
        drives: document.querySelectorAll('#modal[open] .fbr-drives tbody tr').length,
      }));
      h.check(dialog.graph && dialog.drives > 4, `its WP graph and drives (${JSON.stringify(dialog)})`);
      const settled = await saveNow(page);
      h.check(
        !settled.match && settled.week === 1 && settled.results === 1 && settled.report,
        `the game is settled and its report kept (${JSON.stringify(settled)})`,
      );
      await shot(page, 'results-1366');

      // closing it: the press room, then maybe the inbox, then Home
      await page.click('#modal [data-fb="results-close"]');
      await page
        .waitForSelector('#modal[open] [data-action="pick-press"]', { timeout: 3000 })
        .catch(() => null);
      await shot(page, 'press-1366');
      checkPress(h, await answerOnePress(page, 'football'), 'football');
      const flow = await postGame(page);
      h.check(
        ['press', 'pressDone'].includes(flow[0]),
        `the press room goes on after the result (${flow.join(', ')})`,
      );
      const after = await saveNow(page);
      h.check(after.press?.week === 1 && after.press.done, 'its questions are answered');
      h.check(
        ['hub', 'home'].includes(await viewNow(page)),
        `and the flow lands on Home (${await viewNow(page)})`,
      );

      // the next week's game day: the last game, whose result opens again
      h.check(await h.open('game'), 'Game day again');
      const pregame = await page.textContent('#app [data-fbg="pregame"]');
      h.check(/Last game\s*Final:/.test(pregame), 'it shows the last game');
      await shot(page, 'pregame-1366');
      await page.click('#app [data-fb="results-open"]');
      h.check(
        !!(await page.waitForSelector('#modal[open] .fbr-graph', { timeout: 3000 }).catch(() => null)),
        'its result opens again',
      );
      await page.click('#modal [data-fb="results-close"]');
      await page.waitForTimeout(SETTLE_MS);
      h.check(!(await modalText(page)), 'and closes with no second post-game flow');
      h.check(errors.length === 0, `no errors in the console (${errors.join(' | ')})`);
    },
  },
  {
    name: 'footballSeason: a whole season to the final whistle each week, then the Journal’s report card',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await startFromTitle(page);
      await strengthen(page);
      const outcomes = [],
        rounds = [];
      for (let i = 0; i < SEASON_GAMES; i++) {
        const out = await quickGame(page, h, rounds);
        if (out === 'over') break;
        outcomes.push(out);
        if (!['played', 'forfeit'].includes(out)) break;
      }
      const end = await saveNow(page);
      h.log(`${outcomes.length} games: ${outcomes.join(' ')}; playoff rounds: ${rounds.join(' ')}`);
      h.check(rounds.length > 0, 'the season reached the playoffs, whose game days name their round');
      h.check(
        outcomes.length >= REGULAR_GAMES && outcomes.every(o => o === 'played' || o === 'forfeit'),
        `every week played (${outcomes.join(' ')})`,
      );
      h.check(end.finished && end.results === outcomes.length, `the season is over (${JSON.stringify(end)})`);
      const over = await page.textContent('#app [data-fbg="pregame"]');
      h.check(/The season is over\./.test(over), 'Game day says the season is over');
      await shot(page, 'over-1366');
      await page.click('#app [data-fbg="pregame"] .primary[data-view="season"]');
      await page.waitForFunction(() => document.body.dataset.view === 'season');
      h.check(
        !!(await page.waitForSelector('#app .report-grade', { timeout: 4000 }).catch(() => null)),
        'the Journal shows the report card',
      );
      await shot(page, 'report-1366');
      h.check(errors.length === 0, `no script errors (${errors.join(' | ')})`);
    },
  },
  {
    name: 'footballSeason: Kick off waits for the inbox; a short roster is warned, forfeits, and its recap leads Home',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await startFromTitle(page);
      h.check(await h.open('game'), 'Game day opens');

      // an inbox event waits: Kick off is off and says why beside it
      await alter(page, async state => {
        const V = await import('/src/events.js'),
          event = V.EVENTS.find(e => e.when(state)) ?? V.EVENTS[0];
        state.pendingEvent = { id: event.id, params: event.params(state, 3) };
      });
      const blocked = await page.evaluate(() => ({
        off: !!document.querySelector('#app [data-fb="kickoff"]')?.disabled,
        why: document.querySelector('#app #fbp-why')?.textContent.trim() ?? '',
      }));
      h.check(
        blocked.off && blocked.why === 'Answer the coach’s inbox first.',
        `Kick off is off while the inbox waits, and says why (${JSON.stringify(blocked)})`,
      );
      await alter(page, state => {
        state.pendingEvent = null;
      });

      // fewer than eleven may play: the warning over Kick off, which stays on
      await alter(page, state => {
        state.players = state.players.map((p, i) => (i < state.players.length - 9 ? { ...p, injury: 2 } : p));
      });
      const warned = await page.evaluate(() => ({
        text: document.querySelector('#app .fbp-notice[role="status"]')?.textContent.trim() ?? '',
        on: !document.querySelector('#app [data-fb="kickoff"]')?.disabled,
      }));
      h.check(
        warned.on && /^Only 9 players may play and a team needs 11/.test(warned.text),
        `a short roster's warning, Kick off still on (${JSON.stringify(warned)})`,
      );

      // kicking off forfeits: the recap opens, says the sport's minimum, and closing it opens the press room
      h.check(!(await kickOff(page)), 'no match is made');
      const recap = await page.evaluate(() => ({
        short:
          document.querySelector('#modal[open] .gw-short')?.textContent.replace(/\s+/g, ' ').trim() ?? '',
        close: !!document.querySelector('#modal[open] [data-action="close"]'),
      }));
      h.check(
        recap.close && /A team needs 11 to start/.test(recap.short),
        `the forfeit's recap opens (${JSON.stringify(recap)})`,
      );
      const after = await saveNow(page);
      h.check(
        !after.match && after.results === 1 && after.forfeit && after.week === 1,
        `the save records a forfeit (${JSON.stringify(after)})`,
      );
      // closing it runs the post-game flow, as basketball's forfeit does: no press room (press.js holds none after a
      // forfeit), maybe the inbox, then Home
      const flow = await postGame(page);
      h.check(
        flow[0] === 'close' && !flow.includes('press'),
        `the recap, then no press room (${flow.join(', ')})`,
      );
      h.check(
        ['hub', 'home'].includes(await viewNow(page)),
        `and the flow lands on Home (${await viewNow(page)})`,
      );

      // Game day after it: the forfeit as the last game, with no result to open again
      h.check(await h.open('game'), 'Game day again');
      const pregame = await page.textContent('#app [data-fbg="pregame"]');
      h.check(/Last game\s*Forfeit against/.test(pregame), 'it shows the forfeit as the last game');
      h.check(!(await page.$('#app [data-fb="results-open"]')), 'a forfeit has no result to open again');
      h.check(errors.length === 0, `no script errors (${errors.join(' | ')})`);
    },
  },
  {
    name: 'footballSeason: the coach leaves for the title while the final whistle is drawn: the result waits for Game day',
    viewport: LAPTOP,
    run: async (page, h) => {
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await startFromTitle(page);
      h.check(await h.open('game'), 'Game day opens');
      h.check(await kickOff(page), 'the match is on');
      await toLastPlay(page);
      await resume(page);
      h.check(await h.open('game'), 'Game day takes the game up again');
      await page.waitForSelector('#fbg-field .f2d-canvas');
      await atRest(page);
      const before = await liveNow(page);
      h.check(before && !before.over, `one play from the end (${JSON.stringify(before)})`);

      // the last snap (Next play, or the staff's call when one is asked) draws the final whistle; the coach leaves for
      // the title before it has been drawn
      await nextSnap(page);
      await page.evaluate(async () => (await import('/src/ui/shell.js')).go('landing'));
      const leaving = await liveNow(page);
      h.check(
        leaving?.playing,
        `the whistle was still being drawn as the coach left (${JSON.stringify(leaving)})`,
      );
      await page.waitForTimeout(WHISTLE_MS);
      h.check(!(await modalText(page)), `no result opens over the title (${await modalText(page)})`);
      h.check((await viewNow(page)) === 'landing', 'the coach stays on the title');
      const held = await saveNow(page);
      h.check(held.match && held.results === 0, `the game waits, unsettled (${JSON.stringify(held)})`);

      // back to Game day: the result opens there, then the post-game flow as after any game
      await page.click('#app [data-action="continue"]');
      await page.waitForFunction(() => document.body.dataset.view === 'hub');
      h.check(await h.open('game'), 'Game day again');
      h.check(
        !!(await page.waitForSelector('#modal[open] .fbr', { timeout: 4000 }).catch(() => null)),
        'the result opens on Game day',
      );
      const settled = await saveNow(page);
      h.check(
        !settled.match && settled.results === 1 && settled.report,
        `and the game is settled (${JSON.stringify(settled)})`,
      );
      await page.click('#modal [data-fb="results-close"]');
      const flow = await postGame(page);
      h.check(flow[0] === 'press', `the press room follows (${flow.join(', ')})`);
      h.check(errors.length === 0, `no script errors (${errors.join(' | ')})`);
    },
  },
  {
    name: 'footballSeason: football’s game clock runs only while a match is on: none in a basketball session',
    viewport: LAPTOP,
    run: async (page, h) => {
      // every interval live.js starts and has not cleared, counted from before the app loads
      await page.addInitScript(() => {
        const open = new Set(),
          [start, stop] = [window.setInterval, window.clearInterval];
        window.__fbClocks = () => open.size;
        window.setInterval = function (...args) {
          const id = start.apply(this, args);
          if (/football\/ui\/live\.js/.test(new Error().stack ?? '')) open.add(id);
          return id;
        };
        window.clearInterval = function (id) {
          open.delete(id);
          return stop.call(this, id);
        };
      });
      await page.reload();
      await page.waitForSelector('#app [data-action="new-season-form"]');
      const clocks = () => page.evaluate(() => window.__fbClocks());
      h.check((await clocks()) === 0, `none on the title of a basketball session (${await clocks()})`);
      await startFromTitle(page);
      h.check(await h.open('game'), 'Game day opens');
      h.check((await clocks()) === 0, `none before the kickoff (${await clocks()})`);
      h.check(await kickOff(page), 'the match is on');
      h.check((await clocks()) === 1, `one while it is played (${await clocks()})`);
      h.check(await toFinal(page), 'the results dialog opens');
      await page.click('#modal [data-fb="results-close"]');
      await postGame(page);
      h.check((await clocks()) === 0, `none once its result is closed (${await clocks()})`);
    },
  },
  {
    name: 'footballSeason: on a phone, game day, a decision and the results dialog fit and read',
    viewport: PHONE,
    run: async (page, h) => {
      await startFromTitle(page);
      h.check(await h.open('game'), 'Game day opens');
      await shot(page, 'pregame-390');
      h.check(await kickOff(page), 'the match is on');
      await page.click('#app [data-fb="next"]');
      await atRest(page);
      await shot(page, 'gameday-390');
      h.check(await reach(page, 'fourth'), 'a fourth down is asked');
      await shot(page, 'decision-390');
      await page.click('#app [data-fb="choose"][data-id="staff"]');
      h.check(await toFinal(page), 'the results dialog opens');
      const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
      h.check(wide, 'nothing runs off the side');
      await shot(page, 'results-390');
      await page.click('#modal [data-fb="results-close"]');
      h.check((await postGame(page))[0] === 'press', 'the press room follows on a phone too');
    },
  },
];
