// The live soccer match: the page's controller. It plays the match held in the save (`s.match.m`, the soccer
// engine's) one event at a time through the 2D field view, and keeps the score bug, the momentum chart, the
// play-by-play, "Why that shot?", the stats and the bench in step with what the pitch has drawn. The coach changes
// tactics, shouts sideline tweaks and makes substitutions while it plays; soccer never stops to ask. Everything it
// shows is read from the one event record.
//
//   const game = createSoccerGame(host);
//   game.page()      the page's HTML for the open save: before the kick-off, or live (the registry's pages.game)
//   game.dispose()   takes its listeners and its field view off the page (tests, the dev preview)
//
// `host` is everything it needs from the app (game.js wires the real one; soccer-preview.html the dev page's), the
// same shape football's page takes (src/sports/football/ui/live.js):
//   state(), save(), render(), root()      the save; write it; redraw the page; the element pages are drawn into
//   match                        the season layer's { start(s), finish(s) } (docs/multisport/season-api.md)
//   t, up, number(value, digits) the translator, the language's capitals, a number in the language's form
//   plural(n)                    optional: the language's plural form of a count (Intl.PluralRules), for the counts
//                                the labels say ("1 minute", "8 minutes"); English's without it
//   dialog                       { el, show(html), close() }: the page's one dialog
//   confirm(question, { yes })   a yes/no question; resolves true for yes
//   announce(text), notify(text) a screen reader's polite region; a visible notice (a match that could not start)
//   settings()                   { reducedMotion, timingAssist, playbackSpeed }
//   keys()                       { playPause, nextPlay, speed }: the coach's shortcut keys (KeyboardEvent.code)
//   game(s), plan(s), setPlan(s, group, key), eleven(s)   what the page shows before kick-off (adapters.js)
//   blocked(s)                   optional: why the match cannot start yet, or ''
//   confirmKickoff(s)            optional: resolves false to stay before kick-off (it asked first, and was told no)
//   forfeited(s)                 optional: called when Kick off settled the match as a forfeit (no match was made)
//   resultClosed(s)              optional: called once the results dialog has been closed and the page redrawn, with
//                                the save whose match it settled
//
// shell.js render() rebuilds the page, so the field view is made once per match and kept here: after every redraw
// it is put back into the page's slot (a MutationObserver on root() sees the redraw; docs/multisport/field2d.md).
// Between redraws the page's parts are repainted one by one by their ids, so an event at 4x never rebuilds the page.
// The page's buttons carry data-sc (football's carry data-fb: the two pages never hear each other's clicks).
import * as SC from '../engine.js';
import { other } from '../rules.js';
import { createFieldView } from '../../../ui/field2d/view.js';
import { soccer } from '../../../ui/field2d/soccer.js';
import { highlightReason, isChance } from './highlights.js';
import {
  bugModel,
  figuresOf,
  oddsOf,
  feedLines,
  whyModel,
  momentumModel,
  squadModel,
  kicksModel,
} from './model.js';
import { boxScore, resultsReport } from './summary.js';
import { toFieldEvent, toFieldEvents, rosterOf } from './fieldEvent.js';
import { bugHtml } from './views/bug.js';
import { momentumHtml } from './views/momentum.js';
import { sidelineHtml, TWEAKS } from './views/sideline.js';
import { panelsHtml, feedHtml, whyHtml, statsHtml, squadHtml, TABS } from './views/panels.js';
import { liveHtml, transportHtml, lastHtml, textLevel, SPEEDS } from './views/live.js';
import { pregameHtml } from './views/pregame.js';
import { resultsHtml } from './views/results.js';
import { ui, counted, tacticName, groupName } from './views/words.js';

