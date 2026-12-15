// The KingCo refresh (scripts/refresh-data.py) must never crash on what the source serves: a schedule row it
// cannot play is skipped with a warning, and an unreachable source leaves the snapshot alone with a one-line reason.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const repo = new URL('..', import.meta.url).pathname;
const script = path.join(repo, 'scripts/refresh-data.py');
const python = args => spawnSync('python3', ['-I', ...args], { encoding: 'utf8', timeout: 60_000 });
const hasPython = !python(['-c', 'pass']).error;

// Widget-style rows as the parser reads them: one per game, each field a div (the opponent an <a> to its school).
const gameRow = (date, team) =>
  `<tr><td><div class="event_date">${date}</div></td><td><div class="event_time">7:00 pm</div></td>` +
  (team ? `<td><a class="event_team" href="/team/?schoolid=9${date.length}">${team}</a></td>` : '') +
  `<td><div class="event_gametype">Conference</div></td><td><div class="event_ha">Home</div></td>` +
  `<td><div class="event_location">Lake Washington HS</div></td></tr>`;

// Builds the JV level from widget HTML (the committed snapshot as the previous one). Prints the kept game dates as
// JSON, or "skipped: <reason>" when the refresh would be skipped.
const buildJv = html =>
  python([
    '-c',
    `import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('refresh', sys.argv[1]); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
prev = json.load(open(sys.argv[2]))['levels']['jv']
try:
    level = m.build_level('jv', dict(schedule=m.parse(sys.argv[3]).games, roster=[], opponents={}), '2026-27', prev)
    print(json.dumps([g['date'] for g in level['games']]))
except m.RefreshSkipped as e:
    print(f'skipped: {e}')`,
    script,
    path.join(repo, 'public/data/kangs.json'),
    html,
  ]);

test(
  'a dated schedule row that names no opponent is skipped with a warning, not a crash',
  { skip: !hasPython },
  () => {
    // KingCo served one such row on the JV schedule from 9 December 2026: KeyError 'opponent' in game_row.
    const days = 'Dec 1,Dec 4,Dec 8,Dec 11,Dec 15,Dec 18,Jan 5,Jan 8,Jan 12,Jan 15,Jan 19'.split(',');
    const rows = days.map((d, i) => gameRow(`Tue ${d}`, `School ${i}`)).join('');
    const r = buildJv(`<table>${rows}${gameRow('Sat Dec 19', '')}</table>`);
    assert.equal(r.status, 0, r.stderr);
    const dates = JSON.parse(r.stdout);
    assert.equal(dates.length, 11, 'every row with an opponent is kept');
    assert.ok(!dates.includes('12/19/2026'), 'the row with no opponent is not a game');
    assert.match(r.stderr, /warning: jv: skipped the Sat Dec 19 schedule row .*no opponent/);
  },
);

test(
  'when too few games are left, the reason counts the rows skipped for naming no opponent',
  { skip: !hasPython },
  () => {
    // A markup change that hides every team reads as one, not as a schedule that is not posted yet.
    const days =
      'Dec 1,Dec 4,Dec 8,Dec 11,Dec 15,Dec 18,Jan 5,Jan 8,Jan 12,Jan 15,Jan 19,Jan 22,Jan 26,Jan 29';
    const r = buildJv(
      `<table>${days
        .split(',')
        .map(d => gameRow(`Tue ${d}`, ''))
        .join('')}</table>`,
    );
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), 'skipped: jv: only 0 scheduled games (14 skipped: no opponent)');
  },
);

test(
  'an unreachable source leaves the snapshot unchanged and says why in one line, without a traceback',
  { skip: !hasPython },
  () => {
    // A copy of the script and snapshot, so a refresh that somehow succeeded could never touch the repository's data.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kangs-refresh-'));
    fs.mkdirSync(path.join(dir, 'scripts'));
    fs.mkdirSync(path.join(dir, 'public/data'), { recursive: true });
    fs.copyFileSync(script, path.join(dir, 'scripts/refresh-data.py'));
    const snapshot = path.join(dir, 'public/data/kangs.json');
    fs.copyFileSync(path.join(repo, 'public/data/kangs.json'), snapshot);
    const before = fs.readFileSync(snapshot, 'utf8');
    // Every request goes through a proxy on a closed local port, so curl fails at once, as it does when the source is down.
    // curl looks for a .curlrc in CURL_HOME, XDG_CONFIG_HOME and HOME: all point at the empty temp folder, so a
    // developer's own curl settings (a proxy of their own, say) cannot bypass the dead proxy.
    const env = {
      ...process.env,
      https_proxy: 'http://127.0.0.1:9',
      HTTPS_PROXY: 'http://127.0.0.1:9',
      CURL_HOME: dir,
      XDG_CONFIG_HOME: dir,
      HOME: dir,
    };
    delete env.no_proxy;
    delete env.NO_PROXY;
    const r = spawnSync('python3', ['-I', path.join(dir, 'scripts/refresh-data.py')], {
      encoding: 'utf8',
      env,
      timeout: 60_000,
    });
    try {
      assert.equal(r.status, 1, 'a refresh that did not happen is not a success');
      assert.doesNotMatch(r.stderr, /Traceback/);
      const last = r.stderr.trim().split('\n').at(-1);
      assert.match(last, /^refresh skipped: .*wpanetwork\.com.*curl: \(\d+\).*kangs\.json is unchanged/);
      assert.equal(fs.readFileSync(snapshot, 'utf8'), before);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
);
