// Basketball's published snapshot, fetched again every few minutes (src/sports/poll.js, main.js): only while basketball
// is played, and taken only if it still is when the file arrives, so a sport picked while the file was on its way keeps
// its own data.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pollSnapshot } from '../src/sports/poll.js';
import { openSport } from '../src/sports/saves.js';

const snapshot = { levels: { varsity: { players: [{ id: 1 }] } } };
// A fetch the test answers when it chooses, and the sport being played as the test sets it.
const later = () => {
  let answer;
  const asked = [];
  const fetchSnapshot = () => (asked.push(1), new Promise(done => (answer = done)));
  return { fetchSnapshot, asked, answer: d => answer(d) };
};

test('a sport picked while the snapshot was on its way keeps its own data', async () => {
  let sport = 'basketball';
  const taken = [],
    net = later();
  const run = pollSnapshot(
    net.fetchSnapshot,
    d => taken.push(d),
    () => sport,
  );
  assert.equal(net.asked.length, 1, 'fetched while basketball was played');
  sport = 'football'; // the picker, mid-fetch
  net.answer(snapshot);
  assert.equal(await run, false);
  assert.deepEqual(taken, [], 'basketball’s teams never land in football');
});

test('while basketball is played throughout, a snapshot with a varsity roster is taken', async () => {
  const taken = [],
    net = later();
  const run = pollSnapshot(
    net.fetchSnapshot,
    d => taken.push(d),
    () => 'basketball',
  );
  net.answer(snapshot);
  assert.equal(await run, true);
  assert.deepEqual(taken, [snapshot]);
});

test('another sport is never polled, and a snapshot without players is not taken', async () => {
  const net = later();
  assert.equal(
    await pollSnapshot(
      net.fetchSnapshot,
      () => assert.fail('taken'),
      () => 'soccer',
    ),
    false,
  );
  assert.equal(net.asked.length, 0, 'no fetch');
  for (const d of [{}, null, { levels: { varsity: { players: [] } } }]) {
    const n = later();
    const run = pollSnapshot(
      n.fetchSnapshot,
      () => assert.fail('taken'),
      () => 'basketball',
    );
    n.answer(d);
    assert.equal(await run, false, JSON.stringify(d));
  }
});

test('main.js polls through pollSnapshot', () => {
  const main = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /pollSnapshot\(/);
  assert.doesNotMatch(
    main,
    /setInterval\(async \(\) => \{\s*if \(currentSport\(\) !== 'basketball'\) return;/,
  );
});

test('main.js’s poll follows the page’s sport, not one another tab picked since', async () => {
  const taken = [];
  try {
    openSport('football'); // this page plays football; another tab may have picked basketball since
    const net = later();
    assert.equal(await pollSnapshot(net.fetchSnapshot, d => taken.push(d)), false);
    assert.equal(net.asked.length, 0, 'nothing fetched for a football page');
    openSport('basketball');
    const again = later();
    const run = pollSnapshot(again.fetchSnapshot, d => taken.push(d));
    again.answer(snapshot);
    assert.equal(await run, true, 'a basketball page takes it');
    assert.deepEqual(taken, [snapshot]);
  } finally {
    openSport(null);
  }
});
