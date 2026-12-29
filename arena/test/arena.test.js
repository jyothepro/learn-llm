// Checks the arena with stand-in models. No key, no cost, nothing goes online:   npm test
import test from 'node:test';
import assert from 'node:assert';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { MockLanguageModelV4 } from 'ai/test';
import { MODELS, ask, explain, readSettings, settings } from '../models.js';
import { makeServer } from '../server.js';
import { tournament } from '../tournament.js';
import { findGames, loadGame, playGame } from '../match.js';
import { makeRecorder } from '../recorder.js';
import * as coins from '../example-game.mjs';

const firstFree = prompt => prompt.split('\n\n')[1].match(/\d/)[0];
const standIn = async (model, prompt) => ({ text: model === 'x/silent' ? 'I am not sure' : firstFree(prompt), cost: model === 'x/unpriced' ? null : 0.001 });

test('a question goes through the AI SDK and the answer comes back', async () => {
  const model = new MockLanguageModelV4({ doGenerate: async () => ({ content: [{ type: 'text', text: '5' }], finishReason: { unified: 'stop' }, usage: { inputTokens: { total: 10 }, outputTokens: { total: 1 } }, warnings: [] }) });
  globalThis.fetch = async () => { throw new Error('offline'); };     // the price list is not available here
  const a = await ask(model, 'Which square?');
  assert.deepStrictEqual([a.text, a.cutOff, a.cost, a.tokens.input, a.tokens.output], ['5', false, null, 10, 1]);
  assert.match(JSON.stringify(model.doGenerateCalls[0].prompt), /move only/); assert.strictEqual(model.doGenerateCalls[0].reasoning, 'low');
  assert.match(JSON.stringify(model.doGenerateCalls[0].prompt), /Which square/);
});

test('every model has a full ID and a name of its own', () => {
  for (const [id, name] of MODELS) assert(/^[\w-]+\/[\w.-]+$/.test(id) && name);
  assert.strictEqual(new Set(MODELS.map(m => m[0])).size, MODELS.length);
});

test('the server lists the games, opens a lab, passes on questions and refuses strangers', async t => {
  const { request } = await import('node:http'), server = makeServer({ askModel: standIn, key: () => true });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => server.close());
  const call = (path, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => { const q = request({ port: server.address().port, host: '127.0.0.1', path, method, headers }, r => { let s = ''; r.on('data', d => s += d).on('end', () => ok({ code: r.statusCode, text: s })); }).on('error', no); q.end(body); });
  const question = JSON.stringify({ model: 'x/one', prompt: 'Board\n\n1 | X | 3\n\nEnd' });
  assert.match((await call('/')).text, /href="\/tic-tac-toe"/); const page = await call('/tic-tac-toe'); assert.strictEqual(page.code, 200); assert.match(page.text, /window\.GATEWAY=\{"key":true/);
  assert.deepStrictEqual(JSON.parse((await call('/ask', { method: 'POST', headers: { 'X-Arena': '1' }, body: question })).text), { text: '1', cost: 0.001 });
  assert.strictEqual((await call('/ask', { method: 'POST', body: question })).code, 404);                                       // another web page
  assert.strictEqual((await call('/', { headers: { Host: 'evil.example' } })).code, 403);
  assert.strictEqual((await call('/ask', { method: 'POST', headers: { 'X-Arena': '1' }, body: '{"model":"no-slash","prompt":"a"}' })).code, 400);
  assert.strictEqual((await call('/.env')).code, 404);
});

test('a tournament counts wins, missing moves, costs and problems', async () => {
  const lines = [], table = await tournament(await loadGame('tic-tac-toe'), ['x/first', 'x/silent', 'x/unpriced', 'x/broken'], 4, { log: l => lines.push(l), askModel: async (m, p) => { if (m === 'x/broken') throw Object.assign(new Error('no'), { statusCode: 401 }); return standIn(m, p); } });
  for (const r of table.slice(0, 3)) assert.strictEqual(r['our AI wins'] + r.draws + r['it wins'] + r['not finished'], 4);
  assert.strictEqual(table[1]['not finished'], 4); assert.strictEqual(table[1]['our AI wins'], 0); assert(lines.some(l => /8 answers held no clear legal move/.test(l)));
  assert.match(table[0].cost, /^\$0\.0/); assert.strictEqual(table[2].cost, 'unknown'); assert.match(lines.at(-1), /did not accept the key/);
});

