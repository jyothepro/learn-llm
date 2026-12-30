# Tic-tac-toe

A very small AI that learns tic-tac-toe. It has 1,353 numbers inside and trains in a few seconds.

## Read the lesson

Download [lesson.html](lesson.html) and open it in a browser. It starts from zero: every word is explained, one move is worked through in full math, and you play the AI and train it as you read.

## Try to beat it

Download [play.html](play.html) and open it. There are 573 different games you can play against this AI, and you win 7 of them.

It uses the numbers saved in [model.json](model.json), so everybody plays the same model. That is the one that played the 70 games against GLM 5.4. If you train your own, you get slightly different numbers, because computers round some math differently.

## Try it

**In a browser:** download [tictactoe_lab.html](tictactoe_lab.html) and open it. You can train the AI, look at every board it learns from, and run 10, 100 or 500 games between two players.

**In a terminal,** with [Node](https://nodejs.org) 18 or newer:

```
node tictactoe_ai.js count 1          # train it, then play out every possible game
node tictactoe_ai.js data 1           # write all the boards to a spreadsheet file
node tictactoe_ai.js gpt perfect 10   # 10 games against a player that never slips
node tictactoe_ai.js gpt gpt-5.5 10   # 10 games against a GPT model
```

The last one needs your own OpenAI key, and OpenAI bills you for it. Set the key in your terminal with `export OPENAI_API_KEY="your key"`. Never put a key in a file in this repo, because anyone can read it.

## Play it against open models

The shared [arena](../arena) lets it play Llama, Qwen, DeepSeek, GPT and others with one key. [arena.mjs](arena.mjs) tells the arena the rules of tic-tac-toe.

## How the model works

18 inputs → 48 neurons → 9 scores.

- **18 inputs:** 9 squares × 2 questions, “is there an X here?” and “is there an O here?”
- **48 neurons:** one hidden layer. Each neuron adds up what it sees and squashes the total to between −1 and +1.
- **9 scores:** one for each square. The AI plays the free square with the highest score.

18 × 48 weights + 48 biases + 48 × 9 weights + 9 biases = 1,353 numbers.

## The data

Think of flash cards. There are 4,520 boards where someone has to move. The front of each card is a board, and the back is the best moves.

- **300 training cards:** the AI sees both sides.
- **4,220 test cards:** the exam. The AI is never told the answers.

[tictactoe_boards.csv](tictactoe_boards.csv) lists them all, as they are split for random start 1.

## How it learns

| After | What it learned from | Games you could win |
| --- | --- | --- |
| No training | Nothing | 50.4% |
| Stage 1, pretraining | 32,000 moves by random players | 47.3% |
| Stage 2, supervised fine-tuning | The 300 training cards | 35.8% |
| Stage 3, reinforcement learning | 96,000 games against itself, and the 300 cards again | 1.8% |

These are for random start 1. The last number changes a little with the computer or browser, because they can round some math differently: we have seen 1.2% to 2.1%. “Games you could win” counts every possible game, so it is not your real chance of winning. Over 20 other random starts, the finished AI ends at 2.3% on average.

## Can it beat a big model?

It played 70 games against GLM 5.4, an open model with about 750 billion numbers inside, in the [arena](../arena) in December 2026:

| Time limit for one answer | Games | Our AI wins | Draws | GLM wins | Not finished |
| --- | --- | --- | --- | --- | --- |
| None | 10 | 1 | 9 | 0 | 0 |
| None, but at most 200 tokens | 10 | 0 | 10 | 0 | 0 |
| 5 seconds | 10 | 0 | 10 | 0 | 0 |
| 3 seconds | 10 | 0 | 10 | 0 | 0 |
| 2 seconds | 10 | 0 | 9 | 0 | 1 |
| 1 second, two runs | 20 | 1 | 18 | 0 | 1 |
| **All** | **70** | **2** | **66** | **0** | **2** |

Every game is in [arena/results](../arena/results), with each question, answer and move.

What to keep in mind:

- GLM's thinking was set to `none` in every run. With more thinking it may play better.
- In a game that is not finished, GLM gave no legal move twice in a row.
- The games were much alike: all 70 followed only 12 different paths.
- Two players who make no mistakes always draw, so this AI can only win if the other player slips.

So GLM did not beat it, but it can be beaten. Against a stand-in that never slips, it drew 89.5% of games, lost 10.5% and won none (20 AIs, exact chances). We have not tested it against a GPT model yet.

## Change it

The parts are in `src/`. `lesson.html` holds its own copy of the model, so change it there too. The checks tell you when the two differ. The model and its training are in [src/model.js](src/model.js).

```
node build.js        # put the lab and the terminal file together again
node test/test.js    # check the math, the data and the built files
```
