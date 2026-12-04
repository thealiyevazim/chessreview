# ChessReview

Chess game analysis in the browser with Stockfish (WebAssembly). No backend and no external analysis service.

## Run

```bash
npm install
npm run dev
```

`npm run build` type-checks and writes the static site to `dist/`. `npm run preview` serves that build.
`npm run typecheck`, `npm run lint` and `npm test` check the code. The tests include a run of the real engine.

## Status

Working: import by Chess.com or Lichess link, the configured player's recent Chess.com games, PGN paste,
upload and drag and drop; full-game Stockfish analysis with progress, cancel and resume; move
classification, ChessReview Accuracy, evaluation graph, explanations, playable engine variations and a
game summary; opening names, Book moves, first deviation and tactical remarks; saved games and analyses
with delete and reanalyze; statistics over your own games with recurring patterns and training
suggestions; export and import of saved data; installation as an app, offline use after the first visit, and
resuming an interrupted analysis. The classification method is described in
[docs/classification.md](docs/classification.md).

Offline analysis, interruption and resume were checked in the iOS Simulator (Safari) and an Android
emulator (Chrome).

Live at <https://chess.aliyevazim.uz> since 4 December 2026 (see
[docs/deployment.md](docs/deployment.md)).

Not done yet: tests on real phones, including installing to the Home Screen.

## Offline and installing

A production build registers a service worker that stores the whole application, engine and opening
book included. Importing by link still needs the network. A new release waits until the user chooses
"Update now". Installing: Safari Share → Add to Home Screen; Android browser menu → Install app. The
development server has no service worker; try offline behaviour with `npm run build && npm run preview`.
Icons are drawn by `node scripts/make-icons.mjs`.

While an analysis runs the screen is kept on where the browser allows it. Every finished position is
saved; after the app was closed or killed it offers to open the game and resume.

## Statistics

A game counts when one of its players matches the Chess.com username or another name set in Settings.
Results cover all such games; accuracy, errors and patterns cover only fully analyzed ones. Patterns
appear from five analyzed games and are simple rules over those games, with links to examples.
The endgame starts when the non-pawn material of both sides is 13 points or less.

## Backup

Settings can export games, analyses and settings to a JSON file and import it again. Importing adds
missing games, replaces an analysis only with a more complete one and fills only empty settings.

## Openings

Opening names come from [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings)
(CC0), stored in `data/openings/`. `npm run openings:build` (run before `dev` and `build`) turns them
into `public/openings/book.json`, which the application serves itself. A position is "in theory" when
one of those lines passes through it, counted from the first move without gaps.

No Polyglot book is used: that format stores move weights without opening names, and the lines above
already answer what the review needs. Individual Polyglot books and their licenses were not surveyed.

## Importing games

Everything is requested straight from the browser; there is no backend.

- **Lichess:** `https://lichess.org/game/export/{id}`
  ([documentation](https://lichess.org/api#tag/games/GET/game/export/{gameId})).
- **Chess.com:** the [Published-Data API](https://www.chess.com/news/view/published-data-api). It cannot
  open a game by its number, so set your username in Settings. Monthly archives are searched newest
  first, one request at a time, up to the configured number of months (default 6). Finished months are
  cached; the running month is requested again after a minute.

## Data and privacy

Games, analyses, settings and the archive cache are kept in IndexedDB on the device. Analysis never
leaves the browser. The Chess.com username and game ids are sent only to the site being imported from.

## Current limitations

- Speed comes from several engines working on different positions: up to 6 on computers, 2 on phones
  (`src/engine/pool.ts`). Each needs its own memory.
- The engine is the single-threaded "lite" build (about 1.8 MB). It is weaker than the full 99 MB network.
- Positions are sent to the engine as FEN, so draws by repetition are not taken into account.
- Side variations in a PGN are skipped; only the main line is reviewed.
- Chess960 and other variants are rejected.
- Phones may pause or kill a page in the background. Analysis cannot continue there; it is resumed.
- Safari may delete stored data of sites that are not used for a while; export a backup to keep it.

## Engine

`scripts/copy-engine.mjs` copies Stockfish.js from `node_modules` to `public/engines/` before `dev` and
`build`. It is served from the application's own origin.

## License

Stockfish is GPL-3.0, and this application is distributed with it under GPL-3.0-or-later, see
[LICENSE](LICENSE). Public source: <https://github.com/thealiyevazim/chessreview>.
Third-party notices are in `public/licenses.txt`.
