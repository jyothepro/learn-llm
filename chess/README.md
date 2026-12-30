# Chess

A small AI that learns chess. It has 1,319,681 numbers inside. That is tiny for a chess AI, and small enough to train on a laptop.

## Read the lesson

Download this folder and open [lesson.html](lesson.html) in a browser. It starts from zero: every word is explained, one move is worked through in full math, and you play the AI as you read. Keep the folder [nets](nets) beside it, because the lesson loads the models from there.

## Try it

**In a browser:** download [chess_lab.html](chess_lab.html) and open it. It is one file with everything inside. You can play the AI after any stage of its training, train a small one yourself, look at the cards it learned from, and run matches between two players.

**In a terminal,** with [Node](https://nodejs.org) 22 or newer. Nothing to install:

```
node play.js                                 # play White against the AI, which looks 3 moves ahead
node play.js black 1                         # play Black, and it looks only 1 ahead
node play.js match stage-3:2 count:2 20      # 20 games between two players
node cards.js exam 3                         # show 3 flash cards
```

## Play it against open models

The shared [arena](../arena) lets it play GLM, Llama, Qwen, GPT and others with one key. [arena.mjs](arena.mjs) tells the arena the rules of chess.

```
cd ../arena
npm run tournament -- chess 2 zai/glm-5.3-flash
```

Start with 2 games. A chess game needs about 40 to 80 questions, many more than tic-tac-toe, and each one is paid from your Vercel credit. Our AI looks 3 moves ahead. Put `AHEAD=0`, `1` or `2` in front of the command to make it weaker.

We have not tested it against a real online model yet, only against stand-ins.

## How the model works

780 inputs → 512 neurons → 1,792 move scores and 1 position score.

- **780 inputs:** 12 kinds of pieces × 64 squares, plus 4 castling rights and 8 en passant columns. Each one is 0 or 1. The board is always seen by the side to move.
- **512 neurons:** one hidden layer. Each neuron adds up what it sees, and a total below 0 becomes 0 (ReLU).
- **1,792 move scores:** one for every “from, to” pair that a queen or a knight could play. The rules cross out the ones that are not legal.
- **1 position score:** who is winning, from −1 to +1.

780 × 512 + 512 + 512 × 1,792 + 1,792 + 512 + 1 = 1,319,681 numbers.

When it looks ahead, it tries moves and answers, and asks for the position score at the end of each line (alpha-beta search, and captures are played out).

One surprise: an AI with no hidden layer at all did almost as well in our tests. The lesson shows the numbers.

## The data

Think of flash cards. The front is a position. The back is a move and a score from [Stockfish](https://stockfishchess.org), a strong and free chess program.

| Cards | How many | Stockfish looked at | Used for |
| --- | --- | --- | --- |
| quick | 5,984,914 | 400 or 1,000 positions | Stage 1 |
| careful | 189,709 | 10,000 positions | Stage 2, and a few again in stage 3 |
| exam | 19,660 | 10,000 positions | Only for the test. None of these positions is in the other two sets |

All cards are in [data](data), packed small. [data/look_at_cards.csv](data/look_at_cards.csv) shows 1,000 of each in a form that a spreadsheet can open. `node cards.js careful csv` writes out a whole set.

We made every card ourselves, from games that Stockfish played against itself. Stockfish has its own license, the GPL. None of its code is in this folder. [make-data.js](make-data.js) makes new cards if you have Stockfish on your computer.

## How it learns

| After | What it learned from | Picks Stockfish’s move on the exam, by feel |
| --- | --- | --- |
| No training | Nothing | 7.6% |
| Stage 1, pretraining | The quick cards, 4 times | 31.0% |
| Stage 2, supervised fine-tuning | The careful cards, 2 times | 31.2% |
| Stage 3, reinforcement learning | 64,000 games against itself | 30.9% |

“By feel” means one look at the board, without looking ahead.

**What stage 3 does:** in each position of its own games, the AI rolls a dice for 8 moves. A judge (the model from stage 2, with a moment to look ahead) scores them. Moves above the average of their group get a push up, the others a push down. This is the idea behind GRPO.

It helped where the AI rolls dice: 73% of the points against the model from stage 2, in 1,000 games. It changed nothing when both play their favorite move: 49%. Stage 2 also added almost nothing. Learning only from who won, as in tic-tac-toe, did not work here at all. The lesson shows all of these tests.

## How strong is it?

| Player | Rating in our test |
| --- | --- |
| **Our AI, looking 3 ahead** | about 1550 |
| Stockfish, set to 1600 | about 1520 |
| Stockfish, set to 1320 | 1320, the fixed point |
| **Our AI, looking 2 ahead** | about 1300 |
| A program that counts pieces and looks 3 ahead | about 1140 |
| **Our AI, looking 1 ahead** | about 970 |
| **Our AI, by feel** | about 420 |
| Random moves | about 80 |

Looking 3 ahead, it scored 74% against Stockfish at 1320 and 51% against Stockfish at 1600, in 200 games each. By feel it is weak: it misses simple threats, even a checkmate in one move.

These ratings come from our own test, among computer players. Stockfish at its weakest level counts as 1320, and we let it look at 30,000 positions for each move. With more time that player gets stronger, so treat the numbers as rough. They are not ratings on Chess.com or Lichess.

## Model files

[checkpoints](checkpoints) has the model after each stage, in the safetensors format, and [a model card](checkpoints/README.md). [checkpoints/read_model.py](checkpoints/read_model.py) shows how to use them from Python.

## Change it

```
node train.js all          # train all three stages again, about 1 hour on 4 cores
node train.js practice     # only stage 3
node build.js              # put the lesson and the lab together again
node test/test.js          # check the rules, the math, the data and the pages
```

All settings are at the top of [train.js](train.js). `train.js` writes over the files in `checkpoints`. The rules of chess are in [src/rules.js](src/rules.js), the model and its math in [src/model.js](src/model.js), looking ahead in [src/search.js](src/search.js), and practice games in [src/practice.js](src/practice.js).
