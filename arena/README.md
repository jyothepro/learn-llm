# Arena

One place where every game in this repo can play against big AI models, open ones included.

It uses the [Vercel AI SDK](https://ai-sdk.dev) and Vercel's [AI Gateway](https://vercel.com/docs/ai-gateway), so one key reaches Llama, GPT OSS, Qwen, DeepSeek, Gemma, Mistral, Kimi and GLM, and GPT-5.5, GPT-5.6 and GPT-6.3 Astra too.

## Set it up

You need [Node](https://nodejs.org) 22.18 or newer.

1. Make a key on the AI Gateway page of your [Vercel dashboard](https://vercel.com/dashboard).
2. Install:
   ```
   cd arena
   npm install
   cp .env.example .env
   ```
3. Open `.env` and put your key after `AI_GATEWAY_API_KEY=`. Git ignores that file, so the key stays on your computer.

## Play

```
npm start                                                  # pick a game in your browser, with these models as players
npm run tournament -- tic-tac-toe                          # 10 games against each open model, and one table
npm run tournament -- tic-tac-toe 20 meta/llama-3.1-8b     # 20 games against the models you name
```

Each question is paid from your Vercel credit. Vercel's free tier has $5 a month for some of the models, with lower limits ([prices](https://vercel.com/docs/ai-gateway/pricing), read in December 2026). Start with 10 games against one model to see what they cost.

A model gets the position in words and answers with one move. If it gives no legal move twice in a row, the tournament stops that game and counts it as not finished. The arena in the browser counts it as a loss.

## A fair match

Our AI always answers the same board with the same move, so 10 games against one model are often the same game again. The showdown avoids that:

```
npm run showdown                             # the whole line-up, with thinking off and on
npm run showdown -- BUDGET=5                 # stop before it could cost more than $5. Without it, the limit is $10
npm run showdown -- zai/glm-5.4 BUDGET=2     # only the models you name
```

- **The start:** the first piece is put on each of the 9 squares, once for our AI and once for the model. That makes 18 different games, the same 18 for every model.
- **Still even:** from each of those starts, a player who never slips can always reach a draw.
- **The result:** wins, draws, losses, unfinished games, how often the model picked a right move, tokens and cost. A model that does not finish a game has not lost it.

With `none`, some models still think a little. The table shows how many tokens went into thinking.

## Spend less

Thinking counts as output, and output costs the most. So models are told to reply with the move only, and to think a little (`low`). For one run you can change that, and set limits:

```
npm run tournament -- tic-tac-toe 10 zai/glm-5.4 THINKING=none CAP=200
npm run tournament -- tic-tac-toe 10 zai/glm-5.4 SECONDS=1
```

- **THINKING** can be `none`, `minimal`, `low`, `medium` or `high`. Less thinking is cheaper, but a model may play worse. Some models still think a little with `none`.
- **CAP** is the most tokens that one answer may use, thinking included. Without it, the cap is 16,000.
- **SECONDS** is the longest time for one answer, such as `1` or `0.5`. The clock starts when the question leaves your computer, so the trip over the internet counts too. Without it, there is no clock.

At either limit, the model is stopped. The tournament gives it its own notes back, if it shares them, and asks for a move at once, like a chess player whose clock ran out. No clock runs for that last answer. If it still gives no move, the game counts as not finished.

A model that the clock stops sends no token count. So the table then guesses the tokens and the cost of that answer, and says so. Your Vercel page has the real cost.

## The data

Every question and answer is saved in `arena/logs`, one folder for each run. The files are JSON Lines: one line, one record.

- **answers.jsonl**: the model, the position, the full question, the full answer, its thoughts if the model shares them, the move, the right moves, the tokens and the cost
- **games.jsonl**: who started, every move and the result

In tic-tac-toe, the answer uses squares 1 to 9 and the saved moves count from 0, so the answer 9 is saved as move 8.

Git ignores this folder, so the data stays on your computer. The 70 games against GLM 5.4 are copied to [results](results), so that anyone can check them.

## Add a model

Add a line at the top of [models.js](models.js). The IDs are in [Vercel's model list](https://vercel.com/ai-gateway/models).

## Add a game

The arena knows no rules. It finds every folder that has a file `arena.mjs`, and that file answers these questions:

| Export | What it answers |
| --- | --- |
| `name` | What is the game called? |
| `start()` | What is the first position? |
| `play(position, move)` | What is the next position, seen by the other player? Its `result` is `'win'` for the player who just moved, `'draw'`, or `null` while the game goes on. |
| `question(position)` | What does an online model get to read? |
| `readMove(answer, position)` | Which move is in its answer? `null` if there is no legal one. |
| `loadOurAI()` | How does our own AI pick a move? |
| `bestMoves(position)` | Optional: which moves are right? With it, the table shows how often a model picks one. |
| `page` | Optional: which page does `npm start` open? |

[example-game.mjs](example-game.mjs) is a whole game in a few lines, and [tic-tac-toe/arena.mjs](../tic-tac-toe/arena.mjs) is a real one.

## Check it

`npm test` uses stand-in models. It needs no key, costs nothing and stays offline.
