// The gym's banners for this save's achievements, read from the save and nothing else (pure, no DOM, no Three), so the
// 3D gym (src/arena/gym.js hangBanners) hangs what the season earned beside the program's real KANGS 2023/2024/2025
// banners, which stay as they are.
//
//   champion  the title run won (s.champion): "State champions" at Varsity, "Champions" at JV and C Team (the run's
//             name, engine.js seasonPlan)
//   record    the regular season finished at or above the qualifying gate (engine.js seasonPlan need): "11–3 regular
//             season"
//   rivalry   every rivalry game on the schedule (stakes.js gameStakes says which) played and won, at least two of them:
//             "Swept Juanita"
//
// Each banner is { id, text, year }: text in the interface language, year the save's season as the season page writes it
// ("2026–27", from the schedule's first and last dates; '' when the dates cannot be read). A save with none (an old save,
// a season under way) gives [], and the gym shows only its usual banners. Season goals (src/goals.js) get no banner.
import { seasonPlan } from './engine.js';
import { gameStakes, RIVAL } from './stakes.js';
import { t } from './i18n/index.js';

export const BANNER_IDS = ['champion', 'record', 'rivalry'];
export const BANNER_MAX = 6; // the most the gym hangs

const yearOf = date => {
  const m = /^\d{1,2}\/\d{1,2}\/(\d{4})$/.exec(String(date ?? ''));
  return m ? +m[1] : null;
};

/* The save's season as "2026–27" (or "2027" when it starts and ends in one year), from its schedule's dates. */
export function seasonYear(s) {
  const games = Array.isArray(s?.schedule) ? s.schedule : [],
    first = yearOf(games[0]?.date),
    last = yearOf(games.at(-1)?.date);
  if (!first) return '';
  return !last || last === first ? String(first) : `${first}–${String(last).slice(-2)}`;
}

/* The banners this save has earned, in BANNER_IDS order, at most BANNER_MAX. */
export function gymBanners(s) {
  if (!Array.isArray(s?.schedule) || !s.schedule.length || !Array.isArray(s.results)) return [];
  const P = seasonPlan(s),
    results = s.results,
    year = seasonYear(s),
    out = [];
  if (s.champion === true)
    out.push({
      id: 'champion',
      text: t((s.level ?? 'varsity') === 'varsity' ? 'banners.state' : 'banners.title'),
      year,
    });
  if (results.length >= P.cut) {
    const regular = results.slice(0, P.cut),
      w = regular.filter(r => r?.won).length;
    if (w >= P.need) out.push({ id: 'record', text: t('banners.record', { w, l: P.cut - w }), year });
  }
  const rivalry = s.schedule.map((_, i) => i).filter(i => gameStakes(s, i).tags.includes('rivalry'));
  if (rivalry.length >= 2 && rivalry.every(i => results[i]?.won === true))
    out.push({ id: 'rivalry', text: t('banners.rivalry', { opp: RIVAL }), year });
  return out.slice(0, BANNER_MAX);
}

/* What the gym's banner texture is drawn from: equal keys, same picture (a language change or a new result changes it). */
export const bannersKey = list => list.map(b => `${b.id}|${b.text}|${b.year}`).join('\n');
