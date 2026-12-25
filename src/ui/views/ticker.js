// The headline ticker in the top bar, as a model and markup only: no DOM, so node's tests build it (ui/ticker.js
// rolls it in the page). During a game it reads the game (the score, the quarter and the clock, then the last
// plays); otherwise the season (the last result, the streak, the record, the place in the table, the next game, who
// is hurt, the top scorer, the tokens the last game earned, the next game's stakes) with the entry's three FBLA lines mixed in. Every headline is a fact in the save, and one the save lacks is
// left out. The season keeps only a won–lost table of the other teams (engine.js updateStandings), so there are no
// other games' scores to show.
import * as E from '../../engine.js';
import { gameStakes } from '../../stakes.js';
import { t, has, formatDate, formatNumber, localeTag } from '../../i18n/index.js';
import { standingsRank } from '../../recap.js';
import { clockText, liveClock, eventClock } from '../../gameClock.js';
import { periodName } from './scoreBug.js';
import { scorebugData } from '../scorebug.js';
import { esc, html } from '../html.js';
import { ordinalKey } from './sectionHub.js';
import { recordText } from '../record.js';
import { pointsTable, otherSport, nameKey } from '../../sports/screens.js';

// The most headlines one rotation holds.
export const TICKER_MAX_ITEMS = 12;
// The roll (ui/ticker.js): its speed, readable and the same for a short list and a long one; and, with motion off,
// how long one headline stays before the next takes its place.
export const TICKER_PX_PER_S = 50,
  TICKER_SWAP_MS = 6000;
const PLAYS_SHOWN = 3, // the live game's newest plays
  STREAK_FROM = 2, // one game is the last result, not a streak
  INJURIES_SHOWN = 2,
  FBLA_EVERY = 2; // an FBLA line follows every second game headline
// The entry (docs/REALISM-BRIEF.md, "Mission"): proper names, so they stay in English in every language.
const FBLA_EVENT = 'FBLA Computer Game & Simulation Programming',
  FBLA_YEARS = '2026–27',
  FBLA_TOPIC = 'Road to the Championship';

