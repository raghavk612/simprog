// Scenarios for the Locker room's room in each sport (src/ui/views/lockerScene.js): the plate behind the page is the
// sport's own render of the room, with its ball in the trophy case. The case shows left of the page on a wide window
// (1920 × 1080, or Safari at 85% on a laptop), which is where a football or soccer save used to show two basketballs.
// And the mood board's flags (src/locker.js) tell apart two players of the squad who share a surname.
import { buildSportSaves } from '../fixtures.mjs';
import { sportById } from '../../src/sports/index.js';

const WIDE = [1920, 1080],
  PHONE = [390, 844];
const root = new URL('../..', import.meta.url).pathname;
// The balls in the trophy case, in the plate's own pixels (scripts/art/locker-room.html): its bay between the posts.
const CASE = { left: 356, right: 569, top: 400, bottom: 530 };
const VIEW = 'lockers';

// The plate as the page drew it: its file, whether it loaded at its own size, and where the case's balls fall.
const plateNow = page =>
  page.evaluate(async box => {
    const img = document.querySelector('#app .lr-plate');
    if (!img) return null;
    await img.decode().catch(() => {});
    const r = img.getBoundingClientRect(),
      sx = r.width / img.width,
      sy = r.height / img.height;
    return {
      file: new URL(img.currentSrc).pathname.split('/').pop(),
      loaded: img.complete && img.naturalWidth === img.width && img.naturalHeight === img.height,
      plates: document.querySelectorAll('#app .lr-plate').length,
      caseInView:
        r.left + box.left * sx >= 0 &&
        r.left + box.right * sx <= innerWidth &&
        r.top + box.top * sy >= 0 &&
        r.top + box.bottom * sy <= innerHeight,
    };
  }, CASE);

async function check(page, h, file) {
  h.check(await h.open(VIEW), 'the Locker room did not open');
  const plate = await plateNow(page);
  if (!h.check(plate, 'the Locker room has no room behind it')) return;
  h.check(plate.file === file, `the room is ${plate.file}, not ${file}`);
  h.check(plate.loaded, `${plate.file} did not load at the room's size`);
  h.check(plate.plates === 1, `${plate.plates} plates are drawn`);
  h.check(
    plate.caseInView,
    'the trophy case is out of view on a 1920 px window: this scenario looks at nothing',
  );
}

// Opens the sport's mid-season save from the title screen, as `change` gives it.
async function enter(page, sport, change = save => save) {
  const save = change(buildSportSaves(root, sport).mid);
  await page.evaluate(
    ([key, s, id]) => {
      localStorage.setItem(key, s);
      localStorage.setItem('kangs-sport', id);
    },
    [sportById(sport).saveKey, JSON.stringify(save), sport],
  );
  await page.reload();
  await page.click('[data-action="continue"]');
  await page.waitForFunction(() => document.body.dataset.view && document.body.dataset.view !== 'landing');
}
const other = sport => ({
  name: `sport locker: ${sport}’s Locker room is its own room on a wide window, its ball in the trophy case`,
  viewport: WIDE,
  at: 'title',
  run: async (page, h) => {
    await enter(page, sport);
    await check(page, h, `locker-room-${sport}.webp`);
  },
});

// Two players of the squad who share a surname, both hurt, and every other surname a player's own.
const twoHurtSatos = save => ({
  ...save,
  players: save.players.map((p, i) =>
    i < 2 ? { ...p, name: ['Wyatt Sato', 'Amari Sato'][i], injury: 2 } : { ...p, name: `Kai Player${i}` },
  ),
});

export const scenarios = [
  other('football'),
  other('soccer'),
  // A production check read "Injured Pham" for one of two Phams on football's board.
  {
    name: 'sport locker: on a phone, football’s mood board tells apart two hurt players who share a surname',
    viewport: PHONE,
    touch: true,
    at: 'title',
    run: async (page, h) => {
      await enter(page, 'football', twoHurtSatos);
      h.check(await h.open(VIEW), 'the Locker room did not open');
      const hurt = await page.evaluate(() =>
        [...document.querySelectorAll('#app .lr-flags li.injured > span')].map(s => s.textContent.trim()),
      );
      h.check(
        hurt.includes('W. Sato') && hurt.includes('A. Sato') && !hurt.includes('Sato'),
        `the injured flag names ${hurt.join(', ')}`,
      );
    },
  },
  {
    name: 'sport locker: basketball’s Locker room keeps its own room',
    viewport: WIDE,
    save: 'mid',
    run: (page, h) => check(page, h, 'locker-room.webp'),
  },
];
