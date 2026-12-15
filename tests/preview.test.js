// The hover preview's helper (src/ui/preview.js): a card's pending effect, read from its data-pv attribute and written
// into spans the page already holds. It never touches the save, so the tests need only a stand-in for the elements.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PV,
  ghostClip,
  packPreview,
  parsePreview,
  toneOf,
  showPreview,
  clearPreview,
  bindPreview,
} from '../src/ui/preview.js';

// Just enough of an element: attributes, text, an inline style and a parent.
function el(attrs = {}, kids = []) {
  const style = {},
    node = {
      attrs: { ...attrs },
      kids,
      parent: null,
      textContent: attrs.text ?? '',
      style: {
        setProperty: (k, v) => (style[k] = v),
        removeProperty: k => delete style[k],
        get: k => style[k],
      },
      getAttribute: k => (k in node.attrs ? node.attrs[k] : null),
      setAttribute: (k, v) => (node.attrs[k] = String(v)),
      removeAttribute: k => delete node.attrs[k],
      hasAttribute: k => k in node.attrs,
      // whether the browser would draw its focus ring: the keyboard's focus, not the one a press leaves behind
      keyboard: true,
      matches: sel => sel === ':focus-visible' && node.keyboard,
      contains: other => {
        for (let n = other; n; n = n.parent) if (n === node) return true;
        return false;
      },
      // the two selectors the helper uses: [attr] below this element, and the nearest [attr] at or above it
      querySelectorAll: sel => {
        const attr = /^\[([\w-]+)\]$/.exec(sel)[1],
          out = [],
          walk = n => n.kids.forEach(k => (attr in k.attrs && out.push(k), walk(k)));
        walk(node);
        return out;
      },
      closest: sel => {
        const attr = /^\[([\w-]+)\]$/.exec(sel)[1];
        for (let n = node; n; n = n.parent) if (attr in n.attrs) return n;
        return null;
      },
    };
  delete node.attrs.text;
  kids.forEach(k => (k.parent = node));
  return node;
}
// A page: one scope with a card that carries a preview, a card without one, and three slots.
function board() {
  const skill = el({ [PV.slot]: 'skill' }),
    energy = el({ [PV.slot]: 'energy', [PV.rest]: '−6', text: '−6' }),
    ghost = el({ [PV.slot]: 'bar', [PV.as]: 'clip-path' }),
    card = el({ [PV.src]: packPreview({ skill: '+3', energy: '−10', bar: 'inset(0 24% 0 62%)' }) }, [el()]),
    plain = el({}),
    scope = el({ [PV.scope]: '' }, [skill, energy, ghost, card, plain]);
  return { scope, skill, energy, ghost, card, plain };
}

