// Scenarios for Simplified interface (Settings → Accessibility; a11y.css .a11y-simple): a shared panel (.card,
// plates.css) is drawn on its ::before and ::after with two cut corners, so nothing may paint the panel's own box. A box
// background shows in the clipped corners as two triangles (a11y.css once gave .a11y-simple .card --panel-2). Each game
// page that is made of panels is opened with Simplified on; every panel's box stays clear and its plate still has its
// cut. A shot of each, laptop and phone, is in ui-shots/simplified/ to look at.

import fs from 'node:fs';

const OUT = new URL('../../ui-shots/simplified/', import.meta.url).pathname;
const LAPTOP = [1440, 900];
const PHONE = [390, 844];
const SIMPLE = { simplifiedUI: true, graphics: 'medium' };
const VIEWS = ['season', 'bracket', 'gear', 'data', 'game']; // the pages made of shared panels (Journal, Bracket, Gear, Data, Game day)

// Every panel on the page: whether its own box paints anything, and whether its plate still has the cut corners.
function panelsNow() {
  const clear = c => /rgba\(0, 0, 0, 0\)|transparent/.test(c);
  return [...document.querySelectorAll('#app .card')]
    .filter(el => el.checkVisibility() && el.getBoundingClientRect().width > 1)
    .map(el => {
      const box = getComputedStyle(el),
        plate = getComputedStyle(el, '::after');
      return {
        name: `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`,
        boxClear: clear(box.backgroundColor) && box.backgroundImage === 'none',
        background: box.backgroundColor,
        cut: plate.clipPath !== 'none',
      };
    });
}

export const scenarios = [LAPTOP, PHONE].flatMap(viewport =>
  VIEWS.map(view => ({
    name: `simplified: on ${view} at ${viewport.join('×')} a panel's cut corners show the page, not a grey box`,
    viewport,
    save: 'mid',
    settings: SIMPLE,
    touch: viewport === PHONE,
    run: async (page, h) => {
      h.check(
        await page.evaluate(() => document.documentElement.classList.contains('a11y-simple')),
        'Simplified is on',
      );
      h.check(await h.open(view), `${view} opens`);
      await h.idle();
      const panels = await page.evaluate(panelsNow);
      h.check(panels.length > 0, `the page has panels (${panels.length})`);
      const painted = panels.filter(p => !p.boxClear);
      h.check(
        !painted.length,
        `no panel paints its own box (${painted.map(p => `${p.name} ${p.background}`)})`,
      );
      const uncut = panels.filter(p => !p.cut);
      h.check(!uncut.length, `every panel keeps its cut corners (${uncut.map(p => p.name)})`);
      fs.mkdirSync(OUT, { recursive: true });
      await page.screenshot({
        path: `${OUT}${view}-${viewport.join('x')}.png`,
        fullPage: viewport === PHONE,
      });
    },
  })),
);
