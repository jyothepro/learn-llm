// Our AI plays online models, and you get one table:
//   npm run tournament -- tic-tac-toe                          10 games against each open model
//   npm run tournament -- tic-tac-toe 20 meta/llama-3.1-8b     20 games against the models you name
//   npm run tournament -- tic-tac-toe 10 zai/glm-5.4 THINKING=none CAP=200     less thinking, and never more than 200 tokens
//   npm run tournament -- tic-tac-toe 10 zai/glm-5.4 SECONDS=1                 stop the model after 1 second
// Every question and answer is saved in arena/logs.

// Time is up: the model gets its own notes back and has to answer at once, like a chess player whose clock ran out
const timeIsUp = (prompt, notes) => `${prompt}\n\n${notes ? `Your notes so far:\n${notes.slice(-2000)}\n\n` : ''}Time is up. Do not think any more. Reply with your move now.`;
import { pathToFileURL } from 'node:url';
import { MODELS, OPEN, ask, explain, fromCommand, hasKey, settings } from './models.js';
import { findGames, loadGame, playGame } from './match.js';
import { makeRecorder } from './recorder.js';

export async function tournament(game, models, games, { askModel = ask, log = console.log, recorder = null, openings = null } = {}) {
  log('Getting our AI ready.');
  const ours = await game.loadOurAI(), table = [];
  for (const model of models) {
    const row = { model, 'our AI wins': 0, draws: 0, 'it wins': 0, 'not finished': 0, 'right moves': 'unknown', 'output tokens': 0, 'thinking tokens': 0, cost: 0 };
    let next = 0, problem = null, cutOff = 0, late = 0, guessed = false, unclear = 0, judged = 0, right = 0;
    const theirs = number => async at => {
      const best = game.bestMoves?.(at) ?? null;
      let prompt = game.question(at), atOnce = false;
      for (let go = 1; go <= 2; go++) {                    // one more try after an answer without a move
        const answer = await askModel(model, prompt, atOnce), move = game.readMove(answer.text, at);
        row.cost = answer.cost === null || row.cost === null ? null : row.cost + answer.cost;
        guessed ||= Boolean(answer.tokens?.guessed);
        row['output tokens'] += answer.tokens?.output ?? 0;
        row['thinking tokens'] += answer.tokens?.thinking ?? 0;
        recorder?.answer({ game: game.folder, number, model, position: at, prompt, answer: answer.text, move, best, ...answer, text: undefined });
        if (move !== null) { if (best) { judged++; if (best.includes(move)) right++; } return move; }
        if (answer.cutOff) { answer.cutOff === 'time' ? late++ : cutOff++; prompt = timeIsUp(game.question(at), answer.thoughts || answer.text); atOnce = true; } else unclear++;
      }
      return null;
    };
    const worker = async () => {
      while (next < games && !problem) {
        const number = ++next, first = (number - 1) % 2;   // they take turns to start
        const opening = openings?.[(number - 1 >> 1) % openings.length];   // both sides get each opening once
        try {
          const { winner, noMove, moves } = await playGame(game, [ours, theirs(number)], first, opening);
          // A game without a legal move is not a win for anyone: it says nothing about who plays better
          const result = noMove ? 'not finished' : winner === 'draw' ? 'draws' : winner ? 'it wins' : 'our AI wins';
          row[result]++;
          recorder?.game({ game: game.folder, number, model, first: first ? 'model' : 'our AI', placed: opening?.moves.length ?? 0, moves, result, thinking: settings.thinking });
        } catch (e) { problem = e; }
      }
    };
    await Promise.all(Array.from({ length: 5 }, worker));  // 5 games at a time, to save waiting
    if (judged) row['right moves'] = `${Math.round(100 * right / judged)}%`;
    row.cost = row.cost === null ? 'unknown' : '$' + row.cost.toFixed(4);
    table.push(row);
    log(problem ? `${model}: stopped. ${explain(problem)}` : `${model}: we won ${row['our AI wins']}, drew ${row.draws}, lost ${row['it wins']}`);
    if (cutOff) log(`  ${cutOff} answers hit the cap of ${settings.cap.toLocaleString('en-US')} tokens before the model gave a move.`);
    if (late) log(`  ${late} answers ran out of time after ${settings.seconds} seconds.`);
    if (guessed) log('  A model stopped by the clock sends no token count, so the tokens and the cost are partly a guess. Your Vercel page has the real cost.');
    if (unclear) log(`  ${unclear} answers held no clear legal move.`);
  }
  return table;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const stop = text => { console.log(text); process.exit(1); };
  let words = [];
  try { words = fromCommand(); } catch (e) { stop(e.message); }
  const [folder, n = '10', ...named] = words, games = Number(n), models = named.length ? named : OPEN.map(m => m[0]);
  if (!folder || !Number.isInteger(games) || games < 1) stop(`Name a game and a number of games, such as:\n  npm run tournament -- tic-tac-toe 10 meta/llama-3.1-8b\nGames: ${findGames().join(', ')}\nModels: ${MODELS.map(m => m[0]).join(', ')}`);
  const game = await loadGame(folder).catch(e => stop(e.message));
  if (!hasKey()) stop('No key yet. Put AI_GATEWAY_API_KEY in the file arena/.env first. The README says how.');
  console.log(`${game.name}: ${models.length} models, ${games} games each. Thinking: ${settings.thinking}, with a cap of ${settings.cap.toLocaleString('en-US')} tokens${settings.seconds ? ` and ${settings.seconds} seconds` : ''} an answer. Every question is paid from your Vercel credit.`);
  const recorder = makeRecorder(folder);
  console.table(await tournament(game, models, games, { recorder }));
  console.log(`Every question and answer is saved in ${recorder.folder}`);
}