const TICK_MS = 100;
const BETWEEN_MS = 350; // the pause between two watched events at 1x, on top of the view's own time to read a result
const ASSIST_MS = 2500; // with timing assist on, as the basketball game waits
const FEED_LINES = 80;
const XG_DIGITS = 2;
// Each team's colours on the pitch, and its players' shape: the coach's team round and the opponent diamond-shaped,
// home or away, as the momentum key, the xG chart, the shot map and the pre-game eleven draw them.
const KANGS_LOOK = { color: '--sec-week', ink: '--sec-week-ink', shape: 'round' };
const OPP_LOOK = { color: '--sec-season', ink: '--sec-season-ink', shape: 'diamond' };
// The weights the pitch writes with (field2d/soccerDraw.js): its letters and results, its names and numbers, the xG.
const PITCH_FONTS = [
  [800, '--display'],
  [700, '--display'],
  [700, '--body'],
];
const FOCUS_ATTRS = ['id', 'group', 'key', 'speed', 'tab', 'n'];
const TYPING = ['INPUT', 'SELECT', 'TEXTAREA'];
const PRESS_MS = 4000; // the longest a control held down keeps its part of the page from being drawn again
const TAP_MS = 400; // a finger's click can come this long after it is lifted; the mouse's comes with the release
const PRE_GAME = ['kickoff', 'plan', 'results-close']; // the buttons that work with no match on the page

