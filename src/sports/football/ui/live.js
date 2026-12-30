// The live football game: the page's controller. It plays the match held in the save (`s.match.m`, the football
// engine's) one event at a time through the 2D field view, stops for the coach's decisions, and keeps the score bug,
// the play-by-play, "Why that play?" and the box score in step with what the field has drawn. Everything it shows is
// read from the one event record.
//
//   const game = createFootballGame(host);
//   game.page()      the page's HTML for the open save: before the kickoff, or live (the registry's pages.game)
//   game.dispose()   takes its listeners and its field view off the page (tests, the dev preview)
//
// `host` is everything it needs from the app (game.js wires the real one; football-preview.html a stub):
//   state()                      the save
//   save(), render()             write the save; redraw the page (the shell's render: it calls page() again)
//   root()                       the element pages are drawn into (#app)
//   match                        the season layer's { start(s), finish(s) } (docs/multisport/season-api.md)
//   t, up, number(value, digits) the translator, the language's capitals, a number in the language's form
//   plural(n)                    optional: the language's plural form of a count (Intl.PluralRules), for the counts
//                                the page says ("Simmed 1 play.", "Simmed 8 plays."); English's without it
//   dialog                       { el, show(html), close() }: the page's one dialog
//   confirm(question, { yes })   a yes/no question; resolves true for yes
//   announce(text), notify(text) a screen reader's polite region; a visible notice (a game that could not start)
//   settings()                   { reducedMotion, timingAssist, playbackSpeed }
//   keys()                       the coach's shortcut bindings (src/keys.js: { action: KeyboardEvent.code }); the page
//                                reads screens.js KEY_ACTIONS of them
//   game(s)                      the next game for the page before kickoff (views/pregame.js), or null
//   plan(s), setPlan(s, g, key)  the standing game plan in the save
//   blocked(s)                   optional: why the game cannot start yet, or ''
//   notice(s)                    optional: a warning before kickoff that leaves Kick off on (a short roster forfeits)
//   last(s)                      optional: the last game as { label, text, results }: results when s.lastGame.report
//                                was kept, so its dialog can be opened again
//   over(s)                      optional: { title, record, next } once the season is over
//   confirmKickoff(s)            optional: resolves false to stay before kickoff (it asked first, and was told no)
//   forfeited(s)                 optional: called when Kick off settled the game as a forfeit (no match was made)
//   resultClosed(s)              optional: called once the results dialog has been closed and the page redrawn, with
//                                the save whose game it settled
//
// shell.js render() rebuilds the page, so the field view is made once per match and kept here: after every redraw
// it is put back into the page's slot (a MutationObserver on root() sees the redraw; docs/multisport/field2d.md).
// Between redraws the page's parts are repainted one by one by their ids, so a play at 4x never rebuilds the page.
import * as F from '../engine.js';
import { other } from '../rules.js';
import { createFieldView } from '../../../ui/field2d/view.js';
import { football } from '../../../ui/field2d/football.js';
import {
  decisionAt,
  fourthOptions,
  tryOptions,
  defenseOptions,
  applyChoice,
  clearStaleCall,
  STAFF,
} from './decisions.js';
import { highlightReason } from './highlights.js';
import { bugModel, feedLines, whyModel, snapOf } from './model.js';
import { boxScore } from './summary.js';
import { toFieldEvent, toFieldEvents, situationOf, rosterOf } from './fieldEvent.js';
import { bugHtml } from './views/bug.js';
import { callsHtml, decisionHtml } from './views/calls.js';
import { panelsHtml, feedHtml, whyHtml, boxHtml, TABS, playLine } from './views/panels.js';
import { liveHtml, transportHtml, lastHtml, SPEEDS } from './views/live.js';
import { keyAction } from './shortcuts.js';
import { pregameHtml } from './views/pregame.js';
import { resultsHtml, resultsReport } from './views/results.js';
import { ui, counted } from './views/words.js';

