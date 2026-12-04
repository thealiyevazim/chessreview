# Move classification and ChessReview Accuracy

Both are ChessReview's own method. They do not reproduce Chess.com's classification or Accuracy.
All numbers are in `src/chess/review-config.ts`; the logic is in `src/chess/move-classifier.ts`.

## What is compared

Scores are seen by the player who moved. "Best" is the first engine line of the position before the
move. "Played" is, in this order: the same line when the move is the engine's choice; the move's own
line from that search when MultiPV contains it; otherwise the search of the resulting position.

- **Evaluation loss** = best minus played, in pawns, never below zero. It is not defined when either
  score is a mate: mates are never converted to centipawns.
- **Winning chance** = `1 / (1 + e^(-0.00368208 × centipawns))`; a mate counts as 1 or 0.
- **Win drop** = winning chance of best minus that of played.

## Categories, in the order they are decided

| Category | Rule |
| --- | --- |
| Forced | Only one legal move. Left out of accuracy. |
| Book | The move stays in the opening database and gives away less than 0.10 winning chance. |
| Best | Gives checkmate, or is the engine's first choice and neither rule below applies. |
| Brilliant | Engine's choice; offers at least 2 points of material with a piece (static exchange on the destination square); winning chance stays ≥ 0.50; the second line does not mate and its winning chance is ≤ 0.97. |
| Great | Engine's choice; winning chance beats the second line by ≥ 0.15 and is ≥ 0.40; not a recapture on the square just captured on. |
| Miss | Would be a mistake or blunder; the opponent's previous move lost ≥ 0.10 winning chance; ≥ 0.65 was available; ≥ 0.10 was given away; the player still has ≥ 0.35. |
| Excellent / Good / Inaccuracy / Mistake / Blunder | Loss up to 0.10 / 0.25 / 0.60 / 1.50 pawns / above. |

**Decided positions.** The category from the pawn loss is softened by the win drop: below 0.02 it is
at worst Good, below 0.05 at worst Inaccuracy, below 0.10 at worst Mistake.

## Mates

| Situation | Result |
| --- | --- |
| Had a forced mate, kept it | Excellent if not delayed, Good if delayed by 1–2 moves, else Inaccuracy |
| Had a forced mate, lost it | Miss while the score stays ≥ +3.00, else Blunder |
| Was being mated, still is | Excellent, Good if mate comes 1–2 moves sooner, else Inaccuracy |
| Walked into a mate | Blunder; Mistake if the position was already lost (winning chance < 0.05) |

## ChessReview Accuracy

Per move: `103.1668 × e^(-0.04354 × 100 × winDrop) - 3.1669`, limited to 0–100. This curve and the
winning-chance curve are the ones [Lichess publishes](https://lichess.org/page/accuracy).

For a player (and for the whole game): the average of the arithmetic mean and the harmonic mean of the
move values. In the harmonic mean no value counts below 10, so one disaster does not decide the result.
Forced moves are excluded. Future calibration only needs `src/chess/accuracy.ts`.

## Tactical remarks

Logic in `src/chess/tactics.ts`. They look at the first move of an engine line: the line that was
played, the one that was missed, or the opponent's reply that was allowed (the last two only when 0.10
or more winning chance was lost). Checkmate and mate threats are established by the rules. Every other
motif (hanging piece, capture, fork, double attack, discovered attack, pin, skewer, trapped piece,
promotion) is named only when the engine line also wins at least 2 points of material beyond what the
previous move had just taken; if no pattern fits, only the material gain is stated.

The patterns are heuristics. They miss tactics that need quiet preparation, and the label can name a
motif that is present but is not the real point of the line.

## Limitations

- **Book** means "known in theory", not "good": a theory move that costs 0.10 or more keeps its engine grade.
- Great and Brilliant need MultiPV 2 or more, and are heuristics.
- Brilliant only looks at material left on the destination square.
- Shallow searches are unstable: the same move can be graded differently at Fast and Balanced.
- Explanations state engine and rule facts only.
- Thresholds are changed in code; there is no settings screen for them yet.
