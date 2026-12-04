# Deployment

ChessReview is a static site. The server only delivers files: no backend, database, Docker or engine
runs there, and Stockfish works in the visitor's browser. The build needs no environment variables.

These steps are for a server that already runs Caddy for other sites, with a `deploy` user, and publish
the application on `chess.aliyevazim.uz`. To use another name, change it in `deploy/Caddyfile` and
`deploy/setup.sh`. The application expects to be at the root of its host name, not in a subfolder.

## Before the first public release

Stockfish is GPL-3.0 and is delivered to every visitor, and so is this application's code. The source
is published at <https://github.com/thealiyevazim/chessreview>, linked from `public/licenses.txt`.
`release.sh` updates it with `publish-source.sh`, so commit your changes before releasing.

## First time

1. DNS: add an `A` record for `chess` pointing to the server. Wait until it resolves.
2. Copy the setup files and run them (Caddy obtains the HTTPS certificate itself):

   ```bash
   scp -r deploy deploy@your-server:chessreview-setup
   ```

   ```bash
   ssh -t deploy@your-server sudo bash chessreview-setup/setup.sh
   ```

   The script appends one site block to `/etc/caddy/Caddyfile`, keeps a backup, validates the result
   and restores the backup if validation fails. It opens no new ports.

## Release

```bash
SERVER=deploy@your-server ./deploy/release.sh
```

It installs, tests, builds, publishes the source, uploads into `/var/www/chessreview/releases/<time>` and then moves the
`current` link. Visitors who have the application open see "A new version is ready" and switch when
they choose; this is blocked while an analysis runs.

## Rollback

```bash
SERVER=deploy@your-server ./deploy/rollback.sh
```

Browsers pick the older version up as an update, in the same way.

Old releases are kept. Each is a few megabytes; delete old folders by hand when you wish.

## Checking a release

- `curl -I https://chess.aliyevazim.uz/review/x` answers 200 with the `Content-Security-Policy` header.
- `curl -I https://chess.aliyevazim.uz/engines/missing` answers 404.
- Open the site, analyze a game, switch the network off, reload, analyze again.

## Removing

Delete the `chess.aliyevazim.uz` block from the Caddyfile, run `sudo systemctl reload caddy`, and
delete `/var/www/chessreview`.

## Other web servers

Reproduce `deploy/Caddyfile`: HTTPS, the same headers, long caching only for `/assets/`, and
`index.html` for unknown addresses outside the file folders. `.wasm` must be served as
`application/wasm`.