test('every question, answer and game is saved', async () => {
  const recorder = makeRecorder('check', mkdtempSync(tmpdir() + '/arena-')), read = f => readFileSync(`${recorder.folder}/${f}.jsonl`, 'utf8').trim().split('\n').map(l => JSON.parse(l)); let asked = 0;
  const [row] = await tournament(await loadGame('tic-tac-toe'), ['x/one'], 4, { recorder, log() {}, askModel: async (m, p) => { asked++; return { ...await standIn(m, p), thoughts: 'hm', tokens: { input: 9, output: 2 } }; } });
  const answers = read('answers'), games = read('games');
  assert.strictEqual(answers.length, asked); assert.strictEqual(games.length, 4); assert.strictEqual(row['output tokens'], 2 * asked); assert.match(row['right moves'], /^\d+%$/);
  for (const a of answers) { assert(a.prompt && a.answer && a.thoughts === 'hm' && a.best.length); assert.strictEqual(a.move, Number(a.answer) - 1); assert.strictEqual(a.position.board[a.move], 0); }
  assert(games.every(g => g.moves.length >= 5));
});

test('at the cap, a model gets its notes back and answers at once', async () => {
  const seen = []; const [row] = await tournament(coins, ['x/one'], 1, { log() {}, askModel: async (m, p, thinking) => { seen.push([p, thinking]); return seen.length % 2 ? { text: '', thoughts: 'take one', cutOff: true, cost: 0 } : { text: '1', cutOff: false, cost: 0 }; } });
  assert.strictEqual(row['not finished'], 0); assert.strictEqual(seen[0][1], undefined); assert.doesNotMatch(seen[0][0], /Time is up/);
  assert.match(seen[1][0], /take one[^]*Time is up/); assert.strictEqual(seen[1][1], 'none');
});

test('settings can stand anywhere on the line', async () => {
  const before = { ...settings };
  assert.deepStrictEqual(readSettings(['tic-tac-toe', '10', 'x/one', 'THINKING=none', 'CAP=200']), ['tic-tac-toe', '10', 'x/one']);
  assert.deepStrictEqual(settings, { thinking: 'none', cap: 200 });
  assert.throws(() => readSettings(['CAP=few']), /whole number/); assert.throws(() => readSettings(['THINKING=lots']), /none, minimal/);
  const model = new MockLanguageModelV4({ doGenerate: async () => ({ content: [{ type: 'text', text: '5' }], finishReason: { unified: 'stop' }, usage: { inputTokens: {}, outputTokens: {} }, warnings: [] }) });
  await ask(model, 'x'); assert.strictEqual(model.doGenerateCalls[0].maxOutputTokens, 200); assert.strictEqual(model.doGenerateCalls[0].reasoning, 'none');
  Object.assign(settings, before);
});

test('every game folder answers all the questions the arena asks', async () => {
  for (const folder of findGames()) {
    const game = await loadGame(folder), at = game.start(), ours = await game.loadOurAI();
    assert(game.name && typeof game.question(at) === 'string'); assert.strictEqual(game.readMove('no idea', at), null);
    assert.notStrictEqual(game.play(at, await ours(at)), undefined);
    const { winner } = await playGame(game, [ours, ours]); assert([0, 1, 'draw'].includes(winner));
  }
});

test('a different game works with no change to the arena', async () => {
  const table = await tournament(coins, ['x/one'], 6, { log() {}, askModel: async () => ({ text: '1', cost: 0 }) });
  assert.strictEqual(table[0]['our AI wins'], 6);        // 5 coins, take 1 or 2: the best player wins whoever starts, against someone who always takes 1
});

test('problems are explained in plain words', () => {
  assert.match(explain({ statusCode: 429, message: 'x' }), /Wait a minute/); assert.match(explain({ lastError: { statusCode: 402, message: 'Add credit' } }), /Add credit/);
});
