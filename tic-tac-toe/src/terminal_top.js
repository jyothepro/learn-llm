// The tic-tac-toe AI from "How a tic-tac-toe AI learns", in one file. It needs Node 18 or newer and nothing else.
// The page version, tictactoe_lab.html, does the same with buttons. Use this file if your browser cannot reach OpenAI.
//
//   node tictactoe_ai.js count 1            train the AI from random start 1, then play out every possible game
//   node tictactoe_ai.js data 1             write all 4,520 boards to a spreadsheet file
//   node tictactoe_ai.js gpt perfect 10     10 games against a player that never slips (no key, no cost)
//   node tictactoe_ai.js gpt gpt-5.5 10     10 games against a GPT model
//
// Only the last one goes online. It uses your own OpenAI key and OpenAI bills you for it:
//   export OPENAI_API_KEY="your key"
// Keep that key to yourself. This file reads it from your terminal and sends it only to OpenAI.
const FILE = require('path').basename(__filename);

// ---------------------------------------------------------------- the model and its training, the same code as on the page
