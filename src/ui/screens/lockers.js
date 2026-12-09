// The Locker room (Team): the room itself behind the page, the team's mood board, then a locker per player, which opens
// his profile. src/locker.js builds the board and the lockers from the save; views/lockerScene.js draws the room.
import { t } from '../../i18n/index.js';
import { lockerBody } from '../../locker.js';
import { state } from '../store.js';
import { header } from '../markup.js';
import { avatar } from '../avatar.js';
import { lockerSceneHtml } from '../views/lockerScene.js';

export function lockers() {
  const body = lockerBody({ state, avatar, part: 'lockers', art: lockerSceneHtml(import.meta.env.BASE_URL) });
  return `${header(t('nav.lockers'), t('hub.line.lockers'))}${body}`;
}