const TICK_MS = 100;
const BETWEEN_MS = 350; // the pause between two watched plays at 1x, on top of the view's own time to read a result
const ASSIST_MS = 2500; // with timing assist on, as the basketball game waits
const FEED_LINES = 60;
const KANGS_TOKENS = { color: '--sec-week', ink: '--sec-week-ink' };
const OPP_TOKENS = { color: '--sec-season', ink: '--sec-season-ink' };
const WEIGH = { fourth: fourthOptions, try: tryOptions, defense: defenseOptions };
const NOTHING = () => {};
const FOCUS_ATTRS = ['id', 'group', 'key', 'speed', 'tab', 'n'];
const TYPING = ['INPUT', 'SELECT', 'TEXTAREA'];
/* A timeout can stop the clock: it runs, and outside overtime it has not run out (the whistle is the next event). */
const clockRuns = m => !!m.clock.running && (!!m.ot || m.clock.sec > 0);

/** A football game-day page on `host`. */
export function createFootballGame(host) {
  let live = null; // the match being played: see open()
  let timer = 0; // the watched game's clock (tick), running only while a match is on the page
  const doc = typeof document === 'undefined' ? null : document;
  const $ = selector => host.root().querySelector(selector);
  const onScreen = () => !!live && !!$('[data-fbg="live"]');
  // any dialog over the page (the result, a question, Settings): the game waits and the page's keys are its own
  const dialogOpen = () => !!doc.querySelector('dialog[open]');

  /* ---- the match on the page ---- */

  // The keys of the decisions already answered in this match, kept in the save (s.match.answered: the season layer
  // leaves it alone) so that opening the save again does not ask one a second time.
  const answeredIn = match =>
    Array.isArray(match.answered) ? match.answered.filter(key => typeof key === 'string') : [];
  function open(match) {
    const m = match.m,
      side = match.kangs,
      game = host.game(host.state());
    return {
      match,
      m,
      side,
      view: null,
      roster: rosterOf(m),
      meta: game ? [game.when, game.venue, game.type].filter(Boolean).join(' · ') : '',
      records: game ? { [side]: game.kangs.record, [other(side)]: game.opp.record } : {},
      answered: new Set(answeredIn(match)),
      weighed: new Map(),
      decision: null,
      undo: NOTHING,
      watching: false,
      keyMoments: false,
      speed: SPEEDS[0],
      gap: 0,
      said: m.events.length - 1, // the last event the page has told of
      tab: TABS[0],
      whyN: null, // the play "Why" is open on; null follows the latest one that has a chance
      closing: false, // the game is over and settled; its result is on screen
    };
  }
  function close() {
    live?.view?.destroy();
    live = null;
    clearInterval(timer);
    timer = 0;
  }
  // The match the page is on: the save's, or the one just finished for as long as its result is on screen. A save of
  // another sport (a soccer match in progress, after a switch of sport in the same session) has none for this page.
  function current() {
    const match = host.state()?.match;
    if (live && ((live.closing && host.dialog.el.open) || live.m === match?.m)) return live;
    close();
    if (match?.m?.sport === F.SPORT) {
      live = open(match);
      if (doc) timer = setInterval(tick, TICK_MS);
    }
    return live;
  }
  const context = () => ({
    t: host.t,
    up: host.up,
    n: host.number,
    plural: host.plural,
    side: live.side,
    teams: { home: live.m.teams.home, away: live.m.teams.away },
  });
  const drawing = () => !!live.view?.isPlaying();
  const shownEvents = () => live.m.events.slice(0, live.said + 1);
  // (a signature move made in it is told first: flair.js)
  const describe = event =>
    `${event.flair ? `${host.t(event.flair.key, event.flair.params)} ` : ''}${playLine(host, event.text)}`;

  /* ---- markup of each part, from the match as the field has drawn it ---- */

  const bugPart = () =>
    bugHtml(
      context(),
      bugModel({ m: live.m, side: live.side, shown: drawing() ? live.view.presentation() : null }),
      live.records,
    );
  function lastPart() {
    const event = shownEvents().findLast(e => e.kind !== 'period' || e.period !== 'quarter');
    return lastHtml(context(), event ? { text: describe(event), why: !!event.chance, n: event.n } : null);
  }
  function callsPart() {
    const c = context(),
      { m, side, decision } = live;
    if (decision)
      return decisionHtml(c, {
        decision,
        weighed: weigh(decision),
        situation: situationOf(m),
      });
    // while a play is drawn the calls stay with its snap, as the bug does: the engine is already a play ahead
    const shown = drawing() ? live.view.presentation()?.event : null,
      sit = live.closing ? null : shown?.path ? snapOf(shown) : situationOf(m);
    return callsHtml(c, {
      tactics: m.tactics[side],
      phase: sit?.phase !== 'scrimmage' ? 'none' : sit.side === side ? 'offense' : 'defense',
    });
  }
  const transportPart = () =>
    transportHtml(context(), {
      watching: live.watching && !live.view?.paused,
      paused: !!live.view?.paused,
      keyMoments: live.keyMoments,
      speed: live.speed,
      busy: drawing(),
      decision: !!live.decision,
      over: live.m.over || live.closing,
      timeouts: live.m.timeouts[live.side],
      clockRunning: clockRuns(live.m),
      keys: host.keys(),
    });
  function whyEvent() {
    const events = shownEvents();
    return live.whyN === null ? events.findLast(e => e.chance) : events.find(e => e.n === live.whyN);
  }
  function panelBody() {
    const c = context();
    if (live.tab === 'why') {
      const event = whyEvent();
      return whyHtml(c, whyModel(event), event ? describe(event) : '');
    }
    if (live.tab === 'box') return boxHtml(c, boxScore(live.m.stats));
    return feedHtml(c, feedLines(shownEvents(), FEED_LINES));
  }
  const panelsPart = () => panelsHtml(context(), { tab: live.tab, body: panelBody() });

  // A decision's options are worked out once (the sampled snaps are seeded, so asking again gives the same).
  function weigh(decision) {
    if (!live.weighed.has(decision.key))
      live.weighed.set(decision.key, WEIGH[decision.kind](live.m, live.side));
    return live.weighed.get(decision.key);
  }

  /* ---- painting ---- */

  const focusKey = el =>
    el?.dataset?.fb
      ? `[data-fb="${el.dataset.fb}"]${FOCUS_ATTRS.filter(a => el.dataset[a] !== undefined)
          .map(a => `[data-${a}="${el.dataset[a]}"]`)
          .join('')}`
      : null;
  // Replaces one part of the page by its id, keeping the focus on the same control when it is still there.
  function repaint(id, markup) {
    const el = $(`#${id}`);
    if (!el) return;
    const held = el.contains(doc.activeElement) ? focusKey(doc.activeElement) : null;
    el.outerHTML = markup;
    if (held) $(held)?.focus({ preventScroll: true });
  }
  const paintBug = () => repaint('fbg-bug', bugPart());
  const paintLast = () => repaint('fbg-last', lastPart());
  // The open panel's body is replaced inside it, and only when it changed: the panel keeps its scroll and the focus on
  // it, so the box score or older plays can be read while the game plays on. Its tabs are repainted by openTab.
  const paintedBody = new WeakMap();
  function paintPanels() {
    const panel = $('#fbg-panel');
    if (!panel) return;
    const body = panelBody();
    if (paintedBody.get(panel) === body) return;
    const active = doc.activeElement,
      held = active !== panel && panel.contains(active) ? focusKey(active) : null,
      top = panel.scrollTop;
    panel.innerHTML = body;
    paintedBody.set(panel, body);
    panel.scrollTop = top;
    if (held) $(held)?.focus({ preventScroll: true });
  }
  // The rail starts with what the coach does next: the decision while one is asked, else the transport.
  function orderRail() {
    const first = $(live.decision ? '#fbg-calls' : '#fbg-transport');
    if (first && first.previousElementSibling) first.parentElement.prepend(first);
  }
  function paintSide() {
    orderRail();
    repaint('fbg-calls', callsPart());
    repaint('fbg-transport', transportPart());
  }
  function paintAll() {
    paintBug();
    paintLast();
    paintSide();
    paintPanels();
  }

  /* ---- the field view ---- */

  function makeView(slot) {
    const { m, side } = live,
      dress = s => ({ ...m.teams[s], ...(s === side ? KANGS_TOKENS : OPP_TOKENS) }),
      view = createFieldView(slot, football, {
        teams: { home: dress('home'), away: dress('away') },
        t: host.t,
        up: host.up,
        describe,
        playerOf: id => live?.roster.get(id) ?? null,
        announce: false, // the page announces each play itself (say)
      });
    view.onPresentation = onPresentation;
    view.reset(toFieldEvents(m.events));
    view.situation = situationOf(m);
    return view;
  }
  function tuneView() {
    const a = host.settings();
    live.view.motion = !a.reducedMotion;
    live.view.speed = live.speed * (a.playbackSpeed || 1);
  }
  // After any redraw of the page: the field goes back into its slot, in the words of the language now on.
  function mount() {
    if (!current()) return;
    const slot = $('#fbg-field');
    if (!slot) {
      live.watching = false; // the coach left the page: nothing plays on unseen
      return;
    }
    if (!live.view) live.view = makeView(slot);
    else if (live.view.el.parentElement !== slot) slot.append(live.view.el);
    tuneView();
    live.view.relabel();
    if (live.m.over && !live.closing && !drawing()) finish();
    else if (!drawing() && !live.closing && !live.decision && askNow()) paintSide();
  }

  /* ---- telling what happened ---- */

  const scoreLine = score =>
    ui(context(), 'say.score', {
      home: live.m.teams.home.name,
      hs: score.home,
      away: live.m.teams.away.name,
      as: score.away,
    });
  function onPresentation(p) {
    if (!live || !p) return;
    paintBug();
    if (p.resolved && p.event.n > live.said) {
      live.said = p.event.n;
      const raw = live.m.events[p.event.n];
      host.announce(raw.scored ? `${describe(raw)} ${scoreLine(raw.score)}` : describe(raw));
      paintLast();
      paintPanels();
    }
    if (p.done) rest();
  }
  // The field is at rest on the match as it stands: the real next snap, then the result or the coach's decision. The
  // result opens on the game's page only: a whistle drawn after the coach left it waits for the page (mount).
  function rest() {
    const { m, view } = live;
    view.situation = situationOf(m);
    live.gap = 0;
    if (m.over) {
      if (onScreen()) finish();
      return;
    }
    askNow();
    paintBug();
    paintSide();
  }
  // Asks the decision that is due, if it has not been answered: true when one is now on the page.
  function askNow() {
    const { m, side } = live,
      d = decisionAt(m, side),
      due = d && !live.answered.has(d.key) && !(d.kind === 'fourth' && F.decidedFourth(m, side));
    live.decision = due ? d : null;
    if (!due) return false;
    const c = context();
    // once the caller has painted it: the focus goes to the question (which scrolls the decision into view on a phone),
    // not to a choice, so Space (watch or pause until now) cannot make the call; a screen reader hears the question
    queueMicrotask(() => {
      if (!live?.decision) return;
      $('#fbg-dq')?.focus();
      host.announce(`${ui(c, 'decision.eyebrow')}: ${$('#fbg-dq')?.textContent ?? ''}`);
    });
    return true;
  }

  /* ---- playing ---- */

  // One event of the engine, with what the coach's last choice set for it put back afterwards.
  function stepOnce() {
    const { m, side } = live,
      event = F.step(m);
    live.undo();
    live.undo = NOTHING;
    clearStaleCall(m, side);
    return event;
  }
  // The whistle that ends the half, regulation or the game takes the last play's next snap and the spot placed for it
  // off the engine's event (engine.js noSnapAfter): the field's copy of that play is read again before it is drawn.
  const endsPlay = event => event.kind === 'period' && event.period !== 'quarter';
  function draw(event) {
    tuneView();
    live.view.paused = false;
    if (endsPlay(event)) live.view.reset(toFieldEvents(live.m.events.slice(0, -1)));
    live.view.play(toFieldEvent(event));
    paintSide();
  }
  const mayPlay = () => !!live && !live.closing && !live.m.over && !live.decision;
  // Cuts the play being drawn to its end, as "Next play" pressed mid-play does: the page tells it at once.
  function cutShort() {
    live.view.paused = false;
    if (!drawing()) return;
    live.view.clear();
    live.view.situation = situationOf(live.m);
    live.said = live.m.events.length - 1;
    paintLast();
    paintPanels();
  }
  function playNext() {
    if (!mayPlay()) return false;
    cutShort();
    if (askNow()) {
      paintAll();
      return false;
    }
    const event = stepOnce();
    host.save();
    draw(event);
    return true;
  }
  // The match as it stands after plays the field did not draw (a sim, key moments' quiet stretch).
  function land(simmed, tell = true) {
    const { m, view } = live;
    view.reset(toFieldEvents(m.events));
    live.said = m.events.length - 1;
    host.save();
    if (tell && simmed) {
      host.announce(`${counted(context(), 'say.simmed', simmed)} ${scoreLine(m.score)}`);
    }
    paintPanels();
    paintLast();
    rest();
  }
  // Steps without drawing until `stop(event, before)` says to, a decision is due or the game ends. Returns the
  // event it stopped on (to be drawn) or null, and how many it passed.
  function simUntil(stop, { ask = true } = {}) {
    const { m, side } = live;
    let before = m.events.at(-1) ?? null,
      passed = 0;
    while (!m.over) {
      const d = ask ? decisionAt(m, side) : null;
      if (d && !live.answered.has(d.key) && !(d.kind === 'fourth' && F.decidedFourth(m, side))) break;
      const event = stepOnce();
      if (stop(event, before)) return { event, passed };
      before = event;
      passed++;
    }
    return { event: null, passed };
  }
  // Key moments: the quiet plays are passed over at once and the next one worth seeing is drawn.
  function playKeyMoment() {
    if (!mayPlay()) return;
    cutShort();
    const { event, passed } = simUntil((e, before) => !!highlightReason(e, before));
    if (!event) return land(passed, false);
    live.view.reset(toFieldEvents(live.m.events.slice(0, -1)));
    live.said = event.n - 1;
    host.save();
    paintPanels();
    paintLast(); // the last play's line catches up with the quiet stretch, as the play-by-play does
    draw(event);
  }
  function nextDecision() {
    if (!mayPlay()) return;
    cutShort();
    live.watching = false;
    land(simUntil(() => false).passed);
  }
  async function toFinal() {
    if (!live || live.closing || live.m.over) return;
    const c = context(),
      asked = live;
    setWatching(false);
    if (!(await host.confirm(ui(c, 'finalAsk'), { yes: ui(c, 'finalYes') }))) return;
    if (live !== asked || live.closing) return;
    cutShort();
    live.decision = null;
    land(simUntil(() => false, { ask: false }).passed);
  }
  function setWatching(on) {
    live.watching = on;
    live.gap = 0;
    if (live.view) live.view.paused = !on && drawing();
    paintSide();
  }
  function toggleWatch() {
    if (!live || live.closing || live.m.over || live.decision) return;
    const on = !(live.watching && !live.view.paused);
    setWatching(on);
    if (on && !drawing()) live.keyMoments ? playKeyMoment() : playNext();
  }
  function tick() {
    if (!live?.watching || live.closing || !live.view || live.view.paused) return;
    if (!onScreen() || dialogOpen() || drawing() || live.decision) return;
    live.gap += TICK_MS;
    const a = host.settings(),
      wait = a.timingAssist ? ASSIST_MS : BETWEEN_MS / live.speed;
    if (live.gap < wait) return;
    live.gap = 0;
    live.keyMoments ? playKeyMoment() : playNext();
  }

  /* ---- the coach's hands ---- */

  function choose(id) {
    const { m, side, decision } = live;
    if (!decision) return;
    const c = context(),
      weighed = weigh(decision),
      option = weighed.options.find(o => o.id === id);
    if (id !== STAFF && (!option || option.available === false)) return;
    live.undo = applyChoice(m, side, decision, id);
    live.answered.add(decision.key);
    live.match.answered = [...live.answered];
    live.decision = null;
    const name =
      id === STAFF
        ? ui(c, 'opt.staff')
        : decision.kind === 'defense'
          ? host.t(`football.tactic.defense.${id}.name`)
          : ui(c, `opt.${id}`);
    host.announce(ui(c, 'say.chose', { choice: name }));
    host.save();
    paintSide();
    $('[data-fb="watch"]')?.focus({ preventScroll: true });
    // a fourth down and a try are snapped at once, so the call is seen played; a defensive call stands for the drive
    if (decision.kind !== 'defense') playNext();
  }
  function setTactic(group, key) {
    const { m, side } = live;
    if (group === 'call' && !key) m.tactics[side].call = null;
    else F.setTactic(m, side, `${group}.${key}`);
    host.save();
    repaint('fbg-calls', callsPart());
  }
  // A timeout called while a play is drawn (or held by Pause) cuts it to its end first, as Next play does: the engine is
  // already past that play, so the clock it stops is the real one.
  function timeout() {
    const { m, side } = live;
    if (!mayPlay() || !clockRuns(m) || !(m.timeouts[side] > 0)) return;
    cutShort();
    F.callTimeout(m, side);
    host.save();
    draw(m.events.at(-1));
  }
  function setSpeed(speed) {
    if (!SPEEDS.includes(speed)) return;
    live.speed = speed;
    tuneView();
    repaint('fbg-transport', transportPart());
  }
  function openTab(tab, n = null) {
    if (!TABS.includes(tab)) return;
    live.tab = tab;
    live.whyN = n;
    repaint('fbg-panels', panelsPart());
  }

  /* ---- before and after ---- */

  let kicking = false; // Kick off is asking first: a second press waits for that answer
  async function kickOff() {
    if (kicking) return;
    const s = host.state();
    kicking = true;
    const go = await Promise.resolve(host.confirmKickoff?.(s) ?? true).finally(() => (kicking = false));
    if (!go || host.state() !== s || s.match) return;
    try {
      host.match.start(s);
    } catch (error) {
      host.notify(error.message);
      return;
    }
    host.save();
    host.render();
    if (!current()) {
      host.forfeited?.(s); // the season layer settled it without a game (a forfeit)
      return;
    }
    host.announce(describeStart());
    queueMicrotask(() => $('[data-fb="watch"]')?.focus({ preventScroll: true }));
  }
  const describeStart = () =>
    ui(context(), 'live.title', { home: live.m.teams.home.name, away: live.m.teams.away.name });
  function setPlan(group, key) {
    const s = host.state();
    host.setPlan(s, group, key);
    host.save();
    host.render();
    $(`[data-fb="plan"][data-group="${group}"][data-key="${key}"]`)?.focus({ preventScroll: true });
  }
  // The final whistle: the report is read from the match, the season layer settles the game, the result opens.
  function finish() {
    if (live.closing) return;
    live.closing = true;
    live.watching = false;
    live.decision = null;
    const report = resultsReport(live.m, live.side),
      s = host.state();
    // a game that fails to settle leaves the season half-changed: the save from before the whistle is kept
    try {
      if (s.match) host.match.finish(s);
      host.save();
    } catch (error) {
      host.notify(error.message);
    }
    paintAll();
    host.dialog.el.addEventListener('close', () => leave(s), { once: true });
    showResults(report);
    host.announce(scoreLine(report.score));
  }
  // The last game's results dialog again, from the report kept with it (before the next kickoff).
  function reopen() {
    const report = host.state()?.lastGame?.report;
    if (!report || live) return;
    showResults(report);
  }
  // The results open at their top, the final score, whatever the page's one dialog was last scrolled to.
  function showResults(report) {
    host.dialog.show(resultsHtml({ t: host.t, up: host.up, n: host.number, plural: host.plural }, report));
    host.dialog.el.scrollTop = 0;
  }
  // The results dialog closed: `s` is the save whose game it settled.
  function leave(s) {
    close();
    host.render();
    $('[data-fbg] h1')?.focus({ preventScroll: true });
    host.resultClosed?.(s);
  }

  /* ---- the page ---- */

  function page() {
    const s = host.state();
    if (!current()) {
      const c = { t: host.t, up: host.up, n: host.number };
      return pregameHtml(c, {
        game: host.game(s),
        plan: host.plan(s),
        blocked: host.blocked?.(s) ?? '',
        notice: host.notice?.(s) ?? '',
        last: host.last?.(s) ?? null,
        over: host.over?.(s) ?? null,
      });
    }
    const c = context(),
      { m } = live;
    return liveHtml(c, {
      title: ui(c, 'live.title', { home: m.teams.home.name, away: m.teams.away.name }),
      meta: live.meta,
      bug: bugPart(),
      last: lastPart(),
      calls: callsPart(),
      transport: transportPart(),
      panels: panelsPart(),
      deciding: !!live.decision,
      keys: host.keys(),
    });
  }

  /* ---- the page's events ---- */

  const ACTIONS = {
    kickoff: kickOff,
    plan: b => setPlan(b.dataset.group, b.dataset.key),
    watch: toggleWatch,
    next: () => {
      if (live) live.watching = false;
      playNext();
    },
    decision: nextDecision,
    key: () => {
      live.keyMoments = !live.keyMoments;
      repaint('fbg-transport', transportPart());
    },
    final: toFinal,
    speed: b => setSpeed(+b.dataset.speed),
    timeout,
    tactic: b => setTactic(b.dataset.group, b.dataset.key),
    choose: b => choose(b.dataset.id),
    tab: b => openTab(b.dataset.tab),
    why: b => openTab('why', +b.dataset.n),
    'results-close': () => host.dialog.close(),
    'results-open': reopen,
  };
  const LIVE_ONLY = k => !['kickoff', 'plan', 'results-close', 'results-open'].includes(k);
  function onClick(e) {
    const b = e.target.closest?.('[data-fb]');
    if (!b || b.disabled) return;
    if (!host.root().contains(b) && !host.dialog.el.contains(b)) return;
    const name = b.dataset.fb;
    if (!ACTIONS[name] || (LIVE_ONLY(name) && !live)) return;
    ACTIONS[name](b);
  }
  // Space and the coach's own keys play and pause, N and the right arrow play the next snap, D goes to the next
  // decision, K turns key moments on, F sims to the final, and the number keys make the call a decision asks for.
  function onKey(e) {
    if (!onScreen() || dialogOpen()) return;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const target = e.target;
    if (TYPING.includes(target?.tagName) || target?.isContentEditable) return;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1],
      // the coach's bindings before the page's fixed letters (shortcuts.js): a letter bound elsewhere is the binding's
      action = keyAction(host.keys(), e.code, {
        onControl: !!target?.closest?.('button, a, summary, [tabindex="0"]'),
        deciding: !!live.decision,
      }),
      run = {
        watch: toggleWatch,
        next: ACTIONS.next,
        timeout,
        speed: () => setSpeed(SPEEDS[(SPEEDS.indexOf(live.speed) + 1) % SPEEDS.length]),
        decision: nextDecision,
        key: ACTIONS.key,
        final: toFinal,
        call: () => $$('.fbg-opt')[+digit - 1]?.click(),
      }[action];
    if (!run) return;
    e.preventDefault();
    run();
  }
  const $$ = selector => [...host.root().querySelectorAll(selector)];

  let watcher = null;
  if (doc) {
    doc.addEventListener('click', onClick);
    doc.addEventListener('keydown', onKey);
    watcher = new MutationObserver(mount);
    watcher.observe(host.root(), { childList: true });
  }
  return {
    page,
    mount,
    /** The match on the page and its field view, for the dev preview and the browser checks. */
    get live() {
      return live;
    },
    dispose() {
      if (doc) {
        doc.removeEventListener('click', onClick);
        doc.removeEventListener('keydown', onKey);
      }
      watcher?.disconnect();
      close();
    },
  };
}
