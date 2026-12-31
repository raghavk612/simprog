#!/bin/sh
# Downloads the CMU trials the clips are cut from (clips_spec.py), as BVH text, each subject to a folder of its own:
#
#   sh assets-src/mocap/fetch.sh <folder>          e.g. /tmp/cmu  ->  /tmp/cmu/009/09_01.bvh ...
#
# From the mirror of B. Hahne's BVH conversion of the CMU Graphics Lab Motion Capture Database (docs/sport-mocap.md
# has its terms). Only .bvh text is fetched, and a file that does not start as a BVH does is thrown away. Nothing
# fetched is run. The folder is not part of the repository: the raw capture is not ours to hand on.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
RAW="${1:?where to put the trials}"
BASE="https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data"
failed=0
for trial in $(python3 -I "$HERE/clips_spec.py"); do
  subject=${trial%%_*}
  dir=$(printf '%03d' "$(expr "$subject" + 0)")
  out="$RAW/$dir/$trial.bvh"
  [ -s "$out" ] && continue
  mkdir -p "$RAW/$dir"
  code=$(curl -sS -m 120 --retry 2 -o "$out.part" -w '%{http_code}' "$BASE/$dir/$trial.bvh")
  if [ "$code" = "200" ] && head -c 9 "$out.part" | grep -q '^HIERARCHY'; then
    mv "$out.part" "$out"
    echo "ok   $trial"
  else
    rm -f "$out.part"
    echo "FAIL $trial (http $code)"
    failed=1
  fi
done
exit $failed
