// Shows text the simulation wrote (commentary, decision trail, result summary) in the interface language.
// The engine stores English text plus a small structured record; anything without a record, such as older saves, is shown as stored.
import { t, up, has, section } from './i18n/index.js';
import { renderCommentary, fieldGoal } from './basketball.js';
import { MIN_PLAYERS, forfeitRoster } from './engine.js';
import { eventKey, gearNameKey, otherSport, sessionWords } from './sports/screens.js';
// Words from the roster and schedule data (positions, grades, game types, prospects) and the translation each one has.
export const VALUES = {
  Guard: 'pos.guard',
  Forward: 'pos.forward',
  'Not listed': 'pos.unlisted',
  Senior: 'year.senior',
  Junior: 'year.junior',
  Sophomore: 'year.sophomore',
  Freshman: 'year.freshman',
  'Fictional prospect': 'year.prospect',
  Tryout: 'year.tryout',
  Conference: 'gtype.conference',
  'Non-Conference': 'gtype.nonConference',
  Postseason: 'gtype.postseason',
  'Regular Season': 'gtype.regular',
  Center: 'pos.center',
  'Slashing Playmaker': 'arch.slashing',
  'Post Scorer': 'arch.post',
  'Mid-Range Maestro': 'arch.midrange',
  Sharpshooter: 'arch.sharp',
  'Stretch Forward': 'arch.stretch',
  'Lockdown Defender': 'arch.lockdown',
  'Rim Protector': 'arch.rim',
  'Glass Cleaner': 'arch.glass',
  'Inside scoring': 'attr.inside',
  'Mid-range': 'attr.mid',
  'Three-point': 'attr.three',
  'Perimeter D': 'attr.perim',
  'Interior D': 'attr.interior',
};
export const tv = v => (VALUES[v] ? t(VALUES[v]) : v);
export function commentaryText(clip) {
  const play = clip.source ?? clip; // the gym's copy of a play (basketball.js presentClip) speaks for the play
  if (play.cm) {
    const text = renderCommentary(play, play.cm, section('cm'));
    if (text) return text;
  }
  return play.commentary;
}
export const explanationText = event =>
  event.plays?.[0] ? commentaryText(event.plays[0]) : event.explanation;
// Decision-trail entries and "ripples" (which call their text "detail").
// `s` is the save where the caller has it: another sport names some practice sessions in its own words.
export function logText(entry, s = null) {
  const stored = entry.text ?? entry.detail;
  if (!entry.k || !has(`log.${entry.k}`)) return stored;
  const p = { ...entry.p },
    // a line the sport says its own way: soccer's film study, which names the opponent (an older save's log does not)
    said = (entry.k !== 'scout' || p.opp) && otherSport(s)?.log?.[entry.k];
  if (said) return t(said, p);
  if (entry.k === 'train') {
    const own = sessionWords(s, p.plan);
    p.plan = own ? t(own.name) : has(`plan.${p.plan}.name`) ? t(`plan.${p.plan}.name`) : p.plan;
    p.who = p.whole ? t('log.wholeTeam') : p.who;
  } else if (entry.k === 'event') {
    p.title = has(`ev.${p.id}.title`) ? t(eventKey(s, p.id, 'title')) : p.id;
    p.choice = has(`ev.${p.id}.o.${p.choice}`) ? t(eventKey(s, p.id, `o.${p.choice}`)) : p.choice;
  } else if (['gearBuy', 'gearEquip', 'gearRemove'].includes(entry.k))
    p.item = has(`gear.items.${p.item}`) ? t(gearNameKey(s, p.item)) : p.item;
  else if (entry.k === 'skillUnlock') {
    // a sport's own tree names its skill in the sport's words (src/sports/skills.js learnSkill says whose it is)
    const own = `${p.sport}.skills.name.${p.move}`;
    p.move = p.sport && has(own) ? t(own) : has(`shot.${p.move}`) ? t(`shot.${p.move}`) : p.move;
  } else if (entry.k === 'upgrade') p.item = has(`upg.${p.item}.name`) ? t(`upg.${p.item}.name`) : p.item;
  else if (entry.k === 'hire') p.staff = has(`staff.${p.staff}.name`) ? t(`staff.${p.staff}.name`) : p.staff;
  else if (entry.k === 'kitUnlocked')
    p.kit = has(`lk.kit.${p.kit}`)
      ? t(`lk.kit.${p.kit}`)
      : has(`locker.${p.kit}`)
        ? t(`locker.${p.kit}`)
        : p.kit;
  else if (entry.k === 'adjustTactic' || entry.k === 'adviceTactic')
    p.tactic = has(`tactic.${p.tactic}`) ? t(`tactic.${p.tactic}`) : p.tactic;
  else if (entry.k === 'adjustPace' || entry.k === 'advicePace')
    p.pace = has(`pace.${p.pace}`) ? t(`pace.${p.pace}`) : p.pace;
  else if (entry.k === 'result') {
    p.outcome = up(t(p.won ? 'log.win' : 'log.loss'));
    p.reason = t(p.scouted ? 'log.reasonWithScouting' : 'log.reason', p);
  }
  // another sport's film study names its opponent (engine.js scout): it has no styles to reveal
  if (entry.k === 'scout' && p.opp) return t('log.scoutOpp', p);
  return t(`log.${entry.k}`, p) + (entry.k === 'train' && p.perfect ? ` · ${t('log.perfectBonus')}` : '');
}
export const reasonText = result =>
  result.forfeit
    ? t('result.forfeitWhy', {
        n: result.forfeit.eligible,
        of: forfeitRoster(result.forfeit),
        need: result.forfeit.need ?? MIN_PLAYERS, // another sport's carries its own (src/sports/season.js)
        opp: result.opponent,
      })
    : result.why
      ? t(result.why.scouted ? 'log.reasonWithScouting' : 'log.reason', result.why)
      : result.reason;
// The live play-by-play feed, one line per stored line. feedMeta says what each line is; saves from before it existed show their stored text.
// hold ({n, team}): that possession's play is told without its free throws (they are still to come in the gym:
// ui/views/playFeed.js).
export function feedLines(match, hold = null) {
  const aligned = Array.isArray(match.feedMeta) && match.feedMeta.length === match.feed.length;
  return match.feed.map((line, i) => {
    const meta = aligned ? match.feedMeta[i] : null;
    if (!meta) return line;
    if (meta.t === 's')
      return has(`sub.${meta.k}`)
        ? `${up(t(meta.k === 'oppOut' ? 'game.visitors' : 'game.kangs'))} · ${t(`sub.${meta.k}`, meta)}`
        : line;
    if (meta.t === 't')
      return has(`timeout.feed.${meta.m}`)
        ? `${up(t('timeout.feedPrefix'))} · ${t(`timeout.feed.${meta.m}`)}`
        : line;
    const play = match.events[meta.n - 1]?.plays?.[meta.team === 'home' ? 0 : 1],
      told =
        play?.ft && hold && hold.n === meta.n && hold.team === meta.team
          ? { ...play, points: fieldGoal(play), ft: undefined }
          : play;
    return play
      ? `${up(t(meta.team === 'home' ? 'game.kangs' : 'game.visitors'))} · ${commentaryText(told)}`
      : line;
  });
}
