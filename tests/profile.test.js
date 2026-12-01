// The player profile's view: the ratings hexagon, the team's averages, the figures and the markup.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as E from '../src/engine.js';
import { t } from '../src/i18n/index.js';
import { arc } from '../src/arcs.js';
import { flipOrder } from '../src/ui/views/court.js';
import {
  HEX_AXES,
  NAME_MAX,
  hexPoints,
  teamAverages,
  profileFigures,
  profileHtml,
} from '../src/ui/views/profile.js';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/kangs.json', import.meta.url), 'utf8'));
const GAMES_PLAYED = 4;
const season = () => {
  const s = E.createGame(data, 'Profile', 'standard', 7);
  E.autoLineup(s);
  return s;
};
const played = () => E.playTo(season(), GAMES_PLAYED);
const avatar = p => `<svg data-portrait="${p.id}"></svg>`;
const markup = (s, p) => {
  const order = flipOrder(s);
  return profileHtml(p, { state: s, avatar }, { index: order.indexOf(p.id), total: order.length });
};
const mean = values => values.reduce((sum, v) => sum + v, 0) / values.length;
const near = (a, b) => Math.abs(a - b) < 1e-9;

test('the hexagon’s first axis points up and a full value reaches the rim', () => {
  assert.ok(hexPoints([99, 0, 0, 0, 0, 0]).startsWith('120,21 '));
  assert.equal(hexPoints([0, 0, 0, 0, 0, 0]), Array(6).fill('120,120').join(' '));
  // the axes go clockwise from the top: the second is up and to the right, the fourth straight down
  const points = hexPoints([100, 100, 100, 100, 100, 100]).split(' ');
  assert.deepEqual(points, ['120,20', '206.6,70', '206.6,170', '120,220', '33.4,170', '33.4,70']);
  assert.ok(hexPoints([50, 0, 0, 0, 0, 0], { r: 40, cx: 50, cy: 60 }).startsWith('50,40 '));
});
test('team averages are the roster’s means on the six axes', () => {
  const s = season(),
    avg = teamAverages(s);
  assert.deepEqual(HEX_AXES, ['ins', 'mid', 'tpt', 'perd', 'insd', 'energy']);
  assert.equal(avg.length, HEX_AXES.length);
  HEX_AXES.forEach((axis, i) => {
    const want = mean(s.players.map(p => (axis === 'energy' ? p.energy : E.ratings(p)[axis])));
    assert.ok(near(avg[i], want), `${axis}: ${avg[i]} is not ${want}`);
  });
  assert.deepEqual(teamAverages({ players: [] }), [0, 0, 0, 0, 0, 0]);
});
test('figures are estimated until games are played', () => {
  const s = season(),
    before = profileFigures(s, s.players[0]);
  assert.equal(before.est, true);
  assert.deepEqual(
    before.tiles.map(tile => tile.k),
    ['ppg', 'rpg', 'apg', 'spg', 'bpg', 'fgp'],
  );
  assert.ok(markup(s, s.players[0]).includes(t('pf.est')));

  const later = played(),
    p = later.players.find(x => x.games > 0),
    after = profileFigures(later, p),
    line = E.perGame(p);
  assert.equal(after.est, false);
  assert.deepEqual(
    after.tiles.map(tile => tile.v),
    [line.ppg, line.rpg, line.apg, line.spg, line.bpg, line.fgp],
  );
  const html = markup(later, p);
  assert.ok(!html.includes(t('pf.est')), 'no estimate note once he has played');
  assert.ok(html.includes(t(p.games === 1 ? 'rv.seasonOne' : 'rv.seasonN', { n: p.games })));
});
test('the injury risk reads low, elevated or injured', () => {
  const s = season(),
    [fresh, tired, hurt] = s.players;
  fresh.energy = 80;
  tired.energy = 44;
  hurt.energy = 80;
  hurt.injury = 2;
  assert.equal(profileFigures(s, fresh).risk, 'low');
  assert.equal(profileFigures(s, tired).risk, 'high');
  assert.equal(profileFigures(s, hurt).risk, 'injured');
  tired.injury = 1;
  assert.equal(profileFigures(s, tired).risk, 'injured', 'injured comes before tired');
  const word = (p, key) => new RegExp(`class="pf-risk pf-risk-\\w+"[^]*?<b>${t(key)}</b>`).test(markup(s, p));
  assert.ok(word(fresh, 'profile.riskLow'), 'low');
  assert.ok(word(hurt, 'status.injured'), 'injured');
  tired.injury = 0;
  assert.ok(word(tired, 'profile.riskHigh'), 'elevated');
});
test('the captain chip shows only when the team has a captain', () => {
  const s = season(),
    [first, second] = s.players;
  s.captain = null;
  assert.ok(
    s.players.every(p => !markup(s, p).includes('pf-cap')),
    'no captain, no chip',
  );
  s.captain = first.id;
  assert.ok(markup(s, first).includes(`pf-cap">${t('captain.badge')}`));
  assert.ok(!markup(s, second).includes('pf-cap'));
  // "Make captain" is offered for everyone but the captain, and Release for all
  assert.ok(!markup(s, first).includes('data-action="lk-captain"'));
  assert.match(markup(s, second), /class="secondary" data-action="lk-captain"/);
  for (const p of [first, second]) assert.ok(markup(s, p).includes('data-action="release"'));
});
test('the name field keeps the 36-character limit', () => {
  const s = season(),
    p = s.players[0];
  p.name = 'Ada "Ace" <Lovelace>';
  const html = markup(s, p),
    form = /<form id="rename-form"[^>]*>/.exec(html)?.[0] ?? '',
    field = /<input id="rename"[^>]*>/.exec(html)?.[0] ?? '';
  assert.equal(NAME_MAX, 36);
  assert.ok(form.includes(`data-id="${p.id}"`), form);
  assert.ok(field.includes('name="name"') && field.includes('maxlength="36"'), field);
  assert.ok(field.includes('value="Ada &quot;Ace&quot; &lt;Lovelace&gt;"'), 'the name is escaped');
  assert.ok(
    field.includes(`aria-label="${t('pf.rename', { name: 'Ada &quot;Ace&quot; &lt;Lovelace&gt;' })}"`),
  );
  assert.ok(!field.includes('readonly'), 'it can be renamed between games');
  E.endBreak(s);
  E.startMatch(s);
  assert.ok(/<input id="rename"[^>]*readonly/.test(markup(s, p)), 'and not during a live game');
});
test('before any game the arc shows its empty state', () => {
  const s = season(),
    before = markup(s, s.players[0]);
  assert.ok(before.includes(t('arc.none')));
  assert.ok(!before.includes('<polyline'), 'no invented curve');

  const later = played(),
    p = later.players.find(x => arc(x).show),
    after = markup(later, p),
    a = arc(p);
  assert.ok(!after.includes(t('arc.none')));
  assert.match(after, /<polyline[^>]* points="[\d., ]+"/);
  const from = Math.round(a.from),
    to = Math.round(a.to),
    key = to > from ? 'arc.rose' : to < from ? 'arc.fell' : 'arc.flat';
  assert.ok(after.includes(t(key, { from, to, n: a.games })), 'the real games, in words');
});
test('the profile holds the hero, the hexagon with the team average, six tiles and the flip controls', () => {
  const s = season(),
    order = flipOrder(s),
    p = s.players.find(x => x.id === order[2]),
    html = markup(s, p),
    r = E.ratings(p);
  assert.match(html, new RegExp(`class="pf-ovr">\\s*<b data-count="${r.ovr}">${r.ovr}</b>`));
  assert.ok(html.includes(`<svg data-portrait="${p.id}">`), 'the portrait comes from ctx.avatar');
  const hex = /<svg class="pf-hex-svg"[^>]*>/.exec(html)?.[0] ?? '';
  assert.ok(hex.includes('role="img"'), hex);
  for (const axis of HEX_AXES) {
    const value = axis === 'energy' ? Math.round(p.energy) : r[axis];
    assert.ok(hex.includes(`${t(`pf.axis.${axis}`)} ${value}`), `${axis} is in the hexagon’s name: ${hex}`);
  }
  assert.ok(html.includes(`class="pf-hex-avg" points="${hexPoints(teamAverages(s))}"`));
  assert.ok(
    html.includes(`class="pf-hex-me" points="${hexPoints([r.ins, r.mid, r.tpt, r.perd, r.insd, p.energy])}"`),
  );
  assert.equal(html.match(/class="pf-tile"/g).length, 6);
  assert.equal(html.match(/data-action="pf-step"/g).length, 2);
  assert.ok(html.includes('data-step="-1"') && html.includes('data-step="1"'));
  assert.ok(html.includes(`aria-label="${t('rv.prev')}"`) && html.includes(`aria-label="${t('rv.next')}"`));
  assert.ok(html.includes(t('pf.count', { i: 3, n: order.length })));
});
