#!/usr/bin/env bash
# Builds, tests and uploads a new release, then switches to it. Run on your computer:
#   SERVER=deploy@your-server ./deploy/release.sh
set -euo pipefail

: "${SERVER:?Set SERVER, for example deploy@your-server}"
BASE=/var/www/chessreview
NAME="$(date -u +%Y%m%d-%H%M%S)"
cd "$(dirname "$0")/.."

# The application is distributed under the GPL: the public source must match the released version.
if [ -n "$(git status --porcelain)" ]; then
    echo "Commit your changes first." >&2
    exit 1
fi
git push -q origin HEAD

npm ci
npm test
npm run build

ssh "$SERVER" "mkdir -p $BASE/releases/$NAME"
rsync -az --exclude .DS_Store dist/ "$SERVER:$BASE/releases/$NAME/"
# The link is replaced in one step; visitors never see a half-uploaded release.
ssh "$SERVER" "rm -f $BASE/next && ln -s releases/$NAME $BASE/next && mv -T $BASE/next $BASE/current"
echo "DONE: release $NAME is live"
