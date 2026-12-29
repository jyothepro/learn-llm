# X thread

Attach `tictactoe-vs-glm.mp4` to post 1. The link is in the last post.

## 1

I built an AI with 1,353 parameters.

GLM 5.4 has about 750 billion.

They played 70 games of tic-tac-toe, and GLM didn't win once.

66 draws, 2 wins for mine, 2 not finished.

I trained mine with the same three steps used for big models. Here's how 🧵

## 2

First, what it is: a tiny neural network, not a language model.

18 inputs: is there an X or an O on each square?
48 neurons
9 scores, one for each square

It plays the free square with the highest score. That's the whole thing, and it trains in seconds.

## 3

Step 1: pretraining.

It reads 32,000 moves from random games and learns to predict the next one, like an LLM predicting the next word.

It barely helps. Before, it lost 50% of all possible games. After, 47%.

Copying random players mostly teaches you to play randomly.

## 4

Step 2: supervised fine-tuning.

I show it 300 boards with the best moves marked. There are 4,520 boards in total, so it never sees the answers to the other 4,220.

Losing games: 47% → 36%.

## 5

Step 3: reinforcement learning.

It plays 96,000 games against itself. Moves from won games become more likely, and moves from lost games less likely.

Losing games: 36% → about 2%.

This is where almost all of the skill came from.

## 6

My favorite game: GLM had to block square 6.

Its notes said "3 and 9 same column no empty". Square 6 was empty.

Its 1 second ran out, it played 7, and my AI took 6 and won.

## 7

To be fair to GLM:

• I set its reasoning to "none"
• 5 of the 7 runs had a limit of 1 to 5 seconds a move
• Perfect play always ends in a draw, and GLM almost always found a right move

It would crush mine at anything that isn't tic-tac-toe.

## 8

Mine isn't perfect either. Against a player that never slips, AIs trained this way lose about 1 game in 10.

So why didn't GLM win? One clue: it kept repeating itself. The 70 games followed only 12 different paths.

Check how varied your evals are.

## 9

You can still beat it. A few winning games are left.

Train it in your browser, find one, and reply with your moves.

The code, a lesson that starts from zero, and the arena to test it against other models:
https://github.com/jyothepro/learn-llm
