// Our AI plays online models, and you get one table:
//   npm run tournament -- tic-tac-toe                          10 games against each open model
//   npm run tournament -- tic-tac-toe 20 meta/llama-3.1-8b     20 games against the models you name
import { pathToFileURL } from 'node:url';
import { LIMIT, MODELS, OPEN, ask, explain, hasKey } from './models.js';
import { findGames, loadGame, playGame } from './match.js';

export async function tournament(game, models, games, { askModel = ask, log = console.log } = {}) {
  log('Getting our AI ready.');
  const ours = await game.loadOurAI(), table = [];
  for (const model of models) {
    const row = { model, 'our AI wins': 0, draws: 0, 'it wins': 0, 'not finished': 0, cost: 0 };
    let next = 0, problem = null, cutOff = 0, unclear = 0;
    const theirs = async at => {
      const answer = await askModel(model, game.question(at));
      row.cost = answer.cost === null || row.cost === null ? null : row.cost + answer.cost;
      const move = game.readMove(answer.text, at);
      if (move === null) answer.cutOff ? cutOff++ : unclear++;
      return move;
    };
    const worker = async () => {
      while (next < games && !problem) {
        const first = next++ % 2;                          // they take turns to start
        try {
          const { winner, noMove } = await playGame(game, [ours, theirs], first);
          // A game without a legal move is not a win for anyone: it says nothing about who plays better
          row[noMove ? 'not finished' : winner === 'draw' ? 'draws' : winner ? 'it wins' : 'our AI wins']++;
        } catch (e) { problem = e; }
      }
    };
    await Promise.all(Array.from({ length: 5 }, worker));  // 5 games at a time, to save waiting
    row.cost = row.cost === null ? 'unknown' : '$' + row.cost.toFixed(4);
    table.push(row);
    log(problem ? `${model}: stopped. ${explain(problem)}` : `${model}: we won ${row['our AI wins']}, drew ${row.draws}, lost ${row['it wins']}`);
    if (cutOff) log(`  ${cutOff} answers were cut off, because the model was still thinking at the limit of ${LIMIT.toLocaleString('en-US')} tokens.`);
    if (unclear) log(`  ${unclear} answers held no clear legal move.`);
  }
  return table;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [folder, n = '10', ...named] = process.argv.slice(2), games = Number(n), models = named.length ? named : OPEN.map(m => m[0]);
  const stop = text => { console.log(text); process.exit(1); };
  if (!folder || !Number.isInteger(games) || games < 1) stop(`Name a game and a number of games, such as:\n  npm run tournament -- tic-tac-toe 10 meta/llama-3.1-8b\nGames: ${findGames().join(', ')}\nModels: ${MODELS.map(m => m[0]).join(', ')}`);
  const game = await loadGame(folder).catch(e => stop(e.message));
  if (!hasKey()) stop('No key yet. Put AI_GATEWAY_API_KEY in the file arena/.env first. The README says how.');
  console.log(`${game.name}: ${models.length} models, ${games} games each. Every question is paid from your Vercel credit.`);
  console.table(await tournament(game, models, games));
}