/** A soccer game-day page on `host`. */
export function createSoccerGame(host) {
  let live = null; // the match being played: see open()
  let timer = 0; // the watched match's clock (tick), running only while a match is on the page
  let kicking = false; // Kick off is waiting on its question
  let speed = SPEEDS[0]; // the speed last chosen: kept from one match to the next, and when a save is opened again
  const doc = typeof document === 'undefined' ? null : document;
  const $ = selector => host.root().querySelector(selector);
  const onScreen = () => !!live && !!$('[data-scg="live"]');
  // any dialog over the page (the result, a question, Settings): the match waits and the page's keys are its own
  const dialogOpen = () => !!doc.querySelector('dialog[open]');

  /* ---- the match on the page ---- */

  function open(match) {
    const m = match.m,
      side = match.kangs,
      game = host.game(host.state()),
      odds = oddsOf(m, side);
    return {
      match,
      m,
      side,
      view: null,
      roster: rosterOf(m),
      meta: game ? [game.type, game.when, game.venue].filter(Boolean).join(' · ') : '',
      records: game ? { [side]: game.kangs.record, [other(side)]: game.opp.record } : {},
      odds: { before: odds, now: odds }, // the chances before and after the event being drawn
      watching: false,
      keyMoments: false,
      speed,
      gap: 0,
      said: m.events.length - 1, // the last event the page has told of
      held: null, // the engine's figures as they stood at that event, while the engine has played on (tellTo)
      tab: TABS[0],
      whyN: null, // the shot "Why" is open on; null follows the latest one
      pick: null, // the player picked to come off (his id), on the Bench panel
      lastTactic: null, // the choice made last on the sideline: its hint is shown
      closing: false, // the match is over and settled; its result is on screen
    };
  }
  function close() {
    live?.view?.destroy();
    live = null;
    clearInterval(timer);
    timer = 0;
  }
  // The match the page is on: the save's, or the one just finished for as long as its result is on screen. A save of
  // another sport (a football game in progress, after a switch of sport in the same session) has none for this page.
  function current() {
    const match = host.state()?.match;
    if (live && ((live.closing && host.dialog.el.open) || live.m === match?.m)) return live;
    close();
    if (match?.m?.sport === SC.SPORT) {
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
  // The page has told the match up to event `n`. The engine plays an event before the pitch draws it, and a skip plays
  // the quiet events before it too: until the page has told all the engine has played, the box score, possession and
  // momentum are the ones held from before the event being drawn (stepOnce), so none of them runs ahead of the pitch.
  function tellTo(n) {
    live.said = n;
    if (n >= live.m.events.length - 1) live.held = null;
  }
  const figures = () => live.held ?? figuresOf(live.m);
  // an event in words; the pitch's picture of the line-up before kick-off has none
  // (a signature move made in it is told first: flair.js)
  const describe = event =>
    event.text
      ? `${event.flair ? `${host.t(event.flair.key, event.flair.params)} ` : ''}${host.t(event.text.key, event.text.params)}`
      : '';
  const over = () => live.m.over || live.closing;

  /* ---- markup of each part, from the match as the pitch has drawn it ---- */

  function bugPart() {
    const { m, side } = live,
      bug = bugModel({
        m,
        side,
        shown: drawing() ? live.view.presentation() : null,
        told: live.said,
        odds: live.odds,
        homeShare: figures().stats.team.home.possession,
      });
    return bugHtml(context(), bug, live.records, bug.kicks ? kicksModel(shownEvents()) : null);
  }
  const momentumPart = () =>
    momentumHtml(context(), momentumModel(live.m, live.side, { told: live.said, series: figures().series }), {
      id: 'scg-momentum',
    });
  function lastPart() {
    const event = shownEvents().at(-1);
    return lastHtml(context(), event ? { text: describe(event), why: !!event.chance, n: event.n } : null);
  }
  const transportPart = () =>
    transportHtml(context(), {
      watching: live.watching && !live.view?.paused,
      paused: !!live.view?.paused,
      keyMoments: live.keyMoments,
      speed: live.speed,
      over: over(),
    });
  const sidelinePart = () =>
    sidelineHtml(context(), {
      tactics: live.m.tactics[live.side],
      last: live.lastTactic,
      over: over(),
      locked: shootout() && !over() ? ui(context(), 'side.kicks') : '',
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
    if (live.tab === 'stats') return statsHtml(c, boxScore(figures().stats));
    if (live.tab === 'squad') {
      const squad = squadModel(live.m, live.side, live.pick);
      if (!squad.picked) live.pick = null; // the player picked has since left the pitch (the staff's change, a card)
      return squadHtml(c, squad);
    }
    return feedHtml(c, feedLines(shownEvents(), FEED_LINES));
  }
  const panelsPart = () => panelsHtml(context(), { tab: live.tab, body: panelBody() });

  /* ---- painting ---- */

  const focusKey = el =>
    el?.dataset?.sc
      ? `[data-sc="${el.dataset.sc}"]${FOCUS_ATTRS.filter(a => el.dataset[a] !== undefined)
          .map(a => `[data-${a}="${el.dataset[a]}"]`)
          .join('')}`
      : null;
  // A click is the mouse down and up on one element, and a watched match tells several events a second at 4x: a button
  // drawn again between the two is never clicked (in any browser). So the part of the page under a control held down
  // waits: it is drawn once the press has ended, by its click, by a release elsewhere or after PRESS_MS.
  let press = null, // { el: the control held down, at: when, late: a part under it waits to be drawn }
    lifted = 0; // the timer that ends a press no click followed
  function waits(el) {
    if (!press || !el.contains(press.el)) return false;
    if (Date.now() - press.at > PRESS_MS) press = null;
    else press.late = true;
    return !!press;
  }
  // Ends the press (after `act`, what its click does) and draws what waited for it.
  function endPress(act) {
    const late = press?.late;
    press = null;
    clearTimeout(lifted);
    act?.();
    if (late && onScreen()) paintAll();
  }
  // What had the focus, to find again after a repaint: a control by focusKey, or else a part or a panel by its id.
  const heldKey = el => focusKey(el) ?? (el?.id ? `#${el.id}` : null);
  // Replaces one part of the page by its id, keeping the focus on the same control when it is still there (in that
  // part: a control of the same kind elsewhere, as the last line's "?" is to the feed's, is not it). When the focus
  // was in the part and its control is gone, it goes to `instead(fresh, held)` (the new part, and the gone control's
  // key), by default the part itself, rather than falling to the page.
  function repaint(id, markup, instead = fresh => fresh) {
    const el = $(`#${id}`);
    if (!el || waits(el)) return;
    const had = el.contains(doc.activeElement),
      held = had ? heldKey(doc.activeElement) : null;
    el.outerHTML = markup;
    const fresh = had ? $(`#${id}`) : null;
    if (!fresh) return;
    const again = held && (fresh.matches(held) ? fresh : fresh.querySelector(held));
    (again || instead(fresh, held))?.focus({ preventScroll: true });
  }
  const paintBug = () => repaint('scg-bug', bugPart());
  const paintMomentum = () => repaint('scg-momentum', momentumPart());
  // The line under the pitch moves on to the next event: a "Why that shot?" that had the focus hands it to the new
  // line's, else to that shot's "?" in the play-by-play (when it is open), else to the line itself.
  const paintLast = () =>
    repaint(
      'scg-last',
      lastPart(),
      (fresh, held) => fresh.querySelector('[data-sc="why"]') ?? (held && $(`#scg-panel ${held}`)) ?? fresh,
    );
  const paintTransport = () => repaint('scg-transport', transportPart());
  const paintSideline = () => repaint('scg-sideline', sidelinePart());
  // The open panel's body is replaced inside it, and only when it changed: the panel keeps its scroll and the focus on
  // it, so the stats or older lines can be read while the match plays on. Its tabs are repainted by openTab.
  const paintedBody = new WeakMap();
  function paintPanels() {
    const panel = $('#scg-panel');
    if (!panel) return;
    const body = panelBody();
    if (paintedBody.get(panel) === body || waits(panel)) return;
    const active = doc.activeElement,
      held = active !== panel && panel.contains(active) ? focusKey(active) : null,
      top = panel.scrollTop;
    panel.innerHTML = body;
    paintedBody.set(panel, body);
    panel.scrollTop = top;
    if (held) (panel.querySelector(held) ?? panel).focus({ preventScroll: true });
  }
  function paintTold() {
    paintBug();
    paintMomentum();
    paintLast();
    paintPanels();
    if (!!$('#scg-side-why') !== (shootout() && !over())) paintSideline(); // the kicks have begun: every chip is off
  }
  function paintAll() {
    paintTold();
    paintTransport();
    paintSideline();
  }

  /* ---- the field view ---- */

  // The view's words come from the game's translator; a chance's xG is a number in the language's form.
  const fieldWords = (key, params) =>
    host.t(
      key,
      typeof params?.xg === 'number' ? { ...params, xg: host.number(params.xg, XG_DIGITS) } : params,
    );
  function makeView(slot) {
    const { m, side } = live,
      dress = s => ({ ...m.teams[s], ...(s === side ? KANGS_LOOK : OPP_LOOK) }),
      view = createFieldView(slot, soccer, {
        teams: { home: dress('home'), away: dress('away') },
        t: fieldWords,
        up: host.up,
        describe,
        playerOf: id => live?.roster.get(id) ?? null,
        announce: false, // the page announces each event itself
      });
    view.onPresentation = onPresentation;
    view.reset(toFieldEvents(m));
    drawFonts(view);
    return view;
  }
  // A canvas keeps the letters it was drawn with: the pitch's fonts are asked for as it is made (the names' weight is
  // used nowhere else on the page), and each is drawn in as it arrives. (document.fonts has an event for that,
  // `loadingdone`, which Safari's engine never sends.) One that never comes leaves the fallback font.
  function drawFonts(view) {
    if (!doc.fonts) return;
    const css = getComputedStyle(doc.documentElement);
    for (const [weight, family] of PITCH_FONTS)
      doc.fonts.load(`${weight} 16px ${css.getPropertyValue(family)}`).then(
        () => live?.view === view && view.relabel(),
        () => {},
      );
  }
  function tuneView() {
    const a = host.settings();
    live.view.motion = !a.reducedMotion;
    live.view.speed = live.speed * (a.playbackSpeed || 1);
  }
  // After any redraw of the page: the pitch goes back into its slot, in the words of the language now on.
  function mount() {
    if (!current()) return;
    const slot = $('#scg-field');
    if (!slot) {
      live.watching = false; // the coach left the page: nothing plays on unseen
      return;
    }
    if (!live.view) live.view = makeView(slot);
    else if (live.view.el.parentElement !== slot) slot.append(live.view.el);
    tuneView();
    live.view.relabel();
    if (live.m.over && !live.closing && !drawing()) finish();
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
      tellTo(p.event.n);
      const raw = live.m.events[p.event.n];
      host.announce(raw.kind === 'goal' ? `${describe(raw)} ${scoreLine(raw.score)}` : describe(raw));
      paintTold();
    }
    if (p.done) rest();
  }
  // The pitch is at rest on the match as it stands: the result when it is over, else the controls as they now are. The
  // result opens on the match's page only: a whistle drawn after the coach left it waits for the page (mount).
  function rest() {
    live.gap = 0;
    if (live.m.over) {
      if (onScreen()) finish();
      return;
    }
    paintBug();
    paintTransport();
  }

  /* ---- playing ---- */

  // One event of the engine, with the chances and the figures from before it kept while it is drawn.
  function stepOnce() {
    const { m, side } = live,
      before = oddsOf(m, side);
    live.held = figuresOf(m);
    const event = SC.step(m);
    live.odds = { before, now: oddsOf(m, side) };
    return event;
  }
  function draw(event) {
    tuneView();
    live.view.paused = false;
    live.view.play(toFieldEvent(live.m, event));
    paintTransport();
  }
  const mayPlay = () => !!live && !live.closing && !live.m.over;
  // Cuts the event being drawn to its end, as "Next play" pressed mid-play does: the page tells it at once.
  function cutShort() {
    live.view.paused = false;
    if (!drawing()) return;
    live.view.clear();
    tellTo(live.m.events.length - 1);
    paintTold();
  }
  function playNext() {
    if (!mayPlay()) return false;
    cutShort();
    const event = stepOnce();
    host.save();
    draw(event);
    return true;
  }
  // The match as it stands after events the pitch did not draw (a sim, a quiet stretch).
  function land(simmed, tell = true) {
    const { m, view } = live;
    view.reset(toFieldEvents(m));
    tellTo(m.events.length - 1);
    host.save();
    if (tell && simmed) {
      host.announce(`${counted(context(), 'say.simmed', simmed)} ${scoreLine(m.score)}`);
    }
    paintTold();
    rest();
  }
  // Steps without drawing until `stop(event, before)` says to or the match ends. Returns the event it stopped on
  // (to be drawn) or null, and how many it passed.
  function simUntil(stop) {
    const { m } = live;
    let before = m.events.at(-1) ?? null,
      passed = 0;
    while (!m.over) {
      const event = stepOnce();
      if (stop(event, before)) return { event, passed };
      before = event;
      passed++;
    }
    return { event: null, passed };
  }
  // The quiet events are passed over at once and the next one `stop` picks is drawn.
  function skipTo(stop) {
    if (!mayPlay()) return;
    cutShort();
    const { event, passed } = simUntil(stop);
    if (!event) return land(passed, false);
    live.view.reset(live.m.events.slice(0, -1));
    tellTo(event.n - 1);
    host.save();
    paintTold();
    draw(event);
  }
  // Key moments: by how tense the match is (highlights.js). Next chance: the next shot at goal.
  const playKeyMoment = () => skipTo((event, before) => !!highlightReason(event, before));
  function nextChance() {
    if (live) live.watching = false;
    skipTo(isChance);
  }
  async function toFinal() {
    if (!mayPlay()) return;
    const c = context(),
      asked = live;
    setWatching(false);
    if (!(await host.confirm(ui(c, 'finalAsk'), { yes: ui(c, 'finalYes') }))) return;
    if (live !== asked || !mayPlay()) return;
    cutShort();
    land(simUntil(() => false).passed);
  }
  function setWatching(on) {
    live.watching = on;
    live.gap = 0;
    if (live.view) live.view.paused = !on && drawing();
    paintTransport();
  }
  function toggleWatch() {
    if (!mayPlay()) return;
    const on = !(live.watching && !live.view.paused);
    setWatching(on);
    if (on && !drawing()) live.keyMoments ? playKeyMoment() : playNext();
  }
  // The text size now, as the page's layout reads it (data-text): Settings can change it over a match in progress
  // without the page being drawn again, so the clock keeps it true.
  const textNow = () => textLevel(host.settings().textScale);
  function fitText() {
    const page = $('[data-scg="live"]'),
      level = textNow();
    if (!page?.dataset || (page.dataset.text ?? '') === level) return;
    if (level) page.dataset.text = level;
    else delete page.dataset.text;
  }
  function tick() {
    fitText();
    if (!live?.watching || live.closing || !live.view || live.view.paused) return;
    if (!onScreen() || dialogOpen() || drawing()) return;
    live.gap += TICK_MS;
    const a = host.settings(),
      wait = a.timingAssist ? ASSIST_MS : BETWEEN_MS / live.speed;
    if (live.gap < wait) return;
    live.gap = 0;
    live.keyMoments ? playKeyMoment() : playNext();
  }

  /* ---- the coach's hands ---- */

  // A change on the sideline counts from the next phase of play: the chances are worked out again at once, and the
  // pitch at rest shows the eleven as it now stands (a new formation moves it).
  function changed(group, key, said) {
    live.lastTactic = { group, key };
    live.odds = { ...live.odds, now: oddsOf(live.m, live.side) };
    host.announce(said);
    host.save();
    if (group === 'formation' && !drawing()) live.view?.reset(toFieldEvents(live.m));
    paintSideline();
    paintBug();
    paintPanels();
  }
  function setTactic(group, key) {
    if (over() || shootout()) return;
    const c = context();
    try {
      SC.setTactic(live.m, live.side, `${group}.${key}`);
    } catch (error) {
      host.notify(error.message);
      return;
    }
    changed(group, key, ui(c, 'say.tactic', { group: groupName(c, group), name: tacticName(c, group, key) }));
  }
  function toggleTweak(key) {
    if (over() || shootout() || !TWEAKS.includes(key)) return;
    const c = context(),
      on = !live.m.tactics[live.side].tweaks.includes(key);
    SC.setTactic(live.m, live.side, `tweaks.${key}.${on ? 'on' : 'off'}`);
    changed(
      'tweaks',
      key,
      ui(c, on ? 'say.tweakOn' : 'say.tweakOff', { name: tacticName(c, 'tweaks', key) }),
    );
  }
  // A button's player: ids come back from the page as text, and the save's are numbers.
  const playerOf = text => live.m.teams[live.side].players.find(p => String(p.id) === text) ?? null;
  // During kicks from the mark the engine makes no change of players (it never reaches a stoppage) and no tactic is
  // played: none is taken then.
  const shootout = () => live.m.phase === 'shootout';
  function pick(text) {
    const p = playerOf(text);
    if (!p || over() || shootout()) return;
    live.pick = live.pick === p.id ? null : p.id;
    paintPanels();
    if (live.pick !== null) $('#scg-squad-hint')?.focus({ preventScroll: true });
  }
  // The change is the engine's from here: made at the next stoppage (NFHS 3-3), and told then as a 'sub' event.
  function bring(text) {
    const on = playerOf(text),
      off = squadModel(live.m, live.side, live.pick).picked;
    if (!on || !off || over() || shootout()) return;
    try {
      SC.substitute(live.m, live.side, off.id, on.id);
    } catch (error) {
      host.notify(error.message);
      return;
    }
    live.pick = null;
    host.announce(ui(context(), 'squad.queued', { on: on.name, off: off.name }));
    host.save();
    paintPanels();
    $(`[data-sc="pick"][data-id="${off.id}"]`)?.focus({ preventScroll: true });
  }
  function setSpeed(chosen) {
    if (!SPEEDS.includes(chosen)) return;
    speed = chosen;
    live.speed = chosen;
    tuneView();
    paintTransport();
  }
  function openTab(tab, n = null) {
    if (!TABS.includes(tab)) return;
    live.tab = tab;
    live.whyN = n;
    if (tab !== 'squad') live.pick = null;
    // a "?" in the feed is gone once Why replaces the feed: the focus goes to the panel it opened, not to the page
    repaint('scg-panels', panelsPart(), fresh => fresh.querySelector('#scg-panel'));
  }

  /* ---- before and after ---- */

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
      host.forfeited?.(s); // the season layer settled it without a match (a forfeit)
      return;
    }
    const { home, away } = live.m.teams;
    host.announce(ui(context(), 'live.title', { home: home.name, away: away.name }));
    queueMicrotask(() => $('[data-sc="watch"]')?.focus({ preventScroll: true }));
  }
  function setPlan(group, key) {
    const s = host.state();
    host.setPlan(s, group, key);
    host.save();
    host.render();
    $(`[data-sc="plan"][data-group="${group}"][data-key="${key}"]`)?.focus({ preventScroll: true });
  }
  // The final whistle: the report is read from the match, the season layer settles the game, the result opens.
  function finish() {
    if (live.closing) return;
    live.closing = true;
    live.watching = false;
    live.pick = null;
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
    host.dialog.show(resultsHtml({ t: host.t, up: host.up, n: host.number, plural: host.plural }, report));
    host.announce(scoreLine(report.score));
  }
  // The results dialog closed: `s` is the save whose match it settled.
  function leave(s) {
    close();
    host.render();
    // the page's heading: Game day before the next kick-off, or the season's ending card
    ($('[data-scg] h1') ?? host.root()?.querySelector('h1'))?.focus({ preventScroll: true });
    host.resultClosed?.(s);
  }

  /* ---- the page ---- */

  function page() {
    const s = host.state();
    if (!current()) {
      const c = { t: host.t, up: host.up, n: host.number, portrait: host.portrait };
      return pregameHtml(c, {
        game: host.game(s),
        plan: host.plan(s),
        eleven: host.eleven(s),
        squad: host.squad?.(s) ?? null,
        blocked: host.blocked?.(s) ?? '',
      });
    }
    const c = context(),
      { m } = live;
    return liveHtml(c, {
      title: ui(c, 'live.title', { home: m.teams.home.name, away: m.teams.away.name }),
      meta: live.meta,
      bug: bugPart(),
      momentum: momentumPart(),
      last: lastPart(),
      transport: transportPart(),
      sideline: sidelinePart(),
      panels: panelsPart(),
      text: textNow(),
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
    chance: nextChance,
    key: () => {
      live.keyMoments = !live.keyMoments;
      paintTransport();
    },
    final: toFinal,
    speed: b => setSpeed(+b.dataset.speed),
    tactic: b => setTactic(b.dataset.group, b.dataset.key),
    tweak: b => toggleTweak(b.dataset.key),
    pick: b => pick(b.dataset.id),
    bring: b => bring(b.dataset.id),
    tab: b => openTab(b.dataset.tab),
    why: b => openTab('why', +b.dataset.n),
    'results-close': () => host.dialog.close(),
  };
  function onPress(e) {
    const el = e.button === 0 ? e.target.closest?.('[data-sc]') : null;
    if (!el || !onScreen() || !host.root().contains(el)) return;
    clearTimeout(lifted);
    press = { el, at: Date.now(), late: !!press?.late };
  }
  function onLift(e) {
    if (press) lifted = setTimeout(endPress, e.pointerType === 'mouse' ? 0 : TAP_MS);
  }
  const onClick = e => endPress(() => click(e));
  function click(e) {
    const b = e.target.closest?.('[data-sc]');
    if (!b || b.disabled) return;
    if (!host.root().contains(b) && !host.dialog.el.contains(b)) return;
    const name = b.dataset.sc;
    if (!ACTIONS[name] || (!PRE_GAME.includes(name) && !live)) return;
    ACTIONS[name](b);
  }
  // Space and the coach's own keys play and pause, N and the right arrow play the next event, C goes to the next
  // chance, K turns key moments on and F sims to the final.
  function onKey(e) {
    if (!onScreen() || dialogOpen()) return;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    const target = e.target;
    if (TYPING.includes(target?.tagName) || target?.isContentEditable) return;
    const keys = host.keys(),
      onControl = !!target?.closest?.('button, a, summary, [tabindex="0"]');
    let run = null;
    if (e.code === 'Space' && !onControl) run = toggleWatch;
    else if (e.code === keys.playPause) run = toggleWatch;
    else if (e.code === keys.nextPlay || e.code === 'KeyN' || e.code === 'ArrowRight') run = ACTIONS.next;
    else if (e.code === 'KeyC') run = nextChance;
    else if (e.code === 'KeyK') run = ACTIONS.key;
    else if (e.code === 'KeyF') run = toFinal;
    else if (e.code === keys.speed)
      run = () => setSpeed(SPEEDS[(SPEEDS.indexOf(live.speed) + 1) % SPEEDS.length]);
    if (!run) return;
    e.preventDefault();
    run();
  }

  let watcher = null;
  if (doc) {
    doc.addEventListener('click', onClick);
    doc.addEventListener('keydown', onKey);
    doc.addEventListener('pointerdown', onPress);
    doc.addEventListener('pointerup', onLift);
    doc.addEventListener('pointercancel', onLift);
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
        doc.removeEventListener('pointerdown', onPress);
        doc.removeEventListener('pointerup', onLift);
        doc.removeEventListener('pointercancel', onLift);
      }
      watcher?.disconnect();
      close();
    },
  };
}
