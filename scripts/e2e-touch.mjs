// A phone's way to a page by touch, for the e2e scenarios (scripts/e2e/*.mjs): each panel pressed with a finger, as a
// person goes (Home's Team panel, then the Team hub's Roster panel), and its screen change played to its end (shell.js
// goByHand keeps data-screen on <html> while it plays). Returns what the browser reported on the way as a ResizeObserver
// loop ("ResizeObserver loop completed with undelivered notifications", which Safari's engine gives as a script error):
// a callback that changed the size of a box whose own size that frame had not been told yet. The list goes on filling
// after the return, so a scenario reads it once it has done all it does there.
const RESIZE_LOOP = /ResizeObserver loop/;

export async function tapThrough(page, views) {
  const loops = [];
  page.on('pageerror', e => {
    if (RESIZE_LOOP.test(e.message)) loops.push(e.message);
  });
  for (const view of views) {
    await page.locator(`#app .gp-panel[data-view="${view}"]`).tap();
    await page.waitForFunction(
      v => document.body.dataset.view === v && !document.documentElement.dataset.screen,
      view,
    );
  }
  return loops;
}
