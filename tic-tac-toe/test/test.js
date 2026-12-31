// Checks the math, the data and the built files. No packages needed:   node test/test.js
const fs = require('fs'), path = require('path'), assert = require('assert'), root = path.join(__dirname, '..');
const M = new Function(fs.readFileSync(path.join(root, 'src/model.js'), 'utf8') + ';return{SET,makeNet,rng,forward,softmax,zeroGrad,backward,allBoards,labeledSet,pretrainer,finetuner,selfPlayer,everyGame,accuracy,empty}')();
const test = (name, f) => { f(); console.log('ok  ' + name); };

test('1,353 numbers, and backpropagation gives the right gradient for each one', () => {
  const net = M.makeNet(48, 3), board = [1, 0, -1, 0, 1, 0, 0, -1, 0], loss = () => -Math.log(M.softmax(M.forward(net, board).z)[5]);
  const f = M.forward(net, board), g = M.zeroGrad(net); M.backward(net, g, board, f.h, M.softmax(f.z).map((p, k) => p - (k === 5 ? 1 : 0)));
  let n = 0; for (const part of ['W1', 'b1', 'W2', 'b2']) for (let i = 0; i < net[part].length; i++, n++) { const v = net[part][i]; net[part][i] = v + 1e-5; const up = loss(); net[part][i] = v - 1e-5; const down = loss(); net[part][i] = v; assert(Math.abs((up - down) / 2e-5 - g[part][i]) < 1e-8); }
  assert.strictEqual(n, 1353);
});
test('4,520 different boards: 300 for training, 4,220 for the test, none in both', () => {
  const d = M.labeledSet(M.rng(1001)), key = x => x.b.join(); assert.deepStrictEqual([d.train.length, d.test.length], [300, 4220]);
  assert.strictEqual(new Set([...d.train, ...d.test].map(key)).size, 4520);
  for (const x of [...d.train, ...d.test]) assert(x.best.length && x.best.every(m => !x.b[m]));
});
test('the spreadsheet has the same split', () => {
  const rows = fs.readFileSync(path.join(root, 'tictactoe_boards.csv'), 'utf8').trim().split(/\r?\n/).slice(1).map(r => r.split(',')), d = M.labeledSet(M.rng(1001));
  assert.strictEqual(rows.length, 4520); [...d.train, ...d.test].forEach((x, i) => { assert.strictEqual(rows[i][0], i < 300 ? 'training' : 'test'); assert.deepStrictEqual(rows[i].slice(2, 11), x.b.map(v => v === 1 ? 'X' : v ? 'O' : '')); });
});
// The exact count depends on what runs it: Node and Chrome round Math.exp and Math.tanh a little differently, and training makes that grow.
// Seen for random start 1: 7 of 573 (Node 22 and 25 on a Mac), 12 of 567 (Chrome 158) and 10 of 570 (an earlier run)
test('training from random start 1 leaves a person under 4% of all games to win', () => {
  const net = M.makeNet(48, 1), dice = M.rng(106), d = M.labeledSet(M.rng(1001)), run = s => { for (let i = 0; i < s.total; i++) s.step(); };
  run(M.pretrainer(net, dice)); run(M.finetuner(net, dice, d.train)); assert(M.accuracy(net, d.train) > .95 && M.accuracy(net, d.test) < .75);
  run(M.selfPlayer(net, dice, d.train)); const g = M.everyGame(net); assert.strictEqual(g.lost + g.drawn + g.won, g.games); assert(g.lost / g.games < .04, `${g.lost} of ${g.games} games`);
});
test('the saved model has 7 of 573 games that a person can win, and no close calls that rounding could change', () => {
  const net = { H: 48, ...JSON.parse(fs.readFileSync(path.join(root, 'model.json'), 'utf8')) }, g = M.everyGame(net);
  assert.strictEqual(['W1', 'b1', 'W2', 'b2'].reduce((n, k) => n + net[k].length, 0), 1353); assert.deepStrictEqual([g.games, g.lost, g.drawn, g.won], [573, 7, 131, 435]);
  for (const x of M.allBoards()) { const z = M.forward(net, x.b).z, best = M.empty(x.b).map(k => z[k]).sort((p, q) => q - p); assert(best.length < 2 || best[0] - best[1] > .001); }
});
test('the saved model makes the same moves as our AI did in all 70 games against GLM 5.4', () => {
  const choose = new Function(fs.readFileSync(path.join(root, 'src/model.js'), 'utf8') + ';return choose')(), logs = path.join(root, '../arena/results'), net = { H: 48, ...JSON.parse(fs.readFileSync(path.join(root, 'model.json'), 'utf8')) }; let games = 0;
  for (const run of fs.readdirSync(logs).filter(d => /^2026/.test(d))) for (const line of fs.readFileSync(path.join(logs, run, 'games.jsonl'), 'utf8').trim().split('\n')) {
    const g = JSON.parse(line); let b = Array(9).fill(0), ours = g.first === 'our AI'; games++;
    for (const m of g.moves) { if (ours) assert.strictEqual(choose(net, b), m); b[m] = 1; b = b.map(v => -v || 0); ours = !ours; }
  }
  assert.strictEqual(games, 70);
});
test('the lesson uses the same model code as src/', () => { const page = fs.readFileSync(path.join(root, 'lesson.html'), 'utf8'); for (const f of ['model.js', 'data_and_arena.js']) assert(page.includes(fs.readFileSync(path.join(root, 'src', f), 'utf8').trim()), f + ' differs from the copy in lesson.html'); });
test('the built files match src/', () => { for (const [name, text] of Object.entries(require('../build.js')())) assert.strictEqual(fs.readFileSync(path.join(root, name), 'utf8'), text, name + ' is out of date. Run node build.js'); });
