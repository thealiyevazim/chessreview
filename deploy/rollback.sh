#!/usr/bin/env bash
# Switches to the release before the live one, or to the one named as an argument:
#   SERVER=deploy@your-server ./deploy/rollback.sh [release]
set -euo pipefail

: "${SERVER:?Set SERVER, for example deploy@your-server}"
ssh "$SERVER" bash -s -- "${1:-}" <<'REMOTE'
set -euo pipefail
cd /var/www/chessreview
live="$(basename "$(readlink current)")"
target="${1:-$(ls releases | sort | awk -v live="$live" '$0 < live' | tail -n 1)}"
if [ -z "$target" ] || [ ! -d "releases/$target" ]; then
    echo "No such release. Available:" >&2
    ls releases >&2
    exit 1
fi
rm -f next
ln -s "releases/$target" next
mv -T next current
echo "DONE: $live replaced by $target"
REMOTE
