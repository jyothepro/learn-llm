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
| `page` | Optional: which page does `npm start` open? |

[example-game.mjs](example-game.mjs) is a whole game in a few lines, and [tic-tac-toe/arena.mjs](../tic-tac-toe/arena.mjs) is a real one.

## Check it

`npm test` uses stand-in models. It needs no key, costs nothing and stays offline.