const rows = v => (Array.isArray(v) ? v : []);
const item = (id, text) => ({ id, text });
const score = (a, b) => `${formatNumber(a)}–${formatNumber(b)}`;
const perGame = v =>
  Number(v).toLocaleString(localeTag(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// ---- The live game ----

// "Kangs 10–8 Redmond · 1st 3:07": the score as the screen shows it (`shown`, while a possession is still being drawn),
// then the period and the clock of that same possession as the scoreboard shows them (gameClock.js), so the two never
// disagree.
function scoreItem(m, opp, shown) {
  const home = shown.home ?? m.home,
    away = shown.away ?? m.away,
    possession = shown.possession ?? m.possession;
  if (!Number.isFinite(home) || !Number.isFinite(away)) return null;
  const c = Number.isFinite(shown.possession) ? eventClock(m, possession) : liveClock({ ...m, possession }),
    period = periodName(c.period); // as the score bug names it
  return item('score', `${t('game.kangs')} ${score(home, away)} ${opp} · ${period} ${clockText(c.sec)}`);
}
// "Redmond · Jack Christenson · Catch-and-shoot three · miss": the team, the player, the play by its name, then the
// points of a basket or the outcome, in the result screen's words (results.js "defining possessions").
function playText(play, opp) {
  const move = has(`shot.${play.kind}`) ? t(`shot.${play.kind}`) : play.label,
    end = play.points
      ? `+${formatNumber(play.points)}`
      : has(`outcome.${play.outcome}`)
        ? t(`outcome.${play.outcome}`)
        : '';
  return [play.team === 'home' ? t('game.kangs') : opp, play.player, move, end].filter(Boolean).join(' · ');
}
// The newest plays first, as the play-by-play feed orders them: within a possession the visitors' answer is the later
// one. `held` is how many of the newest the screen has not shown yet: they are counted off the log as it stands,
// before a play with no player to name is left out, so a nameless one never lets a held play through.
function playItems(m, opp, held) {
  return rows(m.events)
    .flatMap(e => rows(e?.plays))
    .reverse()
    .slice(held)
    .filter(p => p?.player)
    .slice(0, PLAYS_SHOWN)
    .map(p => item('play', playText(p, opp)));
}
function liveItems(s, shown) {
  const m = s.match,
    // while a finished game's last possession is drawn (shown.closing) the save's week is the next game's: the game
    // on the court is the last result's
    opp =
      (shown.closing ? rows(s.results).at(-1)?.opponent : rows(s.schedule)[s.week]?.opponent) ??
      t('game.visitors'),
    held = Number.isInteger(shown.held) && shown.held > 0 ? shown.held : 0;
  return [scoreItem(m, opp, shown), ...playItems(m, opp, held)].filter(Boolean);
}

// ---- The season ----

// "Won 53–45 at Bothell": the Kangs' score first, and where it was played by the schedule (a result's own `home` is
// the Kangs' score). Another sport's level game is a draw where its table counts points (soccer's), else a tie.
function resultItem(s) {
  const r = rows(s.results).at(-1);
  if (!r?.opponent || !Number.isFinite(r.home) || !Number.isFinite(r.away)) return null;
  const figures = { h: formatNumber(r.home), a: formatNumber(r.away) },
    away = rows(s.schedule)[r.week]?.home === false,
    level = () => t(pointsTable(s) ? 'ticker.drew' : 'ticker.tied', figures),
    kicks = r.shootout ? otherSport(s)?.result?.kicks?.(r.shootout).short : null; // how kicks settled a level match
  return item(
    'result',
    `${r.forfeit ? t('ticker.forfeit', figures) : r.tied ? level() : r.won ? t('bracket.status.won', figures) : t('bracket.status.lost', figures)}${kicks ? ` ${t(...kicks)}` : ''} ${away ? t('data.at') : t('data.vs')} ${r.opponent}`,
  );
}
// A result's outcome: another sport's level game is neither a win nor a loss (basketball has none).
const outcomeOf = r => (r?.tied ? 'tied' : r?.won ? 'won' : 'lost');
// "Won 3 in a row": how many of the latest results in a row ended the way the last one did. A level game ends a run
// of wins or losses, and starts none.
function streakItem(s) {
  const results = rows(s.results),
    last = results.at(-1);
  if (!last || last.tied) return null;
  const n = results.length - 1 - results.findLastIndex(r => outcomeOf(r) !== outcomeOf(last));
  if (n < STREAK_FROM) return null;
  const count = { n: formatNumber(n) };
  return item('streak', last.won ? t('ticker.winStreak', count) : t('ticker.lossStreak', count));
}
// "1–0 · Game 2 of 17", or "16–1 · Season over": Home's Season line.
function recordItem(s) {
  if (!Number.isFinite(s.wins) || !Number.isFinite(s.losses)) return null;
  const total = rows(s.schedule).length;
  if (s.finished) return item('record', `${recordText(s)} · ${t('scorebug.over')}`);
  if (!Number.isFinite(s.week) || s.week >= total) return null;
  const game = t('landing.nextGame', { n: formatNumber(s.week + 1), total: formatNumber(total) });
  return item('record', `${recordText(s)} · ${game}`);
}
// "1st in the League table", as the Season hub says it; not before the first game, when every team is level.
function tableItem(s) {
  if (!rows(s.results).length || !s.standings) return null;
  const { rank } = standingsRank(s);
  if (rank == null) return null;
  return item(
    'table',
    t(`hub.line.place.${ordinalKey(rank)}`, { n: formatNumber(rank), table: t('journal.table') }),
  );
}
// "Next vs Redmond · Dec 5, 2026", then the night's stakes when it has one (src/stakes.js: "· Senior Night", or
// "· Rivalry night" for the rivalry, whose own line would name the opponent again): none
// once the season is over.
function nextItem(s) {
  const next = Array.isArray(s.schedule) ? scorebugData(s).next : null;
  if (!next?.name) return null;
  const date = s.schedule[s.week].date,
    line = gameStakes(s, s.week).line,
    // the headline already names the opponent, so the rivalry is said without the name
    stakes = !line ? '' : line.key === 'stakes.rivalry' ? t('stakes.rivalryNight') : t(line.key, line.params);
  return item(
    'next',
    `${t('scorebug.next')} ${next.home ? t('data.vs') : t('data.at')} ${next.name}${date ? ` · ${formatDate(date)}` : ''}${stakes ? ` · ${stakes}` : ''}`,
  );
}
// "Mitchell Balser is hurt for 2 games", in the recap's words: the starters first. None once the season is over, when
// there is no game left to miss.
function injuryItems(s) {
  if (s.finished) return [];
  const out = rows(s.players).filter(p => p?.injury > 0 && p.name);
  return [...out.filter(p => p.starter), ...out.filter(p => !p.starter)]
    .slice(0, INJURIES_SHOWN)
    .map(p =>
      item(
        'injury',
        p.injury === 1
          ? t('recap.injuredOne', { name: p.name })
          : t('recap.injured', { name: p.name, n: formatNumber(p.injury) }),
      ),
    );
}
// "Top scorer: Mitchell Balser, 18.0 PPG": the Season page's leader, once someone has played (before that the page
// shows estimates, which are not the save's own figures). Another sport's is its own first leader (leaderItem).
function scorerItem(s) {
  if (!rows(s.players).some(p => p?.games > 0)) return null;
  const sport = otherSport(s);
  if (sport) return leaderItem(s, sport);
  const top = E.leaders(s).ppg;
  return top ? item('scorer', t('ticker.scorer', { name: top.name, value: perGame(top.value) })) : null;
}
// "Goals leader: Paolo Aziz, 3": another sport's first leader on its Standings page (its stats.leaders: soccer's goals,
// football's passing yards), a season total in its own stat and its own figure, never basketball's points per game.
function leaderItem(s, sport) {
  const top = sport.stats.leaders(s)[0],
    player = top?.id == null ? null : rows(s.players).find(p => p?.id === top.id);
  if (!player?.name) return null;
  return item(
    'leader',
    t('ticker.leader', {
      stat: t(nameKey(sport, 'leader', top.stat)),
      name: player.name,
      value: top.text ?? formatNumber(top.value),
    }),
  );
}
// "Last game: +162 tokens": the last game's budget line in the decision trail, which the recap reads too.
function tokensItem(s) {
  const net = rows(s.log).find(e => e?.k === 'budget' && e.week === s.week)?.p?.net;
  return net > 0 ? item('tokens', t('ticker.tokens', { n: formatNumber(net) })) : null;
}
function seasonItems(s) {
  const record = recordItem(s);
  return [
    s.finished ? record : null,
    resultItem(s),
    streakItem(s),
    s.finished ? null : record,
    tableItem(s),
    nextItem(s),
    ...injuryItems(s),
    scorerItem(s),
    tokensItem(s),
  ].filter(Boolean);
}

// The entry's three lines, text only: the event, the topic, and that this is an independent project the school does
// not endorse (the title screen's own sentence).
const fblaItems = () => [
  item('fbla-event', `${FBLA_EVENT} · ${FBLA_YEARS}`),
  item('fbla-topic', t('ticker.topic', { topic: FBLA_TOPIC })),
  item('fbla-independent', t('landing.footerNote')),
];
// One FBLA line after every second game headline, and one after the last when it has none: never first, never two
// together, and never more of them than of the game's own.
function mixed(game, fbla) {
  return game.flatMap((headline, i) => {
    const due = (i + 1) % FBLA_EVERY === 0 || i === game.length - 1,
      line = due ? fbla[Math.floor(i / FBLA_EVERY)] : null;
    return line ? [headline, line] : [headline];
  });
}

// The ticker's headlines read from the save: { mode: 'live' | 'season', items: [{ id, text }] }.
// `text` is plain text (not markup, not escaped: the caller escapes it). `id` names the kind of headline: 'score' and
// 'play' during a game; 'record', 'result', 'streak', 'table', 'next', 'injury', 'scorer' (another sport's 'leader'),
// 'tokens', 'fbla-event', 'fbla-topic' and 'fbla-independent' otherwise. Plays and injuries can come more than once.
// `shown` is what only the screen knows while a possession is being drawn, so the ticker never says a basket before
// the gym shows it: `home` and `away` (the score on the scoreboard), `possession` (the possession being drawn, whose
// quarter and clock go with that score) and `held` (how many of the newest plays the feed is holding back). Without
// it the ticker reads the game as the save has it.
export function tickerModel(s, shown = {}) {
  if (!s || typeof s !== 'object') return { mode: 'season', items: [] };
  const items = s.match ? liveItems(s, shown ?? {}) : mixed(seasonItems(s), fblaItems());
  return { mode: s.match ? 'live' : 'season', items: items.slice(0, TICKER_MAX_ITEMS) };
}

// ---- The markup ----

const PAUSE_ICON =
    '<svg class="gt-icon-pause" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5v14M16 5v14"/></svg>',
  PLAY_ICON =
    '<svg class="gt-icon-play" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5l11 7-11 7z"/></svg>';

// The ticker: a gold plate that says which headlines these are ("Live" during a game, "Season" otherwise), the track
// that rolls, and the button that pauses it. The track holds the headlines twice, so its roll has no seam, and is for
// the eye only; screen readers get the headlines once, as a plain list that is never a live region, so nothing is read
// out again as it rolls. `paused` is the coach's own pause (ui/ticker.js keeps it). Nothing when there is no headline.
export function tickerHtml(model, { paused = false } = {}) {
  if (!model?.items?.length) return '';
  const label = t(model.mode === 'live' ? 'ticker.live' : 'ticker.season'),
    name = t(paused ? 'ticker.play' : 'ticker.pause'),
    run = model.items.map(x => `<span class="gt-item">${esc(x.text)}</span><i class="gt-sep"></i>`).join('');
  return html`
    <div class="gtick gt-${model.mode}${paused ? ' gt-paused' : ''}" role="group" aria-label="${esc(`${t('ticker.name')}: ${label}`)}">
      <div class="gt-in">
        <b class="gt-label" aria-hidden="true">${esc(label)}</b>
        <div class="gt-view" aria-hidden="true">
          <div class="gt-track"><span class="gt-run">${run}</span><span class="gt-run">${run}</span></div>
        </div>
        <ul class="sr-only">${model.items.map(x => `<li>${esc(x.text)}</li>`).join('')}</ul>
        <button class="gt-pause" data-action="ticker-pause" aria-label="${esc(name)}" title="${esc(name)}">${PAUSE_ICON}${PLAY_ICON}</button>
      </div>
    </div>`;
}
