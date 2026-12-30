# Small chess model, 1,319,681 numbers

A small neural network that looks at a chess position once and answers two things: a chance for each legal move, and a score that says who is winning. It was made to learn how AI models work, and it is explained in the [lesson](../lesson.html).

## The files

| File | After |
| --- | --- |
| stage-0-untrained.safetensors | Random numbers, before any training |
| stage-1-pretrained.safetensors | 5,984,914 quick cards, 4 times |
| stage-2-fine-tuned.safetensors | 189,709 careful cards, 2 times |
| stage-3-self-play.safetensors | 64,000 practice games against itself. This is the finished model |

Each file is about 5.3 MB: 32-bit numbers in the safetensors format, with a table of contents and no code.

| Part | Shape | What it is |
| --- | --- | --- |
| weights1 | 780 × 512 | from each input to each neuron |
| biases1 | 512 | one for each neuron. Below 0 becomes 0 (ReLU) |
| move_weights | 1,792 × 512 | from the neurons to each move |
| move_biases | 1,792 | one for each move |
| score_weights | 512 | from the neurons to the position score |
| score_bias | 1 | then tanh, so that the score is between −1 and +1 |

## Use it

From Python, with NumPy only:

```
python read_model.py stage-3-self-play.safetensors "r1bqkbnr/1ppp1ppp/p1B5/4p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 4" d7c6 b7c6 g8f6
```

From JavaScript, `play.js` in the folder above plays whole games and can look ahead.

## How good is it?

Measured on 19,660 exam positions that were kept out of training, and in games from openings that it did not choose:

| | Stage 0 | Stage 1 | Stage 2 | Stage 3 |
| --- | --- | --- | --- | --- |
| Its first choice is Stockfish's move | 7.6% | 31.0% | 31.2% | 30.9% |
| Its score is off by (scale −1 to +1) | 0.52 | 0.15 | 0.15 | 0.15 |

The finished model, looking 3 moves ahead with `src/search.js`, scored 74% against Stockfish 16 set to its weakest level (UCI_Elo 1320, 30,000 nodes for each move) in 200 games.

## Limits

- By feel, with no looking ahead, it is weak. It overlooks simple threats, even a checkmate in one move.
- It always turns a pawn into a queen, never into another piece.
- It does not remember earlier positions. The rules code around it handles draws by repetition.
- It learned from games that Stockfish played against itself, with random moves mixed in. Games between people can look different.

## Data

All cards were made with Stockfish 16 for this project. They hold its moves and scores. No game database was used.
