// The season as a file: Export (Settings, end of season) downloads it, Import (title screen) loads one back.
import * as E from '../engine.js';
import { t } from '../i18n/index.js';
import { play } from '../audio.js';
import { state, save, setState } from './store.js';
import { go } from './shell.js';
import { confirmDialog } from './dialogs.js';
import { notify, announceKits } from './toast.js';
import { DEFAULT_SPORT, sportById, sportOf } from '../sports/index.js';
import { preloadSport } from '../sports/load.js';
import { pageSport, importProblem } from '../sports/saves.js';

const sportName = id => t(sportById(id).labelKey);

export function exportSeason() {
  play('confirm');
  const blob = new Blob([E.exportJson(state)], { type: 'application/json' }),
    url = URL.createObjectURL(blob),
    link = document.createElement('a');
  link.href = url;
  link.download = 'kangs-season.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  notify(t('notify.exported'), { type: 'success', title: t('toast.exportedTitle') });
}
// The file is checked (size, then its sport and the sport's own validator: src/sports/saves.js importProblem) before it replaces
// the open season, which asks first. The file's sport is fetched first when its code is not in yet (a page plays one
// sport and downloads another's only when needed: src/sports/load.js). Jerseys earned on the way in are basketball's.
export function importSeason() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,application/json';
  input.hidden = true;
  document.body.append(input);
  input.oncancel = () => input.remove();
  input.onchange = async () => {
    try {
      if (input.files[0].size > 2e6) throw Error(t('notify.tooLarge'));
      const s = JSON.parse(await input.files[0].text());
      await preloadSport(sportOf(s));
      const sport = pageSport(),
        refused = importProblem(s, sport);
      if (refused?.sport)
        throw Error(t('notify.wrongSport', { file: sportName(refused.sport), current: sportName(sport) }));
      if (refused) throw Error(t('notify.badSave'));
      if (state && !(await confirmDialog(t('confirm.import'), { yes: t('confirm.importYes'), danger: true })))
        return;
      setState(s);
      const early = sport === DEFAULT_SPORT ? E.updateKits(state) : [];
      save();
      go('home');
      announceKits(early);
    } catch (err) {
      notify(err.message, { type: 'error', title: t('toast.importFailed') });
      play('error');
    } finally {
      input.remove();
    }
  };
  input.click();
}
