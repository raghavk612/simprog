// Focus as the keyboard gives it, for the e2e scenarios (scripts/e2e/*.mjs): a key first, so the browser knows the
// keyboard is in use and draws the ring, then the element. Focus that follows a click or a tap is not the keyboard's
// (:focus-visible), and previews and lights nothing. Returns whether the element then shows the keyboard's focus, so
// a scenario can check that it does.
export async function keyboardFocus(page, sel) {
  await page.keyboard.press('Tab');
  await page.focus(sel);
  return page.evaluate(q => document.querySelector(q).matches(':focus-visible'), sel);
}
