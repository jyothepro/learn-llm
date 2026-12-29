// Opens the games on your own computer, with online models as extra players:   npm start
// The page asks this small server for a move, and the server asks the model. So your key never reaches the page.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { MODELS, ask, explain, fromCommand, hasKey } from './models.js';
import { findGames, loadGame } from './match.js';
import { makeRecorder } from './recorder.js';

const home = games => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Arena</title><style>:root{color-scheme:light dark}body{font:18px/1.6 system-ui,sans-serif;max-width:640px;margin:48px auto;padding:0 20px}</style></head><body><h1>Pick a game</h1>${games.map(g => `<p><a href="/${g.folder}">${g.name}</a></p>`).join('')}</body></html>`;
const page = (game, key) => readFileSync(new URL(`../${game.folder}/${game.page}`, import.meta.url), 'utf8').replace('</head>', () => `<script>window.GATEWAY=${JSON.stringify({ key, models: MODELS })}</script></head>`);

export function makeServer({ askModel = ask, key = hasKey, recorder = null } = {}) {
  return createServer(async (req, res) => {
    const send = (code, type, body) => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(body); };
    const json = (code, value) => send(code, 'application/json', JSON.stringify(value));
    // Only pages from this computer may use your key
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? '')) return json(403, { error: 'Open this page as localhost.' });
    if (req.method === 'GET') {
      const games = (await Promise.all(findGames().map(loadGame))).filter(g => g.page), game = games.find(g => req.url === `/${g.folder}`);
      if (req.url === '/') return send(200, 'text/html; charset=utf-8', home(games));
      return game ? send(200, 'text/html; charset=utf-8', page(game, key())) : json(404, { error: 'Not found.' });
    }
    if (req.method !== 'POST' || req.url !== '/ask' || req.headers['x-arena'] !== '1') return json(404, { error: 'Not found.' });
    try {
      let body = '';
      for await (const part of req) { body += part; if (body.length > 5000) return json(413, { error: 'The question is too long.' }); }
      const { model, prompt } = JSON.parse(body);
      if (!/^[\w-]+\/[\w.:-]+$/.test(model) || typeof prompt !== 'string') return json(400, { error: 'A model ID looks like meta/llama-3.1-8b.' });
      const answer = await askModel(model, prompt);
      recorder?.answer({ model, prompt, answer: answer.text, ...answer, text: undefined });
      json(200, { text: answer.text, cost: answer.cost });
    } catch (e) { json(502, { error: explain(e) }); }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { fromCommand(); } catch (e) { console.log(e.message); process.exit(1); }
  const port = Number(process.env.PORT) || 4173;
  makeServer({ recorder: makeRecorder('browser') }).listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port}${hasKey() ? '' : '\nNo key yet. Put AI_GATEWAY_API_KEY in the file arena/.env to play against online models.'}`));
}
