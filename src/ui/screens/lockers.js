// The Locker room (Team): the team's mood as a broadcast strip, then a locker per player, which opens his profile.
// src/locker.js builds both from the save; the strip carries the page's drawing.
import { t } from '../../i18n/index.js';
import { lockerBody } from '../../locker.js';
import { state } from '../store.js';
import { header } from '../markup.js';
import { avatar } from '../avatar.js';
import { drawing } from '../drawings/index.js';

export function lockers() {
  const body = lockerBody({ state, avatar, part: 'lockers', art: drawing('pages', 'locker') });
  return `${header(t('nav.lockers'), t('hub.line.lockers'))}${body}`;
}
