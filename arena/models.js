// The models to play against, and the one function that asks them for a move.
// It uses the Vercel AI SDK. An ID such as "meta/llama-3.1-8b" goes through Vercel's AI Gateway,
// so one key reaches all of them. Add a line to try another one: https://vercel.com/ai-gateway/models
import { streamText, gateway } from 'ai';

// Open models: anyone can download their weights
export const OPEN = [
  ['meta/llama-3.1-8b', 'Llama 3.1 8B'],
  ['meta/llama-3.3-70b', 'Llama 3.3 70B'],
  ['meta/llama-4-maverick', 'Llama 4 Maverick'],
  ['openai/gpt-oss-20b', 'GPT OSS 20B'],
  ['openai/gpt-oss-120b', 'GPT OSS 120B'],
  ['alibaba/qwen4-35b-a3b', 'Qwen 4 35B'],
  ['deepseek/deepseek-v4.1-flash', 'DeepSeek V4.1 Flash'],
  ['google/gemma-4-31b-it', 'Gemma 4 31B'],
  ['mistral/ministral-3b', 'Ministral 3B'],
  ['moonshotai/kimi-k3.2-flash', 'Kimi K3.2 Flash'],
  ['zai/glm-5.3-flash', 'GLM 5.3 Flash'],
  ['zai/glm-5.4', 'GLM 5.4'],
];

// Closed models, to compare
export const CLOSED = [
  ['openai/gpt-5.5', 'GPT-5.5'],
  ['openai/gpt-5.6-sol', 'GPT-5.6 Sol'],
  ['openai/gpt-6.3-astra', 'GPT-6.3 Astra'],
  ['anthropic/claude-haiku-5.5', 'Claude Haiku 5.5'],
  ['google/gemini-3.8-flash', 'Gemini 3.8 Flash'],
];

export const MODELS = [...OPEN, ...CLOSED];

export const hasKey = () => Boolean(process.env.AI_GATEWAY_API_KEY);

// Today's price of each model, in dollars for one token. Empty if the gateway does not answer
let prices;
export const loadPrices = () => prices ??= gateway.getAvailableModels()
  .then(({ models }) => new Map(models.filter(m => m.pricing).map(m => [m.id, [Number(m.pricing.input), Number(m.pricing.output)]])))
  .catch(() => new Map());

// Thinking counts as output, and output costs the most. These settings keep it small
export const RULE = 'Reply with your move only. Give no explanation and no other text.';
export const LEVELS = ['none', 'minimal', 'low', 'medium', 'high'];
export const settings = {
  thinking: 'low',
  cap: 16_000,                                                 // the longest answer in tokens, thinking included. A longer one is cut off
  seconds: null,                                               // the longest time for one answer. null = no clock
};
// Takes settings such as THINKING=none, CAP=200 and SECONDS=1, and gives back the words that are not settings
export function readSettings(words) {
  return words.filter(word => {
    const [, name, value] = word.match(/^(THINKING|CAP|SECONDS)=(.*)$/) ?? [];
    if (name === 'THINKING') { if (!LEVELS.includes(value)) throw new Error(`THINKING can be ${LEVELS.join(', ')}.`); settings.thinking = value; }
    if (name === 'CAP') { if (!/^\d+$/.test(value) || value < 16) throw new Error('CAP must be a whole number of tokens, 16 or more.'); settings.cap = Number(value); }
    if (name === 'SECONDS') { if (!(Number(value) > 0 && Number(value) <= 600)) throw new Error('SECONDS must be a number above 0, and 600 at most.'); settings.seconds = Number(value); }
    return !name;
  });
}
// The same settings can also stand in front of the command or in the file arena/.env
export const fromCommand = () => { readSettings(['THINKING', 'CAP', 'SECONDS'].filter(s => process.env[s]).map(s => `${s}=${process.env[s]}`)); return readSettings(process.argv.slice(2)); };
globalThis.AI_SDK_LOG_WARNINGS = false;                        // some models cannot change how much they think, and would say so for every question

// Ask one model one question. It gets no memory and no tools, only the position in words
// atOnce: its time was up, so it may not think any more, and no clock runs
export async function ask(model, prompt, atOnce = false) {
  const list = await loadPrices(), began = Date.now(), thinking = atOnce ? 'none' : settings.thinking, seconds = atOnce ? null : settings.seconds;
  const clock = new AbortController(), timer = setTimeout(() => clock.abort(), 1000 * (seconds ?? 600));
  let text = '', thoughts = '', usage = null, cutOff = null, problem = null;
  try {
    // The answer comes in small pieces, so that the notes are not lost when the clock stops the model
    const { stream } = streamText({ model, instructions: RULE, prompt, reasoning: thinking, maxOutputTokens: settings.cap, maxRetries: 5, abortSignal: clock.signal, onError() {} });
    for await (const part of stream) {
      if (part.type === 'text-delta') text += part.text;
      if (part.type === 'reasoning-delta') thoughts += part.text;
      if (part.type === 'error') problem = part.error;
      if (part.type === 'finish') { usage = part.totalUsage; if (part.finishReason === 'length') cutOff = 'cap'; }
    }
  } catch (e) { problem = e; } finally { clearTimeout(timer); }
  if (clock.signal.aborted && !usage) { if (seconds === null) throw new Error('No answer after 10 minutes.'); cutOff = 'time'; } else if (problem) throw problem;
  // A model that was stopped by the clock sends no token count, so this is a guess: about 2.2 characters a token in GLM 5.4's notes, and 4 in the question
  const guessed = !usage, input = usage?.inputTokens ?? Math.ceil((RULE + prompt).length / 4), output = usage?.outputTokens ?? Math.ceil((text + thoughts).length / 2.2), price = list.get(model);
  return {
    text, cutOff, thoughts: thoughts || null,
    tokens: { input, output, thinking: usage?.outputTokenDetails?.reasoningTokens ?? null, guessed },
    cost: price ? input * price[0] + output * price[1] : null, seconds: (Date.now() - began) / 1000,
    settings: { rule: RULE, thinking, cap: settings.cap, seconds },
  };
}

// One plain sentence for the most common problems
export function explain(error) {
  const e = error.lastError ?? error, code = e.statusCode, text = String(e.message ?? e).split('\n')[0];
  if (code === 401) return 'Vercel did not accept the key. Check AI_GATEWAY_API_KEY in the file arena/.env.';
  if (code === 402) return `Vercel says that there is not enough credit. ${text}`;
  if (code === 429) return 'Too many questions at once for this account. Wait a minute, or play fewer games.';
  return text;
}
