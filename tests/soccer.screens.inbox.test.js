// The coach's inbox in a soccer season (src/events.js): who an event is about makes sense in soccer, and its words do.
// Minutes are a basketball plan, so every soccer player's are 0: "has not played" went to starters. What the inbox
// gives a basketball or a football save is held, byte for byte, to the events as they were.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../src/events.js';
import * as E from '../src/engine.js';
import { sportById } from '../src/sports/index.js';
import '../src/sports/register.js';
import { eventKey } from '../src/sports/screens.js';
import { logText } from '../src/narrative.js';
import { t } from '../src/i18n/index.js';
import { lazySaves } from './fixtures/lazySaves.mjs';

const soccer = lazySaves('soccer'),
  football = lazySaves('football'),
  hoops = lazySaves('basketball');

/* Every event a save can be given, over many seeds, with the morale that opens each of them: [id, params]. Each roll has
   its own copy of what a roll writes (the event) and of the players; the rest of the save is shared, and left as it was. */
function rolls(save, seeds = 400) {
  const out = [],
    before = JSON.stringify(save);
  for (let seed = 1; seed <= seeds; seed++) {
    const players = save.players.map((p, i) => ({ ...p, morale: 40 + ((seed * 7 + i * 13) % 60) })),
      s = { ...save, seed, players, pendingEvent: null, eventLog: [], match: null, finished: false };
    V.rollEvent(s);
    out.push(s.pendingEvent && [s.pendingEvent.id, s.pendingEvent.params]);
  }
  assert.equal(JSON.stringify(save), before, 'a roll changes nothing but the event');
  return out;
}
const given = (save, id) =>
  rolls(save)
    .filter(e => e?.[0] === id)
    .map(([, params]) => save.players.find(p => p.id === params.pid));

test('“has not played” is said by a player who has not: never a starter, never one who came on', () => {
  const complain = given(soccer.mid, 'bench');
  assert.ok(complain.length > 5, `${complain.length} complaints`);
  for (const p of complain) {
    assert.equal(p.starter, false, `${p.name} starts`);
    assert.equal(p.games || 0, 0, `${p.name} has played ${p.games}`);
    assert.ok(E.eligible(p), `${p.name} could play`);
  }
  const all = structuredClone(soccer.mid);
  for (const p of all.players) p.games = 2;
  assert.equal(given(all, 'bench').length, 0, 'everybody has played: nobody says he has not');
});

test('the one who wants more shots is a forward or an attacking midfielder, never the goalkeeper', () => {
  const want = given(soccer.mid, 'shots');
  assert.ok(want.length > 5, `${want.length} events`);
  for (const p of want) assert.ok(['ST', 'W', 'AM'].includes(p.pos) && p.starter, `${p.name} plays ${p.pos}`);
});

test('the words of an event are soccer’s own where the shared ones run a basketball play, on the page and in the log', () => {
  const s = structuredClone(soccer.mid),
    entry = sportById('soccer');
  for (const part of entry.events) {
    const [id, ...rest] = part.split('.');
    assert.equal(eventKey(s, id, rest.join('.')), `soccer.ev.${part}`);
    assert.notEqual(t(`soccer.ev.${part}`), `soccer.ev.${part}`);
    for (const other of [hoops.mid, football.mid])
      assert.equal(eventKey(other, id, rest.join('.')), `ev.${part}`);
  }
  assert.equal(eventKey(s, 'flu', 'text'), 'ev.flu.text');
  const line = { k: 'event', week: 1, p: { id: 'shots', choice: 'plays' }, text: 'as stored' };
  assert.match(logText(line, s), /Build attacks around him/);
  assert.match(logText(line, hoops.mid), /Run plays for him/);
  // nothing a soccer coach can be asked speaks of another game
  for (const { id, options } of V.EVENTS)
    for (const part of ['title', 'text', ...options.map(o => `o.${o.id}`)])
      assert.doesNotMatch(
        t(eventKey(s, id, part)),
        /\bplays\b|quarter|\bcourt\b|basket|dunk|rebound|possession/i,
        `${id}.${part}`,
      );
});

/* The two events as they were before soccer had its own say in them. */
const byHash = (list, h) => list[h % list.length],
  named = p => ({ pid: p.id, name: p.name });
const WAS = {
  bench: {
    when: s => s.players.some(p => p.minutes === 0 && p.morale < 70),
    params: (s, h) =>
      named(
        byHash(
          s.players.filter(p => p.minutes === 0 && p.morale < 70),
          h,
        ),
      ),
  },
  shots: {
    when: s => s.players.some(p => p.starter),
    params: (s, h) =>
      named(
        byHash(
          s.players.filter(p => p.starter),
          h,
        ),
      ),
  },
};
test('basketball’s inbox is unchanged, byte for byte', () => {
  const saves = [hoops.eight], // (its mid has one game: no event yet)
    now = saves.map(s => JSON.stringify(rolls(s))),
    kept = V.EVENTS.map(e => ({ ...e }));
  try {
    for (const e of V.EVENTS) Object.assign(e, WAS[e.id]);
    const before = saves.map(s => JSON.stringify(rolls(s)));
    for (const [i, json] of now.entries()) {
      assert.ok(json.includes('"bench"') && json.includes('"shots"'), `save ${i} meets both events`);
      assert.equal(json, before[i], `save ${i}`);
    }
  } finally {
    for (const [i, e] of V.EVENTS.entries()) Object.assign(e, kept[i]);
  }
});

test('soccer’s “wants minutes” names nobody who could not have played: hurt, or under the grade line', () => {
  const s = structuredClone(soccer.mid),
    bench = V.EVENTS.find(e => e.id === 'bench'),
    out = s.players.filter(p => !p.starter).slice(0, 2);
  s.players.forEach(p => Object.assign(p, { morale: 50, games: 1 }));
  out.forEach((p, i) => Object.assign(p, { games: 0, ...(i ? { gpa: 1 } : { injury: 2 }) }));
  assert.equal(bench.when(s), false);
  Object.assign(out[0], { injury: 0 });
  assert.equal(bench.params(s, 7).pid, out[0].id);
});