test('a preview packs into one attribute and reads back; anything else reads as nothing', () => {
  const raw = packPreview({ skill: '+3', gpa: '−0.03', none: '', zero: null });
  assert.deepEqual(parsePreview(raw), { skill: '+3', gpa: '−0.03' });
  for (const bad of ['', null, undefined, 'nope', '[1,2]', '{"a":{"b":1}}', '{"a":3}'])
    assert.equal(parsePreview(bad), null, String(bad));
  assert.equal(packPreview({}), '', 'nothing to preview is no attribute value');
});
test('the tone is the sign the text starts with', () => {
  assert.equal(toneOf('+3'), 'up');
  assert.equal(toneOf('−10'), 'down');
  assert.equal(toneOf('-10 energy'), 'down');
  assert.equal(toneOf('Their shots −3.5 pp'), '');
  assert.equal(toneOf(''), '');
});
test('showing writes each slot the card names, marks it and the scope, and leaves the others at rest', () => {
  const b = board();
  assert.equal(showPreview(b.scope, parsePreview(b.card.getAttribute(PV.src))), 3);
  assert.equal(b.skill.textContent, '+3');
  assert.equal(b.skill.getAttribute(PV.tone), 'up');
  assert.equal(b.energy.textContent, '−10');
  assert.equal(b.energy.getAttribute(PV.tone), 'down');
  assert.ok(b.energy.hasAttribute(PV.on));
  assert.equal(
    b.ghost.style.get('clip-path'),
    'inset(0 24% 0 62%)',
    'a style slot takes the value as that property',
  );
  assert.equal(b.ghost.textContent, '', 'and no text');
  assert.ok(b.scope.hasAttribute(PV.live));
  // a card that names only one slot: the others go back to what they show at rest
  showPreview(b.scope, { skill: '+1' });
  assert.equal(b.skill.textContent, '+1');
  assert.equal(b.energy.textContent, '−6');
  assert.ok(!b.energy.hasAttribute(PV.on));
  assert.equal(b.ghost.style.get('clip-path'), undefined);
});
test('clearing puts every slot back to its rest value, or empties it, and unmarks the scope', () => {
  const b = board();
  showPreview(b.scope, { skill: '+3', energy: '−10', bar: 'inset(0 24% 0 62%)' });
  clearPreview(b.scope);
  assert.equal(b.skill.textContent, '');
  assert.equal(b.energy.textContent, '−6', 'the rest value is back');
  assert.equal(b.energy.getAttribute(PV.tone), 'down', 'with its own tone');
  assert.ok(!b.skill.hasAttribute(PV.tone));
  assert.ok(!b.skill.hasAttribute(PV.on) && !b.energy.hasAttribute(PV.on));
  assert.equal(b.ghost.style.get('clip-path'), undefined);
  assert.ok(!b.scope.hasAttribute(PV.live));
  assert.equal(showPreview(b.scope, null), 0, 'nothing to show clears too');
});
test('bound to a page: pointing at or focusing a card shows its preview, leaving it clears, a finger shows none', () => {
  const b = board(),
    heard = {},
    root = {
      addEventListener: (type, fn) => (heard[type] = fn),
      removeEventListener: type => delete heard[type],
    };
  const off = bindPreview(root);
  assert.deepEqual(Object.keys(heard).sort(), ['focusin', 'focusout', 'pointerout', 'pointerover']);
  const inside = b.card.kids[0];
  heard.pointerover({ target: inside, pointerType: 'mouse' });
  assert.equal(b.skill.textContent, '+3', 'from a child of the card');
  heard.pointerout({ target: inside, relatedTarget: b.card, pointerType: 'mouse' });
  assert.equal(b.skill.textContent, '+3', 'moving inside the card keeps it');
  heard.pointerout({ target: b.card, relatedTarget: b.plain, pointerType: 'mouse' });
  assert.equal(b.skill.textContent, '', 'leaving clears it');
  heard.pointerover({ target: inside, pointerType: 'touch' });
  assert.equal(b.skill.textContent, '', 'a tap previews nothing: the press itself follows');
  // focus that is not the keyboard's (a mouse or a finger pressed, or the page moved it after a press) previews nothing
  b.card.keyboard = false;
  heard.focusin({ target: b.card });
  assert.equal(b.energy.textContent, '−6', 'a press’s focus shows no preview');
  assert.ok(!b.scope.hasAttribute('data-pv-live'));
  heard.focusout({ target: b.card, relatedTarget: null });
  b.card.keyboard = true;
  heard.focusin({ target: b.card });
  assert.equal(b.energy.textContent, '−10');
  heard.pointerover({ target: b.plain, pointerType: 'mouse' });
  assert.equal(b.energy.textContent, '−10', 'a card without a preview under the pointer changes nothing');
  heard.focusout({ target: b.card, relatedTarget: null });
  assert.equal(b.energy.textContent, '−6');
  off();
  assert.deepEqual(Object.keys(heard), []);
});
test('a bar’s pending piece is a clip of the full strip, either way round and never past its ends', () => {
  assert.equal(ghostClip(62, 76), 'inset(0 24% 0 62%)');
  assert.equal(ghostClip(76, 62), 'inset(0 24% 0 62%)');
  assert.equal(ghostClip(95, 120), 'inset(0 0% 0 95%)');
  assert.equal(ghostClip(4, -10), 'inset(0 96% 0 0%)');
  assert.equal(ghostClip(1, 2, 4), 'inset(0 50% 0 25%)');
});
