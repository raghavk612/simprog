"""Refresh the real Lake Washington football and boys soccer schedules from KingCo Athletics.

Same source as scripts/refresh-data.py (KingCo team pages embedding WPA Network widgets), different sport ids:
football is sport_id=1 and boys soccer is sport_id=9 (found in the KingCo sport menu, widget-sport-buttons.php);
level ids match basketball (12 Varsity, 11 Junior Varsity, 10 C-Team). The files have the shape of
public/data/kangs.json but NO real player names: players is [] for Lake Washington and every opponent, because
the game generates fictional players. Opponents are keyed by school name with real: true and the KingCo schoolId.

* football: season 2026-27 (the fall 2026 season, complete).
* soccer: season 2025-26 (spring 2026, the most recent complete season; spring 2027 is not posted yet).
* refPointsPerGame is the mean of this team's own scores over the played games (points / goals).
* A duplicated date+opponent row where one copy has no score is dropped in favour of the played copy.
* The widget cuts a location at 20 characters ('Triangle Park Comple'): VENUE_NAMES writes the ones met so far whole,
  and a new 20-character venue is printed as a warning (tests/sportData.test.js refuses it in the data files).
* On any network failure nothing is written (both datasets are built before either file is saved) and the script exits with status 1.

Usage:
  python3 scripts/refresh-sport-data.py                   # both sports
  python3 scripts/refresh-sport-data.py --sport football  # one sport
"""
from pathlib import Path
import argparse, datetime, importlib.util, json, sys

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('refresh_data', HERE / 'refresh-data.py')
rd = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(rd)

SPORTS = {
    'football': dict(sport_id=1, year='2026-27', name='football', unit='points', out='public/data/football.json'),
    'soccer': dict(sport_id=9, year='2025-26', name='boys soccer', unit='goals', out='public/data/soccer.json'),
}


def schedule_url(sport, level_id):
    return rd.WIDGET.replace('sport_id=3', f"sport_id={sport['sport_id']}").format(kind='schedule', year=sport['year'], level=level_id)


def team_page(sport, level_id):
    return rd.TEAM_PAGE.replace('sportid=3', f"sportid={sport['sport_id']}").format(year=sport['year'], level=level_id)


# The widget's event_location is cut at VENUE_WIDTH characters; the venues it has cut so far, whole (Wenatchee School
# District's fields at Triangle Park; Renton School District's Renton Memorial Stadium).
VENUE_WIDTH = 20
VENUE_NAMES = {'Triangle Park Comple': 'Triangle Park Complex', 'Renton Memorial Stad': 'Renton Memorial Stadium'}


def whole_venue(row):
    """The row with its venue whole; a venue cut at the widget's width that VENUE_NAMES does not know is reported."""
    venue = VENUE_NAMES.get(row['venue'], row['venue'])
    if len(venue) == VENUE_WIDTH:
        print(f"warning: {row['date']} {row['opponent']}: venue '{venue}' may be cut at {VENUE_WIDTH} characters; "
              f"add its whole name to VENUE_NAMES", file=sys.stderr)
    return {**row, 'venue': venue}


def dedupe(rows):
    """Drop an unscored row when the same date and opponent also has a played row."""
    played = {(r['date'], r['opponent']) for r in rows if r['points'] is not None}
    return [r for r in rows if r['points'] is not None or (r['date'], r['opponent']) not in played]


def level_for(key, sport):
    meta = rd.LEVELS[key]
    widgets = rd.parse(rd.fetch(schedule_url(sport, meta['level_id']))).games
    rows, _ = rd.playable_rows(key, widgets)
    ids = {rd.clean_team(g['opponent']): g.get('school_id') for g in rows}
    games = dedupe([whole_venue(rd.game_row(g, sport['year'])) for g in rows])
    games.sort(key=lambda g: datetime.datetime.strptime(g['date'], '%m/%d/%Y'))
    scored = [g['points'] for g in games if g['points'] is not None]
    level = dict(label=meta['label'], levelId=meta['level_id'], difficulty=meta['difficulty'],
                 source=team_page(sport, meta['level_id']), rosterSeason=f"{sport['year'][:4]}–{sport['year'][-2:]}",
                 players=[], games=games)
    if scored:
        level.update(refPointsPerGame=round(sum(scored) / len(scored), 1),
                     refPointsNote=f"{level['rosterSeason']} team average {sport['unit']} per game over {len(scored)} completed games.")
    level['opponents'] = {g['opponent']: dict(real=True, schoolId=int(ids[g['opponent']]) if ids.get(g['opponent']) else None, players=[])
                          for g in games}
    return level


def build(sport):
    levels = {k: level_for(k, sport) for k in rd.LEVELS}
    season = f"{sport['year'][:4]}–{sport['year'][-2:]}"
    unscored = '; '.join(f"{v['label']}: " + ', '.join(f"{g['date']} {g['opponent']}" for g in v['games'] if g['points'] is None)
                         for v in levels.values() if any(g['points'] is None for g in v['games']))
    unscored_note = f' Published without a score: {unscored}.' if unscored else ''
    return dict(season=season, checkedAt=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                source=f"https://www.kingcoathletics.com/team/?schoolid={rd.SCHOOL_ID}&sportid={sport['sport_id']}", levels=levels,
                notes=f"Dated public snapshot of the Lake Washington {sport['name']} Varsity, Junior Varsity and C-Team {season} schedules from KingCo Athletics (WPA Network, sport_id={sport['sport_id']}). Games without a published final score keep points/against as null.{unscored_note} No real player names: rosters are empty and the game generates fictional players. An opponent with schoolId null has no KingCo team page. refPointsPerGame is this team's own average {sport['unit']} per game over the played games. All simulated statistics are fictional.")


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--sport', choices=sorted(SPORTS), help='refresh one sport (default: both)')
    args = ap.parse_args()
    root = HERE.parent
    names = [args.sport] if args.sport else sorted(SPORTS)
    try:
        built = {name: build(SPORTS[name]) for name in names}  # build everything first, write only if all succeed
    except rd.RefreshSkipped as e:
        sys.exit(f"refresh skipped: {e}. No file was changed.")
    for name, data in built.items():
        (root / SPORTS[name]['out']).write_text(json.dumps(data, indent=2) + '\n')
        print(f"Saved {name} {data['season']}: " + ', '.join(f"{v['label']} {len(v['games'])} games" for v in data['levels'].values()))
