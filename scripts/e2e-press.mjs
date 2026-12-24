// The press room after a football or soccer game, for the e2e scenarios (scripts/e2e/footballSeason.mjs,
// soccerSeason.mjs): every question it asks is answered by its first plate and checked, not only the first. The first
// is always how the game went (src/sports/press.js opening) and names nobody; the second is the game's story (a
// player, a figure), so a check of the first alone would prove little.

const FIRST_MS = 3000; // the press room's opening, once the results dialog closes
const SETTLE_MS = 600; // an answer kept and the next question drawn
const MOST = 5; // the most questions a press room asks (src/sports/press.js FINAL_EXTRA)

// The question showing, answered by its first plate: which it is (its sport's own, in its sport's words, its
// placeholders filled, the player it is about), and whether the answer is kept. Null when none shows within `wait` ms.
async function answerOne(page, sport, wait) {
  const open = await page
    .waitForSelector('#modal[open] [data-action="pick-press"]', { timeout: wait })
    .catch(() => null);
  if (!open) return null;
  const asked = await page.evaluate(async sport => {
    const { state } = await import('/src/ui/store.js');
    const { QUESTIONS } = await import(`/src/sports/${sport}/press.js`);
    const { pressWords } = await import('/src/press.js');
    const i = state.press.questions.findIndex(q => !q.answer),
      q = state.press.questions[i],
      plate = document.querySelector('#modal[open] [data-action="pick-press"]:not([disabled])');
    return {
      i,
      id: q.id,
      pid: q.params?.pid ?? null,
      name: q.params?.name ?? null,
      ours: QUESTIONS.some(x => x.id === q.id),
      words: pressWords(state),
      text: document.querySelector('#modal[open] .inbox-text')?.textContent.trim() ?? '',
      answer: plate?.dataset.a ?? null,
    };
  }, sport);
  await page.click('#modal [data-action="pick-press"]:not([disabled]) >> nth=0');
  await page.waitForTimeout(SETTLE_MS);
  asked.kept = await page.evaluate(
    async i => (await import('/src/ui/store.js')).state.press.questions[i]?.answer ?? null,
    asked.i,
  );
  return asked;
}

/** Every question of the press room that is open or opening, each answered by its first plate, in order; the room's
    summary is left open. */
export async function answerPress(page, sport) {
  const all = [];
  for (let k = 0; k < MOST; k++) {
    const asked = await answerOne(page, sport, k ? SETTLE_MS : FIRST_MS);
    if (!asked) break;
    all.push(asked);
  }
  return all;
}

/** What answerPress saw, checked: at least the two questions the dialog asks, and each one its sport's own, in its
    words, its placeholders filled, naming the player it is about (a question that names a player by id must show his
    name), with its answer kept. */
export function checkPress(h, all, sport) {
  h.check(
    all.length >= 2,
    `the press room asks how it went and about the game (${all.map(a => a.id).join(', ') || 'nothing'})`,
  );
  for (const asked of all) {
    h.check(
      asked.ours && asked.words === `${sport}.press`,
      `${asked.id} is ${sport}’s question (${asked.words})`,
    );
    h.check(
      asked.text.length > 10 && !/\{\{|tired late|held them to/i.test(asked.text),
      `${asked.id} is in ${sport}’s words, its placeholders filled (“${asked.text}”)`,
    );
    h.check(
      (asked.pid === null || !!asked.name) && (!asked.name || asked.text.includes(asked.name)),
      `${asked.id} names ${asked.name ?? 'nobody'}${asked.pid === null ? '' : ` (player ${asked.pid})`}`,
    );
    h.check(asked.kept === asked.answer, `${asked.id}: the answer is kept (${asked.answer} → ${asked.kept})`);
  }
}
