// What a screen remembers about the season on show that is not in its save: the team the Real Kangs data page was
// left on (null: the one being coached), whose loadout Gear shows (null: the first player) and Gear's filter. It
// belongs to one season, so store.js setState() starts it fresh whenever the save is replaced (a new season, an
// imported file, the judge demo in and out): a new C-Team season never opens Data on the Varsity the last one looked
// at. No imports, so node's tests run it.
const fresh = () => ({ dataLevel: null, gearPlayer: null, gearFilter: 'all' });
export const perSeason = fresh();
export const resetPerSeason = () => void Object.assign(perSeason, fresh());
