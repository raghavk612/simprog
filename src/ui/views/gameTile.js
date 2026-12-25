// The state-coded game tile, as markup only (no DOM): one slanted plate for one game, shared by the Journal's strip
// and the Bracket's climb (css/season.css .gt). Its detail follows its state (seasonModel.js TILE_STATES): a played
// game shows W or L, the score and the crest; the next one is gold and wide, with its date and time; one still to
// come shows its date and home or away only; one the season never reached says so in grey ('out') or as an outline
// ('missed'). A forfeit is a loss that says it is one. A played tile is a button that opens the game's result, as
// its row in the decision trail does ("Replay", "See why" for a forfeit, or "Result" for another sport's game, which
// has no replay); the others are not controls.
// Every tile carries data-game (the game's index), by which seasonLink.js lights its row in the trail.
import { t, formatDay, formatNumber } from '../../i18n/index.js';
import { crestText, opponentLogo } from '../../logos.js';
import { esc, html } from '../html.js';
import { CHECK } from './buyPlate.js';
import { crestHtml } from './crest.js';

const PLAYED = ['won', 'lost'];
export const isPlayed = tile => PLAYED.includes(tile.state);
// "61–50", the Kangs' score first.
export const scoreText = score => `${formatNumber(score.for)}–${formatNumber(score.against)}`;
// A level playoff match decided by kicks from the mark (another sport's result's `shootout`, { us, them }): "5–4 on
// penalty kicks", said wherever its result is shown, so a win on a level score is never left unexplained.
export const shootoutText = kicks =>
  t('result.shootout', { score: scoreText({ for: kicks.us, against: kicks.them }) });
// What a played game's control says: a forfeit has nothing to replay, and nor has a game whose result is a card with
// no replay (`replay: false`: another sport's), which opens as its result.
export const openWord = tile =>
  t(tile.forfeit ? 'journal.why' : tile.replay === false ? 'sportScreens.openResult' : 'journal.replay');

// The W or L, with the word for a screen reader, then the score. A level game (`tile.level`: another sport's draw or
// tie, seasonModel.js) has its own letter and word; one settled on kicks (`tile.shootout`) says so after its score.
export const resultHtml = tile => {
  const won = tile.state === 'won',
    letter = tile.level?.letter ?? (won ? 'journal.col.w' : 'journal.col.l'),
    word = tile.level?.word ?? (won ? 'result.win' : 'result.loss');
  return html`
    <span class="gt-res">
      <b class="gt-wl sn-i" aria-hidden="true">${t(letter)}</b><span class="sr-only">${t(word)} </span><span class="gt-score sn-i">${scoreText(tile.score)}</span>${tile.forfeit ? `<span class="gt-tag sn-l">${t('journal.forfeit')}</span>` : ''}${tile.shootout ? `<span class="gt-tag gt-pk sn-l" aria-hidden="true">${t('result.pkShort', { score: scoreText({ for: tile.shootout.us, against: tile.shootout.them }) })}</span><span class="sr-only"> ${shootoutText(tile.shootout)}</span>` : ''}
    </span>`;
};
const where = tile =>
  `<span class="gt-where sn-l">${t(tile.home ? 'game.homeGame' : 'game.awayGame')}</span>`;

// What the state adds under the opponent.
function detail(tile, { check, go }) {
  switch (tile.state) {
    case 'won':
    case 'lost':
      return html`
        ${resultHtml(tile)}${check && tile.state === 'won' ? `<span class="gt-check">${CHECK}</span>` : ''}<span class="gt-go sn-l${go ? '' : ' sr-only'}">${openWord(tile)}</span>`;
    case 'next':
      return html`
        <span class="gt-flag sn-i">${t('bracket.status.next')}</span><span class="gt-meta">${where(tile)}<span class="gt-date">${esc(formatDay(tile.date))}${tile.time ? ` · ${esc(tile.time)}` : ''}</span></span>`;
    case 'upcoming':
      return `<span class="gt-meta">${where(tile)}<span class="gt-date">${esc(formatDay(tile.date))}</span></span>`;
    default:
      return `<span class="gt-word sn-l">${t(`bracket.status.${tile.state}`)}</span>`;
  }
}

// One tile, a list item. `tile` is seasonModel's; `lead` is its big italic figure (the game's number, a round's),
// `said` what that figure means in words ("Game 3", "Semifinal"), `kicker` a small label shown over the opponent (a
// round's name), `check` a gold check on a win and `go` the word for what pressing a played tile opens (the climb
// shows both; on the strip the word is the screen reader's, since the trail's row has the button), and `cls` and
// `attrs` the page's own.
export function tileHtml(tile, { lead, said, kicker = '', check = false, go = false, cls = '', attrs = '' }) {
  const played = isPlayed(tile),
    face = played
      ? `button class="gt-face" data-action="result" data-index="${tile.index}"`
      : 'div class="gt-face"';
  return html`
    <li class="gt gt-${tile.state}${tile.level ? ' gt-level' : ''}${tile.forfeit ? ' gt-forfeit' : ''}${cls ? ` ${cls}` : ''}" data-state="${tile.state}" data-game="${tile.index}"${attrs ? ` ${attrs}` : ''}>
      <${face}>
        <span class="gt-lead sn-i" aria-hidden="true">${esc(lead)}</span>${
          kicker
            ? `<span class="gt-k sn-l">${esc(kicker)}</span>`
            : `<span class="sr-only">${esc(said)} </span>`
        }
        <span class="gt-team">${crestHtml('gt', { logo: opponentLogo(tile.opponent), letters: crestText(tile.opponent) })}<b class="gt-opp sn-i">${esc(tile.opponent)}</b></span>
        ${detail(tile, { check, go })}
      </${played ? 'button' : 'div'}>
    </li>`;
}
