// The models to play against, and the one function that asks them for a move.
// It uses the Vercel AI SDK. An ID such as "meta/llama-3.1-8b" goes through Vercel's AI Gateway,
// so one key reaches all of them. Add a line to try another one: https://vercel.com/ai-gateway/models
import { generateText, gateway } from 'ai';

// Open models: anyone can download their weights
export const OPEN = [
  ['meta/llama-3.1-8b', 'Llama 3.1 8B'],
  ['meta/llama-4-maverick', 'Llama 4 Maverick'],
  ['openai/gpt-oss-20b', 'GPT OSS 20B'],
  ['openai/gpt-oss-120b', 'GPT OSS 120B'],
  ['alibaba/qwen4-35b-a3b', 'Qwen 4 35B'],
  ['deepseek/deepseek-v4.1-flash', 'DeepSeek V4.1 Flash'],
  ['google/gemma-4-31b-it', 'Gemma 4 31B'],
  ['mistral/ministral-3b', 'Ministral 3B'],
  ['moonshotai/kimi-k3.2-flash', 'Kimi K3.2 Flash'],
  ['zai/glm-5.3-flash', 'GLM 5.3 Flash'],
];

// Closed models, to compare
export const CLOSED = [
  ['openai/gpt-5.5', 'GPT-5.5'],
  ['openai/gpt-5.6-sol', 'GPT-5.6 Sol'],
  ['openai/gpt-6.3-astra', 'GPT-6.3 Astra'],
];

export const MODELS = [...OPEN, ...CLOSED];

export const hasKey = () => Boolean(process.env.AI_GATEWAY_API_KEY);

// Today's price of each model, in dollars for one token. Empty if the gateway does not answer
let prices;
export const loadPrices = () => prices ??= gateway.getAvailableModels()
  .then(({ models }) => new Map(models.filter(m => m.pricing).map(m => [m.id, [Number(m.pricing.input), Number(m.pricing.output)]])))
  .catch(() => new Map());

export const LIMIT = 32_000;                                   // the longest answer, thinking included, in tokens

// Ask one model one question. It gets no memory and no tools, only the board in words
export async function ask(model, prompt) {
  // Thinking counts as output too. A model that thinks past the limit is cut off before it answers
  const { text, usage, finishReason } = await generateText({ model, prompt, maxOutputTokens: LIMIT, maxRetries: 5, timeout: 600_000 });
  const price = (await loadPrices()).get(model);
  return { text, cutOff: finishReason === 'length', cost: price ? (usage.inputTokens ?? 0) * price[0] + (usage.outputTokens ?? 0) * price[1] : null };
}

// One plain sentence for the most common problems
export function explain(error) {
  const e = error.lastError ?? error, code = e.statusCode, text = String(e.message ?? e).split('\n')[0];
  if (code === 401) return 'Vercel did not accept the key. Check AI_GATEWAY_API_KEY in the file arena/.env.';
  if (code === 402) return `Vercel says that there is not enough credit. ${text}`;
  if (code === 429) return 'Too many questions at once for this account. Wait a minute, or play fewer games.';
  return text;
}
