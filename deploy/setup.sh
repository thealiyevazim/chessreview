#!/usr/bin/env bash
# One-time server setup for ChessReview. Copy this folder to the server and run it with sudo.
# Safe to run again. Other sites in the Caddyfile are not touched.
set -euo pipefail

SRC="$(cd "$(dirname "$0")" && pwd)"
CADDYFILE=/etc/caddy/Caddyfile
BACKUP="$CADDYFILE.before-chessreview"
BASE=/var/www/chessreview

# Owned by deploy, so releases and rollbacks need no sudo.
install -d -o deploy -g deploy -m 755 "$BASE" "$BASE/releases"

if grep -q 'chess\.aliyevazim\.uz' "$CADDYFILE"; then
    echo "Caddyfile already mentions chess.aliyevazim.uz, leaving it unchanged."
    caddy validate --config "$CADDYFILE" --adapter caddyfile
else
    cp -p "$CADDYFILE" "$BACKUP"
    { echo; cat "$SRC/Caddyfile"; } >> "$CADDYFILE"
    if ! caddy validate --config "$CADDYFILE" --adapter caddyfile; then
        cp -p "$BACKUP" "$CADDYFILE"
        echo "Validation failed, the old Caddyfile was restored." >&2
        exit 1
    fi
fi

systemctl reload caddy
echo "DONE: caddy is $(systemctl is-active caddy)"
