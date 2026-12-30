// A fair match against many models, with thinking off and on, and one table at the end:
//   npm run showdown                                  tic-tac-toe against the whole line-up
//   npm run showdown -- BUDGET=5                      never spend more than $5
//   npm run showdown -- zai/glm-5.4 meta/llama-3.1-8b only these models
// Our AI always answers the same board with the same move, so games would repeat. Here the first piece is put on each
// of the 9 squares, once for our AI and once for the model. That makes 18 different games, the same 18 for every model.
import { pathToFileURL } from 'node:url';
import { ask, hasKey, loadPrices, readSettings, settings, RULE } from './models.js';
import { loadGame } from './match.js';
import { makeRecorder } from './recorder.js';
import { tournament } from './tournament.js';

// Cheap ones first, so that a small budget still gives many results. The size is what its maker published
export const LINEUP = [
  { model: 'mistral/ministral-3b', size: '3B', thinking: ['none'] },                 // the first three cannot think
  { model: 'meta/llama-3.1-8b', size: '8B', thinking: ['none'] },
  { model: 'meta/llama-3.3-70b', size: '70B', thinking: ['none'] },
  { model: 'alibaba/qwen4-35b-a3b', size: '35B', thinking: ['none', 'medium'] },
  { model: 'anthropic/claude-haiku-5.5', size: 'not published', thinking: ['none', 'medium'] },
  { model: 'deepseek/deepseek-v4.1-flash', size: '763B', thinking: ['none', 'medium'] },
  { model: 'google/gemini-3.8-flash', size: 'not published', thinking: ['none', 'medium'] },
  { model: 'zai/glm-5.4', size: '754B', thinking: ['none', 'medium'] },
  { model: 'openai/gpt-6.3-astra', size: 'not published', thinking: ['none', 'medium'] },
];

// Puts a hard limit on the cost. Before each question it sets aside the most that the answer could cost, and gives back the rest
export function withBudget(askModel, budget, prices) {
  const purse = { spent: 0, held: 0 }, rest = () => new Promise(r => setTimeout(r, 50));
  const guarded = async (model, prompt, atOnce) => {
    const price = prices.get(model);
    if (!price) throw new Error('Skipped, because its price is unknown and the budget could not be kept.');
    const most = (RULE + prompt).length * price[0] + settings.cap * price[1];         // a token is one character or more
    while (purse.spent + purse.held + most > budget) { if (!purse.held) throw new Error(`The budget of $${budget} does not cover another answer.`); await rest(); }
    purse.held += most;
    try { const answer = await askModel(model, prompt, atOnce); purse.spent += answer.cost ?? most; return answer; } finally { purse.held -= most; }
  };
  return { purse, ask: guarded };
}

export async function showdown(game, lineup, { askModel, log = console.log, recorder = null, budget = 10, prices }) {
  const openings = game.openings(), guard = withBudget(askModel, budget, prices), table = [];
  for (const { model, size = 'unknown', thinking } of lineup) for (const level of thinking) {
    settings.thinking = level;
    const [row] = await tournament(game, [model], 2 * openings.length, { askModel: guard.ask, log, recorder, openings });
    table.push({ model, size, thinking: level === 'none' ? 'off' : 'on', ...row });
  }
  return { table, spent: guard.purse.spent };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  let budget = 10, words = [];
  try {
    words = readSettings(process.argv.slice(2)).filter(w => { const v = w.match(/^BUDGET=(.*)$/)?.[1]; if (v === undefined) return true; budget = Number(v); if (!(budget > 0)) throw new Error('BUDGET must be a number of dollars, such as 5.'); });
    const strange = words.filter(w => !/^[\w-]+\/[\w.-]+$/.test(w)); if (strange.length) throw new Error(`A model ID looks like meta/llama-3.1-8b. This does not: ${strange.join(', ')}`);
  } catch (e) { console.log(e.message); process.exit(1); }
  if (!hasKey()) { console.log('No key yet. Put AI_GATEWAY_API_KEY in the file arena/.env first. The README says how.'); process.exit(1); }
  const lineup = words.length ? words.map(model => LINEUP.find(l => l.model === model) ?? { model, thinking: ['none', 'medium'] }) : LINEUP;
  const game = await loadGame('tic-tac-toe'), recorder = makeRecorder('showdown'), prices = await loadPrices();
  if (!prices.size) { console.log('Vercel did not send its price list, so the budget could not be kept. Try again in a minute.'); process.exit(1); }
  console.log(`${game.name}: ${lineup.reduce((n, l) => n + l.thinking.length, 0)} matches of 18 games. It stops before it could cost more than $${budget}.`);
  const { table, spent } = await showdown(game, lineup, { askModel: ask, recorder, budget, prices });
  console.table(table);
  console.log(`Cost: about $${spent.toFixed(2)}, from Vercel's price list. Your Vercel page has the real cost.\nEvery question and answer is saved in ${recorder.folder}`);
}
