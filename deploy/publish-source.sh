#!/usr/bin/env bash
# Copies the committed source of this folder to the public repository, because the application is
# distributed under the GPL. release.sh runs it before uploading a new version.
set -euo pipefail

REPO="${SOURCE_REPO:-https://github.com/thealiyevazim/chessreview.git}"
cd "$(dirname "$0")/.."
ROOT="$(git rev-parse --show-toplevel)"
PREFIX="$(git rev-parse --show-prefix)"

if [ -n "$(git status --porcelain -- .)" ]; then
    echo "Commit your changes first: the published source must match the released version." >&2
    exit 1
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
git clone -q "$REPO" "$TMP/repo"
find "$TMP/repo" -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
git -C "$ROOT" archive "HEAD:${PREFIX%/}" | tar -x -C "$TMP/repo"

cd "$TMP/repo"
git add -A
if git diff --cached --quiet; then
    echo "The public source is already up to date."
    exit 0
fi
# Keeps the address that the public history already uses.
EMAIL="$(git log -1 --format=%ae)"
NAME="$(git log -1 --format=%an)"
git -c user.name="$NAME" -c user.email="$EMAIL" commit -q -m "Update source"
git push -q origin HEAD
echo "DONE: source published"
